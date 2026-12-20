// Caldari State ship records. Keep this file offline and self-contained.
const caldariShieldLogisticsMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Gravimetric Target Management', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Remote Shield Booster', tier),
    masteryCertificate('Shield Tanking', tier)
  ]
}));

const caldariEcmFrigateMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Electronic Counter Measures', tier),
    masteryCertificate('Gravimetric Target Management', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Shield Tanking', tier)
  ]
}));

const caldariExplorationFrigateMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Data and Relic Analyzers', tier),
    masteryCertificate('Gravimetric Target Management', tier),
    masteryCertificate('Navigation', tier),
    ...(tier === 'V' ? [masteryCertificate('Salvaging', tier)] : []),
    masteryCertificate('Scanning', tier),
    masteryCertificate('Shield Tanking', tier)
  ]
}));

function caldariCombatFrigateMasteryTiers(weaponCertificate, { electronicCounterMeasures = false } = {}) {
  return ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
    tier,
    groups: [
      ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
      masteryCertificate('Core Spaceship Operation', tier),
      masteryCertificate('Core Weapon Fitting', tier),
      ...(electronicCounterMeasures ? [masteryCertificate('Electronic Counter Measures', tier)] : []),
      masteryCertificate('Gravimetric Target Management', tier),
      masteryCertificate('Navigation', tier),
      masteryCertificate('Shield Tanking', tier),
      masteryCertificate(weaponCertificate, tier),
      masteryCertificate('Tackling', tier)
    ]
  }));
}

const caldariMissileFrigateMasteryTiers = caldariCombatFrigateMasteryTiers('Small Missiles');
const caldariAssaultFrigateRequirements = [
  { name: 'Caldari Frigate V', time: '11d 20h 26m' },
  { name: 'Spaceship Command I', time: '8m', level: 1 },
  { name: 'Assault Frigates I', time: '33m' },
  { name: 'Mechanics V', time: '5d 22h 13m', level: 1 },
  { name: 'Spaceship Command III', time: '4h 26m', level: 1 },
  { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }
];

window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'boobook',
    name: 'Boobook',
    image: 'assets/ships/caldari_state/boobook.webp',
    catalogIcon: 'assets/ships/ship_catalog/caldari_state/boobook.webp',
    page: {
      noShipCharacteristics: true,
      quick: [['Long Axis', '48 m']],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: ['Armor Reinforcement', 'Navigation Support', 'Shield Reinforcement']
          .map(name => masteryCertificate(name, tier))
      })),
      source: 'Long axis, absence of Ship Characteristics, and mastery certificate lineup verified in the supplied screenshots. Certificate skill levels use CCP SDE data.'
    }
  },
  {
    id: 'ibis', catalogIcon: 'assets/ships/ship_catalog/caldari_state/ibis.webp', name: 'Ibis', faction: 'Caldari State', class: 'Corvette', role: '', price: '143,640.45 ISK', image: 'assets/ships/caldari_state/ibis.webp',
    description: 'The Caldari Ibis corvette is a small but stout vessel that fits admirably well as a cargo hauler or small-scale miner. Its reliability makes it a good choice for novice ship captains.',
    fitting: '', notes: 'Collectors who are not Caldari can get an Ibis by completing Aura’s tutorial missions at a Caldari starting station, or by accepting one through a player contract. Its low cost and 30% ECM strength bonus also make it a popular choice for inexpensive ECM fits.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Ibis Class', bonusHeading: 'Role Bonus', quote: 'Duty, honor, loyalty. Whatever path you follow, carry this creed with you.', quoteBy: 'CEO Haatakan Oiritsuu',
      intro: 'The Caldari Ibis corvette is a small but stout vessel that fits admirably well as a cargo hauler or small-scale miner. Its reliability makes it a good choice for novice ship captains.',
      characteristics: [
        shipCharacteristic('Small', 'Primarily fitted with small modules.'),
        shipCharacteristic('Combat', 'Suited to frontline combat.'),
        shipCharacteristic('Disruption', 'Can disrupt enemy ships with electronic warfare.'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Hybrid Turrets'),
        shipCharacteristic('Shields'),
        shipCharacteristic('ECM')
      ],
      bonuses: [
        '20% bonus to Small Hybrid Turret optimal range',
        '10% bonus to kinetic Light Missile and Rocket damage',
        '30% bonus to ECM Target Jammer strength',
        '8% bonus to all shield resistances'
      ],
      requiredSkills: [{ name: 'Spaceship Command I' }], variations: ['Taipan'],
      masteryTiers: [
        {
          tier: 'I',
          groups: [
            masteryCertificate('Core Spaceship Operation', 'I'),
            masteryCertificate('Core Weapon Fitting', 'I'),
            masteryCertificate('Electronic Counter Measures', 'I'),
            masteryCertificate('Gravimetric Target Management', 'I'),
            masteryCertificate('Navigation', 'I'),
            masteryCertificate('Shield Tanking', 'I'),
            masteryCertificate('Small Hybrid Turret', 'I'),
            masteryCertificate('Small Missiles', 'I'),
            masteryCertificate('Tackling', 'I')
          ]
        },
        {
          tier: 'II',
          groups: [
            masteryCertificate('Core Spaceship Operation', 'II'),
            masteryCertificate('Core Weapon Fitting', 'II'),
            masteryCertificate('Electronic Counter Measures', 'II'),
            masteryCertificate('Gravimetric Target Management', 'II'),
            masteryCertificate('Navigation', 'II'),
            masteryCertificate('Shield Tanking', 'II'),
            masteryCertificate('Small Hybrid Turret', 'II'),
            masteryCertificate('Small Missiles', 'II'),
            masteryCertificate('Tackling', 'II')
          ]
        },
        {
          tier: 'III',
          groups: [
            masteryCertificate('Core Spaceship Operation', 'III'),
            masteryCertificate('Core Weapon Fitting', 'III'),
            masteryCertificate('Electronic Counter Measures', 'III'),
            masteryCertificate('Gravimetric Target Management', 'III'),
            masteryCertificate('Navigation', 'III'),
            masteryCertificate('Shield Tanking', 'III'),
            masteryCertificate('Small Hybrid Turret', 'III'),
            masteryCertificate('Small Missiles', 'III'),
            masteryCertificate('Tackling', 'III')
          ]
        },
        {
          tier: 'IV',
          groups: [
            masteryCertificate('Core Spaceship Operation', 'IV'),
            masteryCertificate('Core Weapon Fitting', 'IV'),
            masteryCertificate('Electronic Counter Measures', 'IV'),
            masteryCertificate('Gravimetric Target Management', 'IV'),
            masteryCertificate('Navigation', 'IV'),
            masteryCertificate('Shield Tanking', 'IV'),
            masteryCertificate('Small Hybrid Turret', 'IV'),
            masteryCertificate('Small Missiles', 'IV'),
            masteryCertificate('Tackling', 'IV')
          ]
        },
        {
          tier: 'V',
          groups: [
            masteryCertificate('Armor Reinforcement', 'V'),
            masteryCertificate('Core Spaceship Operation', 'V'),
            masteryCertificate('Core Weapon Fitting', 'V'),
            masteryCertificate('Electronic Counter Measures', 'V'),
            masteryCertificate('Gravimetric Target Management', 'V'),
            masteryCertificate('Navigation', 'V'),
            masteryCertificate('Shield Tanking', 'V'),
            masteryCertificate('Small Hybrid Turret', 'V'),
            masteryCertificate('Small Missiles', 'V'),
            masteryCertificate('Tackling', 'V')
          ]
        }
      ],
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Long Axis', '68 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '275.86' }, values: [['Shield capacity', '200 HP'], ['Shield recharge time', '14m 20s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '185.19' }, values: [['Armor hitpoints', '125 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '261.19' }, values: [['Structure hitpoints', '175 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '130.0 GJ'], ['Capacitor recharge time', '1m 5s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.26 s' }, values: [['Maximum velocity', '295 m/sec'], ['Mass', '1,163,000 kg'], ['Inertia modifier', '4.5 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '27.00 km'], ['Max locked targets', '3'], ['Signature radius', '52 m'], ['Scan resolution', '475 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 6 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '15,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '125 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '135.0 tf'], ['Powergrid Output', '23.0 MW'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '2'], ['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Drones', '5.0 m³']] }
      ],
      summary: [
        'The Ibis is the Caldari Corvette. This ship is given free of charge to Caldari players who click on the “Board my Corvette” button while docked in a station. It has no blueprint and cannot be manufactured or reprocessed.',
        'As with all Corvettes, the Ibis is a cheap and disposable hull, but is outclassed in every regard by almost any other player-piloted ship. Caldari pilots wishing to advance into different hulls may want to upgrade to one of the following depending on their preferred piloting style:',
        [
          'Missile pilots can move into the [[Kestrel]].',
          'Pilots who prefer hybrid turrets may want to consider the [[Merlin]].',
          'For fleet tackle, the [[Condor]] is a suitable next ship.',
          'The [[Heron]] is an exploration frigate for pilots pursuing that role.',
          'Pilots who want to repair allies can consider the [[Bantam]].',
          'The [[Griffin]] supports fleets with electronic warfare that interferes with enemy targeting.'
        ]
      ],
      skills: ['Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Ibis article.'
    }
  },
  {
    id: 'kestrel', catalogIcon: 'assets/ships/ship_catalog/caldari_state/kestrel.webp', name: 'Kestrel', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '494,366.72 ISK', image: 'assets/ships/caldari_state/kestrel.webp',
    description: 'The Kestrel is a Caldari missile frigate that delivers damage at range and is also used for hauling and combat missions.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      className: 'Kestrel Class', quote: 'Trust extends as far as missiles can fly.', quoteBy: 'Caldari border trader saying',
      intro: 'The Kestrel is a heavy missile boat with one of the most sophisticated sensor arrays available. Both the Caldari Navy and wealthy trade corporations have used it as a cargo hauler; its firepower also makes it a useful choice for solo trade runs through dangerous space. Its design accommodates up to four missile launchers, leaving no room for turret weapons or mining lasers.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['5% bonus to Light Missile and Rocket damage', '10% bonus to Light Missile and Rocket max velocity']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Manticore'],
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '103 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '689.66' }, values: [['Shield capacity', '500 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '518.52' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '330.0 GJ'], ['Capacitor recharge time', '2m 45s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.05 s' }, values: [['Maximum velocity', '325 m/sec'], ['Mass', '1,113,000 kg'], ['Inertia modifier', '3.27 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '50.00 km'], ['Max locked targets', '5'], ['Signature radius', '38 m'], ['Scan resolution', '620 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 11 points']] },
        { group: 'Inventory', values: [['Volume', '19,700.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '160 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '180.0 tf'], ['Powergrid Output', '45.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '4'], ['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Kestrel is the Caldari missile-focused Tech I frigate. Its four mid slots support a useful mix of tank, propulsion, and tackle, while its missile range makes it effective in missions and solo combat.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Adapted from the EVE University Wiki Kestrel article.'
    }
  },
  {
    id: 'merlin', catalogIcon: 'assets/ships/ship_catalog/caldari_state/merlin.webp', name: 'Merlin', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '121,686.40 ISK', image: 'assets/ships/caldari_state/merlin.webp',
    description: 'The Merlin is a durable Caldari combat frigate built around hybrid turrets and shield defenses.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Hybrid Turrets'), shipCharacteristic('Shields')],
      className: 'Merlin Class', quote: 'Grant your enemy the honor of a swift end.', quoteBy: 'Excerpt from Meditations on the Way: Book of Storms',
      intro: 'The Merlin is the most powerful combat frigate of the Caldari. Its defenses have long been exceptionally strong, while its offense has evolved from a versatile attack pattern into focused gunfire tactics. Its primary aim is to have its turrets punch holes in opponents’ hulls.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['5% bonus to Small Hybrid Turret damage', '4% bonus to all shield resistances']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '25m 0s', variations: ['Hawk', 'Harpy', 'Worm'],
      masteryTiers: caldariCombatFrigateMasteryTiers('Small Hybrid Turret'),
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Long Axis', '96 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '689.66' }, values: [['Shield capacity', '500 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '518.52' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '350.0 GJ'], ['Capacitor recharge time', '2m 55s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.98 s' }, values: [['Maximum velocity', '320 m/sec'], ['Mass', '997,000 kg'], ['Inertia modifier', '3.6 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '50.00 km'], ['Max locked targets', '5'], ['Signature radius', '39 m'], ['Scan resolution', '580 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 11 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '150 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '180.0 tf'], ['Powergrid Output', '40.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Merlin is a tough Caldari combat frigate and a popular small-ship fleet damage dealer. Its shield resistance and hybrid turret bonuses suit close-range blaster fits, and it can also serve as a durable second tackler.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Stats and skills verified from EVE Online in-game screenshots. Summary adapted from the EVE University Wiki.'
    }
  },
  {
    id: 'condor', catalogIcon: 'assets/ships/ship_catalog/caldari_state/condor.webp', name: 'Condor', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '407,193.34 ISK', image: 'assets/ships/caldari_state/condor.webp',
    description: 'The Condor is a fast Caldari frigate suited to tackling and hit-and-run attacks.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Shields')
      ],
      className: 'Condor Class', quote: 'Move faster than the guilty can run.', quoteBy: 'Sunmenas Ikydoishin, CEO of Home Guard',
      intro: 'The Condor is fast and agile, but has limited cargo space and is not well suited to trading or mining. It is best used as an assault vessel for hit-and-run operations.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to kinetic Light Missile and Rocket damage']],
        ['Role Bonus', ['80% reduction in Propulsion Jamming systems activation cost']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Crow', 'Raptor'],
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '88 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '551.72' }, values: [['Shield capacity', '400 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '370.37' }, values: [['Armor hitpoints', '250 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '373.13' }, values: [['Structure hitpoints', '250 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '300.0 GJ'], ['Capacitor recharge time', '2m 30s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.42 s' }, values: [['Maximum velocity', '400 m/sec'], ['Mass', '1,100,000 kg'], ['Inertia modifier', '2.9 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '30.00 km'], ['Max locked targets', '4'], ['Signature radius', '33 m'], ['Scan resolution', '880 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 9 points']] },
        { group: 'Inventory', values: [['Volume', '18,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '130 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '185.0 tf'], ['Powergrid Output', '35.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '3'], ['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Condor is the Caldari Attack Frigate. Its speed, agility, propulsion-jamming bonus, and four mid slots make it a flexible tackle ship and a useful platform for learning scouting and tackle roles.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Adapted from the EVE University Wiki Condor article.'
    }
  },
  {
    id: 'heron', catalogIcon: 'assets/ships/ship_catalog/caldari_state/heron.webp', name: 'Heron', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '549,275.45 ISK', image: 'assets/ships/caldari_state/heron.webp',
    description: 'The Heron is a Caldari exploration frigate with strong scanning systems and a large cargo hold.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Exploration'), shipCharacteristic('Shields')],
      className: 'Heron Class', quote: 'Secrets are only valuable to those who can pull them from the deep.', quoteBy: 'Excerpt from Meditations on the Way: Book of the Ocean',
      intro: 'The Heron has strong computer and electronic systems, giving it options for electronic warfare. Its defenses and weaponry are limited, so it is more commonly used for scouting and exploration.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '5% reduction in Salvager duration']],
        ['Role Bonus', ['+5 bonus to Relic and Data Analyzer virus strength']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Buzzard', 'Heron Navy Issue'],
      masteryTiers: caldariExplorationFrigateMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '69 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '551.72' }, values: [['Shield capacity', '400 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '296.30' }, values: [['Armor hitpoints', '200 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '298.51' }, values: [['Structure hitpoints', '200 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '245.0 GJ'], ['Capacitor recharge time', '2m 15s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.69 s' }, values: [['Maximum velocity', '340 m/sec'], ['Mass', '1,150,000 kg'], ['Inertia modifier', '3.57 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '37.50 km'], ['Max locked targets', '4'], ['Signature radius', '40 m'], ['Scan resolution', '430 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 12 points']] },
        { group: 'Drones', values: [['Drone capacity', '35 m³'], ['Drone bandwidth', '15 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '18,900.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '400 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '260.0 tf'], ['Powergrid Output', '24.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '2'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '3'], ['Drones', '35.0 m³']] }
      ],
      summary: ['The Heron is the Caldari Exploration Frigate. Its probe-strength and analyzer bonuses make it a strong starter exploration ship, while five mid slots give it room for exploration and propulsion modules. Its large cargo hold also suits courier work.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Adapted from the EVE University Wiki Heron article.'
    }
  },
  {
    id: 'bantam', catalogIcon: 'assets/ships/ship_catalog/caldari_state/bantam.webp', name: 'Bantam', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '177,013.93 ISK', image: 'assets/ships/caldari_state/bantam.webp',
    description: 'The Bantam is a Caldari logistics frigate that repairs allies with remote shield boosters.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Support'), shipCharacteristic('Shields')],
      className: 'Bantam Class', quote: 'Demonstrate your loyalty, secure our victory.', quoteBy: 'CEO Alakoni Ishanoya',
      intro: [
        'In YC114 each major empire faction, having been embroiled in a harrowing, extensive, long-term war, recognized the growing need for support and logistics functionality in their vessels during the kind of protracted interstellar warfare that might otherwise prove exhausting for its participants. In the Caldari State, this led to the redesign and redeployment of the Bantam.',
        'The Bantam, a strong and sturdy craft, was originally an extremely effective mining frigate. After its redesign, the Bantam’s large structure had to give way for logistics systems that ate up some of its interior room but allowed it to focus extensively on shield support for fellow vessels.'
      ],
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to Remote Shield Booster amount', '10% reduction in Remote Shield Booster activation cost']],
        ['Role Bonus', ['300% bonus to Remote Shield Booster falloff']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Kirin'],
      masteryTiers: caldariShieldLogisticsMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '98 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '689.66' }, values: [['Shield capacity', '500 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '333.33' }, values: [['Armor hitpoints', '225 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '462.69' }, values: [['Structure hitpoints', '310 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '615.0 GJ'], ['Capacitor recharge time', '5m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '8.41 s' }, values: [['Maximum velocity', '370 m/sec'], ['Mass', '1,480,000 kg'], ['Inertia modifier', '4.1 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '7'], ['Signature radius', '35 m'], ['Scan resolution', '850 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 12 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '20,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '270 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '200.0 tf'], ['Powergrid Output', '39.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '3'], ['Drones', '5.0 m³']] }
      ],
      summary: ['The Bantam is the Caldari Logistics Frigate. Its remote shield booster amount, activation cost, and falloff bonuses make small remote shield boosters practical, and it provides an introduction to fleet logistics.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Adapted from the EVE University Wiki Bantam article.'
    }
  },
  {
    id: 'griffin', catalogIcon: 'assets/ships/ship_catalog/caldari_state/griffin.webp', name: 'Griffin', faction: 'Caldari State', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '415,083.63 ISK', image: 'assets/ships/caldari_state/griffin.webp',
    description: 'The Griffin is a Caldari electronic warfare frigate that uses ECM to disrupt enemy targeting.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Shields'),
        shipCharacteristic('ECM')
      ],
      className: 'Griffin Class', quote: 'Deny your enemy the satisfaction of combat.', quoteBy: 'Lai Dai marketing division',
      intro: 'The Caldari Navy often uses the Griffin as a support ship in combat squadrons. Its array of electronic systems disrupts enemy ships, leaving them vulnerable to the squadron’s conventional combat vessels.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['15% bonus to ECM Target Jammer strength', '10% reduction in ECM Target Jammer activation cost']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Kitsune', 'Griffin Navy Issue'],
      masteryTiers: caldariEcmFrigateMasteryTiers,
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '110 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '551.72' }, values: [['Shield capacity', '400 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '370.37' }, values: [['Armor hitpoints', '250 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '373.13' }, values: [['Structure hitpoints', '250 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '245.0 GJ'], ['Capacitor recharge time', '2m 15s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.12 s' }, values: [['Maximum velocity', '325 m/sec'], ['Mass', '1,056,000 kg'], ['Inertia modifier', '3.5 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '65.00 km'], ['Max locked targets', '6'], ['Signature radius', '40 m'], ['Scan resolution', '500 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 17 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '19,400.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '260 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '240.0 tf'], ['Powergrid Output', '28.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '2'], ['High Power Slots', '2'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '3'], ['Drones', '5.0 m³']] }
      ],
      summary: ['The Griffin is the Caldari Tech I electronic warfare frigate, specializing in ECM. A successful jam can remove an enemy’s target locks and disrupt damage, logistics, or tackle, giving this inexpensive ship a large impact in group combat.'],
      skills: ['Caldari Frigate I', 'Spaceship Command I'], source: 'Adapted from the EVE University Wiki Griffin article.'
    }
  },
  {
    id: 'crow', catalogIcon: 'assets/ships/ship_catalog/caldari_state/crow.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Crow', faction: 'Caldari State', class: 'Frigate', subgroup: 'Interceptors', role: '', price: '16,830,879.35 ISK', image: 'assets/ships/caldari_state/crow.webp',
    description: 'The Crow is a Caldari fleet interceptor with high speed and bonuses to tackle range.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Shields')
      ],
      className: 'Condor Class', quote: 'A mighty wind arrests the weak.', quoteBy: 'Excerpt from Meditations on the Way: Book of The Mountain',
      intro: 'Interceptors utilize a combination of advanced alloys and electronics to reduce their effective signature radius. This, along with superior maneuverability and speed, makes them very hard to target and track, particularly for high caliber turrets.',
      bonusGroups: [
        ['Interceptors bonuses (per skill level)', ['15% reduction in Microwarpdrive signature radius penalty', '5% bonus to Warp Scrambler and Warp Disruptor optimal range']],
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to shield hitpoints', '10% bonus to Light Missile and Rocket max velocity']],
        ['Role Bonus', [
          '80% reduction in Propulsion Jamming systems activation cost',
          '80% reduction in Interdiction Nullifier reactivation delay, max lock range penalty, and scan resolution penalty',
          '100% bonus to Interdiction Nullifier duration',
          '60% bonus to warp speed and warp acceleration'
        ]]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Interceptors I' },
        { name: 'Spaceship Command III', level: 1 },
        { name: 'Evasive Maneuvering V', level: 1 },
        { name: 'Navigation II', level: 2 }
      ],
      variations: ['Raptor', 'Condor'],
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '88 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '785.71' }, values: [['Shield capacity', '550 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '30%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '500.00' }, values: [['Armor hitpoints', '325 HP'], ['EM resistance', '50%'], ['Thermal resistance', '55%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '559.70' }, values: [['Structure hitpoints', '375 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '315.0 GJ'], ['Capacitor recharge time', '3m 56s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.80 s' }, values: [['Maximum velocity', '430 m/sec'], ['Mass', '1,065,000 kg'], ['Inertia modifier', '3.25 x'], ['Ansiblex activation cost', '8000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '32.50 km'], ['Max locked targets', '5'], ['Signature radius', '35 m'], ['Scan resolution', '860 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 12 points']] },
        { group: 'Inventory', values: [['Volume', '18,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '98 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '165.0 tf'], ['Powergrid Output', '35.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '4'], ['High Power Slots', '4'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Crow is the Caldari fleet interceptor. Its range bonuses to warp disruptors and scramblers, combined with its interceptor mobility, make it well suited to scouting and first tackle.'],
      skills: ['Caldari Frigate V', 'Spaceship Command I', 'Interceptors I', 'Spaceship Command III', 'Evasive Maneuvering V', 'Navigation II'],
      source: 'Adapted from the EVE University Wiki Crow article.'
    }
  },
  {
    id: 'raptor', catalogIcon: 'assets/ships/ship_catalog/caldari_state/raptor.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Raptor', faction: 'Caldari State', class: 'Frigate', subgroup: 'Interceptors', role: '', price: '18,696,065.15 ISK', image: 'assets/ships/caldari_state/raptor.webp',
    description: 'The Raptor is the Caldari combat interceptor. Its hybrid damage, optimal-range, and shield-resistance bonuses support a durable tackle ship.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Hybrid Turrets'),
        shipCharacteristic('Shields')
      ],
      className: 'Condor Class',
      quote: 'Speed and enthusiasm are the difference between loyalty and obligation.',
      quoteBy: 'CEO Alakoni Ishanoya',
      intro: 'Interceptors utilize a combination of advanced alloys and electronics to reduce their effective signature radius. This, along with superior maneuverability and speed, makes them very hard to target and track, particularly for high caliber turrets.',
      bonusGroups: [
        ['Interceptors bonuses (per skill level)', ['15% reduction in Microwarpdrive signature radius penalty', '4% bonus to all shield resistances']],
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to Small Hybrid Turret damage', '10% bonus to Small Hybrid Turret optimal range']],
        ['Role Bonus', [
          '80% reduction in Propulsion Jamming systems activation cost',
          '100% bonus to the benefits of overheating Afterburners and Microwarpdrives',
          '60% bonus to warp speed and warp acceleration'
        ]]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Interceptors I' },
        { name: 'Spaceship Command III', level: 1 },
        { name: 'Evasive Maneuvering V', level: 1 },
        { name: 'Navigation II', level: 2 }
      ],
      variations: ['Crow', 'Condor'],
      masteryTiers: caldariCombatFrigateMasteryTiers('Small Hybrid Turret'),
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Long Axis', '88 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '750.00' }, values: [['Shield capacity', '525 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '30%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '538.46' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '55%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '634.33' }, values: [['Structure hitpoints', '425 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '355.0 GJ'], ['Capacitor recharge time', '4m 26s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.95 s' }, values: [['Maximum velocity', '420 m/sec'], ['Mass', '1,050,000 kg'], ['Inertia modifier', '3.4 x'], ['Ansiblex activation cost', '8000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '27.50 km'], ['Max locked targets', '5'], ['Signature radius', '34 m'], ['Scan resolution', '940 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 14 points']] },
        { group: 'Inventory', values: [['Volume', '18,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '92 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '160.0 tf'], ['Powergrid Output', '38.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '1'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: [
        'The Raptor is the Caldari combat interceptor. Its hybrid damage, optimal-range, and shield-resistance bonuses support a durable tackle ship.',
        'Compared with the Taranis, the Raptor has less blaster damage, but its four mid slots provide room for additional tackle, electronic warfare, or shield tank. Its range bonus also helps it apply damage sooner.'
      ],
      source: 'Adapted from the EVE University Wiki Raptor article.'
    }
  },
  {
    id: 'kirin', catalogIcon: 'assets/ships/ship_catalog/caldari_state/kirin.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Kirin', faction: 'Caldari State', class: 'Frigate', subgroup: 'Logistics Frigates', role: '', price: '18,146,598.74 ISK', image: 'assets/ships/caldari_state/kirin.webp',
    description: 'The Kirin is a mobile logistics frigate built on the Bantam hull. Its remote shield booster bonuses make it an effective small-ship support platform.',
    fitting: '', notes: 'The name Kirin is a romanization of the Japanese name for the qilin, a mythical creature found in East Asian folklore.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Support'), shipCharacteristic('Shields')],
      className: 'Bantam Class',
      quote: 'Loyalty is the cement that turns loose rock into an unassailable wall.', quoteBy: 'Caldari proverb',
      intro: [
        "The Kirin-class Logistics Frigate is the latest development from Lai Dai's research division. Drawing on its experience with the Basilisk's remote shield booster technology, Lai Dai created a powerful shield-support platform on a small, mobile Bantam hull. The project also benefited from an extensive technology-sharing agreement with the Carthum Conglomerate.",
        'Lai Dai has traditionally favored balanced, versatile ships over narrow tactical specialization. The Kirin continues that approach, advancing defensive systems while providing powerful, mobile support.'
      ],
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to Remote Shield Booster amount', '10% reduction in Remote Shield Booster activation cost']],
        ['Logistics Frigates bonuses (per skill level)', ['5% reduction in Remote Shield Booster duration and activation cost', '7.5% bonus to shield hitpoints']],
        ['Role Bonus', ['300% bonus to Remote Shield Booster falloff']]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Logistics Frigates I' },
        { name: 'Long Range Targeting IV', level: 1 },
        { name: 'CPU Management II', level: 2 },
        { name: 'Spaceship Command III', level: 1 },
        { name: 'Signature Analysis V', level: 1 },
        { name: 'CPU Management I', level: 2 }
      ],
      variations: ['Bantam'],
      masteryTiers: caldariShieldLogisticsMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '97 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '936.17' }, values: [['Shield capacity', '550 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '60%'], ['Kinetic resistance', '55%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '536.31' }, values: [['Armor hitpoints', '300 HP'], ['EM resistance', '50%'], ['Thermal resistance', '73%'], ['Kinetic resistance', '44%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '559.70' }, values: [['Structure hitpoints', '375 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '615.0 GJ'], ['Capacitor recharge time', '5m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '8.10 s' }, values: [['Maximum velocity', '370 m/sec'], ['Mass', '1,480,000 kg'], ['Inertia modifier', '3.95 x'], ['Ansiblex activation cost', '9000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '50.00 km'], ['Max locked targets', '8'], ['Signature radius', '35 m'], ['Scan resolution', '870 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 16 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '20,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '270 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '215.0 tf'], ['Powergrid Output', '42.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '2'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '2'], ['Drones', '5.0 m³']] }
      ],
      summary: ['The Kirin is a mobile logistics frigate built on the Bantam hull. Its remote shield booster bonuses make it an effective small-ship support platform.'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'manticore', catalogIcon: 'assets/ships/ship_catalog/caldari_state/manticore.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Manticore', faction: 'Caldari State', class: 'Frigate', subgroup: 'Covert Ops', role: '', price: '17,463,068.06 ISK', image: 'assets/ships/caldari_state/manticore.webp',
    description: 'The Manticore is the Caldari stealth bomber. Its high CPU and four mid slots give it room to fit electronic-warfare modules alongside its torpedo systems.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Attack'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      className: 'Kestrel Class',
      quote: 'Lead with subtlety, follow with strength.',
      quoteBy: 'CEO Alakoni Ishanoya',
      intro: 'Stealth bombers are covert ships designed to launch torpedo strikes against large vessels. Their missile guidance systems let torpedoes travel faster and farther, making them suited to surprise attacks.',
      bonusGroups: [
        ['Covert Ops bonuses (per skill level)', ['5% bonus to kinetic Bomb damage', '15% bonus to kinetic Torpedo damage']],
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to Torpedo flight time', '15% bonus to Torpedo max velocity']],
        ['Role Bonus', [
          '99.7% reduction in Torpedo Launcher powergrid requirement',
          '50% reduction in Cloaking Devices CPU requirement',
          'No targeting delay after Cloaking Device deactivation',
          'Can fit Covert Ops Cloaking Device, Covert Cynosural Field Generator and Bomb Launcher',
          'Cloak reactivation delay reduced to 15 seconds'
        ]]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Covert Ops I', time: '33m' },
        { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 },
        { name: 'CPU Management II', time: '47m', level: 2 },
        { name: 'Power Grid Management II', time: '47m', level: 2 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 }
      ],
      trainingTime: '23d 23h 27m 40s',
      variations: ['Kestrel'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
          masteryCertificate('Cloaking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Gravimetric Target Management', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Shield Tanking', tier),
          masteryCertificate('Stealth Bomber Missiles', tier)
        ]
      })),
      quick: [['High Power Slots', '5'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '116 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '952.38' }, values: [['Shield capacity', '625 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '40%'], ['Kinetic resistance', '48%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '567.09' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '59%'], ['Kinetic resistance', '34%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '315.0 GJ'], ['Capacitor recharge time', '3m 56s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '9.17 s' }, values: [['Maximum velocity', '280 m/sec'], ['Mass', '1,470,000 kg'], ['Inertia modifier', '4.5 x'], ['Ansiblex activation cost', '11000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '70.00 km'], ['Max locked targets', '6'], ['Signature radius', '41 m'], ['Scan resolution', '375 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 21 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '265 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '330.0 tf'], ['Powergrid Output', '38.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '3'], ['High Power Slots', '5'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Manticore is the Caldari stealth bomber. Its high CPU and four mid slots give it room to fit electronic-warfare modules alongside its torpedo systems.', 'Stealth bombers are designed for surprise attacks against selected targets.'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'kitsune', catalogIcon: 'assets/ships/ship_catalog/caldari_state/kitsune.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Kitsune', faction: 'Caldari State', class: 'Frigate', subgroup: 'Electronic Attack Ships', role: '', price: '21,743,555.01 ISK', image: 'assets/ships/caldari_state/kitsune.webp',
    description: 'The Kitsune is a Tech II ECM frigate based on the Griffin. Its bonuses improve jammer strength and range.',
    fitting: '', notes: 'The Kitsune is named after an intelligent fox spirit in Japanese folklore.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Shields'),
        shipCharacteristic('ECM')
      ],
      className: 'Griffin Class',
      quote: 'Do not let your honor be troubled by the unworthy.',
      quoteBy: 'Lai Dai marketing division',
      intro: "Electronic attack ships are mobile, resilient electronic-warfare platforms. They excel in skirmishes and fleet encounters, especially against larger ships. Squadrons can distribute electronic countermeasures across a fleet and make them harder to counter.",
      bonusGroups: [
        ['Electronic Attack Ships bonuses (per skill level)', ['15% bonus to ECM Target Jammer optimal range', '5% bonus to ship capacitor capacity']],
        ['Caldari Frigate bonuses (per skill level)', ['20% bonus to ECM Target Jammer strength', '10% reduction in ECM Target Jammer activation cost']]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Electronic Attack Ships I' },
        { name: 'Long Range Targeting V', level: 1 },
        { name: 'CPU Management II', level: 2 },
        { name: 'Spaceship Command III', level: 1 }
      ],
      variations: ['Griffin', 'Griffin Navy Issue'],
      masteryTiers: caldariEcmFrigateMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '110 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '765.96' }, values: [['Shield capacity', '450 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '60%'], ['Kinetic resistance', '55%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '446.93' }, values: [['Armor hitpoints', '250 HP'], ['EM resistance', '50%'], ['Thermal resistance', '73%'], ['Kinetic resistance', '44%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '410.45' }, values: [['Structure hitpoints', '275 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '415.0 GJ'], ['Capacitor recharge time', '3m 15s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.57 s' }, values: [['Maximum velocity', '315 m/sec'], ['Mass', '1,228,700 kg'], ['Inertia modifier', '3.86 x'], ['Ansiblex activation cost', '9000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '65.00 km'], ['Max locked targets', '7'], ['Signature radius', '42 m'], ['Scan resolution', '520 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 24 points']] },
        { group: 'Inventory', values: [['Volume', '19,400.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '160 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '270.0 tf'], ['Powergrid Output', '30.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '1'], ['Launcher Hardpoints', '3'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Kitsune is a Tech II ECM frigate based on the Griffin. Its bonuses improve both jammer strength and range, letting it operate farther away while making its jams more likely to succeed.'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'griffin-navy-issue', catalogIcon: 'assets/ships/ship_catalog/caldari_state/griffin_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Griffin Navy Issue', faction: 'Caldari State', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '8,226,107.59 ISK', image: 'assets/ships/caldari_state/griffin_navy_issue.webp',
    description: 'The Griffin Navy Issue is a faction Griffin tuned for close-range combat. Its bonuses support ECM drones, while its limitations encourage an aggressive brawling fit.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Hybrid Turrets'),
        shipCharacteristic('Shields'),
        shipCharacteristic('ECM')
      ],
      className: 'Griffin Class',
      quote: 'Learn the ways of your enemies, but do not lose your own.', quoteBy: 'CEO Alakoni Ishanoya',
      intro: 'The Griffin Navy Issue is a Caldari Navy experiment in close-range tactics. By combining hybrid weapons with electronic countermeasure drones, it can surprise hostile forces with an unusually aggressive approach.',
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['20% bonus to Small Hybrid Turret damage', '10% bonus to ECM Drone jam duration']],
        ['Misc bonus', ['-70% penalty to Drone damage', '-50% reduction in Drone hitpoints and control range']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate II' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Kitsune', 'Griffin'],
      masteryTiers: caldariCombatFrigateMasteryTiers('Small Hybrid Turret', { electronicCounterMeasures: true }),
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '110 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '965.52' }, values: [['Shield capacity', '700 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '592.59' }, values: [['Armor hitpoints', '400 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '746.27' }, values: [['Structure hitpoints', '500 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '425.0 GJ'], ['Capacitor recharge time', '3m 32s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.05 s' }, values: [['Maximum velocity', '335 m/sec'], ['Mass', '1,056,000 kg'], ['Inertia modifier', '3.45 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '65.00 km'], ['Max locked targets', '5'], ['Signature radius', '38 m'], ['Scan resolution', '600 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 17 points']] },
        { group: 'Drones', values: [['Drone capacity', '35 m³'], ['Drone bandwidth', '25 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '19,400.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '260 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '180.0 tf'], ['Powergrid Output', '40.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '1'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '3'], ['Drones', '35.0 m³']] }
      ],
      summary: ['The Griffin Navy Issue is a faction Griffin tuned for close-range combat. Its bonuses support ECM drones, while its limitations encourage an aggressive brawling fit.'],
      skills: ['Caldari Frigate II', 'Spaceship Command I'], source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'hawk', catalogIcon: 'assets/ships/ship_catalog/caldari_state/hawk.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Hawk', faction: 'Caldari State', class: 'Frigate', subgroup: 'Assault Frigates', role: '', price: '23,380,640.51 ISK', image: 'assets/ships/caldari_state/hawk.webp',
    description: 'The Hawk is an assault frigate specialized in missiles and rockets. It is often fitted with rockets, whose velocity bonus lets them reach out toward overheated web range. Its five mid slots provide unusual flexibility among combat frigates, with room for shield tank and tackle modules.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Merlin Class',
      quote: 'Explosive excellence.',
      quoteBy: 'Lai Dai marketing division',
      intro: 'Like many Caldari ships, the Hawk relies on unusually powerful shields to stay in the fight. It combines launchers and turrets for a versatile combat hull.',
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['10% bonus to Light Missile and Rocket maximum velocity', '7.5% bonus to Shield Booster amount']],
        ['Caldari Frigate bonuses (per skill level)', ['10% bonus to kinetic Light Missile and Rocket damage', '5% bonus to EM, explosive, and thermal Light Missile and Rocket damage', '5% bonus to Light Missile and Rocket Launcher rate of fire']],
        ['Role Bonus', ['50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: caldariAssaultFrigateRequirements,
      trainingTime: '23d 21h 53m 20s',
      variations: ['Harpy', 'Worm', 'Merlin'],
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '5'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '96 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '1,870.00' }, values: [['Shield capacity', '935 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '80%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '809.41' }, values: [['Armor hitpoints', '387 HP'], ['EM resistance', '50%'], ['Thermal resistance', '86.25%'], ['Kinetic resistance', '62.5%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '755.22' }, values: [['Structure hitpoints', '506 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '406.3 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.72 s' }, values: [['Maximum velocity', '290 m/sec'], ['Mass', '1,095,300 kg'], ['Inertia modifier', '3.768 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '45.00 km'], ['Max locked targets', '6'], ['Signature radius', '39 m'], ['Scan resolution', '575 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 16 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '300 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '190.0 tf'], ['Powergrid Output', '45.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '4'], ['High Power Slots', '5'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '2']] }
      ],
      summary: [
        'The Hawk is an assault frigate specialized in missiles and rockets. It is often fitted with rockets, whose velocity bonus lets them reach out toward overheated web range.',
        'Its five mid slots provide unusual flexibility among combat frigates, with room for shield tank and tackle modules.'
      ],
      skills: caldariAssaultFrigateRequirements.map(skill => skill.name),
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'harpy', catalogIcon: 'assets/ships/ship_catalog/caldari_state/harpy.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Harpy', faction: 'Caldari State', class: 'Frigate', subgroup: 'Assault Frigates', role: '', price: '18,663,071.98 ISK', image: 'assets/ships/caldari_state/harpy.webp',
    description: 'The Harpy is a Tech II assault frigate with bonuses to hybrid turret damage, optimal range, tracking, and shield resistance. Its accuracy helps it apply damage reliably at range.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Merlin Class',
      quote: 'It is precision, not force, which determines victory.',
      quoteBy: 'Excerpt from Meditations on the Way: Book of Storms',
      intro: 'The Harpy earned a reputation even before it was widely available. Its long-range railguns and strong defenses make it effective in duels and in a support role. Test pilots nicknamed it the “little Moa.”',
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Hybrid Turrets'), shipCharacteristic('Shields')],
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['5% bonus to Small Hybrid Turret tracking speed', '5% bonus to Small Hybrid Turret damage']],
        ['Caldari Frigate bonuses (per skill level)', ['15% bonus to Small Hybrid Turret optimal range', '4% bonus to all shield resistances']],
        ['Role Bonus', ['50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: caldariAssaultFrigateRequirements,
      trainingTime: '23d 21h 53m 20s',
      variations: ['Hawk', 'Worm', 'Merlin'],
      masteryTiers: caldariCombatFrigateMasteryTiers('Small Hybrid Turret'),
      quick: [['High Power Slots', '5'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Long Axis', '96 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '2,158.00' }, values: [['Shield capacity', '1,079 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '80%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '955.82' }, values: [['Armor hitpoints', '457 HP'], ['EM resistance', '50%'], ['Thermal resistance', '86.25%'], ['Kinetic resistance', '62.5%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '797.01' }, values: [['Structure hitpoints', '534 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '450.0 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.24 s' }, values: [['Maximum velocity', '281 m/sec'], ['Mass', '1,039,500 kg'], ['Inertia modifier', '3.633 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '50.00 km'], ['Max locked targets', '6'], ['Signature radius', '37 m'], ['Scan resolution', '500 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 15 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '165 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '185.0 tf'], ['Powergrid Output', '50.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '4'], ['Launcher Hardpoints', '1'], ['High Power Slots', '5'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: [
        'The Harpy is a Tech II assault frigate with bonuses to hybrid turret damage, optimal range, tracking, and shield resistance. Its accuracy helps it apply damage reliably at range.',
        'With Tech II railguns and ammunition, groups of Harpies can engage at ranges beyond those available to most small hulls. Blaster fits can also use the optimal-range bonus to apply damage across more of scram range.'
      ],
      skills: caldariAssaultFrigateRequirements.map(skill => skill.name),
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'cambion', catalogIcon: 'assets/ships/ship_catalog/caldari_state/cambion.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Cambion', faction: 'Caldari State', class: 'Frigate', subgroup: 'Special Edition Assault Frigates', role: '', price: '', image: 'assets/ships/caldari_state/cambion.webp',
    description: 'Cambion and Etana were awarded as prizes for Alliance Tournament X. The Cambion is a limited-edition brawling assault frigate.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Cambion Class',
      quote: 'Superiority is not a goal, it is a path.',
      quoteBy: 'Tibus Heth',
      intro: [
        'Caldari State Executor Tibus Heth pushed for new weapons that could consistently outperform standard designs. The program reportedly produced major advances alongside costly setbacks, and the Cambion was one of its clearest successes.',
        'The Cambion takes its cues from the versatile Merlin but is built for close combat. The idea is to rush in, overheat its modules, strike hard, and escape before the enemy can finish it.'
      ],
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['5% bonus to Light Missile and Rocket Launcher rate of fire']],
        ['Caldari Frigate bonuses (per skill level)', ['4% bonus to all shield resistances']],
        ['Role Bonus', ['115% bonus to kinetic Light Missile and Rocket damage', '50% reduction in module heat damage taken', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: caldariAssaultFrigateRequirements,
      trainingTime: '23d 21h 53m 20s',
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '5'], ['Low Power Slots', '3'], ['Long Axis', '96 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '2,400.00' }, values: [['Shield capacity', '1,200 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '80%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '555.56' }, values: [['Armor hitpoints', '375 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,507.46' }, values: [['Structure hitpoints', '1,010 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '400.0 GJ'], ['Capacitor recharge time', '2m 30s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.84 s' }, values: [['Maximum velocity', '350 m/sec'], ['Mass', '997,000 kg'], ['Inertia modifier', '3.5 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '7'], ['Signature radius', '37 m'], ['Scan resolution', '650 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 14 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '150 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '225.0 tf'], ['Powergrid Output', '63.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '1'], ['Launcher Hardpoints', '4'], ['High Power Slots', '4'], ['Medium Power Slots', '5'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: ['Cambion and Etana were awarded as prizes for Alliance Tournament X. The Cambion is a limited-edition brawling assault frigate.'],
      skills: caldariAssaultFrigateRequirements.map(skill => skill.name),
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'buzzard', catalogIcon: 'assets/ships/ship_catalog/caldari_state/buzzard.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Buzzard', faction: 'Caldari State', class: 'Frigate', subgroup: 'Covert Ops', role: '', price: '19,545,628.14 ISK', image: 'assets/ships/caldari_state/buzzard.webp',
    description: 'The Buzzard is a covert exploration frigate with bonuses to scanning and cloaking.',
    fitting: '', notes: 'The name Buzzard is shared by a range of birds of prey.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Exploration'), shipCharacteristic('Shields')],
      className: 'Heron Class',
      quote: 'We must display strength, yet keep our true power hidden.',
      quoteBy: 'Admiral Okaseilen Fukashi',
      intro: [
        'Designed for commando and espionage operations, the Buzzard is built to travel unseen through enemy territory and avoid unfavorable encounters.',
        'The Buzzard was developed to the specifications of Admiral Okaseilen Fukashi, head of the Caldari Navy Recon Division. It was the first production ship built to use the cloaking advances made by Project Mirage at Crielere.'
      ],
      bonusGroups: [
        ['Covert Ops bonuses (per skill level)', [
          '20% reduction in Cloaking Devices CPU requirement',
          '10% bonus to Core and Combat Scanner Probe strength',
          '10% reduction in time required for Survey Probe scans'
        ]],
        ['Caldari Frigate bonuses (per skill level)', [
          '5% reduction in Core and Combat Scanner Probe deviation',
          '15% reduction in warp drive capacitor need'
        ]],
        ['Role Bonus', [
          '+10 bonus to Relic and Data Analyzer virus strength',
          'Can fit Covert Ops Cloaking Device and Covert Cynosural Field Generator',
          'Cloak reactivation delay reduced to 5 seconds',
          '60% bonus to warp speed and warp acceleration'
        ]]
      ],
      requiredSkills: [
        { name: 'Caldari Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Covert Ops I' },
        { name: 'Electronics Upgrades V', level: 1 },
        { name: 'CPU Management II', level: 2 },
        { name: 'Power Grid Management II', level: 2 },
        { name: 'Spaceship Command III', level: 1 }
      ],
      variations: ['Heron', 'Heron Navy Issue'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
          masteryCertificate('Cloaking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Gravimetric Target Management', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Scanning', tier),
          masteryCertificate('Shield Tanking', tier)
        ]
      })),
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '3'], ['Long Axis', '69 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '754.29' }, values: [['Shield capacity', '528 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '30%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '486.15' }, values: [['Armor hitpoints', '316 HP'], ['EM resistance', '50%'], ['Thermal resistance', '55%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '471.64' }, values: [['Structure hitpoints', '316 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '218.75 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.52 s' }, values: [['Maximum velocity', '306 m/sec'], ['Mass', '1,270,000 kg'], ['Inertia modifier', '4.27 x'], ['Ansiblex activation cost', '5000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '50.00 km'], ['Max locked targets', '5'], ['Signature radius', '50 m'], ['Scan resolution', '405 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 24 points']] },
        { group: 'Inventory', values: [['Volume', '19,400.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '190 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '300.0 tf'], ['Powergrid Output', '15.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '1'], ['Launcher Hardpoints', '2'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Buzzard is a covert exploration frigate. Its high CPU makes it easier to fit once the pilot has strong Covert Ops and fitting skills. A Covert Ops cloak is essential for using the ship safely.'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'heron-navy-issue', catalogIcon: 'assets/ships/ship_catalog/caldari_state/heron_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Heron Navy Issue', faction: 'Caldari State', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '8,738,660.62 ISK', image: 'assets/ships/caldari_state/heron_navy_issue.webp',
    description: 'The Heron Navy Issue pairs scouting and exploration with improved missile systems and combat-probing capability.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Exploration'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      className: 'Heron Class',
      quote: 'A watchful eye means a secure State.',
      quoteBy: 'Caldari Navy publication division',
      intro: [
        'The Heron hull has long served the Caldari as a scout, survey, and exploration ship. The Navy wanted an upgraded version with stronger missile systems and dedicated combat-probing support, so specialized salvaging systems were removed to make room for combat upgrades.',
        'The State requires its scouts and explorers to carry enough firepower to secure new discoveries or destroy intruders on the edges of Caldari space.'
      ],
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '30% bonus to Light Missile and Rocket damage']],
        ['Role Bonus', ['99% reduction in Scan Probe Launcher CPU requirement', '+5 bonus to Relic and Data Analyzer virus strength']]
      ],
      requiredSkills: [{ name: 'Caldari Frigate II' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Heron', 'Buzzard'],
      masteryTiers: caldariExplorationFrigateMasteryTiers,
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '69 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '965.52' }, values: [['Shield capacity', '700 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '518.52' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '522.39' }, values: [['Structure hitpoints', '350 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '300.0 GJ'], ['Capacitor recharge time', '2m 30s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.69 s' }, values: [['Maximum velocity', '345 m/sec'], ['Mass', '1,150,000 kg'], ['Inertia modifier', '3.57 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '37.50 km'], ['Max locked targets', '4'], ['Signature radius', '40 m'], ['Scan resolution', '430 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 12 points']] },
        { group: 'Inventory', values: [['Volume', '18,900.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '400 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '220.0 tf'], ['Powergrid Output', '38.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '2'], ['High Power Slots', '4'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Heron Navy Issue pairs the Heron’s scouting and exploration role with stronger missile systems and combat-probing capability. Its Navy upgrades trade the specialized salvaging systems for combat-focused equipment.'],
      skills: ['Caldari Frigate II', 'Spaceship Command I'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'caldari-navy-hookbill', catalogIcon: 'assets/ships/ship_catalog/caldari_state/caldari_navy_hookbill.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Caldari Navy Hookbill', faction: 'Caldari State', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '8,374,726.53 ISK', image: 'assets/ships/caldari_state/caldari_navy_hookbill.webp',
    description: 'The Caldari Navy Hookbill is a missile-focused faction frigate. Its three launchers and missile damage bonuses pair with five mid slots, giving it room for a flexible shield and tackle fit.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Caldari Navy Hookbill Class',
      quote: "It may not be Navy's prettiest, but it looks a darn sight better than the wrecks it leaves behind.",
      quoteBy: 'Unknown Caldari pilot',
      intro: 'Long regarded as the ugly duckling of the Caldari ship lineup, the Hookbill has received a new lease on life. Upgraded from a routine patrol vessel into a fleet-standard frigate, it now has the opportunity to prove itself on battlefields throughout Caldari space and beyond.',
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Missiles'), shipCharacteristic('Shields')],
      bonusGroups: [
        ['Caldari Frigate bonuses (per skill level)', [
          '25% bonus to kinetic Light Missile and Rocket damage',
          '20% bonus to EM, explosive, and thermal Light Missile and Rocket damage',
          '10% bonus to Light Missile and Rocket maximum velocity'
        ]]
      ],
      requiredSkills: [{ name: 'Caldari Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '1h 42m 40s',
      variations: ['None'],
      masteryTiers: caldariMissileFrigateMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Long Axis', '89 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '1,000.00' }, values: [['Shield capacity', '725 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '814.81' }, values: [['Armor hitpoints', '550 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '895.52' }, values: [['Structure hitpoints', '600 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '300.0 GJ'], ['Capacitor recharge time', '2m 30s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.95 s' }, values: [['Maximum velocity', '360 m/sec'], ['Mass', '1,081,000 kg'], ['Inertia modifier', '3.3 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '45.00 km'], ['Max locked targets', '5'], ['Signature radius', '40 m'], ['Scan resolution', '600 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 13 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '140 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '165.0 tf'], ['Powergrid Output', '37.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '3'], ['High Power Slots', '3'], ['Medium Power Slots', '5'], ['Low Power Slots', '2'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Caldari Navy Hookbill is a missile-focused faction frigate. Its three launchers and missile damage bonuses pair with five mid slots, giving it room for a flexible shield and tackle fit.'],
      skills: ['Caldari Frigate II', 'Spaceship Command I'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  }
);
