// Generated from the Ship Tree layout. Run npm run generate:ship-hull-labels.
const shipTreeHullLabels = new Map([
  ["Navy Frigate",[72904,17619,37455,72903,17812,37454,17703,72907,37453,72913,17841,37456]],
  ["Navy Destroyer",[73795,91857,73794,91858,73789,91775,73796,91849]],
  ["Navy Cruiser",[29340,17634,29336,17713,29337,17709,29344,17843]],
  ["Logistics Cruiser",[11985,11978,11987,11989,49713]],
  ["Navy Battlecruiser",[33153,72812,95630,33157,72811,95632,33155,72872,95629,72869,33151,95631]],
  ["Navy Battleship",[32309,17636,32311,17732,32305,17726,32307,17728]],
  ["Navy Dreadnought",[73793,73787,73790,73792]],
  ["Mining Frigate",[32880,95862]],
  ["Faction Mining Frigate",[89648]],
  ["Mining Destroyer",[89240]],
  ["Faction Mining Destroyer",[91174,89647]],
  ["Mining Command Destroyer",[89649]],
  ["ORE Hauler",[2998]]
].flatMap(([label, ids]) => ids.map(id => [id, label])));
