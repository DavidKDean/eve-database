const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const vm = require('node:vm');
const { createShipSnapshotStore } = require('../../js/ship-snapshot-store');

const root = path.resolve(__dirname, '../..');
const preview = path.join(root, 'assets/ships/ship_preview');
const [cacheDirectory, auditFile] = process.argv.slice(2);
if (!cacheDirectory || !auditFile) {
  throw new Error('Usage: node scripts/artwork/bundle-ship-previews.js <EVE cache> <audit JSON>');
}
const reports = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
const work = path.dirname(auditFile);
const configurationFile = path.join(preview, 'ships.json');
const manifestFile = path.join(preview, 'resources.json');
const configurations = JSON.parse(fs.readFileSync(configurationFile, 'utf8'));
const overrides = JSON.parse(fs.readFileSync(path.join(work, 'overrides.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const client = path.join(cacheDirectory, 'ResFiles');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'data/ship-data.js'), 'utf8'), context);
const ships = new Map(context.window.sdeShipData.ships.map(ship => [ship.id, ship]));

function sorted(object) {
  return Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
}

async function bundle() {
  for (const [name, key] of Object.entries(reports.resources)) {
    if (!/^[a-f0-9]{2}\/[a-f0-9]{16}_[a-f0-9]{32}$/.test(key)) throw new Error(`Invalid asset index key: ${key}`);
    const destination = path.join(preview, 'resources', key);
    if (!fs.existsSync(destination)) {
      const bytes = fs.readFileSync(path.join(client, key));
      if (createHash('md5').update(bytes).digest('hex') !== key.split('_').at(-1)) {
        throw new Error(`Client resource checksum differs: ${name}`);
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, bytes);
    }
    manifest[name] = key;
  }
  const proven = reports.runs.filter(run => run.hullMs > 0 && !run.error && overrides[run.id]);
  for (const { id } of proven) configurations[id] = overrides[id];
  fs.writeFileSync(configurationFile, JSON.stringify(configurations, null, 2) + '\n');
  fs.writeFileSync(manifestFile, JSON.stringify(sorted(manifest), null, 2) + '\n');
  const shipIds = Object.keys(configurations).filter(id => !id.startsWith('object-')).sort();
  const objectModels = Object.entries(configurations).filter(([id]) => id.startsWith('object-'))
    .map(([, config]) => config).sort((a, b) => a.typeId - b.typeId);
  const structureFactions = Object.fromEntries(objectModels.filter(config => config.structureFaction)
    .map(config => [config.typeId, config.structureFaction]));
  const catalogue = {
    eveShipPreviewIds: shipIds,
    eveObjectPreviewIds: objectModels.map(config => config.typeId),
    eveObjectExampleIds: objectModels.filter(config => config.example).map(config => config.typeId),
    eveStructureFactions: structureFactions
  };
  fs.writeFileSync(path.join(root, 'data/ship-preview-catalogue.js'), Object.entries(catalogue)
    .map(([name, value]) => `window.${name} = ${JSON.stringify(value)};\n`).join(''));
  const save = createShipSnapshotStore(root);
  let snapshots = 0;
  for (const { id, snapshot } of proven) {
    if (!snapshot) continue;
    const faction = ships.get(id)?.faction?.toLowerCase().replace(/'/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'unaffiliated';
    const image = fs.readFileSync(path.join(work, `${id}.webp`)).toString('base64');
    if (!await save({ id, faction, image: 'data:image/webp;base64,' + image })) {
      throw new Error(`Invalid transparent snapshot for ${id}`);
    }
    snapshots++;
  }
  console.log(`Bundled ${proven.length} checked hulls, ${snapshots} snapshots and ${Object.keys(manifest).length} resource entries.`);
}

bundle().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
