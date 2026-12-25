// Promote only assets requested by an audit. Never copy the entire client index.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const [client, ...logs] = process.argv.slice(2);
if (!client || !logs.length) throw Error('Usage: node scripts/artwork/bundle-model-resources.js <EVE shared cache> <audit directories...>');
const preview = path.resolve(__dirname, '../../assets/ships/ship_preview');
const manifest = path.join(preview, 'resources.json');
const resources = JSON.parse(fs.readFileSync(manifest, 'utf8'));
const index = new Map();
for (const line of fs.readFileSync(path.join(client, 'tq/resfileindex.txt'), 'utf8').split(/\r?\n/)) {
  const [name, key] = line.toLowerCase().split(',');
  if (name.startsWith('res:/')) index.set(name.slice(5), key);
}
const requested = new Set();
for (const log of logs) {
  const report = JSON.parse(fs.readFileSync(path.join(log, 'requests.json'), 'utf8'));
  for (const name of [...report.used, ...report.missing]) requested.add(name);
}
const absent = [];
const files = new Map();
const additions = [];
for (const name of requested) {
  const key = resources[name] ?? index.get(name);
  if (!key) {
    absent.push(name);
    continue;
  }
  if (!/^([a-f0-9]{2})\/\1[a-f0-9]{14}_[a-f0-9]{32}$/.test(key)) throw Error('Invalid asset key for ' + name);
  if (!Object.hasOwn(resources, name)) additions.push(name);
  resources[name] = key;
  const target = path.join(preview, 'resources', key);
  if (!fs.existsSync(target)) files.set(key, target);
}
let bytes = 0;
for (const [key, target] of files) {
  const source = fs.readFileSync(path.join(client, 'ResFiles', key));
  if (createHash('md5').update(source).digest('hex') !== key.split('_').at(-1)) throw Error('Checksum differs: ' + key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source, { flag: 'wx' });
  bytes += source.length;
}
if (additions.length) {
  const sorted = Object.entries(resources).sort(([a], [b]) => a.localeCompare(b));
  fs.writeFileSync(manifest, JSON.stringify(Object.fromEntries(sorted), null, 2) + '\n');
}
console.log({ requested: requested.size, copied: files.size, bytes, additions, absent });
