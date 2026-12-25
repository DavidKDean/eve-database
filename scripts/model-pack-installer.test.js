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
const { indexDesktopPacks } = require('./artwork/index-desktop-packs');

async function finish(installer) {
  for (let i = 0; installer.status().running && i < 500; i++) await pause(10);
  assert.ok(!installer.status().running);
  return installer.status();
}

test('checks the packaged file list offline without offering an unverified release', async t => {
  const root = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'eve-offline-update-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const packs = createModelPackLocation(root);
  let requests = 0;
  const installer = createModelPackInstaller(packs, async () => {
    requests++;
    throw Error('Offline');
  });
  const manifest = require('../js/model-packs-v2.json');
  assert.equal((await installer.settingsStatus()).fresh, true);
  installer.check();
  const result = await finish(installer);
  assert.equal(result.phase, 'unavailable', result.error);
  assert.match(result.warning, /GitHub/);
  assert.equal(result.files, manifest.packs.reduce((n, pack) => n + pack.files, 0));
  assert.equal(result.totalBytes, manifest.packs.reduce((n, pack) => n + pack.bytes, 0));
  assert.equal(result.token, undefined);
  assert.equal(requests, 1);
  assert.deepEqual(await fs.readdir(await packs.directory()), []);
});

test('previews a separate release, confirms size changes and repairs only the requested byte range', async t => {
  const root = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'eve-update-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const packs = createModelPackLocation(path.join(root, 'profile'));
  const dir = await packs.directory();
  const keys = ['aa', 'bb', 'cc'].map(id => id + '/' + id + '1'.repeat(14) + '_' + '2'.repeat(32));
  const values = ['existing', 'correct', 'third'];
  for (const [i, key] of keys.entries()) {
    await fs.mkdir(path.join(root, key.slice(0, 2)));
    await fs.writeFile(path.join(root, key), values[i]);
    await fs.mkdir(path.join(dir, key.slice(0, 2)), { recursive: true });
    await fs.writeFile(path.join(dir, key), i === 1 ? 'damaged' : values[i]);
  }
  const name = 'eve-preview-99-01.tar';
  await tar.c({ cwd: root, file: path.join(root, name) }, keys);
  const archive = await fs.readFile(path.join(root, name));
  const manifest = { version: '99', packs: [{ name, files: 3, inputBytes: 20, bytes: archive.length,
    sha256: createHash('sha256').update(archive).digest('hex') }] };
  await indexDesktopPacks(root, manifest);
  const index = await fs.readFile(path.join(root, manifest.index.name));
  const requests = [];
  let ignoreRange = true;
  const installer = createModelPackInstaller(packs, async (url, options) => {
    if (url.includes('/releases?')) return Response.json([{ tag_name: 'models-v99' }, { tag_name: 'models-v100', draft: true }]);
    if (url.endsWith('/manifest.json')) return Response.json(manifest);
    if (url.endsWith('/' + manifest.index.name)) return new Response(index);
    assert.ok(url.endsWith('/models-v99/' + name));
    requests.push(options.headers.Range);
    if (ignoreRange) return new Response(archive);
    const [start, end] = options.headers.Range.slice(6).split('-').map(Number);
    return new Response(archive.subarray(start, end + 1), { status: 206,
      headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + archive.length } });
  });
  installer.check();
  const plan = await finish(installer);
  assert.equal(plan.phase, 'available', plan.error);
  assert.equal(plan.totalBytes, 7);
  assert.equal(plan.files, 1);
  assert.equal(plan.fresh, false);
  assert.deepEqual(requests, []);
  assert.equal(installer.apply('expired').phase, 'failed');
  await fs.unlink(path.join(dir, keys[2]));
  installer.apply(plan.token);
  const changed = await finish(installer);
  assert.equal(changed.totalBytes, 12);
  assert.deepEqual(requests, []);
  installer.apply(changed.token);
  assert.match((await finish(installer)).error, /requested model file/);
  assert.equal(await fs.readFile(path.join(dir, keys[1]), 'utf8'), 'damaged');
  ignoreRange = false;
  installer.check();
  installer.apply((await finish(installer)).token);
  assert.equal((await finish(installer)).phase, 'installed');
  assert.deepEqual(requests, ['bytes=1536-1542', 'bytes=1536-1542', 'bytes=2560-2564']);
  installer.check();
  assert.equal((await finish(installer)).phase, 'current');
  assert.equal(requests.length, 3);
});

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
    }, async () => ({ version: '2', groups: [{ pack: spec, entries: [
      { key, bytes: 7, sha256: createHash('sha256').update('fixture').digest('hex') }
    ] }] }));
    let sawDownloadSpeed = false;
    const run = async () => {
      assert.equal(installer.check().running, true);
      while (installer.status().running) await pause(10);
      if (installer.status().phase === 'current') return installer.status();
      assert.equal(installer.apply(installer.status().token).running, true);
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
    assert.equal((await run()).phase, 'current');
    assert.equal(requests, 2);
    await createModelPackLocation(profile).uninstall();
    await assert.rejects(fs.stat(path.join(moved, key)), { code: 'ENOENT' });
  } finally {
    assert.equal(path.dirname(await fs.realpath(root)), parent);
    await fs.rm(root, { recursive: true, force: true });
  }
});
