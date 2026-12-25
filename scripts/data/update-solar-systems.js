const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { packCatalogueData } = require('./catalogue-payload');

const input = process.argv[2];
const output = path.join(__dirname, '../../data/solar-systems');
const au = 149_597_870_700;
const shards = 128;

function table(name) {
  return readline.createInterface({
    input: fs.createReadStream(path.join(input, name + '.jsonl')), crlfDelay: Infinity
  });
}

async function main() {
  if (!input) throw new Error('Usage: node scripts/data/update-solar-systems.js <CCP JSONL directory>');
  const systems = new Map();
  const names = new Map();
  const operations = new Map();
  const orbits = new Map();
  const stations = {};
  for await (const line of table('mapSolarSystems')) {
    const record = JSON.parse(line);
    systems.set(record.solarSystemID, []);
    names.set(record.solarSystemID, record.name.en);
  }
  for await (const line of table('npcCorporations')) {
    const record = JSON.parse(line);
    names.set(record.corporationID ?? record.npcCorporationID, record.name.en);
  }
  for await (const line of table('stationOperations')) {
    const record = JSON.parse(line);
    operations.set(record.operationID, record.operationName.en);
  }

  const objects = [
    ['mapStars', 'starID', 'star'],
    ['mapPlanets', 'planetID', 'planet'],
    ['mapMoons', 'moonID', 'moon'],
    ['mapAsteroidBelts', 'asteroidBeltID', 'belt'],
    ['npcStations', 'stationID', 'station'],
    ['mapStargates', 'stargateID', 'stargate']
  ];
  let count = 0;
  for (const [file, key, kind] of objects) {
    for await (const line of table(file)) {
      const record = JSON.parse(line);
      const entries = systems.get(record.solarSystemID);
      if (!entries || (!record.position && kind !== 'star')) continue;
      const { x = 0, y = 0, z = 0 } = record.position ?? {};
      if (![x, y, z].every(Number.isFinite)) continue;
      const coordinates = [x, y, z].map(value => Number((value / au).toFixed(7)));
      let label = record.name?.en;
      if (kind === 'planet') {
        let number = record.celestialIndex;
        let roman = '';
        for (const [value, symbol] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) {
          while (number >= value) {
            roman += symbol;
            number -= value;
          }
        }
        orbits.set(record.planetID, names.get(record.solarSystemID) + ' ' + roman);
      }
      if (kind === 'moon') orbits.set(record.moonID, orbits.get(record.orbitID) + ' - Moon ' + record.orbitIndex);
      if (kind === 'station') {
        label ??= [names.get(record.ownerID), record.useOperationName && operations.get(record.operationID)]
          .filter(Boolean).join(' ');
        stations[record.stationID] = record.name?.en || [orbits.get(record.orbitID), label].filter(Boolean).join(' - ');
      }
      const destination = record.destination?.solarSystemID ?? null;
      if (kind === 'stargate') label ??= names.get(destination);
      const index = kind === 'moon' || kind === 'belt' ? record.orbitIndex : record.celestialIndex;
      const entry = [record[key], kind, ...coordinates, record.orbitID ?? null, index ?? null,
        record.typeID, label || null, record.radius ? Math.round(record.radius / 1000) : null, destination];
      if (kind === 'moon') entry.push(record.statistics?.orbitRadius / au || null);
      entries.push(entry);
      count++;
    }
  }

  fs.writeFileSync(path.join(output, '../station-names.json'), JSON.stringify(stations) + '\n');
  if (process.argv.includes('--stations-only')) return;
  const batches = Array.from({ length: shards }, () => ({}));
  for (const [id, entries] of systems) if (entries.length) batches[id % shards][id] = entries;
  fs.mkdirSync(output, { recursive: true });
  batches.forEach((batch, index) => {
    fs.writeFileSync(path.join(output, `${index}.js`),
      `(window.eveSolarSystemShards ??= {})[${index}] = ${JSON.stringify(packCatalogueData(batch))};\n`);
  });
  console.log(`Generated ${count.toLocaleString()} positioned objects across ${systems.size.toLocaleString()} systems.`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
