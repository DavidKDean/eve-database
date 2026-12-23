const fittingGroups = ['Low Slots', 'Medium Slots', 'High Slots', 'Rigs', 'Subsystems', 'Drone Bay', 'Cargo'];
const fittingRackIcons = ['lowslot', 'mediumslot', 'highslot', 'rigslot', '', 'drones'];
const fittingRackFlagStarts = [11, 19, 27, 92, 125];
function fittingSlotAngle(rack, order, size, unavailable = false) {
  const center = [90, 0, -90, 180, -90][rack];
  return center + (order - (size - 1) / 2) * (unavailable ? 12 : 10.5);
}

function fittingModuleIconPath(typeId) {
  const file = fittingModuleIconFiles[fittingModuleIconIndexes[typeId]];
  if (file) return `assets/icons/${file}`;
  const bundled = fittingModuleCatalogueIcons[typeId];
  return bundled ? `assets/icons/modules/info/${bundled}` : undefined;
}

function fittingModuleIcon(typeId, { catalogue = false, lazy = false } = {}) {
  const bundled = catalogue ? bundledTypeIcon(typeId) : undefined;
  const src = bundled ?? fittingModuleIconPath(typeId) ??
    (catalogue && Number.isSafeInteger(typeId) ? `https://images.evetech.net/types/${typeId}/icon?size=64` : '');
  return src ? `<img class="fit-module-icon" src="${escapeHtml(src)}" alt=""${lazy ? ' loading="lazy"' : ''}>` : '';
}
const fittingHulls = new Map(evePlanningData.hulls.map(
  ([name, low, medium, high, rigs, subsystems, turrets, launchers, rigSize, calibration, id, fighterBay = false]) =>
    [name.toLowerCase(), { id, name, slots: [low, medium, high, rigs, subsystems], turrets, launchers, rigSize, calibration, fighterBay }]
));
const fittingHullsById = new Map([...fittingHulls.values()].map(hull => [hull.id, hull]));

function killmailFittingRacks(victim, itemsByType) {
  const hull = fittingHullsById.get(victim.ship_type_id);
  return [2, 1, 0, 3, 4].map(rack => {
    const start = fittingRackFlagStarts[rack];
    const slots = Array.from({ length: hull?.slots[rack] ?? 0 }, () => []);
    for (const item of victim.items ?? []) {
      const position = item.flag - start;
      if (!Number.isInteger(position) || position < 0 || position >= 8) continue;
      (slots[position] ??= []).push(item);
    }
    for (const slot of slots) {
      slot?.sort((a, b) => Number(itemsByType.get(a.item_type_id)?.[2] === 8)
        - Number(itemsByType.get(b.item_type_id)?.[2] === 8));
    }
    return { rack, name: fittingGroups[rack], slots };
  }).filter(rack => rack.slots.length);
}
