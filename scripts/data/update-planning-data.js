const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { createSdeTableReader } = require('./sde-tables');
const { readClientSkillOrder, orderSkillRequirements } = require('./client-skill-order');

const [directory, release, clientCache] = process.argv.slice(2);
const clientSkillOrders = clientCache ? readClientSkillOrder(clientCache) : null;
const slotEffects = ['loPower', 'medPower', 'hiPower', 'rigSlot', 'subSystem'];
const slotAttributes = ['lowSlots', 'medSlots', 'hiSlots', 'rigSlots', 'maxSubSystems'];
const subsystemBonuses = ['lowSlotModifier', 'medSlotModifier', 'hiSlotModifier', null, null];
const trainingAttributes = new Map([[164, 'charisma'], [165, 'intelligence'], [166, 'memory'],
  [167, 'perception'], [168, 'willpower']]);

const readTable = createSdeTableReader(directory);

async function buildPlanningData() {
  if (!directory || !/^\d{8}T\d{6}Z$/.test(release ?? '')) {
    throw new Error('Supply the directory of CCP JSONL tables and their release ID.');
  }
  const attributes = new Map();
  const attributeDetails = new Map();
  for await (const row of readTable('dogmaAttributes')) {
    attributes.set(row.name, row.attributeID);
    attributeDetails.set(row.attributeID, row);
  }
  const effects = new Map();
  for await (const row of readTable('dogmaEffects')) effects.set(row.name, row.effectID);
  for (const name of [...slotAttributes, 'primaryAttribute', 'secondaryAttribute', 'skillTimeConstant']) {
    if (!attributes.has(name)) throw new Error(`Missing CCP dogma attribute ${name}`);
  }
  for (const name of [...slotEffects, 'turretFitted', 'launcherFitted']) {
    if (!effects.has(name)) throw new Error(`Missing CCP dogma effect ${name}`);
  }

  const categories = new Map();
  const groupNames = new Map();
  for await (const group of readTable('groups')) {
    categories.set(group.groupID, group.categoryID);
    groupNames.set(group.groupID, group.name?.en);
  }
  const types = new Map();
  const drones = [];
  for await (const type of readTable('types')) {
    const category = categories.get(type.groupID);
    if (!type.published || !type.name?.en) continue;
    if ([18, 87].includes(category)) drones.push(type.name.en);
    else if ([6, 7, 16, 32].includes(category)) {
      types.set(type.typeID, { name: type.name.en, category, group: type.groupID,
        description: type.description?.en, volume: type.volume });
    }
  }

  const hulls = [];
  const modules = [];
  const skills = [];
  for await (const dogma of readTable('typeDogma')) {
    const type = types.get(dogma.typeID);
    if (!type) continue;
    const values = new Map(dogma.dogmaAttributes?.map(row => [row.attributeID, row.value]));
    const get = name => values.get(attributes.get(name));
    if (type.category === 6) {
      hulls.push([type.name, ...slotAttributes.map(name => get(name) ?? 0),
        get('turretSlotsLeft') ?? 0, get('launcherSlotsLeft') ?? 0, get('rigSize') ?? 0,
        get('upgradeCapacity') ?? 0, dogma.typeID,
        ...((values.get(2055) ?? 0) > 0 ? [true] : [])]);
    } else if (type.category === 16) {
      const requirements = Array.from({ length: 6 }, (_, i) =>
        [get(`requiredSkill${i + 1}`), get(`requiredSkill${i + 1}Level`)]
      ).filter(([id, level]) => id > 0 && level > 0);
      const bonuses = [...values].flatMap(([id, value]) => {
        const item = attributeDetails.get(id);
        if (!item?.published || !item.displayName?.en || (!value && !item.displayWhenZero) ||
            /^(requiredSkill|primaryAttribute|secondaryAttribute|skillTimeConstant|skillLevel|skillPoints)/.test(item.name)) return [];
        const suffix = { 1: ' m', 104: '×', 105: '%', 121: '%', 127: '%' }[item.unitID];
        if (suffix === undefined && item.unitID !== undefined && ![138, 139].includes(item.unitID)) return [];
        return [[item.displayName.en, `${value}${suffix ?? ''}`]];
      });
      skills.push([dogma.typeID, type.name, get('skillTimeConstant') ?? null,
        trainingAttributes.get(get('primaryAttribute')) ?? null,
        trainingAttributes.get(get('secondaryAttribute')) ?? null,
        orderSkillRequirements(clientSkillOrders, dogma.typeID, requirements),
        { description: type.description, category: groupNames.get(type.group), volume: type.volume, bonuses }]);
    } else {
      const activeEffects = new Set(dogma.dogmaEffects?.map(row => row.effectID));
      const rack = slotEffects.findIndex(effect => activeEffects.has(effects.get(effect)));
      if (rack < 0) continue;
      const hardpoint = activeEffects.has(effects.get('turretFitted')) ? 1 :
        activeEffects.has(effects.get('launcherFitted')) ? 2 : 0;
      const common = [type.name, rack, hardpoint];
      if (rack === 3) common.push(get('rigSize') ?? 0, get('upgradeCost') ?? 0);
      if (rack === 4) common.push(subsystemBonuses.map(name => get(name) ?? 0),
        get('turretHardPointModifier') ?? 0, get('launcherHardPointModifier') ?? 0, type.group,
        get('fitsToShipType') ?? 0);
      modules.push({ row: common, id: dogma.typeID });
    }
  }
  const alphabetical = (a, b) => a[0].localeCompare(b[0], 'en');
  const lines = rows => rows.map(row => `    ${JSON.stringify(row)}`).join(',\n');
  const alphaLimits = new Map();
  for await (const grade of readTable('cloneGrades')) {
    if (!grade.name.startsWith('Alpha ')) continue;
    for (const { typeID, level } of grade.skills) {
      alphaLimits.set(typeID, Math.max(alphaLimits.get(typeID) ?? 0, level));
    }
  }
  if (!alphaLimits.size) throw new Error('Missing CCP Alpha clone skill limits.');
  modules.sort((a, b) => alphabetical(a.row, b.row));
  const moduleData = require('./planning-modules').renderPlanningModules(modules.map(({ row }) => row));
  const contents = `// EVE Static Data Export ${release}. Generated by scripts/data/update-planning-data.js.
window.evePlanningData = {
  alphaSkillLimits: [
${lines([...alphaLimits].sort((a, b) => a[0] - b[0]))}
  ],
  hulls: [
${lines(hulls.sort(alphabetical))}
  ],
${moduleData}  moduleTypeIds: ${JSON.stringify(modules.map(({ id }) => id))},
  drones: [
${lines(drones.sort((a, b) => a.localeCompare(b, 'en')))}
  ],
  skills: [
${lines(skills.sort((a, b) => a[0] - b[0]))}
  ]
};\n`;
  writeFileSync(path.join(__dirname, '../..', 'data', 'planning-data.js'), contents);
  console.log(`Generated ${hulls.length} hulls, ${modules.length} modules, ${drones.length} drones and fighters, and ${skills.length} skills.`);
}

buildPlanningData().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
