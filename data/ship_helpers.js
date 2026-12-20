// Standard icons and tooltip text used by ship records.
const shipCharacteristicDetails = {
  'Armor': {
    icon: 'armor',
    description: 'Defensive system that utilizes low-level fitting slots and does not regenerate on its own.'
  },
  'Armor or Shields': {
    icon: 'shields_armor',
    description: 'Equally capable at using either armor or shield defenses.'
  },
  'Attack': {
    icon: 'attack',
    description: 'Hulls with good damage and mobility. Recommended for attrition, hit-and-run, and pursuit tactics.'
  },
  'Combat': {
    icon: 'combat',
    description: 'Hulls with good damage and defenses. Recommended for heavy frontline brawling.'
  },
  'Disruption': {
    icon: 'disruption',
    description: 'Hulls able to field debilitating systems with great proficiency. Recommended as force multipliers in fleet engagements.'
  },
  'Drones': {
    icon: 'drones',
    description: 'Unmanned and deployable craft with versatile functions and broad selection of damage types.'
  },
  'ECM': {
    icon: 'ecm',
    description: 'Disruption system that has a chance to disable the targeting systems of enemy ships.'
  },
  'Energy Destabilization': {
    icon: 'energy_destabilization',
    description: 'Disruption system that either leeches or neutralizes enemy capacitors, causing active modules to shut down.'
  },
  'Energy Turrets': {
    icon: 'energy_turrets',
    description: 'Instant-hitting weapon system with non-delayed reload using crystals as charges. Deals EM and Thermal damage types.'
  },
  'Exploration': {
    icon: 'exploration',
    description: 'Hulls made to scout and chart hostile space. Recommended for any reconnaissance operation.'
  },
  'Hybrid Turrets': {
    icon: 'hybrid_turrets',
    description: 'Instant-hitting weapon system with fast reload time. Deals Kinetic and Thermal damage types.'
  },
  'Medium': {
    icon: 'medium',
    description: 'Primarily fitted with Medium Modules.'
  },
  'Missiles': {
    icon: 'missiles',
    description: 'Guided weapon system with delayed impact and broad selection of damage types.'
  },
  'Projectile Turrets': {
    icon: 'projectile_turrets',
    description: 'Instant-hitting weapon system requiring no capacitor to fire. Use ammunition dealing a broad selection of damage types.'
  },
  'Resource Harvesting': {
    icon: 'resource_harvesting',
    description: 'Hulls capable of all kinds of material collecting activities. Recommended for any gathering operation.'
  },
  'Sensor Dampening': {
    icon: 'sensor_dampening',
    description: 'Disruption system that cripples targeting range and scan resolution, making it more difficult for enemies to acquire targets.'
  },
  'Shields': {
    icon: 'shields',
    description: 'Defensive system that utilizes medium-level fitting slots and regenerates slowly on its own.'
  },
  'Small': {
    icon: 'small',
    description: 'Primarily fitted with Small Modules.'
  },
  'Stasis Webifying': {
    icon: 'stasis_webifying',
    description: 'Tackling system that reduces speed of enemy ships.'
  },
  'Support': {
    icon: 'support',
    description: 'Hulls able to repair or assist other vessels in combat. Recommended as force multipliers in fleet engagements.'
  },
  'Target Painting': {
    icon: 'target_painting',
    description: 'Disruption system that increases enemy signature radius, making them easier to hit.'
  },
  'Weapon Disruption': {
    icon: 'weapon_disruption',
    description: 'Disruption systems that reduce performance of enemy turrets.'
  },
  'Warp Scrambling': {
    icon: 'warp_scrambling',
    description: 'Prevents a target from warping and shuts down its microwarpdrive.'
  }
};

function shipCharacteristic(name, description) {
  const details = shipCharacteristicDetails[name];
  if (!details) throw new Error('Unknown ship characteristic: ' + name);
  return {
    image: `assets/icons/ship_characteristics/characteristic_${details.icon}.png`,
    name,
    description: description ?? details.description
  };
}

const shipAttributeDescriptions = {
  'shield capacity': 'The ship’s maximum shield hitpoints. Shields recharge naturally, and modules can restore them faster.',
  'shield recharge time': 'The time it takes the shield to recharge fully.',
  'armor hitpoints': 'The ship’s maximum armor hitpoints. Armor can be repaired by modules or station services.',
  'structure hitpoints': 'The ship’s maximum hull hitpoints. The ship is destroyed when these reach zero.',
  'capacitor capacity': 'The maximum energy the ship can store in its capacitor.',
  'capacitor recharge time': 'The time it takes the capacitor to recharge fully.',
  'align time': 'The time the ship takes to enter warp from a full stop.',
  'base time to warp': 'The time the ship takes to align and accelerate to 75% of its maximum subwarp speed. The base value excludes effects from skills and modules.',
  'maximum velocity': 'The ship’s maximum speed in normal flight outside warp.',
  mass: 'Heavier ships generally accelerate and turn more slowly.',
  'inertia modifier': 'A lower inertia modifier helps the ship accelerate and turn faster.',
  'ansiblex activation cost': 'The base amount of energy an Ansiblex jump gate uses when this ship jumps through it.',
  'ship warp speed': 'The top speed the ship can reach while in warp.',
  'maximum targeting range': 'The farthest distance at which the ship can acquire and maintain a target lock.',
  'maximum locked targets': 'The number of targets the ship can lock simultaneously.',
  'signature radius': 'A smaller signature makes the ship harder to lock, hit, and detect with probes.',
  'scan resolution': 'Higher scan resolution reduces the time it takes to lock a target.',
  'maximum directional scan range': 'The farthest distance the ship’s directional scanner can reach.',
  'sensor strength': 'Stronger sensors reduce the chance of ECM jams and help the ship evade probe detection.',
  'drone capacity': 'The maximum volume of drones the ship can carry in its drone bay.',
  'drone bandwidth': 'Limits how many drones, and what sizes, the ship can control at once.',
  volume: 'The space the ship occupies when stored in a bay or container.',
  capacity: 'The maximum volume of items the ship can carry in its cargo hold.',
  'capacitor warfare resistance': 'Reduces the energy drained by hostile energy neutralizers and nosferatus.',
  'sensor warfare resistance': 'Reduces the effect of hostile sensor warfare modules on the ship.',
  'stasis webifier resistance': 'Reduces how much hostile stasis webifiers slow the ship.',
  'weapon disruption resistance': 'Reduces the effects of hostile weapon disruption modules.',
  'powergrid output': 'The power available for fitting modules.',
  'cpu output': 'The processing capacity available for fitting modules.',
  'high power slots': 'The number of high-slot modules the ship can fit. Turrets and launchers also require their respective hardpoints.',
  'medium power slots': 'The number of medium-slot modules the ship can fit.',
  'low power slots': 'The number of low-slot modules the ship can fit.',
  'turret hardpoints': 'Limits the number of weapon and mining turrets the ship can fit.',
  'launcher hardpoints': 'Limits the number of missile launchers the ship can fit.',
  'rig slots': 'The number of rigs the ship can fit.',
  calibration: 'The total calibration points available for fitting rigs.'
};

const shipAttributeAliases = {
  capacitor: 'capacitor capacity',
  'warp speed': 'ship warp speed',
  'maximum target range': 'maximum targeting range',
  'max locked targets': 'maximum locked targets',
  'cargo capacity': 'capacity',
  cpu: 'cpu output',
  powergrid: 'powergrid output',
  'high slots': 'high power slots',
  'medium slots': 'medium power slots',
  'low slots': 'low power slots',
  'small rig slots': 'rig slots',
  'medium rig slots': 'rig slots',
  'large rig slots': 'rig slots',
  'capital rig slots': 'rig slots',
  'x-large rig slots': 'rig slots',
  drones: 'drone capacity'
};

function shipAttributeHelp(group, label, value) {
  const key = label.trim().toLowerCase();
  const layer = String(group).trim().toLowerCase();
  const canonical = Object.hasOwn(shipAttributeAliases, key) ? shipAttributeAliases[key] : key;
  const official = window.sdeShipData?.attributeTooltips;
  const alias = Object.keys(shipAttributeAliases).find(name => shipAttributeAliases[name] === canonical && Object.hasOwn(official ?? {}, name));
  const officialKey = [`${layer}: ${key}`, key, canonical, alias].find(name => name && Object.hasOwn(official ?? {}, name));
  if (officialKey) return official[officialKey];
  if (['shield', 'armor', 'structure'].includes(layer)) {
    if (key === 'ehp' || key === 'effective hitpoints') {
      return { title: 'Effective Hitpoints', description: `An estimate of how much incoming damage the ${layer} can absorb with its current resistances.` };
    }
    const damage = /^(em|thermal|kinetic|explosive) resistance$/.exec(key);
    if (damage) {
      const type = damage[1] === 'em' ? 'EM' : damage[1];
      return {
        title: `${group} ${type[0].toUpperCase()}${type.slice(1)} Damage Resistance`,
        description: `The percentage of incoming ${type} damage absorbed by the ${layer}’s resistance.`
      };
    }
  }
  if (key === 'sensor strength') {
    const sensors = [...String(value ?? '').matchAll(/\b(Radar|Ladar|Gravimetric|Magnetometric)\b/gi)];
    const sensorType = sensors.length === 1 ? sensors[0][1] : undefined;
    const sensorHelp = sensors.map(([type]) => official?.[`${type.toLowerCase()} sensor strength`]);
    if (sensorHelp[0] && sensorHelp.every(help => help?.description === sensorHelp[0].description)) {
      return sensorType ? sensorHelp[0] : { title: 'Sensor Strength', description: sensorHelp[0].description };
    }
    return { title: sensorType ? `${sensorType} Sensor Strength` : 'Sensor Strength', description: shipAttributeDescriptions[key] };
  }
  return Object.hasOwn(shipAttributeDescriptions, canonical)
    ? { title: label, description: shipAttributeDescriptions[canonical] }
    : null;
}

function makeVariantShip(ship) {
  const [pg, cpu, cap, high, launchers, turrets, medium, low, rig, calibration] = ship.fittings;
  const [velocity, inertia, warp, align] = ship.navigation;
  const [droneCapacity, droneBandwidth] = ship.drones;
  const [targetRange, maxTargets, sensor, signature, scanResolution] = ship.targeting;
  const [structureHp, mass, volume, cargo] = ship.structure;
  const [armorHp, ...armorResists] = ship.armor;
  const [shieldHp, ...shieldResists] = ship.shields;
  const resistanceValues = values => [['EM resistance', `${values[0]}%`], ['Thermal resistance', `${values[1]}%`], ['Kinetic resistance', `${values[2]}%`], ['Explosive resistance', `${values[3]}%`]];
  const skills = ship.requiredSkills.map(skill => skill.name);
  // Optional screenshot-verified rows can be added to any standard ship record
  // without changing the shared page template: attributeExtras is keyed by group
  // (for example, { Navigation: [['Ansiblex activation cost', '1000 GJ']] }).
  // Use additionalAttributeGroups for extra sections such as Inventory or
  // Electronic Resistances when the ship's in-game information panel provides them.
  const attributeExtras = ship.attributeExtras || {};
  const addRows = (group, rows) => [...rows, ...(attributeExtras[group] || [])];
  return {
    id: ship.id, name: ship.name, faction: ship.faction || 'Amarr Empire', class: 'Frigate', subgroup: ship.subgroup, catalogIcon: ship.catalogIcon,
    role: '', price: '', image: ship.image || `assets/ships/${(ship.faction || 'Amarr Empire').toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}/${ship.id}.jpg`, corner: ship.corner,
    description: Array.isArray(ship.summary) ? ship.summary.join(' ') : ship.summary, fitting: '', notes: ship.notes || 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: ship.statsFromInGameScreenshot === true,
      className: ship.className, quote: ship.quote, quoteBy: ship.quoteBy, intro: ship.intro, statusNote: ship.statusNote,
      bonuses: ship.bonuses, bonusHeading: ship.bonusHeading, bonusGroups: ship.bonusGroups, characteristics: ship.characteristics, requiredSkills: ship.requiredSkills, trainingTime: ship.trainingTime, variations: ship.variations, masteryTiers: ship.masteryTiers,
      quick: [['High slots', String(high)], ['Medium slots', String(medium)], ['Low slots', String(low)], ['Long axis', ship.longAxis || '—']],
      attributes: [
        { group: 'Fittings', values: addRows('Fittings', [['Powergrid', pg], ['CPU', cpu], ['Capacitor', cap], ['High slots', String(high)], ['Launcher hardpoints', String(launchers)], ['Turret hardpoints', String(turrets)], ['Medium slots', String(medium)], ['Low slots', String(low)], ['Rig slots', rig], ['Calibration', calibration]]) },
        { group: 'Navigation', values: addRows('Navigation', [['Maximum velocity', velocity], ['Inertia modifier', inertia], ['Warp speed', warp], ['Align Time', align]]) },
        { group: 'Drones', values: addRows('Drones', [['Drone capacity', droneCapacity], ['Drone bandwidth', droneBandwidth]]) },
        { group: 'Targeting', values: addRows('Targeting', [['Maximum target range', targetRange], ['Max locked targets', maxTargets], ['Sensor strength', sensor], ['Signature radius', signature], ['Scan resolution', scanResolution]]) },
        { group: 'Structure', values: addRows('Structure', [['Structure hitpoints', structureHp], ['Mass', mass], ...(ship.structureExtras || [])]) },
        { group: 'Inventory', values: addRows('Inventory', [['Volume', volume], ['Capacity', cargo]]) },
        { group: 'Armor', values: addRows('Armor', [['Armor hitpoints', armorHp], ...resistanceValues(armorResists)]) },
        { group: 'Shield', values: addRows('Shield', [['Shield capacity', shieldHp], ...resistanceValues(shieldResists)]) },
        ...(ship.additionalAttributeGroups || [])
      ],
      summary: Array.isArray(ship.summary) ? ship.summary : [ship.summary], skills,
      source: `Adapted from the EVE University Wiki ${ship.name} article.`
    }
  };
}
