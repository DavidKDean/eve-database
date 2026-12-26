const fs = require('node:fs');
const path = require('node:path');
const { readClientSkillOrder, orderSkillRequirements } = require('./client-skill-order');
const { readJsonl } = require('./sde-tables');

const [directory, release, clientCache] = process.argv.slice(2);
if (!directory || !/^\d{8}T\d{6}Z$/.test(release ?? '')) {
  throw new Error('Supply the directory of CCP JSONL tables and their release ID.');
}

function read(table) {
  return readJsonl(path.join(directory, `${table}.jsonl`));
}

function index(table, key) {
  return new Map(read(table).map(row => [row[key], row]));
}

function plain(value = '') {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name) => entities[name])
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
      const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
      return point <= 0x10ffff ? String.fromCodePoint(point) : '';
    }).trim();
}

function shipDescription(raw = '') {
  const source = raw.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/\r\n?/g, '\n').trim();
  const quoted = /(^|\n\s*\n)(?:<i>\s*)?[“”"]([\s\S]+?)[”"]\s*(?:<\/i>)?\s*(?:(?:<i>\s*)?[-–—]\s*([^\n]+)|<i>([^\n]+)<\/i>)(?=\n[ \t]*\n|$)/i.exec(source);
  const italicExcerpt = /(^|\n\s*\n)<i>((?:(?!<\/i>)[\s\S])+)<\/i>\s*[-–—]\s*([^\n]+)(?=\n[ \t]*\n|$)/i.exec(source);
  const excerpt = quoted ?? italicExcerpt;
  if (excerpt) {
    const quote = plain(excerpt[2]);
    const quoteBy = plain(excerpt[3] ?? excerpt[4]);
    const body = plain(source.slice(0, excerpt.index) + '\n\n' + source.slice(excerpt.index + excerpt[0].length));
    if (quote && quoteBy) return { quote, quoteBy, intro: body.split(/\n+/).filter(Boolean) };
  }
  // Some descriptions consist entirely of attributed verse, speeches, or excerpts.
  const attributed = /\n[ \t]*(?:<i>[ \t]*[-–—]\s*((?:(?!<\/i>)[\s\S])+)<\/i>|[-–—][ \t]*([^\n]+))\s*$/i.exec(source);
  if (attributed) {
    const excerptSource = source.slice(0, attributed.index);
    const quote = plain(excerptSource);
    const quoteBy = plain(attributed[1] ?? attributed[2]).replace(/\s+/g, ' ');
    if (quote && quoteBy && !/\n<i>\s*[“”"]/i.test(excerptSource)) return { quote, quoteBy, intro: [] };
  }
  return { intro: plain(raw).split(/\n+/).filter(Boolean) };
}

const types = index('types', 'typeID');
const groups = index('groups', 'groupID');
const factions = index('factions', 'factionID');
const treeGroups = index('shipTreeGroups', 'groupID');
const typeElements = index('typeElements', 'typeID');
const treeElements = index('shipTreeElements', 'elementID');
const dogma = index('typeDogma', 'typeID');
const traits = index('typeBonus', 'typeID');
const attributeDefinitions = read('dogmaAttributes');
const attributeNames = new Map(attributeDefinitions.map(row => [row.attributeID, row.name]));
const attributesByName = new Map(attributeDefinitions.map(row => [row.name, row]));
const attributeTooltips = Object.create(null);
const levels = ['I', 'II', 'III', 'IV', 'V'];
const classGroups = new Map([
  ['Frigate', [25, 324, 830, 831, 834, 893, 1022, 1283, 1527]],
  ['Destroyer', [420, 541, 1305, 1534]],
  ['Cruiser', [26, 358, 832, 833, 894, 906, 963, 1972]],
  ['Battlecruiser', [419, 540, 1201]],
  ['Battleship', [27, 898, 900]],
  ['Hauler', [28, 380, 1202]],
  ['Freighter', [513, 902]],
  ['Dreadnought', [485, 4594]],
  ['Carrier', [547, 5120]]
].flatMap(([name, ids]) => ids.map(id => [id, name])));
const factionNames = new Map([
  [500005, 'Jovian Directorate'], [500010, 'Guristas'], [500012, 'Blood Raiders'],
  [500017, 'Society of Conscious Thought'], [500018, "Mordu's Legion"]
]);
const navyGroups = new Set([9, 17, 25, 47, 2101, 2102]);
const subgroupNames = new Map([
  ['Covert Ops', 'Covert Ops'], ['Logistics', 'Logistics Cruisers'],
  ['Deep Space Transport', 'Deep Space Transports'], ['Blockade Runner', 'Blockade Runners'],
  ['Heavy Interdiction Cruiser', 'Heavy Interdiction Cruisers'], ['Black Ops', 'Black Ops']
]);
const format = (value, unit = '') => `${value.toLocaleString('en-US', { maximumFractionDigits: 3 })}${unit ? ' ' + unit : ''}`;
const seconds = value => {
  const total = Math.round(value / 1000);
  return [Math.floor(total / 60) ? `${Math.floor(total / 60)}m` : '', `${total % 60}s`].filter(Boolean).join(' ');
};
const resistance = value => format((1 - value) * 100) + '%';
const damageTypes = ['EM', 'Thermal', 'Kinetic', 'Explosive'];
const characteristicFolder = 'assets/icons/ship_characteristics';
const officialCharacteristicFolder = `${characteristicFolder}/ccp`;
const legacyCharacteristicNames = {
  gunnery: 'projectileturrets', capacitor_warfare: 'energydestabilization',
  tracking_disruption: 'trackingdisruption', fleet_support: 'support',
  explorer: 'exploration', extra_large: 'xlarge'
};
const localCharacteristicNames = {
  damage_over_time: 'breacher_pods',
  precursor: 'entropic_disintegrators',
  vorton_projector: 'vorton_projectors',
  gunnery: 'projectile_turrets', capacitor_warfare: 'energy_destabilization',
  tracking_disruption: 'weapon_disruption', fleet_support: 'support',
  explorer: 'exploration', extra_large: 'xlarge', warp_prevention: 'warp_scrambling'
};
const project = path.join(__dirname, '../..');
const artworkArchive = path.join(project, 'assets/originals/archived-artwork/remaining-raster-before-webp');

function bundledCharacteristic(file) {
  const webp = file.replace(/\.png$/, '.webp');
  if (fs.existsSync(path.join(project, webp))) return webp;
  if (fs.existsSync(path.join(project, file))) return file;
}

function localCharacteristicIcons(icon) {
  const names = new Set([icon, localCharacteristicNames[icon] ?? icon]);
  return [...names].map(name => `${characteristicFolder}/characteristic_${name}.png`);
}

function matchingLocalCharacteristicIcon(icon, bytes) {
  return localCharacteristicIcons(icon).find(candidate => {
    const bundled = bundledCharacteristic(candidate);
    if (!bundled) return false;
    const file = path.join(bundled === candidate ? project : artworkArchive, candidate);
    return fs.existsSync(file) && bytes.equals(fs.readFileSync(file));
  });
}

function importCharacteristicIcons(cache) {
  const index = fs.readFileSync(path.join(cache, 'tq', 'resfileindex.txt'), 'utf8');
  const resources = new Map(index.split(/\r?\n/).map(line => line.split(',').slice(0, 2))
    .map(([resource, file]) => [resource.toLowerCase(), file]));
  fs.mkdirSync(path.join(project, officialCharacteristicFolder), { recursive: true });
  for (const { icon } of treeElements.values()) {
    if (!/^[a-z0-9_]+$/.test(icon)) continue;
    if ((icon === 'explorer' && bundledCharacteristic(localCharacteristicIcons(icon).at(-1))) ||
        bundledCharacteristic(`${officialCharacteristicFolder}/${icon}.png`)?.endsWith('.webp')) continue;
    const legacy = legacyCharacteristicNames[icon] ?? icon.replaceAll('_', '');
    const candidates = [
      `res:/ui/texture/eveicon/category_icons/${icon}_32px.png`,
      `res:/ui/texture/classes/shiptree/attributes/${legacy}.png`
    ];
    for (const key of candidates) {
      const resource = resources.get(key);
      if (!resource) continue;
      const file = path.join(cache, 'ResFiles', resource);
      if (!fs.existsSync(file)) continue;
      const bytes = fs.readFileSync(file);
      if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) continue;
      if (!matchingLocalCharacteristicIcon(icon, bytes)) {
        fs.writeFileSync(path.join(project, officialCharacteristicFolder, `${icon}.png`), bytes);
      }
      break;
    }
  }
}

function characteristicsFor(typeID) {
  return [...(typeElements.get(typeID)?.elements ?? [])].sort((a, b) => a.position - b.position)
    .flatMap(({ elementID }) => {
      const element = treeElements.get(elementID);
      if (!element?.name?.en) return [];
      const { icon } = element;
      const official = `${officialCharacteristicFolder}/${icon}.png`;
      const officialFile = path.join(project, official);
      const localCopy = fs.existsSync(officialFile)
        ? matchingLocalCharacteristicIcon(icon, fs.readFileSync(officialFile))
        : undefined;
      const localIcons = localCharacteristicIcons(icon);
      const candidates = icon === 'explorer' ? [...localIcons, official] : [localCopy, official, ...localIcons];
      const image = candidates.filter(Boolean).map(bundledCharacteristic).find(Boolean);
      return [{ name: element.name.en, description: plain(element.description?.en), ...(image ? { image } : {}) }];
    });
}

if (clientCache) importCharacteristicIcons(clientCache);
const clientSkillOrders = clientCache ? readClientSkillOrder(clientCache) : null;

function valuesFor(typeID) {
  return new Map((dogma.get(typeID)?.dogmaAttributes ?? []).map(({ attributeID, value }) =>
    [attributeNames.get(attributeID), value]));
}

function requirementsFor(typeID, level = 0, ancestors = new Set()) {
  const attributes = valuesFor(typeID);
  const rows = [];
  const requirements = [];
  for (let index = 1; index <= 6; index++) {
    const required = attributes.get(`requiredSkill${index}`);
    const rank = attributes.get(`requiredSkill${index}Level`);
    if (required && levels[rank - 1]) requirements.push([required, rank]);
  }
  for (const [required, rank] of orderSkillRequirements(clientSkillOrders, typeID, requirements)) {
    const name = types.get(required)?.name?.en;
    if (!name || ancestors.has(required)) continue;
    rows.push({ name: `${name} ${levels[rank - 1]}`, ...(level ? { level } : {}) });
    rows.push(...requirementsFor(required, level + 1, new Set([...ancestors, required])));
  }
  return rows;
}

function bonusesFor(typeID) {
  const record = traits.get(typeID);
  if (!record) return [];
  const groups = (record.types ?? []).map(({ typeID, bonuses }) =>
    [`${types.get(typeID)?.name?.en ?? 'Required skill'} bonuses (per skill level)`, bonuses]);
  groups.push(['Role Bonus', record.roleBonuses], ['Additional Bonuses', record.miscBonuses]);
  return groups.flatMap(([title, bonuses]) => {
    const lines = [...(bonuses ?? [])].sort((a, b) => a.importance - b.importance).flatMap(bonus => {
      const text = plain(bonus.bonusText?.en);
      if (!text) return [];
      const units = { 105: '%', 104: '×', 1: ' m', 3: ' s' };
      return [Number.isFinite(bonus.bonus) ? `${bonus.bonus}${units[bonus.unitID] ?? ''} ${text}` : text];
    });
    return lines.length ? [[title, lines]] : [];
  });
}

function statsFor(type) {
  const attrs = valuesFor(type.typeID);
  const registerTooltip = (label, key) => {
    const definition = attributesByName.get(key);
    const description = plain(definition?.tooltipDescription?.en);
    if (description) {
      const title = plain(definition.tooltipTitle?.en) || plain(definition.displayName?.en) || label;
      attributeTooltips[label.toLowerCase()] = { title, description };
    }
  };
  const row = (label, key, unit = '', transform = value => value) => {
    registerTooltip(label, key);
    const value = attrs.get(key);
    return Number.isFinite(value) ? [[label, format(transform(value), unit)]] : [];
  };
  const text = (label, value, key) => {
    if (key) registerTooltip(label, key);
    return value === undefined ? [] : [[label, value]];
  };
  const positiveRow = (label, key, unit) => {
    const values = row(label, key, unit);
    return attrs.get(key) > 0 ? values : [];
  };
  const duration = key => attrs.has(key) ? seconds(attrs.get(key)) : undefined;
  const fuelBay = positiveRow('Fuel Bay Capacity', 'specialFuelBayCapacity', 'm³');
  const hasJumpDrive = attrs.get('jumpDriveRange') > 0;
  const slots = [...row('High Power Slots', 'hiSlots'), ...row('Medium Power Slots', 'medSlots'), ...row('Low Power Slots', 'lowSlots')];
  const rigSize = ['', 'Small', 'Medium', 'Large', 'X-Large'][attrs.get('rigSize')] || '';
  const resonanceKey = (prefix, name) => {
    const key = prefix ? prefix + name[0] + name.slice(1).toLowerCase() : name.toLowerCase();
    return key + 'DamageResonance';
  };
  const resists = prefix => damageTypes.flatMap(name => {
    const key = resonanceKey(prefix, name);
    const value = attrs.get(key);
    registerTooltip(`${prefix || 'structure'}: ${name} resistance`, key);
    return text(name + ' resistance', Number.isFinite(value) ? resistance(value) : undefined);
  });
  const sensor = ['Radar', 'Ladar', 'Magnetometric', 'Gravimetric'].flatMap(name => {
    const key = `scan${name}Strength`;
    registerTooltip(`${name} Sensor Strength`, key);
    const value = attrs.get(key);
    return value > 0 ? [`${name} ${format(value)} points`] : [];
  }).join(', ');
  registerTooltip('Ship Warp Speed', 'baseWarpSpeed');
  const align = type.mass * attrs.get('agility') * Math.log(4) / 1e6;
  const headers = new Map();
  if (align > 0) headers.set('Navigation', { label: 'Align Time', value: format(align, 's') });
  for (const [group, prefix, hpKey] of [
    ['Shield', 'shield', 'shieldCapacity'], ['Armor', 'armor', 'armorHP'], ['Structure', '', 'hp']
  ]) {
    const hp = attrs.get(hpKey);
    const resonances = damageTypes.map(name => attrs.get(resonanceKey(prefix, name)));
    if (!(hp > 0) || !resonances.every(Number.isFinite)) continue;
    const average = resonances.reduce((sum, value) => sum + value, 0) / resonances.length;
    if (average > 0) headers.set(group, {
      label: 'EHP',
      value: (hp / average).toLocaleString('en-US', { maximumFractionDigits: 2 })
    });
  }
  const holds = [
    ['Mining Hold', 'generalMiningHoldCapacity'], ['Gas Hold', 'specialGasHoldCapacity'],
    ['Mineral Hold', 'specialMineralHoldCapacity'], ['Ammo Hold', 'specialAmmoHoldCapacity'],
    ['Command Center Hold', 'specialCommandCenterHoldCapacity'], ['Planetary Commodities Hold', 'specialPlanetaryCommoditiesHoldCapacity'],
    ['Quafe Hold', 'specialQuafeHoldCapacity'], ['Corpse Hold', 'specialCorpseHoldCapacity'],
    ['Booster Hold', 'specialBoosterHoldCapacity'], ['Subsystem Hold', 'specialSubsystemHoldCapacity'],
    ['Ice Hold', 'specialIceHoldCapacity'], ['Mobile Depot Hold', 'specialMobileDepotHoldCapacity'],
    ['Colony Resources Hold', 'specialColonyResourcesHoldCapacity'], ['Expedition Hold', 'specialExpeditionHoldCapacity']
  ].flatMap(([label, key]) => positiveRow(label, key, 'm³'));
  const groups = [
    ['Shield', [...row('Shield capacity', 'shieldCapacity', 'HP'), ...text('Shield recharge time', duration('shieldRechargeRate'), 'shieldRechargeRate'), ...resists('shield')]],
    ['Armor', [...row('Armor hitpoints', 'armorHP', 'HP'), ...resists('armor')]],
    ['Structure', [...row('Structure hitpoints', 'hp', 'HP'), ...resists('')]],
    ['Capacitor', [...row('Capacitor Capacity', 'capacitorCapacity', 'GJ'), ...text('Capacitor recharge time', duration('rechargeRate'), 'rechargeRate'),
      ...text('Remote Capacitor Transmitter Impedance', attrs.has('remoteCapacitorImpedance')
        ? resistance(attrs.get('remoteCapacitorImpedance')) : undefined, 'remoteCapacitorImpedance')]],
    ['Navigation', [...row('Maximum velocity', 'maxVelocity', 'm/sec'), ...text('Mass', Number.isFinite(type.mass) ? format(type.mass, 'kg') : undefined, 'mass'),
      ...row('Inertia modifier', 'agility', '×'), ...row('Ansiblex activation cost', 'baseJumpBridgeCapacitorCost', 'GJ'),
      ...row('Ship Warp Speed', 'warpSpeedMultiplier', 'AU/s', value => value * (attrs.get('baseWarpSpeed') ?? 1))]],
    ['Targeting', [...row('Maximum target range', 'maxTargetRange', 'km', value => value / 1000),
      ...row('Max locked targets', 'maxLockedTargets'), ...row('Signature radius', 'signatureRadius', 'm'),
      ...row('Scan resolution', 'scanResolution', 'mm'), ...row('Maximum directional scan range', 'maxDirectionalScanRange', 'AU', value => value / 149597870700),
      ...text('Sensor strength', sensor || undefined)]],
    ['Drones', [...row('Drone Capacity', 'droneCapacity', 'm³'), ...row('Drone Bandwidth', 'droneBandwidth', 'Mbit/sec'),
      ...positiveRow('Fighter Hangar Capacity', 'fighterCapacity', 'm³'), ...positiveRow('Launch Tubes', 'fighterTubes'),
      ...positiveRow('Light Fighter Squadrons', 'fighterLightSlots'), ...positiveRow('Support Fighter Squadrons', 'fighterSupportSlots'),
      ...positiveRow('Heavy Fighter Squadrons', 'fighterHeavySlots')]],
    ['Inventory', [...text('Volume', Number.isFinite(type.volume) ? format(type.volume, 'm³') +
      (type.packagedVolume ? ` (${format(type.packagedVolume, 'm³')} Packaged)` : '') : undefined, 'volume'),
      ...text('Capacity', Number.isFinite(type.capacity) ? format(type.capacity, 'm³') : undefined, 'capacity'),
      ...(hasJumpDrive ? [] : fuelBay), ...holds, ...positiveRow('Frigate Escape Bay', 'frigateEscapeBayCapacity'),
      ...text('Cargo Scan Resistance', attrs.get('cargoScanResistance') > 0
        ? format(attrs.get('cargoScanResistance') * 100) + '%' : undefined, 'cargoScanResistance')]],
    ['Electronic Resistances', [
      ['Remote Electronic Assistance Impedance', 'remoteAssistanceImpedance'],
      ['ECM Resistance', 'ECMResistance'],
      ['Remote Logistics Impedance', 'remoteRepairImpedance'],
      ['Capacitor Warfare Resistance', 'energyWarfareResistance'],
      ['Sensor Warfare Resistance', 'sensorDampenerResistance'], ['Stasis Webifier Resistance', 'stasisWebifierResistance'],
      ['Target Painter Resistance', 'targetPainterResistance'],
      ['Weapon Disruption Resistance', 'weaponDisruptionResistance']].flatMap(([label, key]) =>
      text(label, attrs.has(key) ? resistance(attrs.get(key)) : undefined, key))],
    ['Shared Facilities', [
      ...positiveRow('Fleet Hangar Capacity', 'fleetHangarCapacity', 'm³'),
      ...positiveRow('Ship Maintenance Bay Capacity', 'shipMaintenanceBayCapacity', 'm³'),
      ...positiveRow('Maximum Jump Clones', 'maxJumpClones'),
      ...text('Recloner Consumption Type', types.get(attrs.get('reclonerFuelType'))?.name?.en, 'reclonerFuelType')
    ]],
    ['Jump Drive Systems', [
      ...text('Jump Drive Capacitor Need', attrs.get('jumpDriveCapacitorNeed') > 0
        ? format(attrs.get('jumpDriveCapacitorNeed') * 100) + '%' : undefined, 'jumpDriveCapacitorNeed'),
      ...positiveRow('Maximum Jump Range', 'jumpDriveRange', 'ly'),
      ...text('Jump Drive Fuel Need', types.get(attrs.get('jumpDriveConsumptionType'))?.name?.en, 'jumpDriveConsumptionType'),
      ...positiveRow('Jump Drive Consumption Amount', 'jumpDriveConsumptionAmount', 'units'),
      ...positiveRow('Jump Portal Activation Cost', 'jumpPortalCapacitorNeed', 'GJ'),
      ...positiveRow('Conduit Jump Consumption Amount', 'conduitJumpDriveConsumptionAmount', 'units'),
      ...positiveRow('Conduit Jump Passenger Count', 'conduitJumpPassengerCount'),
      ...(hasJumpDrive ? fuelBay : [])
    ]],
    ['Fitting', [...row('CPU Output', 'cpuOutput', 'tf'), ...row('Powergrid Output', 'powerOutput', 'MW'),
      ...row('Calibration', 'upgradeCapacity', 'points'), ...row('Turret Hardpoints', 'turretSlotsLeft'),
      ...row('Launcher Hardpoints', 'launcherSlotsLeft'), ...slots, ...row(rigSize ? `${rigSize} Rig Slots` : 'Rig Slots', 'rigSlots')]]
  ];
  return { quick: slots, attributes: groups.flatMap(([group, values]) => values.length ? [{
    group, values, ...(headers.has(group) ? { headerStat: headers.get(group) } : {})
  }] : []) };
}

const certificates = {};
const recommended = new Map();
for (const record of read('certificates')) {
  const name = record.name?.en;
  if (!name) continue;
  const tiers = ['basic', 'standard', 'improved', 'advanced', 'elite'].map(key =>
    record.skillTypes.flatMap(skill => {
      const skillName = types.get(skill.typeID)?.name?.en;
      const level = levels[skill[key] - 1];
      return skillName && level ? [`${skillName} ${level}`] : [];
    }));
  certificates[name] = { description: plain(record.description?.en), tiers };
  for (const id of record.recommendedFor ?? []) {
    if (!recommended.has(id)) recommended.set(id, []);
    recommended.get(id).push(name);
  }
}

const shipTypes = [...types.values()].filter(type =>
  type.published && groups.get(type.groupID)?.categoryID === 6 && type.name?.en
);
const variationsByParent = Map.groupBy(shipTypes, type => type.variationParentTypeID ?? type.typeID);

const ships = shipTypes.map(type => {
  const group = groups.get(type.groupID);
  const name = type.name.en;
  const shipClass = classGroups.get(type.groupID) ?? group.name.en;
  const treeGroup = treeGroups.get(type.shipTreeGroupID)?.name.en;
  const variant = subgroupNames.get(group.name.en) ?? `${group.name.en}s`;
  let subgroup = group.name.en === shipClass ? '' : variant;
  if (navyGroups.has(type.shipTreeGroupID)) subgroup = `Navy Faction ${shipClass}s`;
  else if (!treeGroup && type.metaGroupID === 4 && shipClass !== 'Capsule') subgroup = `Special Edition ${subgroup || shipClass + 's'}`;
  else if (type.groupID === 25) {
    subgroup = treeGroup && treeGroup !== 'Frigate' ? `${treeGroup}s` : type.metaGroupID === 4 ? 'Faction Frigates' : 'Tech 1 Frigates';
  }
  const description = plain(type.description?.en);
  const faction = factionNames.get(type.factionID) ?? factions.get(type.factionID)?.name.en ?? 'Uncategorized';
  const { quick, attributes } = statsFor(type);
  const variations = variationsByParent.get(type.variationParentTypeID ?? type.typeID)
    .filter(entry => entry.typeID !== type.typeID)
    .map(entry => entry.name.en)
    .sort((a, b) => a.localeCompare(b));
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    typeId: type.typeID, name, faction, class: shipClass, officialGroup: group.name.en, subgroup, description,
    page: { ...shipDescription(type.description?.en), bonusGroups: bonusesFor(type.typeID),
      characteristics: characteristicsFor(type.typeID),
      requiredSkills: requirementsFor(type.typeID), quick, attributes, statsFromSde: true,
      ...(variations.length ? { variations } : {}),
      source: `CCP Static Data Export ${release}.` },
    certificates: recommended.get(type.typeID) ?? []
  };
});

const packed = require('./ship-attribute-data').renderShipAttributeData(ships);
const catalogue = require('./ship-catalogue-payload').renderShipCatalogueRecords(packed.ships);
const output = `// CCP Static Data Export ${release}. Generated by scripts/data/update-ship-data.js.
window.sdeShipData = {
  clientSkillOrder: ${Boolean(clientSkillOrders)},
  attributeTooltips: ${JSON.stringify(attributeTooltips)},
  certificates: ${JSON.stringify(certificates)},
  ships: [
${catalogue.rows.map(ship => `    ${JSON.stringify(ship)}`).join(',\n')}
  ]
};\n`;
fs.writeFileSync(path.join(__dirname, '../..', 'data', 'ship-data.js'), output + catalogue.setup + packed.setup);
const attributeDirectory = path.join(__dirname, '../../data/ship-attributes');
fs.mkdirSync(attributeDirectory, { recursive: true });
for (const [index, rows] of packed.shards) {
  fs.writeFileSync(path.join(attributeDirectory, `${index}.js`),
    `// CCP Static Data Export ${release}. Generated by scripts/data/update-ship-data.js.\nwindow.eveShipAttributeShards[${index}] = ${JSON.stringify(rows)};\n`);
}
console.log(`Generated ${ships.length} ships and ${Object.keys(certificates).length} mastery certificates.`);
