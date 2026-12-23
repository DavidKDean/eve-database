const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { Script, runInNewContext } = require('node:vm');
const { gzipSync } = require('node:zlib');
const { packCatalogueData, unpackCatalogueData } = require('./data/catalogue-payload');

const workspace = path.resolve(__dirname, '..');
const outputDirectory = '.build/startup';
const startupPaths = ['data/startup-data.js', 'js/startup-core.js'];
const previewEngine = 'assets/ships/ship_preview/vendor/ccpwgl2_int.min.js';
const featureSources = {
  'ships-directory': ['js/ships-directory.js'],
  'skills': ['js/skills-directory.js'],
  'masteries': ['js/masteries.js'],
  'ship-tree': ['data/ship-tree-layout.js', 'data/ship-tree-group-details.js', 'js/ship-tree.js'],
  'training': ['data/training-presets.js', 'js/skill-training.js'],
  'fitting-editor': ['js/ship-fitting.js'],
  'combat-map': ['data/combat-map.js', 'js/combat-map.js'],
  'industry': ['data/item-industry/shared.js', 'js/industry.js'],
  'fitting-statistics': ['data/fitting-dogma.js', 'js/fitting-calculations.js', 'data/fitting-items.js']
};
const dataTag = /^[ \t]*<script src="(data\/[a-zA-Z0-9_/-]+\.js)(?:\?[^"\r\n]*)?" defer><\/script>[ \t]*\r?$/gm;

const coreTag = /^[ \t]*<script src="(js\/[a-zA-Z0-9_-]+\.js)(?:\?[^"\r\n]*)?" defer><\/script>[ \t]*\r?$/gm;

const hullLabelPath = path.join(workspace, 'data/ship-hull-labels.js');

function createHullLabelSource() {
  const layout = readFileSync(path.join(workspace, featureSources['ship-tree'][0]), 'utf8');
  const { groups, factions } = runInNewContext(
    layout + '\n({ groups: eveShipTreeGroups, factions: eveShipTreeFactions });'
  );
  const specializationGroups = new Set([9, 17, 21, 25, 41, 44, 47, 2101, 2102, 2108, 2110, 2111, 2112]);
  const labels = new Map();
  for (const { nodes } of Object.values(factions)) {
    for (const [, , , groupId, , , , hulls] of nodes) {
      if (!specializationGroups.has(groupId)) continue;
      const label = groupId === 21 ? 'Logistics Cruiser' : groups[groupId];
      for (const [typeId] of hulls ?? []) labels.set(typeId, label);
    }
  }
  const hullsByLabel = new Map();
  for (const [typeId, label] of labels) {
    if (!hullsByLabel.has(label)) hullsByLabel.set(label, []);
    hullsByLabel.get(label).push(typeId);
  }
  const rows = Array.from(hullsByLabel, ([label, ids]) => `  ${JSON.stringify([label, ids])}`);
  return '// Generated from the Ship Tree layout. Run npm run generate:ship-hull-labels.\n' +
    'const shipTreeHullLabels = new Map([\n' + rows.join(',\n') +
    '\n].flatMap(([label, ids]) => ids.map(id => [id, label])));\n';
}

function bundleScripts(html, startupTag, bundlePath) {
  const tags = [...html.matchAll(startupTag)];
  if (!tags.length) throw new Error('No startup scripts found in index.html.');
  const start = tags[0].index;
  const last = tags.at(-1);
  const end = last.index + last[0].length;
  if (html.slice(start, end).replace(startupTag, '').trim()) {
    throw new Error('Startup data scripts must be contiguous to preserve their execution order.');
  }
  const sources = tags.map(([, source]) => source);
  if (new Set(sources).size !== sources.length) throw new Error('Duplicate startup script.');
  const url = writeBundle(bundlePath, sources, { browserCompression: true });
  const bundledHtml = html.slice(0, start) + `  <script src="${url}" defer></script>` + html.slice(end);
  return { sources, html: bundledHtml };
}

function writeBundle(bundlePath, sources, { browserCompression = false, prefix = '' } = {}) {
  const bundle = prefix + sources.map(source => {
    const content = readFileSync(path.join(workspace, source), 'utf8');
    if (/^[ \t]*(['"])use strict\1[ \t]*;?[ \t]*\r?$/m.test(content)) {
      throw new Error(`Script-level strict mode cannot be combined in ${source}.`);
    }
    return `// ${source}\n${content}\n;\n`;
  }).join('\n');
  new Script(bundle, { filename: bundlePath });
  const revision = createHash('sha256').update(bundle).digest('hex').slice(0, 12);
  const destination = path.join(workspace, outputDirectory);
  mkdirSync(path.dirname(path.join(destination, bundlePath)), { recursive: true });
  writeFileSync(path.join(destination, bundlePath), bundle);
  // Only the workspace HTTP host uses this representation. Package the plain script.
  if (browserCompression) writeFileSync(path.join(destination, bundlePath + '.gz'), gzipSync(bundle));
  return `${bundlePath}?v=${revision}`;
}

function fittingShardPrefix() {
  const readSource = name => readFileSync(path.join(workspace, name), 'utf8');
  const { dogma, planning, inventory } = runInNewContext([
    'data/planning-data.js', 'data/fitting-dogma.js', 'data/fitting-items.js'
  ].map(readSource).join('\n') + `
    ({ dogma: fittingDogma, planning: window.evePlanningData, inventory: window.eveFittingInventoryPayload });
  `, { window: {} });
  const [items] = unpackCatalogueData(inventory);
  const plans = [];
  const planIndices = new Map();
  const byId = Object.create(null);
  const byName = Object.create(null);
  const hullShards = Object.create(null);

  function planIndex(id) {
    const shard = dogma.typeShards[id];
    if (!shard) return;
    const typeShard = dogma.types[id] ? null : shard;
    const packs = dogma.effectPacksByShard[shard] ?? [];
    if (!typeShard && !packs.length) return;
    const plan = [typeShard, ...packs];
    const key = JSON.stringify(plan);
    if (!planIndices.has(key)) {
      planIndices.set(key, plans.length);
      plans.push(plan);
    }
    return planIndices.get(key);
  }

  const modulePlans = new Map(planning.modules.map(([name]) => [name.toLowerCase(), -1]));
  const itemIdsByName = new Map(items.map(([id, name]) => [name.toLowerCase(), id]));
  for (const [name, id] of dogma.nameOverrides) itemIdsByName.set(name, id);
  for (const [name, id] of itemIdsByName) {
    const plan = planIndex(id);
    if (plan === undefined) continue;
    if (modulePlans.has(name)) modulePlans.set(name, plan);
    else byName[name] = plan;
  }

  const hullIds = planning.hulls.map(hull => hull[10]);
  const augmentationIds = items.flatMap(([id, , category]) => category === 20 ? [id] : []);
  for (const id of [...hullIds, ...augmentationIds, ...Object.keys(dogma.boosterChoices)]) {
    const plan = planIndex(id);
    if (plan !== undefined) byId[id] = plan;
  }
  for (const id of hullIds) {
    const shard = plans[byId[id]]?.[0];
    if (shard) hullShards[id] = shard;
  }
  // One character per planning module lets the editor resolve modules without inflating the name index.
  const moduleShardHints = planning.modules.map(([name]) =>
    String.fromCharCode(49 + modulePlans.get(name.toLowerCase()))).join('');
  return `const fittingHullShardHints = ${JSON.stringify(hullShards)};\n` +
    `const fittingDogmaPreloadPlans = ${JSON.stringify(plans)};\n` +
    `const fittingModuleShardHints = ${JSON.stringify(moduleShardHints)};\n` +
    `const fittingNamedShardHints = ${JSON.stringify(packCatalogueData([byId, byName]))};\n`;
}

function bundleStartupData() {
  if (readFileSync(hullLabelPath, 'utf8').replace(/\r\n/g, '\n') !== createHullLabelSource()) {
    throw new Error('Ship hull labels are out of date. Run npm run generate:ship-hull-labels.');
  }
  const html = readFileSync(path.join(workspace, 'index.html'), 'utf8');
  const data = bundleScripts(html, dataTag, startupPaths[0]);
  const core = bundleScripts(data.html, coreTag, startupPaths[1]);
  const sources = [...data.sources, ...core.sources];
  const bundlePaths = [...startupPaths];
  const featureTags = Object.entries(featureSources).map(([name, inputs]) => {
    const bundlePath = `js/${name}-feature.js`;
    const editor = name === 'fitting-editor';
    const url = writeBundle(bundlePath, inputs, {
      browserCompression: true,
      prefix: editor ? fittingShardPrefix() : ''
    });
    sources.push(...inputs);
    bundlePaths.push(bundlePath);
    return `  <meta name="eve-feature-${name}" content="${url}">`;
  });
  const bundledHtml = core.html.replace('</head>', featureTags.join('\n') + '\n</head>');
  writeFileSync(path.join(workspace, outputDirectory, 'index.html'), bundledHtml);
  const compressedEngine = path.join(workspace, outputDirectory, previewEngine + '.gz');
  mkdirSync(path.dirname(compressedEngine), { recursive: true });
  writeFileSync(compressedEngine, gzipSync(readFileSync(path.join(workspace, previewEngine))));
  bundlePaths.push(previewEngine + '.gz');
  return { sources, outputDirectory, bundlePaths };
}

if (require.main === module) {
  if (process.argv.includes('--write-ship-hull-labels')) {
    writeFileSync(hullLabelPath, createHullLabelSource());
  } else {
    const { sources, outputDirectory } = bundleStartupData();
    console.log(`Bundled ${sources.length} startup and feature scripts in ${outputDirectory}.`);
  }
}

module.exports = { bundleStartupData };
