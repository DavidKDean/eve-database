const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { runInNewContext } = require('node:vm');
const { readDirectoryRows } = require('./item-directory');
const { packCatalogueData } = require('./catalogue-payload');

const [auditPath, clientCache] = process.argv.slice(2);
if (!clientCache) throw new Error('Usage: node scripts/data/import-catalogue-icons.js <item-audit.csv> <EVE client cache>');

const root = path.resolve(__dirname, '../..');
const folder = 'assets/icons/modules/info';
const destination = path.join(root, folder);
const importedFolder = path.join(destination, 'catalogue');
const archivedFolder = path.join(root, 'assets/originals/archived-artwork/remaining-raster-before-webp', folder);
const resFiles = path.resolve(clientCache, 'ResFiles');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const resourceFiles = new Map();
for (const name of ['resfileindex.txt', 'resfileindex_Windows.txt', 'resfileindex_prefetch.txt']) {
  const index = path.join(clientCache, 'tq', name);
  if (!fs.existsSync(index)) continue;
  for (const line of fs.readFileSync(index, 'utf8').split(/\r?\n/)) {
    const [resource, file] = line.split(',', 2);
    if (file && !resourceFiles.has(resource.toLowerCase())) resourceFiles.set(resource.toLowerCase(), file);
  }
}

const icons = new Map();
const filesByDigest = new Map();
const archive = fs.existsSync(archivedFolder) ? fs.readdirSync(archivedFolder, { recursive: true, withFileTypes: true }) : [];
for (const entry of archive) {
  if (!entry.isFile()) continue;
  const file = path.join(entry.parentPath, entry.name);
  const relative = path.relative(archivedFolder, file).split(path.sep).join('/').replace(/\.(png|jpe?g)$/i, '.webp');
  if (fs.existsSync(path.join(destination, relative))) filesByDigest.set(hash(fs.readFileSync(file)), relative);
}
for (const entry of fs.readdirSync(destination, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(png|jpg|webp)$/i.test(entry.name)) continue;
  const file = path.join(entry.parentPath, entry.name);
  const relative = path.relative(destination, file).split(path.sep).join('/');
  filesByDigest.set(hash(fs.readFileSync(file)), relative);
  const explicit = /^type-(\d+)\.(png|webp)$/.exec(entry.name);
  if (explicit && (explicit[2] === 'webp' || !icons.has(Number(explicit[1])))) {
    icons.set(Number(explicit[1]), relative);
  }
}

const audited = new Map();
const data = { window: {} };
for (const file of ['item-directory.js', 'blueprint-directory.js', 'module-categories.js']) {
  runInNewContext(fs.readFileSync(path.join(root, 'data', file), 'utf8'), data);
}
const catalogueIds = new Set([...readDirectoryRows(data.window, 'eveItemDirectory'),
  ...readDirectoryRows(data.window, 'eveBlueprintDirectory')].map(row => row[0]));
for (const [id] of data.window.eveModuleCategories) catalogueIds.add(id);
for (const line of fs.readFileSync(auditPath, 'utf8').trimEnd().split(/\r?\n/).slice(1)) {
  const fields = [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(match => match[1].replaceAll('""', '"'));
  const [typeId, , , , catalogue, , issues, , resource, recoverable, , bundled] = fields;
  const id = Number(typeId);
  if (!catalogueIds.has(id) || !issues?.includes('No connected local icon')) continue;
  if (bundled?.startsWith(folder + '/') && !icons.has(id)) {
    const relative = bundled.slice(folder.length + 1);
    const webp = relative.replace(/\.(png|jpe?g)$/i, '.webp');
    if (!relative.includes('..')) {
      if (fs.existsSync(path.join(destination, webp))) icons.set(id, webp);
      else if (fs.existsSync(path.join(destination, relative))) icons.set(id, relative);
    }
  }
  if (recoverable === 'true') audited.set(id, resource);
}
for (const [id, resource] of [
  [33061, 'res:/ui/texture/icons/dudeyourchin_64px_icon.jpg'],
  [96789, 'res:/ui/texture/icons/inventory/triglavian_standard.jpg'],
  [82346, 'res:/ui/texture/classes/cosmetics/ship/patterns/cosm_camo_dazzle_01_128.png'],
  [82438, 'res:/ui/texture/classes/cosmetics/ship/patterns/cosm_camo_dazzle_01_128.png']
]) audited.set(id, resource);

fs.mkdirSync(importedFolder, { recursive: true });
const fileByResource = new Map();
let imported = 0;
let bytesAdded = 0;
for (const [id, resource] of audited) {
  if (icons.has(id)) continue;
  let file = fileByResource.get(resource);
  if (!file) {
    const indexed = resourceFiles.get(resource);
    if (!indexed) continue;
    const source = path.resolve(resFiles, indexed);
    if (!source.startsWith(resFiles + path.sep) || !fs.existsSync(source)) continue;
    const bytes = fs.readFileSync(source);
    const png = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
    const jpeg = bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
    if (!png && !jpeg) continue;
    const digest = hash(bytes);
    file = filesByDigest.get(digest);
    if (!file) {
      file = `catalogue/${digest.slice(0, 24)}.${png ? 'png' : 'jpg'}`;
      fs.writeFileSync(path.join(destination, file), bytes, { flag: 'wx' });
      filesByDigest.set(digest, file);
      imported++;
      bytesAdded += bytes.length;
    }
    fileByResource.set(resource, file);
  }
  icons.set(id, file);
}
const files = [...new Set(icons.values())].sort();
const indexes = new Map(files.map((file, index) => [file, index]));
const entries = [...icons].sort(([a], [b]) => a - b).map(([id, file]) => [id, indexes.get(file)]);
fs.writeFileSync(path.join(root, 'data/catalogue-icons.js'),
  'window.eveCatalogueIcons = ' + JSON.stringify(packCatalogueData({ files, entries })) + ';\n');
const fittingIconsPath = path.join(root, 'data/fitting-module-icons.js');
const fittingIcons = fs.readFileSync(fittingIconsPath, 'utf8');
const equipped = runInNewContext(fittingIcons + '\n({ files: fittingModuleIconFiles, indexes: fittingModuleIconIndexes })');
const fittingFiles = equipped.files.map(file => file.includes('/') ? file : `fitting/modules/${file}`);
const fittingCatalogueIcons = Object.fromEntries(data.window.eveModuleCategories.flatMap(([id]) =>
  !Object.hasOwn(equipped.indexes, id) && icons.has(id) ? [[id, icons.get(id)]] : []));
fs.writeFileSync(fittingIconsPath, '// Bundled EVE inventory icons, with byte-identical artwork shared across views.\n' +
  'const fittingModuleIconFiles = ' + JSON.stringify(fittingFiles) + ';\n' +
  'const fittingModuleIconIndexes = ' + JSON.stringify(equipped.indexes) + ';\n' +
  'const fittingModuleCatalogueIcons = ' + JSON.stringify(fittingCatalogueIcons) + ';\n');
console.log(`Registered ${entries.length} item types using ${files.length} files. Added ${imported} files and ${bytesAdded} bytes.`);
