const shipAttributeShardCount = 16;

function renderShipAttributeData(ships) {
  // Keep the dictionary and its numeric references in the same lazy download.
  const shards = new Map();
  const pages = ships.map(ship => {
    const index = ship.typeId % shipAttributeShardCount;
    if (!shards.has(index)) shards.set(index, { labels: [], rows: {} });
    const { labels, rows } = shards.get(index);
    function intern(label) {
      const id = labels.indexOf(label);
      return id === -1 ? labels.push(label) - 1 : id;
    }
    const { attributes, ...page } = ship.page;
    const sensorStrength = attributes.find(({ group }) => group === 'Targeting')
      ?.values.find(([label]) => label === 'Sensor strength')?.[1];
    const groups = attributes.map(({ group, values, headerStat }) => {
      const row = [intern(group), values.map(([label, ...fields]) => [intern(label), ...fields])];
      if (headerStat) row.push([intern(headerStat.label), headerStat.value]);
      return row;
    });
    rows[ship.typeId] = groups;
    return { ...ship, page: { ...page, baseSensorStrength: sensorStrength ?? null } };
  });
  const setup = `window.eveShipAttributeShardCount = ${shipAttributeShardCount};
window.eveShipAttributeShards = Object.create(null);
window.readSdeShipAttributes = typeId => {
  const shard = window.eveShipAttributeShards[typeId % window.eveShipAttributeShardCount];
  if (!shard) return;
  const { labels, rows } = shard;
  return rows[typeId]?.map(([group, entries, header]) => ({
    group: labels[group],
    values: entries.map(([label, ...fields]) => [labels[label], ...fields]),
    ...(header && { headerStat: { label: labels[header[0]], value: header[1] } })
  }));
};\n`;
  return { ships: pages, setup, shards };
}

module.exports = { renderShipAttributeData };
