// Restore the browser suite's small subset of the pinned packs before Chrome goes offline.
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { downloadPack } = require('../js/model-pack-installer');
const { readIndex, matches } = require('../js/model-pack-updates');
const manifest = require('../js/model-packs-v2.json');
const resources = require('../assets/ships/ship_preview/resources.json');

const directory = path.resolve(__dirname, '../.build/browser-models');

async function prepareModels({ download = false, fetchResource = fetch } = {}) {
  const index = await fs.readFile(path.join(__dirname, '../js', manifest.index.name));
  const groups = readIndex(manifest, index);
  const names = (await fs.readFile(path.join(__dirname, 'browser-models.txt'), 'utf8')).trim().split(/\r?\n/);
  const needed = new Set(names.map(name => {
    if (!Object.hasOwn(resources, name)) throw Error('Unknown browser model resource: ' + name);
    return resources[name];
  }));
  const files = [];
  for (const { pack, entries } of groups) {
    for (const file of entries) {
      if (needed.delete(file.key)) files.push({ pack, file });
    }
  }
  if (needed.size || !files.length) throw Error('Browser resources missing from pinned packs: ' + [...needed].join(', '));
  let restored = 0;
  async function worker() {
    while (files.length) {
      const { pack, file } = files.pop();
      if (await matches(directory, file)) continue;
      if (!download) throw Error('Missing or corrupt browser fixture ' + file.key + '. Run node scripts/browser-models.js first.');
      const target = path.join(directory, file.key);
      const partial = target + '.part';
      await fs.mkdir(path.dirname(target), { recursive: true });
      const interval = file.offset + '-' + (file.offset + file.bytes - 1);
      const spec = { ...file, version: manifest.version, name: pack.name, range: { interval, total: pack.bytes } };
      for (let attempt = 0; ; attempt++) {
        await fs.rm(partial, { force: true });
        try {
          await downloadPack(fetchResource, spec, partial, () => {});
          await fs.rename(partial, target);
          restored++;
          break;
        } catch (error) {
          if (attempt === 3) throw Error('Could not restore ' + file.key + ': ' + error.message, { cause: error });
          await pause(1000 * 2 ** attempt);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`Verified ${names.length} browser model resources (${restored} downloaded).`);
  return directory;
}

module.exports = { prepareModels };
if (require.main === module) {
  prepareModels({ download: true }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
