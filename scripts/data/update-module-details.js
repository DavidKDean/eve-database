const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createSdeTableReader } = require('./sde-tables');
const { runInNewContext } = require('node:vm');
const { createItemAttributeFormatter } = require('./item-attributes');
const { renderFittingModuleStats } = require('./fitting-module-stats');
const { renderModuleInfoShards } = require('./module-info');

const [directory, release, clientCache] = process.argv.slice(2);
if (!directory || !/^\d{8}T\d{6}Z$/.test(release ?? '')) {
  throw new Error('Supply the directory of CCP JSONL tables and their release ID.');
}

const readTable = createSdeTableReader(directory);

function descriptionText(text = '') {
  return text.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').trim();
}

async function buildModuleDetails() {
  const context = { window: {} };
  runInNewContext(readFileSync(join(__dirname, '../../data/planning-data.js'), 'utf8'), context);
  const modules = new Set(context.window.evePlanningData.modules.map(([name]) => name));
  const types = new Map();
  const typeNames = new Map();
  const typeIcons = new Map();
  const groupNames = new Map();
  const chargeGroups = new Set();
  const chargesByGroup = new Map();
  const chargesById = new Map();
  const metaGroups = new Map();
  for await (const meta of readTable('metaGroups')) metaGroups.set(meta.metaGroupID, meta.name.en);
  for await (const group of readTable('groups')) {
    groupNames.set(group.groupID, group.name.en);
    if (group.categoryID === 8) chargeGroups.add(group.groupID);
  }
  for await (const type of readTable('types')) {
    if (type.name?.en) typeNames.set(type.typeID, type.name.en);
    if (type.iconID) typeIcons.set(type.typeID, type.iconID);
    if (type.published && modules.has(type.name?.en)) types.set(type.typeID, type);
    if (type.published && type.name?.en && chargeGroups.has(type.groupID)) {
      const charge = { id: type.typeID, volume: type.volume, meta: type.metaGroupID ?? type.techLevel ?? 1 };
      if (!chargesByGroup.has(type.groupID)) chargesByGroup.set(type.groupID, []);
      chargesByGroup.get(type.groupID).push(charge);
      chargesById.set(type.typeID, charge);
    }
  }

  const { bundleIcon, itemStats } = await createItemAttributeFormatter(readTable, { clientCache, groupNames, typeNames });

  function skillRequirements(values) {
    return [[182, 277], [183, 278], [184, 279], [1285, 1286], [1289, 1287], [1290, 1288]]
      .flatMap(([skill, rank]) => {
        const name = typeNames.get(values.get(skill));
        const level = values.get(rank);
        return name && level >= 1 && level <= 5 ? [[name, level]] : [];
      });
  }

  const industry = new Map();
  const inventedBlueprints = new Set();
  for await (const blueprint of readTable('blueprints')) {
    for (const { typeID } of blueprint.activities?.invention?.products ?? []) inventedBlueprints.add(typeID);
    const activity = blueprint.activities?.manufacturing;
    const skills = (activity?.skills ?? [])
      .filter(({ typeID, level }) => level > 0 && typeNames.has(typeID))
      .map(({ typeID, level }) => [typeNames.get(typeID), level]);
    for (const product of activity?.products ?? []) {
      if (!types.has(product.typeID)) continue;
      const recipes = industry.get(product.typeID) ?? [];
      recipes.push([typeNames.get(blueprint.blueprintTypeID) ?? String(blueprint.blueprintTypeID),
        activity.time, product.quantity, (activity.materials ?? []).map(({ typeID, quantity }) => [typeID, quantity]), skills,
        blueprint.blueprintTypeID]);
      industry.set(product.typeID, recipes);
    }
  }

  const details = [];
  const chargeRules = new Map();
  const chargeGroupAttributes = [604, 605, 606, 609, 610];
  const launcherGroupAttributes = [137, 602, 603, 2076, 2077, 2078];
  for await (const dogma of readTable('typeDogma')) {
    const type = types.get(dogma.typeID);
    const charge = chargesById.get(dogma.typeID);
    if (!type && !charge) continue;
    const values = new Map(dogma.dogmaAttributes.map(({ attributeID, value }) => [attributeID, value]));
    if (charge) {
      charge.size = values.get(128);
      charge.launchers = launcherGroupAttributes.map(id => values.get(id)).filter(group => group > 0);
    }
    if (!type) continue;
    const groups = chargeGroupAttributes.map(id => values.get(id)).filter(group => group > 0);
    if (groups.length) chargeRules.set(type.typeID, { size: values.get(128), groups });
    details.push([type.name.en, type.typeID, groupNames.get(type.groupID),
      descriptionText(type.description?.en), itemStats(type, values), skillRequirements(values), industry.get(type.typeID) ?? []]);
  }
  const reprocessing = new Map();
  for await (const record of readTable('typeMaterials')) {
    if (types.has(record.typeID)) reprocessing.set(record.typeID,
      record.materials.map(({ materialTypeID, quantity }) => [materialTypeID, quantity]));
  }
  const relatedItems = new Map();
  function registerItem(id) {
    if (relatedItems.has(id)) return;
    relatedItems.set(id, [typeNames.get(id) ?? String(id), bundleIcon(typeIcons.get(id)) ?? null]);
  }
  for (const detail of details) {
    const type = types.get(detail[1]);
    const rule = chargeRules.get(type.typeID);
    const compatibility = new Map();
    for (const group of new Set(rule?.groups)) {
      for (const charge of chargesByGroup.get(group) ?? []) {
        if (rule.size > 0 && charge.size !== rule.size) continue;
        if (charge.launchers?.length && !charge.launchers.includes(type.groupID)) continue;
        if (type.capacity > 0 && charge.volume > type.capacity) continue;
        registerItem(charge.id);
        if (!compatibility.has(charge.meta)) compatibility.set(charge.meta, []);
        compatibility.get(charge.meta).push(charge.id);
      }
    }
    const compatibleCharges = [...compatibility].sort(([a], [b]) => a - b)
      .map(([meta, ids]) => [metaGroups.get(meta) ?? 'Other',
        ids.sort((a, b) => typeNames.get(a).localeCompare(typeNames.get(b), 'en'))]);
    const materials = reprocessing.get(type.typeID) ?? [];
    for (const [id] of materials) registerItem(id);
    for (const [, , , recipeMaterials, , blueprintId] of detail[6]) {
      registerItem(blueprintId);
      for (const [id] of recipeMaterials) registerItem(id);
    }
    detail.push(compatibleCharges, materials);
  }
  const relatedDogma = new Map();
  for await (const dogma of readTable('typeDogma')) {
    if (relatedItems.has(dogma.typeID)) relatedDogma.set(dogma.typeID,
      new Map(dogma.dogmaAttributes.map(({ attributeID, value }) => [attributeID, value])));
  }
  for await (const type of readTable('types')) {
    const record = relatedItems.get(type.typeID);
    if (!record) continue;
    const values = relatedDogma.get(type.typeID) ?? new Map();
    record.push(groupNames.get(type.groupID), descriptionText(type.description?.en), itemStats(type, values), skillRequirements(values));
  }
  details.sort(([a], [b]) => a.localeCompare(b, 'en'));
  const inventableModuleBlueprints = [...new Set(details.flatMap(row => row[6].map(recipe => recipe[5])))]
    .filter(id => inventedBlueprints.has(id));
  const contents = `// CCP Static Data Export ${release}. Generated by scripts/data/update-module-details.js.
window.eveModuleDetails = [
${details.map(row => `  ${JSON.stringify(row)}`).join(',\n')}
];
window.eveModuleRelatedItems = ${JSON.stringify(Object.fromEntries(relatedItems))};
window.eveInventableModuleBlueprints = ${JSON.stringify(inventableModuleBlueprints)};\n`;
  writeFileSync(join(__dirname, '../../data', 'module-details.js'), contents);
  const moduleInfoDirectory = join(__dirname, '../../data/module-info');
  mkdirSync(moduleInfoDirectory, { recursive: true });
  for (const [name, source] of renderModuleInfoShards(details, Object.fromEntries(relatedItems), release)) {
    writeFileSync(join(moduleInfoDirectory, name), source);
  }
  writeFileSync(join(__dirname, '../../data', 'fitting-module-stats.js'), renderFittingModuleStats(details, release));
  console.log(`Generated details for ${details.length} of ${modules.size} modules.`);
}

buildModuleDetails().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
