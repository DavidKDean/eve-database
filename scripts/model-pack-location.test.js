const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createModelPackLocation } = require('../js/model-pack-location');

test('moves extracted packs, persists the location and removes only managed files', async () => {
  const parent = await fs.realpath(os.tmpdir());
  const root = await fs.mkdtemp(path.join(parent, 'eve-model-pack-test-'));
  try {
    const profile = path.join(root, 'profile');
    const first = path.join(root, 'first drive');
    const second = path.join(root, 'second drive');
    const original = path.join(profile, 'model-packs');
    const key = path.join('aa', 'aa12345678901234_0123456789abcdef0123456789abcdef');
    await fs.mkdir(path.dirname(path.join(original, key)), { recursive: true });
    await fs.mkdir(first);
    await fs.mkdir(second);
    await fs.writeFile(path.join(original, key), 'extracted pack bytes');
    await fs.writeFile(path.join(original, 'notes.txt'), 'original notes');
    await fs.writeFile(path.join(first, 'notes.txt'), 'destination notes');
    const packs = createModelPackLocation(profile);
    assert.equal(await packs.directory(), original);
    assert.equal(await packs.hasResources(), true);
    const moved = await packs.move(first);
    assert.equal(await packs.directory(), moved);
    assert.equal(await fs.readFile(path.join(moved, key), 'utf8'), 'extracted pack bytes');
    await assert.rejects(fs.stat(path.join(original, key)), { code: 'ENOENT' });
    assert.equal(await fs.readFile(path.join(original, 'notes.txt'), 'utf8'), 'original notes');
    const reopened = createModelPackLocation(profile);
    assert.equal(await reopened.directory(), moved);
    assert.equal(await reopened.hasResources(), true);
    await fs.writeFile(path.join(moved, 'aa', 'untouched.txt'), 'unrelated');
    const linked = path.join(moved, 'bb');
    const external = path.join(root, 'external');
    await fs.mkdir(external);
    const externalFile = path.join(external, 'bb12345678901234_0123456789abcdef0123456789abcdef');
    await fs.writeFile(externalFile, 'outside');
    await fs.symlink(external, linked, process.platform === 'win32' ? 'junction' : 'dir');

    const existing = path.join(second, path.basename(moved));
    await fs.mkdir(existing);
    await assert.rejects(reopened.move(second), { code: 'EEXIST' });
    assert.equal(await reopened.directory(), moved);
    await fs.rmdir(existing);
    const movedAgain = await reopened.move(second);
    assert.equal(await fs.readFile(path.join(movedAgain, key), 'utf8'), 'extracted pack bytes');
    assert.equal(await fs.readFile(path.join(moved, 'aa', 'untouched.txt'), 'utf8'), 'unrelated');

    await fs.writeFile(path.join(movedAgain, 'notes.txt'), 'keep this');
    await createModelPackLocation(profile).uninstall();
    await assert.rejects(fs.stat(path.join(movedAgain, key)), { code: 'ENOENT' });
    assert.equal(await fs.readFile(path.join(movedAgain, 'notes.txt'), 'utf8'), 'keep this');
    assert.equal(await fs.readFile(path.join(first, 'notes.txt'), 'utf8'), 'destination notes');
    assert.equal(await fs.readFile(externalFile, 'utf8'), 'outside');
  } finally {
    assert.equal(path.dirname(await fs.realpath(root)), parent);
    await fs.rm(root, { recursive: true, force: true });
  }
});
