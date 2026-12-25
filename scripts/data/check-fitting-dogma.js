const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { renderFittingModuleStats } = require('./fitting-module-stats');
const { unpackCatalogueData } = require('./catalogue-payload');

const appRoot = process.argv.indexOf('--app-root');
const root = appRoot === -1 ? path.join(__dirname, '../..') : path.resolve(process.argv[appRoot + 1]);
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({});
context.window = context;
vm.runInContext(read('data/fitting-dogma.js'), context, { filename: 'data/fitting-dogma.js' });
const effectPacks = vm.runInContext('Array.from(new Set(Object.values(fittingDogma.effectPacksByShard).flat()))', context);
for (const pack of effectPacks) {
  const file = `data/fitting-dogma-effects-${pack}.js`;
  vm.runInContext(read(file), context, { filename: file });
}
const dogmaShards = vm.runInContext('Array.from(new Set(Object.values(fittingDogma.typeShards)))', context);
for (const shard of dogmaShards) {
  const file = `data/fitting-dogma-types-${shard}.js`;
  vm.runInContext(read(file), context, { filename: file });
}
for (const file of ['data/ship-data.js', 'data/module-details.js',
  'data/fitting-items.js', 'data/fitting-cargo-items.js', 'data/fitting-resource-effects.js', 'data/fitting-implant-effects.js',
  'data/planning-data.js', 'js/training-plans.js', 'js/fitting-calculations.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
if (typeof context.eveFittingCargoPayload === 'string') {
  context.fittingCargoInventory = unpackCatalogueData(context.eveFittingCargoPayload);
}
if (typeof context.eveFittingInventoryPayload === 'string') {
  const [catalog, capacities] = unpackCatalogueData(context.eveFittingInventoryPayload);
  context.fittingInventoryCatalog = catalog;
  context.fittingBayCapacities = capacities;
  context.fittingInventoryByName = new Map(catalog.map(row => [row[1].toLowerCase(), row]));
}
const nameMismatches = vm.runInContext(`Array.from(new Map(Object.entries(fittingDogma.types)
  .filter(([, type]) => type.category !== 16 && type.published)
  .map(([id, type]) => [type.name.toLowerCase(), Number(id)])))
  .filter(([name, id]) => (typeof fittingDogmaTypeId === 'function'
    ? fittingDogmaTypeId(name) : fittingDogma.typeIdsByName.get(name)) !== id)`, context);
assert.equal(nameMismatches.length, 0,
  `Fitting inventory and Dogma type names differ: ${JSON.stringify(nameMismatches.slice(0, 5))}`);
assert.deepEqual(vm.runInContext('fittingDogma.resourceEffects', context), vm.runInContext('fittingResourceEffects', context),
  'Fitting Dogma files must preserve the reference resource modifiers.');
const fit = vm.runInContext(`({
  dogma: fittingDogma, capacitor: fittedDogmaCapacitor, simulate: fittingCapacitor,
  projectedEcm: fittingProjectedEcm,
  tackle: fittingSubsystemTackleStats,
  cloak: fittingSubsystemCloakStats,
  nosferatu: fittingNosferatuStats,
  projectedDampening: fittingProjectedDampening, tacticalMultiplier: fittingTacticalMultiplier, tacticalWeapons: fittingWeaponStats, projectedDisruption: fittingProjectedWeaponDisruption, stacking: fittingStackingFactor, operational: fittingOperationalStats, incomingRepair: fittingIncomingRepair, resistance: fittedDamageResistance,
  projectedCapacitor: fittingProjectedCapacitor, navigationMultiplier: fittingNavigationMultiplier,
  mixedDroneFlight: fittingMixedDroneFlight, fighters: fittingFighterStats, mixedFighterFlight: fittingMixedFighterFlight,
  bayUsage: fittingBayUsage, hasFighterBay: fittingHasFighterBay,
  triageFuel: fittingTriageFuel,
  hullResistance: fittingHullResistanceMultipliers, dps: fittingDps,
  hullAttributes: fittedDogmaHullAttributes, cycle: fittingDogmaCycle, cycleModifiers: fittingDogmaCycleModifiers
})`, context);
const moduleDetailsRelease = read('data/module-details.js').match(/\b\d{8}T\d{6}Z\b/)[0];
function readModuleStats(source) {
  const stats = vm.createContext({});
  stats.window = stats;
  vm.runInContext(source, stats);
  return typeof stats.eveFittingModuleStatsPayload === 'string'
    ? unpackCatalogueData(stats.eveFittingModuleStatsPayload)
    : JSON.parse(vm.runInContext('JSON.stringify(fittingModuleStats)', stats));
}
assert.deepEqual(readModuleStats(read('data/fitting-module-stats.js')),
  readModuleStats(renderFittingModuleStats(context.window.eveModuleDetails, moduleDetailsRelease)),
  'Regenerate the compact fitting module stats with the full module details.');
if (process.argv.includes('--coverage')) {
  const attributeFile = 'data/fitting-dogma-attribute-definitions.js';
  vm.runInContext(read(attributeFile), context, { filename: attributeFile });
  const migrated = vm.runInContext('fittingCapacitorEffects', context);
  const defense = vm.runInContext('fittingDefenseEffects', context);
  const navigation = vm.runInContext('new Set([...fittingNavigationEffects, ...fittingSubsystemNavigationEffects, 61, 3808, 2422])', context);
  const weapon = vm.runInContext(`new Set([...fittingWeaponRoleEffects, ...fittingWeaponPrimaryEffects,
    ...fittingWeaponHullEffects.keys(), ...fittingWeaponSubsystemEffects])`, context);
  const targeting = vm.runInContext('fittingTargetingEffects', context);
  const passiveTargeting = vm.runInContext('fittingPassiveTargetingEffects', context);
  const references = new Map();
  for (const type of Object.values(fit.dogma.types)) {
    for (const [id] of type.effects) references.set(id, (references.get(id) ?? 0) + 1);
  }
  const effects = Object.entries(fit.dogma.effects).map(([id, effect]) => ({
    id: Number(id), name: effect.name, types: references.get(Number(id)),
    defaultCycleSource: Boolean(effect.durationAttributeID && effect.dischargeAttributeID),
    modifiers: (effect.modifierInfo ?? []).map(modifier => ({
      ...modifier,
      attribute: fit.dogma.attributes[modifier.modifiedAttributeID]?.name,
      directRule: weapon.has(Number(id)) && [6, 37, 51, 54, 64, 114, 116, 117, 118, 158, 160, 281, 653, 654, 1795, 2734].includes(modifier.modifiedAttributeID)
        ? 'hull and subsystem weapon bonuses'
        : modifier.domain === 'shipID' && modifier.func === 'ItemModifier' ?
        migrated.has(Number(id)) && [55, 482].includes(modifier.modifiedAttributeID) ? 'capacitor'
          : defense.has(Number(id)) && [9, 263, 265, 479].includes(modifier.modifiedAttributeID) ? 'defense'
          : navigation.has(Number(id)) && [37, 38, 70, 552, 600].includes(modifier.modifiedAttributeID) ? 'navigation and cargo'
          : targeting.has(Number(id)) && [76, 564].includes(modifier.modifiedAttributeID) ? 'targeting skills'
          : Number(id) === 2670 && [76, 564, 208, 209, 210, 211].includes(modifier.modifiedAttributeID) ? 'active sensor boosters'
          : passiveTargeting.has(Number(id)) ? 'passive targeting modules and rigs' : null
        : null
    }))
  }));
  console.log(JSON.stringify({ release: fit.dogma.release, effects }, null, 2));
  process.exit(0);
}
const { ships } = context.window.sdeShipData;
for (const shard of new Set(ships.map(ship => ship.typeId % context.eveShipAttributeShardCount))) {
  if (!Number.isInteger(shard)) continue;
  const file = `data/ship-attributes/${shard}.js`;
  vm.runInContext(read(file), context, { filename: file });
}
for (const ship of ships) ship.page.attributes ??= context.window.readSdeShipAttributes(ship.typeId);
const byName = new Map(context.window.eveModuleDetails.map(record => [record[0], record]));

// Relevant active ranks from the screenshot regression fits.
const pilot = new Map(Object.entries({
  'capacitor management': 3, 'capacitor systems operation': 3,
  'caldari frigate': 3, 'amarr battlecruiser': 3, 'afterburner': 3,
  'high speed maneuvering': 1, 'repair systems': 3, 'remote armor repair systems': 2,
  'spaceship command': 4, 'evasive maneuvering': 1, 'acceleration control': 1,
  'navigation': 4, 'mechanics': 3, 'hull upgrades': 4, 'shield management': 3, 'shield operation': 3,
  'cpu management': 4, 'power grid management': 4, 'weapon upgrades': 3, 'energy grid upgrades': 4,
  'shield upgrades': 4, 'electronics upgrades': 3, 'drones': 5, 'drone avionics': 4, 'drone interfacing': 3, 'medium drone operation': 1,
  'long range targeting': 3, 'signature analysis': 3, 'gunnery': 4, 'rapid firing': 3,
  'controlled bursts': 3, 'propulsion jamming': 2, 'amarr destroyer': 3
}));
const rank = name => pilot.get(name) ?? 0;
const skillRank = id => rank(fit.dogma.types[id].name.toLowerCase());
const displayedHullStats = vm.runInContext('fittingDogmaHullStats', context);
const fittingHullIds = vm.runInContext('evePlanningData.hulls.map(hull => hull[10])', context);
const shipsByTypeId = new Map(ships.map(ship => [ship.typeId, ship]));
// Check unfitted ship pages against the independent fitting export, before applying pilot skills.
for (const ship of ships) {
  const base = fit.dogma.types[ship.typeId].attributes;
  const rows = new Map(ship.page.attributes.flatMap(group => group.values));
  const checkBase = (label, value, unit = '') => {
    const expected = value.toLocaleString('en-US', { maximumFractionDigits: 3 }) + unit;
    assert.equal(rows.get(label), expected, ship.name + ': ' + label);
  };
  checkBase('Maximum velocity', base[37], ' m/sec');
  checkBase('Maximum target range', base[76] / 1000, ' km');
  const cargo = context.fittingBayCapacities[ship.typeId][0];
  if (cargo || rows.has('Capacity')) checkBase('Capacity', cargo, ' m³');
  if (base[3020]) checkBase('Frigate Escape Bay', base[3020]);
  if (base[188]) checkBase('Cargo Scan Resistance', base[188] * 100, '%');
  if (base[2253] !== undefined) checkBase('ECM Resistance', (1 - base[2253]) * 100, '%');
  if (base[6463] !== undefined) checkBase('Remote Capacitor Transmitter Impedance', (1 - base[6463]) * 100, '%');
  if (base[3133]) {
    checkBase('Conduit Jump Passenger Count', base[3133]);
    checkBase('Conduit Jump Consumption Amount', base[3131], ' units');
  }
  if (base[3105]) assert.ok(rows.get('Recloner Consumption Type'), ship.name + ': missing recloner fuel');
  if (base[2055]) {
    checkBase('Fighter Hangar Capacity', base[2055], ' m³');
    checkBase('Launch Tubes', base[2216]);
  }
}
for (const id of fittingHullIds) {
  const ship = shipsByTypeId.get(id);
  assert.ok(ship, `Missing fitting hull page for ${id}`);
  const capacitor = fit.capacitor(id, [], () => 0);
  assert.ok(capacitor?.capacity > 0 && capacitor.recharge > 0, `Missing capacitor stats for ${ship.name}`);
  const fitted = fit.hullAttributes(id, [], () => 0);
  for (const { values } of ship.page.attributes) {
    for (const [label] of values) {
      const [attribute] = displayedHullStats[label.toLowerCase()] ?? [];
      if (attribute !== undefined) assert.ok(Number.isFinite(fitted.get(attribute)), `${ship.name} has no Dogma ${label}`);
    }
  }
}

const entry = (name, count = 1) => {
  const details = byName.get(name);
  assert.ok(details, name);
  return { name, group: details[2], count, activeCount: count, attributes: new Map(details[4]) };
};
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);

const capacitorModuleNames = vm.runInContext('new Set(evePlanningData.modules.map(([name]) => name))', context);
const weaponTypes = vm.runInContext('new Set(evePlanningData.modules.filter(([, , hardpoint]) => hardpoint).map(([name]) => name))', context);
const dogmaType = vm.runInContext('fittingDogmaType', context);
const parseSeconds = vm.runInContext('fittingStatSeconds', context);
for (const [name, , , , fields] of context.window.eveModuleDetails) {
  if (!capacitorModuleNames.has(name)) continue;
  const attributes = new Map(fields);
  const cost = Number.parseFloat(String(attributes.get('Activation Cost')).replaceAll(',', ''));
  const time = parseSeconds(attributes.get('Activation time / duration') ?? attributes.get('Rate of fire'));
  if (cost > 0 && time > 0) assert.ok(fit.cycle(name), `${name} is missing a Dogma capacitor cycle`);
  if (weaponTypes.has(name) && parseSeconds(attributes.get('Rate of fire')) > 0) {
    assert.ok(dogmaType(name)?.attributes[51] > 0, `${name} is missing a Dogma weapon cycle`);
  }
}

const fittingCycle = (name, skills, ship) => fit.cycleModifiers(name, fit.cycle(name), [], skill => skills[skill] ?? 0, ship);
for (const [name, duration, energy] of [
  ['Capital Asteroid Ore Compressor I', 60, 1500],
  ['Jump Portal Generator I', 60, 1000],
  ['Covert Jump Portal Generator I', 20, 100],
  ['Mining Foreman Link - Harvester Capacitor Efficiency I', 10, 25]
]) {
  const cycle = fittingCycle(name, {});
  close(cycle.duration, duration);
  close(cycle.energy, energy);
}
const afterburnerSkills = fittingCycle('10MN Monopropellant Enduring Afterburner', { afterburner: 3, 'fuel conservation': 2 });
close(afterburnerSkills.duration, 8.5);
close(afterburnerSkills.energy, 33.6);
const mwdSkills = fittingCycle('5MN Y-T8 Compact Microwarpdrive', { 'high speed maneuvering': 4, afterburner: 5, 'fuel conservation': 5 });
close(mwdSkills.duration, 10);
close(mwdSkills.energy, 36);
const reactiveCycle = fittingCycle('Reactive Armor Hardener', { 'resistance phasing': 4 });
close(reactiveCycle.duration, 6);
close(reactiveCycle.energy, 16.8);
const heatedReactiveCycle = fit.cycleModifiers('Reactive Armor Hardener', fit.cycle('Reactive Armor Hardener'),
  [], skill => skill === 'resistance phasing' ? 4 : 0, undefined, true);
close(heatedReactiveCycle.duration, 5.1);
close(heatedReactiveCycle.energy, 16.8);
for (const [typeId, skill] of [[586, 'minmatar frigate'], [605, 'caldari frigate'], [607, 'gallente frigate'],
  [2998, 'ore hauler'], [29248, 'amarr frigate']]) {
  close(fittingCycle('Salvager I', { [skill]: 4 }, { typeId }).duration, 8);
}

const localRepairer = entry('Small Armor Repairer I');
const gallenteRank = name => name.startsWith('gallente ') ? 3 : rank(name);
const incursus = ships.find(ship => ship.name === 'Incursus');
// Pyfa v2.70.1, Vorrogoth, one active Small Armor Repairer I, raw HP mode.
assert.equal(fit.operational(new Map(), [localRepairer], gallenteRank, incursus.typeId).armorRepair.toFixed(1), '16.6');
assert.equal(fit.simulate(300, 120, [localRepairer], gallenteRank, incursus).drain.toFixed(2), '7.84');
const heatedRepairer = { ...localRepairer, overheatedCount: 1 };
assert.equal(fit.operational(new Map(), [heatedRepairer], gallenteRank, incursus.typeId).armorRepair.toFixed(1), '21.4');
assert.equal(fit.simulate(300, 120, [heatedRepairer], gallenteRank, incursus).drain.toFixed(2), '9.23');
const mixedHeatRepairers = [{ ...heatedRepairer, count: 2, activeCount: 2 }];
close(fit.operational(new Map(), mixedHeatRepairers, gallenteRank, incursus.typeId).armorRepair,
  69 * 1.225 / 5.1 + 69 * 1.225 * 1.1 / 4.335);
close(fit.simulate(300, 120, mixedHeatRepairers, gallenteRank, incursus).drain, 40 / 5.1 + 40 / 4.335);
const heatedShieldBooster = { ...entry('Small Shield Booster I'), overheatedCount: 1 };
assert.equal(fit.operational(new Map(), [heatedShieldBooster], rank).shieldBoost.toFixed(1), '16.8');
assert.equal(fit.simulate(300, 120, [heatedShieldBooster], rank, incursus).drain.toFixed(1), '11.8');
const incursusRig = entry('Small Auxiliary Nano Pump I');
const riggedIncursus = [localRepairer, incursusRig];
// Dogma effect 1281 grants 15% repair amount to modules requiring Repair Systems.
close(fit.operational(new Map(), riggedIncursus, gallenteRank, incursus.typeId).armorRepair,
  69 * 1.225 * 1.15 / 5.1);
close(fit.simulate(300, 120, riggedIncursus, gallenteRank, incursus).drain, 40 / 5.1);
close(fit.operational(new Map(), [{ ...localRepairer, activeCount: 0 }, incursusRig], gallenteRank,
  incursus.typeId).armorRepair, 0);
for (const name of ['Incursus', 'Brutix', 'Myrmidon', 'Hyperion']) {
  const hull = ships.find(ship => ship.name === name);
  close(fit.operational(new Map(), [localRepairer], gallenteRank, hull.typeId).armorRepair, 69 * 1.225 / 5.1);
  close(fit.operational(new Map(), [localRepairer], rank, hull.typeId).armorRepair, 69 / 5.1);
  close(fit.operational(new Map(), [{ ...localRepairer, activeCount: 0 }], gallenteRank, hull.typeId).armorRepair, 0);
  close(fit.simulate(300, 120, [localRepairer], gallenteRank, hull).drain, 40 / 5.1);
}
const vargur = ships.find(ship => ship.name === 'Vargur');
close(fit.operational(new Map(), [localRepairer], name => name === 'marauders' ? 3 : rank(name),
  vargur.typeId).armorRepair, 69 * 1.15 / 5.1);
// Pyfa v2.70.1, All 5, with one active Small Armor Repairer I.
for (const [name, resonance, repair] of [
  ['Brutix', .675, '31.2'], ['Myrmidon', .675, '31.2'], ['Hyperion', .675, '31.2'],
  ['Vargur', (.3 + .9 + .75 + .56875) / 4, '30.4']
]) {
  const hull = ships.find(ship => ship.name === name);
  const stats = fit.operational(new Map(), [localRepairer], () => 5, hull.typeId);
  assert.equal((stats.armorRepair / resonance).toFixed(1), repair);
  assert.equal(fit.simulate(300, 120, [localRepairer], () => 5, hull).drain.toFixed(2), '8.89');
}

function run(name, modules, capacity, recharge, drain, time) {
  const ship = ships.find(record => record.name === name);
  const dogma = fit.capacitor(ship.typeId, modules, skillRank);
  close(dogma.capacity, capacity);
  close(dogma.recharge, recharge);
  const calculate = () => fit.simulate(dogma.capacity, dogma.recharge,
    modules.filter(module => module.activeCount).map(module => ({ ...module, count: module.activeCount })), rank, ship, modules);
  const active = calculate();
  assert.equal((active.peak - active.drain).toFixed(1), drain);
  assert.equal(Math.floor(active.seconds), time);
  return { ship, active, calculate };
}

const drive = entry('5MN Cold-Gas Enduring Microwarpdrive');
const heron = [drive, entry('Data Analyzer I'), entry('Relic Analyzer I'), entry('Salvager I'), entry('Core Probe Launcher I'),
  entry('Scan Rangefinding Array I', 2),
  entry('Nanofiber Internal Structure I', 2), entry('Small Gravity Capacitor Upgrade I', 2)];
const explorer = run('Heron', heron, 211.3125, 114.75, '-4.6', 30);
const travelModules = [entry('Overdrive Injector System II'), entry('Inertial Stabilizers II'),
  entry('Small Polycarbon Engine Housing I'), entry('Small Low Friction Nozzle Joints I'),
  entry('Small Hyperspatial Velocity Optimizer I')];
const travelGroups = new Map(explorer.ship.page.attributes.map(group => [group.group, group.values]));
for (const [activeCount, speed, align, signature] of [[1, '3376', '3.76', '270'], [0, '501', '2.62', '46.3']]) {
  const travel = fit.operational(travelGroups, [...travelModules, { ...drive, activeCount }], () => 5, explorer.ship.typeId);
  assert.equal((425 * travel.speedMultiplier).toFixed(0), speed);
  assert.equal(travel.align.toFixed(2), align);
  assert.equal((40 * travel.signatureMultiplier).toFixed(activeCount ? 0 : 1), signature);
  close(5 * travel.warpSpeedMultiplier, 6);
}
close(400 * fit.navigationMultiplier(travelModules, 38), 320);
close(fit.hullAttributes(explorer.ship.typeId, travelModules, () => 5).get(265), 250 * .95 ** 2);
const travelWithSpeedHardwirings = fit.operational(travelGroups, travelModules, () => 5, explorer.ship.typeId, null, [3100, 3095]);
assert.equal((425 * travelWithSpeedHardwirings.speedMultiplier).toFixed(0), '531');
assert.equal(travelWithSpeedHardwirings.align.toFixed(2), '2.46');
const travelWithWarpHardwiring = fit.operational(travelGroups, travelModules, () => 5, explorer.ship.typeId, null, [3119, 3095]);
close(5 * travelWithWarpHardwiring.warpSpeedMultiplier, 7.08);
const warpRigs = entry('Small Hyperspatial Velocity Optimizer I', 2);
const dramiel = ships.find(ship => ship.name === 'Dramiel');
for (const [modules, expected] of [[[warpRigs], '10.6'], [[warpRigs, entry('Prototype Hyperspatial Accelerator')], '11.2']]) {
  const warp = fit.operational(new Map(), modules, () => 5, dramiel.typeId);
  assert.equal(((5 + warp.warpSpeedAddition) * warp.warpSpeedMultiplier).toFixed(1), expected);
}
for (const [name, base, expected] of [['Crane', 3.5, '7.66'], ['Pacifier', 5, '12.00'], ['Enforcer', 4, '6.00'], ['Marshal', 3, '4.50']]) {
  const ship = ships.find(ship => ship.name === name);
  assert.equal((base * fit.operational(new Map(), [], () => 5, ship.typeId).warpSpeedMultiplier).toFixed(2), expected);
}
const dramielGroups = new Map(dramiel.page.attributes.map(group => [group.group, group.values]));
const higgs = fit.operational(dramielGroups, [entry('Small Higgs Anchor I'), { ...warpRigs, count: 1 }], () => 5, dramiel.typeId);
assert.equal((575 * higgs.speedMultiplier).toFixed(0), '144');
assert.equal(higgs.align.toFixed(2), '2.48');
assert.equal((5 * higgs.warpSpeedMultiplier).toFixed(2), '8.55');
const underThrust = fit.operational(dramielGroups, [entry('Small Higgs Anchor I'), entry('1MN Afterburner I')], () => 5, dramiel.typeId);
assert.equal((575 * underThrust.speedMultiplier).toFixed(0), '251');
assert.equal(underThrust.align.toFixed(2), '3.79');
const badger = ships.find(ship => ship.name === 'Badger');
const badgerGroups = new Map(badger.page.attributes.map(group => [group.group, group.values]));
const badgerStats = fit.operational(badgerGroups, [entry('Expanded Cargohold II')], () => 5, badger.typeId);
assert.equal((127 * 1.25 * badgerStats.speedMultiplier).toFixed(0), '130');
assert.equal(badgerStats.align.toFixed(2), '7.03');
close(3900 * badgerStats.cargoMultiplier, 6215.625);
const dualHold = fit.operational(badgerGroups, [entry('Expanded Cargohold II', 2)], () => 5, badger.typeId);
assert.equal((127 * 1.25 * dualHold.speedMultiplier).toFixed(0), '110');
close(3900 * dualHold.cargoMultiplier, 7924.921875);
const crane = ships.find(ship => ship.name === 'Crane');
const craneStats = fit.operational(new Map(), [], () => 5, crane.typeId);
close(160 * 1.25 * craneStats.speedMultiplier, 250);
close(4300 * craneStats.cargoMultiplier, 5375);
const succubus = ships.find(ship => ship.name === 'Succubus');
const succubusGroups = new Map(succubus.page.attributes.map(group => [group.group, group.values]));
for (const [overheatedCount, speed] of [[0, '1676'], [1, '2302']]) {
  const stats = fit.operational(succubusGroups, [{ ...entry('1MN Afterburner I'), overheatedCount }], () => 5, succubus.typeId);
  assert.equal((425 * stats.speedMultiplier).toFixed(0), speed);
}
const jaguar = ships.find(ship => ship.name === 'Jaguar');
const jaguarGroups = new Map(jaguar.page.attributes.map(group => [group.group, group.values]));
const jaguarDrive = fit.operational(jaguarGroups, [drive], () => 5, jaguar.typeId);
assert.equal((460 * jaguarDrive.speedMultiplier).toFixed(0), '2979');
close(jaguarDrive.signatureBase * jaguarDrive.signatureMultiplier, 119);
const inactiveJaguar = fit.operational(jaguarGroups, [{ ...drive, activeCount: 0 }], () => 5, jaguar.typeId);
close(inactiveJaguar.signatureBase * inactiveJaguar.signatureMultiplier, 34);
close(fit.operational(travelGroups, heron, rank, explorer.ship.typeId).droneRange, 40);
const coldDrive = fit.operational(travelGroups, [drive], rank, explorer.ship.typeId);
const hotDrive = fit.operational(travelGroups, [{ ...drive, overheatedCount: 1 }], rank, explorer.ship.typeId);
close(hotDrive.speedMultiplier - 1, (coldDrive.speedMultiplier - 1) * 1.5);
close(hotDrive.signatureMultiplier, coldDrive.signatureMultiplier);
close(hotDrive.align, coldDrive.align);
const hotExplorer = heron.map(module => module === drive ? { ...module, overheatedCount: 1 } : module);
const heatedExplorer = fit.operational(travelGroups, hotExplorer, rank, explorer.ship.typeId);
assert.equal((408 * heatedExplorer.speedMultiplier).toFixed(0), '3862');
const heatedExplorerCap = fit.simulate(211.3125, 114.75, hotExplorer, rank, explorer.ship);
close(heatedExplorerCap.drain, explorer.active.drain);
const smallNeut = entry('Small Energy Neutralizer I');
const smallTransfer = entry('Small Remote Capacitor Transmitter I');
const projectedNeut = fit.projectedCapacitor([smallNeut], 4000, .2);
close(projectedNeut[0].energy / projectedNeut[0].duration, 6);
close(fit.projectedCapacitor([smallNeut], 6000, .2)[0].energy, 18);
assert.equal(fit.projectedCapacitor([smallNeut], 10001, .2).length, 0);
assert.equal(fit.projectedCapacitor([{ ...smallNeut, activeCount: 0 }], 0, .2).length, 0);
const projectedTransfer = fit.projectedCapacitor([smallTransfer], 3500, .2);
close(projectedTransfer[0].energy / projectedTransfer[0].duration, -6);
assert.equal(fit.projectedCapacitor([smallTransfer], 3501, .2).length, 0);
// Pyfa v2.70.1 projection and overload handlers, with active and heated modules sharing a rack.
const mixedNeuts = fit.projectedCapacitor([{ ...smallNeut, count: 2, activeCount: 2, overheatedCount: 1 }], 6000, 0);
assert.equal(mixedNeuts.length, 2);
close(mixedNeuts[0].duration, 5.1);
close(mixedNeuts[1].duration, 6);
close(mixedNeuts[0].energy, 22.5);
close(mixedNeuts[1].energy, 22.5);
const heatedTransfer = fit.projectedCapacitor([{ ...smallTransfer, overheatedCount: 1 }], 3500, 0)[0];
close(heatedTransfer.duration, 4.25);
close(heatedTransfer.energy, -30);
// Pyfa v2.70.1 Talisman cycle duration, with the existing fitting, projection, and heat paths.
for (const [implantIds, expected] of [
  [[33965, 33966, 33967, 33968, 33969, 33970], 4.95633674],
  [[22131, 22133, 22134, 22135, 22136, 22137], 4.38411851],
  [[19534, 19535, 19536, 19537, 19538, 19539], 3.71316521],
  [[19535, 19535, 19539, 3246], 5.793],
  [[19539], 6],
  [[33969, 22133, 19539], 5.50292218]
]) {
  const local = fit.cycleModifiers(smallNeut.name, fit.cycle(smallNeut.name), [], () => 0, undefined, false, implantIds);
  close(local.duration, expected);
  close(local.energy, 45);
  const hot = { ...smallNeut, overheatedCount: 1 };
  const [neutralizer, transmitter] = fit.projectedCapacitor([hot, smallTransfer], 0, 0,
    undefined, undefined, undefined, [], implantIds);
  close(neutralizer.duration, expected * .85);
  close(neutralizer.energy, 45);
  close(transmitter.duration, expected * 5 / 6);
  close(transmitter.energy, -30);
  const armorRepairer = 'Small Armor Repairer I';
  close(fit.cycleModifiers(armorRepairer, fit.cycle(armorRepairer), [], () => 0, undefined, false, implantIds).duration, 6);
}
const darkBloodNeut = { ...entry('Dark Blood Small Energy Neutralizer'), overheatedCount: 1 };
const syncRig = entry('Medium Dark Blood Synchronizer');
const syncFit = [darkBloodNeut, syncRig, { ...entry('Dark Blood Heat Sink'), activeCount: 0 }];
const synced = fit.projectedCapacitor(syncFit, 6420, 0)[0];
close(synced.energy, 61.6);
close(synced.duration, 4.992);
close(fit.projectedCapacitor(syncFit, 9630, 0)[0].energy, 30.8);
close(fit.projectedCapacitor(syncFit.slice(0, 2), 0, 0)[0].energy, 61.05);
close(fit.cycleModifiers(darkBloodNeut.name, fit.cycle(darkBloodNeut.name), syncFit, () => 0, undefined, true).duration,
  synced.duration);
for (const [name, skill, bonus] of [
  ['Hematos', null, .45], ['Chemosh', 'amarr dreadnought', .75],
  ['Molok', 'amarr titan', .75], ['Akoman', 'amarr battlecruiser', .75]
]) {
  const hull = ships.find(ship => ship.name === name);
  close(fit.projectedCapacitor([smallNeut], 0, 0, hull.typeId, name => name === skill ? 5 : 0)[0].energy,
    45 * (1 + bonus));
}
const parasiticComplex = entry('Legion Core - Energy Parasitic Complex');
close(fit.projectedCapacitor([smallNeut, parasiticComplex], 0, 0, 29986,
  skill => skill === 'amarr core systems' ? 5 : 0)[0].energy, 67.5);
close(fit.projectedCapacitor([smallNeut, parasiticComplex], 0, 0, 29984, () => 5)[0].energy, 45);
const transferred = fit.simulate(306.25, 101.25, [], () => 5, explorer.ship, [], projectedTransfer);
assert.equal(transferred.stable, 1);
close(transferred.drain, -6);
close(fit.simulate(306.25, 101.25, [], () => 5, explorer.ship, [], projectedNeut).drain, 6);
// Pyfa v2.70.1 All 5, projected modules at optimal onto a bare Heron.
const baseNeut = fit.projectedCapacitor([smallNeut], 3500, 0);
const neutralized = fit.simulate(306.25, 101.25, [], () => 5, explorer.ship, [], baseNeut);
assert.equal((neutralized.peak - neutralized.drain).toFixed(4), '0.0617');
assert.equal((neutralized.projectedStability * 100).toFixed(1), '27.8');
const withTransfer = fit.simulate(306.25, 101.25, [], () => 5, explorer.ship, [], [...baseNeut, ...projectedTransfer]);
assert.equal((withTransfer.peak - withTransfer.drain).toFixed(2), '6.06');
assert.equal((withTransfer.projectedStability * 100).toFixed(1), '79.0');
// Pyfa v2.70.1 All 5 source fits, with one active module.
const curse = ships.find(ship => ship.name === 'Curse');
const curseNeutFit = [smallNeut, entry('Medium Dark Blood Synchronizer')];
const bonusedNeut = fit.projectedCapacitor(curseNeutFit, 12600, .2, curse.typeId, () => 5)[0];
close(bonusedNeut.energy / bonusedNeut.duration, 16.5 * .8);
close(fit.projectedCapacitor(curseNeutFit, 16800, .2, curse.typeId, () => 5)[0].energy,
  bonusedNeut.energy / 2);
assert.equal(fit.projectedCapacitor(curseNeutFit, 25201, 0, curse.typeId, () => 5).length, 0);
const augororSource = ships.find(ship => ship.name === 'Augoror');
const augororTransferFit = [smallTransfer, entry('Medium Egress Port Maximizer I')];
const bonusedTransfer = fit.projectedCapacitor(augororTransferFit, 38500, .2, augororSource.typeId, () => 5)[0];
close(bonusedTransfer.energy / bonusedTransfer.duration, -18);
assert.equal(fit.projectedCapacitor(augororTransferFit, 38501, 0, augororSource.typeId, () => 5).length, 0);
close(fit.simulate(300, 120, [smallTransfer], () => 5, augororSource, augororTransferFit).drain, 4.845);
const sentinelSource = ships.find(ship => ship.name === 'Sentinel');
close(fit.projectedCapacitor([smallNeut], 20000, 0, sentinelSource.typeId, () => 5)[0].energy / 6, 15);
close(fit.projectedCapacitor([smallNeut], 26000, 0, sentinelSource.typeId, () => 5)[0].energy / 6, 7.5);
const guardianSource = ships.find(ship => ship.name === 'Guardian');
close(fit.projectedCapacitor([smallTransfer], 29750, 0, guardianSource.typeId, () => 5)[0].energy / 5, -6);
assert.equal(fit.projectedCapacitor([smallTransfer], 29751, 0, guardianSource.typeId, () => 5).length, 0);
close(fit.simulate(300, 120, [smallTransfer], () => 5, guardianSource).drain, 1.425);
// Dogma signature scaling applies only when the neutralizer has a signature resolution.
for (const name of ['Medium Energy Neutralizer I', 'Heavy Energy Neutralizer I', 'Capital Energy Neutralizer I']) {
  const modules = [entry(name)];
  const [full] = fit.projectedCapacitor(modules, 0, .2, undefined, undefined, 8000);
  const [frigate] = fit.projectedCapacitor(modules, 0, .2, undefined, undefined, 40);
  close(frigate.energy, full.energy * (name.startsWith('Capital') ? 40 / 8000 : 1));
}
// Capital application benchmark for an unbonused Phoenix. Live verification remains open.
const capitalNeut = entry('Capital Energy Neutralizer I');
const phoenix = ships.find(ship => ship.name === 'Phoenix');
for (const [target, expected] of [['Megathron', 171], ['Ninazu', 3600]]) {
  const targetHull = ships.find(ship => ship.name === target);
  const signature = fit.dogma.types[targetHull.typeId].attributes[552];
  const projected = distance => fit.projectedCapacitor([capitalNeut], distance, 0, phoenix.typeId, undefined, signature);
  close(projected(20000)[0].energy, expected);
  close(projected(45000)[0].energy, expected / 2);
  close(projected(45000)[0].duration, 48);
  assert.equal(projected(76000).length, 0);
}
// Pyfa v2.70.1 All 5 with Small Remote Capacitor Transmitter I.
for (const [name, optimal, transfer, cost, rig] of [
  ['Osprey', 38500, 18, 4.56, 'Medium Egress Port Maximizer II'],
  ['Basilisk', 29750, 6, 1.425],
  ['Etana', 30625, 6, .855]
]) {
  const hull = ships.find(ship => ship.name === name);
  const source = rig ? [smallTransfer, entry(rig)] : [smallTransfer];
  close(fit.projectedCapacitor(source, optimal, 0, hull.typeId, () => 5)[0].energy / 5, -transfer);
  assert.equal(fit.projectedCapacitor(source, optimal + 1, 0, hull.typeId, () => 5).length, 0);
  close(fit.simulate(300, 120, [smallTransfer], () => 5, hull, source).drain, cost);
}
// Pyfa v2.70.1 All 5 Heron with Synth Mindflood and Squire ES-706.
const mindflood = fit.capacitor(explorer.ship.typeId, [], () => 5, [28680]);
close(mindflood.capacity, 324.625);
const mindfloodCycle = fit.simulate(mindflood.capacity, mindflood.recharge, [smallNeut], () => 5,
  explorer.ship, [smallNeut], [], [3249]);
assert.equal(mindfloodCycle.drain.toFixed(2), '5.29');
assert.equal((mindfloodCycle.peak - mindfloodCycle.drain).toFixed(2), '2.73');
// Pyfa v2.70.1 All 5, active MWD and the EM-806 and EO-606 hardwirings.
const capacitorImplants = [3239, 3246];
const implantedCap = fit.capacitor(explorer.ship.typeId, [drive], () => 5, capacitorImplants);
close(implantedCap.capacity, 306.25 * .75 * 1.06);
close(implantedCap.recharge, 101.25 * .94);
const implantedCycle = fit.simulate(implantedCap.capacity, implantedCap.recharge, [drive], () => 5, explorer.ship);
assert.equal(implantedCycle.drain.toFixed(2), '2.25');
assert.equal((implantedCycle.peak - implantedCycle.drain).toFixed(2), '4.15');
close(fit.capacitor(explorer.ship.typeId, [{ ...drive, activeCount: 0 }], () => 5, capacitorImplants).capacity,
  implantedCap.capacity);
close(fit.capacitor(explorer.ship.typeId, [], () => 5, capacitorImplants).capacity, 306.25 * 1.06);
const sensorBooster = entry('Sensor Booster I');
const heronTargeting = fit.hullAttributes(explorer.ship.typeId, [], skillRank);
const tenguSubsystems = [
  'Tengu Core - Electronic Efficiency Gate', 'Tengu Defensive - Supplemental Screening',
  'Tengu Offensive - Accelerated Ejection Bay', 'Tengu Propulsion - Chassis Optimization'
].map(name => entry(name));
const tenguReactor = entry('Tengu Core - Augmented Graviton Reactor');
const tenguCapFit = [tenguReactor, ...tenguSubsystems.slice(1)];
assert.equal((fit.capacitor(29984, tenguCapFit, () => 5).warfareResistance * 100).toFixed(1), '15.0');
assert.equal((fit.capacitor(29984, [...tenguCapFit, entry('Large Cap Battery I', 2)], () => 5)
  .warfareResistance * 100).toFixed(1), '43.8');
// Pyfa v2.70.1 with Vorrogoth and All 5, respectively.
for (const [ranks, capacity, recharge, peak] of [
  [skillRank, 1667.5, 297.5, '14.0'],
  [() => 5, 2265.625, 262.5, '21.6']
]) {
  const cap = fit.capacitor(29984, tenguCapFit, ranks);
  close(cap.capacity, capacity);
  close(cap.recharge, recharge);
  assert.equal((2.5 * cap.capacity / cap.recharge).toFixed(1), peak);
}
close(fit.capacitor(605, [tenguReactor], () => 5).capacity, 306.25);
// Pyfa v2.70.1 All 5, with all four subsystems fitted.
for (const [hull, subsystems, capacity, recharge, peak] of [
  [29986, ['Legion Core - Augmented Antimatter Reactor', 'Legion Defensive - Augmented Plating',
    'Legion Offensive - Liquid Crystal Magnifiers', 'Legion Propulsion - Intercalated Nanofibers'], 3046.875, 337.5, '22.6'],
  [29988, ['Proteus Core - Augmented Fusion Reactor', 'Proteus Defensive - Augmented Plating',
    'Proteus Offensive - Hybrid Encoding Platform', 'Proteus Propulsion - Hyperspatial Optimization'], 2062.5, 210.9375, '24.4'],
  [29990, ['Loki Core - Augmented Nuclear Reactor', 'Loki Defensive - Adaptive Defense Node',
    'Loki Offensive - Projectile Scoping Array', 'Loki Propulsion - Intercalated Nanofibers'], 2062.5, 182.8125, '28.2']
]) {
  const cap = fit.capacitor(hull, subsystems.map(name => entry(name)), () => 5);
  close(cap.capacity, capacity);
  close(cap.recharge, recharge);
  assert.equal((2.5 * cap.capacity / cap.recharge).toFixed(1), peak);
}
// Pyfa v2.70.1 Tengu with Vorrogoth and All 5. Vorrogoth has Caldari Core Systems untrained.
for (const [ranks, range, scan, strength] of [
  [skillRank, 86250, 241.5, 20],
  [() => 5, 117187.5, 262.5, 42]
]) {
  const targeting = fit.hullAttributes(29984, tenguSubsystems, ranks);
  close(targeting.get(76), range);
  close(targeting.get(564), scan);
  close(targeting.get(211), strength);
}
close(fit.hullAttributes(explorer.ship.typeId, tenguSubsystems, () => 5).get(211), 14.4);
// Pyfa v2.70.1, All 5, with four subsystems fitted.
for (const [hull, core, sensor, range, scan, strength] of [
  [29986, 'Legion Core - Dissolution Sequencer', 208, 109375, 503.125, 35.7],
  [29990, 'Loki Core - Dissolution Sequencer', 209, 101562.5, 525, 35.7],
  [29988, 'Proteus Core - Electronic Efficiency Gate', 210, 109375, 287.5, 39.9]
]) {
  const targeting = fit.hullAttributes(hull, [entry(core)], () => 5);
  close(targeting.get(76), range);
  close(targeting.get(564), scan);
  close(targeting.get(sensor), strength);
}
const nullifierProteus = ['Proteus Core - Electronic Efficiency Gate', 'Proteus Propulsion - Interdiction Nullifier'].map(name => entry(name));
close(fit.hullAttributes(29988, nullifierProteus, () => 5).get(76), 78125);
const fittedNullifier = fit.hullAttributes(29988,
  [...nullifierProteus, { ...entry('Interdiction Nullifier I'), activeCount: 0 }], () => 5);
close(fittedNullifier.get(76), 70312.5);
close(fittedNullifier.get(564), 143.75);
const scriptedHeron = fit.hullAttributes(explorer.ship.typeId,
  [{ ...sensorBooster, charge: 'Scan Resolution Script' }], skillRank);
close(scriptedHeron.get(564), 741.75);
assert.equal(Math.floor(scriptedHeron.get(564) + 1e-9), 741);
// Pyfa v2.70.1 with SA-706, LT-806 and an unscripted active Sensor Booster I.
for (const [ranks, range, scan, strength] of [
  [skillRank, '57.1', '655', '16.8'],
  [() => 5, '62.1', '712', '20.2']
]) {
  const hardwiredTargeting = fit.hullAttributes(explorer.ship.typeId, [sensorBooster], ranks, [3270, 3276]);
  const baseline = fit.hullAttributes(explorer.ship.typeId, [], ranks);
  close(hardwiredTargeting.get(76), baseline.get(76) * 1.06 * 1.25);
  close(hardwiredTargeting.get(564), baseline.get(564) * 1.06 * 1.25);
  assert.equal((hardwiredTargeting.get(76) / 1000).toFixed(1), range);
  assert.equal(hardwiredTargeting.get(564).toFixed(0), scan);
  assert.equal(hardwiredTargeting.get(211).toFixed(1), strength);
}
for (const [charge, activeCount, range, scan, strength] of [
  ['', 1, 1.25, 1.25, 16.8],
  ['Targeting Range Script', 1, 1.5, 1, 12],
  ['Scan Resolution Script', 1, 1, 1.5, 12],
  ['ECCM Script', 1, 1, 1, 21.6],
  ['Targeting Range Script', 0, 1, 1, 12]
]) {
  const targeting = fit.hullAttributes(explorer.ship.typeId, [{ ...sensorBooster, charge, activeCount }], skillRank);
  close(targeting.get(76), heronTargeting.get(76) * range);
  close(targeting.get(564), heronTargeting.get(564) * scan);
  close(targeting.get(211), strength);
}
const stackedTargeting = fit.hullAttributes(explorer.ship.typeId,
  [sensorBooster, { ...sensorBooster, charge: 'Targeting Range Script' }], skillRank);
close(stackedTargeting.get(76), heronTargeting.get(76) * 1.5 * (1 + .25 * fit.stacking(1)));
close(stackedTargeting.get(564), heronTargeting.get(564) * 1.25);
close(stackedTargeting.get(211), 16.8);
const heronNavigationGroups = new Map(explorer.ship.page.attributes.map(group => [group.group, group.values]));
const navigationSetIds = name => Object.entries(fit.dogma.types)
  .filter(([, type]) => type.name.startsWith(`High-grade ${name} `)).map(([id]) => Number(id));
const snakeHeron = fit.operational(heronNavigationGroups, [], () => 5, explorer.ship.typeId, null, navigationSetIds('Snake'));
close(425 * snakeHeron.speedMultiplier, 530.137142325103);
const haloHeron = fit.operational(heronNavigationGroups, [], () => 5, explorer.ship.typeId, null, navigationSetIds('Halo'));
close(haloHeron.signatureBase * haloHeron.signatureMultiplier, 31.721973209258373);
for (const [set, pieces, warp, inertia] of [
  ['High-grade Ascendancy', 2, 5.20012400625, 2.40975],
  ['High-grade Ascendancy', 6, 8.108251364741438, 2.40975],
  ['Mid-grade Nomad', 2, 5, 2.322981697995],
  ['Mid-grade Nomad', 6, 5, 1.7607715977106018]
]) {
  const ids = Object.entries(fit.dogma.types)
    .filter(([, type]) => type.name.startsWith(`${set} `) &&
      (pieces === 6 || / (Alpha|Beta)$/.test(type.name))).map(([id]) => Number(id));
  assert.equal(ids.length, pieces);
  const stats = fit.operational(heronNavigationGroups, [], () => 5, explorer.ship.typeId, null, ids);
  close(5 * stats.warpSpeedMultiplier, warp);
  close(stats.inertia, inertia);
  close(stats.align, Math.log(4) * stats.mass * inertia / 1e6);
}
const signalAmplifier = { ...entry('Signal Amplifier I'), activeCount: 0 };
const targetingPenalties = [sensorBooster, ...['Prototype Cloaking Device I', 'Warp Core Stabilizer I']
  .map(name => ({ ...entry(name), activeCount: 0 }))];
const penalizedTargeting = fit.hullAttributes(explorer.ship.typeId, targetingPenalties, () => 5);
assert.equal((penalizedTargeting.get(76) / 1000).toFixed(1), '29.3');
assert.equal(penalizedTargeting.get(564).toFixed(0), '190');
close(fit.dps({ rows: [] }, targetingPenalties, new Map(), explorer.ship, rank, false).bandwidth, 7.5);
const targetingRigs = [sensorBooster, entry('Small Ionic Field Projector I'), entry('Small Targeting System Subcontroller I')];
// Pyfa v2.70.1 with Vorrogoth and with the built-in All 5 character.
for (const [ranks, range, scan, strength, shield] of [
  [skillRank, '65.6', '726', '16.8', 460 * .9 ** 2],
  [() => 5, '71.3', '789', '20.2', 500 * .95 ** 2]
]) {
  const targeting = fit.hullAttributes(explorer.ship.typeId, targetingRigs, ranks);
  assert.equal((targeting.get(76) / 1000).toFixed(1), range);
  assert.equal(targeting.get(564).toFixed(0), scan);
  assert.equal(targeting.get(211).toFixed(1), strength);
  close(targeting.get(263), shield);
}
// Pyfa v2.70.1, Vorrogoth, with the Sensor Booster I unscripted when fitted.
for (const [modules, range, scan, strength] of [
  [[signalAmplifier], '53.9', '554', '16.8'],
  [[signalAmplifier, sensorBooster], '65.6', '683', '22.6']
]) {
  const targeting = fit.hullAttributes(explorer.ship.typeId, modules, skillRank);
  assert.equal((targeting.get(76) / 1000).toFixed(1), range);
  assert.equal(targeting.get(564).toFixed(0), scan);
  assert.equal(targeting.get(211).toFixed(1), strength);
  assert.equal(fit.operational(heronNavigationGroups, modules, rank, explorer.ship.typeId).lockedTargets, 5);
}
const activeNavigation = fit.operational(heronNavigationGroups, heron, rank);
assert.equal((408 * activeNavigation.speedMultiplier).toFixed(0), '2731');
close(40 * activeNavigation.signatureMultiplier, 240);
assert.equal(activeNavigation.align.toFixed(2), '5.51');
drive.activeCount = 0;
close(fit.capacitor(explorer.ship.typeId, heron, skillRank).capacity, 211.3125);
close(explorer.active.drain - explorer.calculate().drain, 2.85);
close(fit.capacitor(explorer.ship.typeId, heron.slice(1), skillRank).capacity, 281.75);
const nav = fit.operational(heronNavigationGroups, heron, rank);
assert.equal((408 * nav.speedMultiplier).toFixed(1), '469.2');
close(nav.signatureMultiplier, 1);

const reactive = entry('Reactive Armor Hardener');
const repairers = entry('Medium I-a Enduring Armor Repairer', 2);
const afterburner = entry('10MN Monopropellant Enduring Afterburner');
const prophecy = [reactive, repairers, entry('Compact Multispectrum Energized Membrane'), entry('Damage Control I'),
  entry('Large Cap Battery I'), entry('Cap Recharger II', 2), afterburner,
  entry('Medium Solace Scoped Remote Armor Repairer'), entry('Auto Targeting System I'), entry('Drone Link Augmentor I', 3),
  entry('AE-K Compact Drone Damage Amplifier', 2),
  entry('Medium Auxiliary Nano Pump I', 2), entry('Medium Capacitor Control Circuit II')];
const combat = run('Prophecy', prophecy, 4945, 326.4, '-24.4', 142);
const groups = new Map(combat.ship.page.attributes.map(group => [group.group, group.values]));
close(fit.operational(groups, prophecy, rank, combat.ship.typeId).droneRange, 100);
const prophecySpeed = fit.hullAttributes(combat.ship.typeId, prophecy, skillRank).get(37);
close(prophecySpeed, 204);
const activeAfterburner = fit.operational(groups, prophecy, rank, combat.ship.typeId);
assert.equal((prophecySpeed * activeAfterburner.speedMultiplier).toFixed(1), '401.8');
close(activeAfterburner.mass, 20300000);
assert.equal(activeAfterburner.inertia.toFixed(4), '0.4982');
assert.equal(activeAfterburner.align.toFixed(2), '14.02');
const inactiveProphecy = prophecy.map(module => module === afterburner ? { ...module, activeCount: 0 } : module);
const inactiveAfterburner = fit.operational(groups, inactiveProphecy, rank, combat.ship.typeId);
close(prophecySpeed * inactiveAfterburner.speedMultiplier, 204);
close(inactiveAfterburner.mass, 15300000);
const heatedProphecy = prophecy.map(module => module === afterburner ? { ...module, overheatedCount: 1 } : module);
const heatedAfterburner = fit.operational(groups, heatedProphecy, rank, combat.ship.typeId);
assert.equal((prophecySpeed * heatedAfterburner.speedMultiplier).toFixed(1), '500.8');
const heatedProphecyCap = fit.simulate(4945, 326.4, heatedProphecy, rank, combat.ship);
close(heatedProphecyCap.drain, combat.active.drain);
const plate = entry('1600mm Steel Plates I');
const trimark = entry('Medium Trimark Armor Pump I');
for (const [count, align] of [[1, '18.1'], [2, '19.7']]) {
  const plated = fit.operational(groups, [afterburner, plate, { ...trimark, count }], rank, combat.ship.typeId);
  close(plated.mass, 23800000);
  assert.equal((prophecySpeed * plated.speedMultiplier).toFixed(0), '373');
  assert.equal(plated.align.toFixed(1), align);
}
const leveledLayering = name => name === 'armor layering' ? 5 : rank(name);
close(fit.operational(groups, [plate], leveledLayering, combat.ship.typeId).mass, 17925000);
assert.equal(fit.operational(groups, prophecy, rank).armorRepair.toFixed(1), '80.8');
repairers.activeCount = 1;
assert.equal(fit.operational(groups, prophecy, rank).armorRepair.toFixed(1), '40.4');
function ehp(modules, ship) {
  const hull = fit.hullResistance(ship, pilot);
  const fittedHp = fit.hullAttributes(ship.typeId, modules, skillRank);
  return Math.round(ship.page.attributes.filter(({ group }) => ['Shield', 'Armor', 'Structure'].includes(group))
    .reduce((sum, { group, values }) => {
      const hp = fittedHp.get({ Shield: 263, Armor: 265, Structure: 9 }[group]);
      let resonance = 0;
      for (const [key, base] of values.filter(([key]) => / resistance$/i.test(key))) {
        fit.resistance(group, key, base, modules, pilot, hull[group], resistance => { resonance += 1 - resistance / 100; });
      }
      return sum + hp / (resonance / 4);
    }, 0));
}
assert.equal(ehp(heron, explorer.ship), 1238);
const heronGroups = new Map(explorer.ship.page.attributes.map(group => [group.group, group.values]));
const shieldBooster = entry('Small Shield Booster I');
// Pyfa v2.70.1 All 5 local shield boosting benchmarks.
for (const [name, repair] of [
  ['Cyclone', '24.7'], ['Maelstrom', '26.9'], ['Vargur', '25.5'], ['Golem', '27.2'],
  ['Hawk', '35.8'], ['Jaguar', '40.9'], ['Sleipnir', '40.9'], ['Geri', '40.9']
]) {
  const hull = ships.find(ship => ship.name === name);
  const stats = fit.operational(new Map(), [shieldBooster], () => 5, hull.typeId);
  const attributes = fit.dogma.types[hull.typeId].attributes;
  const resonance = (attributes[271] + attributes[272] + attributes[273] + attributes[274]) / 4;
  assert.equal((stats.shieldBoost / resonance).toFixed(1), repair, name);
  close(fit.simulate(300, 120, [shieldBooster], () => 5, hull).drain, 9);
}
const ancillary = entry('Small Ancillary Shield Booster');
const standardAncillary = { ...ancillary, charge: 'cap booster 25', chargeVolume: 1 };
const loadedHeronCap = fit.capacitor(explorer.ship.typeId, [standardAncillary], skillRank);
const loadedHeronCycle = fit.simulate(loadedHeronCap.capacity, loadedHeronCap.recharge, [standardAncillary], rank, explorer.ship);
assert.equal(Math.round(loadedHeronCap.capacity), 282);
assert.equal((loadedHeronCycle.peak - loadedHeronCycle.drain).toFixed(2), '6.14');
assert.equal(loadedHeronCycle.stable, 1);
assert.equal((fit.operational(heronGroups, [standardAncillary], rank).shieldBoost / .725).toFixed(1), '35.9');
const unloadedHeronCycle = fit.simulate(loadedHeronCap.capacity, loadedHeronCap.recharge, [ancillary], rank, explorer.ship);
assert.equal((unloadedHeronCycle.peak - unloadedHeronCycle.drain).toFixed(1), '-26.9');
assert.equal(Math.floor(unloadedHeronCycle.seconds), 8);
assert.equal((fit.operational(heronGroups, [ancillary], rank).shieldBoost / .725).toFixed(1), '35.9');
const navyAncillary = { ...ancillary, charge: 'navy cap booster 25', chargeVolume: .75 };
// Pyfa v2.70.1 All 5, nine loaded charges, 27 seconds of cycling and a 60-second reload.
const mediumAncillary = { ...entry('Medium Ancillary Shield Booster'), charge: 'navy cap booster 50', chargeVolume: 1.5 };
const mediumBoost = fit.operational(heronGroups, [mediumAncillary], () => 5, explorer.ship.typeId);
assert.equal((mediumBoost.shieldBoost / .725).toFixed(1), '67.1');
assert.equal(mediumBoost.shieldReloads[0].cycles, 9);
assert.equal(mediumBoost.shieldReloads[0].reload, 60);
close(mediumBoost.sustainedShieldBoost, 146 * 9 / 87);
close(fit.simulate(306.25, 101.25, [mediumAncillary], () => 5, explorer.ship).drain, 0);
const wrongSizeAncillary = { ...mediumAncillary, charge: 'navy cap booster 150', chargeVolume: 1.5 };
assert.equal(fit.operational(heronGroups, [wrongSizeAncillary], () => 5, explorer.ship.typeId).shieldReloads.length, 0);
close(fit.simulate(306.25, 101.25, [wrongSizeAncillary], () => 5, explorer.ship).drain,
  fit.simulate(306.25, 101.25, [{ ...mediumAncillary, charge: '' }], () => 5, explorer.ship).drain);
const largeAncillary = { ...entry('Large Ancillary Shield Booster'), charge: 'navy cap booster 150', chargeVolume: 4.5 };
const caracal = ships.find(ship => ship.name === 'Caracal');
const largeBoost = fit.operational(new Map(), [largeAncillary], () => 5, caracal.typeId);
assert.equal((largeBoost.shieldBoost / .725).toFixed(1), '134.5');
assert.equal(largeBoost.shieldReloads[0].cycles * largeBoost.shieldReloads[0].cycleSeconds, 36);
assert.equal(largeBoost.shieldReloads[0].reload, 60);
const caracalCap = fit.capacitor(caracal.typeId, [largeAncillary], () => 5);
const caracalCycle = fit.simulate(caracalCap.capacity, caracalCap.recharge, [largeAncillary], () => 5, caracal);
close(caracalCycle.drain, 0);
assert.equal(caracalCycle.peak.toFixed(1), '11.7');
// Pyfa v2.70.1, All 5, Raven with the extra-large booster loaded and unloaded.
const raven = ships.find(ship => ship.name === 'Raven');
const extraLargeBooster = entry('X-Large Ancillary Shield Booster');
const loadedRavenBooster = { ...extraLargeBooster, charge: 'navy cap booster 400', chargeVolume: 12 };
const ravenCap = fit.capacitor(raven.typeId, [loadedRavenBooster], () => 5);
const ravenBoost = fit.operational(new Map(), [loadedRavenBooster], () => 5, raven.typeId);
assert.equal((ravenBoost.shieldBoost / .725).toFixed(1), '270.3');
assert.equal(ravenBoost.shieldReloads[0].cycles, 9);
assert.equal(ravenBoost.shieldReloads[0].cycleSeconds, 5);
assert.equal(ravenBoost.shieldReloads[0].reload, 60);
const loadedRavenCycle = fit.simulate(ravenCap.capacity, ravenCap.recharge, [loadedRavenBooster], () => 5, raven);
close(loadedRavenCycle.drain, 0);
assert.equal(loadedRavenCycle.stable, 1);
const unloadedRavenCycle = fit.simulate(ravenCap.capacity, ravenCap.recharge, [extraLargeBooster], () => 5, raven);
assert.equal(unloadedRavenCycle.drain.toFixed(0), '238');
assert.equal((unloadedRavenCycle.peak - unloadedRavenCycle.drain).toFixed(0), '-218');
assert.equal(Math.floor(unloadedRavenCycle.seconds), 30);
const breacher = ships.find(ship => ship.name === 'Breacher');
const breacherGroups = new Map(breacher.page.attributes.map(group => [group.group, group.values]));
const breacherRank = name => name === 'minmatar frigate' ? 3 : rank(name);
const boostedBreacher = fit.operational(breacherGroups, [standardAncillary], breacherRank, breacher.typeId);
close(boostedBreacher.shieldBoost, 31.85);
assert.equal((boostedBreacher.shieldBoost / .725).toFixed(1), '43.9');
assert.equal(boostedBreacher.shieldReloads[0].reload, 60);
assert.equal(boostedBreacher.shieldReloads[0].cycles, 7);
const breacherCap = fit.capacitor(breacher.typeId, [standardAncillary], skillRank);
close(breacherCap.capacity, 345);
close(fit.simulate(breacherCap.capacity, breacherCap.recharge, [ancillary], breacherRank, breacher).drain, 33);
const loadedBreacherCap = fit.simulate(breacherCap.capacity, breacherCap.recharge, [standardAncillary], breacherRank, breacher);
assert.equal((loadedBreacherCap.peak - loadedBreacherCap.drain).toFixed(2), '6.76');
assert.equal(loadedBreacherCap.stable, 1);
for (const [module, cycles] of [[standardAncillary, 7], [navyAncillary, 9]]) {
  const output = fit.operational(heronGroups, [module], rank);
  close(output.shieldBoost, 26);
  close(output.sustainedShieldBoost, 52 * cycles / (2 * cycles + 60));
  assert.equal(output.shieldReloads[0].cycles, cycles);
  assert.equal(output.shieldReloads[0].reload, 60);
  close(fit.simulate(211.3125, 114.75, [module], rank, explorer.ship).drain, 0);
}
close(fit.operational(heronGroups, [ancillary], rank).shieldBoost, 26);
close(fit.simulate(211.3125, 114.75, [ancillary], rank, explorer.ship).drain, 33);
close(fit.operational(heronGroups, [{ ...navyAncillary, activeCount: 0 }], rank).shieldBoost, 0);
const shieldTestFit = heron.map(module => module.name === 'Scan Rangefinding Array I' ? entry(module.name) : { ...module });
shieldTestFit.find(module => module.name === drive.name).activeCount = 1;
run('Heron', shieldTestFit, 211.3125, 114.75, '-4.6', 30);
run('Heron', [...shieldTestFit, shieldBooster], 211.3125, 114.75, '-14.6', 10);
const amplifier = entry('Shield Boost Amplifier I');
const amplifiedFit = [...shieldTestFit.filter(module => module.name !== 'Scan Rangefinding Array I'), shieldBooster, amplifier];
run('Heron', amplifiedFit, 211.3125, 114.75, '-14.6', 10);
const amplifiedBoost = fit.operational(heronGroups, amplifiedFit, rank).shieldBoost;
close(amplifiedBoost, 16.9);
assert.equal((amplifiedBoost / .725).toFixed(1), '23.3');
const stackedShieldFit = amplifiedFit.map(module => module === amplifier ? entry(amplifier.name, 2) : module);
const stackedShieldBoost = fit.operational(heronGroups, stackedShieldFit, rank).shieldBoost;
assert.equal(stackedShieldBoost.toFixed(1), '21.3');
assert.equal((stackedShieldBoost / .725).toFixed(1), '29.4');
// Pyfa v2.70.1 All 5, bare Heron with one booster and two amplifiers.
const dualAmplifiers = [shieldBooster, { ...entry(amplifier.name, 2), activeCount: 0 }];
assert.equal((fit.operational(heronGroups, dualAmplifiers, () => 5).shieldBoost / .725).toFixed(1), '29.4');
const dualCap = fit.capacitor(explorer.ship.typeId, dualAmplifiers, () => 5);
const dualCycle = fit.simulate(dualCap.capacity, dualCap.recharge, [shieldBooster], () => 5, explorer.ship, dualAmplifiers);
assert.equal((dualCycle.peak - dualCycle.drain).toFixed(2), '-1.44');
run('Heron', stackedShieldFit, 211.3125, 114.75, '-14.6', 10);
const relay = entry('Capacitor Power Relay I');
const relayFit = [...amplifiedFit.map(module => module.name === 'Nanofiber Internal Structure I'
  ? entry(module.name) : module), relay];
close(fit.operational(heronGroups, relayFit, rank).shieldBoost, 15.21);
assert.equal((fit.operational(heronGroups, relayFit, rank).shieldBoost / .725).toFixed(1), '21.0');
close(fit.operational(heronGroups, [...relayFit.filter(module => module !== amplifier)], rank).shieldBoost, 11.7);
const relayCap = fit.capacitor(explorer.ship.typeId, relayFit, skillRank);
close(relayCap.recharge, 91.8);
const relayCycle = fit.simulate(relayCap.capacity, relayCap.recharge,
  relayFit.filter(module => module.activeCount > 0), rank, explorer.ship, relayFit);
assert.equal((relayCycle.peak - relayCycle.drain).toFixed(1), '-13.4');
assert.equal(Math.floor(relayCycle.seconds), 10);
const shieldRank = name => name === 'shield compensation' ? 3 : rank(name);
close(fit.operational(heronGroups, [shieldBooster], shieldRank).shieldBoost, 13);
close(fit.simulate(281.75, 114.75, [shieldBooster], shieldRank, explorer.ship).drain, 9.4);
shieldBooster.activeCount = 0;
close(fit.operational(heronGroups, [shieldBooster], shieldRank).shieldBoost, 0);
assert.equal(ehp(prophecy, combat.ship), 32176);
reactive.activeCount = 0;
assert.equal(ehp(prophecy, combat.ship), 29805);
const laser = entry('Small Focused Pulse Laser I', 8);
const coercerFit = [laser, entry('Small Armor Repairer I'), entry('Heat Sink I'), entry('Multispectrum Energized Membrane I'),
  entry('1MN Afterburner I'), entry('Stasis Webifier I'), entry('Small Capacitor Control Circuit I'), entry('Small Auxiliary Nano Pump I', 2)];
const coercer = run('Coercer', coercerFit, 805, 267.325, '-11.0', 59);
const laserCycle = fit.cycleModifiers(laser.name, fit.cycle(laser.name), coercerFit, rank, coercer.ship);
assert.equal((laserCycle.energy / laserCycle.duration).toFixed(2), '1.01');
const injector = { ...entry('Small F-RX Compact Capacitor Booster'), charge: 'cap booster 200', chargeVolume: 8 };
const boosterFit = coercerFit.filter(module => module.name !== '1MN Afterburner I');
const boosterOff = run('Coercer', boosterFit, 805, 267.325, '-9.3', 67);
const boosterOn = run('Coercer', [...boosterFit, injector], 805, 267.325, '-0.5', 78);
close(boosterOff.active.drain - boosterOn.active.drain, 200 / 22.75);
const threeChargeBooster = run('Coercer', [...boosterFit, { ...injector, charge: 'cap booster 100', chargeVolume: 4 }],
  805, 267.325, '-3.1', 86);
close(boosterOff.active.drain - threeChargeBooster.active.drain, 300 / (3 * 12.75 + 10));
const techOneBoosterFit = boosterFit.filter(module => module.name !== 'Stasis Webifier I');
run('Coercer', [...techOneBoosterFit, { ...injector, ...entry('Small Capacitor Booster I') }],
  805, 267.325, '-0.4', 86);
run('Coercer', [...boosterFit, { ...injector, activeCount: 0 }], 805, 267.325, '-9.3', 67);
run('Coercer', [...boosterFit, { ...injector, charge: '' }], 805, 267.325, '-9.3', 67);
// Pyfa v2.70.1 All 5, an active injector against an unloaded ancillary shield booster.
for (const [name, injectorName, charge, volume, repairer, rechargeGain, net, pyfaSeconds] of [
  ['Caracal', 'Medium Capacitor Booster I', 'cap booster 400', 16, 'Large Ancillary Shield Booster', 20, '-87.1', 20],
  ['Raven', 'Heavy Capacitor Booster I', 'cap booster 800', 32, 'X-Large Ancillary Shield Booster', 3200 / 70, '-172', 40]
]) {
  const hull = ships.find(ship => ship.name === name);
  const drain = entry(repairer);
  const booster = { ...entry(injectorName), charge, chargeVolume: volume };
  const { capacity, recharge } = fit.capacitor(hull.typeId, [drain, booster], () => 5);
  const boosted = fit.simulate(capacity, recharge, [drain, booster], () => 5, hull);
  const unboosted = fit.simulate(capacity, recharge, [drain], () => 5, hull);
  close(unboosted.drain - boosted.drain, rechargeGain);
  assert.equal((boosted.peak - boosted.drain).toFixed(name === 'Caracal' ? 1 : 0), net);
  assert.equal(Math.floor(boosted.seconds), pyfaSeconds, name);
}
for (const [ship, modules, expected] of [
  [explorer.ship, heron, { 9: 166.175, 263: 460, 265: 240, 479: 531250, 76: 43125, 564: 494.5 }],
  [combat.ship, prophecy, { 9: 4600, 263: 3450, 265: 6600, 479: 1190000, 76: 57500, 564: 241.5 }]
]) {
  const stats = fit.hullAttributes(ship.typeId, modules, skillRank);
  for (const [id, value] of Object.entries(expected)) close(stats.get(Number(id)), value);
}
const items = vm.runInContext('new Map([...fittingInventoryCatalog, ...fittingCargoInventory].map(item => [item[1].toLowerCase(), item]))', context);
for (const [hull, name, dps, volley] of [
  ['Dominix', 'Garde II', 163.35, 653.4],
  ['Vexor', 'Hammerhead II', 95.04, 380.16],
  ['Ishtar', 'Praetor II', 166.32, 665.28],
  ['Gila', 'Vespa II', 356.4, 1425.6],
  ['Ishkur', 'Hobgoblin II', 39.6, 158.4]
]) {
  const ship = ships.find(ship => ship.name === hull);
  const usage = { rows: [[], [], [], [], [], [{ name, count: 2 }]] };
  const [flight] = fit.dps(usage, [], items, ship, () => 5, true).flights;
  close(flight.dps, dps);
  close(flight.volley, volley);
}
// Pyfa 2.70.1 All 5, one complete squadron per fit.
for (const [hull, name, count, tubes, dps, volley] of [
  ['Thanatos', 'Templar II', 6, 4, 551.2399553571429, 4710.234375],
  ['Chimera', 'Dragonfly II', 6, 4, 486.86785714285713, 4176.5625],
  ['Nyx', 'Malleus II', 6, 5, 3239.736328125, 72904.21875],
  ['Thanatos', 'Equite II', 12, 4, 371.25, 1299.375],
  ['Thanatos', 'Scarab II', 3, 4, 0, 0]
]) {
  const { typeId } = ships.find(ship => ship.name === hull);
  const usage = { rows: [[], [], [], [], [], [{ name, count }]] };
  const result = fit.fighters(usage, [], typeId, () => 5);
  assert.equal(result.tubes, tubes);
  assert.equal(result.squadrons[0].size, count);
  close(result.squadrons[0].dps, dps);
  close(result.squadrons[0].volley, volley);
  if (name === 'Templar II') {
    const upgraded = fit.fighters(usage, [entry('Fighter Support Unit II', 2), entry('Drone Damage Amplifier II', 2)], typeId, () => 5);
    close(upgraded.squadrons[0].dps, 878.3483613628193);
  }
}
for (const [hull, bay, requests, active, dps, sustainedDps] of [
  ['Thanatos', [['Templar II', 6], ['Firbolg II', 6], ['Equite II', 12], ['Scarab II', 6]],
    [1, 1, 1, 2], [1, 1, 1, 1], 1559.5814732142858, 1281.1064762443438],
  ['Thanatos', [['Scarab II', 9], ['Templar II', 8], ['Equite II', 12]],
    [3, 2, 1], [2, 2, 0], 734.9866071428571, 562.7545248868778],
  ['Nyx', [['Malleus II', 30], ['Templar II', 12]], [5, 2], [4, 1], 13620.433258928571, 11381.118495475113]
]) {
  const { typeId } = ships.find(ship => ship.name === hull);
  const usage = { rows: [[], [], [], [], [], bay.map(([name, count]) => ({ name, count }))] };
  const stats = fit.fighters(usage, [], typeId, () => 5);
  const mix = fit.mixedFighterFlight(stats, new Map(bay.map(([name], i) => [name, requests[i]])));
  assert.deepEqual([...mix.selected.values()], active);
  close(mix.dps, dps);
  close(mix.sustainedDps, sustainedDps);
}
const fighterPreview = (hull, name, modules = [], rank = () => 5) => fit.fighters(
  { rows: [[], [], [], [], [], [{ name, count: 12 }]] }, modules,
  ships.find(ship => ship.name === hull).typeId, rank).squadrons[0];
const auditedDrone = (hull, name, modules = [], rank = () => 5) => fit.dps(
  { rows: [[], [], [], [], [], [{ name, count: 1 }]] }, modules, items,
  ships.find(ship => ship.name === hull), rank, true).flights[0];
// Pyfa 2.70.1, All 5, with one active mining or ice harvesting drone.
const orcaCore = entry('Large Industrial Core II');
for (const [hull, name, modules, resource, volume, cycle, speed] of [
  ['Dominix', 'Mining Drone II', [], 'Ore', 68.0625, 60, 687.5],
  ['Orca', 'Mining Drone II', [], 'Ore', 119.109375, 60, 687.5],
  ['Porpoise', 'Mining Drone II', [], 'Ore', 102.09375, 60, 687.5],
  ['Orca', "'Augmented' Mining Drone", [], 'Ore', 133.546875, 60, 756.25],
  ['Rorqual', "'Excavator' Mining Drone", [], 'Ore', 247.5, 60, 343.75],
  ['Orca', 'Mining Drone II', [entry('Large Drone Mining Augmentor I', 2)], 'Ore', 144.12234375, 60, 687.5],
  ['Orca', 'Mining Drone II', [orcaCore], 'Ore', 208.44140625, 60, 773.4375],
  ['Orca', 'Mining Drone II', [{ ...orcaCore, activeCount: 0 }], 'Ore', 119.109375, 60, 687.5],
  ['Rorqual', "'Excavator' Mining Drone", [entry('Capital Industrial Core II')], 'Ore', 990, 60, 464.0625],
  ['Orca', 'Ice Harvesting Drone II', [], 'Ice', 1000, 151.875, 343.75],
  ['Orca', 'Ice Harvesting Drone II', [orcaCore], 'Ice', 1000, 75.9375, 386.71875],
  ['Rorqual', "'Excavator' Ice Harvesting Drone", [], 'Ice', 1000, 146.475, 123.75]
]) {
  const flight = auditedDrone(hull, name, modules);
  assert.equal(flight.mining.resource, resource);
  close(flight.mining.yieldPerCycle, volume);
  close(flight.mining.cycle, cycle);
  close(flight.mining.rate, 60 * volume / cycle);
  close(flight.speed, speed);
  close(flight.dps, 0);
}
const mixedMiningNames = ["'Excavator' Mining Drone", "'Excavator' Ice Harvesting Drone"];
const mixedMiningUsage = { rows: [[], [], [], [], [], mixedMiningNames.map(name => ({ name, count: 1 }))] };
const mixedMiningRorqual = ships.find(ship => ship.name === 'Rorqual');
const mixedMining = fit.mixedDroneFlight(fit.dps(mixedMiningUsage, [], items, mixedMiningRorqual, () => 5, true),
  new Map(mixedMiningNames.map(name => [name, 1])));
close(mixedMining.miningRates.Ore, 247.5);
close(mixedMining.miningRates.Ice, 60000 / 146.475);
assert.equal(mixedMining.used, 50);
const miningHullRanks = name => ['industrial command ships', 'capital industrial ships'].includes(name) ? 3 : 5;
const riggedIceFlight = auditedDrone('Orca', 'Ice Harvesting Drone II', [entry('Large Drone Mining Augmentor I', 2)], miningHullRanks);
close(riggedIceFlight.mining.cycle, 139.42125);
close(auditedDrone('Orca', 'Mining Drone II', [orcaCore], miningHullRanks).mining.yieldPerCycle, 172.70859375);
close(auditedDrone('Rorqual', "'Pluto' Mining Drone", [], miningHullRanks).mining.yieldPerCycle, 171.6);
close(auditedDrone('Rorqual', "'Pluto' Ice Harvesting Drone", [], miningHullRanks).mining.cycle, 214.48125);
const rangeLink = (charge, activeCount = 1) => ({ ...entry('Omnidirectional Tracking Link II'), charge, activeCount });
// Pyfa 2.70.1, with ranked hull effects, modules, rigs, and scripts.
for (const [hull, name, modules, optimal, falloff, tracking, speed] of [
  ['Dominix', 'Garde II', [], 30937.5, 30000, .0462, .0000125],
  ['Ishtar', 'Praetor II', [], 6000, 5000, 1.0395, 2846.25],
  ['Ishtar', 'Garde II', [], 28125, 30000, .042, .0000125],
  ['Gila', 'Vespa II', [], 6000, 3000, .78, 2835],
  ['Dominix', 'Garde II', [rangeLink('optimal range script'), entry('Omnidirectional Tracking Enhancer II'),
    entry('Large Drone Scope Chip I')], 42511.05240144239, 45779.135850243096, .050589, .0000125],
  ['Ishtar', 'Praetor II', [entry('Drone Navigation Computer II', 2), entry('Large Drone Speed Augmentor I')],
    6000, 5000, 1.0395, 4931.051004111819],
  ['Vexor', 'Hammerhead II', [rangeLink('tracking speed script')], 5250, 3000, .9048, 2520],
  ['Vexor', 'Hammerhead II', [rangeLink('tracking speed script', 0)], 5250, 3000, .696, 2520]
]) {
  const flight = auditedDrone(hull, name, modules);
  close(flight.optimal, optimal);
  close(flight.falloff, falloff);
  close(flight.tracking, tracking);
  close(flight.speed, speed);
}
const droneHullRanks = name => ['assault frigates', 'heavy assault cruisers', 'command ships', 'black ops'].includes(name) ? 3 : 5;
for (const [hull, name, optimal, tracking, speed] of [
  ['Tristan', 'Hobgoblin II', 2625, 3.267, 4200],
  ['Ishkur', 'Hobgoblin II', 2625, 3.267, 4200],
  ['Algos', 'Hobgoblin II', 2625, 2.178, 5250],
  ['Prophecy', 'Hammerhead II', 5250, .696, 2835],
  ['Vexor Navy Issue', 'Hammerhead II', 5250, 1.044, 2520],
  ['Eos', 'Garde II', 25875, .03864, .0000125],
  ['Eos', 'Praetor II', 6900, .9261, 2070],
  ['Sin', 'Garde II', 27562.5, .04116, .0000125],
  ['Dominix Navy Issue', 'Garde II', 22500, .0504, .0000125],
  ['Myrmidon Navy Issue', 'Hammerhead II', 5250, 1.044, 2835],
  ['Mamba', 'Hobgoblin II', 2625, 2.178, 5250],
  ['Taipan', 'Hobgoblin II', 2625, 2.178, 4830]
]) {
  const flight = auditedDrone(hull, name, [], droneHullRanks);
  close(flight.optimal, optimal);
  close(flight.tracking, tracking);
  close(flight.speed, speed);
}
for (const [hull, name, modules, shield, armor, structure, ehp, recharge] of [
  ['Dominix', 'Garde II', [], 1350, 1800, 3240, 7768.735632183908, 400],
  ['Ishtar', 'Praetor II', [], 360, 1710, 1530, 4559.885057471264, 250],
  ['Gila', 'Vespa II', [], 1890, 735, 1575, 5270.785440613027, 200],
  ['Ishkur', 'Hobgoblin II', [], 137.5, 202.5, 450, 939.6551724137931, 125],
  ['Vexor', 'Hammerhead II', [entry('Medium Drone Durability Enhancer I', 2)],
    324, 583.2, 1296, 2606.896551724138, 200],
  ['Dominix', 'Heavy Armor Maintenance Bot I', [], 281.25, 468.75, 562.5, 1658.7301587301588, 250]
]) {
  const stats = auditedDrone(hull, name, modules).durability;
  close(stats.shield, shield);
  close(stats.armor, armor);
  close(stats.hull, structure);
  close(stats.effectiveHp, ehp);
  close(stats.recharge, recharge);
  close(stats.peakRecharge, 2.5 * shield / recharge);
}
// The docked fitting client applies the Ishkur's flat shield bonus before Drone Durability.
const ishkurDroneRanks = name => ({
  drones: 5, 'light drone operation': 5, 'gallente drone specialization': 1,
  'gallente frigate': 3, 'drone durability': 3
})[name] ?? 0;
close(auditedDrone('Incursus', 'Hobgoblin II', [], ishkurDroneRanks).durability.shield, 69);
close(auditedDrone('Ishkur', 'Hobgoblin II', [], ishkurDroneRanks).durability.shield, 103.5);
for (const [hull, name, layer, rate, optimal, speed] of [
  ['Dominix', 'Heavy Armor Maintenance Bot I', 'Armor', 15, 17187.5, 2500],
  ['Dominix', 'Heavy Shield Maintenance Bot II', 'Shield', 18, 17187.5, 3000],
  ['Dominix', 'Heavy Hull Maintenance Bot II', 'Hull', 9, 17187.5, 3000],
  ['Loggerhead', 'Heavy Armor Maintenance Bot II', 'Armor', 198, 12500, 3000]
]) {
  const flight = auditedDrone(hull, name);
  close(flight.optimal, optimal);
  close(flight.speed, speed);
  close(flight.repairs[layer], rate);
}
// Pyfa 2.70.1, All 5, unprojected utility drone stats on a Dominix.
for (const [name, optimal, speed, cycle, effects] of [
  ['Warrior SW-300', 8593.75, 4000, 5, [-5]],
  ['Hobgoblin SD-300', 8593.75, 4000, 5, [-8, -8]],
  ['Acolyte TD-300', 8593.75, 4000, 5, [-5, -5, -5]],
  ['Valkyrie TP-600', 12890.625, 3437.5, 5, [8]],
  ['Infiltrator EV-600', 7500, 3437.5, 6, [10]]
]) {
  const flight = auditedDrone('Dominix', name);
  close(flight.optimal, optimal);
  close(flight.speed, speed);
  close(flight.utility.cycle, cycle);
  assert.deepEqual(Array.from(flight.utility.effects, effect => effect.value), effects);
}
const hybridWeb = auditedDrone('Vexor', 'Orbweaver SW-300-I');
close(hybridWeb.dps, 24.2578125);
close(hybridWeb.optimal, 3000);
close(hybridWeb.falloff, 2000);
close(hybridWeb.utility.effects[0].value, -5);
const hybridNeut = auditedDrone('Vexor', 'Mosquito EV-600-I');
close(hybridNeut.dps, 36.38671875);
close(hybridNeut.optimal, 6000);
close(hybridNeut.utility.optimal, 7500);
close(hybridNeut.utility.effects[0].value, 10);
// Pyfa v2.70.1 fitted fighter bay volume at Fighter Hangar Management 0, III, and V.
// Bay type is needed before the fitting inventory is loaded.
assert.equal(fit.hasFighterBay(45647), true);
assert.equal(fit.hasFighterBay(45649), true);
assert.equal(fit.hasFighterBay(645), false);
const inventoryItems = items;
const bayFit = (name, contents) => ({
  hull: { id: ships.find(ship => ship.name === name).typeId },
  rows: [[], [], [], [], [], contents.map(([name, count]) => ({ name, count }))]
});
for (const [name, contents, expectedUsed, capacities] of [
  ['Thanatos', [['Templar II', 6], ['Templar II', 2], ['Scarab II', 3]], 17000, [75000, 86250, 93750]],
  ['Nyx', [['Malleus II', 6], ['Malleus II', 4], ['Ametat II', 6]], 30000, [110000, 126500, 137500]],
  ['Salvation', [['Cenobite II', 3]], 9000, [65000, 74750, 81250]],
  ['Caiman', [['Templar II', 6]], 6000, [40000, 46000, 50000]],
  ['Komodo', [['Malleus II', 6]], 10800, [45000, 51750, 56250]]
]) {
  const usage = bayFit(name, contents);
  [0, 3, 5].forEach((level, index) => {
    const stats = fit.bayUsage(usage, inventoryItems, () => level);
    close(stats.capacity, capacities[index]);
    close(stats.used, expectedUsed);
    assert.equal(stats.overLimit, false);
  });
}
const fittedThanatosBay = bayFit('Thanatos', [['Templar II', 6], ['Templar II', 2], ['Scarab II', 3]]);
const fittedThanatosFighters = fit.fighters(fittedThanatosBay, [], fittedThanatosBay.hull.id, () => 5);
assert.equal(fittedThanatosFighters.onboard, 11);
assert.equal(fit.mixedFighterFlight(fittedThanatosFighters, new Map([['Templar II', 1], ['Scarab II', 1]])).selectedFighters, 9);
assert.equal(fit.mixedFighterFlight(fittedThanatosFighters, new Map([['Templar II', 2], ['Scarab II', 1]])).selectedFighters, 11);
const crowdedBay = bayFit('Thanatos', [['Templar II', 80]]);
assert.equal(fit.bayUsage(crowdedBay, inventoryItems, () => 0).overLimit, true);
assert.equal(fit.bayUsage(crowdedBay, inventoryItems, () => 3).overLimit, false);
const droneBay = fit.bayUsage(bayFit('Dominix', [['Garde II', 2]]), inventoryItems, () => 5);
close(droneBay.capacity, 375);
close(droneBay.used, 50);
// Pyfa 2.70.1 fitted subsystem bay and bandwidth, with online bandwidth penalties.
for (const [hull, subsystem, capacity, bandwidth, maxDrones, tracking] of [
  ['Proteus', 'Proteus Offensive - Drone Synthesis Projector', 300, 125, 5, 0.042],
  ['Legion', 'Legion Offensive - Assault Optimization', 200, 50, 2, 0.0336]
]) {
  const usage = bayFit(hull, [['Garde II', 12]]);
  const ship = ships.find(entry => entry.name === hull);
  const modules = [entry(subsystem)];
  close(fit.bayUsage(usage, inventoryItems, () => 5, modules).capacity, capacity);
  const preview = fit.dps(usage, modules, items, ship, () => 5, true);
  close(preview.bandwidth, bandwidth);
  assert.equal(preview.flights[0].active, maxDrones);
  close(preview.flights[0].dps, 81.675 * maxDrones);
  close(preview.flights[0].tracking, tracking);
  close(preview.flights[0].durability.shield, 1350);
  const untrained = fit.dps(usage, modules, items, ship,
    skill => skill.endsWith('offensive systems') ? 0 : 5, true);
  close(untrained.bandwidth, bandwidth);
  close(untrained.flights[0].dps, 54.45 * maxDrones);
  assert.equal(fit.dps(usage, [], items, ship, () => 5, true).flights.length, 0);
}
for (const module of ['Warp Core Stabilizer I', 'Interdiction Nullifier I']) {
  const usage = bayFit('Ishtar', [['Garde II', 5]]);
  const preview = fit.dps(usage, [entry(module)], items, ships.find(ship => ship.name === 'Ishtar'), () => 5, true);
  close(preview.bandwidth, 62.5);
  assert.equal(preview.flights[0].active, 2);
}
close(fighterPreview('Thanatos', 'Templar II').sustainedDps, 422.06589366515834);
close(fighterPreview('Nyx', 'Malleus II').sustainedDps, 2718.659855769231);
close(fighterPreview('Thanatos', 'Equite II').sustainedDps, 371.25);
assert.equal(fighterPreview('Thanatos', 'Templar II', [entry('Fighter Support Unit II', 2)]).sustainedDps.toFixed(5), '460.20476');
// Pyfa 2.70.1 durability per fighter against an even damage mix.
for (const [hull, name, modules, shield, ehp, recharge, peak, signature] of [
  ['Thanatos', 'Templar II', [], 5104.6875, 5851.760563380282, 700, 18.231026785714285, 110],
  ['Thanatos', 'Templar II', [entry('Fighter Support Unit II', 2)],
    5735.626875, 6562.678169014086, 618.52, 23.18286746992822, 110],
  ['Nyx', 'Malleus II', [], 6926.5625, 7904.577464788733, 1000, 17.31640625, 110],
  ['Thanatos', 'Templar II', [entry('Capital Drone Durability Enhancer I', 3)],
    8820.9, 10039.042253521127, 700, 31.503214285714282, 110]
]) {
  const stats = fighterPreview(hull, name, modules).durability;
  close(stats.shield, shield);
  close(stats.hull, 100);
  close(stats.effectiveHp, ehp);
  close(stats.recharge, recharge);
  close(stats.peakRecharge, peak);
  close(stats.signature, signature);
}
const fighterRanks = name => ({ 'drone durability': 4, 'gallente carrier': 3 })[name] ?? 5;
const rankedFighter = fighterPreview('Thanatos', 'Templar II', [], fighterRanks).durability;
close(rankedFighter.shield, 4682.7);
close(rankedFighter.microwarpSignature, 660);
// Pyfa reads shieldBonus for Support Fighters. Native Dogma applies shieldCapacityBonus.
const omitSupportBonus = name => name === 'support fighters' ? 0 : 5;
const fittedScarab = [entry('Fighter Support Unit II', 2)];
close(fighterPreview('Chimera', 'Scarab II', fittedScarab, omitSupportBonus).durability.shield, 10533.75);
close(fighterPreview('Chimera', 'Scarab II', fittedScarab).durability.shield, 13167.1875);
close(fighterPreview('Salvation', 'Cenobite II', [], fighterRanks).durability.shield, 22500);
close(fighterPreview('Ymir', 'Dromi II', [], fighterRanks).durability.shield, 22500);
const evasiveFighter = fighterPreview('Thanatos', 'Equite II').durability.evasive;
close(evasiveFighter.signature, 17.6);
close(evasiveFighter.effectiveHp, 5677.4647887323945);
// Pyfa 2.70.1 fighter attributes with propulsion off and on.
for (const [hull, name, speed, boosted, optimal, falloff, cycle, strength] of [
  ['Archon', 'Cenobite II', 930, 5580, 12500, 5000, 6, 99],
  ['Chimera', 'Scarab II', 930, 5580, 9375, 8400, 10, 3.3],
  ['Thanatos', 'Siren II', 930, 3487.5, 20000, 0, 10, 1],
  ['Nidhoggur', 'Dromi II', 1046.25, 6277.5, 20000, 0, 10, -16.5],
  ['Thanatos', 'Equite II', 1625, 4875, 20000, 0, 10, -6]
]) {
  const squadron = fighterPreview(hull, name);
  close(squadron.speed, speed);
  close(squadron.propulsion[0].speed, boosted);
  close(squadron.support[0].optimal, optimal);
  close(squadron.support[0].falloff, falloff);
  close(squadron.support[0].cycle, cycle);
  close(squadron.support[0].strengths[0].amount, strength);
}
const fittedFighterRange = fighterPreview('Nidhoggur', 'Templar II', [
  entry('Drone Navigation Computer II'), entry('Capital Drone Speed Augmentor I'), entry('Capital Drone Scope Chip I'),
  { ...entry('Omnidirectional Tracking Link II'), charge: 'optimal range script' },
  entry('Omnidirectional Tracking Enhancer II'), entry('Fighter Support Unit II')
]);
close(fittedFighterRange.speed, 2282.628557492884);
close(fittedFighterRange.propulsion[0].speed, 12917.303399016162);
close(fittedFighterRange.attacks[0].optimal, 17176.182788461574);
close(fittedFighterRange.attacks[1].optimal, 16489.13547692311);
close(fittedFighterRange.attacks[1].falloff, 7629.855975040516);
const jumpFighter = fighterPreview('Nyx', 'Ametat II');
close(jumpFighter.speed, 722.5);
close(jumpFighter.jump.distance, 100000);
close(jumpFighter.jump.cycle, 8);
close(jumpFighter.attacks[0].optimal, 51000);
// Pyfa 2.70.1 nominal bomb damage, inactive by default, and full rearm times.
for (const [hull, name, payload] of [
  ['Nyx', 'Ametat II', 'Micro Electron Bomb'], ['Nyx', 'Termite II', 'Micro Concussion Bomb'],
  ['Hel', 'Gungnir II', 'Micro Shrapnel Bomb'], ['Wyvern', 'Antaeus II', 'Micro Scorch Bomb']
]) {
  const { typeId } = ships.find(ship => ship.name === hull);
  const usage = { rows: [[], [], [], [], [], [{ name, count: 8 }]] };
  const base = fit.fighters(usage, [], typeId, () => 5);
  const enabled = fit.fighters(usage, [], typeId, () => 5, new Set([name]));
  const [{ bomb, refuel }] = enabled.squadrons;
  assert.equal(bomb.name, payload);
  close(bomb.damage, 640);
  close(bomb.travel, 30000);
  close(bomb.blastRadius, 15000);
  close(bomb.cycle, 60);
  close(refuel, 2);
  assert.equal(bomb.magazine.charges, 3);
  close(bomb.magazine.perCharge, 20);
  close(bomb.magazine.fullRearm, 62);
  const requested = new Map([[name, 2]]);
  const result = fit.mixedFighterFlight(enabled, requested);
  const baseline = fit.mixedFighterFlight(base, requested);
  close(result.dps - baseline.dps, 8 * 640 / 60);
  close(result.volley - baseline.volley, 8 * 640);
  close(result.sustainedDps, baseline.dps);
}
for (const [hull, name, shots, perCharge, rearm] of [
  ['Thanatos', 'Templar II', 12, 4, 53], ['Nyx', 'Malleus II', 6, 6, 46]
]) {
  const { magazine } = fighterPreview(hull, name).attacks[0];
  assert.equal(magazine.charges, shots);
  close(magazine.perCharge, perCharge);
  close(magazine.fullRearm, rearm);
}
assert.equal(fighterPreview('Thanatos', 'Equite II').attacks[0].magazine, null);
const shadow = fighterPreview('Nyx', 'Shadow');
assert.deepEqual([...shadow.kamikaze.damage], [50000, 50000, 50000, 50000]);
close(shadow.kamikaze.range, 500);
close(shadow.kamikaze.signature, 5000);
close(shadow.refuel, 6);
close(shadow.dps, 2410.714285714286);
// Pyfa v2.70.1, All 5, one active loaded weapon and one online damage module.
for (const [ship, name, hardpoint, charge, upgrade, weaponDps, volley, sustained] of [
  [coercer.ship, 'Small Focused Pulse Laser I', 1, 'multifrequency s', 'Heat Sink I', '23.9', '55.4', '23.9'],
  [ships.find(ship => ship.name === 'Kestrel'), 'Rocket Launcher I', 2, 'scourge rocket',
    'Ballistic Control System I', '17.2', '60.7', '16.0']
]) {
  const loaded = { ...entry(name), hardpoint, charge };
  const damageModule = { ...entry(upgrade), activeCount: 0 };
  const result = fit.dps({ rows: [] }, [loaded, damageModule], items, ship, () => 5, true);
  assert.equal(result.weapon.toFixed(1), weaponDps);
  assert.equal(result.volley.toFixed(1), volley);
  assert.equal(result.sustainedWeapon.toFixed(1), sustained);
  close(fit.dps({ rows: [] }, [{ ...loaded, activeCount: 0 }, damageModule], items, ship, () => 5, true).weapon, 0);
  close(fit.dps({ rows: [] }, [{ ...loaded, charge: '' }, damageModule], items, ship, () => 5, true).weapon, 0);
}
const railgun = { ...entry('150mm Railgun I'), hardpoint: 1, charge: 'antimatter charge s' };
const executioner = ships.find(ship => ship.name === 'Executioner');
const scorchLaser = { ...entry('Small Focused Pulse Laser II'), hardpoint: 1, charge: 'scorch s' };
const scorchFit = [scorchLaser, entry('Heat Sink II')];
const scorchDps = fit.dps({ rows: [] }, scorchFit, items, executioner, () => 5, true);
assert.equal(scorchDps.weapon.toFixed(1), '38.2');
assert.equal(scorchDps.volley.toFixed(1), '86.1');
const scorchCycle = fit.cycleModifiers(scorchLaser.name, fit.cycle(scorchLaser.name), scorchFit, () => 5, executioner);
assert.equal((scorchCycle.energy / scorchCycle.duration).toFixed(3), '0.738');
const rageKestrel = fit.dps({ rows: [] }, [
  { ...entry('Rocket Launcher II'), hardpoint: 2, charge: 'scourge rage rocket' }, entry('Ballistic Control System II')
], items, ships.find(ship => ship.name === 'Kestrel'), () => 5, true);
assert.equal(rageKestrel.weapon.toFixed(1), '39.3');
assert.equal(rageKestrel.volley.toFixed(0), '97');
const rifter = ships.find(ship => ship.name === 'Rifter');
const autocannon = { ...entry('200mm AutoCannon II'), hardpoint: 1, charge: 'barrage s' };
const rifterWeapons = [autocannon, entry('Gyrostabilizer II')];
const barrageRifter = fit.dps({ rows: [] }, rifterWeapons, items, rifter, () => 5, true);
close(fit.cycleModifiers(autocannon.name, fit.cycle(autocannon.name), rifterWeapons, () => 5, rifter).duration,
  barrageRifter.volley / barrageRifter.weapon);
assert.equal(barrageRifter.weapon.toFixed(1), '43.9');
assert.equal(barrageRifter.volley.toFixed(1), '66.3');
const merlin = ships.find(ship => ship.name === 'Merlin');
const voidBlaster = { ...entry('Light Neutron Blaster II'), hardpoint: 1, charge: 'void s' };
const voidFit = [voidBlaster, entry('Magnetic Field Stabilizer II')];
const voidDps = fit.dps({ rows: [] }, voidFit, items, merlin, () => 5, true);
assert.equal(voidDps.weapon.toFixed(1), '75.7');
assert.equal(voidDps.volley.toFixed(0), '171');
const heatedVoid = fit.dps({ rows: [] }, [{ ...voidBlaster, overheatedCount: 1 }, voidFit[1]], items, merlin, () => 5, true);
assert.equal(heatedVoid.weapon.toFixed(0), '87');
assert.equal(heatedVoid.volley.toFixed(0), '196');
const mixedVoid = fit.dps({ rows: [] }, [{ ...voidBlaster, activeCount: 2, overheatedCount: 1 }, voidFit[1]],
  items, merlin, () => 5, true);
close(mixedVoid.weapon, heatedVoid.weapon + voidDps.weapon);
const blasterHardwirings = [3227, 3214];
const implantedVoid = fit.dps({ rows: [] }, voidFit, items, merlin, () => 5, true, blasterHardwirings);
assert.equal(implantedVoid.weapon.toFixed(1), '85.3');
assert.equal(implantedVoid.volley.toFixed(0), '181');
const implantedBlasterCapacitor = fit.simulate(437.5, 131.25, [voidBlaster], () => 5, merlin, voidFit, [], blasterHardwirings);
assert.equal(implantedBlasterCapacitor.drain.toFixed(3), '0.626');
for (const heated of [false, true]) {
  const blaster = { ...voidBlaster, overheatedCount: Number(heated) };
  const modules = [blaster, ...voidFit.slice(1)];
  const dps = fit.dps({ rows: [] }, modules, items, merlin, () => 5, true, blasterHardwirings);
  const cycle = fit.cycleModifiers(blaster.name, fit.cycle(blaster.name), modules, () => 5, merlin, heated, blasterHardwirings);
  close(cycle.duration, dps.volley / dps.weapon);
  const capacitor = fit.simulate(437.5, 131.25, [blaster], () => 5, merlin, modules, [], blasterHardwirings);
  // Void S increases the blaster's activation cost by 25%.
  close(capacitor.drain, cycle.energy * 1.25 / cycle.duration);
}
const furyCaracalModules = [
  { ...entry('Heavy Missile Launcher II'), hardpoint: 2, charge: 'scourge fury heavy missile' },
  entry('Ballistic Control System II')
];
const furyCaracal = fit.dps({ rows: [] }, furyCaracalModules, items, caracal, () => 5, true);
assert.equal(furyCaracal.weapon.toFixed(1), '54.8');
assert.equal(furyCaracal.volley.toFixed(0), '304');
const heatedCaracal = fit.dps({ rows: [] }, [{ ...furyCaracalModules[0], overheatedCount: 1 }, furyCaracalModules[1]],
  items, caracal, () => 5, true);
assert.equal(heatedCaracal.weapon.toFixed(1), '64.5');
close(heatedCaracal.volley, furyCaracal.volley);
const rapidLight = { ...entry('Rapid Light Missile Launcher II'), hardpoint: 2, charge: 'scourge fury light missile' };
const rapidFit = [rapidLight, entry('Ballistic Control System II')];
const rapidDps = fit.dps({ rows: [] }, rapidFit, items, caracal, () => 5, true);
assert.equal(rapidDps.weapon.toFixed(1), '60.8');
assert.equal(rapidDps.volley.toFixed(0), '175');
assert.equal(rapidDps.sustainedWeapon.toFixed(1), '37.9');
const drake = ships.find(ship => ship.name === 'Drake');
const nestor = ships.find(ship => ship.name === 'Nestor');
const nestorRepair = entry('Medium Solace Scoped Remote Armor Repairer');
close(fit.operational(new Map(), [nestorRepair], () => 5, nestor.typeId, 19250).remoteArmorRepair, 56);
close(fit.operational(new Map(), [nestorRepair], () => 5, nestor.typeId, 24750).remoteArmorRepair, 28);
const capitalArmor = entry('Capital Armor Repairer I');
const capitalShield = entry('Capital Shield Booster I');
const capitalRemoteArmor = entry('Capital Remote Armor Repairer I');
const capitalRemoteShield = entry('Capital Remote Shield Booster I');
const ninazu = ships.find(ship => ship.name === 'Ninazu');
const ninazuGroups = new Map(ninazu.page.attributes.map(group => [group.group, group.values]));
const triage = entry('Triage Module I');
const jammer = entry('Magnetometric ECM I');
const ecm = (source, {
  sourceHullId, rank = () => 0, distance = null, target = [], targetHullId = ninazu.typeId
} = {}) => fit.projectedEcm(source, sourceHullId, rank, distance, {
  attributes: fit.hullAttributes(targetHullId, target, () => 5, []), modules: target, hullId: targetHullId, rank: () => 5
});
const baselineJam = 3.3 / 79.2;
assert.equal((ecm([jammer]) * 100).toFixed(1), '4.2');
assert.equal(ecm([{ ...jammer, activeCount: 0 }]), null);
close(ecm([entry('Radar ECM I')]), 1.1 / 79.2);
const guristasRig = entry('Large Dread Guristas Synchronizer');
const guristasHardener = { ...entry('Dread Guristas Capital Flex Shield Hardener'), activeCount: 0 };
close(ecm([jammer, guristasRig]), baselineJam * 1.05);
close(ecm([jammer, guristasRig, guristasHardener]), baselineJam * 1.06);
close(ecm([jammer, guristasRig, guristasHardener], { distance: 28800 * 1.06 + 27000 }), baselineJam * 1.06 / 2);
close(ecm([jammer], { distance: 55800 }), baselineJam / 2);
close(ecm([jammer], { distance: 110000 }), 0);
close(ecm([{ ...jammer, count: 2, activeCount: 2, overheatedCount: 1 }]),
  1 - (1 - baselineJam) * (1 - baselineJam * 1.2));
close(ecm([jammer], { target: [triage] }), baselineJam * .00001);
close(ecm([jammer], { target: [{ ...triage, activeCount: 0 }] }), baselineJam);
close(ecm([jammer], { target: [entry('Siege Module II')], targetHullId: 19726 }),
  ecm([jammer], { targetHullId: 19726 }) * .00001);
close(ecm([jammer], { target: [entry('Large Industrial Core I')], targetHullId: 28606 }),
  ecm([jammer], { targetHullId: 28606 }) * .00001);
close(ecm([jammer], { target: [entry('Bastion Module I')], targetHullId: 28636 }),
  ecm([jammer], { targetHullId: 28636 }) / 2);
const blackbirdJam = baselineJam * 1.25 * 1.75 * 1.10 * (1 + .07 * fit.stacking(1));
close(ecm([jammer, entry('Small Particle Dispersion Augmentor I'), entry('Signal Distortion Amplifier I')],
  { sourceHullId: 632, rank: () => 5 }), blackbirdJam);
close(ecm([jammer], { sourceHullId: 632, rank: () => 5, distance: (28800 + 27000) * 1.5 * 1.625 }),
  baselineJam * 1.25 * 1.75 / 2);
close(ecm([{ ...jammer, overheatedCount: 1 }, entry('Tengu Core - Obfuscation Manifold')], { sourceHullId: 29984, rank: () => 5 }),
  baselineJam * 1.25 * 1.625 * 1.35);
const dampener = entry('Remote Sensor Dampener I');
const damp = (source, target = [], distance = null, rank = () => 0) =>
  fit.projectedDampening(source, undefined, rank, distance, target);
const dampedHull = (source, target) => fit.hullAttributes(ninazu.typeId, target, () => 5, [], damp(source, target));
const baseTargeting = dampedHull([], []);
close(dampedHull([dampener], []).get(76), baseTargeting.get(76) * .863);
close(dampedHull([dampener], [triage]).get(564), baseTargeting.get(564) * 10 * .9452);
const triageII = entry('Triage Module II');
close(damp([dampener], [triageII])[0][76], -4.11);
const twoDampRigs = { ...entry('Medium Inverted Signal Field Projector I'), count: 2 };
const celestisSource = ships.find(ship => ship.name === 'Celestis');
const riggedDamp = fit.projectedDampening([dampener, twoDampRigs], celestisSource.typeId, () => 5, null, [])[0];
assert.equal(riggedDamp[76].toFixed(1), '-26.0');
assert.equal(riggedDamp[564].toFixed(1), '-25.8');
const industrialCore = entry('Large Industrial Core I');
close(damp([dampener], [industrialCore])[0][76], -13.7 * .25);
close(damp([dampener], [{ ...industrialCore, activeCount: 0 }])[0][76], -13.7);
close(damp([dampener], [entry('Bastion Module I')])[0][76], -13.7);
const gate = entry('Tengu Core - Electronic Efficiency Gate');
const gateDamp = (targetHullId, rank, booster) =>
  fit.projectedDampening([dampener], undefined, () => 0, null, [gate], targetHullId, rank, booster)[0][76];
close(gateDamp(29984, () => 5), -13.7 * .85);
close(gateDamp(29984, () => 5, 98422), -13.7 * .85 * .88);
close(gateDamp(29988, () => 5), -13.7);
const sharpshooterMode = fit.dogma.types[34321];
const confessorDefenseMode = fit.dogma.types[34319];
const confessorPropulsionMode = fit.dogma.types[34323];
const confessorTargeting = mode => fit.hullAttributes(34317, [], () => 5, [],
  fit.projectedDampening([dampener], undefined, () => 0, null, [], 34317, () => 5, undefined, mode), mode);
assert.equal((confessorTargeting(confessorDefenseMode).get(76) / 1000).toFixed(1), '48.5');
assert.equal(confessorTargeting(confessorDefenseMode).get(564).toFixed(0), '561');
assert.equal((confessorTargeting(sharpshooterMode).get(76) / 1000).toFixed(0), '107');
assert.equal(confessorTargeting(sharpshooterMode).get(564).toFixed(0), '620');
close(fit.tacticalMultiplier(confessorDefenseMode, 267), 2 / 3);
close(fit.tacticalMultiplier(confessorPropulsionMode, 70), 2 / 3);
close(fit.tacticalMultiplier(fit.dogma.types[34564], 554, [3454]), 1 / 3);
close(fit.tacticalMultiplier(sharpshooterMode, 64, [3303]), 4 / 3);
const tacticalCases = [
  [34317, 34319, 34321, 'Small Focused Pulse Laser I', 'multifrequency s', 3281.25, 5468.75, 307.8125, 307.8125],
  [34562, 34564, 34570, '200mm AutoCannon I', 'emp s', 937.5, 937.5, 393.75, 525],
  [35683, 35686, 35688, 'Light Neutron Blaster I', 'antimatter charge s', 937.5, 1562.5],
  [34828, 35676, 35678, 'Light Missile Launcher I', 'scourge light missile', 5625, 9375],
  [89808, 90060, 90064, 'Light Missile Launcher I', 'scourge light missile', 5625, 9375],
];
for (const [hull, defense, sharp, name, charge, base, boosted, tracking, sharpTracking] of tacticalCases) {
  const module = { ...entry(name), hardpoint: true, charge };
  const stats = mode => fit.tacticalWeapons([module], hull, () => 5, fit.dogma.types[mode])[0];
  close(stats(defense).optimal ?? stats(defense).velocity, base);
  close(stats(sharp).optimal ?? stats(sharp).velocity, boosted);
  if (tracking) {
    close(stats(defense).tracking, tracking);
    close(stats(sharp).tracking, sharpTracking);
  }
  if (stats(sharp).velocity) close(stats(sharp).flightTime, 7.5);
}
const trackingFit = [{ ...entry('Small Focused Pulse Laser I'), hardpoint: 1, charge: 'multifrequency s' },
  { ...entry('Tracking Computer I'), charge: 'optimal range script' }, entry('Tracking Enhancer I'), entry('Small Energy Ambit Extension I')];
const trackStats = projected => fit.tacticalWeapons(trackingFit, 34317, () => 5, fit.dogma.types[34319], [], projected)[0];
assert.equal((trackStats().optimal / 1000).toFixed(2), '3.84');
assert.equal((trackStats().falloff / 1000).toFixed(2), '4.59');
assert.equal(trackStats().tracking.toFixed(0), '329');
const projectedTracking = fit.projectedDisruption([entry('Tracking Disruptor I')], undefined, () => 0, 0, 1);
assert.equal((trackStats(projectedTracking).optimal / 1000).toFixed(2), '3.25');
assert.equal(trackStats(projectedTracking).tracking.toFixed(0), '279');
const trackingImplant = fit.tacticalWeapons(trackingFit, 34317, () => 5, fit.dogma.types[34319], [9957], projectedTracking)[0];
assert.equal(trackingImplant.tracking.toFixed(0), '287');
const resistedTracking = fit.projectedDisruption([entry('Tracking Disruptor I')], undefined, () => 0, 0, 1 / 3);
const resistedFit = fit.tacticalWeapons(trackingFit, 34317, () => 5, fit.dogma.types[34321], [9957], resistedTracking)[0];
assert.equal((resistedFit.optimal / 1000).toFixed(2), '6.07');
assert.equal((resistedFit.falloff / 1000).toFixed(2), '4.36');
assert.equal(resistedFit.tracking.toFixed(0), '322');
const scriptedDisruptor = { ...entry('Tracking Disruptor I'), charge: 'tracking speed disruption script' };
const scriptedTracking = fit.projectedDisruption([scriptedDisruptor], undefined, () => 0, 0, 1);
close(scriptedTracking.find(rule => rule.attribute === 54).amount, 0);
close(scriptedTracking.find(rule => rule.attribute === 160).amount, -30.6);
const heatedCrucifier = [{ ...scriptedDisruptor, overheatedCount: 1 }];
const crucifierDisruption = distance => fit.projectedDisruption(heatedCrucifier, 2161, () => 5, distance, 1);
assert.equal(crucifierDisruption(90000).find(rule => rule.attribute === 160).amount.toFixed(1), '-63.1');
close(crucifierDisruption(90000).find(rule => rule.attribute === 54).amount, 0);
close(crucifierDisruption(120000).find(rule => rule.attribute === 160).amount,
  crucifierDisruption(90000).find(rule => rule.attribute === 160).amount / 2);
const inactiveTracking = trackingFit.map(module => ({ ...module, activeCount: 0 }));
assert.ok(fit.tacticalWeapons(inactiveTracking, 34317, () => 5, fit.dogma.types[34319])[0].optimal < trackStats().optimal);
const guidanceFit = [{ ...entry('Light Missile Launcher I'), hardpoint: 2, charge: 'scourge light missile' },
  entry('Missile Guidance Computer I'), entry('Missile Guidance Enhancer I'), entry('Small Hydraulic Bay Thrusters I')];
const projectedGuidance = fit.projectedDisruption([entry('Guidance Disruptor I')], undefined, () => 0, 0, 1);
const guided = fit.tacticalWeapons(guidanceFit, 34828, () => 5, fit.dogma.types[35676], [13248], projectedGuidance)[0];
assert.equal(guided.velocity.toFixed(0), '6515');
assert.equal(guided.flightTime.toFixed(2), '7.46');
assert.equal(guided.explosionVelocity.toFixed(0), '251');
assert.equal(guided.explosionRadius.toFixed(0), '30');
const regularRailFit = [{ ...entry('125mm Railgun I'), hardpoint: 1, charge: 'antimatter charge s' },
  { ...entry('Tracking Computer I'), charge: 'tracking speed script' }, entry('Tracking Enhancer I'), entry('Small Hybrid Ambit Extension I')];
const railStats = effects => fit.tacticalWeapons(regularRailFit, 16238, () => 5, undefined, [], effects)[0];
assert.equal((railStats().optimal / 1000).toFixed(1), '13.6');
assert.equal((railStats().falloff / 1000).toFixed(2), '8.09');
assert.equal(railStats().tracking.toFixed(0), '213');
const stackedDisruption = fit.projectedDisruption([entry('Tracking Disruptor I', 2)], undefined, () => 0, 0, 1);
assert.equal((railStats(stackedDisruption).optimal / 1000).toFixed(2), '9.97');
assert.equal(railStats(stackedDisruption).tracking.toFixed(0), '156');
assert.equal(railStats([...projectedTracking, ...scriptedTracking]).tracking.toFixed(0), '128');
const kestrelGuidance = guidanceFit.map(module => module.name === 'Missile Guidance Computer I'
  ? { ...module, charge: 'missile range script' } : module);
const kestrelWeapon = fit.tacticalWeapons(kestrelGuidance, 602, () => 5)[0];
assert.equal(kestrelWeapon.velocity.toFixed(0), '10644');
assert.equal(kestrelWeapon.flightTime.toFixed(2), '8.42');
assert.equal(kestrelWeapon.explosionRadius.toFixed(1), '28.7');
assert.equal(kestrelWeapon.explosionVelocity.toFixed(0), '266');
close(fit.cycleModifiers('Guidance Disruptor I', fit.cycle('Guidance Disruptor I'), [], () => 5).energy, 11.25);
const riggedGuidance = [{ ...entry('Guidance Disruptor I'), charge: 'missile range disruption script', overheatedCount: 1 },
  entry('Small Tracking Diagnostic Subroutines I', 2)];
const guidanceAt = distance => new Map(fit.projectedDisruption(riggedGuidance, 2161, () => 5, distance, 1)
  .map(rule => [rule.attribute, rule.amount]));
assert.equal(guidanceAt(90000).get(37).toFixed(1), '-36.4');
assert.equal(guidanceAt(90000).get(281).toFixed(1), '-36.4');
close(guidanceAt(90000).get(653), 0);
close(guidanceAt(90000).get(654), 0);
close(guidanceAt(120000).get(37), guidanceAt(90000).get(37) / 2);
const catalystWeapon = fit.tacticalWeapons([{ ...entry('Light Neutron Blaster I'), hardpoint: 1,
  charge: 'antimatter charge s' }], 16240, () => 5)[0];
assert.equal((catalystWeapon.optimal / 1000).toFixed(2), '1.41');
assert.equal((catalystWeapon.falloff / 1000).toFixed(2), '4.69');
assert.equal(catalystWeapon.tracking.toFixed(0), '712');
const caracalWeapon = fit.tacticalWeapons([{ ...entry('Heavy Missile Launcher I'), hardpoint: 2,
  charge: 'scourge heavy missile' }], 621, () => 5)[0];
close(caracalWeapon.velocity, 9675);
close(caracalWeapon.flightTime, 9.75);
close(caracalWeapon.explosionRadius, 105);
close(caracalWeapon.explosionVelocity, 127.5);
const advancedRail = { ...entry('125mm Railgun I'), hardpoint: 1, charge: 'antimatter charge s' };
const harpyWeapon = rank => fit.tacticalWeapons([advancedRail], 11381, rank)[0];
close(harpyWeapon(() => 5).optimal, 9843.75);
close(harpyWeapon(() => 5).falloff, 6250);
assert.equal(harpyWeapon(() => 5).tracking.toFixed(0), '139');
const splitHarpy = harpyWeapon(skill => skill === 'caldari frigate' ? 3 : skill === 'assault frigates' ? 2 : 5);
close(splitHarpy.optimal, 5625 * 1.45);
close(splitHarpy.tracking, 89.25 * 1.25 * 1.10);
const hawkLauncher = { ...entry('Light Missile Launcher I'), hardpoint: 2, charge: 'scourge light missile' };
close(fit.tacticalWeapons([hawkLauncher], 11379, () => 5)[0].velocity, 8437.5);
close(fit.tacticalWeapons([hawkLauncher], 11379, skill => skill === 'assault frigates' ? 2 : 5)[0].velocity, 6750);
const vargurGun = { ...entry('800mm Repeating Cannon I'), hardpoint: 1, charge: 'emp l' };
const vargurWeapon = fit.tacticalWeapons([vargurGun], 28665, () => 5)[0];
close(vargurWeapon.optimal, 2500);
close(vargurWeapon.falloff, 32250);
close(vargurWeapon.tracking, 7.425);
const tenguLauncher = { ...entry('Heavy Missile Launcher I'), hardpoint: 2, charge: 'scourge heavy missile' };
const tenguOffensive = entry('Tengu Offensive - Accelerated Ejection Bay');
close(fit.tacticalWeapons([tenguLauncher, tenguOffensive], 29984, () => 5)[0].velocity, 9675);
close(fit.tacticalWeapons([tenguLauncher, tenguOffensive], 29984,
  skill => skill === 'caldari offensive systems' ? 3 : 5)[0].velocity, 8385);
close(fit.tacticalWeapons([tenguLauncher, tenguOffensive], 11993, () => 5)[0].velocity, 6450);
const muninnWeapon = rank => fit.tacticalWeapons([tenguLauncher], 12015, rank)[0];
close(muninnWeapon(() => 5).explosionVelocity, 159.375);
close(muninnWeapon(skill => skill === 'heavy assault cruisers' ? 2 : 5).explosionVelocity, 140.25);
close(fit.tacticalWeapons([tenguLauncher], 29984, () => 5)[0].velocity, 6450);
const pirateLauncher = { ...entry('Light Missile Launcher I'), hardpoint: 2, charge: 'scourge light missile' };
const pirateMissile = fit.tacticalWeapons([pirateLauncher], 33816, () => 5)[0];
close(pirateMissile.velocity, 16875);
close(pirateMissile.flightTime, 3.75);
close(fit.tacticalWeapons([pirateLauncher], 33816, () => 0)[0].velocity, 11250);
const houndLauncher = { ...entry('Torpedo Launcher I'), hardpoint: 2, charge: 'scourge torpedo' };
const houndMissile = fit.tacticalWeapons([houndLauncher], 12034, () => 5)[0];
close(houndMissile.velocity, 4725);
close(houndMissile.flightTime, 16.2);
const naglfarGun = { ...entry('Hexa 2500mm Repeating Cannon I'), hardpoint: 1, charge: 'emp xl' };
const naglfarWeapon = fit.tacticalWeapons([naglfarGun], 19722, () => 5)[0];
close(naglfarWeapon.optimal, 15625);
close(naglfarWeapon.falloff, 36000);
assert.equal(naglfarWeapon.tracking.toFixed(4), '0.0519');
const vedmakGun = { ...entry('Heavy Entropic Disintegrator I'), hardpoint: 1, charge: 'tetryon exotic plasma m' };
const vedmakWeapon = fit.tacticalWeapons([vedmakGun], 47270, () => 5)[0];
assert.equal((vedmakWeapon.optimal / 1000).toFixed(1), '18.6');
close(vedmakWeapon.falloff, 0);
close(vedmakWeapon.tracking, 52.5);
const auditedDps = (hull, module) => fit.dps({ rows: [] }, [module], items, { typeId: hull }, () => 5, true);
assert.equal(auditedDps(33816, pirateLauncher).volley.toFixed(0), '257');
// Compare hull effects at split ranks independently of missile damage and application skills.
for (const [hullId, launcher, charge, ranks, velocity, time, volley] of [
  [33818, 'Rapid Light Missile Launcher I', 'scourge light missile',
    { 'caldari cruiser': 5, 'gallente cruiser': 3 }, 11250, 2.5, 145.25],
  [33820, 'Cruise Missile Launcher I', 'scourge cruise missile',
    { 'caldari battleship': 5, 'gallente battleship': 3 }, 14100, 7, 562.5],
  [12032, 'Torpedo Launcher I', 'scourge torpedo', { 'caldari frigate': 5, 'covert ops': 4 }, 3150, 10.8, 720],
  [11377, 'Torpedo Launcher I', 'inferno torpedo', { 'gallente frigate': 5, 'covert ops': 4 }, 3150, 10.8, 720],
  [12038, 'Torpedo Launcher I', 'mjolnir torpedo', { 'amarr frigate': 5, 'covert ops': 4 }, 3150, 10.8, 720]
]) {
  const module = { ...entry(launcher), charge, hardpoint: 2 };
  const rank = skill => ranks[skill] ?? 0;
  const [weapon] = fit.tacticalWeapons([module], hullId, rank);
  close(weapon.velocity, velocity);
  close(weapon.flightTime, time);
  close(fit.dps({ rows: [] }, [module], items, { typeId: hullId }, rank, true).volley, volley);
}
assert.equal(auditedDps(19722, naglfarGun).weapon.toFixed(0), '165');
const siegeGun = siege => fit.dps({ rows: [] }, [naglfarGun, siege], items, { typeId: 19722 }, () => 5, true);
const siegeModule = entry('Siege Module I');
assert.equal(siegeGun(siegeModule).weapon.toFixed(0), '1318');
assert.ok(Math.abs(siegeGun(siegeModule).volley - 5692) < 1);
close(siegeGun({ ...siegeModule, activeCount: 0 }).weapon, auditedDps(19722, naglfarGun).weapon);
for (const activeCount of [0, 1]) {
  const siege = { ...siegeModule, activeCount };
  const dps = siegeGun(siege);
  close(fit.cycleModifiers(naglfarGun.name, fit.cycle(naglfarGun.name), [naglfarGun, siege], () => 5, { typeId: 19722 }).duration,
    dps.volley / dps.weapon);
}
const vedmakDps = auditedDps(47270, vedmakGun);
assert.equal(vedmakDps.maxSpooledWeapon.toFixed(0), '374');
assert.equal(vedmakDps.longestSpool.toFixed(0), '123');
const xlLauncher = { ...entry('XL Torpedo Launcher I'), hardpoint: 2, charge: 'scourge xl torpedo' };
const phoenixFit = siege => fit.dps({ rows: [] }, [xlLauncher, siege], items, { typeId: 19726 }, () => 5, true);
assert.equal(phoenixFit(siegeModule).weapon.toFixed(0), '1366');
assert.equal(phoenixFit(siegeModule).volley.toFixed(0), '26804');
assert.equal(phoenixFit({ ...siegeModule, activeCount: 0 }).volley.toFixed(0), '10115');
const phoenixCharge = fit.tacticalWeapons([xlLauncher], 19726, () => 5)[0];
close(phoenixCharge.explosionRadius, 7500);
close(phoenixCharge.explosionVelocity, 63);
const bombLauncher = { ...entry('Bomb Launcher I'), charge: 'shrapnel bomb' };
const bomb = fit.tacticalWeapons([bombLauncher], 12034, () => 5)[0].bomb;
close(bomb.damage, 7250);
close(bomb.cycle, 90);
close(bomb.travel, 30000);
close(bomb.blastRadius, 15000);
assert.equal(auditedDps(12034, bombLauncher).weapon.toFixed(1), '80.6');
close(auditedDps(12034, { ...bombLauncher, activeCount: 0 }).weapon, 0);

// Pyfa 2.70.1 All 5, one loaded Tech II weapon. Active and heated regressions.
for (const [typeId, name, hardpoint, charge, dps, heatedDps, field, application] of [
  [16242, '280mm Howitzer Artillery II', 1, 'tremor s', '17.3316', '20.3901', 'optimal', 40500],
  [2006, 'Heavy Beam Laser II', 1, 'gleam m', '61.4931', '72.3448', 'optimal', 8250],
  [24688, '425mm Railgun II', 1, 'spike l', '31.3825', '36.9206', 'optimal', 174960],
  [73792, 'Ion Siege Blaster II', 1, 'void xl', '349.2393', '401.6252', 'optimal', 25781.25],
  [24698, 'Heavy Assault Missile Launcher II', 2, 'scourge rage heavy assault missile', '72.6911', '85.5190', 'velocity', 3515.625],
  [638, 'Rapid Heavy Missile Launcher II', 2, 'scourge fury heavy missile', '103.2250', '121.4411', 'velocity', 6450],
  [19726, 'XL Torpedo Launcher II', 2, 'scourge rage xl torpedo', '173.9262', '204.6191', 'velocity', 4350],
  [73793, 'XL Cruise Missile Launcher II', 2, 'scourge fury xl cruise missile', '100.7144', '118.4876', 'velocity', 10500],
  [52907, 'Ultratidal Entropic Disintegrator II', 1, 'occult xl', '1071.2591', '1231.9480', 'optimal', 42750],
  [54733, 'Large Vorton Projector II', 1, 'slambolt condenser pack l', '115.0213', '135.3192', 'optimal', 120000]
]) {
  const module = { ...entry(name), hardpoint, charge };
  assert.equal(auditedDps(typeId, module).weapon.toFixed(4), dps, name);
  assert.equal(auditedDps(typeId, { ...module, overheatedCount: 1 }).weapon.toFixed(4), heatedDps, name);
  close(fit.tacticalWeapons([module], typeId, () => 5)[0][field], application);
}
const techTwoBombLauncher = { ...entry('Bomb Launcher II'), charge: 'shrapnel bomb' };
assert.equal(auditedDps(12034, techTwoBombLauncher).weapon.toFixed(4), '93.5484');
close(fit.tacticalWeapons([techTwoBombLauncher], 12034, () => 5)[0].bomb.cycle, 77.5);
const smartbomb = entry('Large EMP Smartbomb II');
close(fit.tacticalWeapons([smartbomb], 638, () => 5)[0].area.radius, 6000);
close(auditedDps(638, smartbomb).volley, 300);
close(auditedDps(638, smartbomb).weapon, 40);
close(auditedDps(638, { ...smartbomb, activeCount: 0 }).weapon, 0);
close(auditedDps(638, { ...smartbomb, overheatedCount: 1 }).weapon, 300 / 6.375);
close(fit.simulate(10000, 100, [smartbomb], () => 5, { typeId: 47271 }).drain, 110 / 7.5);

const golemBastion = entry('Bastion Module I');
const bastionTorpedo = { ...entry('Torpedo Launcher II'), hardpoint: 2, charge: 'scourge rage torpedo', overheatedCount: 1 };
const golemWeapons = [bastionTorpedo, golemBastion];
const golemDps = fit.dps({ rows: [] }, golemWeapons, items, { typeId: 28710 }, () => 5, true);
close(golemDps.volley, 1922.8);
assert.equal(golemDps.weapon.toFixed(4), '446.0280');
assert.equal(golemDps.sustainedWeapon.toFixed(4), '421.5798');
close(fit.tacticalWeapons(golemWeapons, 28710, () => 5)[0].velocity, 4218.75);
const bastionDisintegrator = { ...entry('Supratidal Entropic Disintegrator II'), hardpoint: 1, charge: 'occult l' };
const babarogaWeapons = [bastionDisintegrator, entry('Imperial Navy Bastion Module')];
const babarogaDps = fit.dps({ rows: [] }, babarogaWeapons, items, { typeId: 88001 }, () => 5, true);
assert.equal(babarogaDps.maxSpooledWeapon.toFixed(4), '3314.4757');
close(fit.tacticalWeapons(babarogaWeapons, 88001, () => 5)[0].optimal, 34897.5);

const vorton = { ...entry('Medium Vorton Projector I'), hardpoint: 1, charge: 'galvasurge condenser pack m' };
const vortonStats = fit.tacticalWeapons([vorton], 54732, () => 5)[0];
close(vortonStats.optimal, 44550);
close(vortonStats.chainTargets, 10);
close(vortonStats.arcRange, 10000);
close(vortonStats.explosionRadius, 107.25);
close(vortonStats.explosionVelocity, 157.5);
assert.equal(auditedDps(54732, vorton).weapon.toFixed(0), '116');
assert.equal(auditedDps(54732, vorton).volley.toFixed(0), '936');
close(fit.cycleModifiers(vorton.name, fit.cycle(vorton.name), [vorton], () => 5).duration, 8.1);
const skuaRocket = { ...entry('Rocket Launcher I'), hardpoint: 2, charge: 'scourge rocket' };
const rocketStats = fit.tacticalWeapons([skuaRocket], 89808, () => 5, fit.dogma.types[90064])[0];
close(rocketStats.velocity, 3375 / .2857);
close(rocketStats.flightTime, 3);
for (const [hull, defense, sharp, name, charge, base, boosted] of [
  [34317, 34319, 34321, 'Small Focused Pulse Laser I', 'multifrequency s', '37.6', '50.1'],
  [34562, 34564, 34570, '200mm AutoCannon I', 'emp s', '33.7', '45.0'],
  [35683, 35686, 35688, 'Light Neutron Blaster I', 'antimatter charge s', '39.4', '52.5'],
  [34828, 35676, 35678, 'Light Missile Launcher I', 'scourge light missile', '14.6', '19.5'],
]) {
  const module = { ...entry(name), hardpoint: hull === 34828 ? 2 : 1, charge };
  const dps = mode => fit.dps({ rows: [] }, [module], items, { typeId: hull }, () => 5, true, [], fit.dogma.types[mode]).weapon;
  assert.equal(dps(defense).toFixed(1), base);
  assert.equal(dps(sharp).toFixed(1), boosted);
}
const scriptDamp = { ...dampener, charge: 'Scan Resolution Dampening Script' };
close(damp([scriptDamp])[0][76], 0);
close(damp([scriptDamp])[0][564], -27.4);
close(damp([dampener], [], 75000)[0][564], -6.85);
close(damp([dampener], [], null, () => 5)[0][564], -17.125);
assert.deepEqual(damp([{ ...dampener, activeCount: 0 }]), []);
const twiceDamped = dampedHull([{ ...dampener, activeCount: 2 }], []);
close(twiceDamped.get(76), baseTargeting.get(76) * .863 * (1 - .137 * fit.stacking(1)));
const inactiveTriageModule = { ...triage, activeCount: 0 };
const incomingTransfer = target => fit.projectedCapacitor([smallTransfer], 0, 0, undefined, undefined, undefined, target)[0].energy;
close(incomingTransfer([triage]), incomingTransfer([]) * 1e-6);
close(incomingTransfer([inactiveTriageModule]), incomingTransfer([]));
close(fit.projectedCapacitor([smallNeut], 4000, .2, undefined, undefined, undefined, [triage])[0].energy, projectedNeut[0].energy);
const triagedNinazu = [capitalArmor, capitalRemoteArmor, triage];
const triageStats = fit.operational(ninazuGroups, triagedNinazu, () => 5, ninazu.typeId);
assert.equal(triageStats.armorRepair.toFixed(1), '2346.7');
assert.equal(triageStats.remoteArmorRepair.toFixed(0), '1298');
close(triageStats.speedMultiplier, 0);
assert.equal(triageStats.align.toFixed(0), '276');
close(fit.hullAttributes(ninazu.typeId, triagedNinazu, () => 5).get(564), 750);
const triageCap = fit.capacitor(ninazu.typeId, triagedNinazu, () => 5);
const triageCycles = fit.simulate(triageCap.capacity, triageCap.recharge, triagedNinazu, () => 5, ninazu);
assert.equal((triageCycles.peak - triageCycles.drain).toFixed(0), '-505');
const inactiveTriage = fit.operational(ninazuGroups, [capitalArmor, capitalRemoteArmor, { ...triage, activeCount: 0 }], () => 5, ninazu.typeId);
assert.equal(inactiveTriage.remoteArmorRepair.toFixed(1), '64.9');
const ordinaryIncoming = fit.incomingRepair(nestor.typeId, [nestorRepair], () => 5, null, ninazu.typeId);
const triageIncoming = fit.incomingRepair(nestor.typeId, [nestorRepair], () => 5, null, ninazu.typeId, [triage]);
close(ordinaryIncoming[0][1], 56);
close(triageIncoming[0][1], 56e-6);
const lif = ships.find(ship => ship.name === 'Lif');
const lifGroups = new Map(lif.page.attributes.map(group => [group.group, group.values]));
const triagedLif = [capitalShield, capitalRemoteShield, entry('Triage Module II')];
for (const [typeId, fuel, cycles] of [[27951, 125, 4], [4294, 75, 6]]) {
  const stock = fit.triageFuel(fit.dogma.types[typeId], () => 5, 500);
  close(stock.perCycle, fuel);
  close(stock.secondsPerCycle, 300);
  close(stock.cycles, cycles);
}
for (const [ship, layer, expected] of [['Ninazu', 'Armor', 225], ['Lif', 'Shield', 225], ['Apostle', 'Hull', 112.5]]) {
  const selectedHull = ships.find(entry => entry.name === ship);
  const name = `Heavy ${layer} Maintenance Bot I`;
  const usage = { rows: [[], [], [], [], [], [{ name, count: 5 }]] };
  for (const modules of [[], [triage]]) {
    const result = fit.dps(usage, modules, items, selectedHull, () => 5, true);
    const flight = result.flights[0];
    close(flight.repairs[layer], expected);
    close(flight.active * flight.bandwidth, 125);
    close(flight.dps, 0);
    close(fit.mixedDroneFlight(result, new Map([[name, 3]])).repairs[layer], expected * 3 / 5);
  }
}
const lifTriageStats = fit.operational(lifGroups, triagedLif, () => 5, lif.typeId);
assert.equal(lifTriageStats.shieldBoost.toFixed(0), '4356');
assert.equal(lifTriageStats.remoteShieldRepair.toFixed(0), '1408');
assert.equal(lifTriageStats.align.toFixed(0), '279');
close(fit.hullAttributes(lif.typeId, triagedLif, () => 5).get(564), 812.5);
const lifTriageCap = fit.capacitor(lif.typeId, triagedLif, () => 5);
const lifTriageCycles = fit.simulate(lifTriageCap.capacity, lifTriageCap.recharge, triagedLif, () => 5, lif);
assert.equal((lifTriageCycles.peak - lifTriageCycles.drain).toFixed(0), '-729');
const capitalInjector = { ...entry('Capital Capacitor Booster I'), charge: 'navy cap booster 3200', chargeVolume: 96 };
// Pyfa v2.70.1 confirms Capital Repair Systems and Nanobot Accelerators compound on the local cycle.
const capitalRigRepair = entry('Capital Armor Repairer I');
const capitalNanobot = entry('Capital Nanobot Accelerator I');
const capitalNanobotII = entry('Capital Nanobot Accelerator II');
const capitalNanoPump = entry('Capital Auxiliary Nano Pump I');
for (const [rigs, duration, repair] of [
  [[], 22.5, 426.66666667],
  [[capitalNanobot], 19.125, 501.96078431],
  [[capitalNanobot, capitalNanobotII, capitalNanoPump], 15.3, 721.56862745]
]) {
  const rankRepair = name => name === 'capital repair systems' ? 5 : 0;
  for (const heated of [false, true]) {
    const module = { ...capitalRigRepair, overheatedCount: Number(heated) };
    const modules = [module, ...rigs];
    const cycle = fit.cycleModifiers(module.name, fit.cycle(module.name), modules, rankRepair, phoenix, heated);
    const expectedTime = duration * (heated ? .85 : 1);
    close(cycle.duration, expectedTime);
    close(fit.operational(new Map(), modules, rankRepair, phoenix.typeId).armorRepair, repair * (heated ? 1.1 / .85 : 1));
    close(fit.simulate(65625, 2887.5, [module], rankRepair, phoenix, modules).drain, 2400 / expectedTime);
  }
}
for (const [hull, repair, expected] of [[lif, capitalShield, '317'], [ninazu, capitalArmor, '426']]) {
  const modules = [repair, capitalInjector];
  const cap = fit.capacitor(hull.typeId, modules, () => 5);
  const fitWithBooster = fit.simulate(cap.capacity, cap.recharge, modules, () => 5, hull);
  const fitWithoutBooster = fit.simulate(cap.capacity, cap.recharge, [repair], () => 5, hull);
  close(fitWithoutBooster.drain - fitWithBooster.drain, 40000 / 85);
  assert.equal((fitWithBooster.peak - fitWithBooster.drain).toFixed(0), expected);
}
for (const [name, modules, expected, net, precision] of [
  ['Ninazu', [capitalArmor, capitalRemoteArmor], { armorRepair: '586.7', remoteArmorRepair: '64.9' }, '-133', 0],
  ['Lif', [capitalShield, capitalRemoteShield], { shieldBoost: '990.0', remoteShieldRepair: '64.0' }, '-243', 0],
  ['Apostle', [capitalRemoteArmor], { remoteArmorRepair: '60.8' }, '-3.88', 2],
  ['Minokawa', [capitalRemoteShield], { remoteShieldRepair: '60.0' }, '-5', 0]
]) {
  const hull = ships.find(ship => ship.name === name);
  const result = fit.operational(new Map(), modules, () => 5, hull.typeId);
  for (const [stat, amount] of Object.entries(expected)) assert.equal(result[stat].toFixed(1), amount, name);
  const cap = fit.capacitor(hull.typeId, modules, () => 5);
  const cycling = fit.simulate(cap.capacity, cap.recharge, modules, () => 5, hull);
  assert.equal((cycling.peak - cycling.drain).toFixed(precision), net, name);
}
const passiveDrakeModules = [entry('Medium Shield Extender II', 2), entry('Shield Recharger II'),
  entry('Medium Core Defense Field Purger I', 2)];
const drakeGroups = new Map(drake.page.attributes.map(group => [group.group, group.values]));
for (const [count, expected] of [[1, '56.2'], [2, '74.9']]) {
  const modules = [...passiveDrakeModules, entry('Shield Power Relay II', count)];
  const fitted = fit.hullAttributes(drake.typeId, modules, () => 5);
  close(fitted.get(263), 9625);
  assert.equal((2500 * fitted.get(263) / fitted.get(479)).toFixed(1), expected);
  const capacitor = fit.capacitor(drake.typeId, modules, () => 5);
  assert.equal((2.5 * capacitor.capacity / capacitor.recharge).toFixed(count === 1 ? 1 : 2), count === 1 ? '12.3' : '9.14');
}
const passiveDrakeNav = fit.operational(drakeGroups, passiveDrakeModules, name => name === 'shield rigging' ? 5 : 0, drake.typeId);
assert.equal((passiveDrakeNav.signatureBase * passiveDrakeNav.signatureMultiplier).toFixed(0), '339');
const marshalHull = ships.find(ship => ship.name === 'Marshal');
const marshalBuffer = fit.hullAttributes(marshalHull.typeId,
  [entry('Large Shield Extender II'), entry('1600mm Steel Plates I'), entry('Reinforced Bulkheads II')], () => 5);
close(marshalBuffer.get(263), 12750);
close(marshalBuffer.get(265), 12812.5);
close(marshalBuffer.get(9), 6500);
for (const [name, module, attribute, expected] of [
  ['Guardian', '1600mm Steel Plates I', 265, 8651.875], ['Basilisk', 'Large Shield Extender II', 263, 7105]
]) {
  const hull = ships.find(ship => ship.name === name);
  close(fit.hullAttributes(hull.typeId, [entry(module)], () => 5).get(attribute), expected);
}
const drakeLaunchers = [
  { ...entry('Heavy Missile Launcher II'), hardpoint: 2, charge: 'scourge fury heavy missile' },
  { ...entry('Heavy Missile Launcher II'), hardpoint: 2, charge: 'mjolnir fury heavy missile' },
  entry('Ballistic Control System II')
];
const furyDrake = fit.dps({ rows: [] }, drakeLaunchers, items, drake, () => 5, true);
assert.equal(furyDrake.weapon.toFixed(0), '103');
assert.equal(furyDrake.volley.toFixed(0), '760');
const drakeVolley = (launcher, hullRank) => fit.dps({ rows: [] }, [launcher, drakeLaunchers[2]], items,
  drake, skill => skill === 'caldari battlecruiser' ? hullRank : 5, true).volley;
close(drakeVolley(drakeLaunchers[0], 5) / drakeVolley(drakeLaunchers[0], 0), 1.5);
close(drakeVolley(drakeLaunchers[1], 5) / drakeVolley(drakeLaunchers[1], 0), 1);
const tengu = ships.find(ship => ship.typeId === 29984);
const tenguDps = fit.dps({ rows: [] }, [...drakeLaunchers, ...tenguSubsystems], items, tengu, () => 5, true);
assert.equal(tenguDps.weapon.toFixed(0), '148');
assert.equal(tenguDps.volley.toFixed(0), '684');
const tenguGroups = new Map(tengu.page.attributes.map(group => [group.group, group.values]));
const tenguNavigation = fit.operational(tenguGroups, tenguSubsystems, () => 5, tengu.typeId);
assert.equal((170 * 1.25 * tenguNavigation.speedMultiplier).toFixed(0), '244');
assert.equal(tenguNavigation.align.toFixed(2), '4.38');
close(tenguNavigation.signatureBase, 190);
assert.equal((fit.hullAttributes(tengu.typeId, tenguSubsystems, () => 5).get(263) / .5875 / 1000).toFixed(2), '9.57');
const legion = ships.find(ship => ship.typeId === 29986);
const legionSubsystems = ['Legion Core - Augmented Antimatter Reactor', 'Legion Defensive - Augmented Plating',
  'Legion Offensive - Liquid Crystal Magnifiers', 'Legion Propulsion - Intercalated Nanofibers'].map(name => entry(name));
const legionLaser = { ...entry('Heavy Pulse Laser II'), hardpoint: 1, charge: 'conflagration m' };
const legionWeaponFit = [legionLaser, entry('Heat Sink II'), ...legionSubsystems];
const legionDps = fit.dps({ rows: [] }, legionWeaponFit, items, legion, () => 5, true);
assert.equal(legionDps.weapon.toFixed(1), '98.3');
assert.equal(legionDps.volley.toFixed(0), '332');
const legionCap = fit.capacitor(legion.typeId, legionWeaponFit, () => 5);
const legionDrain = fit.simulate(legionCap.capacity, legionCap.recharge, [legionLaser], () => 5, legion, legionWeaponFit);
assert.equal(legionDrain.drain.toFixed(2), '1.85');
assert.equal((fit.hullAttributes(legion.typeId, legionSubsystems, () => 5).get(265) / .528125 / 1000).toFixed(1), '13.0');
const proteus = ships.find(ship => ship.typeId === 29988);
const proteusSubsystems = ['Proteus Core - Electronic Efficiency Gate', 'Proteus Defensive - Augmented Plating',
  'Proteus Offensive - Hybrid Encoding Platform', 'Proteus Propulsion - Hyperspatial Optimization'].map(name => entry(name));
const proteusDps = fit.dps({ rows: [] }, [
  { ...entry('Heavy Neutron Blaster II'), hardpoint: 1, charge: 'void m' }, entry('Magnetic Field Stabilizer II'), ...proteusSubsystems
], items, proteus, () => 5, true);
assert.equal(proteusDps.weapon.toFixed(0), '120');
assert.equal(proteusDps.volley.toFixed(0), '407');
assert.equal((fit.hullAttributes(proteus.typeId, proteusSubsystems, () => 5).get(265) / .553125 / 1000).toFixed(2), '9.89');
const loki = ships.find(ship => ship.typeId === 29990);
const lokiSubsystems = ['Loki Core - Dissolution Sequencer', 'Loki Defensive - Adaptive Defense Node',
  'Loki Offensive - Launcher Efficiency Configuration', 'Loki Propulsion - Intercalated Nanofibers'].map(name => entry(name));
const lokiDps = fit.dps({ rows: [] }, [...furyCaracalModules, ...lokiSubsystems], items, loki, () => 5, true);
assert.equal(lokiDps.weapon.toFixed(1), '82.2');
assert.equal(lokiDps.volley.toFixed(0), '304');
const foreignSubsystemDps = fit.dps({ rows: [] }, [...furyCaracalModules, ...tenguSubsystems], items, loki, () => 5, true);
close(lokiDps.weapon, foreignSubsystemDps.weapon * 2);
// Pyfa 2.70.1 All 5, one loaded weapon and its offensive subsystem.
for (const [ship, subsystem, name, charge, dps, application] of [
  [legion, 'Liquid Crystal Magnifiers', 'Heavy Pulse Laser II', 'Scorch M', 49.69642857142856, { optimal: 33075 }],
  [legion, 'Assault Optimization', 'Heavy Assault Missile Launcher II', 'Caldari Navy Inferno Heavy Assault Missile',
    59.80883865892036, { velocity: 3375, explosionVelocity: 151.5 }],
  [tengu, 'Magnetic Infusion Basin', 'Heavy Neutron Blaster II', 'Null M', 55.80494791666667, { optimal: 12600 }],
  [loki, 'Projectile Scoping Array', '425mm AutoCannon II', 'Barrage M', 57.53351026965725, { optimal: 3750 }],
  [loki, 'Launcher Efficiency Configuration', 'Heavy Assault Missile Launcher II', 'Caldari Navy Inferno Heavy Assault Missile',
    71.77060639070444, { velocity: 4218.75, explosionVelocity: 189.375 }]
]) {
  const modules = [{ ...entry(name), hardpoint: 1, charge }, entry(`${ship.name} Offensive - ${subsystem}`)];
  close(fit.dps({ rows: [] }, modules, items, ship, () => 5, true).weapon, dps);
  const [weapon] = fit.tacticalWeapons(modules, ship.typeId, () => 5);
  for (const [key, value] of Object.entries(application)) close(weapon[key], value);
}
const localShieldBooster = entry('Small Shield Booster I');
// Pyfa 2.70.1 All 5, fitted propulsion subsystem with a cold and heated drive.
for (const [ship, subsystem, name, activeSpeed, heatedSpeed, signature, energy] of [
  [legion, 'Wake Limiter', '10MN Afterburner II', 736.7788461538462, 980.1682692307692, 170, 22.5],
  [legion, 'Wake Limiter', '50MN Microwarpdrive II', 1475.9615384615383, 2088.9423076923076, 573.75, 120],
  [loki, 'Wake Limiter', '50MN Microwarpdrive II', 1407.4883643617022, 1995.6075465425533, 540, 120],
  [tengu, 'Fuel Catalyst', '10MN Afterburner II', 628.3948131443299, 940.3159230025774, 180, 22.5],
  [proteus, 'Localized Injectors', '50MN Microwarpdrive II', 1789.8053278688524, 2916.5343237704915, 948.75, 30]
]) {
  const groups = new Map(ship.page.attributes.map(group => [group.group, group.values]));
  const baseSpeed = fit.dogma.types[ship.typeId].attributes[37] * 1.25;
  const modules = [entry(`${ship.name} Propulsion - ${subsystem}`), entry(name)];
  const active = fit.operational(groups, modules, () => 5, ship.typeId);
  close(baseSpeed * active.speedMultiplier, activeSpeed);
  close(active.signatureBase * active.signatureMultiplier, signature);
  const heated = fit.operational(groups, [modules[0], { ...modules[1], overheatedCount: 1 }], () => 5, ship.typeId);
  close(baseSpeed * heated.speedMultiplier, heatedSpeed);
  close(fit.cycleModifiers(name, fit.cycle(name), modules, () => 5, ship).energy, energy);
}
const mixedAmplifiers = [entry('Shield Boost Amplifier II'), entry('Pith C-Type Shield Boost Amplifier')];
// Pyfa 2.70.1 All 5, local repair and resistance with defensive subsystem heat.
for (const [ship, subsystem, name, stat, amount, seconds] of [
  [legion, 'Nanobot Injector', 'Medium Armor Repairer II', 'armorRepair', 634.8, 6.975],
  [proteus, 'Nanobot Injector', 'Medium Armor Repairer II', 'armorRepair', 634.8, 6.975],
  [tengu, 'Amplification Node', 'Medium Shield Booster II', 'shieldBoost', 179.4, 2.325],
  [loki, 'Adaptive Defense Node', 'Medium Shield Booster II', 'shieldBoost', 179.4, 2.325]
]) {
  const modules = [entry(`${ship.name} Defensive - ${subsystem}`), { ...entry(name), overheatedCount: 1 }];
  close(fit.operational(new Map(), modules, () => 5, ship.typeId)[stat], amount / seconds);
  close(fit.cycleModifiers(name, fit.cycle(name), modules, () => 5, ship, true).duration, seconds);
}
for (const [ship, subsystem, layer, base, expected] of [
  [legion, 'Augmented Plating', 'Armor', 50, 84.375],
  [proteus, 'Augmented Plating', 'Armor', 50, 84.375],
  [tengu, 'Supplemental Screening', 'Shield', 0, 68.75],
  [loki, 'Augmented Durability', 'Shield', 50, 84.375]
]) {
  const skill = fit.dogma.types[dogmaType(`${ship.name} Defensive - ${subsystem}`).attributes[182]].name.toLowerCase();
  const modules = [entry(`${ship.name} Defensive - ${subsystem}`), { ...entry(`EM ${layer} Hardener II`), overheatedCount: 1 }];
  let resistance;
  fit.resistance(layer, 'EM resistance', `${base}%`, modules, new Map([[skill, 5]]), 1,
    value => { resistance = value; }, undefined, undefined, ship.typeId);
  close(resistance, expected);
}
const hotLocalShield = { ...localShieldBooster, overheatedCount: 1 };
for (const [ship, subsystem, name, cold, hot, stat, strength] of [
  [loki, 'Immobility Drivers', 'Stasis Webifier II', 22500, 32625, 'velocity', -60],
  [proteus, 'Friction Extension Processor', 'Warp Scrambler II', 12375, 16706.25, 'warpStrength', 2],
  [proteus, 'Friction Extension Processor', 'Warp Disruptor II', 33000, 44550, 'warpStrength', 1]
]) {
  const modules = [entry(`${ship.name} Core - ${subsystem}`),
    { ...entry(name, 3), activeCount: 2, overheatedCount: 1 }];
  const [heated, active, inactive] = fit.tackle(modules, ship.typeId, () => 5);
  close(heated.optimal, hot);
  close(active.optimal, cold);
  close(inactive.optimal, cold);
  assert.equal(inactive.inactive, true);
  close(active[stat], strength);
}
const legionHeatedNeut = { ...entry('Medium Energy Neutralizer II'), overheatedCount: 1 };
const legionNeutFit = [entry('Legion Core - Energy Parasitic Complex'), legionHeatedNeut];
const legionNeutCycle = fit.cycleModifiers(legionHeatedNeut.name, fit.cycle(legionHeatedNeut.name), legionNeutFit, () => 5, legion, true);
close(legionNeutCycle.duration, 9.3);
close(legionNeutCycle.energy, 112.5);
const [legionNeutProjection] = fit.projectedCapacitor(legionNeutFit, 10000, 0, legion.typeId, () => 5);
close(legionNeutProjection.duration, 9.3);
close(legionNeutProjection.energy, 270);
for (const [hull, optimal, falloff, amount, duration] of [
  ['Legion', 10000, 5000, 54, 3.875], ['Sentinel', 50000, 15000, 72, 4.25],
  ['Curse', 30000, 10000, 72, 4.25], ['Ashimmu', 20000, 7500, 63, 4.25],
  ['Armageddon', 15000, 6250, 36, 4.25], ['Cruor', 20000, 7500, 63, 4.25],
  ['Dragoon', 20000, 7500, 36, 4.25], ['Bhaalgorn', 10000, 5000, 63, 4.25],
  ['Hematos', 10000, 5000, 52.2, 4.25], ['Redeemer', 10000, 5000, 54, 4.25],
  ['Torrent', 10000, 5000, 36, 3.5]
]) {
  const modules = [{ ...entry('Medium Energy Nosferatu II'), overheatedCount: 1 }];
  if (hull === 'Legion') modules.push(entry('Legion Core - Energy Parasitic Complex'));
  const [stats] = fit.nosferatu(modules, ships.find(ship => ship.name === hull).typeId, () => 5);
  close(stats.optimal, optimal);
  close(stats.falloff, falloff);
  close(stats.amount, amount);
  close(stats.duration, duration);
}
for (const [hull, skill, optimal, falloff, amount] of [
  ['Sentinel', 'electronic attack ships', 34000, 11000, 36],
  ['Sentinel', 'amarr frigate', 10000, 5000, 57.6],
  ['Pilgrim', 'recon ships', 16000, 6500, 46.8],
  ['Rabisu', 'amarr cruiser', 20500, 10250, 57.6],
  ['Dagon', 'amarr carrier', 19000, 9500, 68.4],
  ['Revelation Navy Issue', 'amarr dreadnought', 17500, 5000, 63],
  ['Hematos', '', 10000, 5000, 52.2]
]) {
  const [stats] = fit.nosferatu([entry('Medium Energy Nosferatu II')],
    ships.find(ship => ship.name === hull).typeId, name => name === skill ? 3 : 0);
  close(stats.optimal, optimal);
  close(stats.falloff, falloff);
  close(stats.amount, amount);
}
const [riggedNos, inactiveNos] = fit.nosferatu([
  entry('Legion Core - Energy Parasitic Complex'), syncRig,
  { ...entry('Medium Energy Nosferatu II', 2), activeCount: 1, overheatedCount: 1 }
], legion.typeId, () => 5);
close(riggedNos.amount, 59.4);
close(riggedNos.optimal, 10500);
close(riggedNos.falloff, 5250);
close(riggedNos.duration, 3.7625);
assert.equal(inactiveNos.inactive, true);
close(inactiveNos.duration, 5);
const torrent = ships.find(ship => ship.name === 'Torrent');
const torrentNeut = { ...entry('Medium Energy Neutralizer II'), overheatedCount: 1 };
const torrentNeutCycle = fit.cycleModifiers(torrentNeut.name, fit.cycle(torrentNeut.name), [torrentNeut], () => 5, torrent, true);
close(torrentNeutCycle.duration, 8.4);
close(torrentNeutCycle.energy, 112.5);
const [torrentProjection] = fit.projectedCapacitor([torrentNeut], 10000, 0, torrent.typeId, () => 5);
close(torrentProjection.duration, 8.4);
close(torrentProjection.energy, 180);
for (const [hull, name, skillLevel, energy, duration, optimal, transfer] of [
  ['Vedmak', 'Medium Energy Neutralizer II', 5, 56.25, 12, 10000, 180],
  ['Rodiva', 'Medium Energy Neutralizer II', 5, 56.25, 12, 10000, 180],
  ['Zarmazd', 'Medium Remote Capacitor Transmitter II', 5, 45.75, 5, 13000, -117],
  ['Coercer Navy Issue', 'Small Energy Neutralizer II', 0, 33.75, 6, 5000, 55],
  ['Coercer Navy Issue', 'Small Energy Neutralizer II', 3, 23.625, 6, 5000, 71.5],
  ['Coercer Navy Issue', 'Small Energy Neutralizer II', 5, 16.875, 6, 5000, 82.5]
]) {
  const ship = ships.find(ship => ship.name === hull);
  const modules = [entry(name)];
  const rank = skill => skill === 'amarr destroyer' ? skillLevel : 5;
  const cycle = fit.cycleModifiers(name, fit.cycle(name), modules, rank, ship);
  close(cycle.energy, energy);
  close(cycle.duration, duration);
  const [projection] = fit.projectedCapacitor(modules, optimal, 0, ship.typeId, rank);
  close(projection.energy, transfer);
  close(projection.duration, duration);
}
const nosOnly = { ...entry('Medium Energy Nosferatu II'), overheatedCount: 1 };
for (const [hull, module, energy] of [
  ['Guardian', 'Medium Remote Armor Repairer II', 32.0625],
  ['Basilisk', 'Medium Remote Shield Booster II', 48],
  ['Vedmak', 'Medium Remote Armor Repairer II', 64.125],
  ['Ferox Navy Issue', 'Medium Shield Booster II', 33.75],
  ['Oracle', 'Mega Pulse Laser II', 6.75],
  ['Naga', '425mm Railgun II', 7.875],
  ['Harbinger', 'Heavy Pulse Laser II', 4.99875],
  ['Coercer Navy Issue', 'Small Focused Pulse Laser II', 1.665],
  ['Condor', 'Warp Scrambler II', 0.9],
  ['Keres', 'Remote Sensor Dampener II', 13.5],
  ['Keres', 'Warp Scrambler II', 2.25],
  ['Oneiros', 'Medium Remote Armor Repairer II', 32.0625],
  ['Scimitar', 'Medium Remote Shield Booster II', 48],
  ['Rodiva', 'Heavy Mutadaptive Remote Armor Repairer II', 288.5625],
  ['Zarmazd', 'Heavy Mutadaptive Remote Armor Repairer II', 96.1875],
  ['Absolution', 'Heavy Pulse Laser II', 4.99875],
  ['Harbinger Navy Issue', 'Heavy Pulse Laser II', 4.99875],
  ['Confessor', 'Small Focused Pulse Laser II', 1.665],
  ['Crucifier Navy Issue', 'Tracking Disruptor II', 2.025],
  ['Falcon', 'Magnetometric ECM II', 21.75],
  ['Griffin', 'Magnetometric ECM II', 21.75],
  ['Covetor', 'Strip Miner I', 17.25],
  ['Hulk', 'Ice Harvester II', 9]
]) {
  close(fit.cycleModifiers(module, fit.cycle(module), [], () => 5,
    ships.find(ship => ship.name === hull)).energy, energy);
}
const avalanche = ships.find(ship => ship.name === 'Avalanche');
const flexShield = entry('Capital Flex Shield Hardener I');
close(fit.simulate(65000, 2000, [flexShield], () => 5, avalanche).drain, 2.5);
close(fit.simulate(65000, 2000, [flexShield], () => 5, { typeId: 19726 }).drain, 25);
close(fit.simulate(65000, 2000, [{ ...flexShield, charge: 'Shield EM Resistance Script' }], () => 5, avalanche).drain, 2.5);
assert.equal(fit.projectedCapacitor([nosOnly], 10000, 0, torrent.typeId, () => 5).length, 0);
close(fit.simulate(2000, 200, [nosOnly], () => 5, torrent).drain, 0);
for (const [ship, names, cargo] of [
  [legion, ['Defensive - Covert Reconfiguration', 'Core - Dissolution Sequencer'], 548.25],
  [tengu, ['Defensive - Covert Reconfiguration', 'Core - Electronic Efficiency Gate'], 490],
  [proteus, ['Defensive - Nanobot Injector', 'Core - Electronic Efficiency Gate'], 440],
  [loki, ['Defensive - Covert Reconfiguration', 'Core - Dissolution Sequencer'], 450]
]) {
  const groups = new Map(ship.page.attributes.map(group => [group.group, group.values]));
  const modules = [...names, 'Offensive - Support Processor'].map(name => entry(`${ship.name} ${name}`));
  if (ship === legion) modules.push(entry('Expanded Cargohold II'));
  const stats = fit.operational(groups, modules, () => 5, ship.typeId);
  const baseCargo = vm.runInContext(`fittingBayCapacities[${ship.typeId}][0]`, context);
  close((baseCargo + stats.cargoAddition) * stats.cargoMultiplier, cargo);
  close(stats.lockedTargets, 8);
}
for (const [ship, name, layer, amount, seconds, energy, optimal, falloff] of [
  [legion, 'Medium Remote Armor Repairer II', 'armor', 294.4, 4.65, 96.1875, 12600, 37500],
  [proteus, 'Medium Remote Armor Repairer II', 'armor', 294.4, 4.65, 96.1875, 12600, 37500],
  [tengu, 'Medium Remote Shield Booster II', 'shield', 391, 6.2, 144, 6000, 51750],
  [loki, 'Medium Remote Shield Booster II', 'shield', 391, 6.2, 144, 6000, 51750],
  [loki, 'Medium Remote Armor Repairer II', 'armor', 294.4, 4.65, 96.1875, 12600, 37500]
]) {
  const modules = [entry(`${ship.name} Offensive - Support Processor`), { ...entry(name), overheatedCount: 1 }];
  const cycle = fit.cycleModifiers(name, fit.cycle(name), modules, () => 5, ship, true);
  close(cycle.duration, seconds);
  close(cycle.energy, energy);
  for (const [distance, multiplier] of [[optimal, 1], [optimal + falloff, .5]]) {
    const [[actualLayer, rate]] = fit.incomingRepair(ship.typeId, modules, () => 5, distance);
    assert.equal(actualLayer, layer);
    close(rate, amount / seconds * multiplier);
  }
}
for (const [booster, amplifiers, expected] of [
  [localShieldBooster, mixedAmplifiers, '32.8'],
  [hotLocalShield, mixedAmplifiers, '40.8'],
  [hotLocalShield, mixedAmplifiers.slice(0, 1), '31.2']
]) {
  const stats = fit.operational(new Map(), [booster, ...amplifiers], rank, explorer.ship.typeId);
  assert.equal((stats.shieldBoost / .725).toFixed(1), expected);
}
const lokiRepairs = fit.operational(new Map(), [localRepairer, localShieldBooster, ...lokiSubsystems], () => 5, loki.typeId);
const unbonusedRepairs = fit.operational(new Map(), [localRepairer, localShieldBooster], () => 5, loki.typeId);
close(lokiRepairs.armorRepair / unbonusedRepairs.armorRepair, 1.5);
close(lokiRepairs.shieldBoost / unbonusedRepairs.shieldBoost, 1.5);
// Pyfa v2.70.1 All 5, uniform incoming damage, local repairers active.
assert.equal((lokiRepairs.armorRepair / .584375).toFixed(1), '39.4');
assert.equal((lokiRepairs.shieldBoost / .55).toFixed(1), '35.5');
for (const [hull, subsystem, repairer, attribute, resonance, displayedRate] of [
  [legion, 'Legion Defensive - Nanobot Injector', localRepairer, 'armorRepair', .528125, '43.6'],
  [proteus, 'Proteus Defensive - Nanobot Injector', localRepairer, 'armorRepair', .553125, '41.6'],
  [tengu, 'Tengu Defensive - Amplification Node', localShieldBooster, 'shieldBoost', .5875, '33.2']
]) {
  const defensiveSubsystem = entry(subsystem);
  const active = fit.operational(new Map(), [repairer, defensiveSubsystem], () => 5, hull.typeId);
  const inactive = fit.operational(new Map(), [{ ...repairer, activeCount: 0 }, defensiveSubsystem], () => 5, hull.typeId);
  assert.equal((active[attribute] / resonance).toFixed(1), displayedRate);
  close(inactive[attribute], 0);
}
const bluePillFit = [localShieldBooster, entry('Shield Boost Amplifier I'), entry('Tengu Defensive - Amplification Node')];
const bluePill = fit.operational(new Map(), bluePillFit, () => 5, tengu.typeId, null, [], 9950);
assert.equal((bluePill.shieldBoost / .5875).toFixed(1), '51.8');
const exileFit = [localRepairer, entry('Legion Defensive - Nanobot Injector')];
const exile = fit.operational(new Map(), exileFit, () => 5, legion.typeId, null, [], 15479);
assert.equal((exile.armorRepair / .528125).toFixed(1), '52.3');
for (const [hull, modules, booster] of [[tengu, bluePillFit, 9950], [legion, exileFit, 15479]]) {
  close(fit.capacitor(hull.typeId, modules, () => 5, [booster]).capacity,
    fit.capacitor(hull.typeId, modules, () => 5).capacity);
}
const riggedKestrel = fit.dps({ rows: [] }, [
  { ...entry('Rocket Launcher I'), hardpoint: 2, charge: 'scourge rocket' },
  entry('Ballistic Control System I'), entry('Small Warhead Calefaction Catalyst I'), entry('Small Bay Loading Accelerator I')
], items, ships.find(ship => ship.name === 'Kestrel'), () => 5, true);
assert.equal(riggedKestrel.weapon.toFixed(1), '20.7');
assert.equal(riggedKestrel.volley.toFixed(1), '66.2');
const hybridFit = [railgun, entry('Magnetic Field Stabilizer I', 2)];
const hybridDps = fit.dps({ rows: [] }, hybridFit, items, explorer.ship, () => 5, true);
assert.equal(hybridDps.weapon.toFixed(1), '22.6');
assert.equal(hybridDps.volley.toFixed(1), '59.2');
assert.equal(hybridDps.sustainedWeapon.toFixed(1), '21.6');
const hybridCycle = fit.cycleModifiers(railgun.name, fit.cycle(railgun.name), hybridFit, () => 5, explorer.ship);
assert.equal((hybridCycle.energy / hybridCycle.duration).toFixed(3), '0.669');
const standardLaser = { ...entry('Small Focused Pulse Laser I'), hardpoint: 1, charge: 'standard s' };
const standardFit = [standardLaser, entry('Heat Sink I')];
const standardDps = fit.dps({ rows: [] }, standardFit, items, coercer.ship, () => 5, true);
assert.equal(standardDps.weapon.toFixed(1), '15.9');
assert.equal(standardDps.volley.toFixed(1), '36.9');
assert.equal(fit.simulate(875, 277.5, [standardLaser], () => 5, coercer.ship, standardFit).drain.toFixed(3), '0.395');
const flight = fit.dps({ rows: [[], [], [], [], [], [{ name: 'Hammerhead I', count: 5 }]] }, prophecy, items, combat.ship, rank, true).flights[0];
assert.equal(flight.dps.toFixed(1), '152.5');
// Pyfa v2.70.1, All 5, five active Hobgoblin II and one spare, two AE-K amplifiers.
const techTwoFlight = fit.dps({ rows: [[], [], [], [], [], [{ name: 'Hobgoblin II', count: 6 }]] },
  [entry('AE-K Compact Drone Damage Amplifier', 2)], items, combat.ship, () => 5, true).flights[0];
assert.equal(techTwoFlight.active, 5);
assert.equal(techTwoFlight.active * techTwoFlight.bandwidth, 25);
assert.equal(techTwoFlight.dps.toFixed(0), '199');
const mixedUsage = { rows: [[], [], [], [], [], [
  { name: 'Hobgoblin II', count: 1 }, { name: 'Hammerhead I', count: 3 }, { name: 'Hobgoblin II', count: 2 }
]] };
const droneFlightOn = (shipName, name, skills = () => 5, count = 10) => fit.dps({
  rows: [[], [], [], [], [], [{ name, count }]]
}, [], items, ships.find(ship => ship.name === shipName), skills, true).flights[0];
const perDroneDps = (shipName, name, skills) => {
  const flight = droneFlightOn(shipName, name, skills);
  return flight.dps / flight.active;
};
for (const [hull, drone, multiplier] of [
  ['Gila', 'Hammerhead I', 6], ['Gila', 'Hobgoblin I', 1],
  ['Worm', 'Hobgoblin I', 4], ['Rattlesnake', 'Garde I', 3.75],
  ['Rattlesnake', 'Ogre I', 3.75], ['Rattlesnake', 'Hammerhead I', 1],
  ['Ishtar', 'Garde I', 1.25], ['Ishtar', 'Ogre I', 1.5],
  ['Griffin Navy Issue', 'Hobgoblin I', 0.3], ['Orca', 'Hammerhead I', 3.5],
  ['Vexor', 'Hammerhead I', 1.5], ['Arbitrator', 'Hammerhead I', 1.5],
  ['Gnosis', 'Hammerhead I', 1.5]
]) {
  close(perDroneDps(hull, drone) / perDroneDps('Megathron', drone), multiplier);
}
assert.equal(droneFlightOn('Guardian-Vexor', 'Hobgoblin I').active, 10);
assert.equal(droneFlightOn('Megathron', 'Gecko').bandwidth, 50);
const noviceHybrid = name => name === 'hybrid drone specialization' ? 0 : 5;
close(perDroneDps('Megathron', 'Inshore EC-300-I') / perDroneDps('Megathron', 'Inshore EC-300-I', noviceHybrid), 1.15);
assert.equal(droneFlightOn('Megathron', 'Hammerhead II', name => name === 'gallente drone specialization' ? 0 : 5), undefined);
assert.equal(droneFlightOn('Megathron', 'Hornet EC-300'), undefined);
const controlRangeRank = name => ({ 'drone avionics': 5, 'advanced drone avionics': 3, 'heavy assault cruisers': 4,
  'amarr cruiser': 3 })[name] ?? 0;
const controlRange = (shipName, modules = []) => fit.operational(new Map(), modules, controlRangeRank,
  ships.find(ship => ship.name === shipName).typeId).droneRange;
close(controlRange('Ishtar', [entry('Drone Link Augmentor II')]), 98);
close(controlRange('Penitence'), 76.5);
close(controlRange('Griffin Navy Issue', [entry('Drone Link Augmentor I')]), 37);
close(controlRange('Megathron', [entry('Large Drone Control Range Augmentor I')]), 69);
const hullBot = droneFlightOn('Scythe', 'Light Hull Maintenance Bot I');
close(hullBot.repairs.Hull / hullBot.active,
  droneFlightOn('Megathron', 'Light Hull Maintenance Bot I').repairs.Hull / 5 * 2);

const mixedDps = fit.dps(mixedUsage, [entry('AE-K Compact Drone Damage Amplifier', 2)], items, combat.ship, () => 5, true);
const mixedCounts = new Map([['Hobgoblin II', 2], ['Hammerhead I', 3]]);
const dominix = ships.find(ship => ship.name === 'Dominix');
const sentryUsage = { rows: [[], [], [], [], [], [{ name: 'Garde I', count: 5 }, { name: 'Hammerhead I', count: 5 }]] };
const sentryRig = entry('Large Sentry Damage Augmentor I');
const droneAmplifier = entry('Drone Damage Amplifier II');
for (const [modules, expected] of [[[sentryRig], '408'], [[sentryRig, droneAmplifier], '486']]) {
  const result = fit.dps(sentryUsage, modules, items, dominix, () => 5, true);
  const sentries = result.flights.find(flight => flight.name === 'Garde I');
  assert.equal(sentries.dps.toFixed(0), expected);
  assert.equal(sentries.active * sentries.bandwidth, 125);
  const withoutRig = fit.dps(sentryUsage, modules.slice(1), items, dominix, () => 5, true);
  close(result.flights.find(flight => flight.name === 'Hammerhead I').dps,
    withoutRig.flights.find(flight => flight.name === 'Hammerhead I').dps);
}
const mixedFlight = fit.mixedDroneFlight(mixedDps, mixedCounts);
assert.equal(mixedDps.flights.length, 2);
assert.equal(mixedFlight.active, 5);
assert.equal(mixedFlight.used, 40);
assert.equal(mixedFlight.dps.toFixed(0), '225');
close(mixedFlight.dps, techTwoFlight.dps * 2 / 5 + mixedDps.flights.find(flight => flight.name === 'Hammerhead I').dps);
const limitedFlight = fit.mixedDroneFlight({ ...mixedDps, bandwidth: 25, droneLimit: 4 }, mixedCounts);
assert.ok(limitedFlight.active <= 4 && limitedFlight.used <= 25);

const { calculateResources, onlineModules, allFive } = vm.runInContext(`({
  calculateResources: calculateFittingResources,
  onlineModules: onlineFittingModules,
  allFive: new Map([...trainingSkillsById.values()].map(skill => [skill.name.toLowerCase(), 5]))
})`, context);
const avalancheFlexUsage = { hull: { id: avalanche.typeId },
  rows: [[{ module: flexShield, count: 1, fittedText: flexShield.name }]] };
close(calculateResources(avalancheFlexUsage, allFive).totals[1], 750);
for (const [ship, name, expected] of [
  [legion, 'Medium Remote Armor Repairer II', [6, 33]],
  [proteus, 'Medium Remote Armor Repairer II', [6, 33]],
  [tengu, 'Medium Remote Shield Booster II', [15.25, 16.25]],
  [loki, 'Medium Remote Shield Booster II', [15.25, 16.25]],
  [loki, 'Large Remote Shield Booster II', [123, 250]]
]) {
  const module = entry(name);
  const subsystem = entry(`${ship.name} Offensive - Support Processor`);
  const resources = calculateResources({ hull: { id: ship.typeId }, rows: [[module, subsystem]
    .map(module => ({ module, count: 1, fittedText: module.name }))] }, allFive);
  assert.deepEqual(Array.from(resources.totals), expected);
}
const sentryResources = calculateResources({ hull: { id: dominix.typeId }, rows: [[sentryRig, droneAmplifier]
  .map(module => ({ module, count: 1, fittedText: module.name }))] }, allFive);
close(sentryResources.limits[0], 712.5);
assert.deepEqual(Array.from(sentryResources.totals), [30, 1]);
for (const [hull, subsystem, name, cpu, grid] of [
  [loki, 'Covert Reconfiguration', 'Covert Ops Cloaking Device II', 0, 1],
  [proteus, 'Covert Reconfiguration', 'Covert Ops Cloaking Device II', 0, 1],
  [loki, 'Covert Reconfiguration', 'Covert Cynosural Field Generator I', 50, 10],
  [loki, 'Adaptive Defense Node', 'Covert Ops Cloaking Device II', 10100, 1]
]) {
  const modules = [entry(name), entry(`${hull.name} Defensive - ${subsystem}`)];
  const usage = { hull: { id: hull.typeId }, rows: [modules.map(module => ({ module, count: 1, fittedText: module.name }))] };
  assert.deepEqual(Array.from(calculateResources(usage, allFive).totals), [cpu, grid]);
  if (name === 'Covert Ops Cloaking Device II') {
    close(fit.cloak(modules, hull.typeId)[0].reactivation, subsystem === 'Covert Reconfiguration' ? 5 : 30);
  }
}
// Pyfa v2.70.1, All 5, with the same complete subsystem sets as the targeting checks.
for (const [hull, names, expected] of [
  [29984, tenguSubsystems.map(module => module.name), [734.375, 762.5]],
  [29986, ['Legion Core - Dissolution Sequencer', 'Legion Defensive - Augmented Plating',
    'Legion Offensive - Liquid Crystal Magnifiers', 'Legion Propulsion - Intercalated Nanofibers'], [387.5, 1350]],
  [29986, legionSubsystems.map(module => module.name), [387.5, 1620]],
  [29990, ['Loki Core - Dissolution Sequencer', 'Loki Defensive - Adaptive Defense Node',
    'Loki Offensive - Projectile Scoping Array', 'Loki Propulsion - Intercalated Nanofibers'], [412.5, 1100]],
  [29990, lokiSubsystems.map(module => module.name), [562.5, 875]],
  [29988, proteusSubsystems.map(module => module.name), [531.25, 1387.5]]
]) {
  const usage = { hull: { id: hull }, rows: [names.map(name => ({ module: { name }, count: 1, fittedText: name }))] };
  const { limits } = calculateResources(usage, allFive);
  limits.forEach((value, index) => close(value, expected[index]));
}
const shieldHardener = entry('EM Shield Hardener I');
const shieldAmplifier = entry('EM Shield Amplifier I');
const damageControl = entry('Damage Control I');
const readResistance = (layer, damage, base, modules, ranks = allFive, mode, booster) => {
  let value;
  fit.resistance(layer, `${damage} resistance`, `${base}%`, modules, ranks, 1, adjusted => { value = adjusted; }, mode, booster);
  return value;
};
const shieldEm = (modules, ranks = pilot) => readResistance('Shield', 'EM', 0, modules, ranks);
// Pyfa v2.70.1 applies resistance boosters independently of hardener stacking.
for (const [layer, damage, base, module, booster, expected] of [
  ['Shield', 'EM', 0, 'EM Shield Hardener II', 63605, 57.25],
  ['Armor', 'Thermal', 35, 'Thermal Armor Hardener II', 63615, 72.2125],
  ['Shield', 'EM', 0, 'EM Shield Hardener II', 98449, 57.7],
  ['Shield', 'Thermal', 20, 'Capital Flex Shield Hardener II', 98425, 39.088],
  ['Shield', 'Explosive', 50, 'Capital Flex Shield Hardener II', 98413, 61.93],
  ['Armor', 'Kinetic', 25, 'Capital Flex Armor Hardener II', 98437, 42.895]
]) {
  close(readResistance(layer, damage, base, [entry(module)], allFive, undefined, booster), expected);
}
close(readResistance('Structure', 'EM', 33, [], allFive, undefined, 98449), 37.02);
close(shieldEm([guristasRig]), 5);
close(shieldEm([guristasRig, guristasHardener]), 6);
close(shieldEm([guristasRig, { ...guristasHardener, count: 2 }]), 7);
// Pyfa v2.70.1 capital flex hardeners with and without scripts and heat.
for (const { name, layer, hullId, script, base, cold, hot, unscripted, draw } of [
  { name: 'Capital Flex Shield Hardener I', layer: 'Shield', hullId: phoenix.typeId,
    script: 'Shield EM Resistance Script', base: [0, 20, 40, 50],
    cold: [48, 20, 40, 50], hot: [57.6, 20, 40, 50], unscripted: [16, 32.8, 49.6, 58], draw: 50 },
  { name: 'Capital Flex Shield Hardener II', layer: 'Shield', hullId: phoenix.typeId,
    script: 'Shield Kinetic Resistance Script', base: [0, 20, 40, 50],
    cold: [0, 20, 74.2, 50], hot: [0, 20, 81.04, 50], unscripted: [19, 35.2, 51.4, 59.5], draw: 60 },
  { name: 'Dread Guristas Capital Flex Shield Hardener', layer: 'Shield', hullId: phoenix.typeId,
    script: 'Shield Explosive Resistance Script', base: [0, 20, 40, 50],
    cold: [0, 20, 40, 80], hot: [0, 20, 40, 86], unscripted: [20, 36, 52, 60], draw: 40 },
  { name: 'Capital Flex Armor Hardener I', layer: 'Armor', hullId: 19720,
    script: 'Armor Thermal Resistance Script', base: [50, 35, 25, 20],
    cold: [50, 66.2, 25, 20], hot: [50, 72.44, 25, 20], unscripted: [58, 45.4, 37, 32.8], draw: 50 },
  { name: 'Capital Flex Armor Hardener II', layer: 'Armor', hullId: 19720,
    script: 'Armor Explosive Resistance Script', base: [50, 35, 25, 20],
    cold: [50, 35, 25, 65.6], hot: [50, 35, 25, 74.72], unscripted: [59.5, 47.35, 39.25, 35.2], draw: 60 }
]) {
  const mod = entry(name);
  const loaded = { ...mod, charge: script };
  const wrongScript = layer === 'Shield' ? 'Armor EM Resistance Script' : 'Shield EM Resistance Script';
  for (const [module, expected] of [[mod, unscripted], [loaded, cold],
    [{ ...loaded, overheatedCount: 1 }, hot], [{ ...loaded, activeCount: 0 }, base],
    [{ ...mod, charge: wrongScript }, unscripted]]) {
    for (const [index, damage] of ['EM', 'Thermal', 'Kinetic', 'Explosive'].entries()) {
      close(readResistance(layer, damage, base[index], [module]), expected[index]);
    }
  }
  close(fit.simulate(65000, 2000, [{ ...loaded, overheatedCount: 1 }], () => 0, { typeId: hullId }).drain, draw);
}
// Split-rank Pyfa v2.70.1 cases include role bonuses and structure resistance.
for (const [name, ranks, expected] of [
  ['Prophecy', { 'amarr battlecruiser': 4 }, [1, .84, 1]],
  ['Vengeance', { 'amarr frigate': 5, 'assault frigates': 3 }, [1, .88, 1]],
  ['Monitor', { 'flag cruisers': 4 }, [.84, .84, .84]],
  ['Hubris', { 'gallente dreadnought': 4 }, [1, 1, .8]],
  ['Muninn', { 'minmatar cruiser': 3, 'heavy assault cruisers': 5 }, [.91, .91, 1]],
  ['Ibis', {}, [.92, 1, 1]],
  ['Outrider', { 'mining destroyer': 3 }, [.82, 1, 1]],
  ['Caiman', { 'caldari dreadnought': 3, 'gallente dreadnought': 5 }, [.88, 1, 1]]
]) {
  const multipliers = fit.hullResistance(ships.find(ship => ship.name === name), new Map(Object.entries(ranks)));
  ['Shield', 'Armor', 'Structure'].forEach((layer, index) => close(multipliers[layer], expected[index]));
}
const shieldResistanceUsage = hardener => ({
  hull: { id: ships.find(ship => ship.name === 'Incursus').typeId },
  rows: [[hardener, { module: shieldAmplifier, count: 1, fittedText: shieldAmplifier.name },
    { module: damageControl, count: 1, fittedText: damageControl.name }]]
});
// Pyfa v2.70.1 All 5 Brutix, comparing active and overheated Tech II modules.
const brutix = ships.find(ship => ship.name === 'Brutix');
const techTwoRepairer = entry('Medium Armor Repairer II');
const techTwoHardener = entry('EM Shield Hardener II');
const armorHardeners = entry('EM Armor Hardener II', 2);
// Pyfa v2.70.1 compensation, hardener heat, and Bastion's stacking group.
for (const [layer, damage, base, hardener, passive, cold, hot] of [
  ['Shield', 'EM', 0, 'EM Shield Hardener II', 'EM Shield Amplifier II', 73.33299960, 79.85159969],
  ['Armor', 'Thermal', 35, 'Thermal Armor Hardener II', 'Thermal Energized Membrane II', 83.08590877, 87.22046440]
]) {
  close(readResistance(layer, damage, base, [entry(hardener), entry(passive)]), cold);
  close(readResistance(layer, damage, base, [{ ...entry(hardener), overheatedCount: 1 }, entry(passive)]), hot);
}
const bastionDamageControl = entry('Damage Control II');
for (const [name, shield, armor, structure] of [
  ['Bastion Module I', 37.60479983, 69.56287990, 70.28158697],
  ['Republic Fleet Bastion Module', 46.51839986, 73.91103991, 70.28158697],
  ['Imperial Navy Bastion Module', 28.69119981, 65.21471988, 70.28158697]
]) {
  const module = entry(name);
  for (const [layer, base, inactive, active] of [
    ['Shield', 0, 12.5, shield], ['Armor', 50, 57.5, armor], ['Structure', 33, 59.8, structure]
  ]) {
    close(readResistance(layer, 'EM', base, [bastionDamageControl, module]), active);
    close(readResistance(layer, 'EM', base, [bastionDamageControl, { ...module, activeCount: 0 }]), inactive);
  }
}
close(readResistance('Armor', 'EM', 50, [], allFive, confessorDefenseMode), 100 - 50 * 2 / 3);
close(readResistance('Armor', 'EM', 50, [entry('Polarized Small Focused Pulse Laser')], allFive, confessorDefenseMode), 0);
// Pyfa v2.70.1 active resistance snapshots and current Dogma activation costs for all five energizers.
for (const [name, cost, duration] of [
  ['Capital Emergency Hull Energizer I', 10000, 14],
  ['Capital Implacable Compact Emergency Hull Energizer', 10000, 16.5],
  ['Capital Indefatigable Enduring Emergency Hull Energizer', 8000, 16.5],
  ['Capital Emergency Hull Energizer II', 12000, 17.5],
  ['Sisters Capital Emergency Hull Energizer', 8000, 19]
]) {
  const module = entry(name);
  const active = fit.simulate(65625, 2887.5, [module], () => 5, phoenix);
  assert.equal(active.drain, 0);
  assert.equal(active.stable, 1);
  assert.equal(active.activations.length, 1);
  assert.equal(active.activations[0].energy, cost);
  assert.equal(active.activations[0].duration, duration);
  assert.equal(active.activations[0].canActivate, true);
  assert.equal(fit.simulate(cost - 1, 2887.5, [module], () => 5, phoenix).activations[0].canActivate, false);
  for (const damage of ['EM', 'Thermal', 'Kinetic', 'Explosive']) {
    close(readResistance('Structure', damage, 33, [module]), 96.65);
    close(readResistance('Structure', damage, 33, [{ ...module, activeCount: 0 }]), 33);
  }
  close(readResistance('Shield', 'EM', 0, [module]), 0);
  close(readResistance('Armor', 'EM', 50, [module]), 50);
}
// Pyfa v2.70.1 All 5 Hawk, inactive and active Assault Damage Control II.
const hawk = ships.find(ship => ship.name === 'Hawk');
const assaultControl = entry('Assault Damage Control II');
for (const [activeCount, shield, armor, structure] of [[0, '7.5', '55.0', '53.1'], [1, '75.0', '87.5', '83.2']]) {
  const modules = [{ ...assaultControl, activeCount }];
  for (const [layer, base, expected] of [
    ['Shield', '0%', shield], ['Armor', '50%', armor], ['Structure', '33%', structure]
  ]) {
    let em;
    fit.resistance(layer, 'EM resistance', base, modules, allFive, 1, value => { em = value; });
    assert.ok(Math.abs(em - Number(expected)) <= .05000001, `${layer}: ${em}`);
  }
  const cap = fit.capacitor(hawk.typeId, modules, () => 5);
  const cycling = activeCount ? modules : [];
  const cycle = fit.simulate(cap.capacity, cap.recharge, cycling, () => 5, hawk, modules);
  assert.equal(cycle.drain.toFixed(3), activeCount ? '0.219' : '0.000');
  assert.equal((cycle.peak - cycle.drain).toFixed(2), activeCount ? '8.81' : '9.03');
}
// Pyfa v2.70.1, All 5 Brutix, heating individual identical hardeners.
for (const [overheatedCount, expected] of [[0, '88.3'], [1, '91.1'], [2, '92.8']]) {
  const modules = [{ ...armorHardeners, overheatedCount }];
  let em;
  fit.resistance('Armor', 'EM resistance', '50%', modules, allFive, 1, value => { em = value; });
  assert.equal(em.toFixed(1), expected);
  close(fit.simulate(300, 120, modules, () => 5, brutix).drain, 3);
}
for (const [heated, armorRate, em, repairDraw, net] of [
  [0, '83.3', '55.0', '17.8', '-3.11'],
  [1, '107.8', '66.0', '20.9', '-6.25']
]) {
  const repairer = { ...techTwoRepairer, overheatedCount: heated };
  const hardener = { ...techTwoHardener, overheatedCount: heated };
  const modules = [repairer, hardener];
  const stats = fit.operational(new Map(), modules, () => 5, brutix.typeId);
  assert.equal((stats.armorRepair / .675).toFixed(1), armorRate);
  assert.equal(shieldEm(modules, allFive).toFixed(1), em);
  const cap = fit.capacitor(brutix.typeId, modules, () => 5);
  const cycle = fit.simulate(cap.capacity, cap.recharge, modules, () => 5, brutix);
  assert.equal((cycle.drain - 2).toFixed(1), repairDraw);
  assert.equal((cycle.peak - cycle.drain).toFixed(2), net);
}
const hardenerRow = { module: shieldHardener, count: 1, fittedText: shieldHardener.name };
const activeShieldFit = shieldResistanceUsage(hardenerRow);
assert.equal(shieldEm(onlineModules(activeShieldFit).map(({ module }) => module)).toFixed(1), '66.8');
const inactiveShieldFit = shieldResistanceUsage({ ...hardenerRow, module: { ...shieldHardener, activeCount: 0 } });
assert.equal(shieldEm(onlineModules(inactiveShieldFit).map(({ module }) => module)).toFixed(1), '37.6');
const offlineShieldFit = shieldResistanceUsage({ ...hardenerRow, fittedText: `${shieldHardener.name} /offline` });
assert.equal(shieldEm(onlineModules(offlineShieldFit).map(({ module }) => module)).toFixed(1), '37.6');
close(calculateResources(activeShieldFit, pilot).totals[0] - calculateResources(offlineShieldFit, pilot).totals[0], 40);
close(calculateResources(activeShieldFit, pilot).totals[1] - calculateResources(offlineShieldFit, pilot).totals[1], 1);
for (const [usage, expectedDraw] of [[activeShieldFit, 2], [inactiveShieldFit, 0], [offlineShieldFit, 0]]) {
  const modules = onlineModules(usage).map(({ module }) => module);
  const cycling = modules.filter(({ activeCount }) => activeCount > 0);
  close(fit.simulate(425, 157, cycling, rank, incursus, modules).drain, expectedDraw);
}
const shieldCompensation = new Map(pilot).set('em shield compensation', 3);
close(shieldEm([shieldAmplifier, damageControl], shieldCompensation), 100 * (1 - .925 * (1 - .325 * 1.15)));
const remoteArmor = entry('Medium Solace Scoped Remote Armor Repairer');
assert.equal(fit.operational(new Map(), [remoteArmor], rank, combat.ship.typeId).remoteArmorRepair.toFixed(1), '37.3');
close(fit.operational(new Map(), [{ ...remoteArmor, activeCount: 0 }], rank, combat.ship.typeId).remoteArmorRepair, 0);
// Pyfa v2.70.1 remote ancillary repair at optimal and one falloff.
for (const [name, key, charge, optimal, falloff, empty, loaded, heated, draw] of [
  ['Medium Ancillary Remote Armor Repairer', 'remoteArmorRepair', 'Nanite Repair Paste', 8750, 2500,
    145 / 6, 72.5, 478.5 / 5.1, 155 / 6],
  ['Small Ancillary Remote Shield Booster', 'remoteShieldRepair', 'Navy Cap Booster 25', 4000, 6500,
    31.25, 31.25, 137.5 / 3.4, 0],
  ['Capital Ancillary Remote Armor Repairer', 'remoteArmorRepair', 'Nanite Repair Paste', 15000, 4000,
    530 / 12, 132.5, 1749 / 10.2, 1770 / 12],
  ['Capital Ancillary Remote Shield Booster', 'remoteShieldRepair', 'Navy Cap Booster 3200', 9000, 12000,
    106.25, 106.25, 137.5, 0]
]) {
  const mod = entry(name);
  const charges = { ...mod, charge };
  const hot = { ...charges, overheatedCount: 1 };
  const stats = (module, distance) => fit.operational(new Map(), [module], () => 0, phoenix.typeId, distance)[key];
  close(stats(mod, optimal), empty);
  close(stats(charges, optimal), loaded);
  close(stats(hot, optimal), heated);
  close(stats(hot, optimal + falloff), heated / 2);
  close(stats(hot, optimal + 3 * falloff + 1), 0);
  close(stats({ ...charges, activeCount: 0 }, optimal), 0);
  close(fit.simulate(65625, 2887.5, [charges], () => 0, phoenix).drain, draw);
  const incoming = fit.incomingRepair(phoenix.typeId, [hot], () => 0, optimal + falloff, explorer.ship.typeId);
  close(incoming[0][1], heated / 2);
}
const remoteRepairs = fit.operational(new Map(),
  [entry('Small Remote Shield Booster I'), entry('Small Remote Hull Repairer I')], rank, incursus.typeId);
close(remoteRepairs.remoteShieldRepair, 16.25);
close(remoteRepairs.remoteHullRepair, 8);
const augoror = ships.find(ship => ship.name === 'Augoror');
const cruiserRank = name => name === 'amarr cruiser' ? 3 : rank(name);
const bonusedRemote = fit.operational(new Map(), [remoteArmor], cruiserRank, augoror.typeId);
close(bonusedRemote.remoteArmorRepair, 224 * 1.375 / 6);
assert.equal(bonusedRemote.remoteArmorRepair.toFixed(1), '51.3');
const projected = fit.incomingRepair(augoror.typeId, [remoteArmor, localRepairer], cruiserRank);
assert.equal(projected.length, 1);
assert.equal(projected[0][0], 'armor');
close(projected[0][1], 224 * 1.375 / 6);
// Augoror role bonuses multiply optimal and falloff by 5.3.
const repairOptimal = 9625 * 5.3;
const repairFalloff = 2750 * 5.3;
close(fit.incomingRepair(augoror.typeId, [remoteArmor], cruiserRank, repairOptimal)[0][1], projected[0][1]);
close(fit.incomingRepair(augoror.typeId, [remoteArmor], cruiserRank, repairOptimal + repairFalloff)[0][1],
  projected[0][1] / 2);
assert.equal(fit.incomingRepair(augoror.typeId, [remoteArmor], cruiserRank, repairOptimal + 3 * repairFalloff + 1).length, 0);
close(fit.incomingRepair(augoror.typeId, [remoteArmor], () => 0, repairOptimal)[0][1], 224 / 6);
for (const [meters, expected] of [[50000, '51.3'], [65587.5, '25.7'], [95000, '0.0']]) {
  const repair = fit.incomingRepair(augoror.typeId, [remoteArmor], cruiserRank, meters, incursus.typeId);
  assert.equal((repair[0]?.[1] ?? 0).toFixed(1), expected);
}
assert.equal(fit.incomingRepair(augoror.typeId, [{ ...remoteArmor, activeCount: 0 }], cruiserRank).length, 0);
// Portable Pyfa v2.70.1, All 5 pilot.
for (const [shipName, moduleName, stat, expected] of [
  ['Osprey', 'Small Remote Shield Booster I', 'remoteShieldRepair', '26.4'],
  ['Scythe', 'Small Remote Shield Booster I', 'remoteShieldRepair', '26.4'],
  ['Exequror', 'Medium Solace Scoped Remote Armor Repairer', 'remoteArmorRepair', '60.7'],
  ['Deacon', 'Small Remote Armor Repairer I', 'remoteArmorRepair', '32.7'],
  ['Kirin', 'Small Remote Shield Booster I', 'remoteShieldRepair', '32.5'],
  ['Thalia', 'Small Remote Armor Repairer I', 'remoteArmorRepair', '32.7'],
  ['Scalpel', 'Small Remote Shield Booster I', 'remoteShieldRepair', '32.5']
]) {
  const ship = ships.find(candidate => candidate.name === shipName);
  assert.equal(fit.operational(new Map(), [entry(moduleName)], () => 5, ship.typeId)[stat].toFixed(1), expected);
}
const kirin = ships.find(ship => ship.name === 'Kirin');
const shieldTransfer = entry('Small Remote Shield Booster I');
const kirinCycle = fit.cycleModifiers(shieldTransfer.name, fit.cycle(shieldTransfer.name), [shieldTransfer], () => 5, kirin);
close(kirinCycle.duration, 3);
close(kirinCycle.energy, 16.3125);
for (const [shipName, module, draw] of [
  ['Thalia', entry('Small Remote Armor Repairer I'), '4.75'],
  ['Scalpel', shieldTransfer, '5.44']
]) {
  const ship = ships.find(candidate => candidate.name === shipName);
  assert.equal(fit.simulate(300, 120, [module], () => 5, ship).drain.toFixed(2), draw);
}
const resistanceRigFit = [
  entry('Multispectrum Shield Hardener I'), damageControl, entry('Multispectrum Energized Membrane I'),
  entry('Small EM Shield Reinforcer I'), entry('Small EM Armor Reinforcer I')
];
for (const [layer, bases, expected] of [
  ['Shield', [0, 20, 40, 50], ['49.3', '44.5', '58.4', '65.3']],
  ['Armor', [50, 35, 35, 10], ['72.6', '50.3', '50.3', '31.2']]
]) {
  for (const [index, damage] of ['EM', 'Thermal', 'Kinetic', 'Explosive'].entries()) {
    let resistance;
    fit.resistance(layer, `${damage} resistance`, `${bases[index]}%`, resistanceRigFit, pilot, 1,
      value => { resistance = value; });
    assert.equal(resistance.toFixed(1), expected[index], `${layer} ${damage}`);
  }
}
// The exact 31.15% midpoint is displayed as 31.1% in Pyfa for this fit.
let armorExplosive;
fit.resistance('Armor', 'Explosive resistance', '10%', resistanceRigFit, pilot, 1,
  value => { armorExplosive = value; });
close(armorExplosive, 31.15);
const heatedRigFit = resistanceRigFit.map(module => module === resistanceRigFit[0]
  ? { ...module, overheatedCount: 1 } : module);
for (const [index, damage] of ['EM', 'Thermal', 'Kinetic', 'Explosive'].entries()) {
  let resistance;
  fit.resistance('Shield', `${damage} resistance`, `${[0, 20, 40, 50][index]}%`, heatedRigFit, pilot, 1,
    value => { resistance = value; });
  assert.ok(Math.abs(resistance - [52.1, 48.2, 61.1, 67.6][index]) <= .05000001);
}
for (const [ship, modules, expected] of [
  [explorer.ship, heron, ['152.0', '7.8']],
  [explorer.ship, shieldTestFit, ['182.0', '8.8']],
  [explorer.ship, [...shieldTestFit, shieldBooster], ['157.0', '6.8']],
  [combat.ship, prophecy, ['71.0', '448.6']]
]) {
  const usage = { hull: { id: ship.typeId }, rows: [modules.map(module => ({
    module, count: module.count, fittedText: module.name
  }))] };
  const resources = calculateResources(usage, pilot, [13283, 9943, 13286]);
  assert.deepEqual(Array.from(resources.limits, (limit, index) => (limit - resources.totals[index]).toFixed(1)), expected);
}
const incursusUsage = modules => ({ hull: { id: incursus.typeId }, rows: [
  modules.map(module => ({ module, count: module.count, fittedText: module.name }))
] });
assert.equal(fit.operational(new Map(), riggedIncursus, gallenteRank, incursus.typeId).armorRepair.toFixed(1), '19.1');
assert.deepEqual(Array.from(calculateResources(incursusUsage([localRepairer]), pilot).totals), [5, 5]);
assert.deepEqual(Array.from(calculateResources(incursusUsage(riggedIncursus), pilot).totals), [5, 5.5]);
const twoPumpIncursus = [localRepairer, entry('Small Auxiliary Nano Pump I', 2)];
assert.equal(fit.operational(new Map(), twoPumpIncursus, gallenteRank, incursus.typeId).armorRepair.toFixed(1), '21.5');
const twoPumpResources = calculateResources(incursusUsage(twoPumpIncursus), pilot);
close(twoPumpResources.totals[1], 6.05);
close(twoPumpResources.limits[1], 54);
const mixedRepairRigs = [localRepairer, incursusRig, entry('Small Nanobot Accelerator I')];
assert.equal(fit.operational(new Map(), mixedRepairRigs, gallenteRank, incursus.typeId).armorRepair.toFixed(1), '22.4');
const mixedCapacitor = fit.simulate(300, 120, [localRepairer], gallenteRank, incursus, mixedRepairRigs);
close(mixedCapacitor.drain, 40 / 4.335);
assert.equal(mixedCapacitor.drain.toFixed(2), '9.23');
close(calculateResources(incursusUsage(mixedRepairRigs), pilot).totals[1], 6.05);
const twoAccelerators = [localRepairer, entry('Small Nanobot Accelerator I', 2)];
const twoAcceleratorCycle = 5.1 * .85 ** 2;
const twoAcceleratorRepair = fit.operational(new Map(), twoAccelerators, gallenteRank, incursus.typeId).armorRepair;
close(twoAcceleratorRepair, 69 * 1.225 / twoAcceleratorCycle);
assert.equal(twoAcceleratorRepair.toFixed(1), '22.9');
const twoAcceleratorCapacitor = fit.simulate(300, 120, [localRepairer], gallenteRank, incursus, twoAccelerators);
close(twoAcceleratorCapacitor.drain, 40 / twoAcceleratorCycle);
assert.equal(twoAcceleratorCapacitor.drain.toFixed(1), '10.9');
const twoAcceleratorResources = calculateResources(incursusUsage(twoAccelerators), pilot);
close(twoAcceleratorResources.totals[1], 6.05);
close(twoAcceleratorResources.limits[1], 54);
const ancillaryArmor = entry('Small Ancillary Armor Repairer');
const loadedArmor = { ...ancillaryArmor, charge: 'nanite repair paste', chargeVolume: .01 };
const accelerator = entry('Small Nanobot Accelerator I');
for (const [repairer, expected] of [[ancillaryArmor, '14.7'], [loadedArmor, '44.1']]) {
  const modules = [repairer, accelerator];
  const result = fit.operational(new Map(), modules, gallenteRank, incursus.typeId);
  assert.equal(result.armorRepair.toFixed(1), expected);
  close(fit.simulate(300, 120, [repairer], gallenteRank, incursus, modules).drain, 40 / 4.335);
  close(calculateResources(incursusUsage(modules), pilot).totals[1], 5.5);
}
const armorReload = fit.operational(new Map(), [loadedArmor, accelerator], gallenteRank, incursus.typeId).armorReloads[0];
assert.equal(armorReload.cycles, 8);
assert.equal(armorReload.reload, 60);
close(armorReload.cycleSeconds, 4.335);
const hullRepairer = entry('Small Hull Repairer I');
close(fit.operational(new Map(), [hullRepairer], gallenteRank, incursus.typeId).hullRepair, 25 / 25.5);
close(fit.simulate(300, 120, [hullRepairer], gallenteRank, incursus).drain, 30 / 25.5);
close(fit.operational(new Map(), [{ ...hullRepairer, activeCount: 0 }], gallenteRank, incursus.typeId).hullRepair, 0);
assert.equal((25 / 25.5).toFixed(1), '1.0');
const emHardener = entry('EM Armor Hardener I');
const armorResistanceFit = [emHardener, entry('EM Energized Membrane I'), entry('Damage Control I')];
let armorEm;
fit.resistance('Armor', 'EM resistance', '50%', armorResistanceFit, pilot, 1, value => { armorEm = value; });
assert.equal(armorEm.toFixed(1), '84.3');
emHardener.activeCount = 0;
fit.resistance('Armor', 'EM resistance', '50%', armorResistanceFit, pilot, 1, value => { armorEm = value; });
close(armorEm, 100 * (1 - .5 * .9 * (1 - .3471)));
console.log('Heron, Prophecy, Coercer and Incursus fitting benchmarks passed.');
