// Blood Raiders ship records. Keep this file offline and self-contained.
window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'hematos', catalogIcon: 'assets/ships/ship_catalog/blood_raiders/hematos.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Hematos', faction: 'Blood Raiders', class: 'Corvette', role: '', price: '', image: 'assets/ships/blood_raiders/hematos.webp',
    description: 'The Hematos is one of the smallest Blood Raider vessels in existence, though that doesn\'t make its appearance any less terrifying to the hapless innocents it may encounter. Like a spider, it is built to trap and drain any victim careless enough to wander into its clutches.',
    fitting: '', notes: 'The Hematos was distributed as a promotion at PAX East 2013.',
    page: {
      statsFromInGameScreenshot: true,
      className: 'Hematos Class', bonusHeading: 'Role Bonus', quote: 'Yet if we are worthy\nWhy must we be weak?', quoteBy: 'Sanicanonical Scriptures, Confessions of Molok 12:1',
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Disruption'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Energy Destabilization'),
        shipCharacteristic('Stasis Webifying')
      ],
      intro: 'The Hematos is one of the smallest Blood Raider vessels in existence, though that doesn\'t make its appearance any less terrifying to the hapless innocents it may encounter. Like a spider, it is built to trap and drain any victim careless enough to wander into its clutches.',
      bonuses: [
        '100% bonus to Small Energy Turret damage',
        '30% reduction in Small Energy Turret activation cost',
        '45% bonus to Energy Nosferatu and Energy Neutralizer drain amount',
        '30% bonus to Stasis Webifier max velocity factor'
      ],
      requiredSkills: [{ name: 'Spaceship Command I', time: '8m' }], trainingTime: '8m 20s', variations: ['Impairor'],
      masteryTiers: [
        {
          tier: 'I',
          groups: [
            masteryCertificate('Armor Tanking', 'I'),
            masteryCertificate('Capacitor Emission', 'I'),
            masteryCertificate('Core Spaceship Operation', 'I'),
            masteryCertificate('Core Weapon Fitting', 'I'),
            masteryCertificate('Navigation', 'I'),
            masteryCertificate('Radar Target Management', 'I'),
            masteryCertificate('Small Energy Turret', 'I'),
            masteryCertificate('Tackling', 'I')
          ]
        },
        {
          tier: 'II',
          groups: [
            masteryCertificate('Armor Tanking', 'II'),
            masteryCertificate('Capacitor Emission', 'II'),
            masteryCertificate('Core Spaceship Operation', 'II'),
            masteryCertificate('Core Weapon Fitting', 'II'),
            masteryCertificate('Navigation', 'II'),
            masteryCertificate('Radar Target Management', 'II'),
            masteryCertificate('Small Energy Turret', 'II'),
            masteryCertificate('Tackling', 'II')
          ]
        },
        {
          tier: 'III',
          groups: [
            masteryCertificate('Armor Tanking', 'III'),
            masteryCertificate('Capacitor Emission', 'III'),
            masteryCertificate('Core Spaceship Operation', 'III'),
            masteryCertificate('Core Weapon Fitting', 'III'),
            masteryCertificate('Navigation', 'III'),
            masteryCertificate('Radar Target Management', 'III'),
            masteryCertificate('Small Energy Turret', 'III'),
            masteryCertificate('Tackling', 'III')
          ]
        },
        {
          tier: 'IV',
          groups: [
            masteryCertificate('Armor Tanking', 'IV'),
            masteryCertificate('Capacitor Emission', 'IV'),
            masteryCertificate('Core Spaceship Operation', 'IV'),
            masteryCertificate('Core Weapon Fitting', 'IV'),
            masteryCertificate('Navigation', 'IV'),
            masteryCertificate('Radar Target Management', 'IV'),
            masteryCertificate('Small Energy Turret', 'IV'),
            masteryCertificate('Tackling', 'IV')
          ]
        },
        {
          tier: 'V',
          groups: [
            masteryCertificate('Armor Tanking', 'V'),
            masteryCertificate('Capacitor Emission', 'V'),
            masteryCertificate('Core Spaceship Operation', 'V'),
            masteryCertificate('Core Weapon Fitting', 'V'),
            masteryCertificate('Navigation', 'V'),
            masteryCertificate('Radar Target Management', 'V'),
            masteryCertificate('Shield Reinforcement', 'V'),
            masteryCertificate('Small Energy Turret', 'V'),
            masteryCertificate('Tackling', 'V')
          ]
        }
      ],
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2'], ['Long Axis', '55 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '241.38' }, values: [['Shield capacity', '175 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '370.37' }, values: [['Armor hitpoints', '250 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '410.45' }, values: [['Structure hitpoints', '275 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '210.0 GJ'], ['Capacitor recharge time', '1m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.08 s' }, values: [['Maximum velocity', '310 m/sec'], ['Mass', '1,148,000 kg'], ['Inertia modifier', '4.45 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '24.00 km'], ['Max locked targets', '4'], ['Signature radius', '48 m'], ['Scan resolution', '580 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 8 points']] },
        { group: 'Inventory', values: [['Volume', '28,100.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '115 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '105.0 tf'], ['Powergrid Output', '30.0 MW'], ['Turret Hardpoints', '1'], ['Launcher Hardpoints', '0'], ['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2']] }
      ],
      summary: ['The Hematos is the Blood Raiders corvette, a ship type once known as a rookie ship. It was distributed as a promotion at PAX East 2013.'],
      skills: ['Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Hematos article.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'caedes', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Caedes', faction: 'Blood Raiders', subgroup: 'Special Edition Covert Ops', className: 'Cruor Class',
    quote: 'The Great Truth can only be approached by those who master all the ways of power.', quoteBy: "Sanicanonical Scriptures, Omir Sarikusa's meditation on a Crimson Chalice, 10th Session",
    intro: ['Terror and murder are tools in service of the Great Truth, but they are not ends in themselves. When fear serves the cause, the weak may be cowed by violence; yet the greatest terror can also come from a hidden blade and whispers from the shadows.', 'The Great Truth cannot be approached by bloodthirsty fools or unreasoning murderers; they cannot advance along its path.'],
    bonuses: ['Covert Ops bonus per skill level: 10% bonus to Core and Combat Scanner Probe strength', 'Covert Ops bonus per skill level: 25% bonus to Energy Nosferatu and Energy Neutralizer falloff range', 'Minmatar Frigate bonus per skill level: 20% bonus to Stasis Webifier range', 'Minmatar Frigate bonus per skill level: 20% reduction in Cloaking Device CPU requirement', 'Amarr Frigate bonus per skill level: 20% bonus to Energy Nosferatu and Energy Neutralizer drain amount', 'Amarr Frigate bonus per skill level: 25% bonus to Small Energy Turret falloff range', 'Role bonus: 400% bonus to Small Energy Turret damage', 'Role bonus: +10 virus strength to Relic and Data Analyzers', 'Can fit Covert Ops Cloaking Device and Covert Cynosural Field Generator', 'No targeting delay after Cloaking Device deactivation', 'Cloak reactivation delay reduced to 5 seconds', 'Energy Nosferatu fitted to this ship drains the target capacitor regardless of the Caedes pilot’s capacitor level'],
    requiredSkills: [{ name: 'Minmatar Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Amarr Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Covert Ops I', time: '33m' }, { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }, { name: 'Power Grid Management II', time: '47m', level: 2 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }], trainingTime: '35d 16h 33m', variations: ['Cruor'],
    fittings: ['60 MW', '190 tf', '500 GJ', 4, 0, 1, 3, 5, '2 small', '400'], navigation: ['375 m/sec', '3.6', '8 AU/s', '5.99 s'], drones: ['30 m³', '10 Mbit/sec'], targeting: ['42.50 km', '7', 'RADAR 22 points', '35 m', '650 mm'], structure: ['550 HP', '1,200,000 kg', '28,600 m³', '170 m³'], structureExtras: [['Corpse capacity', '60 m³']], armor: ['800 HP', 50, 35, 25, 30], shields: ['500 HP', 0, 20, 40, 60],
    summary: ['The Caedes was awarded to the winner of Alliance Tournament XIV alongside the Rabisu. Only 25 of each ship were distributed, making it a rare collector’s hull.']
  })
);
