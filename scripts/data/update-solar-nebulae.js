const fs = require('node:fs');
const path = require('node:path');

const [input, resourceIndex] = process.argv.slice(2);
if (!input || !resourceIndex) {
  throw new Error('Usage: node scripts/data/update-solar-nebulae.js <CCP JSONL directory> <resfileindex.txt>');
}

const readTable = name => fs.readFileSync(path.join(input, name + '.jsonl'), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line));
const graphics = new Map(readTable('graphics').map(row => [row.graphicID, row.graphicFile]));
const clientResources = new Map(fs.readFileSync(resourceIndex, 'utf8').split(/\r?\n/)
  .map(line => line.split(',', 2)).map(([name, file]) => [name.toLowerCase(), file]));
const manifestFile = path.resolve(__dirname, '../../assets/ships/ship_preview/resources.json');
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const nebulae = {};

for (const { name, nebulaID } of readTable('mapRegions')) {
  if (nebulaID == null) continue;
  const scene = graphics.get(nebulaID)?.toLowerCase().replace(/\.red$/, '');
  // Wormhole scene names can omit the cube suffix used by their textures.
  const texture = ['_lowdetail.dds', '_cube_lowdetail.dds', '.dds', '_cube.dds']
    .map(suffix => scene + suffix).find(candidate => clientResources.has(candidate));
  if (!texture) throw new Error(`Missing nebula texture for ${name.en} (graphic ${nebulaID})`);
  nebulae[name.en] = texture;
  manifest[texture.slice('res:/'.length)] = clientResources.get(texture);
}

fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.resolve(__dirname, '../../data/solar-nebulae.js'),
  'window.eveSolarNebulae = ' + JSON.stringify(nebulae, null, 2) + ';\n');
