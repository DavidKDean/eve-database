const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { setTimeout: pause } = require('node:timers/promises');
const tar = require('tar');
const { createModelPackInstaller } = require('../js/model-pack-installer');
const { createModelPackLocation } = require('../js/model-pack-location');

test('installs a verified archive, retries safely and reuses it after a move', async () => {
  const parent = await fs.realpath(os.tmpdir());
  const root = await fs.mkdtemp(path.join(parent, 'eve-pack-install-test-'));
  try {
    const profile = path.join(root, 'profile');
    const packs = createModelPackLocation(profile);
    const source = path.join(root, 'source');
    const key = 'aa/aa12345678901234_0123456789abcdef0123456789abcdef';
    await fs.mkdir(path.dirname(path.join(source, key)), { recursive: true });
    await fs.writeFile(path.join(source, key), 'fixture');
    const archive = path.join(root, 'fixture.tar');
    await tar.c({ cwd: source, file: archive }, [key]);
    const bytes = await fs.readFile(archive);
    const spec = { name: 'fixture.tar', files: 1, inputBytes: 7, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') };
    const damaged = Buffer.from(bytes);
    damaged[0] ^= 1;
    let requests = 0;
    const installer = createModelPackInstaller(packs, async () => {
      if (++requests === 1) return new Response(damaged);
      let offset = 0;
      return new Response(new ReadableStream({
        async pull(controller) {
          await pause(350);
          controller.enqueue(bytes.subarray(offset, offset += 256));
          if (offset >= bytes.length) controller.close();
        }
      }));
    }, [spec]);
    let sawDownloadSpeed = false;
    const run = async () => {
      assert.equal(installer.start().running, true);
      for (let i = 0; installer.status().running && i < 300; i++) {
        const { phase, bytesPerSecond } = installer.status();
        if (phase === 'downloading' && bytesPerSecond > 0) sawDownloadSpeed = true;
        await pause(20);
      }
      assert.ok(!installer.status().running);
      return installer.status();
    };
    const directory = await packs.directory();
    assert.match((await run()).error, /Verification failed/);
    assert.deepEqual(await fs.readdir(directory), []);
    assert.equal((await run()).phase, 'installed');
    assert.ok(sawDownloadSpeed);
    assert.equal(await fs.readFile(path.join(directory, key), 'utf8'), 'fixture');
    assert.deepEqual(await fs.readdir(directory), ['aa']);
    const moved = await packs.move(root);
    assert.equal((await run()).phase, 'installed');
    assert.equal(requests, 2);
    await createModelPackLocation(profile).uninstall();
    await assert.rejects(fs.stat(path.join(moved, key)), { code: 'ENOENT' });
  } finally {
    assert.equal(path.dirname(await fs.realpath(root)), parent);
    await fs.rm(root, { recursive: true, force: true });
  }
});
