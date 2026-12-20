const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createSdeTableReader } = require('./sde-tables');
const { runInNewContext } = require('node:vm');
const { createItemAttributeFormatter } = require('./item-attributes');
const { renderItemDirectories, readDirectoryRows } = require('./item-directory');
const renderItemInfoShards = require('./item-info');

const [directory, release, clientCache] = process.argv.slice(2);
if (!directory || !/^\d{8}T\d{6}Z$/.test(release ?? '')) {
  throw new Error('Supply the directory of CCP JSONL tables and their release ID.');
}

const readTable = createSdeTableReader(directory);

async function buildItemCatalogue() {
  const categories = new Map();
  const groups = new Map();
  const skillNames = new Map();
  const scienceSkills = new Set();
  const typeNames = new Map();
  const typeIcons = new Map();
  const itemTypes = new Map();
  const items = [];
  for await (const category of readTable('categories')) categories.set(category.categoryID, category.name.en);
  for await (const group of readTable('groups')) groups.set(group.groupID, group);
  const groupNames = new Map([...groups].map(([id, group]) => [id, group.name.en]));
  const { bundleIcon, itemStats } = await createItemAttributeFormatter(readTable, { clientCache, groupNames, typeNames });
  const materialRecords = new Map();
  for await (const record of readTable('typeMaterials')) materialRecords.set(record.typeID, record.materials);
  const types = [];
  for await (const type of readTable('types')) types.push(type);
  for (const type of types) {
    if (groups.get(type.groupID)?.categoryID === 16 && type.name?.en) skillNames.set(type.typeID, type.name.en);
    if (type.groupID === 270) scienceSkills.add(type.typeID);
  }
  const activitySkills = activity => (activity.skills ?? [])
    .filter(({ typeID, level }) => level > 0 && skillNames.has(typeID))
    .map(({ typeID, level }) => [skillNames.get(typeID), level]);
  const moduleSource = readFileSync(join(__dirname, '../../data/module-details.js'), 'utf8');
  if (!moduleSource.startsWith(`// CCP Static Data Export ${release}.`)) {
    throw new Error('Refresh module details from the same SDE release before generating Items.');
  }
  const moduleData = { window: {} };
  runInNewContext(moduleSource, moduleData);
  const moduleIds = new Set(moduleData.window.eveModuleDetails.map(row => row[1]));
  const previous = { window: {} };
  for (const name of ['item-directory.js', 'blueprint-directory.js']) {
    const file = join(__dirname, '../../data', name);
    if (existsSync(file)) runInNewContext(readFileSync(file, 'utf8'), previous);
  }
  const previousIds = new Set([...readDirectoryRows(previous.window, 'eveItemDirectory'),
    ...readDirectoryRows(previous.window, 'eveBlueprintDirectory')].map(row => row[0]));
  // The directory generator supplies its own Skyhook silo entry.
  previousIds.delete(81933);
  const isDirectoryItem = type => {
    const category = groups.get(type.groupID)?.categoryID;
    return type.published && type.name?.en && category !== undefined && ![32, 66].includes(category) &&
      (category !== 7 || !moduleIds.has(type.typeID));
  };
  const materialIds = new Set(types.filter(isDirectoryItem).flatMap(type =>
    (materialRecords.get(type.typeID) ?? []).map(material => material.materialTypeID)));
  const directoryIds = new Set(types.filter(isDirectoryItem).map(type => type.typeID));
  const recipesByType = new Map();
  const recipesByBlueprint = new Map();
  const inventionByBlueprint = new Map();
  const researchByBlueprint = new Map();
  const reactionsByItem = new Map();
  for await (const blueprint of readTable('blueprints')) {
    const reaction = blueprint.activities?.reaction;
    if (reaction?.products?.length && directoryIds.has(blueprint.blueprintTypeID)) {
      const formulaId = blueprint.blueprintTypeID;
      const products = reaction.products.map(({ typeID, quantity }) => [typeID, quantity]);
      const materials = (reaction.materials ?? []).map(({ typeID, quantity }) => [typeID, quantity]);
      const directoryProducts = products.map(([id]) => id).filter(id => directoryIds.has(id));
      const recipe = [formulaId, products, reaction.time, materials, activitySkills(reaction)];
      for (const id of new Set([formulaId, ...directoryProducts])) {
        const recipes = reactionsByItem.get(id) ?? [];
        recipes.push(recipe);
        reactionsByItem.set(id, recipes);
      }
      for (const [id] of [...products, ...materials]) materialIds.add(id);
    }
    const activities = ['copying', 'research_material', 'research_time'];
    const baseTimes = activities.map(activity => blueprint.activities?.[activity]?.time ?? null);
    if (baseTimes.some(Number.isFinite)) researchByBlueprint.set(blueprint.blueprintTypeID, baseTimes);
    const invention = blueprint.activities?.invention;
    if (invention?.products?.length) {
      const chanceSkills = [...new Set((invention.skills ?? []).map(({ typeID }) => typeID))]
        .filter(id => scienceSkills.has(id) && skillNames.has(id)).map(id => skillNames.get(id));
      const encryption = chanceSkills.find(name => name.endsWith(' Encryption Methods'));
      inventionByBlueprint.set(blueprint.blueprintTypeID, [
        invention.products.map(({ typeID, quantity, probability }) => [typeID, quantity, probability]),
        invention.time,
        (invention.materials ?? []).map(({ typeID, quantity }) => [typeID, quantity]),
        activitySkills(invention),
        [chanceSkills.filter(name => !name.endsWith(' Encryption Methods')), encryption ?? null]
      ]);
    }
    const manufacturing = blueprint.activities?.manufacturing;
    if (!manufacturing?.products?.length) continue;
    const materials = (manufacturing.materials ?? []).map(({ typeID, quantity }) => [typeID, quantity]);
    if (directoryIds.has(blueprint.blueprintTypeID) ||
        manufacturing.products.some(({ typeID }) => directoryIds.has(typeID) || moduleIds.has(typeID))) {
      const products = manufacturing.products.map(({ typeID, quantity }) => [typeID, quantity]);
      recipesByBlueprint.set(blueprint.blueprintTypeID, [products, manufacturing.time, materials, activitySkills(manufacturing)]);
      materialIds.add(blueprint.blueprintTypeID);
      for (const [id] of [...products, ...materials]) materialIds.add(id);
    }
    for (const product of manufacturing.products) {
      if (!directoryIds.has(product.typeID)) continue;
      const recipes = recipesByType.get(product.typeID) ?? [];
      recipes.push([blueprint.blueprintTypeID, manufacturing.time, product.quantity, materials, activitySkills(manufacturing)]);
      recipesByType.set(product.typeID, recipes);
      materialIds.add(blueprint.blueprintTypeID);
      for (const [id] of materials) materialIds.add(id);
    }
  }
  for (const [id, [products, , materials]] of inventionByBlueprint) {
    if (!directoryIds.has(id) && !materialIds.has(id)) continue;
    for (const [relatedId] of [...products, ...materials]) materialIds.add(relatedId);
  }
  for (const type of types) {
    const group = groups.get(type.groupID);
    if (type.name?.en) typeNames.set(type.typeID, type.name.en);
    if (type.iconID) typeIcons.set(type.typeID, type.iconID);
    const directoryItem = isDirectoryItem(type);
    const linked = materialIds.has(type.typeID) || (!type.published && previousIds.has(type.typeID));
    if (!directoryItem && !(linked && type.name?.en && group)) continue;
    const description = (type.description?.en ?? '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').trim();
    const { volume, packagedVolume, capacity, mass } = type;
    itemTypes.set(type.typeID, { volume, packagedVolume, capacity, mass });
    items.push([type.typeID, type.name.en, group.categoryID, group.name.en, description,
      volume ?? null, packagedVolume ?? null, []]);
    if (!directoryItem) items.at(-1)[11] = true;
  }
  const itemsById = new Map(items.map(item => [item[0], item]));
  const decryptorIds = new Set(types.filter(type => type.groupID === 1304 && directoryIds.has(type.typeID))
    .map(type => type.typeID));
  const decryptors = [];
  const requirementSlots = [[182, 277], [183, 278], [184, 279], [1285, 1286], [1289, 1287], [1290, 1288]];
  for await (const dogma of readTable('typeDogma')) {
    const item = itemsById.get(dogma.typeID);
    if (!item) continue;
    const attributes = new Map(dogma.dogmaAttributes.map(({ attributeID, value }) => [attributeID, value]));
    if (decryptorIds.has(dogma.typeID)) {
      const modifiers = [1112, 1124, 1113, 1114].map(id => attributes.get(id));
      if (modifiers.every(Number.isFinite)) decryptors.push([dogma.typeID, ...modifiers]);
    }
    const requirements = requirementSlots.flatMap(([skillId, levelId]) => {
      const skill = skillNames.get(attributes.get(skillId));
      const level = attributes.get(levelId);
      return skill && Number.isInteger(level) && level >= 1 && level <= 5 ? [[skill, level]] : [];
    });
    item[7] = requirements;
    item[8] = itemStats(itemTypes.get(dogma.typeID), attributes, { includeMass: true });
  }
  const emptyAttributes = new Map();
  for (const item of items) {
    item[8] ??= itemStats(itemTypes.get(item[0]), emptyAttributes, { includeMass: true });
  }
  const relatedTypes = new Map();
  function registerRelatedType(id, module = false) {
    if (!relatedTypes.has(id)) {
      relatedTypes.set(id, [typeNames.get(id) ?? String(id), bundleIcon(typeIcons.get(id)) ?? null, module]);
    }
  }
  decryptors.sort(([a], [b]) => typeNames.get(a).localeCompare(typeNames.get(b), 'en'));
  for (const [id] of decryptors) registerRelatedType(id);
  // Reverse the SDE compatibility rules used by Modules so both directions agree.
  for (const [, moduleId, , , , , , tiers] of moduleData.window.eveModuleDetails) {
    for (const [, chargeIds] of tiers) {
      for (const chargeId of chargeIds) {
        const item = itemsById.get(chargeId);
        if (!item) continue;
        (item[9] ??= []).push(moduleId);
        registerRelatedType(moduleId, true);
      }
    }
  }
  for (const item of items) {
    const materials = materialRecords.get(item[0]);
    if (!item[11] && materials?.length) {
      item[10] = materials.map(({ materialTypeID, quantity }) => {
        registerRelatedType(materialTypeID);
        return [materialTypeID, quantity];
      });
    }
    const blueprintRecipe = recipesByBlueprint.get(item[0]);
    if (blueprintRecipe) {
      item[13] = blueprintRecipe;
      for (const [id] of [...blueprintRecipe[0], ...blueprintRecipe[2]]) registerRelatedType(id, moduleIds.has(id));
    }
    const invention = inventionByBlueprint.get(item[0]);
    if (invention) {
      item[14] = invention;
      for (const [id] of [...invention[0], ...invention[2]]) registerRelatedType(id, moduleIds.has(id));
      for (const outputId of new Set(invention[0].map(([id]) => id))) {
        const output = itemsById.get(outputId);
        if (!output) continue;
        (output[17] ??= []).push(item[0]);
        registerRelatedType(item[0]);
      }
    }
    const baseTimes = researchByBlueprint.get(item[0]);
    if (baseTimes) item[15] = baseTimes;
    const reactions = reactionsByItem.get(item[0]);
    if (reactions) {
      item[16] = reactions;
      for (const [formulaId, products, , ingredients] of reactions) {
        registerRelatedType(formulaId);
        for (const [id] of [...products, ...ingredients]) registerRelatedType(id, moduleIds.has(id));
      }
    }
    const recipes = recipesByType.get(item[0]);
    if (!recipes) continue;
    item[12] = recipes;
    for (const [blueprintId, , , ingredients] of recipes) {
      registerRelatedType(blueprintId);
      for (const [id] of ingredients) registerRelatedType(id, moduleIds.has(id));
    }
  }
  items.sort((a, b) => a[1].localeCompare(b[1], 'en'));
  const contents = `// CCP Static Data Export ${release}. Generated by scripts/data/update-item-catalogue.js.
window.eveItemCategories = ${JSON.stringify(Object.fromEntries(categories))};
window.eveItemRelatedTypes = ${JSON.stringify(Object.fromEntries(relatedTypes))};
window.eveInventionDecryptors = ${JSON.stringify(decryptors)};
window.eveItemCatalogue = [
${items.map(row => `  ${JSON.stringify(row)}`).join(',\n')}
];\n`;
  writeFileSync(join(__dirname, '../../data/item-catalogue.js'), contents);
  for (const [name, source] of Object.entries(renderItemDirectories(items, Object.fromEntries(categories), release))) {
    writeFileSync(join(__dirname, '../../data', name), source);
  }
  const infoDirectory = join(__dirname, '../../data/item-info');
  mkdirSync(infoDirectory, { recursive: true });
  renderItemInfoShards(items, Object.fromEntries(relatedTypes), release, moduleData.window.eveModuleRelatedItems)
    .forEach((source, index) => {
      writeFileSync(join(infoDirectory, `${index}.js`), source);
    });
  const industryDirectory = join(__dirname, '../../data/item-industry');
  mkdirSync(industryDirectory, { recursive: true });
  const industryFiles = renderItemInfoShards.renderItemIndustry(
    items, Object.fromEntries(relatedTypes), decryptors, release, moduleData.window.eveModuleDetails
  );
  for (const [name, source] of Object.entries(industryFiles)) writeFileSync(join(industryDirectory, name), source);
  console.log(`Generated ${items.filter(item => !item[11]).length} published non-module items and ${items.filter(item => item[11]).length} linked details.`);
}

buildItemCatalogue().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
