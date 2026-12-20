const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { runInNewContext } = require('node:vm');
const { createSdeTableReader } = require('./sde-tables');

const [directory, release] = process.argv.slice(2);
const categories = new Set([6, 7, 8, 16, 18, 20, 32, 87]);
// The simulator also looks up these effects directly, outside the fitted type's effect list.
const sharedCalculationEffects = [
  1255, 1256, 1720, 1959, 2029, 2302, 2670, 5201, 5261, 5900, 6581,
  6698, 6699, 6700, 6953, 8120, 12072, 12989, 12991
];

function effectsForTypes(types) {
  const ids = new Set();
  for (const type of Object.values(types)) {
    for (const [id] of type.effects) ids.add(id);
  }
  return ids;
}

function selectEffects(effects, ids) {
  return Object.fromEntries([...ids].filter(id => Object.hasOwn(effects, id)).map(id => [id, effects[id]]));
}

function renderDogmaTypes(types) {
  const effectPatterns = new Map();
  const rows = Object.entries(types).map(([id, type]) => {
    const pattern = JSON.stringify(type.effects);
    if (!effectPatterns.has(pattern)) effectPatterns.set(pattern, effectPatterns.size);
    return JSON.stringify([Number(id), type.name, type.group, type.category, type.published,
      type.attributes, effectPatterns.get(pattern)]);
  });
  return `(() => {
  // Identical type effect lists share one read-only entry.
  const typeEffects = [${[...effectPatterns.keys()].join(',')}];
  const types = {};
  for (const [id, name, group, category, published, attributes, effectIndex] of [
${rows.map(row => `    ${row}`).join(',\n')}
  ]) {
    types[id] = { name, group, category, published, attributes, effects: typeEffects[effectIndex] };
  }
  return types;
})()`;
}

function renderParsedJSON(value) {
  // JSON uses double quotes, so a single-quoted JavaScript string avoids escaping them.
  const json = JSON.stringify(value).replace(/[\\'\u2028\u2029]/g, character => {
    if (character === '\u2028') return '\\u2028';
    if (character === '\u2029') return '\\u2029';
    return '\\' + character;
  });
  return "JSON.parse('" + json + "')";
}

function renderFittingLookup(lookup) {
  const groups = new Map();
  for (const [key, value] of Object.entries(lookup)) {
    const tag = JSON.stringify(value);
    if (!groups.has(tag)) groups.set(tag, [value]);
    groups.get(tag).push(Number(key));
  }
  return `unpackFittingLookup(${renderParsedJSON([...groups.values()])})`;
}

const fittingLookupDecoder = `function unpackFittingLookup(groups) {
  const lookup = {};
  for (const [value, ...ids] of groups) {
    for (const id of ids) lookup[id] = value;
  }
  return lookup;
}
`;

function renderEffectRecords(effects) {
  const records = Object.entries(effects);
  if (!records.length) return '';
  const fields = [...new Set(records.flatMap(([, effect]) => Object.keys(effect)))];
  const modifierFields = [...new Set(records.flatMap(([, effect]) =>
    (effect.modifierInfo ?? []).flatMap(modifier => Object.keys(modifier))))];
  if (fields.length > 30 || modifierFields.length > 30) {
    return `Object.assign(fittingDogma.effects, ${renderParsedJSON(effects)});\n`;
  }
  const pack = (record, keys) => {
    let mask = 0;
    const values = [];
    keys.forEach((key, index) => {
      if (record[key] === undefined) return;
      mask |= 1 << index;
      values.push(record[key]);
    });
    return [mask, ...values];
  };
  const rows = records.map(([id, effect]) => {
    const record = {
      ...effect,
      modifierInfo: effect.modifierInfo?.map(modifier => pack(modifier, modifierFields)) ?? effect.modifierInfo
    };
    return [Number(id), ...pack(record, fields)];
  });
  return `registerFittingDogmaEffects(${JSON.stringify(fields)}, ${JSON.stringify(modifierFields)}, ${renderParsedJSON(rows)});\n`;
}

function groupSharedShardEffects(shardEffects) {
  const owners = new Map();
  const packs = new Map();
  const packsByShard = new Map();
  for (const [shard, ids] of shardEffects) {
    for (const id of ids) {
      if (!owners.has(id)) owners.set(id, []);
      owners.get(id).push(shard);
    }
  }
  for (const [id, shards] of owners) {
    if (shards.length < 2) continue;
    // Keep a small number of files on the critical path for a typical fit.
    const categories = shards.map(shard => Number(shard.split('-')[0]));
    const pack = categories.includes(6) ? 'hulls'
      : categories.some(category => [7, 8, 32].includes(category)) ? 'equipment'
      : categories.includes(20) ? 'augmentations' : 'drones';
    if (!packs.has(pack)) packs.set(pack, []);
    packs.get(pack).push(id);
    for (const shard of shards) {
      shardEffects.get(shard).delete(id);
      if (pack !== 'hulls') {
        if (!packsByShard.has(shard)) packsByShard.set(shard, new Set());
        packsByShard.get(shard).add(pack);
      }
    }
  }
  return { packs, packsByShard: Object.fromEntries([...packsByShard].map(([shard, ids]) => [shard, [...ids]])) };
}

function renderFittingDogma({ release, attributes, effects, types, resourceEffects = {} }) {
  const core = {};
  const shards = new Map();
  const typeShards = {};
  const typeIdsByName = new Map();
  const duplicateNames = new Set();
  const boosterChoices = {};
  const fighterHulls = [];
  const fighterBombs = new Set(Object.values(types).filter(type => type.category === 87)
    .map(type => type.attributes[2324]).filter(Boolean));
  for (const [id, type] of Object.entries(types)) {
    if (type.category !== 16 && type.published) {
      const name = type.name.toLowerCase();
      if (typeIdsByName.has(name)) duplicateNames.add(name);
      typeIdsByName.set(name, Number(id));
    }
    if (type.category === 6 && type.attributes[2055] > 0) fighterHulls.push(Number(id));
    if (type.category === 20 && type.group === 303) {
      boosterChoices[id] = [type.name, type.published ? type.effects.map(([effect]) => effect) : null];
    }
    // Skills, tactical modes, and fighter payloads support multiple fits.
    if (type.category === 16 || type.group === 1306 || fighterBombs.has(Number(id))) {
      core[id] = type;
    } else {
      const shard = type.category === 20 && type.group === 303
        ? `20-booster-${Number(id) % 4}` : `${type.category}-${type.group % 8}`;
      if (!shards.has(shard)) shards.set(shard, {});
      shards.get(shard)[id] = type;
      typeShards[id] = shard;
    }
  }
  const header = `// CCP SDE ${release}. Generated by scripts/data/update-fitting-dogma.js.\n`;
  const sharedResourceEffects = {};
  const resourceEffectsByShard = new Map();
  for (const [key, record] of Object.entries(resourceEffects)) {
    const id = /^\d+$/.test(key) ? key : typeIdsByName.get(key);
    const shard = typeShards[id];
    if (!shard) {
      sharedResourceEffects[key] = record;
    } else {
      if (!resourceEffectsByShard.has(shard)) resourceEffectsByShard.set(shard, {});
      resourceEffectsByShard.get(shard)[key] = record;
    }
  }
  const sharedEffects = new Set([...sharedCalculationEffects, ...effectsForTypes(core)]);
  const shardEffects = new Map([...shards].map(([shard, records]) =>
    [shard, new Set([...effectsForTypes(records)].filter(id => !sharedEffects.has(id)))]));
  const { packs, packsByShard } = groupSharedShardEffects(shardEffects);
  const coreEffects = selectEffects(effects, new Set([...sharedEffects, ...(packs.get('hulls') ?? [])]));
  const attributeRules = Object.fromEntries(Object.entries(attributes).map(([id, { defaultValue, stackable }]) =>
    [id, { defaultValue, stackable }]));
  // Decode the large shared tables as JSON to reduce JavaScript compilation work.
  const files = new Map();
  files.set('fitting-dogma.js', header + `const fittingDogma = {
  release: ${JSON.stringify(release)},
  attributes: ${renderFittingLookup(attributeRules)},
  effects: {},
  resourceEffects: ${renderParsedJSON(sharedResourceEffects)},
  nameOverrides: new Map(${JSON.stringify([...duplicateNames].map(name => [name, typeIdsByName.get(name)]))}),
  typeShards: ${renderFittingLookup(typeShards)},
  effectPacksByShard: ${JSON.stringify(packsByShard)},
  boosterChoices: ${renderParsedJSON(boosterChoices)},
  fighterHulls: ${JSON.stringify(fighterHulls)},
  types: ${renderDogmaTypes(core)}
};

${fittingLookupDecoder}
function fittingDogmaTypeId(name) {
  return fittingDogma.nameOverrides.get(name) ?? fittingInventoryByName.get(name)?.[0];
}

// Each row stores a field-presence mask followed by the values for those fields.
function registerFittingDogmaEffects(fields, modifierFields, rows) {
  const unpack = (keys, mask, values, offset) => {
    const record = {};
    for (let index = 0; index < keys.length; index++) {
      if (mask & (1 << index)) record[keys[index]] = values[offset++];
    }
    return record;
  };
  for (const row of rows) {
    const effect = unpack(fields, row[1], row, 2);
    if (Array.isArray(effect.modifierInfo)) {
      effect.modifierInfo = effect.modifierInfo.map(modifier => unpack(modifierFields, modifier[0], modifier, 1));
    }
    fittingDogma.effects[row[0]] = effect;
  }
}
` + renderEffectRecords(coreEffects));
  for (const [shard, records] of shards) {
    const localResources = resourceEffectsByShard.get(shard);
    files.set(`fitting-dogma-types-${shard}.js`, header +
      renderEffectRecords(selectEffects(effects, shardEffects.get(shard))) +
      (localResources ? `Object.assign(fittingDogma.resourceEffects, ${renderParsedJSON(localResources)});\n` : '') +
      `Object.assign(fittingDogma.types, ${renderDogmaTypes(records)});\n`);
  }
  for (const [pack, ids] of packs) {
    if (pack === 'hulls') continue; // Every selectable hull needs this pack after Fitting requests its shared data.
    files.set(`fitting-dogma-effects-${pack}.js`, header + renderEffectRecords(selectEffects(effects, ids)));
  }
  files.set('fitting-dogma-attribute-definitions.js', header +
    `Object.assign(fittingDogma.attributes, ${renderParsedJSON(attributes)});\n`);
  return files;
}

async function generate() {
  if (!directory || !/^\d{8}T\d{6}Z$/.test(release ?? '')) {
    throw new Error('Supply the directory of CCP JSONL tables and their release ID.');
  }
  const table = createSdeTableReader(directory);
  const groups = new Map();
  for await (const group of table('groups')) groups.set(group.groupID, group.categoryID);
  const types = new Map();
  for await (const type of table('types')) {
    const category = groups.get(type.groupID);
    if (categories.has(category) && type.name?.en) {
      types.set(type.typeID, {
        name: type.name.en, group: type.groupID, category, published: Boolean(type.published), attributes: {}, effects: []
      });
    }
  }
  const effectIds = new Set(sharedCalculationEffects);
  for await (const dogma of table('typeDogma')) {
    const type = types.get(dogma.typeID);
    if (!type) continue;
    type.attributes = Object.fromEntries((dogma.dogmaAttributes ?? []).map(({ attributeID, value }) => [attributeID, value]));
    type.effects = (dogma.dogmaEffects ?? []).map(({ effectID, isDefault }) => [effectID, Boolean(isDefault)]);
    for (const [id] of type.effects) effectIds.add(id);
  }
  const attributes = {};
  for await (const { attributeID, name, defaultValue, stackable, highIsGood, unitID } of table('dogmaAttributes')) {
    attributes[attributeID] = { name, defaultValue, stackable, highIsGood, unitID };
  }
  const effects = {};
  for await (const effect of table('dogmaEffects')) {
    if (!effectIds.has(effect.effectID)) continue;
    const { name, effectCategoryID, guid, durationAttributeID, dischargeAttributeID, modifierInfo } = effect;
    effects[effect.effectID] = { name, effectCategoryID, guid, durationAttributeID, dischargeAttributeID, modifierInfo };
  }
  const missing = [...effectIds].filter(id => !effects[id]);
  if (missing.length) throw new Error('Missing Dogma effect definitions: ' + missing.join(', '));
  const resourceFile = path.join(__dirname, '../../data/fitting-resource-effects.js');
  const resourceEffects = runInNewContext(readFileSync(resourceFile, 'utf8') + '\nfittingResourceEffects',
    {}, { filename: resourceFile });
  for (const [name, source] of renderFittingDogma({ release, attributes, effects, types: Object.fromEntries(types), resourceEffects })) {
    writeFileSync(path.join(__dirname, '../../data', name), source);
  }
  const counts = {};
  for (const type of types.values()) counts[type.category] = (counts[type.category] ?? 0) + 1;
  console.log(JSON.stringify({ release, types: types.size, counts, effects: effectIds.size }));
}

if (require.main === module) generate().catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { renderFittingDogma, renderFittingLookup, fittingLookupDecoder };
