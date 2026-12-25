const fs = require('node:fs');
const path = require('node:path');
const { packCatalogueData, unpackCatalogueData } = require('./catalogue-payload');
const [systemsFile, gatesFile, regionsFile, constellationsFile, starsFile, planetsFile] = process.argv.slice(2);
const dataDirectory = path.join(__dirname, '../../data');
const pack = data => JSON.stringify(packCatalogueData(data));

function writeSystemDetails({ systems, regions }) {
  const regionIds = Object.keys(regions);
  const regionIndexes = new Map(regionIds.map((id, index) => [Number(id), index]));
  const details = {
    regions: regionIds.map(id => regions[id]),
    systems: systems.map(([id, name, regionId, , , , security]) => [id, regionIndexes.get(regionId) ?? -1, security, name])
      .sort((a, b) => a[3].localeCompare(b[3], 'en'))
  };
  fs.writeFileSync(path.join(dataDirectory, 'combat-system-details.js'),
    'window.eveCombatSystemDetails = ' + pack(details) + ';\n');
}

if (systemsFile === '--system-details-only') {
  const source = fs.readFileSync(path.join(dataDirectory, 'combat-map.js'), 'utf8');
  const payload = JSON.parse(source.trim().replace(/^window\.eveCombatMapData = /, '').replace(/;$/, ''));
  const data = typeof payload === 'string' ? unpackCatalogueData(payload) : payload;
  writeSystemDetails(data);
  process.exit(0);
}
if (!planetsFile) throw new Error('Usage: node scripts/data/update-combat-map.js <systems> <gates> <regions> <constellations> <stars> <planets>');

const read = file => fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
const unit = 1e14;
const astronomicalUnit = 149_597_870_700;
const stars = new Map(read(starsFile).map(star => [star.starID,
  [star.statistics?.spectralClass ?? null, star.statistics?.temperature ?? null]]));
const planetDetails = new Map();
for (const planet of read(planetsFile)) {
  if (!planetDetails.has(planet.solarSystemID)) planetDetails.set(planet.solarSystemID, { counts: {}, radius: 0 });
  const details = planetDetails.get(planet.solarSystemID);
  details.counts[planet.typeID] = (details.counts[planet.typeID] ?? 0) + 1;
  details.radius = Math.max(details.radius, planet.statistics?.orbitRadius ?? 0);
}
const systems = read(systemsFile).map(system => {
  const { solarSystemID, name, position, position2D, regionID, securityStatus } = system;
  const x = position2D?.x ?? position?.x;
  const y = position2D?.y ?? position?.z;
  const hasPosition = Number.isFinite(x) && Number.isFinite(y);
  const planets = planetDetails.get(solarSystemID);
  return [solarSystemID, name.en, regionID, hasPosition ? Math.round(x / unit) : null,
    hasPosition ? Math.round(y / unit) : null, Boolean(position2D), Number(securityStatus.toFixed(2)),
    system.planetIDs?.length ?? 0, system.stargateIDs?.length ?? 0, system.constellationID,
    stars.get(system.starID) ?? null, planets?.counts ?? null,
    planets?.radius ? Number((planets.radius / astronomicalUnit).toFixed(1)) : null,
    position && [position.x, position.y, position.z].every(Number.isFinite)
      ? [position.x, position.y, -position.z].map(value => Math.round(value / unit)) : null];
});
const gates = read(gatesFile).flatMap(gate =>
  gate.solarSystemID < gate.destination.solarSystemID ? [[gate.solarSystemID, gate.destination.solarSystemID]] : []);
const regions = Object.fromEntries(read(regionsFile).map(region => [region.regionID, region.name.en]));
const constellations = Object.fromEntries(read(constellationsFile).map(region => [region.constellationID, region.name.en]));
const output = 'window.eveCombatMapData = ' + pack({ systems, gates, regions, constellations }) + ';\n';
fs.writeFileSync(path.join(dataDirectory, 'combat-map.js'), output);
writeSystemDetails({ systems, regions });
console.log(`Generated ${systems.length} systems and ${gates.length} gate connections.`);
