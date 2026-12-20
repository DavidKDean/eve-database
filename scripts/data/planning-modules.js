function renderPlanningModules(modules) {
  const patterns = [];
  const patternIndexes = new Map();
  const subsystemGroups = new Map();
  const rows = modules.map(([name, ...fields]) => {
    const pattern = JSON.stringify(fields);
    if (!patternIndexes.has(pattern)) {
      patternIndexes.set(pattern, patterns.length);
      patterns.push(fields);
    }
    const [, , , , , group, hullId] = fields;
    if (hullId && group) {
      if (!subsystemGroups.has(hullId)) subsystemGroups.set(hullId, new Set());
      subsystemGroups.get(hullId).add(group);
    }
    return [name, patternIndexes.get(pattern)];
  });
  const sizes = Object.fromEntries([...subsystemGroups].map(([hullId, groups]) => [hullId, groups.size]));
  return `  subsystemSlotCounts: ${JSON.stringify(sizes)},
  get modules() {
    const patterns = ${JSON.stringify(patterns)};
    const rows = ${JSON.stringify(rows)}.map(([name, index]) => {
      const row = [name, ...patterns[index]];
      if (Array.isArray(row[3])) row[3] = row[3].slice();
      return row;
    });
    Object.defineProperty(this, 'modules', { value: rows, writable: true, enumerable: true, configurable: true });
    return rows;
  },
`;
}

module.exports = { renderPlanningModules };
