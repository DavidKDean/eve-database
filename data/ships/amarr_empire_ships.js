// Amarr Empire ship records. Keep this file offline and self-contained.
const amarrLaserFrigateMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Core Weapon Fitting', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Radar Target Management', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
    masteryCertificate('Small Energy Turret', tier),
    masteryCertificate('Tackling', tier)
  ]
}));

const amarrArmorLogisticsMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Radar Target Management', tier),
    masteryCertificate('Remote Armor Repairer', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : [])
  ]
}));

const amarrMissileFrigateMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Core Weapon Fitting', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Radar Target Management', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
    masteryCertificate('Small Missiles', tier),
    masteryCertificate('Tackling', tier)
  ]
}));

const magnateMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Data and Relic Analyzers', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Radar Target Management', tier),
    ...(tier === 'V' ? [masteryCertificate('Salvaging', tier)] : []),
    masteryCertificate('Scanning', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : [])
  ]
}));

const amarrElectronicAttackShipMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Capacitor Emission', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Radar Target Management', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
    masteryCertificate('Tracking Disruption', tier)
  ]
}));

const avatarMasteryCertificates = [
  'Capital Armor Tanking',
  'Capital Energy Turret',
  'Capital Navigation',
  'Core Spaceship Operation',
  'Core Weapon Fitting',
  'Jump Drive',
  'Supercapital Target Management'
];

window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'prophecy',
    name: 'Prophecy',
    image: 'assets/ships/amarr_empire/prophecy.webp'
  },
  {
    id: 'avatar',
    name: 'Avatar',
    image: 'assets/ships/amarr_empire/avatar.webp',
    page: {
      quote: [
        'Casting his sight on his realm, the Lord witnessed',
        'The cascade of evil, the torrents of war.',
        'Burning with wrath, He stepped',
        'down from the Heavens',
        'To judge the unworthy,',
        'To redeem the pure.'
      ].join('\n'),
      quoteBy: 'The Scriptures, Revelation Verses 2:12',
      intro: [],
      quick: [['Long Axis', '13 km']],
      requiredSkills: [
        { name: 'Amarr Titan I' },
        { name: 'Leadership V', level: 1 },
        { name: 'Jump Portal Generation I', level: 1 },
        { name: 'Science V', level: 2 },
        { name: 'Astrometrics V', level: 2 },
        { name: 'Science III', level: 3 },
        { name: 'Jump Drive Operation V', level: 2 },
        { name: 'Science V', level: 3 },
        { name: 'Navigation V', level: 3 },
        { name: 'Warp Drive Operation V', level: 3 },
        { name: 'Navigation I', level: 4 },
        { name: 'Amarr Battleship III', level: 1 },
        { name: 'Spaceship Command IV', level: 2 },
        { name: 'Amarr Battlecruiser III', level: 2 },
        { name: 'Spaceship Command III', level: 3 },
        { name: 'Amarr Cruiser III', level: 3 },
        { name: 'Spaceship Command II', level: 4 },
        { name: 'Amarr Destroyer III', level: 4 },
        { name: 'Amarr Frigate III', level: 5 },
        { name: 'Spaceship Command I', level: 6 },
        { name: 'Capital Ships V', level: 1 },
        { name: 'Advanced Spaceship Command V', level: 2 },
        { name: 'Spaceship Command V', level: 3 },
        { name: 'Capital Ships V' },
        { name: 'Advanced Spaceship Command V', level: 1 },
        { name: 'Spaceship Command V', level: 2 }
      ],
      source: 'Long axis and mastery certificate groups verified against the supplied in-game screenshot.',
      masteryCertificateNamesByTier: {
        I: avatarMasteryCertificates,
        II: avatarMasteryCertificates,
        III: avatarMasteryCertificates,
        IV: avatarMasteryCertificates,
        V: [
          'Armored Command Bursts',
          ...avatarMasteryCertificates.slice(0, 5),
          'Information Command Bursts',
          'Jump Drive',
          'Shield Command Bursts',
          'Shield Reinforcement',
          'Skirmish Command Bursts',
          'Supercapital Target Management'
        ]
      }
    }
  },
  {
  id: 'impairor', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/impairor.webp', name: 'Impairor', faction: 'Amarr Empire', class: 'Corvette', role: '', price: '9,037.03 ISK', image: 'assets/ships/amarr_empire/impairor.webp',
  description: 'The Impairor is the Amarr Empire’s corvette: a common, entry-level hull used for basic transport. Amarr pilots can board one for free while docked. It has no blueprint and cannot be manufactured or reprocessed.',
  fitting: '', notes: 'Non-Amarr collectors can get an Impairor by completing Aura’s tutorial at an Amarr starting station. It is also available from the market or through a player contract.',
  page: {
    statsFromInGameScreenshot: true,
    className: 'Impairor Class', bonusHeading: 'Role Bonus', characteristics: [
      shipCharacteristic('Small'),
      shipCharacteristic('Combat'),
      shipCharacteristic('Disruption'),
      shipCharacteristic('Energy Turrets'),
      shipCharacteristic('Armor'),
      shipCharacteristic('Weapon Disruption')
    ], quote: 'Whatever your destiny, let faith guide you.', quoteBy: 'CEO Tarai Nakid',
    intro: 'The Impairor-class corvette has been mass-produced by the Amarr Empire for decades. It is the most common space vessel sighted within the Amarrian boundaries, and is used both as a basic trade vessel and as a small-scale slave transport.',
    bonuses: [
      '20% reduction in Small Energy Turret activation cost',
      '10% bonus to Small Energy Turret damage',
      '15% bonus to Weapon Disruptor effectiveness',
      '8% bonus to all armor resistances'
    ],
    requiredSkills: [{ name: 'Spaceship Command I', time: '8m' }], trainingTime: '8m 20s', variations: ['Hematos'],
    masteryTiers: [
      { tier: 'I', groups: [
        masteryCertificate('Armor Tanking', 'I'),
        masteryCertificate('Core Spaceship Operation', 'I'),
        masteryCertificate('Core Weapon Fitting', 'I'),
        masteryCertificate('Navigation', 'I'),
        masteryCertificate('Radar Target Management', 'I'),
        masteryCertificate('Small Energy Turret', 'I'),
        masteryCertificate('Tackling', 'I'),
        masteryCertificate('Tracking Disruption', 'I')
      ] },
      { tier: 'II', groups: [
        masteryCertificate('Armor Tanking', 'II'),
        masteryCertificate('Core Spaceship Operation', 'II'),
        masteryCertificate('Core Weapon Fitting', 'II'),
        masteryCertificate('Navigation', 'II'),
        masteryCertificate('Radar Target Management', 'II'),
        masteryCertificate('Small Energy Turret', 'II'),
        masteryCertificate('Tackling', 'II'),
        masteryCertificate('Tracking Disruption', 'II')
      ] },
      { tier: 'III', groups: [
        masteryCertificate('Armor Tanking', 'III'),
        masteryCertificate('Core Spaceship Operation', 'III'),
        masteryCertificate('Core Weapon Fitting', 'III'),
        masteryCertificate('Navigation', 'III'),
        masteryCertificate('Radar Target Management', 'III'),
        masteryCertificate('Small Energy Turret', 'III'),
        masteryCertificate('Tackling', 'III'),
        masteryCertificate('Tracking Disruption', 'III')
      ] },
      { tier: 'IV', groups: [
        masteryCertificate('Armor Tanking', 'IV'),
        masteryCertificate('Core Spaceship Operation', 'IV'),
        masteryCertificate('Core Weapon Fitting', 'IV'),
        masteryCertificate('Navigation', 'IV'),
        masteryCertificate('Radar Target Management', 'IV'),
        masteryCertificate('Small Energy Turret', 'IV'),
        masteryCertificate('Tackling', 'IV'),
        masteryCertificate('Tracking Disruption', 'IV')
      ] },
      { tier: 'V', groups: [
        masteryCertificate('Armor Tanking', 'V'),
        masteryCertificate('Core Spaceship Operation', 'V'),
        masteryCertificate('Core Weapon Fitting', 'V'),
        masteryCertificate('Navigation', 'V'),
        masteryCertificate('Radar Target Management', 'V'),
        masteryCertificate('Shield Reinforcement', 'V'),
        masteryCertificate('Small Energy Turret', 'V'),
        masteryCertificate('Tackling', 'V'),
        masteryCertificate('Tracking Disruption', 'V')
      ] }
    ],
    quick: [['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Long Axis', '55 m']],
    attributes: [
      { group: 'Shield', headerStat: { label: 'EHP', value: '172.41' }, values: [['Shield capacity', '125 HP'], ['Shield recharge time', '8m 40s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
      { group: 'Armor', headerStat: { label: 'EHP', value: '296.30' }, values: [['Armor hitpoints', '200 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
      { group: 'Structure', headerStat: { label: 'EHP', value: '298.51' }, values: [['Structure hitpoints', '200 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
      { group: 'Capacitor', values: [['Capacitor', '140 GJ'], ['Capacitor recharge time', '1m 10s']] },
      { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ packaged)'], ['Capacity', '115 m³']] },
      { group: 'Targeting', values: [['Maximum target range', '25.50 km'], ['Max locked targets', '3'], ['Signature radius', '50 m'], ['Scan resolution', '485 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 6 points']] },
      { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
      { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.08 s' }, values: [['Maximum velocity', '300 m/sec'], ['Mass', '1,148,000 kg'], ['Inertia modifier', '4.45'], ['Ansiblex activation cost', '1000 GJ'], ['Warp speed', '3 AU/s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
      { group: 'Fitting', values: [['CPU Output', '120.0 tf'], ['Powergrid Output', '26.0 MW'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '1'], ['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Drones', '5.0 m³']] }
    ],
    summary: [
      'The Impairor is the Amarr corvette. Amarr pilots can receive one at no cost by selecting “Board my Corvette” while docked in a station. It has no blueprint and cannot be manufactured or reprocessed.',
      'Like other Corvettes, the Impairor is inexpensive and disposable, and most piloted ships outperform it. Amarr pilots ready to move to another hull can choose one of these options based on their preferred style:',
      [
        'For Small Energy Turrets, the [[Punisher]] or [[Tormentor]] are suitable replacements.',
        'Amarr has no drone-focused frigate, so drone pilots may consider the Gallente [[Tristan]] frigate or Amarr [[Dragoon]] destroyer.',
        'For a fleet tackling role, the [[Executioner]] is a likely next step.',
        'Pilots interested in exploration can consider the [[Magnate]] exploration frigate.',
        'The [[Inquisitor]] provides remote repairs for pilots who prefer helping allies.'
      ]
    ],
    skills: ['Spaceship Command I'],
    source: 'Adapted from the EVE University Wiki Impairor article.'
  }
},
  {
    id: 'punisher', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/punisher.webp', name: 'Punisher', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '399,749.80 ISK', image: 'assets/ships/amarr_empire/punisher.webp',
    description: 'The Punisher is a heavily armed Amarr frigate built to fight alongside larger military vessels, with the firepower to take on smaller opponents.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Punisher Class', quote: 'Harness the Good and punish the Evil.', quoteBy: 'The Scriptures, Book I 1:14',
      intro: 'The Punisher is considered by many to be one of the best Amarr frigates in existence. As evidenced by its heavy armaments, the Punisher is mainly intended for large-scale military operations, acting in coordination with larger military vessels. With its damage output, however, it is also perfectly capable of punching its way right through unwary opponents.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '4% bonus to all armor resistances']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '25m 0s', variations: ['Vengeance', 'Retribution'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '4'], ['Medium slots', '2'], ['Low slots', '5'], ['Long axis', '66 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '482.76' }, values: [['Shield capacity', '350 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '740.74' }, values: [['Armor hitpoints', '500 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '671.64' }, values: [['Structure hitpoints', '450 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '400.0 GJ'], ['Capacitor recharge time', '2m 40s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.78 s' }, values: [['Maximum velocity', '355 m/sec'], ['Mass', '1,190,000 kg'], ['Inertia modifier', '2.9 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '25.00 km'], ['Max locked targets', '4'], ['Signature radius', '37 m'], ['Scan resolution', '640 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 10 points']] },
        { group: 'Inventory', values: [['Volume', '28,600.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '135 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '140.0 tf'], ['Powergrid Output', '67.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '4'], ['Launcher Hardpoints', '0'], ['High Power Slots', '4'], ['Medium Power Slots', '2'], ['Low Power Slots', '5'], ['Small Rig Slots', '3']] }
      ],
      summary: [
        'The Punisher is an Amarr combat frigate with exceptional base hit points, turret hardpoints, and powergrid for a Tech I frigate. Its armor-resistance and laser-capacitor bonuses support strong tank and damage fittings, though its two mid slots limit it to one tackle module alongside propulsion.',
        'Its low speed makes it less suited to solo combat, where faster opponents can keep their distance. It is popular in small-ship fleets as a damage dealer or bait ship, and it is a durable choice for Level 1 missions and the Sisters of EVE epic arc.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Punisher article.'
    }
  },
  {
    id: 'tormentor', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/tormentor.webp', name: 'Tormentor', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '323,326.55 ISK', image: 'assets/ships/amarr_empire/tormentor.webp',
    description: 'The Tormentor is a durable Amarr frigate once used for mining and now equipped for combat with energy turrets.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Tormentor Class', quote: 'Bring forth the light of faith.', quoteBy: 'The Scriptures, Book of Reclaiming 4:45',
      intro: 'The Tormentor has served for many decades, mostly as a mining ship too small to affect the battlefield. Like many Amarr ships, its strong defenses have always made it tough to destroy. Recent improvements to turret capacitor use and damage have turned its lasers from mining tools toward combat, boring through the hulls of enemy ships.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '5% bonus to Small Energy Turret damage']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '25m 0s', variations: ['None'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '3'], ['Low slots', '4'], ['Long axis', '50 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '482.76' }, values: [['Shield capacity', '350 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '740.74' }, values: [['Armor hitpoints', '500 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '425.0 GJ'], ['Capacitor recharge time', '3m 32s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.64 s' }, values: [['Maximum velocity', '335 m/sec'], ['Mass', '1,080,000 kg'], ['Inertia modifier', '3.1 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '4'], ['Signature radius', '35 m'], ['Scan resolution', '620 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 9 points']] },
        { group: 'Drones', values: [['Drone capacity', '20 m³'], ['Drone bandwidth', '10 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '24,398.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '130 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '130.0 tf'], ['Powergrid Output', '50.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '4'], ['Small Rig Slots', '3'], ['Drones', '20.0 m³']] }
      ],
      summary: [
        'The Tormentor is an Amarr combat frigate suited to solo combat and faction-warfare sites. Its laser damage and capacitor bonuses, combined with flexible crystal ammunition, let it apply damage across several ranges.',
        'It can also act as a second tackler in a fleet, following the initial tackle with a warp scrambler and webifier. Its large capacitor helps it maintain tackle against neutralizers, and it can field two light combat drones. It is also useful for low-level missions.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'EVE Online in-game Tormentor information and mastery screenshots. Summary adapted from the EVE University Wiki.'
    }
  },
  { id: 'dragoon', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/dragoon.webp', name: 'Dragoon', faction: 'Amarr Empire', class: 'Destroyer', isPlaceholder: true },
  {
    id: 'executioner', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/executioner.webp', name: 'Executioner', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '305,307.07 ISK', image: 'assets/ships/amarr_empire/executioner.webp',
    description: 'The Executioner is a fast Amarr frigate designed to catch smaller ships, with bonuses for propulsion jamming and energy turrets.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Executioner Class', quote: 'Those who turn away from his light,\nAnd reject his true word\nShall be struck down by his wrath', quoteBy: 'The Scriptures, Book of Reclaiming 4:45',
      intro: 'The Executioner is another newly commissioned ship of the Amarr Imperial Navy. The Executioner was designed specially to counter the small, fast raider frigates of the Minmatar Republic; thus it is different from most Amarr ships in favoring speed over defenses. With the Executioner, the Amarrians have expanded their tactical capabilities on the battlefield.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '5% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['80% reduction in Propulsion Jamming systems activation cost']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Crusader', 'Malediction'],
      masteryTiers: [
        { tier: 'I', groups: [
          masteryCertificate('Armor Tanking', 'I'),
          masteryCertificate('Core Spaceship Operation', 'I'),
          masteryCertificate('Core Weapon Fitting', 'I'),
          masteryCertificate('Navigation', 'I'),
          masteryCertificate('Radar Target Management', 'I'),
          masteryCertificate('Small Energy Turret', 'I'),
          masteryCertificate('Tackling', 'I'),
        ] },
        { tier: 'II', groups: [
          masteryCertificate('Armor Tanking', 'II'),
          masteryCertificate('Core Spaceship Operation', 'II'),
          masteryCertificate('Core Weapon Fitting', 'II'),
          masteryCertificate('Navigation', 'II'),
          masteryCertificate('Radar Target Management', 'II'),
          masteryCertificate('Small Energy Turret', 'II'),
          masteryCertificate('Tackling', 'II'),
        ] },
        { tier: 'III', groups: [
          masteryCertificate('Armor Tanking', 'III'),
          masteryCertificate('Core Spaceship Operation', 'III'),
          masteryCertificate('Core Weapon Fitting', 'III'),
          masteryCertificate('Navigation', 'III'),
          masteryCertificate('Radar Target Management', 'III'),
          masteryCertificate('Small Energy Turret', 'III'),
          masteryCertificate('Tackling', 'III'),
        ] },
        { tier: 'IV', groups: [
          masteryCertificate('Armor Tanking', 'IV'),
          masteryCertificate('Core Spaceship Operation', 'IV'),
          masteryCertificate('Core Weapon Fitting', 'IV'),
          masteryCertificate('Navigation', 'IV'),
          masteryCertificate('Radar Target Management', 'IV'),
          masteryCertificate('Small Energy Turret', 'IV'),
          masteryCertificate('Tackling', 'IV'),
        ] },
        { tier: 'V', groups: [
          masteryCertificate('Armor Tanking', 'V'),
          masteryCertificate('Core Spaceship Operation', 'V'),
          masteryCertificate('Core Weapon Fitting', 'V'),
          masteryCertificate('Navigation', 'V'),
          masteryCertificate('Radar Target Management', 'V'),
          masteryCertificate('Shield Reinforcement', 'V'),
          masteryCertificate('Small Energy Turret', 'V'),
          masteryCertificate('Tackling', 'V'),
        ] }
      ],
      quick: [['High slots', '4'], ['Medium slots', '3'], ['Low slots', '3'], ['Long axis', '76 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '344.83' }, values: [['Shield capacity', '250 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '666.67' }, values: [['Armor hitpoints', '450 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '522.39' }, values: [['Structure hitpoints', '350 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '360.0 GJ'], ['Capacitor recharge time', '3m']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.31 s' }, values: [['Maximum velocity', '410 m/sec'], ['Mass', '1,090,000 kg'], ['Inertia modifier', '2.85 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '27.50 km'], ['Max locked targets', '4'], ['Signature radius', '31 m'], ['Scan resolution', '920 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 8 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '115 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '140.0 tf'], ['Powergrid Output', '45.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '4'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '3']] }
      ],
      summary: [
        'The Executioner is an Amarr attack frigate whose speed, agility, and propulsion-jamming bonus make it a strong tackler. Its energy-turret bonuses are useful for solo combat but less central to its tackling role.',
        'It is a good ship for new pilots learning to tackle or scout for a fleet, and provides a stepping stone to interceptors such as the [[Malediction]]. Its speed and relatively light tank make it especially suitable for first tackle.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Executioner article.'
    }
  },
  {
    id: 'magnate', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/magnate.webp', name: 'Magnate', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '444,429.90 ISK', image: 'assets/ships/amarr_empire/magnate.webp',
    description: 'The Magnate is an Amarr exploration frigate with bonuses for scanning and relic and data analyzers.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Exploration'),
        shipCharacteristic('Armor')
      ],
      className: 'Magnate Class', quote: 'Bring its message to every planet of every star in the heavens.', quoteBy: 'The Scriptures, Book of Reclaiming 22:13',
      intro: 'This Magnate-class frigate is one of the most decoratively designed ship classes in the Amarr Empire, considered to be a pet project for a small, elite group of royal ship engineers for over a decade. The frigate’s design has gone through several stages over the past decade, and new models of the Magnate appear every few years. The most recent versions of this ship – the Silver Magnate and the Gold Magnate – debuted as rewards in the Amarr Championships in YC105, though the original Magnate design is still a popular choice among Amarr pilots.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '5% reduction in Salvager duration']],
        ['Role Bonus', ['+5 bonus to Relic and Data Analyzer virus strength']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Anathema', 'Magnate Navy Issue', 'Gold Magnate', 'Silver Magnate'],
      masteryTiers: magnateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '3'], ['Low slots', '4'], ['Long axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '344.83' }, values: [['Shield capacity', '250 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '518.52' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '373.13' }, values: [['Structure hitpoints', '250 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '325.0 GJ'], ['Capacitor recharge time', '3m']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.65 s' }, values: [['Maximum velocity', '350 m/sec'], ['Mass', '1,072,000 kg'], ['Inertia modifier', '3.8 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '34.00 km'], ['Max locked targets', '4'], ['Signature radius', '39 m'], ['Scan resolution', '445 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 10 points']] },
        { group: 'Drones', values: [['Drone capacity', '40 m³'], ['Drone bandwidth', '15 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '22,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '400 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '230.0 tf'], ['Powergrid Output', '26.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '2'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '4'], ['Small Rig Slots', '3'], ['Drones', '40.0 m³']] }
      ],
      summary: [
        'The Magnate is an Amarr exploration frigate with skill-based bonuses to probe strength and a role bonus to relic and data analyzer virus strength. These make it a capable starter ship for exploring cosmic signatures and sites.',
        'Its three mid slots limit how many exploration and propulsion modules it can fit, but it has a strong tank for a Tech I explorer and several low slots that can help it escape danger.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Magnate article.'
    }
  },
  {
    id: 'inquisitor', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/inquisitor.webp', name: 'Inquisitor', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '437,711.85 ISK', image: 'assets/ships/amarr_empire/inquisitor.webp',
    description: 'The Inquisitor is an Amarr support frigate focused on remote armor repair.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Support'),
        shipCharacteristic('Armor')
      ],
      className: 'Inquisitor Class', quote: 'We are his shepherds in the darkness, His Angels of Mercy.', quoteBy: 'The Scriptures, Book of Reclaiming, 4:45',
      intro: [
        'In YC114 each major empire faction, having been embroiled in a harrowing, extensive, long-term war, recognized the growing need for support and logistics functionality in their vessels during the kind of protracted interstellar warfare that might otherwise prove exhausting for its participants. In the Amarr Empire, this led to the redesign and redeployment of the Inquisitor.',
        'The Inquisitor was originally an example of how the Amarr Imperial Navy modeled their design to counter specific tactics employed by the other empires. After its redesign, it was exclusively devoted to the role of a support frigate, and its formerly renowned missile capabilities gave way to a focus on remote armor repair.'
      ],
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% bonus to Remote Armor Repairer amount', '10% reduction in Remote Armor Repairer activation cost']],
        ['Role Bonus', ['50% bonus to Remote Armor Repairer optimal range', '600% bonus to Remote Armor Repairer falloff']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Deacon', 'Purifier'],
      masteryTiers: amarrArmorLogisticsMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '2'], ['Low slots', '4'], ['Long axis', '102 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '310.34' }, values: [['Shield capacity', '225 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '740.74' }, values: [['Armor hitpoints', '500 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '492.54' }, values: [['Structure hitpoints', '330 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '675.0 GJ'], ['Capacitor recharge time', '5m 37s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '8.02 s' }, values: [['Maximum velocity', '405 m/sec'], ['Mass', '1,630,000 kg'], ['Inertia modifier', '3.55 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '36.00 km'], ['Max locked targets', '7'], ['Signature radius', '34 m'], ['Scan resolution', '900 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 10 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,700.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '250 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '135.0 tf'], ['Powergrid Output', '51.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '2'], ['Low Power Slots', '4'], ['Small Rig Slots', '3'], ['Drones', '5.0 m³']] }
      ],
      summary: [
        'The Inquisitor is an Amarr logistics frigate that repairs fleetmates with remote armor repairers. Its bonuses make small remote repairers more effective and support the Amarr focus on armor tanking.',
        'It is a useful first step into logistics and can support frigate or destroyer fleets. Capacitor management is a key fitting concern because remote repair modules use substantial capacitor.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Inquisitor article.'
    }
  },
  {
    id: 'crucifier', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/crucifier.webp', name: 'Crucifier', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '365,435.31 ISK', image: 'assets/ships/amarr_empire/crucifier.webp',
    description: 'The Crucifier is an Amarr electronic warfare frigate that disrupts enemy weapon systems.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Weapon Disruption')
      ],
      className: 'Crucifier Class', quote: 'And they stood before Him, bathed in His light. Yet their eyes were blind.', quoteBy: 'The Scriptures, Gheinok the First 1:3',
      intro: 'The Crucifier was first designed as an explorer/scout, but the current version employs the electronic equipment originally intended for scientific studies for more offensive purposes. The Crucifier’s electronic and computer systems take up a large portion of the internal space leaving limited room for cargo or traditional weaponry.',
      bonusHeading: 'Amarr Frigate bonuses (per skill level)',
      bonuses: ['7.5% bonus to Weapon Disruptor effectiveness', '10% bonus to Weapon Disruptor optimal range'],
      requiredSkills: [{ name: 'Amarr Frigate I' }, { name: 'Spaceship Command I', level: 1 }],
      variations: ['Crucifier Navy Issue', 'Sentinel'],
      masteryTiers: [
        { tier: 'I', groups: [
          masteryCertificate('Armor Tanking', 'I'),
          masteryCertificate('Core Spaceship Operation', 'I'),
          masteryCertificate('Navigation', 'I'),
          masteryCertificate('Radar Target Management', 'I'),
          masteryCertificate('Tracking Disruption', 'I')
        ] },
        { tier: 'II', groups: [
          masteryCertificate('Armor Tanking', 'II'),
          masteryCertificate('Core Spaceship Operation', 'II'),
          masteryCertificate('Navigation', 'II'),
          masteryCertificate('Radar Target Management', 'II'),
          masteryCertificate('Tracking Disruption', 'II')
        ] },
        { tier: 'III', groups: [
          masteryCertificate('Armor Tanking', 'III'),
          masteryCertificate('Core Spaceship Operation', 'III'),
          masteryCertificate('Navigation', 'III'),
          masteryCertificate('Radar Target Management', 'III'),
          masteryCertificate('Tracking Disruption', 'III')
        ] },
        { tier: 'IV', groups: [
          masteryCertificate('Armor Tanking', 'IV'),
          masteryCertificate('Core Spaceship Operation', 'IV'),
          masteryCertificate('Navigation', 'IV'),
          masteryCertificate('Radar Target Management', 'IV'),
          masteryCertificate('Tracking Disruption', 'IV')
        ] },
        { tier: 'V', groups: [
          masteryCertificate('Armor Tanking', 'V'),
          masteryCertificate('Core Spaceship Operation', 'V'),
          masteryCertificate('Navigation', 'V'),
          masteryCertificate('Radar Target Management', 'V'),
          masteryCertificate('Shield Reinforcement', 'V'),
          masteryCertificate('Tracking Disruption', 'V')
        ] }
      ],
      quick: [['High slots', '2'], ['Medium slots', '4'], ['Low slots', '3'], ['Long axis', '93 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '344.83' }, values: [['Shield capacity', '250 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '592.59' }, values: [['Armor hitpoints', '400 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '522.39' }, values: [['Structure hitpoints', '350 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '330.0 GJ'], ['Capacitor recharge time', '3m']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.94 s' }, values: [['Maximum velocity', '350 m/sec'], ['Mass', '1,064,000 kg'], ['Inertia modifier', '3.35 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '64.00 km'], ['Max locked targets', '6'], ['Signature radius', '38 m'], ['Scan resolution', '540 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 14 points']] },
        { group: 'Drones', values: [['Drone capacity', '45 m³'], ['Drone bandwidth', '15 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '265 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '235.0 tf'], ['Powergrid Output', '27.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '2'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '3'], ['Drones', '45.0 m³']] }
      ],
      summary: [
        'The Crucifier is an Amarr electronic warfare frigate with bonuses to weapon disruption. Tracking disruptors weaken enemy turrets, while guidance disruptors reduce the range and precision of missile launchers.',
        'Choosing which disruptors to fit depends on the opposing fleet, so the Crucifier is often more effective on defense. Its long-range electronic warfare lets new pilots contribute from the edge of a fight while learning fleet combat.'
      ],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Crucifier article.'
    }
  },
  {
    id: 'crusader', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/crusader.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Crusader', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Interceptors', role: '', price: '15,360,089.62 ISK', image: 'assets/ships/amarr_empire/crusader.webp',
    description: 'The Crusader is the Amarr combat interceptor. It is commonly flown as a scram-kiter, using its speed and tracking bonuses to hold range and apply laser damage.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Executioner Class', quote: 'As swift as the judgement of the righteous.', quoteBy: 'CEO Tarai Nakid',
      intro: 'Interceptors utilize a combination of advanced alloys and electronics to reduce their effective signature radius. This, along with superior maneuverability and speed, makes them very hard to target and track, particularly for high caliber turrets.',
      bonusGroups: [
        ['Interceptors bonuses (per skill level)', ['15% reduction in Microwarpdrive signature radius penalty', '7.5% bonus to Small Energy Turret tracking speed']],
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '10% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['80% reduction in Propulsion Jamming systems activation cost', '100% bonus to the benefits of overheating Afterburners and Microwarpdrives', '60% bonus to warp speed and warp acceleration']]
      ],
      requiredSkills: [
        { name: 'Interceptors I' },
        { name: 'Spaceship Command III', level: 1 },
        { name: 'Evasive Maneuvering V', level: 1 },
        { name: 'Navigation II', level: 2 },
        { name: 'Amarr Frigate V' },
        { name: 'Spaceship Command I', level: 1 }
      ],
      variations: ['Executioner', 'Malediction'],
      masteryTiers: [
        { tier: 'I', groups: [
          masteryCertificate('Armor Tanking', 'I'),
          masteryCertificate('Core Spaceship Operation', 'I'),
          masteryCertificate('Core Weapon Fitting', 'I'),
          masteryCertificate('Navigation', 'I'),
          masteryCertificate('Radar Target Management', 'I'),
          masteryCertificate('Small Energy Turret', 'I'),
          masteryCertificate('Tackling', 'I'),
        ] },
        { tier: 'II', groups: [
          masteryCertificate('Armor Tanking', 'II'),
          masteryCertificate('Core Spaceship Operation', 'II'),
          masteryCertificate('Core Weapon Fitting', 'II'),
          masteryCertificate('Navigation', 'II'),
          masteryCertificate('Radar Target Management', 'II'),
          masteryCertificate('Small Energy Turret', 'II'),
          masteryCertificate('Tackling', 'II'),
        ] },
        { tier: 'III', groups: [
          masteryCertificate('Armor Tanking', 'III'),
          masteryCertificate('Core Spaceship Operation', 'III'),
          masteryCertificate('Core Weapon Fitting', 'III'),
          masteryCertificate('Navigation', 'III'),
          masteryCertificate('Radar Target Management', 'III'),
          masteryCertificate('Small Energy Turret', 'III'),
          masteryCertificate('Tackling', 'III'),
        ] },
        { tier: 'IV', groups: [
          masteryCertificate('Armor Tanking', 'IV'),
          masteryCertificate('Core Spaceship Operation', 'IV'),
          masteryCertificate('Core Weapon Fitting', 'IV'),
          masteryCertificate('Navigation', 'IV'),
          masteryCertificate('Radar Target Management', 'IV'),
          masteryCertificate('Small Energy Turret', 'IV'),
          masteryCertificate('Tackling', 'IV'),
        ] },
        { tier: 'V', groups: [
          masteryCertificate('Armor Tanking', 'V'),
          masteryCertificate('Core Spaceship Operation', 'V'),
          masteryCertificate('Core Weapon Fitting', 'V'),
          masteryCertificate('Navigation', 'V'),
          masteryCertificate('Radar Target Management', 'V'),
          masteryCertificate('Shield Reinforcement', 'V'),
          masteryCertificate('Small Energy Turret', 'V'),
          masteryCertificate('Tackling', 'V'),
        ] }
      ],
      quick: [['High slots', '4'], ['Medium slots', '2'], ['Low slots', '4'], ['Long axis', '79 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '321.43' }, values: [['Shield capacity', '225 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '60%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '884.62' }, values: [['Armor hitpoints', '575 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '30%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '783.58' }, values: [['Structure hitpoints', '525 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '415.0 GJ'], ['Capacitor recharge time', '5m 11s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.66 s' }, values: [['Maximum velocity', '455 m/sec'], ['Mass', '1,050,000 kg'], ['Inertia modifier', '3.2 x'], ['Ansiblex activation cost', '8000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '25.00 km'], ['Max locked targets', '5'], ['Signature radius', '32 m'], ['Scan resolution', '975 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 10 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '90 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '145.0 tf'], ['Powergrid Output', '48.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '4'], ['Launcher Hardpoints', '0'], ['High Power Slots', '4'], ['Medium Power Slots', '2'], ['Low Power Slots', '4'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Crusader is the Amarr combat interceptor. It is commonly flown as a scram-kiter, using its speed and tracking bonuses to hold range and apply laser damage.'],
      skills: ['Interceptors I', 'Spaceship Command III', 'Evasive Maneuvering V', 'Navigation II', 'Amarr Frigate V', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Crusader article.'
    }
  },
  {
    id: 'malediction', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/malediction.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Malediction', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Interceptors', role: '', price: '19,498,061.29 ISK', image: 'assets/ships/amarr_empire/malediction.webp',
    description: 'The Malediction is the Amarr fleet interceptor. Its armor resistance bonus supports durability, while its speed and tackle range let it hold targets for a fleet.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Armor')
      ],
      className: 'Executioner Class', quote: 'They think size is a strength, show them it is a curse.', quoteBy: 'King Khanid II',
      intro: 'Interceptors utilize a combination of advanced alloys and electronics to reduce their effective signature radius. This, along with superior maneuverability and speed, makes them very hard to target and track, particularly for high caliber turrets.',
      bonusGroups: [
        ['Interceptors bonuses (per skill level)', ['15% reduction in Microwarpdrive signature radius penalty', '5% bonus to Warp Scrambler and Warp Disruptor optimal range']],
        ['Amarr Frigate bonuses (per skill level)', ['5% bonus to Rocket Launcher rate of fire', '4% bonus to all armor resistances']],
        ['Role Bonus', ['80% reduction in Propulsion Jamming systems activation cost', '80% reduction in Interdiction Nullifier reactivation delay, max lock range penalty, and scan resolution penalty', '100% bonus to Interdiction Nullifier duration', '60% bonus to warp speed and warp acceleration']]
      ],
      requiredSkills: [
        { name: 'Interceptors I' },
        { name: 'Spaceship Command III', level: 1 },
        { name: 'Evasive Maneuvering V', level: 1 },
        { name: 'Navigation II', level: 2 },
        { name: 'Amarr Frigate V' },
        { name: 'Spaceship Command I', level: 1 }
      ],
      variations: ['Executioner', 'Crusader'],
      masteryTiers: amarrMissileFrigateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '3'], ['Low slots', '4'], ['Long axis', '79 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '464.29' }, values: [['Shield capacity', '325 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '60%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '846.15' }, values: [['Armor hitpoints', '550 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '30%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '634.33' }, values: [['Structure hitpoints', '425 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '355.0 GJ'], ['Capacitor recharge time', '4m 26s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.82 s' }, values: [['Maximum velocity', '470 m/sec'], ['Mass', '1,140,000 kg'], ['Inertia modifier', '3.05 x'], ['Ansiblex activation cost', '8000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '31.50 km'], ['Max locked targets', '5'], ['Signature radius', '33 m'], ['Scan resolution', '900 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 12 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '98 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '150.0 tf'], ['Powergrid Output', '36.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '3'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '4'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Malediction is the Amarr fleet interceptor. Its armor resistance bonus supports durability, while its speed and tackle range let it hold targets for a fleet.'],
      skills: ['Interceptors I', 'Spaceship Command III', 'Evasive Maneuvering V', 'Navigation II', 'Amarr Frigate V', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Malediction article.'
    }
  },
  {
    id: 'deacon', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/deacon.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Deacon', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Logistics Frigates', role: '', price: '17,974,640.93 ISK', image: 'assets/ships/amarr_empire/deacon.webp',
    description: 'The Deacon is a Tech II Amarr logistics frigate specialized in remote armor repair. Its sturdy hull and repair bonuses support fast-moving fleets.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Support'),
        shipCharacteristic('Armor')
      ],
      className: 'Inquisitor Class', quote: 'Surround yourself with the faithful, Stand together, for there is no strength like it.', quoteBy: 'The Scriptures, Book of Missions 71:21',
      intro: [
        'The Deacon is Carthum Conglomerate’s remote-repair frigate, designed to keep pace with fast-moving fleets, including fleets built around the popular Confessor-class Tactical Destroyer.',
        'Carthum engineers miniaturized the powerful remote armor-repair systems of the Guardian logistics cruiser for a frigate hull. Cooperation with researchers from the Lai Dai megacorporation helped the Deacon reach release in nearly record time and under budget. Like other Carthum ships, it follows Amarrian design principles with sturdy armor and weapons, while its electronics and shields are more limited.'
      ],
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% bonus to Remote Armor Repairer amount', '10% reduction in Remote Armor Repairer activation cost']],
        ['Logistics Frigates bonuses (per skill level)', ['5% reduction in Remote Armor Repairer duration and activation cost', '7.5% bonus to armor hitpoints']],
        ['Role Bonus', ['50% bonus to Remote Armor Repairer optimal range', '600% bonus to Remote Armor Repairer falloff']]
      ],
      requiredSkills: [
        { name: 'Logistics Frigates I', time: '33m' },
        { name: 'Long Range Targeting IV', time: '2d 2h 17m', level: 1 },
        { name: 'CPU Management II', time: '47m', level: 2 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 },
        { name: 'Signature Analysis V', time: '5d 22h 13m', level: 1 },
        { name: 'CPU Management I', time: '8m', level: 2 },
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 }
      ],
      trainingTime: '19d 6h 50m', variations: ['Inquisitor', 'Purifier'],
      masteryTiers: amarrArmorLogisticsMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '2'], ['Low slots', '5'], ['Long axis', '102 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '480.00' }, values: [['Shield capacity', '300 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '55%'], ['Explosive resistance', '75%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '1,041.42' }, values: [['Armor hitpoints', '550 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '44%'], ['Explosive resistance', '60%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '675.0 GJ'], ['Capacitor recharge time', '5m 37s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.91 s' }, values: [['Maximum velocity', '405 m/sec'], ['Mass', '1,630,000 kg'], ['Inertia modifier', '3.5 x'], ['Ansiblex activation cost', '9000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '45.00 km'], ['Max locked targets', '8'], ['Signature radius', '34 m'], ['Scan resolution', '920 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 15 points']] },
        { group: 'Drones', values: [['Drone capacity', '5 m³'], ['Drone bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,700.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '250 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '145.0 tf'], ['Powergrid Output', '57.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '2'], ['Low Power Slots', '5'], ['Small Rig Slots', '2'], ['Drones', '5.0 m³']] }
      ],
      summary: ['The Deacon is a Tech II Amarr logistics frigate specialized in remote armor repair. Its sturdy hull and repair bonuses support fast-moving fleets.'],
      skills: ['Logistics Frigates I', 'Long Range Targeting IV', 'CPU Management II', 'Spaceship Command III', 'Signature Analysis V', 'CPU Management I', 'Amarr Frigate V', 'Spaceship Command I'],
      source: 'EVE Online in-game Deacon information and mastery screenshots. Summary adapted from the EVE University Wiki.'
    }
  },
  {
    id: 'purifier', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/purifier.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Purifier', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Covert Ops', role: '', price: '22,802,289.45 ISK', image: 'assets/ships/amarr_empire/purifier.webp',
    description: 'The Purifier is the Amarr stealth bomber. It specializes in EM torpedoes and bombs and can fit a Covert Ops Cloaking Device.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Armor or Shields')
      ],
      className: 'Inquisitor Class', quote: 'To have faith is to draw power from the unseen.', quoteBy: 'Minister of Internal Order, Sin Callor',
      intro: 'Stealth bombers are covert operations ships engineered to launch torpedoes during surprise attacks against larger vessels. Their missile guidance systems help torpedoes strike faster and from farther away.',
      bonusGroups: [
        ['Covert Ops bonuses (per skill level)', ['5% bonus to EM Bomb damage', '15% bonus to EM Torpedo damage']],
        ['Amarr Frigate bonuses (per skill level)', ['10% bonus to Torpedo flight time', '15% bonus to Torpedo max velocity']],
        ['Role Bonus', ['99.7% reduction in Torpedo Launcher powergrid requirement', '50% reduction in Cloaking Devices CPU requirement', 'No targeting delay after Cloaking Device deactivation', 'Can fit Covert Ops Cloaking Device, Covert Cynosural Field Generator and Bomb Launcher', 'Cloak reactivation delay reduced to 15 seconds']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Covert Ops I', time: '33m' },
        { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 },
        { name: 'CPU Management II', time: '47m', level: 2 },
        { name: 'Power Grid Management II', time: '47m', level: 2 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 }
      ],
      trainingTime: '23d 23h 27m 40s', variations: ['Deacon', 'Inquisitor'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          masteryCertificate('Armor Tanking', tier),
          masteryCertificate('Cloaking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Radar Target Management', tier),
          ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', 'V')] : []),
          masteryCertificate('Stealth Bomber Missiles', tier)
        ]
      })),
      quick: [['High slots', '5'], ['Medium slots', '3'], ['Low slots', '3'], ['Long axis', '122 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '518.52' }, values: [['Shield capacity', '350 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '48%'], ['Explosive resistance', '63%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '997.40' }, values: [['Armor hitpoints', '600 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '34%'], ['Explosive resistance', '40%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '671.64' }, values: [['Structure hitpoints', '450 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '355.0 GJ'], ['Capacitor recharge time', '4m 26s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '9.12 s' }, values: [['Maximum velocity', '300 m/sec'], ['Mass', '1,495,000 kg'], ['Inertia modifier', '4.4 x'], ['Ansiblex activation cost', '11000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '60.00 km'], ['Max locked targets', '6'], ['Signature radius', '40 m'], ['Scan resolution', '450 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 19 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '260 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '305.0 tf'], ['Powergrid Output', '45.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '3'], ['High Power Slots', '5'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Purifier is the Amarr stealth bomber. It specializes in EM torpedoes and bombs and can fit a Covert Ops Cloaking Device.'],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Covert Ops I', 'Electronics Upgrades V', 'CPU Management II', 'Power Grid Management II', 'Spaceship Command III'],
      source: 'EVE Online in-game Purifier screenshots and the CCP Static Data Export. Summary adapted from the EVE University Wiki.'
    }
  },
  {
    id: 'crucifier-navy-issue', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/crucifier_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Crucifier Navy Issue', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '9,015,858.38 ISK', image: 'assets/ships/amarr_empire/crucifier_navy_issue.webp',
    description: 'The Crucifier Navy Issue is a combat-focused Amarr electronic warfare frigate, combining weapon disruption with close-range laser damage.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Drones'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Weapon Disruption')
      ],
      className: 'Crucifier Class', quote: 'Oh Lord, lend us your guidance as you deny them theirs.', quoteBy: 'Amarr pilot’s prayer',
      intro: [
        'As YC117 came to a close, the Imperial Navy found itself facing the most significant series of crises in over seven years. The loss of Empress Jamyl Sarum to the hostile and enigmatic Drifter fleet followed by further Drifter incursions into the Empire left the Navy stretched thin and barely able to keep up with the demands of defending the throne worlds. In response to these challenges, the Empire has turned to their Capsuleer allies for support in their time of need.',
        'The Crucifier Navy Issue is the first Navy vessel to be designed for Capsuleer use first and traditional navy use second. It combines powerful laser systems with overwhelming weapon disruption at close ranges, designed to meet the realities of capsuleer combat in the contested low security regions where the Empire’s borders are in most need of bolstering.'
      ],
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['7.5% bonus to Weapon Disruptor effectiveness', '20% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['−85% penalty to Weapon Disruptor optimal range and falloff', '−85% reduction in Weapon Disruptor activation cost and CPU requirements']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate II' }, { name: 'Spaceship Command I', level: 1 }], variations: ['Crucifier', 'Sentinel'],
      masteryTiers: [
        { tier: 'I', groups: [
          masteryCertificate('Armor Tanking', 'I'),
          masteryCertificate('Core Spaceship Operation', 'I'),
          masteryCertificate('Core Weapon Fitting', 'I'),
          masteryCertificate('Light Drones', 'I'),
          masteryCertificate('Navigation', 'I'),
          masteryCertificate('Radar Target Management', 'I'),
          masteryCertificate('Small Energy Turret', 'I'),
          masteryCertificate('Tackling', 'I'),
          masteryCertificate('Tracking Disruption', 'I')
        ] },
        { tier: 'II', groups: [
          masteryCertificate('Armor Tanking', 'II'),
          masteryCertificate('Core Spaceship Operation', 'II'),
          masteryCertificate('Core Weapon Fitting', 'II'),
          masteryCertificate('Light Drones', 'II'),
          masteryCertificate('Navigation', 'II'),
          masteryCertificate('Radar Target Management', 'II'),
          masteryCertificate('Small Energy Turret', 'II'),
          masteryCertificate('Tackling', 'II'),
          masteryCertificate('Tracking Disruption', 'II')
        ] },
        { tier: 'III', groups: [
          masteryCertificate('Armor Tanking', 'III'),
          masteryCertificate('Core Spaceship Operation', 'III'),
          masteryCertificate('Core Weapon Fitting', 'III'),
          masteryCertificate('Light Drones', 'III'),
          masteryCertificate('Navigation', 'III'),
          masteryCertificate('Radar Target Management', 'III'),
          masteryCertificate('Small Energy Turret', 'III'),
          masteryCertificate('Tackling', 'III'),
          masteryCertificate('Tracking Disruption', 'III')
        ] },
        { tier: 'IV', groups: [
          masteryCertificate('Armor Tanking', 'IV'),
          masteryCertificate('Core Spaceship Operation', 'IV'),
          masteryCertificate('Core Weapon Fitting', 'IV'),
          masteryCertificate('Light Drones', 'IV'),
          masteryCertificate('Navigation', 'IV'),
          masteryCertificate('Radar Target Management', 'IV'),
          masteryCertificate('Small Energy Turret', 'IV'),
          masteryCertificate('Tackling', 'IV'),
          masteryCertificate('Tracking Disruption', 'IV')
        ] },
        { tier: 'V', groups: [
          masteryCertificate('Armor Tanking', 'V'),
          masteryCertificate('Core Spaceship Operation', 'V'),
          masteryCertificate('Core Weapon Fitting', 'V'),
          masteryCertificate('Light Drones', 'V'),
          masteryCertificate('Navigation', 'V'),
          masteryCertificate('Radar Target Management', 'V'),
          masteryCertificate('Shield Reinforcement', 'V'),
          masteryCertificate('Small Energy Turret', 'V'),
          masteryCertificate('Tackling', 'V'),
          masteryCertificate('Tracking Disruption', 'V')
        ] }
      ],
      quick: [['High slots', '3'], ['Medium slots', '4'], ['Low slots', '3'], ['Long axis', '93 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '517.24' }, values: [['Shield capacity', '375 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '1,037.04' }, values: [['Armor hitpoints', '700 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '783.58' }, values: [['Structure hitpoints', '525 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '500.0 GJ'], ['Capacitor recharge time', '4m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.94 s' }, values: [['Maximum velocity', '340 m/sec'], ['Mass', '1,064,000 kg'], ['Inertia modifier', '3.35 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '64.00 km'], ['Max locked targets', '5'], ['Signature radius', '38 m'], ['Scan resolution', '640 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 14 points']] },
        { group: 'Drones', values: [['Drone capacity', '20 m³'], ['Drone bandwidth', '10 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '165 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '160.0 tf'], ['Powergrid Output', '42.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '3'], ['Drones', '20.0 m³']] }
      ],
      summary: [
        'The Crucifier Navy Issue is a heavier, combat-oriented Amarr electronic warfare frigate designed for close-range engagements. It combines weapon disruption with small energy turrets, and has enough fitting resources and mid slots for a scrambler and webifier.',
        'Its disruptors have sharply reduced range, and fitting tackle leaves room for only one disruptor. It can work as a second tackler against larger targets, while the Tech I Crucifier or Sentinel may be a better choice for other roles.'
      ],
      skills: ['Amarr Frigate II', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Crucifier Navy Issue article.'
    }
  },
  {
    id: 'sentinel', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/sentinel.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Sentinel', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Electronic Attack Ships', role: '', price: '14,893,542.71 ISK', image: 'assets/ships/amarr_empire/sentinel.webp',
    description: 'The Sentinel is a mobile Amarr electronic attack frigate that uses energy neutralizers, weapon disruption, and drones to control opponents.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Weapon Disruption'),
        shipCharacteristic('Energy Destabilization')
      ],
      className: 'Crucifier Class', quote: 'Reclaim that which I have given.', quoteBy: 'The Scriptures, Book of Reclaiming 22:13',
      intro: 'Electronic attack ships are mobile, resilient electronic warfare platforms. Although well suited to a variety of situations, they really come into their own in skirmish and fleet encounters, particularly against larger ships. For anyone wanting to decentralize their fleet’s electronic countermeasure capabilities and make them immeasurably harder to counter, few things will serve better than a squadron or two of these little vessels.',
      bonusGroups: [
        ['Electronic Attack Ships bonuses (per skill level)', ['80% bonus to Energy Nosferatu and Energy Neutralizer optimal range', '40% bonus to Energy Nosferatu and Energy Neutralizer falloff range', '5% reduction in ship capacitor recharge time']],
        ['Amarr Frigate bonuses (per skill level)', ['20% bonus to Energy Nosferatu and Energy Neutralizer drain amount', '7.5% bonus to Weapon Disruptor effectiveness']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Electronic Attack Ships I' },
        { name: 'Long Range Targeting V', level: 1 },
        { name: 'CPU Management II', level: 2 },
        { name: 'Spaceship Command III', level: 1 }
      ],
      variations: ['Crucifier', 'Crucifier Navy Issue'],
      masteryTiers: amarrElectronicAttackShipMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '4'], ['Low slots', '3'], ['Long axis', '93 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '480.00' }, values: [['Shield capacity', '300 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '55%'], ['Explosive resistance', '75%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '804.73' }, values: [['Armor hitpoints', '425 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '44%'], ['Explosive resistance', '60%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '559.70' }, values: [['Structure hitpoints', '375 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '415.0 GJ'], ['Capacitor recharge time', '3m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.21 s' }, values: [['Maximum velocity', '340 m/sec'], ['Mass', '1,223,200 kg'], ['Inertia modifier', '4.25 x'], ['Ansiblex activation cost', '9000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '64.00 km'], ['Max locked targets', '7'], ['Signature radius', '41 m'], ['Scan resolution', '575 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 21 points']] },
        { group: 'Drones', values: [['Drone capacity', '60 m³'], ['Drone bandwidth', '20 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '165 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '195.0 tf'], ['Powergrid Output', '40.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '3'], ['Small Rig Slots', '2'], ['Drones', '60.0 m³']] }
      ],
      summary: [
        'The Sentinel is a mobile platform for capacitor warfare and weapon disruption, backed by a large drone bay for a frigate. Its energy neutralizer and Nosferatu bonuses extend their reach and strength, while its capacitor recharge bonus supports that role.',
        'It can hunt small ships alone or strengthen a small gang by shutting down capacitor-dependent opponents. It lacks the stealth of the Curse and Pilgrim, and the Crucifier is a better choice when weapon disruption is the main goal.'
      ],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Electronic Attack Ships I', 'Spaceship Command III', 'Long Range Targeting V', 'CPU Management II'],
      source: 'Adapted from the EVE University Wiki Sentinel article.'
    }
  },
  {
    id: 'vengeance', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/vengeance.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Vengeance', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Assault Frigates', role: '', price: '22,569,269.39 ISK', image: 'assets/ships/amarr_empire/vengeance.webp',
    description: 'The Vengeance is the tank-focused Amarr assault frigate. Its armor and missile bonuses support close-range brawling and heavy tackle.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Armor')
      ],
      className: 'Punisher Class', quote: 'Faith is our fire, and none may stand against it.', quoteBy: 'King Farokh Khanid III',
      intro: "The Vengeance represents the latest in the Kingdom's ongoing mission to wed Amarr and Caldari tech, molding the two into new and exciting forms. Sporting a Caldari ship's launcher hardpoints as well as an Amarr ship's armor systems, this relentless slugger is perfect for when you need to get up close and personal.",
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['4% bonus to all armor resistances', '3% bonus to ship armor hitpoints']],
        ['Amarr Frigate bonuses (per skill level)', ['7.5% bonus to Light Missile and Rocket damage', '5% bonus to Light Missile and Rocket Launcher rate of fire']],
        ['Role Bonus', ['50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Assault Frigates I', time: '33m' },
        { name: 'Mechanics V', time: '5d 22h 13m', level: 1 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 },
        { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }
      ],
      trainingTime: '23d 21h 53m 20s', variations: ['Retribution', 'Punisher'],
      masteryTiers: amarrMissileFrigateMasteryTiers,
      quick: [['High slots', '5'], ['Medium slots', '3'], ['Low slots', '4'], ['Long axis', '66 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '834.16' }, values: [['Shield capacity', '464 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '88%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '2,355.94' }, values: [['Armor hitpoints', '1,016 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '63%'], ['Explosive resistance', '80%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '840.30' }, values: [['Structure hitpoints', '563 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '487.5 GJ'], ['Capacitor recharge time', '2m 20s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.19 s' }, values: [['Maximum velocity', '295 m/sec'], ['Mass', '1,046,700 kg'], ['Inertia modifier', '4.264 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '38.00 km'], ['Max locked targets', '5'], ['Signature radius', '37 m'], ['Scan resolution', '655 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 14 points']] },
        { group: 'Inventory', values: [['Volume', '28,600.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '210 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '170.0 tf'], ['Powergrid Output', '46.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '4'], ['High Power Slots', '5'], ['Medium Power Slots', '3'], ['Low Power Slots', '4'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Vengeance is the tank-focused Amarr assault frigate. Its armor and missile bonuses support close-range brawling and heavy tackle.'],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Assault Frigates I', 'Mechanics V', 'Spaceship Command III', 'Power Grid Management V'],
      source: 'Adapted from the EVE University Wiki Vengeance article.'
    }
  },
  {
    id: 'retribution', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/retribution.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Retribution', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Assault Frigates', role: '', price: '24,182,017.80 ISK', image: 'assets/ships/amarr_empire/retribution.webp',
    description: 'The Retribution is the Amarr laser assault frigate. Its turret damage and range bonuses combine with a strong tank, making it a hard-hitting and durable combat ship.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Punisher Class', quote: 'Face the enemy as a solid wall. For faith is your armor.', quoteBy: 'The Scriptures, Amarr Askura 10:3',
      intro: "The Retribution is an homage to the glory days of the Empire, informed by classical Amarrian design philosophy: if it's strong, sturdy and packs a punch, it's ready for action. What this powerhouse lacks in speed and maneuverability it more than makes up for with its wide range of firepower possibilities and superb defensive ability.",
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['10% bonus to Small Energy Turret optimal range', '5% bonus to Small Energy Turret damage']],
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '5% bonus to Small Energy Turret rate of fire']],
        ['Role Bonus', ['50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Assault Frigates I', time: '33m' },
        { name: 'Mechanics V', time: '5d 22h 13m', level: 1 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 },
        { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }
      ],
      trainingTime: '23d 21h 53m 20s', variations: ['Vengeance', 'Punisher'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '5'], ['Medium slots', '2'], ['Low slots', '5'], ['Long axis', '66 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '568.09' }, values: [['Shield capacity', '316 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '88%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '2,826.67' }, values: [['Armor hitpoints', '1,219 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '63%'], ['Explosive resistance', '80%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,520.90' }, values: [['Structure hitpoints', '1,019 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '568.8 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.03 s' }, values: [['Maximum velocity', '275 m/sec'], ['Mass', '1,053,900 kg'], ['Inertia modifier', '4.128 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '5'], ['Signature radius', '35 m'], ['Scan resolution', '650 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 12 points']] },
        { group: 'Inventory', values: [['Volume', '28,600.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '135 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '140.0 tf'], ['Powergrid Output', '62.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '4'], ['Launcher Hardpoints', '0'], ['High Power Slots', '5'], ['Medium Power Slots', '2'], ['Low Power Slots', '5'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Retribution is the Amarr laser assault frigate. Its turret damage and range bonuses combine with a strong tank, making it a hard-hitting and durable combat ship.'],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Assault Frigates I', 'Mechanics V', 'Spaceship Command III', 'Power Grid Management V'],
      source: 'Adapted from the EVE University Wiki Retribution article.'
    }
  },
  {
    id: 'anathema', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/anathema.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Anathema', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Covert Ops', role: '', price: '22,826,395.85 ISK', image: 'assets/ships/amarr_empire/anathema.webp',
    description: 'The Anathema is the Amarr Covert Ops frigate. It combines scanning and analyzer bonuses with covert travel, and has a strong capacitor for its class.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Exploration'),
        shipCharacteristic('Armor or Shields')
      ],
      className: 'Magnate Class', quote: 'Glory wins hearts, but silence wins wars.', quoteBy: 'King Khanid II',
      intro: 'Designed for commando and espionage operation, its main strength is the ability to travel unseen through enemy territory and to avoid unfavorable encounters.',
      bonusGroups: [
        ['Covert Ops bonuses (per skill level)', ['20% reduction in Cloaking Devices CPU requirement', '10% bonus to Core and Combat Scanner Probe strength', '10% reduction in time required for Survey Probe scans']],
        ['Amarr Frigate bonuses (per skill level)', ['5% reduction to Core and Combat Scanner Probe deviation', '15% reduction in warp drive capacitor need']],
        ['Role Bonus', ['+10 bonus to Relic and Data Analyzer virus strength', 'Can fit Covert Ops Cloaking Device and Covert Cynosural Field Generator', 'Cloak reactivation delay reduced to 5 seconds', '60% bonus to warp speed and warp acceleration']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Covert Ops I', time: '33m' },
        { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 },
        { name: 'CPU Management II', time: '47m', level: 2 },
        { name: 'Power Grid Management II', time: '47m', level: 2 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 }
      ],
      trainingTime: '23d 23h 27m 40s', variations: ['Gold Magnate', 'Silver Magnate', 'Magnate', 'Magnate Navy Issue'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          masteryCertificate('Armor Tanking', tier),
          masteryCertificate('Cloaking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Radar Target Management', tier),
          masteryCertificate('Scanning', tier),
          ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', 'V')] : [])
        ]
      })),
      quick: [['High slots', '3'], ['Medium slots', '4'], ['Low slots', '4'], ['Long axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '602.86' }, values: [['Shield capacity', '422 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '60%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '812.31' }, values: [['Armor hitpoints', '528 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '30%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '629.85' }, values: [['Structure hitpoints', '422 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '250.0 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.78 s' }, values: [['Maximum velocity', '282 m/sec'], ['Mass', '1,147,000 kg'], ['Inertia modifier', '4.89 x'], ['Ansiblex activation cost', '5000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '42.50 km'], ['Max locked targets', '6'], ['Signature radius', '47 m'], ['Scan resolution', '435 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 22 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '190 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '280.0 tf'], ['Powergrid Output', '20.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '2'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '4'], ['Small Rig Slots', '2']] }
      ],
      summary: [
        'The Anathema is the Amarr Covert Ops frigate. It combines scanning and analyzer bonuses with covert travel, and has a strong capacitor for its class.',
        'Khanid Innovation adapted the hull using technology acquired after the Crielere Project fell apart, including a working Buzzard Compact and researchers from Project Mirage. The result brought those advances into Khanid ship design.'
      ],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Covert Ops I', 'Electronics Upgrades V', 'CPU Management II', 'Power Grid Management II', 'Spaceship Command III'],
      source: 'Adapted from the EVE University Wiki Anathema article.'
    }
  },
  {
    id: 'magnate-navy-issue', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/magnate_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Magnate Navy Issue', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '9,754,889.08 ISK', image: 'assets/ships/amarr_empire/magnate_navy_issue.webp',
    description: 'The Magnate Navy Issue is an Imperial Navy exploration frigate with probe-strength and analyzer bonuses, backed by improved energy turret damage.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Exploration'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Magnate Class', quote: 'Faith compels us not just to conquer the stars, but to understand them.', quoteBy: 'Minister of Assessment Uadelah Hadizes',
      intro: [
        "The Magnate's history as a pet project of imperial engineers affected by the fashions and foibles of Amarr nobles has been brought under control by a rejuvenated Ministry of War and an Imperial Navy with very definite opinions as to the requirements for a naval scout and exploration frigate.",
        'To that end, dedicated processing capacity for scan probe launchers has been included together with improved energy weapon systems. The Imperial Navy has no interest in salvaging until it has swept the enemy from space and has happily sacrificed specialized salvaging systems.'
      ],
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '20% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['99% reduction in Scan Probe Launcher CPU requirement', '+5 bonus to Relic and Data Analyzer virus strength']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '1h 42m 40s', variations: ['Magnate', 'Anathema', 'Gold Magnate', 'Silver Magnate'],
      masteryTiers: magnateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '3'], ['Low slots', '5'], ['Long axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '551.72' }, values: [['Shield capacity', '400 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '1,037.04' }, values: [['Armor hitpoints', '700 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '500.0 GJ'], ['Capacitor recharge time', '4m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.65 s' }, values: [['Maximum velocity', '350 m/sec'], ['Mass', '1,072,000 kg'], ['Inertia modifier', '3.8 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '34.00 km'], ['Max locked targets', '4'], ['Signature radius', '39 m'], ['Scan resolution', '445 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 11 points']] },
        { group: 'Inventory', values: [['Volume', '22,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '400 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '195.0 tf'], ['Powergrid Output', '49.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '5'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Magnate Navy Issue is an Imperial Navy exploration frigate with probe-strength and analyzer bonuses, backed by improved energy turret damage.'],
      skills: ['Amarr Frigate II', 'Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Magnate Navy Issue article.'
    }
  },
  {
    id: 'gold-magnate', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/gold_magnate.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Gold Magnate', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Special Edition Frigates', role: '', price: '', image: 'assets/ships/amarr_empire/gold_magnate.webp',
    description: 'The Gold Magnate is a rare championship prize frigate with heavy armor, high speed, and strong energy turret bonuses.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Magnate Class', quote: 'Masks of gold and silver to protect people from being struck dead by their angelic beauty.', quoteBy: 'The Scriptures, Verse 11, Chapter I of the Epitoth',
      intro: [
        'The Gold Magnate is both a masterfully designed frigate and an elaborate work of art. The Magnate class had been a project of a small group of royal ship engineers for more than a decade, and the Gold Magnate’s YC105 Amarr Championship prize marked the culmination of years of costly research. The first hull went to Ecliptical, champion of Doriam Kor-Azor. It was later sold to Tyrrax Thorrk and destroyed by Lord Zap, DrStrangelove, Motaka, and Omniwar of the m0o corporation.',
        'The production of four more Gold Magnates for the YC117–YC118 Amarr Succession Championship brought the storied ship back to the attention of collectors and elite capsuleers.'
      ],
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '25% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['50% bonus to Small Energy Turret optimal range', '20% bonus to all Armor Resistances']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '25m 0s', variations: ['Anathema', 'Magnate', 'Magnate Navy Issue', 'Silver Magnate'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '4'], ['Low slots', '6'], ['Long axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '689.66' }, values: [['Shield capacity', '500 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '2,592.59' }, values: [['Armor hitpoints', '1,750 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,492.54' }, values: [['Structure hitpoints', '1,000 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '1,275.0 GJ'], ['Capacitor recharge time', '7m 5s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.57 s' }, values: [['Maximum velocity', '500 m/sec'], ['Mass', '1,500,000 kg'], ['Inertia modifier', '2.2 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '45.00 km'], ['Max locked targets', '6'], ['Signature radius', '30 m'], ['Scan resolution', '725 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 15 points']] },
        { group: 'Inventory', values: [['Volume', '22,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '300 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '225.0 tf'], ['Powergrid Output', '65.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '6'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Gold Magnate is a rare championship prize frigate with heavy armor, high speed, and strong energy turret bonuses.'],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'EVE Online in-game Gold Magnate information and mastery screenshots.'
    }
  },
  {
    id: 'silver-magnate', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/silver_magnate.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Silver Magnate', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Special Edition Frigates', role: '', price: '', image: 'assets/ships/amarr_empire/silver_magnate.webp',
    description: 'The Silver Magnate is a rare championship prize frigate with bonuses to energy turret damage and range, and to armor resistances.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Magnate Class', quote: 'Masks of gold and silver to protect people from being struck dead by their angelic beauty.', quoteBy: 'The Scriptures, Verse 11, Chapter I of the Epitoth',
      intro: 'The Silver Magnate is a luxury frigate and one of the results of a decade-long project by a small, elite group of royal ship engineers. Its design went through several stages, each setting a new standard for frigates. The Silver Magnate was offered as a prize in the Amarr Championships in YC105 and YC118.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% reduction in Small Energy Turret activation cost', '20% bonus to Small Energy Turret damage']],
        ['Role Bonus', ['50% bonus to Small Energy Turret optimal range', '20% bonus to all Armor Resistances']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '25m 0s', variations: ['Anathema', 'Gold Magnate', 'Magnate', 'Magnate Navy Issue'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '4'], ['Low slots', '5'], ['Long axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '551.72' }, values: [['Shield capacity', '400 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '2,074.07' }, values: [['Armor hitpoints', '1,400 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,194.03' }, values: [['Structure hitpoints', '800 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '900.0 GJ'], ['Capacitor recharge time', '5m']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.57 s' }, values: [['Maximum velocity', '450 m/sec'], ['Mass', '1,500,000 kg'], ['Inertia modifier', '2.2 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '6'], ['Signature radius', '30 m'], ['Scan resolution', '700 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 13 points']] },
        { group: 'Inventory', values: [['Volume', '22,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '250 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '200.0 tf'], ['Powergrid Output', '60.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '5'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Silver Magnate is a rare championship prize frigate with bonuses to energy turret damage and range, and to armor resistances.'],
      skills: ['Amarr Frigate I', 'Spaceship Command I'],
      source: 'EVE Online in-game Silver Magnate information and mastery screenshots.'
    }
  },
  {
    id: 'imperial-navy-slicer', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/imperial_navy_slicer.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Imperial Navy Slicer', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Navy Faction Frigates', role: '', price: '8,748,810.64 ISK', image: 'assets/ships/amarr_empire/imperial_navy_slicer.webp',
    description: 'The Imperial Navy Slicer is a fast Amarr Navy frigate with bonuses to small energy turret damage and optimal range.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor')
      ],
      className: 'Imperial Navy Slicer Class', quote: 'None are beyond the reach of divine judgement.', quoteBy: 'Captain Marshal Sirdan xer Qosh',
      intro: 'The Slicer is the Imperial Navy’s pride and joy, and one of its biggest weapons in the continual fight against Matari insurgents. Boasting tremendous range and versatility in equipment fittings, a great deal of armor strength and a powerful capacitor, the skilled Slicer pilot is able to take out most frigates with ease.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['10% bonus to Small Energy Turret optimal range', '25% bonus to Small Energy Turret damage']]
      ],
      requiredSkills: [{ name: 'Amarr Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '1h 42m 40s', variations: ['None'],
      masteryTiers: amarrLaserFrigateMasteryTiers,
      quick: [['High slots', '3'], ['Medium slots', '2'], ['Low slots', '5'], ['Long axis', '61 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '758.62' }, values: [['Shield capacity', '550 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '1,074.07' }, values: [['Armor hitpoints', '725 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '895.52' }, values: [['Structure hitpoints', '600 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '500.0 GJ'], ['Capacitor recharge time', '4m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.59 s' }, values: [['Maximum velocity', '350 m/sec'], ['Mass', '1,003,000 kg'], ['Inertia modifier', '3.3 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '5'], ['Signature radius', '38 m'], ['Scan resolution', '675 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 11 points']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '130 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '125.0 tf'], ['Powergrid Output', '50.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '2'], ['Low Power Slots', '5'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Imperial Navy Slicer is a fast Amarr Navy frigate with bonuses to small energy turret damage and optimal range.'],
      skills: ['Amarr Frigate II', 'Spaceship Command I'],
      source: 'EVE Online in-game Imperial Navy Slicer information and mastery screenshots.'
    }
  },
  {
    id: 'malice', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/malice.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Malice', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Special Edition Assault Frigates', role: '', price: '', image: 'assets/ships/amarr_empire/malice.webp',
    description: 'The Malice is a special edition Amarr assault frigate with bonuses to energy destabilization, small energy turrets, and armor resistances.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Energy Destabilization')
      ],
      className: 'Malice Class', quote: 'Great misery follows those who heed what only the weak have heard.', quoteBy: 'The Scriptures, Book of Trials 2:13–2:21',
      intro: 'The Malice is an assault frigate commissioned exclusively as a prize for the ninth Alliance Tournament. Its plated carapace uses custom metal alloys, making it one of the costliest ships in its class. Its strong weapons, heavy armor, large capacitor, and energy destabilization systems make it a formidable opponent.',
      bonusGroups: [
        ['Amarr Frigate bonuses (per skill level)', ['4% bonus to all armor resistances', '20% bonus to Energy Nosferatu and Energy Neutralizer drain amount', '20% bonus to Energy Nosferatu and Energy Neutralizer optimal range', '10% bonus to Energy Nosferatu and Energy Neutralizer falloff range']],
        ['Role Bonus', ['100% bonus to Small Energy Turret damage', '50% bonus to Small Energy Turret optimal range', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Assault Frigates I', time: '33m' },
        { name: 'Mechanics V', time: '5d 22h 13m', level: 1 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 },
        { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }
      ],
      trainingTime: '23d 21h 53m 20s', variations: ['None'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          masteryCertificate('Armor Tanking', tier),
          masteryCertificate('Capacitor Emission', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Light Drones', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Radar Target Management', tier),
          ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
          masteryCertificate('Small Energy Turret', tier),
          masteryCertificate('Tackling', tier)
        ]
      })),
      quick: [['High slots', '5'], ['Medium slots', '3'], ['Low slots', '3'], ['Long axis', '66 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '710.11' }, values: [['Shield capacity', '395 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '88%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '3,543.19' }, values: [['Armor hitpoints', '1,528 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '63%'], ['Explosive resistance', '80%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,900.00' }, values: [['Structure hitpoints', '1,273 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '612.0 GJ'], ['Capacitor recharge time', '2m 30s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.28 s' }, values: [['Maximum velocity', '295 m/sec'], ['Mass', '1,271,000 kg'], ['Inertia modifier', '2.43 x'], ['Ansiblex activation cost', '7000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '6'], ['Signature radius', '40 m'], ['Scan resolution', '650 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 12 points']] },
        { group: 'Inventory', values: [['Volume', '28,600.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '210 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '178.0 tf'], ['Powergrid Output', '77.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '5'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '2']] }
      ],
      summary: ['The Malice was commissioned as a prize for Alliance Tournament IX.'],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Assault Frigates I', 'Mechanics V', 'Spaceship Command III', 'Power Grid Management V'],
      source: 'Ship information, attributes, fitting, and mastery groups checked against EVE Online in-game Malice screenshots.'
    }
  },
  {
    id: 'herald', catalogIcon: 'assets/ships/ship_catalog/amarr_empire/herald.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Herald', faction: 'Amarr Empire', class: 'Frigate', subgroup: 'Special Edition Electronic Attack Ships', role: '', price: '', image: 'assets/ships/amarr_empire/herald.webp',
    description: 'The Herald is a special edition Amarr electronic attack frigate with bonuses to weapon disruption, small energy turrets, and armor resistances.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Weapon Disruption')
      ],
      className: 'Herald Class', quote: 'His Justice is Swift and Decisive. His Tolerance is Limited.', quoteBy: 'The Scriptures, Book I, The Code of Demeanor',
      intro: [
        'For more than a thousand years, Sani Sabik culture honored and deified savants. In recent times, that practice has receded as the Blood Raiders turned their attention to acquiring, examining, and manipulating blood.',
        'The remaining echoes of savant worship are seen in the reverence shown to Omir Sarikusa and in the broader Sani Sabik belief that each of them has benefited from blood rituals and become a savant of New Eden.'
      ],
      bonusGroups: [
        ['Assault Frigates bonuses (per skill level)', ['20% bonus to Small Energy Turret optimal range', '40% bonus to Small Energy Turret damage', '4% bonus to all armor resistances']],
        ['Electronic Attack Ships bonuses (per skill level)', ['5% reduction in ship capacitor recharge time']],
        ['Amarr Frigate bonuses (per skill level)', ['12.5% bonus to Weapon Disruptor effectiveness', '5% bonus to Small Energy Turret rate of fire']],
        ['Role Bonus', ['50% increase in capacitor warfare resistance', '50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls']]
      ],
      requiredSkills: [
        { name: 'Amarr Frigate V', time: '11d 20h 26m' },
        { name: 'Spaceship Command I', time: '8m', level: 1 },
        { name: 'Electronic Attack Ships I', time: '33m' },
        { name: 'Long Range Targeting V', time: '11d 20h 26m', level: 1 },
        { name: 'CPU Management II', time: '47m', level: 2 },
        { name: 'Spaceship Command III', time: '4h 26m', level: 1 }
      ],
      variations: ['None'],
      masteryTiers: amarrElectronicAttackShipMasteryTiers,
      quick: [['High slots', '2'], ['Medium slots', '5'], ['Low slots', '5'], ['Long axis', '93 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '1,193.71' }, values: [['Shield capacity', '664 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '70%'], ['Explosive resistance', '88%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '3,100.29' }, values: [['Armor hitpoints', '1,337 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '63%'], ['Explosive resistance', '80%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '1,641.79' }, values: [['Structure hitpoints', '1,100 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '675.0 GJ'], ['Capacitor recharge time', '3m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.62 s' }, values: [['Maximum velocity', '420 m/sec'], ['Mass', '1,010,100 kg'], ['Inertia modifier', '3.3 x'], ['Ansiblex activation cost', '9000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '69.00 km'], ['Max locked targets', '7'], ['Signature radius', '35 m'], ['Scan resolution', '650 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 21 points']] },
        { group: 'Drones', values: [['Drone Capacity', '60 m³'], ['Drone Bandwidth', '20 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '165 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '50%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '222.0 tf'], ['Powergrid Output', '69.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '2'], ['Medium Power Slots', '5'], ['Low Power Slots', '5'], ['Small Rig Slots', '2']] }
      ],
      summary: [
        'The Herald and Penitence were prize ships for Alliance Tournament XXII, with 280 hulls awarded in total and 140 of each.',
        'Based on the Sentinel, the Herald combines electronic-attack technology with systems used by the Retribution and Vengeance. Its tracking and guidance disruption are exceptionally strong, and its eight effective turrets let it fight at extended range while disrupting opponents.'
      ],
      skills: ['Amarr Frigate V', 'Spaceship Command I', 'Electronic Attack Ships I', 'Long Range Targeting V', 'CPU Management II', 'Spaceship Command III'],
      source: 'Ship information, attributes, fitting, and mastery requirements checked against EVE Online in-game Herald screenshots.'
    }
  }
);
