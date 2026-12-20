// Angel Cartel ship records. Keep this file offline and self-contained.
window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'echo', catalogIcon: 'assets/ships/ship_catalog/angel_cartel/echo.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Echo', faction: 'Angel Cartel', class: 'Corvette', role: '', price: '4,426,428,571.43 ISK', image: 'assets/ships/angel_cartel/echo.webp',
    description: 'The Echo is an Angel Cartel corvette designed to be difficult to track in combat while remaining a threat. It is built for fast attacks and quick escapes.',
    fitting: '', notes: 'The Echo was reworked for its PAX East 2013 promotional release. Before then, operating it required Jove Frigate V, a skill unavailable to players.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small'),
        shipCharacteristic('Attack'),
        shipCharacteristic('Projectile Turrets'),
        shipCharacteristic('Armor or Shields')
      ],
      className: 'Echo Class', quote: 'First steps can be the most punishing.', quoteBy: 'Trald Vukenda',
      intro: 'The Echo is a small Angel Cartel vessel designed to be overlooked amid the confusion of battle while still posing a serious threat. Its approach is to charge in with its guns, then withdraw before larger ships can trap it.',
      bonusGroups: [
        ['Role Bonus', ['50% bonus to Small Projectile Turret damage', '22.5% bonus to Small Projectile Turret tracking speed', '22.5% bonus to Small Projectile Turret falloff', '22.5% bonus to Small Projectile Turret optimal range']]
      ],
      requiredSkills: [{ name: 'Spaceship Command I', time: '8m' }], trainingTime: '8m 20s', variations: ['None'],
      masteryTiers: ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
        tier,
        groups: [
          ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
          masteryCertificate('Core Spaceship Operation', tier),
          masteryCertificate('Core Weapon Fitting', tier),
          masteryCertificate('Ladar Target Management', tier),
          masteryCertificate('Navigation', tier),
          masteryCertificate('Shield Tanking', tier),
          masteryCertificate('Small Projectile Turret', tier),
          masteryCertificate('Tackling', tier)
        ]
      })),
      quick: [['High slots', '2'], ['Medium slots', '3'], ['Low slots', '2'], ['Long axis', '105 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '310.34' }, values: [['Shield capacity', '225 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '296.30' }, values: [['Armor hitpoints', '200 HP'], ['EM resistance', '60%'], ['Thermal resistance', '35%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '335.82' }, values: [['Structure hitpoints', '225 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '125.0 GJ'], ['Capacitor recharge time', '1m 2s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '6.98 s' }, values: [['Maximum velocity', '360 m/sec'], ['Mass', '1,157,000 kg'], ['Inertia modifier', '4.35 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '22.00 km'], ['Max locked targets', '3'], ['Signature radius', '46 m'], ['Scan resolution', '555 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'LADAR 7 points']] },
        { group: 'Inventory', values: [['Volume', '17,660.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '120 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '105.0 tf'], ['Powergrid Output', '22.0 MW'], ['Turret Hardpoints', '2'], ['Launcher Hardpoints', '1'], ['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2']] }
      ],
      summary: ['The Echo is an Angel Cartel corvette, a ship type formerly known as a rookie ship. It is provided to help new pilots learn the Cartel’s fleet combat doctrine and tactics.'],
      skills: ['Spaceship Command I'],
      source: 'Ship information, attributes, fitting, and mastery groups checked against EVE Online in-game Echo screenshots.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'chremoas', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Chremoas', faction: 'Angel Cartel', subgroup: 'Special Edition Covert Ops', className: 'Chremoas Class',
    quote: "Forget how intimidating it looks; it's what you don't see that will kill you.", quoteBy: 'Trald Vukenda',
    intro: ["The Chremoas is the Angel Cartel's covert-ops design, but it is also a capable combat ship. It combines a covert cloak, advanced targeting systems normally associated with stealth bombers, and ample mid slots to choose and control favorable engagements. By the time it decloaks, the fight may already be over."],
    bonuses: ['Covert Ops bonus per skill level: 20% reduction in Cloaking Device CPU requirement', 'Covert Ops bonus per skill level: 10% bonus to Core and Combat Scanner Probe strength', 'Gallente Frigate bonus per skill level: 15% bonus to Small Projectile Turret tracking speed', 'Minmatar Frigate bonus per skill level: 10% bonus to Small Projectile Turret optimal range and falloff', 'Role bonus: 200% bonus to Small Projectile Turret damage', 'Role bonus: +10 virus strength to Relic and Data Analyzers', 'Can fit Covert Ops Cloaking Device and Covert Cynosural Field Generator', 'No targeting delay after Cloaking Device deactivation', 'Cloak reactivation delay reduced to 5 seconds', 'Role bonus: 140% bonus to warp speed and warp acceleration', 'Role bonus: 75% reduction in projectile weapon reload time'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Minmatar Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Covert Ops I', time: '33m' }, { name: 'Electronics Upgrades V', time: '11d 20h 26m', level: 1 }, { name: 'CPU Management II', time: '47m', level: 2 }, { name: 'Power Grid Management II', time: '47m', level: 2 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }], trainingTime: '35d 19h 54m 20s', variations: ['None'],
    fittings: ['45 MW', '275 tf', '365 GJ', 3, 1, 2, 5, 3, '3 small', '400'], navigation: ['440 m/sec', '3.12', '8 AU/s', '4.02 s'], drones: ['30 m³', '15 Mbit/sec'], targeting: ['57.50 km', '7', 'LADAR 21 points', '30 m', '750 mm'], structure: ['450 HP', '930,000 kg', '28,000 m³', '190 m³'], armor: ['450 HP', 80, 51.25, 25, 10], shields: ['500 HP', 50, 40, 40, 50], structureExtras: [['Booster capacity', '50 m³']],
    summary: ['The Chremoas is an Alliance Tournament prize ship that brings together covert travel, advanced targeting, and strong combat ability in a rare Angel Cartel frigate.']
  })
);
