// Sansha's Nation ship records. Keep this file offline and self-contained.
window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'immolator', catalogIcon: "assets/ships/ship_catalog/sanshas_nation/immolator.webp", corner: 'assets/icons/ship_badges/green_corner.png', name: 'Immolator', faction: "Sansha's Nation", class: 'Corvette', role: '', price: '', image: 'assets/ships/sanshas_nation/immolator.webp',
    description: 'The Immolator is a Sansha’s Nation corvette designed to introduce new pilots to the Nation. It excels at hitting smaller targets with energy weapons.',
    fitting: '', notes: 'The Immolator was previously used as an Angel Cartel NPC ship called the Styx.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Combat'),
        shipCharacteristic('Energy Turrets'),
        shipCharacteristic('Shields')
      ],
      className: 'Immolator Class', quote: 'True Citizens have earned true comfort.', quoteBy: 'Vizan Ankonin',
      intro: 'The Immolator is a small ship created by Sansha’s Nation for pilots beginning their service to the Nation. It is built to engage smaller targets and strike them hard with energy weapons.',
      bonusGroups: [
        ['Role Bonus', ['100% bonus to Small Energy Turret damage', '22.5% bonus to Small Energy Turret tracking speed', '30% bonus to Small Energy Turret optimal range', '22.5% bonus to Shield Booster amount']]
      ],
      requiredSkills: [{ name: 'Spaceship Command I', time: '8m' }], trainingTime: '8m 20s', variations: ['None'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Radar Target Management', tier),
          masteryCertificate('Shield Tanking', tier),
          masteryCertificate('Small Energy Turret', tier),
          masteryCertificate('Tackling', tier)
        ]
      })),
      quick: [['High slots', '2'], ['Medium slots', '3'], ['Low slots', '2'], ['Long axis', '114 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '310.34' }, values: [['Shield capacity', '225 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '333.33' }, values: [['Armor hitpoints', '225 HP'], ['EM resistance', '50%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '20%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '298.51' }, values: [['Structure hitpoints', '200 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '175.0 GJ'], ['Capacitor recharge time', '1m 10s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.08 s' }, values: [['Maximum velocity', '330 m/sec'], ['Mass', '1,148,000 kg'], ['Inertia modifier', '4.45 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '30.00 km'], ['Max locked targets', '3'], ['Signature radius', '50 m'], ['Scan resolution', '495 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'RADAR 8 points']] },
        { group: 'Inventory', values: [['Volume', '17,400.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '115 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '125.0 tf'], ['Powergrid Output', '27.0 MW'], ['Turret Hardpoints', '1'], ['Launcher Hardpoints', '0'], ['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2']] }
      ],
      summary: ['The Immolator is a Sansha’s Nation corvette, a ship type formerly known as a rookie ship. It was distributed as a promotion at PAX East 2013.'],
      skills: ['Spaceship Command I'],
      source: 'Ship information, attributes, fitting, and mastery groups checked against EVE Online in-game Immolator screenshots.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'imp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Imp', faction: "Sansha's Nation", subgroup: 'Special Edition Interceptors', className: 'Imp Class',
    quote: 'Submission is the only path to survival.', quoteBy: 'Koratama Akkaga',
    intro: ["The Imp is an advanced Sansha's Nation interceptor assigned to forward elements of True Power's feared harvester squadrons. It can penetrate heavy blockades, hunt stragglers, or hold ships until the main force arrives. Like other Sansha technology, it adapts advanced existing hardware for the Nation's purposes, and captured examples have proved usable by capsuleers."],
    bonuses: ['Interceptors bonus per skill level: 15% reduction in Microwarpdrive signature radius penalty', 'Interceptors bonus per skill level: 5% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Caldari Frigate bonus per skill level: 20% bonus to Afterburner velocity bonus', 'Amarr Frigate bonus per skill level: 7.5% bonus to Small Energy Turret tracking speed', 'Role bonus: 250% bonus to Small Energy Turret damage', 'Role bonus: 80% reduction in Propulsion Jamming activation cost', 'Role bonus: 80% reduction in Interdiction Nullifier reactivation delay and maximum lock-range penalty', 'Role bonus: 100% bonus to Interdiction Nullifier duration'],
    requiredSkills: [{ name: 'Caldari Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Interceptors I', time: '33m' }, { name: 'Evasive Maneuvering V', time: '11d 20h 26m', level: 1 }, { name: 'Navigation II', time: '47m', level: 2 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }, { name: 'Amarr Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }], trainingTime: '17h 55m', variations: ['None'],
    fittings: ['50 MW', '180 tf', '450 GJ', 3, 0, 2, 4, 4, '2 small', '400'], navigation: ['450 m/sec', '3.3', '8 AU/s', '4.1 s'], drones: ['0 m³', '0 Mbit/sec'], targeting: ['40.00 km', '6', 'RADAR 15 points', '35 m', '800 mm'], structure: ['500 HP', '900,000 kg', '28,600 m³', '150 m³'], armor: ['500 HP', 50, 55, 25, 10], shields: ['1,000 HP', 0, 30, 40, 50],
    summary: ['The Imp was awarded to the top four teams of Alliance Tournament XIII.']
  })
);
