// Serpentis ship records. Keep this file offline and self-contained.
window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'violator', catalogIcon: 'assets/ships/ship_catalog/serpentis/violator.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Violator', faction: 'Serpentis', class: 'Corvette', role: '', price: '6,062,250,000.00 ISK', image: 'assets/ships/serpentis/violator.webp',
    description: 'The Violator is one of the smallest of the Serpentis vessels. Its design was unceremoniously stolen from the Gallente, though its inner workings have been adapted to fit the piratical lifestyle of the Serpentis. In addition to its excellent hybrid damage, it is capable of webbing its opponents and holding them down for a further beating.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Hybrid Turrets'),
        shipCharacteristic('Armor'),
        shipCharacteristic('Stasis Webifying')
      ],
      className: 'Velator Class', bonusHeading: 'Role Bonus', quote: 'From the moment you walk in, control the room.', quoteBy: 'To the Victor, the Spoils by CEO V. Salvador Sarpati',
      intro: 'The Violator is one of the smallest of the Serpentis vessels. Its design was unceremoniously stolen from the Gallente, though its inner workings have been adapted to fit the piratical lifestyle of the Serpentis. In addition to its excellent hybrid damage, it is capable of webbing its opponents and holding them down for a further beating.',
      bonuses: [
        '75% bonus to Small Hybrid Turret damage',
        '22.5% bonus to Small Hybrid Turret tracking speed',
        '30% bonus to Small Hybrid Turret falloff',
        '30% bonus to Stasis Webifier max velocity factor'
      ],
      requiredSkills: [{ name: 'Spaceship Command I' }], variations: ['Velator'],
      masteryTiers: [
        {
          tier: 'I',
          groups: [
            masteryCertificate('Armor Tanking', 'I'),
            masteryCertificate('Core Spaceship Operation', 'I'),
            masteryCertificate('Core Weapon Fitting', 'I'),
            masteryCertificate('Magnetometric Target Management', 'I'),
            masteryCertificate('Navigation', 'I'),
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
            masteryCertificate('Shield Reinforcement', 'V'),
            masteryCertificate('Small Hybrid Turret', 'V'),
            masteryCertificate('Tackling', 'V')
          ]
        }
      ],
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '3'], ['Long Axis', '61 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '275.86' }, values: [['Shield capacity', '200 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '333.33' }, values: [['Armor hitpoints', '225 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '35%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '447.76' }, values: [['Structure hitpoints', '300 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '150.0 GJ'], ['Capacitor recharge time', '1m 7s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.92 s' }, values: [['Maximum velocity', '340 m/sec'], ['Mass', '1,148,000 kg'], ['Inertia modifier', '4.35 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '16.00 km'], ['Max locked targets', '3'], ['Signature radius', '52 m'], ['Scan resolution', '520 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Magnetometric 8 points']] },
        { group: 'Inventory', values: [['Volume', '24,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '135 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '110.0 tf'], ['Powergrid Output', '24.0 MW'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '0'], ['High Power Slots', '2'], ['Medium Power Slots', '2'], ['Low Power Slots', '3']] }
      ],
      summary: ['The Violator is the Serpentis corvette, a ship type formerly known as a rookie ship. It was distributed as a promotion at PAX East 2013.'],
      skills: ['Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Violator article.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'virtuoso', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Virtuoso', faction: 'Serpentis', subgroup: 'Special Edition Covert Ops', className: 'Tristan Class',
    quote: 'Feel nothing, save for the satisfaction of victory.', quoteBy: 'Serpentis Exile booster brochure',
    intro: ['As competing narcotics gangs became a greater concern, Serpentis Corporation commissioned a frigate for elite Guardian Angel strike teams. The ship needed to cross New Eden unseen and be ready to overwhelm local resistance.', 'The result combines strengths of the Nemesis stealth bomber and the Daredevil attack frigate. Stories of its capabilities have spread through the criminal underworld, along with a warning: those who interfere with Serpentis may see a Virtuoso decloak for the last time.'],
    bonuses: ['Covert Ops bonus per skill level: 7.5% bonus to Armor Repairer effectiveness', 'Covert Ops bonus per skill level: 10% bonus to Small Hybrid Turret damage', 'Covert Ops bonus per skill level: 15% bonus to thermal and explosive Torpedo damage', 'Covert Ops bonus per skill level: 5% bonus to thermal and explosive Bomb damage', 'Gallente Frigate bonus per skill level: 10% bonus to Small Hybrid Turret falloff', 'Gallente Frigate bonus per skill level: 20% bonus to Torpedo maximum velocity', 'Minmatar Frigate bonus per skill level: 10% bonus to Stasis Webifier effectiveness', 'Minmatar Frigate bonus per skill level: 10% bonus to Torpedo explosion velocity and flight time', 'Role bonus: 25% reduction in booster side-effect potency', 'Role bonus: 300% bonus to Small Hybrid Turret damage', 'Role bonus: 33% bonus to Torpedo Launcher rate of fire', 'Role bonus: 100% reduction in Cloaking Device CPU requirement', 'Role bonus: 100% reduction in Bomb Launcher powergrid and CPU requirements', 'Role bonus: 99.8% reduction in Torpedo Launcher powergrid requirement', 'Role bonus: 90% reduction in Torpedo Launcher CPU requirement', 'No targeting delay after Cloaking Device deactivation', 'Can fit Covert Ops Cloaking Device, Covert Cynosural Field Generator, and Bomb Launcher', 'Cloak reactivation delay reduced to 15 seconds'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Minmatar Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Covert Ops I', time: '33m' }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }, { name: 'Power Grid Management II', time: '47m', level: 2 }], trainingTime: '35d 16h 33m', variations: ['Tristan', 'Nemesis'],
    fittings: ['39 MW', '230 tf', '400 GJ', 5, 2, 1, 3, 4, '2 small', '400'], navigation: ['350 m/sec', '4', '4.5 AU/s', '7.82 s'], drones: ['0 m³', '0 Mbit/sec'], targeting: ['65.00 km', '6', 'Magnetometric 21 points', '42 m', '425 mm'], structure: ['1,000 HP', '1,410,000 kg', '28,100 m³', '300 m³'], structureExtras: [['Booster capacity', '50 m³']], armor: ['475 HP', 50, 43, 51, 10], shields: ['400 HP', 0, 30, 55, 50],
    summary: ['The Virtuoso was awarded to the top four teams of Alliance Tournament XV. It is a special-edition stealth bomber combining covert operations with attack-frigate combat ability.']
  })
);
