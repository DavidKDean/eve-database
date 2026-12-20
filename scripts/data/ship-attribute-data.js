const shipAttributeShardCount = 16;

function renderShipAttributeData(ships) {
  const labels = new Map();
  function intern(label) {
    if (!labels.has(label)) labels.set(label, labels.size);
    return labels.get(label);
  }
  const pages = ships.map(ship => {
    const { attributes, ...page } = ship.page;
    const sensorStrength = attributes.find(({ group }) => group === 'Targeting')
      ?.values.find(([label]) => label === 'Sensor strength')?.[1];
    const groups = attributes.map(({ group, values, headerStat }) => {
      const row = [intern(group), values.map(([label, ...fields]) => [intern(label), ...fields])];
      if (headerStat) row.push([intern(headerStat.label), headerStat.value]);
      return row;
    });
    return { ship: { ...ship, page: { ...page, baseSensorStrength: sensorStrength ?? null } }, groups };
  });
  const shards = new Map();
  for (const { ship, groups } of pages) {
    const index = ship.typeId % shipAttributeShardCount;
    if (!shards.has(index)) shards.set(index, {});
    shards.get(index)[ship.typeId] = groups;
  }
  const setup = `(() => {
  const labels = ${JSON.stringify([...labels.keys()])};
  window.eveShipAttributeShardCount = ${shipAttributeShardCount};
  window.eveShipAttributeShards = Object.create(null);
  window.readSdeShipAttributes = typeId => window.eveShipAttributeShards[typeId % ${shipAttributeShardCount}]?.[typeId]?.map(([group, entries, header]) => ({
    group: labels[group],
    values: entries.map(([label, ...fields]) => [labels[label], ...fields]),
    ...(header && { headerStat: { label: labels[header[0]], value: header[1] } })
  }));
})();\n`;
  return { ships: pages.map(({ ship }) => ship), setup, shards };
}

module.exports = { renderShipAttributeData };
