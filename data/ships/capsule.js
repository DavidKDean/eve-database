window.shipCatalogSeed.push({
  id: 'capsule',
  name: 'Capsule',
  faction: 'Jovian Directorate',
  class: 'Capsule',
  catalogIcon: 'assets/ships/ship_catalog/jovian_directorate/capsule.webp',
  image: 'assets/ships/jovian_directorate/capsule.webp',
  description: 'A personal escape capsule developed from Jovian technology.',
  price: '',
  notes: '',
  page: {
    statsFromInGameScreenshot: true,
    className: 'Capsule',
    quote: 'Immortality is only the first step.',
    quoteBy: 'Jovian Principal Director Andven Werht',
    intro: 'The Jovian Directorate gave a Caldari corporation the designs for the capsule, changing how pilots control ships and survive their loss.',
    bonusHeading: 'Role Bonus',
    bonuses: ['90% reduction to effective distance traveled for jump fatigue'],
    requiredSkills: [],
    noFlightRequirements: true,
    masteryTiers: [],
    quick: [['Long axis', '3 m']],
    attributes: [
      { group: 'Shield', values: [
        ['Shield capacity', '63 HP'], ['Shield recharge time', '10m 25s'],
        ['EM resistance', '0%'], ['Thermal resistance', '20%'],
        ['Kinetic resistance', '40%'], ['Explosive resistance', '50%']
      ] },
      { group: 'Armor', values: [
        ['Armor hitpoints', '156 HP'], ['EM resistance', '60%'], ['Thermal resistance', '35%'],
        ['Kinetic resistance', '25%'], ['Explosive resistance', '10%']
      ] },
      { group: 'Structure', values: [
        ['Structure hitpoints', '150 HP'], ['EM resistance', '33%'], ['Thermal resistance', '33%'],
        ['Kinetic resistance', '33%'], ['Explosive resistance', '33%']
      ] },
      { group: 'Capacitor', values: [['Capacitor Capacity', '125.0 GJ'], ['Capacitor recharge time', '3m 7s']] },
      { group: 'Navigation', values: [
        ['Align Time', '0.09 s'], ['Maximum velocity', '150 m/sec'], ['Mass', '32,000 kg'],
        ['Inertia modifier', '2×'], ['Ship Warp Speed', '4.00 AU/s'], ['Ansiblex activation cost', '1,000.0 GJ']
      ] },
      { group: 'Targeting', values: [
        ['Signature radius', '25 m'], ['Maximum directional scan range', '14.36 AU'], ['Sensor strength', '3 points']
      ] },
      { group: 'Inventory', values: [['Volume', '1,000.0 m³ (500.0 m³ packaged)']] },
      { group: 'Electronic Resistances', values: [
        ['Capacitor Warfare Resistance', '0%'], ['Sensor Warfare Resistance', '0%'],
        ['Weapon Disruption Resistance', '0%'], ['Stasis Webifier Resistance', '0%']
      ] }
    ],
    summary: ['The Capsule is the starting point on the Ship Tree, before Corvette. It requires no flight skills.'],
    source: 'Capsule information verified against the supplied in-game screenshots.'
  }
});

window.shipCatalogSeed.push({
  id: 'capsule-genolution-auroral-197-variant',
  name: "Capsule - Genolution 'Auroral' 197-variant",
  image: 'assets/ships/jovian_directorate/capsule_genolution_auroral_197_variant.webp',
  catalogIcon: "assets/ships/ship_catalog/jovian_directorate/capsule_genolution_auroral_197_variant.webp",
  page: {
    noShipCharacteristics: true,
    quick: [['Long Axis', '3 m']],
    source: 'Long axis and absence of Ship Characteristics verified against the supplied in-game screenshot.'
  }
});
