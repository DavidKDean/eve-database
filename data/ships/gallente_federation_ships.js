// Gallente Federation ship records. Keep this file offline and self-contained.
const gallenteArmorLogisticsMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    masteryCertificate('Armor Tanking', tier),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Magnetometric Target Management', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Remote Armor Repairer', tier),
    ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : [])
  ]
}));

function gallenteHybridMasteryTiers(includeDrones) {
  return ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
    tier,
    groups: [
      'Armor Tanking', 'Core Spaceship Operation', 'Core Weapon Fitting',
      ...(includeDrones ? ['Light Drones'] : []),
      'Magnetometric Target Management', 'Navigation',
      ...(tier === 'V' ? ['Shield Reinforcement'] : []),
      'Small Hybrid Turret', 'Tackling'
    ].map(name => masteryCertificate(name, tier))
  }));
}

function gallenteCovertMasteryTiers(isBomber) {
  return ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
    tier,
    groups: [
      'Armor Tanking', 'Cloaking', 'Core Spaceship Operation',
      ...(isBomber ? ['Core Weapon Fitting'] : []),
      'Magnetometric Target Management', 'Navigation',
      ...(!isBomber ? ['Scanning'] : []),
      ...(tier === 'V' ? ['Shield Reinforcement'] : []),
      ...(isBomber ? ['Stealth Bomber Missiles'] : [])
    ].map(name => masteryCertificate(name, tier))
  }));
}

window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'exequror',
    name: 'Exequror',
    page: {
      quote: 'Cooperation is the first step on the road to victory.',
      quoteBy: 'Grand Admiral Anteson Ranchel'
    }
  },
  {
    id: 'opux-luxury-yacht',
    name: 'Opux Luxury Yacht',
    faction: 'Gallente Federation',
    class: 'Special Edition Yachts',
    image: 'assets/ships/gallente_federation/opux_luxury_yacht.webp',
    catalogIcon: 'assets/ships/ship_catalog/gallente_federation/opux_luxury_yacht.webp',
    page: {
      quote: 'The freedom of true luxury.',
      quoteBy: 'Egonics marketing department',
      characteristics: [shipCharacteristic('Medium'), shipCharacteristic('Armor')],
      noMasteryRequirements: true,
      quick: [['Long Axis', '517 m']],
      source: 'Quote, characteristics, length, flight requirements, and empty mastery tiers checked against the in-game screenshot.'
    }
  },
  {
    id: 'atron', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/atron.webp', name: 'Atron', faction: 'Gallente Federation', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '', image: 'assets/ships/gallente_federation/atron.webp',
    description: 'The Atron is a fast Gallente attack frigate with hybrid turret and propulsion jamming bonuses.', fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Atron Class', quote: "A brawler that doesn't pull any punches.", quoteBy: 'Roden marketing division',
      intro: 'An advanced power conduit gives the compact Atron a sturdy design, though it leaves little room for cargo. The hull can harvest ore effectively, but it is primarily a combat frigate.',
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Attack'), shipCharacteristic('Combat'), shipCharacteristic('Hybrid Turrets'), shipCharacteristic('Armor')],
      bonusGroups: [
        ['Gallente Frigate bonuses (per skill level)', ['10% bonus to Small Hybrid Turret falloff', '5% bonus to Small Hybrid Turret damage']],
        ['Role Bonus', ['80% reduction in Propulsion Jamming systems activation cost']]
      ],
      requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '25m 0s', variations: ['Taranis', 'Ares'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          masteryCertificate('Armor Tanking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Magnetometric Target Management', tier),
          masteryCertificate('Navigation', tier),
          ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
          masteryCertificate('Small Hybrid Turret', tier),
          masteryCertificate('Tackling', tier)
        ]
      })),
      quick: [['High Power Slots', '4'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Long Axis', '63 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '413.79' }, values: [['Shield capacity', '300 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '518.52' }, values: [['Armor hitpoints', '350 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '35%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '597.01' }, values: [['Structure hitpoints', '400 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '330.0 GJ'], ['Capacitor recharge time', '2m 45s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.08 s' }, values: [['Maximum velocity', '420 m/sec'], ['Mass', '1,050,000 kg'], ['Inertia modifier', '2.8 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '25.00 km'], ['Max locked targets', '4'], ['Signature radius', '35 m'], ['Scan resolution', '900 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Magnetometric 8 points']] },
        { group: 'Inventory', values: [['Volume', '22,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '145 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '147.0 tf'], ['Powergrid Output', '37.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '3'], ['Launcher Hardpoints', '0'], ['High Power Slots', '4'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Atron is a fast Gallente attack frigate. Its hybrid turret bonuses support close combat, while its reduced propulsion jamming cost makes it useful for holding targets.'],
      skills: ['Gallente Frigate I', 'Spaceship Command I'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'navitas', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/navitas.webp', name: 'Navitas', faction: 'Gallente Federation', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '306,267.53 ISK', image: 'assets/ships/gallente_federation/navitas.webp',
    description: 'The Navitas is the Gallente logistics frigate. Its remote armor repair bonuses improve repair amount, activation cost, and range.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Navitas Class',
      quote: 'Support you can rely on.',
      quoteBy: 'Roden marketing division',
      intro: [
        'In YC114, prolonged warfare led the major empires to seek more support and logistics capability from their fleets. The Gallente Federation responded by redesigning and redeploying the Navitas.',
        'Independent miners, new traders, and scavengers had relied on the original hull. The redesign traded its long-range scanners and sturdy outer shell for remote armor repair equipment.'
      ],
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Support'), shipCharacteristic('Armor')],
      bonusGroups: [
        ['Gallente Frigate bonuses (per skill level)', ['10% bonus to Remote Armor Repairer amount', '10% reduction in Remote Armor Repairer activation cost']],
        ['Role Bonus', ['50% bonus to Remote Armor Repairer optimal range', '600% bonus to Remote Armor Repairer falloff']]
      ],
      requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '25m 0s',
      variations: ['Thalia'],
      masteryTiers: gallenteArmorLogisticsMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Long Axis', '90 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '344.83' }, values: [['Shield capacity', '250 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '592.59' }, values: [['Armor hitpoints', '400 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '35%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '500.00' }, values: [['Structure hitpoints', '335 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '595.0 GJ'], ['Capacitor recharge time', '4m 57s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.54 s' }, values: [['Maximum velocity', '410 m/sec'], ['Mass', '1,450,000 kg'], ['Inertia modifier', '3.75 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '38.00 km'], ['Max locked targets', '7'], ['Signature radius', '36 m'], ['Scan resolution', '875 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Magnetometric 11 points']] },
        { group: 'Drones', values: [['Drone Capacity', '5 m³'], ['Drone Bandwidth', '5 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '10,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '280 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '145.0 tf'], ['Powergrid Output', '49.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '3']] }
      ],
      summary: [
        'The Navitas is Gallente’s logistics frigate, repairing fleetmates with remote armor repairers. Its bonuses improve repair amount, activation cost, and range, making small repairers practical and introducing new pilots to logistics.',
        'It can support frigate and destroyer groups as well as train pilots toward larger logistics ships. Keeping its capacitor stable is a central fitting challenge because remote repairs consume substantial energy; it also needs a microwarpdrive to stay with a fast fleet.'
      ],
      skills: ['Gallente Frigate I', 'Spaceship Command I'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  {
    id: 'tristan', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/tristan.webp', name: 'Tristan', faction: 'Gallente Federation', class: 'Frigate', subgroup: 'Tech 1 Frigates', role: '', price: '519,961.66 ISK', image: 'assets/ships/gallente_federation/tristan.webp',
    description: 'The Tristan is a Gallente combat frigate with bonuses to drone hitpoints and tracking and to small hybrid turret tracking.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Tristan Class',
      quote: "When you need a helping hand, they'll lend you an iron grip.",
      quoteBy: 'Old Man Darieux',
      intro: 'Known as “The Fat Man,” the agile Tristan flies escort missions and short-range patrols for the Federation. It has long been popular in Gallente space for its versatility, and its combat power helps justify a relatively high price for a frigate.',
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Hybrid Turrets'), shipCharacteristic('Drones'), shipCharacteristic('Armor or Shields')],
      bonusGroups: [
        ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Small Hybrid Turret tracking speed', '10% bonus to Drone hitpoints and tracking speed']]
      ],
      requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }],
      trainingTime: '25m 0s',
      variations: ['Nemesis'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          masteryCertificate('Armor Tanking', tier),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Light Drones', tier),
          masteryCertificate('Magnetometric Target Management', tier),
          masteryCertificate('Navigation', tier),
          ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : []),
          masteryCertificate('Small Hybrid Turret', tier),
          masteryCertificate('Tackling', tier)
        ]
      })),
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Long Axis', '78 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '482.76' }, values: [['Shield capacity', '350 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '666.67' }, values: [['Armor hitpoints', '450 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '35%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '820.90' }, values: [['Structure hitpoints', '550 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '350.0 GJ'], ['Capacitor recharge time', '2m 55s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '4.98 s' }, values: [['Maximum velocity', '315 m/sec'], ['Mass', '1,044,000 kg'], ['Inertia modifier', '3.44 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '40.00 km'], ['Max locked targets', '5'], ['Signature radius', '41 m'], ['Scan resolution', '600 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Magnetometric 9 points']] },
        { group: 'Drones', values: [['Drone Capacity', '40 m³'], ['Drone Bandwidth', '25 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '26,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '140 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '130.0 tf'], ['Powergrid Output', '35.0 MW'], ['Calibration', '400 points'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '3'], ['Medium Power Slots', '3'], ['Low Power Slots', '3'], ['Small Rig Slots', '3']] }
      ],
      summary: ['The Tristan is a Gallente combat frigate that can field five light combat drones and carry spares. Its bonuses help its drones survive and track targets while improving tracking for small hybrid turrets.'],
      skills: ['Gallente Frigate I', 'Spaceship Command I'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  },
  makeVariantShip({
    id: 'maulus', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/maulus.webp', name: 'Maulus', faction: 'Gallente Federation', subgroup: 'Tech 1 Frigates', className: 'Maulus Class', image: 'assets/ships/gallente_federation/maulus.webp',
    statsFromInGameScreenshot: true,
    longAxis: '75 m',
    quote: 'Control what your opponent sees and you control the battlefield.', quoteBy: 'Duvolle Laboratories white paper',
    intro: 'The Maulus is a high-tech electronic warfare frigate. Fleets prize its specialized sensor dampening equipment.',
    characteristics: ['Small', 'Combat', 'Armor', 'Sensor Dampening'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Remote Sensor Dampener effectiveness', '10% reduction in Remote Sensor Dampener activation cost']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '25m 0s', variations: ['Maulus Navy Issue', 'Keres'],
    fittings: ['28 MW', '230 tf', '275 GJ', 2, 0, 2, 4, 3, '3 small', '400'], navigation: ['375 m/sec', '3.25', '5 AU/s', '4.79 s'], drones: ['30 m³', '20 Mbit/sec'], targeting: ['64.50 km', '6', 'Magnetometric 16 points', '40 m', '520 mm'], structure: ['400 HP', '1,063,000 kg', '23,000 m³ (2,500 m³ Packaged)', '275 m³'], armor: ['350 HP', 50, 35, 35, 10], shields: ['300 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '413.79']],
      Armor: [['EHP', '518.52']],
      Structure: [['EHP', '597.01'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '275 GJ'], ['Capacitor recharge time', '2m 30s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: [
      ['I', ['CPU Management III', 'Electronic Warfare I', 'Sensor Linking I']],
      ['II', ['CPU Management III', 'Electronic Warfare II', 'Sensor Linking II', 'Frequency Modulation I']],
      ['III', ['CPU Management IV', 'Electronic Warfare III', 'Sensor Linking III', 'Long Distance Jamming III', 'Frequency Modulation III']],
      ['IV', ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking IV', 'Long Distance Jamming IV', 'Frequency Modulation IV', 'Signal Suppression IV']],
      ['V', ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking V', 'Long Distance Jamming V', 'Frequency Modulation V', 'Signal Suppression V']]
    ].map(([tier, skills]) => ({
      tier,
      groups: [
        ...['Armor Tanking', 'Core Spaceship Operation', 'Magnetometric Target Management', 'Navigation'].map(name => masteryCertificate(name, tier)),
        { name: 'Sensor Dampening', skills },
        ...(tier === 'V' ? [masteryCertificate('Shield Reinforcement', tier)] : [])
      ]
    })),
    summary: [
      'The Maulus is Gallente’s electronic-warfare frigate, specializing in remote sensor dampening. Damps reduce an opponent’s targeting range or lock speed, making the ship especially useful against enemies that fight at long range.',
      'It is an accessible fleet role for new pilots and a stepping stone to advanced EWAR ships. The usual fit carries three dampeners; range scripts are common, while capacitor-focused modules help sustain the energy-hungry systems. The hull can field combat drones, but it is not built to win direct fights.'
    ]
  }),
  makeVariantShip({
    id: 'incursus', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/incursus.webp', name: 'Incursus', faction: 'Gallente Federation', subgroup: 'Tech 1 Frigates', className: 'Incursus Class', image: 'assets/ships/gallente_federation/incursus.webp',
    statsFromInGameScreenshot: true,
    longAxis: '71 m',
    quote: 'Project force, claim victory.', quoteBy: 'Duvolle marketing department',
    intro: 'The Incursus both leads and reinforces Gallente military operations. Fast enough for skirmishing and resilient in a fight, it can work in groups to overwhelm far larger ships. Its aggressive look has also made it popular with pirates.',
    characteristics: ['Small', 'Combat', 'Hybrid Turrets', 'Armor'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Armor Repairer amount', '5% bonus to Small Hybrid Turret damage']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '25m 0s', variations: ['Ishkur', 'Enyo'],
    fittings: ['45 MW', '135 tf', '370 GJ', 3, 0, 3, 3, 4, '3 small', '400'], navigation: ['340 m/sec', '3.15', '5 AU/s', '4.49 s'], drones: ['5 m³', '5 Mbit/sec'], targeting: ['30.00 km', '4', 'Magnetometric 9 points', '42 m', '600 mm'], structure: ['500 HP', '1,028,000 kg', '29,500 m³ (2,500 m³ Packaged)', '165 m³'], armor: ['450 HP', 50, 35, 35, 10], shields: ['400 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '551.72']],
      Armor: [['EHP', '666.67']],
      Structure: [['EHP', '746.27'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '370 GJ'], ['Capacitor recharge time', '3m 5s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Core Weapon Fitting', 'Magnetometric Target Management', 'Navigation',
        ...(tier === 'V' ? ['Shield Reinforcement'] : []),
        'Small Hybrid Turret', 'Tackling'
      ].map(name => masteryCertificate(name, tier))
    })),
    summary: [
      'The Incursus is a quick, maneuverable Gallente combat frigate with hybrid-turret and armor-repair bonuses. Its three mid slots and four low slots support tackle and tank options, while its durability and firepower make it a strong early PvE upgrade from the Atron.',
      'It tends to perform especially well for pilots with lower character skills compared with the other Gallente combat frigate, the Tristan. Its limited mid slots force a choice between repair strength, capacitor support, and range control.'
    ]
  }),
  makeVariantShip({
    id: 'imicus', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/imicus.webp', name: 'Imicus', faction: 'Gallente Federation', subgroup: 'Tech 1 Frigates', className: 'Imicus Class', image: 'assets/ships/gallente_federation/imicus.webp',
    statsFromInGameScreenshot: true,
    longAxis: '65 m',
    quote: 'Discover the wonders hidden in the places between.', quoteBy: 'Old Man Darieux',
    intro: 'The slow, sturdy Imicus is a dedicated scout. Merchants, miners, and combat fleets rely on it to watch their route through low-security space.',
    characteristics: ['Small', 'Exploration', 'Armor'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '5% reduction in Salvager duration']],
      ['Role Bonus', ['+5 bonus to Relic and Data Analyzer virus strength']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate I', time: '16m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '24m', variations: ['Helios', 'Imicus Navy Issue'],
    fittings: ['21 MW', '250 tf', '270 GJ', 3, 0, 1, 4, 3, '3 small', '400'], navigation: ['330 m/sec', '4.15', '5 AU/s', '5.74 s'], drones: ['40 m³', '20 Mbit/sec'], targeting: ['35.00 km', '4', 'Magnetometric 11 points', '41 m', '450 mm'], structure: ['275 HP', '997,000 kg', '21,500 m³ (2,500 m³ Packaged)', '400 m³'], armor: ['325 HP', 50, 35, 35, 10], shields: ['275 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '379.31']],
      Armor: [['EHP', '481.48']],
      Structure: [['EHP', '410.45'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '270 GJ'], ['Capacitor recharge time', '2m 30s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Data and Relic Analyzers', 'Magnetometric Target Management', 'Navigation',
        ...(tier === 'V' ? ['Salvaging'] : []),
        'Scanning',
        ...(tier === 'V' ? ['Shield Reinforcement'] : [])
      ].map(name => masteryCertificate(name, tier))
    })),
    summary: [
      'The Imicus is Gallente’s exploration frigate. Its probe-strength and analyzer bonuses make it a capable starting hull for finding and opening cosmic signatures across security levels.',
      'It has four mid slots for exploration and propulsion equipment, often including a microwarpdrive and both analyzers. The Imicus can fit a standard cloak, but it cannot warp while cloaked and cannot use a Covert Ops cloak.'
    ]
  }),
  makeVariantShip({
    id: 'federation-navy-comet', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/federation_navy_comet.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Federation Navy Comet', faction: 'Gallente Federation', subgroup: 'Navy Faction Frigates', className: 'Federation Navy Comet Class', image: 'assets/ships/gallente_federation/federation_navy_comet.webp',
    statsFromInGameScreenshot: true,
    longAxis: '72 m',
    quote: 'Freedom’s greatest defender.', quoteBy: 'Navy recruitment advertisement',
    intro: 'Roden Shipyards engineer and researcher Arnerore Rylerave designed the Comet for routine police patrols. Its maneuverability and firepower earned it a place in the Federation Navy, where it became a widely used skirmisher.',
    characteristics: ['Small', 'Combat', 'Hybrid Turrets', 'Armor'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Small Hybrid Turret tracking speed', '20% bonus to Small Hybrid Turret damage']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '1h 42m 40s', variations: ['None'],
    fittings: ['40 MW', '160 tf', '400 GJ', 3, 0, 2, 3, 4, '3 small', '400'], navigation: ['375 m/sec', '3.135', '5 AU/s', '4.22 s'], drones: ['30 m³', '15 Mbit/sec'], targeting: ['37.50 km', '5', 'Magnetometric 11 points', '42 m', '650 mm'], structure: ['750 HP', '970,000 kg', '16,500 m³ (2,500 m³ Packaged)', '145 m³'], armor: ['700 HP', 50, 35, 35, 10], shields: ['575 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '793.10']],
      Armor: [['EHP', '1,037.04']],
      Structure: [['EHP', '1,119.40'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '400 GJ'], ['Capacitor recharge time', '3m 20s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Core Weapon Fitting', 'Magnetometric Target Management', 'Navigation',
        ...(tier === 'V' ? ['Shield Reinforcement'] : []),
        'Small Hybrid Turret', 'Tackling'
      ].map(name => masteryCertificate(name, tier))
    })),
    summary: [
      'The Federation Navy Comet is a Gallente faction frigate. Though based on the Tristan, it handles more like an upgraded Incursus, with powerful skill bonuses that approach pirate-frigate performance.',
      'Its high base structure combines with strong damage to give it an excellent damage-to-effective-hitpoint balance, along with good speed. It is most often used for solo PvP, though it can fit into small frigate gangs and some lower-level missions.'
    ]
  }),
  makeVariantShip({
    id: 'maulus-navy-issue', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/maulus_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Maulus Navy Issue', faction: 'Gallente Federation', subgroup: 'Navy Faction Frigates', className: 'Maulus Class', image: 'assets/ships/gallente_federation/maulus_navy_issue.webp',
    statsFromInGameScreenshot: true,
    longAxis: '75 m',
    quote: "Whoever started it, we'll be sure to finish it.", quoteBy: 'Unknown Gallente soldier',
    intro: 'The Federation Navy commissioned the Maulus Navy Issue to support allied capsuleers in contested parts of Black Rise and Placid. Gallente engineers took cues from local pirate designs and paired powerful warp scrambling with a hull capable of holding its own in combat.',
    characteristics: ['Small', 'Attack', 'Combat', 'Drones', 'Armor or Shields', 'Warp Scrambling'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['10% bonus to Drone hitpoints and tracking speed', '10% bonus to Warp Scrambler optimal range']],
      ['Miscellaneous Bonus', ['+2 scramble strength to all Warp Scramblers', 'Maulus Navy Issue bonuses do not apply to Warp Disruptors']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '1h 42m 40s', variations: ['Keres', 'Maulus'],
    fittings: ['40 MW', '155 tf', '330 GJ', 3, 0, 3, 3, 4, '3 small', '400'], navigation: ['335 m/sec', '3.35', '5 AU/s', '4.94 s'], drones: ['50 m³', '25 Mbit/sec'], targeting: ['64.50 km', '5', 'Magnetometric 16 points', '42 m', '620 mm'], structure: ['575 HP', '1,063,000 kg', '23,000 m³ (2,500 m³ Packaged)', '275 m³'], armor: ['625 HP', 50, 35, 35, 10], shields: ['400 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '551.72']],
      Armor: [['EHP', '925.93']],
      Structure: [['EHP', '858.21'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '330 GJ'], ['Capacitor recharge time', '2m 45s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Core Weapon Fitting', 'Light Drones', 'Magnetometric Target Management', 'Navigation',
        ...(tier === 'V' ? ['Shield Reinforcement'] : []),
        'Small Hybrid Turret', 'Tackling'
      ].map(name => masteryCertificate(name, tier))
    })),
    summary: [
      'The Maulus Navy Issue trades the standard Maulus’s sensor-dampening bonuses for the Tristan’s drone bonuses, then adds substantial range and strength to warp scramblers. Like the Tristan, it can field five light drones, with room in its bay for a second flight.'
    ]
  }),
  makeVariantShip({
    id: 'imicus-navy-issue', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/imicus_navy_issue.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Imicus Navy Issue', faction: 'Gallente Federation', subgroup: 'Navy Faction Frigates', className: 'Imicus Class', image: 'assets/ships/gallente_federation/imicus_navy_issue.webp',
    statsFromInGameScreenshot: true,
    longAxis: '65 m',
    quote: 'Evaluate, investigate, eliminate.', quoteBy: 'Federation Navy saying',
    intro: [
      'Gallente pilots first used the Imicus as an entry-level mining ship, then adapted it for exploration and salvage. The Federation Navy wanted a scout that could respond to threats immediately, so it dropped the standard hull’s specialized salvaging equipment to make room for reconnaissance and combat upgrades.',
      'CreoDron and Roden Shipyards won the upgrade bid with improved drone systems and dedicated processing for a probe launcher. The resulting frigate can pinpoint targets and engage them with its turrets and drones.'
    ],
    characteristics: ['Small', 'Exploration', 'Hybrid Turrets', 'Drones', 'Armor'].map(name => shipCharacteristic(name)),
    bonusGroups: [
      ['Gallente Frigate bonuses (per skill level)', ['7.5% bonus to Core and Combat Scanner Probe strength', '7.5% bonus to Small Hybrid Turret damage', '10% bonus to Drone hitpoints and tracking speed']],
      ['Role Bonus', ['99% reduction in Scan Probe Launcher CPU requirement', '+5 bonus to Relic and Data Analyzer virus strength']]
    ],
    requiredSkills: [{ name: 'Gallente Frigate II', time: '1h 34m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '1h 42m 40s', variations: ['Imicus', 'Helios'],
    fittings: ['39 MW', '180 tf', '400 GJ', 3, 0, 2, 4, 4, '3 small', '400'], navigation: ['345 m/sec', '4.15', '5 AU/s', '5.74 s'], drones: ['50 m³', '20 Mbit/sec'], targeting: ['35.00 km', '5', 'Magnetometric 12 points', '41 m', '450 mm'], structure: ['475 HP', '997,000 kg', '21,500 m³ (2,500 m³ Packaged)', '400 m³'], armor: ['600 HP', 50, 35, 35, 10], shields: ['475 HP', 0, 20, 40, 50],
    attributeExtras: {
      Shield: [['Shield recharge time', '10m 25s'], ['EHP', '655.17']],
      Armor: [['EHP', '888.89']],
      Structure: [['EHP', '708.96'], ...['EM', 'Thermal', 'Kinetic', 'Explosive'].map(type => [type + ' resistance', '33%'])],
      Navigation: [['Ansiblex activation cost', '4000 GJ']],
      Targeting: [['Maximum directional scan range', '14.36 AU']]
    },
    additionalAttributeGroups: [
      { group: 'Capacitor', values: [['Capacitor Capacity', '400 GJ'], ['Capacitor recharge time', '3m 20s']] },
      { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] }
    ],
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Data and Relic Analyzers', 'Magnetometric Target Management', 'Navigation',
        ...(tier === 'V' ? ['Salvaging'] : []),
        'Scanning',
        ...(tier === 'V' ? ['Shield Reinforcement'] : [])
      ].map(name => masteryCertificate(name, tier))
    })),
    summary: ['The Imicus Navy Issue combines exploration and combat capability. Its scanner-probe, hybrid-turret, and drone bonuses support finding likely targets and engaging them with its expanded drone systems.']
  }),
  makeVariantShip({
    id: 'ishkur', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/ishkur.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Ishkur', faction: 'Gallente Federation', subgroup: 'Assault Frigates', className: 'Incursus Class', image: 'assets/ships/gallente_federation/ishkur.webp',
    masteryTiers: gallenteHybridMasteryTiers(true),
    longAxis: '71 m',
    quote: 'Blast smarter, not harder.', quoteBy: 'CreoDron marketing',
    intro: [
      'The Ishkur is a frigate-sized drone carrier, trading some gun power for a capable drone complement. In the hands of a skilled pilot with a full flight of drones, it should not be mistaken for easy prey.',
      'CreoDron, the largest drone developer and manufacturer in space, has a strong interest in drone carriers. With good drones, the Ishkur can defeat surprisingly tough opponents without giving up much defensive capability.'
    ],
    bonuses: ['Assault Frigates bonus per skill level: 10% bonus to Small Hybrid Turret optimal range', 'Assault Frigates bonus per skill level: 7.5% bonus to armor repair amount', 'Gallente Frigate bonus per skill level: 5% bonus to Small Hybrid Turret damage', 'Gallente Frigate bonus per skill level: 10% bonus to Drone hitpoints and tracking speed', 'Role bonus: 50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Assault Frigates I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }, { name: 'Mechanics V', time: '5d 22h 13m', level: 1 }], trainingTime: '23d 21h 53m 20s', variations: ['Enyo', 'Incursus'],
    fittings: ['50 MW', '170 tf', '406 GJ', 4, 0, 3, 4, 3, '2 small', '400'], navigation: ['308 m/sec', '3.868', '5 AU/s', '6.52 s'], drones: ['50 m³', '25 Mbit/sec'], targeting: ['47.50 km', '6', 'Magnetometric 12 points', '39 m', '550 mm'], structure: ['1,019 HP', '1,094,400 kg', '29,500 m³', '165 m³'], armor: ['809 HP', 50, 67.5, 83.75, 10], shields: ['457 HP', 0, 60, 85, 50],
    summary: [
      'The Ishkur combines the Incursus’s armor and turrets with the Tristan’s drone systems. Its flexible weapon choices let it work in both PvE and PvP, while its Tech II Gallente armor profile has an explosive-resistance weakness.',
      'It can carry a full flight of light drones, and its four mid slots and three low slots allow a mix of armor tank, range control, and utility.'
    ]
  }),
  makeVariantShip({
    id: 'enyo', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/enyo.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Enyo', faction: 'Gallente Federation', subgroup: 'Assault Frigates', className: 'Incursus Class', image: 'assets/ships/gallente_federation/enyo.webp',
    masteryTiers: gallenteHybridMasteryTiers(false),
    longAxis: '71 m',
    quote: "Get in under their guard, and once you hit - don't stop.", quoteBy: 'President Jacus Roden',
    intro: [
      'The single-fanged Enyo pairs strong firepower and a missile hardpoint with exceptionally heavy armor, making it a powerful support frigate and a useful point ship for drawing fire away from more vulnerable allies.',
      'Roden Shipyards favors missiles and stronger armor over drones, though its electronics tend to be weaker than those of other Gallente manufacturers.'
    ],
    bonuses: ['Gallente Frigate bonus per skill level: 10% bonus to Small Hybrid Turret damage', 'Assault Frigates bonus per skill level: 10% bonus to Small Hybrid Turret optimal range', 'Assault Frigates bonus per skill level: 7.5% bonus to Small Hybrid Turret tracking speed', 'Role bonus: 50% reduction in Microwarpdrive signature radius penalty', 'Can fit Assault Damage Controls'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Assault Frigates I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }, { name: 'Mechanics V', time: '5d 22h 13m', level: 1 }], trainingTime: '23d 21h 53m 20s', variations: ['Ishkur', 'Incursus'],
    fittings: ['50 MW', '155 tf', '450 GJ', 5, 1, 4, 3, 4, '2 small', '400'], navigation: ['306 m/sec', '3.922', '5 AU/s', '6.37 s'], drones: ['5 m³', '5 Mbit/sec'], targeting: ['42.50 km', '6', 'Magnetometric 11 points', '37 m', '625 mm'], structure: ['1,196 HP', '1,053,900 kg', '29,500 m³', '165 m³'], armor: ['879 HP', 50, 67.5, 83.75, 10], shields: ['372 HP', 0, 60, 85, 50],
    summary: [
      'The Enyo is Gallente’s turret-focused assault frigate and the counterpart to the drone-bonused Ishkur. Its hybrid-turret damage and range and tracking bonuses give it exceptional close-range damage, with a balanced mid- and low-slot layout.',
      'It can fly solo or in fleets as mobile damage support and screening. Its short-range firepower is its distinction among turret assault frigates, provided it can close in and survive.'
    ]
  }),
  makeVariantShip({
    id: 'nemesis', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/nemesis.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Nemesis', faction: 'Gallente Federation', subgroup: 'Covert Ops', className: 'Tristan Class', image: 'assets/ships/gallente_federation/nemesis.webp',
    masteryTiers: gallenteCovertMasteryTiers(true),
    longAxis: '125 m',
    quote: 'Sometimes justice is won in the shadows.', quoteBy: 'Director of the FIO, Apaset Orviegnoure',
    intro: 'Stealth bombers are covert-operations ships designed to launch torpedo strikes against larger vessels. Advanced missile guidance helps their torpedoes travel faster and farther.',
    bonuses: ['Gallente Frigate bonus per skill level: 10% bonus to Torpedo flight time', 'Gallente Frigate bonus per skill level: 15% bonus to Torpedo maximum velocity', 'Covert Ops bonus per skill level: 5% bonus to thermal Bomb damage', 'Covert Ops bonus per skill level: 15% bonus to thermal Torpedo damage', 'Role bonus: 99.65% reduction in Torpedo Launcher powergrid requirement', 'Role bonus: 50% reduction in Cloaking Devices CPU requirement', 'No targeting delay after Cloaking Device deactivation', 'Can fit a Covert Ops Cloaking Device, Covert Cynosural Field Generator, and Bomb Launcher', 'Cloak reactivation delay reduced to 15 seconds'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Covert Ops I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }, { name: 'Power Grid Management II', time: '47m', level: 2 }], trainingTime: '23d 23h 27m 40s', variations: ['Tristan'],
    fittings: ['38 MW', '315 tf', '355 GJ', 5, 3, 2, 4, 2, '2 small', '400'], navigation: ['275 m/sec', '4.6', '5 AU/s', '8.99 s'], drones: ['0 m³', '0 Mbit/sec'], targeting: ['65.00 km', '6', 'Magnetometric 20 points', '42 m', '425 mm'], structure: ['650 HP', '1,410,000 kg', '28,100 m³', '270 m³'], armor: ['475 HP', 50, 43.125, 51.25, 10], shields: ['400 HP', 0, 30, 55, 50],
    summary: ['The Nemesis is the Gallente stealth bomber. It shares its slot layout with the Manticore but has lower CPU, making fits more difficult. Its thermal damage bonuses are useful because thermal resistance is less common than resistance to other damage types.']
  }),
  makeVariantShip({
    id: 'helios', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/helios.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Helios', faction: 'Gallente Federation', subgroup: 'Covert Ops', className: 'Imicus Class', image: 'assets/ships/gallente_federation/helios.webp',
    masteryTiers: gallenteCovertMasteryTiers(false),
    longAxis: '65 m',
    quote: 'Their ignorance is just as valuable as our intelligence.', quoteBy: 'Vice Admiral Foriana Revelli',
    intro: [
      'The Helios was designed for commando and espionage missions, relying on covert travel to pass through hostile territory and avoid unfavorable fights. CreoDron created it as a counterpart to the Caldari Buzzard.',
      'After the fall of Crielere, relations between the Gallente and Caldari worsened. Gallente naval officers saw matching Caldari cloaking technology as important to maintaining the balance of power.'
    ],
    bonuses: ['Gallente Frigate bonus per skill level: 5% bonus to ship maximum velocity when using Cloaking Devices', 'Gallente Frigate bonus per skill level: 15% reduction in warp drive capacitor need', 'Covert Ops bonus per skill level: 20% reduction in Cloaking Devices CPU requirement', 'Covert Ops bonus per skill level: 10% bonus to Core and Combat Scanner Probe strength', 'Covert Ops bonus per skill level: 10% reduction in Survey Probe flight time', 'Role bonus: +10 bonus to Relic and Data Analyzer virus strength', 'Role bonus: Cloak reactivation delay reduced to 5 seconds', 'Role bonus: 60% bonus to warp speed and warp acceleration'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Covert Ops I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }, { name: 'Power Grid Management II', time: '47m', level: 2 }], trainingTime: '23d 23h 27m 40s', variations: ['Imicus', 'Imicus Navy Issue'],
    fittings: ['20 MW', '290 tf', '218.75 GJ', 3, 0, 2, 5, 3, '2 small', '400'], navigation: ['330 m/sec', '4.142', '5 AU/s', '7.3 s'], drones: ['5 m³', '5 Mbit/sec'], targeting: ['47.50 km', '6', 'Magnetometric 22 points', '49 m', '390 mm'], structure: ['809 HP', '1,271,000 kg', '23,000 m³', '175 m³'], armor: ['528 HP', 50, 35, 45, 10], shields: ['281 HP', 0, 20, 50, 50],
    summary: ['The Helios is Gallente’s covert exploration frigate. Its cloak, probe, and analyzer bonuses let it scout and explore hostile space while remaining difficult to catch. The Imicus is its Tech I predecessor.']
  }),
  makeVariantShip({
    id: 'keres', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/keres.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Keres', faction: 'Gallente Federation', subgroup: 'Electronic Attack Ships', className: 'Maulus Class', image: 'assets/ships/gallente_federation/keres.webp',
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: [
        'Armor Tanking', 'Core Spaceship Operation', 'Magnetometric Target Management',
        'Navigation', 'Sensor Dampening', ...(tier === 'V' ? ['Shield Reinforcement'] : [])
      ].map(name => masteryCertificate(name, tier))
    })),
    longAxis: '78 m',
    quote: 'Control the battlefield, control your enemy.', quoteBy: 'Duvolle Laboratories white paper',
    intro: 'Electronic attack ships are mobile, resilient electronic-warfare platforms. They are useful in many situations, especially skirmishes and fleet fights against larger ships, where distributed electronic warfare is harder for an enemy to counter.',
    bonuses: ['Gallente Frigate bonus per skill level: 7.5% bonus to Remote Sensor Dampener effectiveness', 'Gallente Frigate bonus per skill level: 10% reduction in Remote Sensor Dampener activation cost', 'Electronic Attack Ships bonus per skill level: 15% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Electronic Attack Ships bonus per skill level: 10% reduction in Warp Scrambler and Warp Disruptor activation cost'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Electronic Attack Ships I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Long Range Targeting V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }], trainingTime: '23d 22h 40m 30s', variations: ['Maulus', 'Maulus Navy Issue'],
    fittings: ['33 MW', '205 tf', '375 GJ', 2, 0, 2, 5, 3, '2 small', '400'], navigation: ['350 m/sec', '4.1', '5 AU/s', '6.85 s'], drones: ['10 m³', '10 Mbit/sec'], targeting: ['64.50 km', '7', 'Magnetometric 23 points', '43 m', '550 mm'], structure: ['425 HP', '1,204,500 kg', '23,000 m³', '175 m³'], armor: ['400 HP', 50, 51.25, 67.5, 10], shields: ['325 HP', 0, 40, 70, 50],
    summary: [
      'The Keres is a Tech II relative of the Maulus, retaining its sensor-dampening bonuses and adding range and capacitor-cost bonuses for warp scramblers and disruptors. It can tackle targets from long range, especially with a Tech II disruptor and heat.',
      'It can combine long-range tackle with scripted sensor dampeners or focus on holding several targets. As a pure damping platform it gains an extra mid slot and better tank over the Maulus, but costs more.'
    ]
  }),
  makeVariantShip({
    id: 'taranis', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/taranis.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Taranis', faction: 'Gallente Federation', subgroup: 'Interceptors', className: 'Atron Class', image: 'assets/ships/gallente_federation/taranis.webp',
    masteryTiers: gallenteHybridMasteryTiers(false),
    longAxis: '63 m',
    quote: 'The key to a brief engagement is undeniable force.', quoteBy: 'Joroutte Duvolle',
    intro: 'Interceptors combine advanced alloys and electronics to lower their signature radius. Their maneuverability and speed make them difficult to target and track, particularly for high-caliber turrets.',
    bonuses: ['Interceptors bonus per skill level: 15% reduction in Microwarpdrive signature radius penalty', 'Interceptors bonus per skill level: 7.5% bonus to Small Hybrid Turret tracking speed', 'Gallente Frigate bonus per skill level: 15% bonus to Small Hybrid Turret damage', 'Role bonus: 80% reduction in Propulsion Jamming systems activation cost', 'Role bonus: 100% bonus to the benefits of overheating Afterburners and Microwarpdrives', 'Role bonus: 60% bonus to warp speed and warp acceleration'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Interceptors I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Evasive Maneuvering V', time: '11d 20h 26m', level: 1 }, { name: 'Navigation II', time: '47m', level: 2 }], trainingTime: '23d 22h 40m 30s', variations: ['Ares'],
    fittings: ['35 MW', '160 tf', '355 GJ', 4, 0, 3, 3, 3, '2 small', '400'], navigation: ['420 m/sec', '3.25', '5 AU/s', '4.78 s'], drones: ['10 m³', '10 Mbit/sec'], targeting: ['22.50 km', '5', 'Magnetometric 10 points', '36 m', '880 mm'], structure: ['675 HP', '1,060,000 kg', '22,500 m³', '92 m³'], armor: ['425 HP', 50, 35, 45, 10], shields: ['275 HP', 0, 20, 50, 50],
    summary: [
      'The Taranis is a popular combat interceptor. Its high structure hitpoints provide substantial effective health with a Damage Control, while three mid slots allow both a scram and web. Its 10 m³ drone bay is unusual for an interceptor, and blasters plus Tech II drones give it strong damage.',
      'Its mass makes it the slowest and least agile interceptor.'
    ]
  }),
  makeVariantShip({
    id: 'ares', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/ares.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Ares', faction: 'Gallente Federation', subgroup: 'Interceptors', className: 'Atron Class', image: 'assets/ships/gallente_federation/ares.webp',
    masteryTiers: gallenteHybridMasteryTiers(false),
    longAxis: '69 m',
    quote: 'Speed and power; you need the first to land a hit, and the second to make it count.', quoteBy: 'CEO Miloise Roden',
    intro: [
      'Interceptors use advanced alloys and electronics to reduce their signature radius, and their speed and maneuverability make them hard to track with large turrets. The Ares was developed by Roden Shipyards, whose ships emphasize armor and electronic capability.',
      'Roden designs also favor gunboats with strong range and tracking, relying less on drones than the average Federation warship.'
    ],
    bonuses: ['Interceptors bonus per skill level: 15% reduction in Microwarpdrive signature radius penalty', 'Interceptors bonus per skill level: 5% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Gallente Frigate bonus per skill level: 10% bonus to Small Hybrid Turret optimal range', 'Gallente Frigate bonus per skill level: 10% bonus to Small Hybrid Turret tracking speed', 'Role bonus: 80% reduction in Propulsion Jamming systems activation cost', 'Role bonus: 80% reduction in Interdiction Nullifier reactivation delay, max lock range penalty, and scan resolution penalty', 'Role bonus: 100% bonus to Interdiction Nullifier duration', 'Role bonus: 60% bonus to warp speed and warp acceleration'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Interceptors I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Evasive Maneuvering V', time: '11d 20h 26m', level: 1 }, { name: 'Navigation II', time: '47m', level: 2 }], trainingTime: '23d 22h 40m 30s', variations: ['Taranis'],
    fittings: ['33 MW', '145 tf', '355 GJ', 3, 1, 3, 3, 4, '2 small', '400'], navigation: ['425 m/sec', '3.45', '5 AU/s', '4.54 s'], drones: ['0 m³', '0 Mbit/sec'], targeting: ['30.50 km', '5', 'Magnetometric 11 points', '35 m', '955 mm'], structure: ['625 HP', '950,000 kg', '22,500 m³', '96 m³'], armor: ['400 HP', 50, 35, 45, 10], shields: ['300 HP', 0, 20, 50, 50],
    summary: [
      'The Ares once held the title of fastest fleet interceptor, though it no longer does. Its 4/3/3 slot layout supports a strong speed fit and leaves three mid slots for two tackle modules or tackle and tank.',
      'It performs its role competently, though the Malediction is generally faster and offers a more flexible weapon system.'
    ]
  }),
  makeVariantShip({
    id: 'thalia', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/thalia.webp', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Thalia', faction: 'Gallente Federation', subgroup: 'Logistics Frigates', className: 'Navitas Class', image: 'assets/ships/gallente_federation/thalia.webp',
    masteryTiers: gallenteArmorLogisticsMasteryTiers,
    longAxis: '90 m',
    quote: 'Unity is the Federation’s greatest defense.', quoteBy: 'President Jacus Roden',
    intro: 'Roden Shipyards developed the Thalia as a more mobile counterpart to its Oneiros logistics cruiser. It can keep pace with frigate and destroyer wings while providing strong armor support in a compact, reasonably priced hull. A large Federation Navy order in late YC117 sent Roden’s stock to a seven-year high.',
    bonuses: ['Gallente Frigate bonus per skill level: 10% bonus to Remote Armor Repairer amount', 'Gallente Frigate bonus per skill level: 10% reduction in Remote Armor Repairer activation cost', 'Logistics Frigates bonus per skill level: 5% reduction in Remote Armor Repairer duration and activation cost', 'Logistics Frigates bonus per skill level: 4% reduction in signature radius', 'Role bonus: 50% bonus to Remote Armor Repairer optimal range', 'Role bonus: 600% bonus to Remote Armor Repairer falloff'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Logistics Frigates I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Signature Analysis V', time: '5d 22h 13m', level: 1 }, { name: 'Long Range Targeting IV', time: '2d 2h 17m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }], trainingTime: '19d 6h 50m', variations: ['Navitas'],
    fittings: ['55 MW', '155 tf', '595 GJ', 3, 0, 2, 3, 4, '2 small', '400'], navigation: ['410 m/sec', '3.7', '5 AU/s', '7.44 s'], drones: ['5 m³', '5 Mbit/sec'], targeting: ['43.00 km', '8', 'Magnetometric 14 points', '36 m', '890 mm'], structure: ['425 HP', '1,450,000 kg', '28,700 m³', '280 m³'], armor: ['450 HP', 50, 51.25, 67.5, 10], shields: ['300 HP', 0, 40, 70, 50],
    summary: [
      'The Thalia is the Tech II Gallente logistics frigate. Its repair bonuses provide strong armor support, while a signature-radius bonus helps it survive. The Amarr Deacon is often preferred for its more balanced armor resistances, armor-hitpoint bonus, and additional low slot.',
      'The Thalia needs good support and fitting skills, particularly capacitor skills to sustain remote repairers. Its very small signature radius has also led some groups to use it as a secondary tackle ship with a 10MN afterburner and light armor tank.'
    ],
    notes: 'The name may refer to Thalia, the Greek nymph associated with plant growth and green shoots.'
  }),
  {
    id: 'velator', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/velator.webp', name: 'Velator', faction: 'Gallente Federation', class: 'Corvette', role: '', price: '5,712.59 ISK', image: 'assets/ships/gallente_federation/velator.webp',
    description: 'The Velator class corvette is one of the older vessel types in the Gallente fleet. It was first deployed on the market as a fast passenger craft but the extra passenger quarters were later modified into weapon hardpoints as the newer models came to be used for small-scale security and military duties. The Velator is still a very solid mining and trading vessel.',
    fitting: '', notes: 'Gallente pilots can board a Velator free of charge while docked at a station. It has no blueprint and cannot be manufactured or reprocessed.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Resource Harvesting'),
        shipCharacteristic('Hybrid Turrets'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Sensor Dampening')
      ],
      className: 'Velator Class', bonusHeading: 'Role Bonus', quote: 'Liberty means the freedom to follow your own path.', quoteBy: 'President Celes Aguard',
      intro: 'The Velator class corvette is one of the older vessel types in the Gallente fleet. It was first deployed on the market as a fast passenger craft but the extra passenger quarters were later modified into weapon hardpoints as the newer models came to be used for small-scale security and military duties. The Velator is still a very solid mining and trading vessel.',
      bonuses: [
        '10% bonus to Small Hybrid Turret damage',
        '20% bonus to Drone hitpoints, damage and mining yield',
        '15% bonus to Remote Sensor Dampener effectiveness',
        '15% bonus to Armor Repairer amount'
      ],
      requiredSkills: [{ name: 'Spaceship Command I' }], variations: ['Violator'],
      masteryTiers: [
        {
          tier: 'I',
          groups: [
            masteryCertificate('Armor Tanking', 'I'),
            masteryCertificate('Core Spaceship Operation', 'I'),
            masteryCertificate('Core Weapon Fitting', 'I'),
            masteryCertificate('Magnetometric Target Management', 'I'),
            masteryCertificate('Navigation', 'I'),
            { name: 'Sensor Dampening', skills: ['CPU Management III', 'Electronic Warfare I', 'Sensor Linking I'] },
            masteryCertificate('Small Hybrid Turret', 'I'),
            masteryCertificate('Tackling', 'I')
          ]
        },
        {
          tier: 'II',
          groups: [
            masteryCertificate('Armor Tanking', 'II'),
            masteryCertificate('Core Spaceship Operation', 'II'),
            masteryCertificate('Core Weapon Fitting', 'II'),
            masteryCertificate('Magnetometric Target Management', 'II'),
            masteryCertificate('Navigation', 'II'),
            { name: 'Sensor Dampening', skills: ['CPU Management III', 'Electronic Warfare II', 'Sensor Linking II', 'Frequency Modulation I'] },
            masteryCertificate('Small Hybrid Turret', 'II'),
            masteryCertificate('Tackling', 'II')
          ]
        },
        {
          tier: 'III',
          groups: [
            masteryCertificate('Armor Tanking', 'III'),
            masteryCertificate('Core Spaceship Operation', 'III'),
            masteryCertificate('Core Weapon Fitting', 'III'),
            masteryCertificate('Magnetometric Target Management', 'III'),
            masteryCertificate('Navigation', 'III'),
            { name: 'Sensor Dampening', skills: ['CPU Management IV', 'Electronic Warfare III', 'Sensor Linking III', 'Long Distance Jamming III', 'Frequency Modulation III'] },
            masteryCertificate('Small Hybrid Turret', 'III'),
            masteryCertificate('Tackling', 'III')
          ]
        },
        {
          tier: 'IV',
          groups: [
            masteryCertificate('Armor Tanking', 'IV'),
            masteryCertificate('Core Spaceship Operation', 'IV'),
            masteryCertificate('Core Weapon Fitting', 'IV'),
            masteryCertificate('Magnetometric Target Management', 'IV'),
            masteryCertificate('Navigation', 'IV'),
            { name: 'Sensor Dampening', skills: ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking IV', 'Long Distance Jamming IV', 'Frequency Modulation IV', 'Signal Suppression IV'] },
            masteryCertificate('Small Hybrid Turret', 'IV'),
            masteryCertificate('Tackling', 'IV')
          ]
        },
        {
          tier: 'V',
          groups: [
            masteryCertificate('Armor Tanking', 'V'),
            masteryCertificate('Core Spaceship Operation', 'V'),
            masteryCertificate('Core Weapon Fitting', 'V'),
            masteryCertificate('Magnetometric Target Management', 'V'),
            masteryCertificate('Navigation', 'V'),
            { name: 'Sensor Dampening', skills: ['CPU Management V', 'Electronic Warfare III', 'Sensor Linking V', 'Long Distance Jamming V', 'Frequency Modulation V', 'Signal Suppression V'] },
            masteryCertificate('Shield Reinforcement', 'V'),
            masteryCertificate('Small Hybrid Turret', 'V'),
            masteryCertificate('Tackling', 'V')
          ]
        }
      ],
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Long Axis', '61 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '206.90' }, values: [['Shield capacity', '150 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '259.26' }, values: [['Armor hitpoints', '175 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '35%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '335.82' }, values: [['Structure hitpoints', '225 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '135.0 GJ'], ['Capacitor recharge time', '1m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.92 s' }, values: [['Maximum velocity', '305 m/sec'], ['Mass', '1,148,000 kg'], ['Inertia modifier', '4.35 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '23.50 km'], ['Max locked targets', '3'], ['Signature radius', '54 m'], ['Scan resolution', '480 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Magnetometric 6 points']] },
        { group: 'Drones', values: [['Drone capacity', '10 m³'], ['Drone bandwidth', '10 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '24,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '135 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '125.0 tf'], ['Powergrid Output', '25.0 MW'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '1'], ['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '2'], ['Drones', '10.0 m³']] }
      ],
      summary: [
        'The Velator is the Gallente corvette. Gallente pilots can receive one at no cost by selecting “Board my Corvette” while docked in a station. It has no blueprint and cannot be manufactured or reprocessed.',
        'Like other corvettes, the Velator is inexpensive and disposable, and most piloted ships outperform it. Gallente pilots moving to another hull can consider these options based on their preferred style:',
        [
          'Drone-focused pilots may find the [[Tristan]] an effective replacement.',
          'The [[Incursus]] is suited to pilots who prefer hybrid turrets.',
          'The [[Atron]] is a next step for pilots interested in fleet tackling.',
          'The [[Imicus]] is an exploration frigate.',
          'The [[Maulus]] supports fleets with sensor dampeners.',
          'The [[Navitas]] provides remote repair support for allies.'
        ]
      ],
      skills: ['Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Velator article.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'zephyr', catalogIcon: 'assets/ships/ship_catalog/gallente_federation/zephyr.webp', name: 'Zephyr', faction: 'Gallente Federation', subgroup: 'Special Edition Frigates', className: 'Zephyr Class',
    image: 'assets/ships/gallente_federation/zephyr.webp',
    masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
      tier,
      groups: ['Armor Reinforcement', 'Navigation Support', 'Scanning', 'Shield Reinforcement']
        .map(name => masteryCertificate(name, tier))
    })),
    quote: 'We must bend to the will of the cosmos, not the other way around.', quoteBy: 'Valsas en Dilat',
    intro: ['The Zephyr is a distinctive design that relies almost entirely on solar winds for sublight propulsion. Its lightweight sails ride streams of photons, and its minimalist construction gives it an exceptionally small sensor footprint and very low mass. Intaki polymath Valsas en Dilat conceived it as a demonstration rather than a commercial ship.', 'The discovery of the Sleeper Territories and their many wormholes renewed interest in the Zephyr as an exploration vessel. Valsas opposed mass production, but at the end of YC111 authorized the Intaki Syndicate to distribute one hull to every registered capsuleer.'],
    bonuses: ['Role bonus: Can fit a Prototype Iris Probe Launcher', 'Role bonus: Sleeper Drones in Wormhole systems will not target this ship'],
    requiredSkills: [{ name: 'Spaceship Command I', time: '8m' }], trainingTime: '8m 20s', variations: ['None'],
    fittings: ['0 MW', '0 tf', '250 GJ', 1, 0, 0, 0, 0, '0', '1'], navigation: ['300 m/sec', '1', '5 AU/s', '0.01 s'], drones: ['0 m³', '0 Mbit/sec'], targeting: ['35.00 km', '2', 'Magnetometric 6 points', '25 m', '0 mm'], structure: ['200 HP', '5,000 kg', '5,000 m³', '10 m³'], armor: ['150 HP', 50, 35, 35, 10], shields: ['100 HP', 0, 20, 40, 50],
    summary: ['The Zephyr was gifted to active capsuleers when wormholes were introduced. It resembles a shuttle, but Sleeper Drones do not attack it, and its exceptionally low mass makes it unlikely to collapse wormholes.', 'A packaged Zephyr includes a Prototype Iris Probe Launcher, a module unavailable on the market.']
  }),
  makeVariantShip({
    id: 'shapash', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Shapash', faction: 'Gallente Federation', subgroup: 'Special Edition Assault Frigates', className: 'Shapash Class',
    catalogIcon: 'assets/ships/ship_catalog/gallente_federation/shapash.webp',
    image: 'assets/ships/gallente_federation/shapash.webp',
    masteryTiers: gallenteHybridMasteryTiers(true),
    quote: 'Perfection is closer than we dare dream.', quoteBy: 'Dr. Jinneth Duvolle',
    intro: ['Reports of a limited run of Duvolle Labs assault frigates commissioned by the Federation as prizes for Alliance Tournament XIX led CreoDron to file a freedom-of-information request. The documents that emerged pointed to the Shapash’s design in a YC120 contract authorized by the FIO for joint operations under Project Trieste.', 'A temporary Duvolle team developed the ship under an almost unlimited budget for missions where support would be impossible and returning safely was essential. Its designers used that opportunity to put ambitious and costly ideas into practice.', 'One system offsets the added mass of armor plates by adjusting tiny depleted-vacuum volumes in flight. Another uses plasma cooling to increase the operating limits of hybrid turrets, armor repairers, and propulsion-module overheat.', 'The Shapash replaces the Utu’s drone capability with powerful hybrid hardpoints and assault-frigate systems, creating a rare and formidable combat ship.'],
    bonuses: ['Assault Frigates bonus per skill level: 10% bonus to Armor Repair amount', 'Assault Frigates bonus per skill level: 10% bonus to Small Hybrid Turret tracking speed and optimal range', 'Gallente Frigate bonus per skill level: 10% bonus to Small Hybrid Turret damage', 'Gallente Frigate bonus per skill level: 10% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Gallente Frigate bonus per skill level: 10% bonus to the benefits of overheating Afterburners and Microwarpdrives', 'Role bonus: 100% reduction in Armor Plate mass penalty', 'Role bonus: 50% reduction in module heat damage taken', 'Can fit Assault Damage Controls'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Assault Frigates I', time: '33m' }, { name: 'Mechanics V', time: '5d 22h 13m', level: 1 }, { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }], trainingTime: '23d 21h 53m 20s', variations: ['None'],
    fittings: ['50 MW', '225 tf', '420 GJ', 5, 0, 5, 4, 4, '2 small', '400'], navigation: ['325 m/sec', '3.467', '5.5 AU/s', '5.07 s'], drones: ['75 m³', '25 Mbit/sec'], targeting: ['49.00 km', '6', 'Magnetometric 11 points', '39 m', '625 mm'], structure: ['1,274 HP', '1,054,000 kg', '29,500 m³', '165 m³'], armor: ['1,015 HP', 50, 67.5, 83.75, 10], shields: ['575 HP', 0, 60, 85, 50],
    summary: ['The Shapash and Cybele were prize ships for Alliance Tournament XIX. A total of 140 of each hull were awarded.']
  }),
  makeVariantShip({
    id: 'utu', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Utu', faction: 'Gallente Federation', subgroup: 'Special Edition Assault Frigates', className: 'Utu Class',
    catalogIcon: 'assets/ships/ship_catalog/gallente_federation/utu.webp',
    image: 'assets/ships/gallente_federation/utu.webp',
    masteryTiers: gallenteHybridMasteryTiers(true),
    quote: 'A single victory is all it takes to build a legacy.', quoteBy: 'Old Man Darieux',
    intro: ['The Utu is an advanced drone platform commissioned for the eighth Alliance Tournament. Based on the Ishkur, it includes design features beyond those of the original blueprint.', 'Heat-dispersion projectors, hardwired drone-control protocols, upgraded warp-scrambling systems, and strong armor make the Utu a powerful ally in combat.'],
    bonuses: ['Gallente Frigate bonus per skill level: 10% bonus to Drone damage', 'Gallente Frigate bonus per skill level: 10% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Role bonus: 50% bonus to Small Hybrid Turret optimal range', 'Role bonus: 50% bonus to Small Hybrid Turret tracking speed', 'Role bonus: 50% reduction in module heat damage taken', 'Can fit Assault Damage Controls'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Assault Frigates I', time: '33m' }, { name: 'Mechanics V', time: '5d 22h 13m', level: 1 }, { name: 'Power Grid Management V', time: '5d 22h 13m', level: 1 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }], trainingTime: '23d 21h 53m 20s', variations: ['None'],
    fittings: ['47 MW', '225 tf', '410 GJ', 3, 0, 3, 4, 4, '2 small', '400'], navigation: ['320 m/sec', '3.467', '5.5 AU/s', '5.85 s'], drones: ['75 m³', '25 Mbit/sec'], targeting: ['47.50 km', '6', 'Magnetometric 9 points', '39 m', '550 mm'], structure: ['1,274 HP', '1,216,000 kg', '29,500 m³', '165 m³'], armor: ['1,011 HP', 50, 67.5, 83.75, 10], shields: ['571 HP', 0, 60, 85, 50],
    summary: ['The Utu was commissioned for the eighth Alliance Tournament and is a rare, advanced drone frigate based on the Ishkur. Its drone and tackle bonuses are supported by strong armor and specialized heat-dispersion systems.']
  })
);
