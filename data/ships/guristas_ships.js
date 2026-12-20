// Guristas ship records. Keep this file offline and self-contained.
const guristasMissileDroneMasteryTiers = ['I', 'II', 'III', 'IV', 'V'].map(tier => ({
  tier,
  groups: [
    ...(tier === 'V' ? [masteryCertificate('Armor Reinforcement', tier)] : []),
    masteryCertificate('Core Spaceship Operation', tier),
    masteryCertificate('Core Weapon Fitting', tier),
    masteryCertificate('Gravimetric Target Management', tier),
    masteryCertificate('Light Drones', tier),
    masteryCertificate('Navigation', tier),
    masteryCertificate('Shield Tanking', tier),
    masteryCertificate('Small Missiles', tier),
    masteryCertificate('Tackling', tier)
  ]
}));

window.shipCatalogSeed = window.shipCatalogSeed || [];
window.shipCatalogSeed.push(
  {
    id: 'taipan', catalogIcon: 'assets/ships/ship_catalog/guristas/taipan.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Taipan', faction: 'Guristas', class: 'Corvette', role: '', price: '', image: 'assets/ships/guristas/taipan.webp',
    description: 'The Taipan is one of the smaller types of Gurista vessels. While the design is based on a pre-existing Caldari ship type – the Guristas delight in stealing anything they can from their hated enemies – its internal workings have been heavily modified. Not content to rely on the Caldari’s focus on missile combat, the Guristas have added the drone power of the Gallente.',
    fitting: '', notes: 'Taipans are a group of highly venomous snake species native to New Guinea and Australia.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [
        shipCharacteristic('Small', 'Primarily fitted with small modules.'),
        shipCharacteristic('Combat', 'Suited to frontline combat.'),
        shipCharacteristic('Missiles'),
        shipCharacteristic('Drones'),
        shipCharacteristic('Shields')
      ],
      className: 'Ibis Class', bonusHeading: 'Role Bonus', quote: 'Come out swinging.', quoteBy: 'Jirai “Fatal” Laitanen',
      intro: 'The Taipan is one of the smaller types of Gurista vessels. While the design is based on a pre-existing Caldari ship type – the Guristas delight in stealing anything they can from their hated enemies – its internal workings have been heavily modified. Not content to rely on the Caldari’s focus on missile combat, the Guristas have added the drone power of the Gallente.',
      bonuses: [
        '50% bonus to Light Missile and Rocket max velocity',
        '12% bonus to all shield resistances',
        '30% bonus to Drone hitpoints, damage and mining yield',
        '25% bonus to Drone max velocity'
      ],
      requiredSkills: [{ name: 'Spaceship Command I' }], variations: ['Ibis'],
      masteryTiers: guristasMissileDroneMasteryTiers,
      quick: [['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2'], ['Long Axis', '68 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '344.83' }, values: [['Shield capacity', '250 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '259.26' }, values: [['Armor hitpoints', '175 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '373.13' }, values: [['Structure hitpoints', '250 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '130.0 GJ'], ['Capacitor recharge time', '1m 5s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '7.26 s' }, values: [['Maximum velocity', '295 m/sec'], ['Mass', '1,163,000 kg'], ['Inertia modifier', '4.5 x'], ['Ansiblex activation cost', '1000.0 GJ'], ['Ship Warp Speed', '3.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '20.00 km'], ['Max locked targets', '3'], ['Signature radius', '50 m'], ['Scan resolution', '530 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 9 points']] },
        { group: 'Drones', values: [['Drone capacity', '15 m³'], ['Drone bandwidth', '15 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '15,000.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '1215 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '115.0 tf'], ['Powergrid Output', '23.0 MW'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '2'], ['High Power Slots', '2'], ['Medium Power Slots', '3'], ['Low Power Slots', '2'], ['Drones', '15.0 m³']] }
      ],
      summary: ['The Taipan is a Guristas corvette, a ship type formerly known as a rookie ship. It was distributed as a promotion at PAX East 2013.'],
      skills: ['Spaceship Command I'],
      source: 'Adapted from the EVE University Wiki Taipan article.'
    }
  },
  {
    id: 'worm', catalogIcon: 'assets/ships/ship_catalog/guristas/worm.webp', corner: 'assets/icons/ship_badges/green_corner.png', name: 'Worm', faction: 'Guristas', class: 'Frigate', subgroup: 'Pirate Faction Frigates', role: '', price: '68,231,631.79 ISK', image: 'assets/ships/guristas/worm.webp',
    description: 'The Worm is a Guristas combat frigate based on the Merlin. It combines missiles and reinforced shields with bonuses to light combat drones.',
    fitting: '', notes: 'No additional notes are listed for this ship.',
    page: {
      statsFromInGameScreenshot: true,
      characteristics: [shipCharacteristic('Small'), shipCharacteristic('Combat'), shipCharacteristic('Missiles'), shipCharacteristic('Drones'), shipCharacteristic('Shields')],
      className: 'Merlin Class',
      quote: 'One of ours beats two of yours.',
      quoteBy: 'Korako “The Rabbit” Kosakami',
      intro: 'Korako “The Rabbit” Kosakami steals Caldari ship designs and modifies them for use against their creators. The Worm adapts the familiar Merlin hull into a heavily shielded frigate that fights with missiles and light combat drones.',
      bonusGroups: [
        ['Gallente Frigate bonuses (per skill level)', ['10% bonus to kinetic and thermal missile damage']],
        ['Caldari Frigate bonuses (per skill level)', ['4% bonus to all shield resistances']],
        ['Role Bonus', ['300% bonus to Light Combat Drone damage and hitpoints']]
      ],
      requiredSkills: [
        { name: 'Gallente Frigate III' },
        { name: 'Spaceship Command I', level: 1 },
        { name: 'Caldari Frigate III' },
        { name: 'Spaceship Command I', level: 1 }
      ],
      variations: ['Merlin', 'Hawk', 'Harpy'],
      masteryTiers: guristasMissileDroneMasteryTiers,
      quick: [['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Long Axis', '96 m']],
      attributes: [
        { group: 'Shield', headerStat: { label: 'EHP', value: '1,144.83' }, values: [['Shield capacity', '830 HP'], ['Shield recharge time', '10m 25s'], ['EM resistance', '0%'], ['Thermal resistance', '20%'], ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']] },
        { group: 'Armor', headerStat: { label: 'EHP', value: '740.74' }, values: [['Armor hitpoints', '500 HP'], ['EM resistance', '50%'], ['Thermal resistance', '45%'], ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']] },
        { group: 'Structure', headerStat: { label: 'EHP', value: '925.37' }, values: [['Structure hitpoints', '620 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'], ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']] },
        { group: 'Capacitor', values: [['Capacitor Capacity', '380.0 GJ'], ['Capacitor recharge time', '3m 32s']] },
        { group: 'Navigation', headerStat: { label: 'Align Time', value: '5.17 s' }, values: [['Maximum velocity', '320 m/sec'], ['Mass', '981,000 kg'], ['Inertia modifier', '3.8 x'], ['Ansiblex activation cost', '4000.0 GJ'], ['Ship Warp Speed', '5.00 AU/s']] },
        { group: 'Targeting', values: [['Maximum target range', '30.00 km'], ['Max locked targets', '5'], ['Signature radius', '40 m'], ['Scan resolution', '650 mm'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', 'Gravimetric 15 points']] },
        { group: 'Drones', values: [['Drone capacity', '25 m³'], ['Drone bandwidth', '10 Mbit/sec']] },
        { group: 'Inventory', values: [['Volume', '16,500.0 m³ (2,500.0 m³ Packaged)'], ['Capacity', '130 m³']] },
        { group: 'Electronic Resistances', values: [['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'], ['Stasis Webifier Resistance', '0%'], ['Weapon Disruption Resistance', '0%']] },
        { group: 'Fitting', values: [['CPU Output', '160.0 tf'], ['Powergrid Output', '40.0 MW'], ['Calibration', '350 points'], ['Turret Hardpoints', '0'], ['Launcher Hardpoints', '3'], ['High Power Slots', '3'], ['Medium Power Slots', '4'], ['Low Power Slots', '2'], ['Small Rig Slots', '3'], ['Drones', '25.0 m³']] }
      ],
      summary: ['The Worm combines the Merlin hull’s shield defenses with three missile hardpoints and a strong role bonus to light combat drones.'],
      source: 'Stats and skills verified from EVE Online in-game screenshots.'
    }
  }
);

window.shipCatalogSeed.push(
  makeVariantShip({
    id: 'sidewinder', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Sidewinder', faction: 'Guristas', subgroup: 'Special Edition Covert Ops', className: 'Pacifier Class',
    quote: 'Less nee naw nee naw, more hush hush.', quoteBy: 'Estamel Tharchon',
    intro: ['After CONCORD donated ships as prizes for Alliance Tournament XX, a chain of shell companies shifted sponsorship of the anniversary event to the Guristas. Korako “The Rabbit” Kosakami turned the resulting publicity and profit into an opportunity to alter the donated ships.', 'The Rabbit enlisted a turncoat Caldari Navy commander to reverse-engineer the Pacifier’s security-status restrictions, turning CONCORD’s own pilot-verification systems against it. Combined with costly modifications, the result is a showcase of Guristas engineering.'],
    bonuses: ['Amarr Frigate bonus per skill level: 10% bonus to Small Energy Turret optimal range', 'Caldari Frigate bonus per skill level: 10% bonus to Light Missile and Rocket flight time', 'Caldari Frigate bonus per skill level: 4% bonus to all shield resistances', 'Gallente Frigate bonus per skill level: 7.5% bonus to Small Hybrid Turret tracking speed', 'Minmatar Frigate bonus per skill level: 10% bonus to Small Projectile Turret falloff', 'Covert Ops bonus per skill level: 15% bonus to Core and Combat Scanner Probe strength', 'Covert Ops bonus per skill level: 10% reduction in Survey Probe flight time', 'Covert Ops bonus per skill level: 15% bonus to warp speed and acceleration', 'Role bonus: 100% reduction in Cloaking Device CPU requirement', 'Role bonus: +10 virus strength to Relic and Data Analyzers', 'Can fit Covert Ops Cloaking Device and Covert Cynosural Field Generator', 'Cloak reactivation delay reduced to 5 seconds', 'No targeting delay after Cloaking Device deactivation', 'Role bonus: 150% bonus to Light Combat Drone damage and hitpoints', 'Weapon damage increases with negative security status, up to a 75% bonus'],
    requiredSkills: [], trainingTime: '', variations: ['None'],
    fittings: ['70 MW', '265 tf', '400 GJ', 5, 4, 4, 5, 4, '2 small', '400'], navigation: ['375 m/sec', '3.2', '8 AU/s', '6.21 s'], drones: ['25 m³', '10 Mbit/sec'], targeting: ['55.00 km', '7', 'Gravimetric 25 points', '30 m', '800 mm'], structure: ['325 HP', '1,400,000 kg', '20,000 m³', '200 m³'], armor: ['700 HP', 33, 33, 33, 33], shields: ['700 HP', 33, 33, 33, 33],
    summary: ['The Sidewinder, Cobra, and Python were prize ships for Alliance Tournament XX. A total of 385 ships were awarded: 154 each of the Sidewinder and Cobra, and 77 Pythons.'], notes: 'The Sidewinder is based on the Pacifier.'
  }),
  makeVariantShip({
    id: 'whiptail', corner: 'assets/icons/ship_badges/orange_corner.png', name: 'Whiptail', faction: 'Guristas', subgroup: 'Special Edition Interceptors', className: 'Whiptail Class',
    quote: "Surround 'em, stomp 'em, move on.", quoteBy: 'Thon Eney',
    intro: ['When The Scope asked in late YC115 whether Kaalakiota had built the perfect interceptor, most observers treated the headline as an attempt to attract readers.', 'The Rabbit took the question as a personal challenge.'],
    bonuses: ['Interceptors bonus per skill level: 15% reduction in Microwarpdrive signature radius penalty', 'Interceptors bonus per skill level: 5% bonus to Warp Scrambler and Warp Disruptor optimal range', 'Gallente Frigate bonus per skill level: 10% bonus to kinetic and thermal missile damage', 'Caldari Frigate bonus per skill level: 4% bonus to all shield resistances', 'Role bonus: 375% bonus to Light Combat Drone damage and hitpoints', 'Role bonus: 80% reduction in Propulsion Jamming activation cost', 'Role bonus: 80% reduction in Interdiction Nullifier reactivation delay and maximum lock-range penalty', 'Role bonus: 100% bonus to Interdiction Nullifier duration'],
    requiredSkills: [{ name: 'Gallente Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Caldari Frigate V', time: '11d 20h 26m' }, { name: 'Spaceship Command I', time: '8m', level: 1 }, { name: 'Interceptors I', time: '33m' }, { name: 'Evasive Maneuvering V', time: '11d 20h 26m', level: 1 }, { name: 'Navigation II', time: '47m', level: 2 }, { name: 'Spaceship Command III', time: '4h 26m', level: 1 }], trainingTime: '35d 19h 7m', variations: ['None'],
    fittings: ['35 MW', '160 tf', '355 GJ', 3, 2, 0, 4, 4, '2 small', '400'], navigation: ['430 m/sec', '3.7', '8 AU/s', '5.13 s'], drones: ['40 m³', '10 Mbit/sec'], targeting: ['32.50 km', '5', 'Gravimetric 15 points', '35 m', '900 mm'], structure: ['400 HP', '1,000,000 kg', '18,000 m³', '150 m³'], armor: ['400 HP', 50, 55, 25, 10], shields: ['550 HP', 0, 30, 40, 50],
    summary: ['The Whiptail was awarded to the top four teams of Alliance Tournament XII. Without a strong drone-speed bonus, even Warrior IIs struggle to keep up with it.']
  })
);
