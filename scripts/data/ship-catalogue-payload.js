function renderShipCatalogueRecords(ships) {
  const descriptionSeparator = '\n\n';
  const fields = ['characteristics', 'requiredSkills'];
  const dictionaries = Object.fromEntries(fields.map(field => [field, []]));
  const indexes = Object.fromEntries(fields.map(field => [field, new Map()]));
  const firstSource = ships[0]?.page.source;
  const defaultSource = firstSource && ships.every(ship => ship.page.source === firstSource) ? firstSource : undefined;
  const rows = ships.map(ship => {
    const { intro } = ship.page;
    const description = Array.isArray(intro) && intro.join(descriptionSeparator) === ship.description ? undefined : ship.description;
    const page = { ...ship.page };
    if (defaultSource !== undefined) delete page.source;
    for (const field of fields) {
      const table = dictionaries[field];
      const index = indexes[field];
      page[field] = page[field].map(entry => {
        const key = JSON.stringify(entry);
        if (!index.has(key)) {
          index.set(key, table.length);
          table.push(entry);
        }
        return index.get(key);
      });
    }
    return { ...ship, description, page };
  });
  const setup = `(() => {
  const dictionaries = ${JSON.stringify(dictionaries)};
  const fields = Object.keys(dictionaries);
  const defaultSource = ${JSON.stringify(defaultSource)};
  for (const ship of window.sdeShipData.ships) {
    if (!Object.hasOwn(ship, 'description') && Array.isArray(ship.page.intro)) {
      ship.description = ship.page.intro.join(${JSON.stringify(descriptionSeparator)});
    }
    if (!Object.hasOwn(ship.page, 'source') && defaultSource !== undefined) ship.page.source = defaultSource;
    for (const field of fields) {
      const table = dictionaries[field];
      ship.page[field] = ship.page[field].map(index => ({ ...table[index] }));
    }
  }
})();\n`;
  return { rows, setup };
}

module.exports = { renderShipCatalogueRecords };
