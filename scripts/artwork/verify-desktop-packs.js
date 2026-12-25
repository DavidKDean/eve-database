// Test release archives through the same installer and resource route as a clean profile.
// Deliberately give the host no bundled resources, game directory, cache or network.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');
const { createModelPackInstaller } = require('../../js/model-pack-installer');
const { createModelPackLocation } = require('../../js/model-pack-location');
const { createShipPreviewHost, previewPath } = require('../../js/ship-preview-host');

async function verify() {
  const [source, ...logs] = process.argv.slice(2);
  if (!source) throw Error('Usage: node scripts/artwork/verify-desktop-packs.js <pack directory> [audit directories...]');
  const manifest = JSON.parse(await fs.readFile(path.join(source, 'manifest.json'), 'utf8'));
  const root = path.resolve(__dirname, '../..');
  const temp = path.resolve(root, '.build');
  await fs.mkdir(temp, { recursive: true });
  const test = await fs.mkdtemp(path.join(temp, 'offline-models-'));
  const profile = path.join(test, 'empty-profile');
  const location = createModelPackLocation(profile);
  let downloads = 0;
  const installer = createModelPackInstaller(location, async url => {
    const name = new URL(url).pathname.split('/').at(-1);
    assert.equal(name, manifest.packs[downloads++].name);
    assert.equal(path.basename(name), name);
    console.log('Checking', name);
    return new Response(Readable.toWeb(createReadStream(path.join(source, name))));
  }, async () => ({
    version: manifest.version,
    groups: require('../../js/model-pack-updates').readIndex(manifest, await fs.readFile(path.join(source, manifest.index.name)))
  }));
  installer.check();
  while (installer.status().running) await delay(200);
  assert.equal(installer.status().phase, 'available', installer.status().error);
  installer.apply(installer.status().token);
  while (installer.status().running) await delay(200);
  assert.equal(installer.status().phase, 'installed', installer.status().error);
  const packs = await location.directory();
  assert.equal(downloads, manifest.packs.length);
  const isolated = path.join(test, previewPath);
  await fs.mkdir(isolated, { recursive: true });
  for (const name of ['resources.json', 'ships.json', 'shader-packages.json', 'vendor', 'shaders']) {
    await fs.cp(path.join(root, previewPath, name), path.join(isolated, name), { recursive: true });
  }
  const resources = JSON.parse(await fs.readFile(path.join(isolated, 'resources.json'), 'utf8'));
  const names = new Map(Object.entries(resources).map(([name, key]) => [key, name]));
  const remaining = new Set(names.keys());
  const network = new Set();
  const serve = createShipPreviewHost(test, path.join(test, 'empty-cache'), async url => {
    network.add(url);
    throw new Error('A pack requested a download: ' + url);
  }, packs, null);
  let verified = 0;
  for (const bucket of await fs.readdir(packs)) {
    if (!/^[0-9a-f]{2}$/.test(bucket)) continue;
    for (const filename of await fs.readdir(path.join(packs, bucket))) {
      const key = bucket + '/' + filename;
      assert.ok(remaining.delete(key), 'Unexpected resource ' + key);
      const name = names.get(key);
      const response = await serve(previewPath + 'res/' + name, 'GET', null, {});
      assert.equal(response.status, 200, name);
      await response.body.cancel();
      verified++;
    }
  }
  assert.equal(verified, manifest.packs.reduce((sum, item) => sum + item.files, 0));
  assert.equal(remaining.size, manifest.missingIndexedResources);
  assert.equal(network.size, 0);
  for (const directory of logs) {
    const report = JSON.parse(await fs.readFile(path.join(directory, 'requests.json'), 'utf8'));
    for (const name of [...report.used, ...report.missing]) {
      if (Object.hasOwn(resources, name)) assert.ok(!remaining.has(resources[name]), 'Pack missing ' + name);
    }
  }
  console.log('Verified', verified, 'resources and all indexed audit requests with zero network fetches.');
  console.log('Isolated test profile:', test);
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
