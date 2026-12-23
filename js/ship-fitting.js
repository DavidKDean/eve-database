const savedFitsKey = 'eve-saved-fits-v1';
const lastFittingKey = 'eve-last-fitting-v1';
const sharedFitsMigrationKey = 'eve-saved-fits-shared-v1';
let sharedSavedFits;
let refreshSharedFitLibrary;
window.addEventListener('focus', () => { void refreshSharedFitLibrary?.(); });
let indexedFittingModules;
function fittingModuleIndex() {
  if (!indexedFittingModules) {
    indexedFittingModules = new Map();
    const shardHints = typeof fittingModuleShardHints === 'string' ? fittingModuleShardHints : '';
    for (const [index, [name, rack, hardpoint, detail, cost, launcher, group, hullId]] of evePlanningData.modules.entries()) {
      const typeId = evePlanningData.moduleTypeIds[index];
      indexedFittingModules.set(name.toLowerCase(), {
        typeId, name, rack, hardpoint, detail, cost, launcher, group, hullId, shardPlan: shardHints.charCodeAt(index) - 49
      });
    }
  }
  return indexedFittingModules;
}
let indexedFittingDrones;
let fittingInventoryCatalog;
let fittingInventoryByName;
let fittingBayCapacities;
let fittingItemsByName;
let fittingItemNamesById;
let fittingCargoCatalog;
let fighterBayHullIds;
let fittingStatModules;
const fittingEngineError = 'Could not load fitting calculations.';
const loadFittingImplantEffects = createCatalogueLoader(
  'data/fitting-implant-effects.js', () => {}, 'Could not load fitting implant effects.'
);
const fittingStatisticsSource = featureBundleSource('fitting-statistics');
const loadFittingStatisticsBundle = fittingStatisticsSource ? createCatalogueLoader(fittingStatisticsSource, () => {
  if (typeof fittingDogma === 'undefined' || typeof fittingHasFighterBay !== 'function') {
    throw new Error(fittingEngineError);
  }
}, fittingEngineError, { removeScript: true }) : undefined;
const loadSharedFittingDogma = loadFittingStatisticsBundle ?? createCatalogueLoader('data/fitting-dogma.js', () => {}, fittingEngineError);
const loadFittingCalculations = loadFittingStatisticsBundle ?? createCatalogueLoader('js/fitting-calculations.js', () => {
  if (typeof fittingHasFighterBay !== 'function') throw new Error(fittingEngineError);
}, fittingEngineError);
function loadFittingDogmaForFit(usage, sourceUsage, augmentationIds, inventory) {
  const loadTypes = () => loadFitDogmaTypes(augmentationIds, usage, sourceUsage);
  const needsNamedTypes = inventory && hasNamedFittingDogmaTypes(usage, sourceUsage);
  if (fighterBayHullIds) return needsNamedTypes ? inventory.then(loadTypes) : loadTypes();
  const shared = loadSharedFittingDogma();
  return Promise.all([
    (needsNamedTypes ? Promise.all([shared, inventory]) : shared).then(loadTypes),
    loadFittingCalculations()
  ]).then(() => {
    fighterBayHullIds = new Set(fittingDogma.fighterHulls);
    fittingNamedShardIndex = undefined;
  });
}
function hasFittingFighterBay(hullId) {
  return fighterBayHullIds?.has(hullId) ?? fittingHullsById.get(hullId)?.fighterBay ?? false;
}
const fittingDogmaShardLoaders = new Map();
const pendingFittingShardPreloads = new Map();
function fittingDogmaShardSource(kind, id) {
  return `data/fitting-dogma-${kind}-${id}.js`;
}

function preloadFittingDogmaShard(kind, id) {
  const source = fittingDogmaShardSource(kind, id);
  if (fittingDogmaShardLoaders.has(source) || pendingFittingShardPreloads.has(source)) return;
  const preload = document.createElement('link');
  preload.rel = 'preload';
  preload.as = 'script';
  preload.href = source;
  pendingFittingShardPreloads.set(source, preload);
  document.head.append(preload);
}

function preloadFittingHullShard(hull) {
  if (!hull || typeof fittingHullShardHints === 'undefined') return;
  const shard = fittingHullShardHints[hull.id];
  if (shard) preloadFittingDogmaShard('types', shard);
}

function hasNamedFittingDogmaTypes(...usages) {
  return usages.some(usage => usage?.hull && usage.rows.slice(0, 6).some(rows => rows.length));
}

function visitFittingDogmaTypes(usages, augmentationIds, byId, byName) {
  augmentationIds.forEach(byId);
  for (const usage of usages) {
    if (!usage?.hull) continue;
    byId(usage.hull.id);
    for (const rows of usage.rows.slice(0, 6)) {
      for (const item of rows) {
        byName((item.module?.name ?? item.name).toLowerCase(), item.module);
        if (item.module) byName(fittingChargeName(item));
      }
    }
  }
}

let fittingNamedShardIndex;
function preloadNamedFittingDogma(usages, augmentationIds) {
  if (typeof fittingNamedShardHints === 'undefined' || !hasNamedFittingDogmaTypes(...usages)) return;
  const preloadPlan = index => {
    const plan = fittingDogmaPreloadPlans[index];
    if (!plan) return;
    const [shard, ...packs] = plan;
    if (shard) preloadFittingDogmaShard('types', shard);
    for (const pack of packs) preloadFittingDogmaShard('effects', pack);
  };

  const ids = new Set();
  const names = new Set();
  visitFittingDogmaTypes(usages, augmentationIds, id => ids.add(id), (name, module) => {
    if (module) preloadPlan(module.shardPlan);
    else if (name) names.add(name);
  });

  fittingNamedShardIndex ??= decodeCataloguePayload(fittingNamedShardHints).catch(() => undefined);
  void fittingNamedShardIndex.then(index => {
    if (!index) return;
    const [byId, byName] = index;
    for (const id of ids) preloadPlan(byId[id]);
    for (const name of names) preloadPlan(byName[name]);
  });
}

const loadedFittingEffectPacks = new Set();
function loadFitDogmaTypes(augmentationIds, ...usages) {
  const neededShards = new Set();
  const neededPacks = new Set();
  const include = id => {
    const shard = fittingDogma.typeShards[id];
    if (!shard) return;
    if (!fittingDogma.types[id]) neededShards.add(shard);
    for (const pack of fittingDogma.effectPacksByShard[shard] ?? []) {
      if (!loadedFittingEffectPacks.has(pack)) neededPacks.add(pack);
    }
  };
  visitFittingDogmaTypes(usages, augmentationIds, include, name => include(fittingDogmaTypeId(name)));
  if (!neededShards.size && !neededPacks.size) return;
  const load = (kind, id, onLoad) => {
    const source = fittingDogmaShardSource(kind, id);
    if (!fittingDogmaShardLoaders.has(source)) {
      fittingDogmaShardLoaders.set(source, createCatalogueLoader(
        source, onLoad, 'Could not load ship or module statistics.',
        { removeScript: true }
      ));
    }
    const loading = fittingDogmaShardLoaders.get(source)();
    const preload = pendingFittingShardPreloads.get(source);
    if (preload) {
      pendingFittingShardPreloads.delete(source);
      void loading.then(() => preload.remove(), () => preload.remove());
    }
    return loading;
  };
  return Promise.all([
    ...[...neededShards].map(shard => load('types', shard, () => {})),
    ...[...neededPacks].map(pack => load('effects', pack, () => { loadedFittingEffectPacks.add(pack); }))
  ]);
}
function indexFittingItems(items) {
  for (const item of items) {
    const [id, name] = item;
    fittingItemsByName.set(name.toLowerCase(), item);
    fittingItemNamesById.set(id, name);
  }
}
async function indexFittingInventory() {
  const [catalog, capacities] = await decodeCataloguePayload(window.eveFittingInventoryPayload);
  const byName = new Map();
  const byId = new Map();
  for (const row of catalog) {
    byName.set(row[1].toLowerCase(), row);
    byId.set(row[0], row[1]);
  }
  fittingInventoryCatalog = catalog;
  fittingBayCapacities = capacities;
  fittingInventoryByName = fittingItemsByName = byName;
  fittingItemNamesById = byId;
  delete window.eveFittingInventoryPayload;
}
let pendingFittingInventory;
const loadFittingInventory = loadFittingStatisticsBundle
  ? () => {
    pendingFittingInventory ??= loadFittingStatisticsBundle().then(indexFittingInventory).finally(() => {
      pendingFittingInventory = undefined;
    });
    return pendingFittingInventory;
  }
  : createCatalogueLoader('data/fitting-items.js', indexFittingInventory,
    'Could not load fitting inventory.', { removeScript: true });
const fittingCargoLoadError = 'Could not load Cargo inventory. Search again to retry.';
const loadFittingCargo = createCatalogueLoader('data/fitting-cargo-items.js', async () => {
  const items = await decodeCataloguePayload(window.eveFittingCargoPayload);
  const compareNames = new Intl.Collator('en').compare;
  const catalog = [...fittingInventoryCatalog, ...items].sort((a, b) => compareNames(a[1], b[1]));
  fittingItemsByName = new Map(fittingInventoryByName);
  indexFittingItems(items);
  delete window.eveFittingCargoPayload;
  fittingCargoCatalog = catalog;
}, fittingCargoLoadError, { removeScript: true });
const fittingModuleStatsError = 'Could not load fitting module stats.';
const loadFittingModuleStats = createCatalogueLoader('data/fitting-module-stats.js', async () => {
  try {
    const rows = await decodeCataloguePayload(window.eveFittingModuleStatsPayload);
    fittingStatModules = new Map(rows.map(row => [row[0], row]));
    delete window.eveFittingModuleStatsPayload;
  } catch {
    throw new Error(fittingModuleStatsError);
  }
}, fittingModuleStatsError, { removeScript: true });
function fittingModuleStatistics(name) {
  const row = fittingStatModules.get(name);
  if (!Array.isArray(row)) return row;
  const [, group, hasAttributes, values] = row;
  const stats = { group, hasAttributes, attributes: new Map(values) };
  fittingStatModules.set(name, stats);
  return stats;
}

function loadFittingStatistics(usage, sourceUsage, { implants = [], sourceImplants = [], boosterId = 0 } = {}) {
  if (!fighterBayHullIds) preloadFittingHullShard(usage.hull);
  const pending = [];
  const inventory = !fittingItemsByName && loadFittingInventory();
  if (inventory) pending.push(inventory);
  const hullAttributes = loadShipAttributeData(usage?.hull?.id);
  if (hullAttributes) pending.push(hullAttributes);
  const augmentationIds = [...implants, ...sourceImplants, boosterId];
  const dogma = loadFittingDogmaForFit(usage, sourceUsage, augmentationIds, inventory);
  if (!fighterBayHullIds) preloadNamedFittingDogma([usage, sourceUsage], augmentationIds);
  if (dogma) pending.push(dogma);
  if (implants.length && typeof fittingImplantEffects === 'undefined') pending.push(loadFittingImplantEffects());
  const needsModuleStats = !fittingStatModules && [usage, sourceUsage].some(fit =>
    fit?.hull && fit.rows.slice(0, 5).some(rows => rows.some(item => item.module)));
  if (needsModuleStats) pending.push(loadFittingModuleStats());
  if (pending.length) return Promise.all(pending);
}
let fittingVolumeFormat;
function formatFittingVolume(volume) {
  fittingVolumeFormat ??= new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
  return fittingVolumeFormat.format(volume);
}
function fittingInventoryIcon(name) {
  const typeId = fittingItemsByName.get(name.toLowerCase())?.[0];
  const icon = fittingModuleIcon(typeId) || (typeId
    ? `<img src="https://images.evetech.net/types/${typeId}/icon?size=64" alt="" loading="lazy">` : '');
  return `<span class="fit-inventory-icon" aria-hidden="true">${icon}</span>`;
}
// Client graphic IDs resolve to csc1_t3_s1 through s4, in v1, v2, v3 order.
const tenguSubsystemTypes = new Map([
  [958, [45627, 45626, 45625]], // Core
  [954, [45591, 45590, 45589]], // Defensive
  [956, [45601, 45603, 45602]], // Offensive
  [957, [45614, 45613, 45615]] // Propulsion
]);

function tenguFittingSubsystems(fittedSubsystems) {
  return Array.from(tenguSubsystemTypes, ([group, types]) => {
    const item = fittedSubsystems.get(group);
    const typeId = item?.count === 1 ? item.module.typeId : undefined;
    return types.indexOf(typeId) + 1;
  }).join('');
}

let fittingDraft;
let fittingDraftEveSource;
try {
  const lastFitting = JSON.parse(localStorage.getItem(lastFittingKey));
  if (isFittingDraft(lastFitting?.draft)) {
    fittingDraft = lastFitting.draft;
    fittingDraftEveSource = lastFitting.source;
  }
} catch {
  // The simulator can still start with an empty fit.
}
let fittingPilotFits;
let renderFittingPilotFits;
let refreshFittingPilotResources;
function closeShipFittingView() {
  refreshSharedFitLibrary = undefined;
  renderFittingPilotFits = undefined;
  refreshFittingPilotResources = undefined;
}
let fittingHullFaction = 'All factions';
let fittingLibraryQuery = '';
let fittingLibrarySource = 'online';
const fittingLibraryExpanded = new Map();
const pendingFitDeletes = new Set();

async function syncFittingPilotFits(pilot) {
  const id = pilot?.id;
  const updatedAt = pilot?.updatedAt;
  const canLoad = Boolean(pilot?.canReadFittings && characterBridge?.listFittings);
  if (fittingPilotFits?.id === id && fittingPilotFits?.updatedAt === updatedAt &&
      fittingPilotFits?.canLoad === canLoad) return;

  const fits = canLoad && fittingPilotFits?.id === id ? fittingPilotFits.fits : [];
  const state = { id, updatedAt, canLoad, fits, loading: canLoad, error: '' };
  fittingPilotFits = state;
  renderFittingPilotFits?.();
  if (!canLoad) return;
  try {
    const result = await characterBridge.listFittings(id);
    if (result.error) state.error = result.error;
    else state.fits = result.data;
  } catch {
    state.error = 'Unable to reach EVE Online. Refresh the character profile to try again.';
  } finally {
    state.loading = false;
    if (fittingPilotFits === state) renderFittingPilotFits?.();
  }
}

function newFitting(hull = '') {
  return { id: '', hull, name: '', slots: fittingGroups.map(() => '') };
}

const fittingStatIcons = {
  'estimated stability': 'capacitor_group.png',
  'net capacitor': 'capacitor_capacity.png',
  'total dps': 'turret_hardpoints.png',
  'weapon dps': 'turret_hardpoints.png',
  'weapon volley': 'module_charges.png',
  'local armor repair': 'armor_hitpoints.png',
  'local shield boost': 'shield_boost_rate.png',
  'projected jam chance': 'sensor_strength.png',
  shield: 'shield_capacity.png',
  armor: 'armor_hitpoints.png',
  structure: 'structure_hp.png',
  'peak shield recharge': 'shield_recharge.png',
  'shield recharge time': 'shield_recharge.png',
  'structure hitpoints': 'structure_hp.png',
  'ship warp speed': 'warp_speed.png',
  'warp speed': 'warp_speed.png',
  'align time': 'warp_time.png',
  'drone dps': 'drone_capacity.png',
  'drone control range': 'targeting_range.png',
  'active drones': 'drones_group.png',
  'power grid': 'powergrid.png',
  'estimated fit price': 'inventory_group.png',
  'jita 4-4 buy-now': 'inventory_group.png',
  hull: 'fitting.png',
  modules: 'medium_power_slots.png',
  rigs: 'rig_slots.png',
  cargo: 'capacity.png'
};

function fittingStatLabel(label, value, iconLabel = label, tooltip = label) {
  const key = iconLabel.toLowerCase();
  const sensor = key === 'sensor strength' ? /\b(radar|ladar|magnetometric|gravimetric)\b/i.exec(value)?.[1] : undefined;
  const filename = key === 'sensor strength'
    ? officialShipAttributeIcons[`sensor: ${sensor?.toLowerCase()}`] ?? 'sensor_strength.png'
    : fittingStatIcons[key] ?? officialShipAttributeIcons[key] ?? 'unknown_attribute.png';
  const name = escapeHtml(label);
  return `<img class="attribute-icon" src="${localArtwork(`assets/icons/attributes/${filename}`)}" alt="" title="${escapeHtml(tooltip)}"><span class="sr-only">${name}</span>`;
}

const fittingPriceSections = ['Hull', 'High Slots', 'Mid Slots', 'Low Slots', 'Rigs', 'Subsystems', 'Drones', 'Cargo'];
const fittingPriceRackSections = [3, 2, 1, 4, 5, 6, 7];

function fittingPriceQuantities(usage, itemsByName) {
  const quantities = new Map([[usage.hull.id, fittingPriceSections.map((_, index) => Number(index === 0))]]);
  for (const [rack, rows] of usage.rows.entries()) {
    const section = fittingPriceRackSections[rack];
    for (const { name, module, count } of rows) {
      const itemName = rack < 5 ? module?.name ?? name : name;
      const id = itemsByName.get(itemName.toLowerCase())?.[0];
      const counts = quantities.get(id) ?? fittingPriceSections.map(() => 0);
      const quantity = counts.reduce((sum, current) => sum + current, count);
      if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(quantity)) {
        quantities.set(undefined, []);
        continue;
      }
      counts[section] += count;
      quantities.set(id, counts);
    }
  }
  return quantities;
}

function estimateFittingPrice(quantities, getPrice) {
  let total = 0;
  let missing = 0;
  for (const [typeId, counts] of quantities) {
    const price = getPrice(typeId);
    if (Number.isFinite(price) && price > 0) total += price * counts.reduce((sum, count) => sum + count, 0);
    else missing++;
  }
  return { total, missing };
}

async function quoteJitaFitting(target, quantities, priceCells, priceTotal) {
  const items = [...quantities].filter(([typeId]) => typeId !== undefined);
  let total = 0;
  let unavailable = false;
  let insufficient = false;
  for (let start = 0; start < items.length; start += 4) {
    if (!target.isConnected) return;
    const batch = items.slice(start, start + 4);
    const prices = await Promise.allSettled(batch.map(async ([typeId, counts]) =>
      costJitaSellOrders(await loadJitaSellOrders(typeId), counts)));
    if (!target.isConnected) return;
    prices.forEach((result, index) => {
      const [id, counts] = batch[index];
      const costs = result.status === 'fulfilled' ? result.value : null;
      unavailable ||= result.status === 'rejected';
      insufficient ||= result.status === 'fulfilled' && costs === null;
      counts.forEach((count, section) => {
        if (!count) return;
        const cell = priceCells.get(`${id}:${section}`);
        if (!costs) {
          cell.textContent = result.status === 'rejected' ? 'Unavailable' : 'Insufficient stock';
          return;
        }
        const cost = costs[section];
        total += cost;
        cell.textContent = `${formatFitPrice(cost / 100)} ISK`;
      });
    });
  }
  const status = quantities.has(undefined) ? 'Check item names and quantities'
    : insufficient ? 'Insufficient stock at Jita 4-4'
    : unavailable ? 'Jita prices unavailable' : '';
  target.textContent = priceTotal.textContent = status || `${formatFitPrice(total / 100)} ISK`;
}

function isFittingDraft(fit) {
  return typeof fit?.id === 'string' && typeof fit.hull === 'string' &&
    typeof fit.name === 'string' && Array.isArray(fit.slots) &&
    fit.slots.length === fittingGroups.length && fit.slots.every(slot => typeof slot === 'string');
}

function rememberFittingDraft() {
  try {
    localStorage.setItem(lastFittingKey, JSON.stringify({ draft: fittingDraft, source: fittingDraftEveSource }));
  } catch {
    // Keep the current fit available for the remainder of this session.
  }
}

function loadSavedFits() {
  try {
    const fits = JSON.parse(localStorage.getItem(savedFitsKey));
    if (Array.isArray(fits)) return fits.filter(isFittingDraft);
  } catch {
    // The builder can still open for a new fit.
  }
  return [];
}

function saveFits(fits) {
  try {
    localStorage.setItem(savedFitsKey, JSON.stringify(fits));
    return true;
  } catch {
    showToast('Could not save the fits on this device.');
    return false;
  }
}

async function requestSharedSavedFits(request) {
  const result = await window.eveLocalFits(request);
  if (result.error) throw new Error(result.error);
  sharedSavedFits = result.data;
  return sharedSavedFits;
}

function canReplaceFit(fits) {
  if (!fittingDraft) return true;
  const saved = fits.find(fit => fit.id === fittingDraft.id);
  const baseline = saved ? JSON.stringify(saved) : fittingDraftEveSource?.snapshot;
  const edited = baseline ? baseline !== JSON.stringify(fittingDraft) :
    fittingDraft.name.trim() || fittingDraft.slots.some(slot => slot.trim());
  return !edited || confirm('Discard unsaved changes to this fit?');
}

const emptyFitSlotLabels = ['low', 'med', 'high', 'rig', 'subsystem'];
const emptyFitSlotPattern = /^\[empty (low|med|high|rig|subsystem|service) slot\]$/i;
const emptyFitSlot = rack => `[Empty ${emptyFitSlotLabels[rack]} slot]`;

function parseFitLine(line) {
  const text = line.trim();
  if (!text || emptyFitSlotPattern.test(text)) return null;
  const offline = /\s+\/offline$/i.test(text);
  const plain = text.replace(/\s+\/offline$/i, '');
  const quantity = /\s+x(\d+)$/i.exec(plain);
  const value = quantity ? plain.slice(0, quantity.index) : plain;
  const [base, ...charge] = value.split(',');
  const lowerName = value.toLowerCase();
  const modules = fittingModuleIndex();
  const exactModule = modules.get(lowerName);
  const module = exactModule ?? modules.get(base.trim().toLowerCase());
  indexedFittingDrones ??= new Map(evePlanningData.drones.map(name => [name.toLowerCase(), name]));
  return {
    text, name: value, module, drone: indexedFittingDrones.get(lowerName), count: quantity ? Number(quantity[1]) : 1,
    quantity: Boolean(quantity),
    fittedText: module ? `${module.name}${!exactModule && charge.length ? `,${charge.join(',')}` : ''}${offline ? ' /offline' : ''}` : text
  };
}

function fittingChargeName({ module, fittedText }) {
  return fittedText.slice(module.name.length).replace(/^\s*,\s*/, '').trim().toLowerCase();
}

function importEftFit(text) {
  const [firstLine, ...lines] = text.trim().split(/\r?\n/);
  const header = /^\[([^,]+),\s*(.+)\]$/.exec(firstLine?.trim() ?? '');
  if (!header) throw new Error('Start with an EVE fitting header such as [Rifter, My fit].');
  const hull = fittingHulls.get(header[1].trim().toLowerCase());
  if (!hull) throw new Error(`Ship hull “${header[1].trim()}” is missing from the fitting reference.`);
  const draft = { ...newFitting(hull.name), name: header[2].trim() };
  if (!draft.name) throw new Error('Enter a name for the imported fit.');
  const rows = fittingGroups.map(() => []);
  let unclassified = 0;
  let blanks = 0;
  let forceCargo = false;
  for (const line of lines) {
    if (!line.trim()) {
      blanks++;
      continue;
    }
    const item = parseFitLine(line);
    if (!item) {
      const rack = emptyFitSlotLabels.indexOf(emptyFitSlotPattern.exec(line.trim())?.[1].toLowerCase());
      if (rack >= 0) rows[rack].push(emptyFitSlot(rack));
      continue;
    }
    if (rows[5].length && blanks >= 2) forceCargo = true;
    blanks = 0;
    if (!forceCargo && item.module && !item.quantity) {
      rows[item.module.rack].push(item.fittedText);
    } else if (!forceCargo && item.drone) {
      rows[5].push(item.text);
    } else {
      if (!item.quantity && !item.module && !item.drone && !forceCargo) unclassified++;
      rows[6].push(item.text);
    }
  }
  draft.slots = rows.map(group => group.join('\n'));
  return { draft, unclassified };
}

function importEveSavedFit(fit) {
  const hull = fittingHullsById.get(fit.hullId);
  if (!hull) throw new Error('This hull is outside the ship fitting reference.');
  const draft = { ...newFitting(hull.name), name: fit.name.replace(/[\r\n]+/g, ' ').trim() };
  const groups = fittingGroups.map(() => []);
  const slotGroups = ['LoSlot', 'MedSlot', 'HiSlot', 'RigSlot', 'SubSystemSlot'];
  for (const item of fit.items) {
    const slot = /^(\D+)(\d+)$/.exec(item.flag);
    const rack = item.flag === 'Cargo' ? 6 :
      ['DroneBay', 'FighterBay'].includes(item.flag) ? 5 : slotGroups.indexOf(slot?.[1]);
    if (rack < 0 || !item.name || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw new Error('This fitting contains an item or slot the builder cannot import.');
    }
    const line = item.quantity > 1 ? `${item.name} x${item.quantity}` : item.name;
    groups[rack].push({ slot: Number(slot?.[2] ?? 0), line });
  }
  draft.slots = groups.map((group, rack) => {
    const lines = [];
    for (const item of group.sort((a, b) => a.slot - b.slot)) {
      while (lines.length < item.slot) lines.push(emptyFitSlot(rack));
      lines.push(item.line);
    }
    return lines.join('\n');
  });
  return draft;
}

function fitSlotUsage(fit) {
  const hull = fittingHulls.get(fit.hull.trim().toLowerCase());
  const issues = [];
  const rows = fit.slots.map((text, rack) => {
    let slot = 0;
    return text.split(/\r?\n/).flatMap(line => {
      const item = parseFitLine(line);
      if (!item) {
        if (rack < 5 && emptyFitSlotPattern.test(line.trim())) slot++;
        return [];
      }
      const positioned = { ...item, slot };
      slot += Number.isSafeInteger(item.count) && item.count > 0 ? item.count : 0;
      return [positioned];
    });
  });
  const limits = hull ? [...hull.slots] : [];
  const slotCounts = rows.map(group => group.reduce((total, { count }) => total + count, 0));
  if (!hull) return { issues, limits, slotCounts, hull };
  let maxTurrets = hull.turrets;
  let maxLaunchers = hull.launchers;
  let turrets = 0;
  let launchers = 0;
  let calibration = 0;
  const fittedSubsystems = new Map();
  limits[4] = evePlanningData.subsystemSlotCounts[hull.id] ?? limits[4];

  for (const item of rows[4]) {
    const module = item.module;
    if (!module || module.rack !== 4) continue;
    if (module.hullId && module.hullId !== hull.id) {
      issues.push(`${module.name} belongs to a different hull.`);
      continue;
    }
    if (fittedSubsystems.has(module.group) || item.count > 1) {
      issues.push(`${module.name} duplicates a subsystem slot.`);
      continue;
    }
    fittedSubsystems.set(module.group, item);
    for (let i = 0; i < limits.length; i++) limits[i] += module.detail[i];
    maxTurrets += module.cost;
    maxLaunchers += module.launcher;
  }
  rows.slice(0, 5).forEach((group, rack) => {
    for (const item of group) {
      if (!item.module || item.module.rack !== rack) {
        issues.push(`${item.text} is not recognized for ${fittingGroups[rack].toLowerCase()}.`);
        continue;
      }
      if (!Number.isSafeInteger(item.count) || item.count < 1) {
        issues.push(`Enter a valid slot quantity for ${item.module.name}.`);
        continue;
      }
      if (item.module.hardpoint === 1) turrets += item.count;
      if (item.module.hardpoint === 2) launchers += item.count;
      if (rack === 3) {
        calibration += item.module.cost * item.count;
        if (item.module.detail && item.module.detail !== hull.rigSize) {
          issues.push(`${item.module.name} is the wrong rig size for this hull.`);
        }
      }
    }
    for (const item of group) {
      const end = item.slot + item.count;
      if (!Number.isSafeInteger(end) || item.count < 1 || end <= limits[rack]) continue;
      const first = Math.max(item.slot, limits[rack]) + 1;
      const number = first === end ? String(end) : `${first}–${end}`;
      const label = first === end
        ? ['Low Slot', 'Medium Slot', 'High Slot', 'Rig Slot', 'Subsystem Slot'][rack]
        : fittingGroups[rack];
      issues.push(`${label} ${number}: ${item.module?.name ?? item.text} remains in the fit but exceeds the ${limits[rack]} available slots.`);
    }
  });
  if (turrets > maxTurrets) issues.push(`Turret hardpoints use ${turrets} of ${maxTurrets} available.`);
  if (launchers > maxLaunchers) issues.push(`Launcher hardpoints use ${launchers} of ${maxLaunchers} available.`);
  if (calibration > hull.calibration) issues.push(`Rig calibration uses ${calibration} of ${hull.calibration} available.`);
  for (const item of rows[5]) {
    if (!item.drone) issues.push(`${item.text} is not recognized as a drone or fighter.`);
    if (!Number.isSafeInteger(item.count) || item.count < 1) issues.push(`Enter a valid quantity for ${item.text}.`);
  }
  for (const item of rows[6]) {
    if (!Number.isSafeInteger(item.count) || item.count < 1) issues.push(`Enter a valid quantity for ${item.text}.`);
  }
  return { hull, rows, issues, limits, slotCounts, calibration, turrets, maxTurrets, launchers, maxLaunchers, fittedSubsystems };
}

function exportEftFit(fit, usage) {
  const modules = usage.rows.slice(0, 5).map((group, rack) => {
    const lines = [];
    for (const item of group) {
      while (lines.length < item.slot) lines.push(emptyFitSlot(rack));
      lines.push(...Array(item.count).fill(item.fittedText));
    }
    return lines.join('\n');
  }).filter(Boolean).join('\n\n');
  const inventory = usage.rows.slice(5).map(group =>
    group.map(item => item.quantity ? item.text : `${item.text} x1`).join('\n')).filter(Boolean);
  const body = [modules, ...inventory].filter(Boolean).join('\n\n\n');
  return `[${usage.hull.name}, ${fit.name.trim()}]${body ? `\n${body}` : ''}`;
}

function makeEveFittingPayload(id, fit, usage) {
  const name = fit.name.trim();
  if ([...name].length > 50) throw new Error('EVE fit names can contain up to 50 characters.');
  const flags = ['LoSlot', 'MedSlot', 'HiSlot', 'RigSlot', 'SubSystemSlot'];
  const items = [];
  for (const [rack, rows] of usage.rows.entries()) {
    for (const item of rows) {
      if (rack >= flags.length) {
        const name = item.quantity ? item.text.replace(/\s+x\d+$/i, '') : item.text;
        items.push({ name, flag: rack === 5 ? 'DroneBay' : 'Cargo', quantity: item.count });
        continue;
      }
      if (item.fittedText !== item.module.name) {
        throw new Error('Move loaded charges to Cargo with their quantities and remove /offline annotations before saving to EVE.');
      }
      for (let i = 0; i < item.count; i++) {
        items.push({ name: item.module.name, flag: flags[rack] + (item.slot + i), quantity: 1 });
      }
    }
  }
  if (!items.length || items.length > 512) throw new Error('Add at least one item. EVE allows up to 512 fitting entries.');
  return { id, name, hullId: usage.hull.id, items };
}

function selectFittingHull(ship) {
  const hull = fittingHulls.get(ship.name.toLowerCase());
  if (hull && fittingDraft?.hull !== hull.name) {
    if (!canReplaceFit(sharedSavedFits ?? loadSavedFits())) return;
    fittingDraft = newFitting(hull.name);
    fittingDraftEveSource = undefined;
    rememberFittingDraft();
  }
  showDatabase('ship-fitting');
}

function renderShipFitting() {
  void syncFittingPilotFits(activeLinkedProfile());
  fittingDraft ??= newFitting();
  const openingUsage = fitSlotUsage(fittingDraft);
  const openingStatistics = openingUsage.hull && loadFittingStatistics(openingUsage, null, {
    implants: activeLinkedProfile()?.implants
  });
  const finishPreviousPreview = retireFittingShipModel();
  const hullFactions = new Map(ships.map(ship => [ship.name.toLowerCase(), ship.faction]));
  const availableFactions = new Set([...fittingHulls.keys()].map(name => hullFactions.get(name)).filter(Boolean));
  const factionGroups = groupShipFactionFilters(availableFactions);
  if (!availableFactions.has(fittingHullFaction)) fittingHullFaction = 'All factions';
  let fits = sharedSavedFits ?? loadSavedFits();
  const previousLibrary = databaseContent.querySelector('.fit-library');
  if (previousLibrary && !fittingLibraryQuery.trim()) {
    for (const group of previousLibrary.querySelectorAll('[data-fit-group]')) {
      fittingLibraryExpanded.set(group.dataset.fitGroup, group.open);
    }
  }
  const previousScroll = previousLibrary?.querySelector('.fit-library-list').scrollTop ?? 0;
  databaseContent.innerHTML = `
    <section class="planning-page" aria-labelledby="fitting-title">
      <h2 class="sr-only" id="fitting-title" tabindex="-1">Fitting</h2>
      <dialog class="fit-library" id="fit-library-dialog" aria-labelledby="fit-library-title" closedby="any">
        <header class="fit-library-heading">
          <h3 id="fit-library-title">Fitting Management</h3>
          <button class="icon-button" type="button" id="close-fit-library" aria-label="Close Fitting Management">×</button>
        </header>
        <div class="fit-library-layout">
          <div class="fit-library-sidebar">
            <label class="sr-only" for="fit-library-source">Fitting source</label>
            <select id="fit-library-source">
              <option value="online">Online Fittings</option>
              <option value="local">Local Fittings</option>
            </select>
            <div class="fit-library-search">
              ${[
                ['import', 'Import', 'fit_import'],
                ['export', 'Export', 'fit_export'],
                ['collapse', 'Collapse All Groups', 'fit_collapse_groups']
              ].map(([action, label, icon]) => `<button class="quiet-button" id="fit-library-${action}" type="button" title="${label}" aria-label="${label}">
                <img src="${localArtwork(`assets/icons/fitting/${icon}.png`)}" alt="">
              </button>`).join('')}
              <input id="fit-library-search" type="search" aria-label="Search saved fittings" placeholder="Search" autocomplete="off" value="${escapeHtml(fittingLibraryQuery)}">
            </div>
            <p class="fit-library-count" id="fit-library-count"></p>
            <div class="fit-library-list" id="fit-library-panel" aria-label="Saved fittings">
              <p id="eve-fit-status" role="status"></p>
              <button class="quiet-button" id="authorize-fit-library" type="button" hidden>Authorize Fit Import</button>
              <div id="fit-library-tree"></div>
              <p id="fit-library-no-results" role="status"></p>
            </div>
          </div>
          <section class="fit-library-preview" aria-label="Fitting preview">
            <div id="fit-library-details" aria-live="polite"></div>
            <button class="quiet-button" id="fit-library-open" type="button" hidden>Open Fit</button>
          </section>
        </div>
      </dialog>
      <form class="planning-panel" id="fit-editor">
        <div class="fitting-toolbar">
          <button class="quiet-button" type="button" id="open-fit-library" aria-haspopup="dialog" aria-controls="fit-library-dialog">Browse...</button>
          <div class="ship-tree-faction fitting-factions" role="group" aria-label="Filter hulls by faction">
            ${factionEmblemButton('All factions', fittingHullFaction === 'All factions')}
            ${renderShipFactionFilterGroups(factionGroups, fittingHullFaction)}
          </div>
          <fieldset class="fit-action-buttons" id="fit-save-actions" aria-label="Fit actions" disabled>
            <button class="quiet-button" type="submit" aria-label="Save Locally" title="Save Locally">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13l4 4v14H3V4a1 1 0 0 1 1-1ZM7 3v6h9V3M7 21v-8h10v8"/></svg>
            </button>
            <button class="quiet-button" type="button" id="save-fit-to-eve" aria-label="Save to EVE" title="Save to EVE">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4H3v17h17V11M6 4v5h6V4M7 21v-8h9v8m3-12V2m-3 3 3-3 3 3"/></svg>
            </button>
          </fieldset>
        </div>
        <p class="subhead" id="fit-status" role="status"></p>
        <div class="planning-fields">
          <div class="field planning-grow">
            <div class="fit-hull-picker">
              <input id="fit-hull" role="combobox" aria-label="Hull" placeholder="Hull" aria-expanded="false" aria-controls="fit-hull-list" aria-autocomplete="list" required autocomplete="off" value="${escapeHtml(fittingDraft.hull)}">
              <button type="button" id="fit-hull-toggle" aria-label="Show hulls" aria-controls="fit-hull-list" tabindex="-1">▾</button>
              <ul id="fit-hull-list" role="listbox" aria-label="Ship hulls" hidden></ul>
            </div>
          </div>
          <div class="field planning-grow">
            <input id="fit-name" aria-label="Fit Name" placeholder="Fit Name" required maxlength="100" value="${escapeHtml(fittingDraft.name)}">
          </div>
          <div class="field" data-fit-preview-skin hidden>
            <select aria-label="Preview SKIN" disabled></select>
          </div>
          <button class="quiet-button" type="button" data-fit-preview-reset hidden disabled>Reset View</button>
        </div>
        <section id="fit-visual" class="fit-visual" aria-label="Fitting simulator" data-empty="true">
          <div class="fit-layout">
            <div class="fit-stage">
          <div class="fit-hull-preview">
            <div class="fit-hull-art"></div>
            <p class="fit-empty-hull">Select a hull to start fitting</p>
            <div class="fit-bay-controls" role="group" aria-label="Ship bays">
              <button class="quiet-button fit-bay-button" type="button" data-open-bay="6" aria-haspopup="dialog" aria-controls="fit-bay-6" aria-describedby="fit-bay-capacity-6" aria-label="Cargo" title="Cargo">
                <img src="assets/icons/fitting/cargo_bay.webp" alt="">
                <span id="fit-bay-capacity-6"></span>
              </button>
              <button class="quiet-button fit-bay-button" type="button" data-open-bay="5" aria-haspopup="dialog" aria-controls="fit-bay-5" aria-describedby="fit-bay-capacity-5" aria-label="Drone Bay" title="Drone Bay">
                <img src="assets/icons/fitting/drone_bay.webp" alt="">
                <span id="fit-bay-capacity-5"></span>
              </button>
            </div>
            <div class="fit-hardpoints" role="group" aria-label="Weapon hardpoints"></div>
            ${[
              ['calibration', 'Calibration', '3.67 65.95', '3.67 34.05', 1],
              ['cpu', 'CPU', '99 50', '84.648 84.648', 1],
              ['powergrid', 'Power Grid', '50 99', '84.648 84.648', 0]
            ].map(([key, label, start, end, sweep]) => {
              const calibration = key === 'calibration';
              const path = `M ${start} A 49 49 0 0 ${sweep} ${end}`;
              const fillPath = `M ${end} A 49 49 0 0 ${1 - sweep} ${start}`;
              return `
              <div class="fit-calibration${calibration ? '' : ' fit-resource-gauge'}" data-resource-gauge="${key}"${calibration ? ' hidden' : ''}>
                <svg viewBox="0 0 100 100" role="img" tabindex="0" aria-label="${calibration ? 'Rig calibration' : label}" aria-describedby="fit-${key}-tooltip">
                  <radialGradient id="fit-${key}-liquid" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="51">
                    <stop offset="92%" stop-color="var(--gauge-liquid)" stop-opacity=".55"/>
                    <stop offset="95%" stop-color="var(--gauge-highlight)"/>
                    <stop offset="97%" stop-color="var(--gauge-liquid)"/>
                    <stop offset="100%" stop-color="var(--gauge-liquid)" stop-opacity=".55"/>
                  </radialGradient>
                  <path class="fit-calibration-track" d="${path}"/>
                  <path class="fit-calibration-fill" d="${fillPath}" pathLength="100" stroke="url(#fit-${key}-liquid)"/>
                  <path class="fit-gauge-ticks" d="${path}" transform="translate(50 50) scale(.9773) translate(-50 -50)" aria-hidden="true"/>
                  <path class="fit-gauge-major-ticks" d="${path}" pathLength="100" transform="translate(50 50) scale(.9875) translate(-50 -50)" aria-hidden="true"/>
                  <path class="fit-gauge-end-ticks" d="${path}" pathLength="100" transform="translate(50 50) scale(.9958) translate(-50 -50)" aria-hidden="true"/>
                  <path class="fit-calibration-hit" d="${path}"/>
                </svg>
                <div class="fit-calibration-tooltip" id="fit-${key}-tooltip" role="tooltip">
                  <strong>${label}</strong>
                  ${calibration ? '<span>Fitting resource for rigs</span>' : ''}
                  <span class="fit-calibration-value"></span>
                </div>
              </div>`;
            }).join('')}
            <div class="fit-visual-racks"></div>
          </div>
          <small class="fit-resource-source" aria-live="polite"></small>
            </div>
            <aside class="fit-readout" aria-label="Ship statistics">
              <p id="fit-dogma-status" class="subhead" role="status" hidden></p>
              <button type="button" id="fit-dogma-retry" class="quiet-button" hidden>Retry statistics</button>
              <div class="fit-readout-values"></div>
            </aside>
          </div>
          ${fittingDraft.slots.map((value, index) =>
            `<textarea hidden data-fit-rack="${index}">${escapeHtml(value)}</textarea>`).join('')}
        <div class="fitting-validation" id="fit-validation" role="status" aria-live="polite"></div>
        </section>
      </form>
      <dialog class="fit-price-dialog" id="fit-price-dialog" aria-labelledby="fit-price-title" closedby="any">
        <div class="dialog-heading"><h2 id="fit-price-title">Fit prices</h2>
          <form method="dialog"><button class="icon-button" aria-label="Close fit prices">×</button></form>
        </div>
        <div id="fit-price-content"></div>
      </dialog>
      <dialog class="fit-module-picker" id="eft-import-dialog" aria-labelledby="eft-import-title" closedby="any">
        <div class="dialog-heading">
          <h2 id="eft-import-title">Paste from Clipboard</h2>
          <button class="icon-button" id="close-eft-import" type="button" aria-label="Close fit import">×</button>
        </div>
        <form id="eft-import-form">
          <label class="field">Fit copied from EVE
            <textarea id="eft-import-text" rows="10" required autofocus></textarea>
          </label>
          <button class="quiet-button" type="submit">Import fit</button>
          <p class="subhead" id="eft-import-status" role="status"></p>
        </form>
      </dialog>
      <dialog class="fit-module-picker" id="eft-output-dialog" aria-labelledby="eft-output-title" closedby="any">
        <div class="dialog-heading">
          <h2 id="eft-output-title">Fit Text</h2>
          <button class="icon-button" id="close-eft-output" type="button" aria-label="Close fit text">×</button>
        </div>
        <label class="field">Fit text for EVE
          <textarea id="eft-output" rows="10" readonly></textarea>
        </label>
        <p class="subhead" id="eft-output-status" role="status"></p>
      </dialog>
      ${[5, 6].map(index => `<dialog class="fit-module-picker fit-inventory-picker" id="fit-bay-${index}" aria-labelledby="fit-inventory-name-${index}" closedby="any">
        <div class="dialog-heading">
          <h2 id="fit-inventory-name-${index}">${fittingGroups[index]}</h2>
          <button class="icon-button" type="button" data-close-bay aria-label="Close bay">×</button>
        </div>
        <button class="quiet-button" type="button" data-add-inventory="${index}">Add Item</button>
        <ul class="fit-inventory-items" data-inventory-items="${index}"></ul>
      </dialog>`).join('')}
      <dialog class="fit-module-picker fit-inventory-picker" id="fit-inventory-picker" aria-labelledby="fit-inventory-title">
        <div class="dialog-heading">
          <h2 id="fit-inventory-title"></h2>
          <button class="icon-button" id="close-fit-inventory" type="button" aria-label="Close item picker">×</button>
        </div>
        <label class="field" id="fit-inventory-search-field">Search items
          <input id="fit-inventory-search" type="search" autocomplete="off">
        </label>
        <ul class="fit-module-results" id="fit-inventory-results" aria-label="Matching items"></ul>
        <p class="subhead" id="fit-inventory-feedback" role="status"></p>
        <form id="fit-inventory-quantity-form">
          <div id="fit-inventory-selection"></div>
          <div class="planning-fields">
            <label class="field">Quantity<input id="fit-inventory-quantity" type="number" min="1" max="9007199254740991" step="1" required></label>
            <button class="primary-button" id="save-fit-inventory" type="submit"></button>
            <button class="quiet-button" id="remove-fit-inventory" type="button">Remove</button>
          </div>
        </form>
      </dialog>
      <dialog class="fit-module-picker" id="fit-module-picker" aria-labelledby="fit-module-picker-title">
        <div class="dialog-heading">
          <h2 id="fit-module-picker-title"></h2>
          <button class="icon-button" id="close-fit-module-picker" type="button" aria-label="Close module picker">×</button>
        </div>
        <div class="fit-module-current" id="fit-module-current" hidden>
          <span id="fit-module-current-name"></span>
          <button type="button" class="quiet-button" id="remove-fit-module">Remove</button>
        </div>
        <label class="field" id="fit-module-search-field">Search modules
          <input id="fit-module-search" type="search" autocomplete="off" autofocus>
        </label>
        <p class="subhead" id="fit-module-count" role="status"></p>
        <ul class="fit-module-results" id="fit-module-results" aria-label="Matching modules"></ul>
      </dialog>
    </section>`;

  const byId = id => databaseContent.querySelector(`#${id}`);
  const editor = byId('fit-editor');
  const hullInput = byId('fit-hull');
  const hullList = byId('fit-hull-list');
  const hullToggle = byId('fit-hull-toggle');
  let hullMatches = [];
  let activeHullOption = -1;

  function closeHullList() {
    hullList.hidden = true;
    hullInput.setAttribute('aria-expanded', 'false');
    hullInput.removeAttribute('aria-activedescendant');
    activeHullOption = -1;
  }

  function showHullList(query = '') {
    hullMatches = [...fittingHulls].filter(([name]) =>
      name.includes(query) && (fittingHullFaction === 'All factions' || hullFactions.get(name) === fittingHullFaction)
    ).map(([, hull]) => hull.name);
    closeHullList();
    hullList.innerHTML = hullMatches.map((name, index) =>
      `<li id="fit-hull-option-${index}" role="option" aria-selected="false" data-hull-option="${index}">${escapeHtml(name)}</li>`
    ).join('');
    hullList.hidden = !hullMatches.length;
    hullList.scrollTop = 0;
    hullInput.setAttribute('aria-expanded', String(!hullList.hidden));
  }

  function chooseHull(index) {
    hullInput.value = hullMatches[index];
    updateFittingHull();
    closeHullList();
  }

  hullInput.addEventListener('click', () => { if (hullList.hidden) showHullList(); });
  hullInput.addEventListener('blur', closeHullList);
  hullToggle.addEventListener('mousedown', event => event.preventDefault());
  hullToggle.addEventListener('click', () => {
    const wasHidden = hullList.hidden;
    hullInput.focus();
    if (wasHidden) showHullList();
    else closeHullList();
  });
  hullList.addEventListener('mousedown', event => event.preventDefault());
  hullList.addEventListener('click', event => {
    const option = event.target.closest('[data-hull-option]');
    if (option) chooseHull(Number(option.dataset.hullOption));
  });
  hullInput.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !hullList.hidden) {
      event.preventDefault();
      closeHullList();
    } else if (event.key === 'Enter' && !hullList.hidden && activeHullOption >= 0) {
      event.preventDefault();
      chooseHull(activeHullOption);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (hullList.hidden) showHullList();
      if (hullList.hidden) return;
      event.preventDefault();
      hullList.children[activeHullOption]?.setAttribute('aria-selected', 'false');
      const next = event.key === 'ArrowDown' ? activeHullOption + 1
        : activeHullOption < 0 ? hullMatches.length - 1 : activeHullOption - 1;
      activeHullOption = Math.max(0, Math.min(next, hullMatches.length - 1));
      const option = hullList.children[activeHullOption];
      option.setAttribute('aria-selected', 'true');
      hullInput.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  });
  const factionFilter = editor.querySelector('.fitting-factions');
  factionFilter.addEventListener('click', event => {
    const button = event.target.closest('[data-tree-faction]');
    if (!button || button.dataset.treeFaction === fittingHullFaction) return;
    factionFilter.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    fittingHullFaction = button.dataset.treeFaction;
    closeHullList();
  });
  const nameInput = byId('fit-name');
  const visual = byId('fit-visual');
  const resetPreview = editor.querySelector('[data-fit-preview-reset]');
  resetPreview.addEventListener('click', () => {
    const frame = visual.querySelector('.fit-hull-art iframe:not([inert])');
    if (frame) frame.contentWindow.postMessage({ type: 'ship-preview-reset' }, new URL(frame.src).origin);
  });
  const picker = byId('fit-module-picker');
  const moduleSearch = byId('fit-module-search');
  const moduleResults = byId('fit-module-results');
  let pickerRack;
  let pickerSlot;
  let pickerEntry;
  let pickerModules = [];
  let draggedSlot;
  function findRackEntry(text, slot) {
    let remaining = slot;
    for (const [line, value] of text.split(/\r?\n/).entries()) {
      const item = parseFitLine(value);
      if (emptyFitSlotPattern.test(value.trim())) {
        if (remaining-- === 0) return;
      }
      if (!Number.isSafeInteger(item?.count) || item.count < 1) continue;
      if (remaining < item.count) return { line, item, offset: remaining };
      remaining -= item.count;
    }
  }
  const inactiveSlots = new Set();
  const overheatedSlots = new Set();
  const projectedEffects = {
    sourceId: '',
    pilotId: '',
    distanceKm: null,
    heatControls: new Map([
      ['data-fit-disruption-heat', 'Overheat projected weapon disruptors', () => new Set([6423, 6424])],
      ['data-fit-ecm-heat', 'Overheat projected ECM', () => new Set([fittingEcmEffect])],
      ['data-fit-capacitor-heat', 'Overheat projected capacitor modules', () => fittingProjectedCapacitorEffects],
      ['data-fit-repair-heat', 'Overheat projected repair modules', () => new Set(fittingProjectedRepairEffects)]
    ].map(([attribute, label, effects]) => [`[${attribute}]`, { attribute, label, effects, sources: new Set() }]))
  };
  const canProjectFit = fit => fit.id !== fittingDraft.id;
  const projectedSourceFit = () => fits.find(fit => fit.id === projectedEffects.sourceId && canProjectFit(fit));
  const projectedSourcesKey = library => JSON.stringify(library.filter(canProjectFit).map(fit =>
    [fit.id, fit.name, fit.hull, fit.id === projectedEffects.sourceId ? fit.slots : null]));
  let projectedSourceControl;
  const tacticalModeByHull = new Map();
  let capacitorPreviewBooster = 0;
  const mixedDroneQuantities = new Map();
  let mixedFighterQuantities = new Map();
  const enabledFighterBombs = new Set();
  const activationKey = (rack, slot, item) => JSON.stringify([rack, slot, item.fittedText]);
  const canActivate = (module, stats) => fittingStatSeconds(stats?.attributes.get('Activation time / duration')) > 0 ||
    (!stats?.hasAttributes && Boolean(fittingDogmaCycle(module.name))) ||
    (module.hardpoint && fittingDogmaType(module.name)?.attributes[51] > 0) ||
    fittingDogmaType(module.name)?.effects.some(([id]) => id === fittingNosferatuEffect) ||
    fittingDogmaType(module.name)?.group === 862;
  function editVisualSlot(event) {
    const slot = event.target.closest('[data-visual-rack]');
    if (!slot) return;
    const index = Number(slot.dataset.visualRack);
    pickerSlot = Number(slot.dataset.visualSlot);
    pickerEntry = findRackEntry(fittingDraft.slots[index], pickerSlot);
    const unavailable = slot.dataset.unavailable === 'true';
    if (unavailable && !pickerEntry) return;
    pickerRack = index;
    const slots = [...fittingDraft.slots];
    if (pickerEntry) slots[index] = editPickerSlot();
    const usage = fitSlotUsage({ ...fittingDraft, slots });
    if (!usage.hull || (!pickerEntry && usage.slotCounts[index] >= usage.limits[index])) return;
    pickerModules = unavailable ? [] : [...fittingModuleIndex().values()].filter(module => {
      if (module.rack !== index || (module.hullId && module.hullId !== usage.hull.id)) return false;
      if (module.hardpoint === 1 && usage.turrets >= usage.maxTurrets) return false;
      if (module.hardpoint === 2 && usage.launchers >= usage.maxLaunchers) return false;
      if (index === 3) {
        return (!module.detail || module.detail === usage.hull.rigSize) &&
          usage.calibration + module.cost <= usage.hull.calibration;
      }
      if (index === 4) return !usage.rows[index].some(item => item.module?.group === module.group);
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
    byId('fit-module-picker-title').textContent = unavailable ? 'Unavailable Slot'
      : pickerEntry ? 'Replace Module' : `Fit ${fittingGroups[index]}`;
    byId('fit-module-search-field').hidden = unavailable;
    byId('fit-module-count').hidden = unavailable;
    moduleResults.hidden = unavailable;
    byId('fit-module-current').hidden = !pickerEntry;
    byId('fit-module-current-name').textContent = pickerEntry?.item.module?.name ?? pickerEntry?.item.text ?? '';
    moduleSearch.value = '';
    updateModulePicker();
    picker.showModal();
    (unavailable ? byId('remove-fit-module') : moduleSearch).focus();
  }
  visual.addEventListener('click', event => {
    const slot = event.target.closest('[data-visual-rack]');
    if (!slot) return;
    if (!slot.dataset.activationKey || event.shiftKey) {
      editVisualSlot(event);
      return;
    }
    const key = slot.dataset.activationKey;
    const wasInactive = inactiveSlots.delete(key);
    const wasOverheated = overheatedSlots.delete(key);
    const canHeat = slot.hasAttribute('data-overheated');
    if (wasInactive && canHeat) overheatedSlots.add(key);
    else if (!wasInactive && !wasOverheated) inactiveSlots.add(key);
    if (canHeat) slot.dataset.overheated = String(overheatedSlots.has(key));
    slot.setAttribute('aria-pressed', String(!inactiveSlots.has(key)));
    refreshFittingPilotResources();
  });
  visual.addEventListener('contextmenu', event => {
    if (!event.target.closest('[data-visual-rack]')) return;
    event.preventDefault();
    editVisualSlot(event);
  });
  function singleModuleText(item) {
    return item.text.replace(/\s+x\d+(?=\s+\/offline$|$)/i, '');
  }
  function editOccupiedSlot(textValue, rack, { line, item, offset }, replacement) {
    const lines = textValue.split(/\r?\n/);
    const text = singleModuleText(item);
    const withCount = count => count === 1 ? text
      : text.replace(/(\s+\/offline)?$/i, (_, offline = '') => ` x${count}${offline}`);
    const after = item.count - offset - 1;
    const entries = [offset && withCount(offset), replacement ?? emptyFitSlot(rack), after && withCount(after)];
    lines.splice(line, 1, ...entries.filter(Boolean));
    return lines.join('\n');
  }
  function editPickerSlot(replacement) {
    return editOccupiedSlot(fittingDraft.slots[pickerRack], pickerRack, pickerEntry, replacement);
  }
  function fillEmptySlot(text, rack, target, replacement) {
    const lines = text.split(/\r?\n/).filter(line => line.trim());
    let slot = 0;
    let line = 0;
    for (; line < lines.length && slot < target; line++) {
      const item = parseFitLine(lines[line]);
      slot += item ? (Number.isSafeInteger(item.count) && item.count > 0 ? item.count : 0) : 1;
    }
    while (slot < target) {
      lines.push(emptyFitSlot(rack));
      slot++;
      line++;
    }
    lines[line] = replacement;
    return lines.join('\n');
  }
  function dropTarget(event) {
    const target = event.target.closest('[data-visual-rack][data-unavailable="false"]');
    return target && target !== draggedSlot && target.dataset.visualRack === draggedSlot?.dataset.visualRack
      ? target : null;
  }
  visual.addEventListener('dragstart', event => {
    const source = event.target.closest('[data-visual-rack][data-filled="true"]');
    if (!source || event.target !== source) return;
    draggedSlot = source;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', source.getAttribute('aria-label'));
  });
  visual.addEventListener('dragover', event => {
    if (!dropTarget(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  });
  visual.addEventListener('dragend', () => { draggedSlot = undefined; });
  visual.addEventListener('drop', event => {
    const target = dropTarget(event);
    if (!target) return;
    event.preventDefault();
    const rack = Number(target.dataset.visualRack);
    const slot = Number(target.dataset.visualSlot);
    const field = racks[rack];
    const entry = findRackEntry(field.value, Number(draggedSlot.dataset.visualSlot));
    const destination = findRackEntry(field.value, slot);
    draggedSlot = undefined;
    if (!entry || entry.line === destination?.line) return;
    const move = singleModuleText(entry.item);
    const replacement = destination && singleModuleText(destination.item);
    const updated = editOccupiedSlot(field.value, rack, entry, replacement);
    field.value = destination
      ? editOccupiedSlot(updated, rack, findRackEntry(updated, slot), move)
      : fillEmptySlot(updated, rack, slot, move);
    field.dispatchEvent(new Event('input'));
    visual.querySelector(`[data-visual-rack="${rack}"][data-visual-slot="${target.dataset.visualSlot}"]`)?.focus();
  });
  function applyPickerSelection(replacement) {
    picker.close();
    const rack = racks[pickerRack];
    if (pickerEntry) {
      rack.value = editPickerSlot(replacement);
      rack.dispatchEvent(new Event('input'));
    } else {
      rack.value = fillEmptySlot(rack.value, pickerRack, pickerSlot, replacement);
      rack.dispatchEvent(new Event('input'));
    }
    (visual.querySelector(`[data-visual-rack="${pickerRack}"][data-visual-slot="${pickerSlot}"]`) || rack).focus();
  }
  function updateModulePicker() {
    const query = moduleSearch.value.trim().toLowerCase();
    const matches = pickerModules.filter(module => module.name.toLowerCase().includes(query));
    const shown = matches.slice(0, 80);
    byId('fit-module-count').textContent = !matches.length ? 'No matching modules for this slot.'
      : matches.length > shown.length ? `Showing ${shown.length} of ${matches.length}. Search to narrow the list.`
      : `${matches.length} matching ${matches.length === 1 ? 'module' : 'modules'}`;
    moduleResults.innerHTML = shown.map(({ name, typeId }) =>
      `<li><button class="quiet-button" type="button" data-fit-module="${escapeHtml(name)}">${fittingModuleIcon(typeId)}<span>${escapeHtml(name)}</span></button></li>`
    ).join('');
    moduleResults.scrollTop = 0;
  }
  moduleSearch.addEventListener('input', updateModulePicker);
  picker.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    picker.close();
  });
  moduleResults.addEventListener('click', event => {
    const button = event.target.closest('[data-fit-module]');
    if (!button) return;
    applyPickerSelection(button.dataset.fitModule);
  });
  byId('remove-fit-module').addEventListener('click', () => applyPickerSelection());
  byId('close-fit-module-picker').addEventListener('click', () => picker.close());
  const validation = byId('fit-validation');
  const outputDialog = byId('eft-output-dialog');
  const status = byId('fit-status');
  const racks = [...editor.querySelectorAll('[data-fit-rack]')];
  const inventoryPicker = byId('fit-inventory-picker');
  const inventoryBays = [byId('fit-bay-5'), byId('fit-bay-6')];
  const droneBayButton = visual.querySelector('[data-open-bay="5"]');
  const inventorySearch = byId('fit-inventory-search');
  const inventoryResults = byId('fit-inventory-results');
  const inventoryFeedback = byId('fit-inventory-feedback');
  const inventoryForm = byId('fit-inventory-quantity-form');
  const inventoryQuantity = byId('fit-inventory-quantity');
  let inventoryRack;
  let inventoryIndex;
  let inventoryItem;
  let inventoryTrigger;
  let cargoSearchLoad;

  function updateInventorySearch() {
    const query = inventorySearch.value.trim().toLowerCase();
    const category = hasFittingFighterBay(fittingHulls.get(hullInput.value.trim().toLowerCase())?.id) ? 87 : 18;
    const matches = [];
    if (inventoryRack === 6 && query.length >= 2 && !fittingCargoCatalog) {
      inventoryResults.replaceChildren();
      inventoryFeedback.textContent = 'Loading Cargo inventory…';
      cargoSearchLoad ??= loadFittingCargo().then(() => {
        if (inventoryPicker.open && inventoryRack === 6 && !inventoryResults.hidden) updateInventorySearch();
      }, () => {
        if (inventoryPicker.open && inventoryRack === 6 && inventorySearch.value.trim().length >= 2) {
          inventoryFeedback.textContent = fittingCargoLoadError;
        }
      }).finally(() => { cargoSearchLoad = undefined; });
      return;
    }
    if (inventoryRack === 5 || query.length >= 2) {
      const catalog = inventoryRack === 5 ? fittingInventoryCatalog : fittingCargoCatalog;
      for (const [id, name, itemCategory] of catalog) {
        if (inventoryRack === 5 && itemCategory !== category) continue;
        if (!name.toLowerCase().includes(query)) continue;
        matches.push([id, name]);
        if (matches.length > 40) break;
      }
    }
    inventoryResults.innerHTML = matches.slice(0, 40).map(([, name]) =>
      `<li><button class="quiet-button" type="button" data-inventory-name="${escapeHtml(name)}" aria-pressed="${name === inventoryItem}">${fittingInventoryIcon(name)}<span>${escapeHtml(name)}</span></button></li>`).join('');
    inventoryFeedback.textContent = inventoryRack === 6 && query.length < 2 ? 'Enter at least two characters to search Cargo items.'
      : matches.length > 40 ? 'Showing the first 40 matches.' : matches.length ? '' : 'No matching items.';
  }

  function inventoryLines() {
    return racks[inventoryRack].value.split(/\r?\n/).filter(line => parseFitLine(line));
  }

  function selectInventoryItem(name, quantity) {
    inventoryItem = name;
    inventoryForm.hidden = !name;
    byId('fit-inventory-selection').textContent = name ?? '';
    inventoryQuantity.value = quantity;
    inventoryQuantity.setCustomValidity('');
  }

  visual.addEventListener('click', event => {
    const button = event.target.closest('[data-open-bay]');
    if (button) byId(`fit-bay-${button.dataset.openBay}`).showModal();
  });
  function openInventoryPicker(event) {
    const trigger = event.target.closest('[data-add-inventory],[data-edit-inventory]');
    if (!trigger) return;
    inventoryTrigger = trigger;
    const editing = trigger.hasAttribute('data-edit-inventory');
    inventoryRack = Number(editing ? trigger.closest('[data-inventory-items]').dataset.inventoryItems : trigger.dataset.addInventory);
    inventoryIndex = editing ? Number(trigger.dataset.editInventory) : undefined;
    const item = editing ? parseFitLine(inventoryLines()[inventoryIndex]) : null;
    const bay = byId(`fit-inventory-name-${inventoryRack}`).textContent;
    byId('fit-inventory-title').textContent = `${editing ? 'Edit' : 'Add to'} ${bay}`;
    byId('save-fit-inventory').textContent = editing ? 'Update Quantity' : 'Add Item';
    byId('remove-fit-inventory').hidden = !editing;
    byId('fit-inventory-search-field').hidden = editing;
    inventoryResults.hidden = editing;
    inventoryFeedback.hidden = editing;
    inventorySearch.value = '';
    selectInventoryItem(item?.name, item?.count || 1);
    if (!editing) updateInventorySearch();
    inventoryPicker.showModal();
    (editing ? inventoryQuantity : inventorySearch).focus();
  }
  for (const bay of inventoryBays) {
    bay.addEventListener('click', openInventoryPicker);
    bay.querySelector('[data-close-bay]').addEventListener('click', () => bay.close());
  }
  inventorySearch.addEventListener('input', updateInventorySearch);
  inventoryQuantity.addEventListener('input', () => inventoryQuantity.setCustomValidity(''));
  inventoryResults.addEventListener('click', event => {
    const button = event.target.closest('[data-inventory-name]');
    if (!button) return;
    inventoryResults.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    selectInventoryItem(button.dataset.inventoryName, 1);
    inventoryQuantity.focus();
  });
  function applyInventoryLines(lines) {
    const field = racks[inventoryRack];
    field.value = lines.join('\n');
    field.dispatchEvent(new Event('input'));
    inventoryPicker.close();
  }
  inventoryForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!inventoryItem) return;
    const lines = inventoryLines();
    const existing = inventoryIndex ?? lines.findIndex(line => parseFitLine(line)?.name.toLowerCase() === inventoryItem.toLowerCase());
    const previous = inventoryIndex === undefined && existing >= 0 ? parseFitLine(lines[existing]).count : 0;
    const quantity = previous + inventoryQuantity.valueAsNumber;
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      inventoryQuantity.setCustomValidity('Enter a valid whole number for the stack.');
      inventoryQuantity.reportValidity();
      return;
    }
    lines[existing < 0 ? lines.length : existing] = `${inventoryItem} x${quantity}`;
    applyInventoryLines(lines);
  });
  byId('remove-fit-inventory').addEventListener('click', () => {
    const lines = inventoryLines();
    lines.splice(inventoryIndex, 1);
    applyInventoryLines(lines);
  });
  byId('close-fit-inventory').addEventListener('click', () => inventoryPicker.close());
  inventoryPicker.addEventListener('close', () => {
    (inventoryTrigger?.isConnected ? inventoryTrigger : byId(`fit-bay-${inventoryRack}`).querySelector('[data-add-inventory]'))?.focus();
  });
  for (const panel of [...inventoryBays, inventoryPicker]) {
    panel.addEventListener('error', event => {
      if (event.target.matches('.fit-inventory-icon img')) event.target.hidden = true;
    }, true);
  }
  const library = byId('fit-library-dialog');
  const libraryList = library.querySelector('.fit-library-list');
  byId('open-fit-library').addEventListener('click', () => {
    library.showModal();
    const firstOpen = !renderedLibrary;
    renderFittingPilotFits();
    if (firstOpen) libraryList.scrollTop = previousScroll;
  });
  byId('close-fit-library').addEventListener('click', () => library.close());
  const librarySearch = byId('fit-library-search');
  const fitTree = byId('fit-library-tree');
  const librarySource = byId('fit-library-source');
  const libraryDetails = byId('fit-library-details');
  const libraryOpen = byId('fit-library-open');
  const libraryExport = byId('fit-library-export');
  let selectedFitId;
  let selectedFitting;
  let libraryIndexSource;
  let libraryIndex = [];
  let visibleLibraryFits = [];
  let renderedLibrary;
  const fittingPageSize = 60;
  let fittingPages = [];

  function renderFittingLibraryRows(entries, source) {
    return entries.map(({ fit }) => {
      const id = escapeHtml(String(fit.id));
      return `<li class="fit-library-row">
        <button class="fit-library-entry" type="button" data-select-fit="${id}" aria-pressed="${String(fit.id) === selectedFitId}">${escapeHtml(fit.name)}</button>
        <button class="text-button fit-library-delete" type="button" data-delete-fit="${id}" data-delete-source="${source}" aria-label="Delete ${escapeHtml(fit.name)}">Delete</button>
      </li>`;
    }).join('');
  }

  function showLibraryPreview(fits, pilot, online) {
    selectedFitting = undefined;
    const item = fits.find(({ fit }) => String(fit.id) === selectedFitId);
    libraryOpen.hidden = true;
    libraryExport.disabled = true;
    if (!item) {
      selectedFitId = undefined;
      libraryDetails.innerHTML = '<p class="fit-library-empty">No Fitting Selected</p>';
      return;
    }
    const { fit, ship, hull } = item;
    try {
      const draft = online ? importEveSavedFit(fit) : { ...fit, slots: [...fit.slots] };
      const usage = fitSlotUsage(draft);
      const source = online ? { pilotId: pilot.id, fitId: fit.id, snapshot: JSON.stringify(draft) } : undefined;
      selectedFitting = { draft, usage, source };
      const artwork = shipSnapshotImage(ship, 'fit-library-preview-image', ship?.catalogIcon);
      const groups = [2, 1, 0, 3, 4, 5, 6].map(index => {
        const rows = usage.rows?.[index];
        if (!rows?.length) return '';
        const label = index === 3 ? 'Rig Slots'
          : index === 5 && hasFittingFighterBay(usage.hull?.id) ? 'Fighter Bay' : fittingGroups[index];
        return `<section>
          <h4>${label}</h4>
          <ul>${rows.map(row => `<li>${escapeHtml(row.name)}${row.count > 1 ? ` ×${row.count}` : ''}</li>`).join('')}</ul>
        </section>`;
      }).join('');
      libraryDetails.innerHTML = `<header>${artwork}<div><h4>${escapeHtml(fit.name)}</h4><p>${escapeHtml(hull)}</p></div></header>
        ${groups || '<p>No modules or inventory items.</p>'}`;
      const image = libraryDetails.querySelector('[data-ship-snapshot]');
      if (image) void applyShipSnapshot(image, image.dataset.shipSnapshot);
      libraryOpen.hidden = false;
      libraryExport.disabled = !usage.hull || Boolean(usage.issues.length);
    } catch (error) {
      libraryDetails.textContent = error.message;
    }
  }

  const authorizeLibrary = byId('authorize-fit-library');
  const eveFitStatus = byId('eve-fit-status');
  let previewHull;

  renderFittingPilotFits = () => {
    if (!library.isConnected || !library.open) return;
    if (libraryList.dataset.searching !== 'true') {
      for (const group of libraryList.querySelectorAll('[data-fit-group]')) {
        fittingLibraryExpanded.set(group.dataset.fitGroup, group.open);
      }
    }
    const terms = fittingLibraryQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    libraryList.dataset.searching = String(Boolean(terms.length));
    const scrollTop = libraryList.scrollTop;
    const pilot = activeLinkedProfile();
    const source = fittingLibrarySource;
    const online = source === 'online';
    librarySource.value = source;
    const state = fittingPilotFits?.id === pilot?.id ? fittingPilotFits : null;
    authorizeLibrary.hidden = !online || !pilot || !characterBridge?.listFittings || Boolean(pilot.canReadFittings);
    eveFitStatus.textContent = !online ? '' : !pilot ? 'Connect an EVE character to browse online fittings.'
      : state?.loading ? `Loading ${pilot.name}’s saved fittings…`
      : state?.error || (pilot?.canReadFittings && state && !state.fits.length
        ? `${pilot.name} has no saved fittings in EVE.` : '');
    const sourceFits = online ? state?.fits ?? [] : fits;
    if (renderedLibrary?.source === source && renderedLibrary.fits === sourceFits &&
        renderedLibrary.query === fittingLibraryQuery) return;
    renderedLibrary = { source, fits: sourceFits, query: fittingLibraryQuery };
    if (libraryIndexSource !== sourceFits) {
      libraryIndexSource = sourceFits;
      libraryIndex = sourceFits.map(fit => {
        const ship = online ? shipsByTypeId.get(fit.hullId) : shipsByName.get(fit.hull.toLowerCase());
        const type = ship?.class || 'Other Ships';
        const faction = ship?.faction || 'Other Factions';
        const hull = fit.hull || ship?.name || 'Unknown hull';
        return { fit, ship, type, faction, hull, search: [fit.name, type, faction, hull].join(' ').toLowerCase() };
      }).sort((a, b) => a.type.localeCompare(b.type) || a.faction.localeCompare(b.faction) ||
        a.hull.localeCompare(b.hull) || a.fit.name.localeCompare(b.fit.name));
    }
    const groupedFits = terms.length ? libraryIndex.filter(({ search }) => terms.every(term => search.includes(term))) : libraryIndex;
    visibleLibraryFits = groupedFits;
    byId('fit-library-count').textContent = terms.length
      ? `Fittings (${groupedFits.length} of ${sourceFits.length})` : `Fittings (${sourceFits.length})`;
    const groupDetails = (key, label, contents) =>
      `<details class="fit-library-group" data-fit-group="${escapeHtml(`${source}/${key}`)}"${terms.length || fittingLibraryExpanded.get(`${source}/${key}`) !== false ? ' open' : ''}>
        <summary>${label}</summary>${contents}</details>`;
    fittingPages = [];
    fitTree.innerHTML = [...Map.groupBy(groupedFits, item => item.type)].map(([type, byType]) =>
      groupDetails(`class/${type}`, escapeHtml(type),
        [...Map.groupBy(byType, item => item.faction)].map(([faction, byFaction]) =>
          groupDetails(`class/${type}/${faction}`, escapeHtml(faction),
            [...Map.groupBy(byFaction, item => item.hull)].map(([hull, hullFits]) => {
              const { ship } = hullFits[0];
              const icon = shipSnapshotImage(ship, 'fit-library-ship-image', ship?.catalogIcon, { lazy: true });
              const selectedIndex = hullFits.findIndex(({ fit }) => String(fit.id) === selectedFitId);
              const firstPageSize = Math.max(fittingPageSize, selectedIndex + 1);
              const firstPage = renderFittingLibraryRows(hullFits.slice(0, firstPageSize), source);
              const more = hullFits.length > firstPageSize
                ? `<button class="quiet-button" type="button" data-more-fits="${fittingPages.push(hullFits) - 1}">Show more fittings</button>` : '';
              return groupDetails(`hull/${hull}`, `${icon}${escapeHtml(hull)} <small>${hullFits.length}</small>`, `<ul>${firstPage}</ul>${more}`);
            }).join('')
          )).join('')
      )).join('');
    for (const image of fitTree.querySelectorAll('img[data-ship-snapshot]')) {
      void applyShipSnapshot(image, image.dataset.shipSnapshot);
    }
    byId('fit-library-no-results').textContent = !online && !sourceFits.length ? 'No locally saved fittings yet.'
      : terms.length && sourceFits.length && !groupedFits.length ? 'No matching fittings.' : '';
    showLibraryPreview(groupedFits, pilot, online);
    libraryList.scrollTop = scrollTop;
  };
  librarySource.addEventListener('change', () => {
    fittingLibrarySource = librarySource.value;
    selectedFitId = undefined;
    libraryList.scrollTop = 0;
    renderFittingPilotFits();
  });
  byId('fit-library-collapse').addEventListener('click', () => {
    for (const group of fitTree.querySelectorAll('details[open]')) {
      group.open = false;
      fittingLibraryExpanded.set(group.dataset.fitGroup, false);
    }
  });
  librarySearch.addEventListener('input', () => {
    fittingLibraryQuery = librarySearch.value;
    libraryList.scrollTop = 0;
    renderFittingPilotFits();
  });

  const fittingPriceReadout = { key: undefined, quoteTimer: undefined };
  const formatResource = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
  const formatCapacity = new Intl.NumberFormat('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const formatTwoDecimals = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatTracking = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 });
  let renderedFlightStats;
  const stableFlightReadout = new Map();
  let renderedReadoutHull;
  const renderedReadout = new Map();
  const readoutMarkup = html => html.replace(/^<details([^>]*?) open>/, '<details$1>');
  function updateReadoutSection(readout, heading, html, replace = false) {
    // The current open state lives on the details element.
    const markup = readoutMarkup(html);
    const previous = renderedReadout.get(heading);
    if (previous?.element.parentElement === readout) {
      if (!replace && previous.markup === markup) return;
      const next = previous.element.nextElementSibling;
      previous.element.outerHTML = html;
      renderedReadout.set(heading, { markup, element: next?.previousElementSibling ?? readout.lastElementChild });
    } else {
      readout.insertAdjacentHTML('beforeend', html);
      renderedReadout.set(heading, { markup, element: readout.lastElementChild });
    }
  }
  function renderFittingResources(usage, { selectionOnly = false, reuseFlightStats = selectionOnly } = {}) {
    if (!reuseFlightStats) renderedFlightStats = undefined;
    if (!selectionOnly) stableFlightReadout.clear();
    const selectionIndependent = (key, calculate) => {
      if (!stableFlightReadout.has(key)) stableFlightReadout.set(key, calculate());
      return stableFlightReadout.get(key);
    };
    const readout = visual.querySelector('.fit-readout-values');
    if (!usage.hull) {
      clearTimeout(fittingPriceReadout.quoteTimer);
      renderedReadout.clear();
      renderedReadoutHull = undefined;
      projectedSourceControl = undefined;
      readout.innerHTML = '<p>Select a hull to see its statistics.</p>';
      return;
    }
    const pilot = activeLinkedProfile();
    const { limits, totals } = calculateFittingResources(usage, activeCharacterRanks, pilot?.implants);
    const renderBayCapacity = (index, used, capacity, overLimit = used - capacity > 1e-8) => {
      const readout = byId(`fit-bay-capacity-${index}`);
      readout.dataset.overLimit = String(overLimit);
      readout.textContent = `${Number.isFinite(used) ? formatFittingVolume(used) : '—'} / ${
        Number.isFinite(capacity) ? formatFittingVolume(capacity) : '—'} m³`;
      return readout.textContent;
    };
    const remainingResource = (total, limit) =>
      limit === undefined ? '—/—' : `${formatCapacity.format(limit - total)}/${formatCapacity.format(limit)}`;
    ['cpu', 'powergrid'].forEach((key, index) => {
      const units = index === 0 ? 'tf' : 'MW';
      const total = totals[index];
      const limit = limits?.[index];
      const over = limit !== undefined && total - limit > 1e-6;
      const numbers = `${formatResource.format(total)} / ${limit === undefined ? '—' : formatResource.format(limit)}`;
      const remaining = remainingResource(total, limit);
      const percent = limit > 0 ? total / limit * 100 : 0;
      const gauge = visual.querySelector(`[data-resource-gauge="${key}"]`);
      gauge.dataset.overLimit = String(over);
      gauge.querySelector('.fit-calibration-fill').setAttribute('stroke-dasharray', `${over ? 100 : Math.min(percent, 100)} 100`);
      gauge.querySelector('.fit-calibration-value').textContent =
        `${remaining} ${units} remaining · ${numbers} ${units} used${limit > 0 ? ` (${formatResource.format(percent)}%)` : ''}${over ? ' · Over limit' : ''}`;
    });
    visual.querySelector('.fit-resource-source').textContent = pilot
      ? Array.isArray(pilot.implants) ? ''
        : `Selected pilot · ${pilot.canReadImplants ? 'Active implants unavailable' : 'Implant access required'}`
      : 'Base SDE values';
    const baseLimits = fittingBaseHullResources(usage.hull.id);
    const format = value => Number.isFinite(value) ? formatResource.format(value) : '—';
    const row = (label, value, tooltip, icon = label) => `<div><dt>${fittingStatLabel(label, value, icon, tooltip)}</dt><dd${tooltip ? ` title="${escapeHtml(tooltip)}"` : ''}>${escapeHtml(value)}</dd></div>`;
    const extraStats = [];

    const resources = ['CPU', 'Power grid'].map((label, index) => {
      const base = baseLimits?.[index];
      const limit = limits?.[index];
      const unit = index === 0 ? 'tf' : 'MW';
      const tooltip = `${label} · Remaining ${format(limit - totals[index])} ${unit} · Used ${format(totals[index])} ${unit} · Base capacity ${format(base)} ${unit} · Fitted capacity ${format(limit)} ${unit}`;
      return row(`${label} remaining`, `${remainingResource(totals[index], limit)} ${unit}`, tooltip, label);
    }).join('');
    const priceQuantities = fittingPriceQuantities(usage, fittingItemsByName);
    const { total: fitPrice, missing: unpricedItems } = estimateFittingPrice(priceQuantities, getEsiAveragePrice);
    const price = fitPrice > 0 ? `${formatFitPrice(fitPrice)} ISK${unpricedItems ? ' (partial)' : ''}` : '—';
    const priceContent = byId('fit-price-content');
    const jitaPending = navigator.onLine ? 'Checking…' : 'Offline';
    const priceKey = JSON.stringify([usage.hull.id, jitaPending, [...priceQuantities].map(([id, quantities]) =>
      [id, quantities, getEsiAveragePrice(id)])]);
    const flightSections = ['Offense', 'Defense', 'Drones'];
    const updateFlightSections = selectionOnly && priceKey === fittingPriceReadout.key &&
      flightSections.every(heading => readout.querySelector(`[data-fit-stat-section="${heading}"]`));
    const priceChanged = priceKey !== fittingPriceReadout.key;
    if (priceChanged) {
      const priceRows = fittingPriceSections.map(() => []);
      for (const [id, counts] of priceQuantities) {
        if (id === undefined) continue;
        const name = id === usage.hull.id ? usage.hull.name : fittingItemNamesById.get(id);
        const average = getEsiAveragePrice(id);
        counts.forEach((quantity, section) => {
          if (!quantity) return;
          priceRows[section].push(`<tr><th scope="row">${fittingInventoryIcon(name)}<span>${escapeHtml(name)}</span></th>
          <td>${quantity.toLocaleString('en-US')}</td><td>${average === null ? 'Unavailable' : `${formatFitPrice(average * quantity)} ISK`}</td>
          <td data-jita-item="${id}:${section}">${jitaPending}</td></tr>`);
        });
      }
      const priceBodies = priceRows.map((rows, index) => rows.length ? `<tbody>
        <tr class="fit-price-group"><th scope="rowgroup" colspan="4">${fittingPriceSections[index]}</th></tr>${rows.join('')}</tbody>` : '').join('');
      const unknownPrices = priceQuantities.has(undefined) ? '<tbody><tr><th scope="row">Unrecognized items or invalid quantities</th><td>—</td><td>Unavailable</td><td>Unavailable</td></tr></tbody>' : '';
      priceContent.innerHTML = `<table><thead><tr><th scope="col">Item</th><th scope="col">Qty</th>
        <th scope="col">ESI average</th><th scope="col">Jita 4-4 buy-now</th></tr></thead>
        ${priceBodies}${unknownPrices}<tfoot><tr><th scope="row" colspan="2">Fit total</th>
        <td>${escapeHtml(price)}</td><td data-jita-total aria-live="polite">${jitaPending}</td></tr></tfoot></table>`;
      fittingPriceReadout.key = priceKey;
    }
    const ship = shipsByTypeId.get(usage.hull.id);
    const hullResistances = fittingHullResistanceMultipliers(ship, activeCharacterRanks);
    const hullGroups = new Map((ship?.page?.attributes ?? []).map(({ group, values }) => [group, values]));
    const resolveModules = (fitUsage, useSlotStates) => onlineFittingModules(fitUsage).map(item => {
      const { module, count, slot } = item;
      const details = fittingModuleStatistics(module.name);
      const charge = fittingChargeName(item);
      const attributes = details?.attributes ?? new Map();
      let activeCount = canActivate(module, details) ? count : 0;
      let overheatedCount = 0;
      if (activeCount && useSlotStates) {
        for (let offset = 0; offset < Math.min(count, 8); offset++) {
          const key = activationKey(module.rack, slot + offset, item);
          if (inactiveSlots.has(key)) activeCount--;
          else if (overheatedSlots.has(key)) overheatedCount++;
        }
      }
      return { ...module, charge, chargeVolume: fittingItemsByName.get(charge)?.[3], group: details?.group, attributes, count, activeCount, overheatedCount };
    });
    const modules = resolveModules(usage, true);
    const rank = skill => activeCharacterRanks?.get(skill) ?? 0;
    for (const tackle of fittingSubsystemTackleStats(modules, usage.hull.id, rank)) {
      const label = `${tackle.name}${tackle.count > 1 ? ` ×${tackle.count}` : ''}${tackle.heated ? ' (overheated)' : tackle.inactive ? ' (inactive)' : ''}`;
      const values = [`${formatTwoDecimals.format(tackle.optimal / 1000)} km optimal`];
      if (tackle.falloff > 0) values.push(`${formatTwoDecimals.format(tackle.falloff / 1000)} km falloff`);
      if (Number.isFinite(tackle.velocity)) values.push(`${format(tackle.velocity)}% target velocity`);
      if (Number.isFinite(tackle.warpStrength)) values.push(`${format(tackle.warpStrength)} warp disruption strength`);
      extraStats.push(row(label, values.join(' · ')));
    }
    const dogmaSkillRank = id => rank(trainingSkillsById.get(id)?.name.toLowerCase());
    for (const { name, reactivation } of fittingSubsystemCloakStats(modules, usage.hull.id)) {
      extraStats.push(row(name, `${format(reactivation)} s reactivation delay`));
    }
    for (const nos of fittingNosferatuStats(modules, usage.hull.id, rank, pilot?.implants)) {
      const label = `${nos.name}${nos.count > 1 ? ` ×${nos.count}` : ''}${nos.heated ? ' (overheated)' : nos.inactive ? ' (inactive)' : ''}`;
      const range = `${formatTwoDecimals.format(nos.optimal / 1000)} km optimal` +
        (nos.falloff > 0 ? ` · ${formatTwoDecimals.format(nos.falloff / 1000)} km falloff` : '');
      extraStats.push(row(label, `Up to ${format(nos.amount)} GJ per module / ${format(nos.duration)} s · ${range}`,
        'Transfer depends on the target and capacitor conditions.'));
    }
    const repairSource = projectedSourceFit();
    const sourceUsage = repairSource ? fitSlotUsage(repairSource) : null;
    const sourcePilot = linkedProfiles.find(profile => String(profile.id) === projectedEffects.pilotId);
    const sourceRanks = sourcePilot ? characterSkillRanks(sourcePilot) : activeCharacterRanks;
    const sourceImplants = (sourcePilot ?? pilot)?.implants;
    const sourceRank = skill => sourceRanks?.get(skill) ?? 0;
    const fittedSources = sourceUsage?.hull ? resolveModules(sourceUsage, false) : [];
    const heatedModules = new Set();
    const heatOptions = [...projectedEffects.heatControls.values()].map(({ attribute, label, effects, sources }) => {
      const eligibleEffects = effects();
      const eligible = fittedSources.filter(module => module.activeCount > 0 &&
        fittingDogmaType(module.name)?.effects.some(([id]) => eligibleEffects.has(id)));
      if (!eligible.length) return '';
      const checked = sources.has(repairSource.id);
      if (checked) eligible.forEach(module => heatedModules.add(module));
      return `<label class="fit-drone-flight"><span>${label}</span>
        <input type="checkbox" ${attribute}${checked ? ' checked' : ''}></label>`;
    }).join('');
    const sourceModules = fittedSources.map(module => heatedModules.has(module)
      ? { ...module, overheatedCount: module.activeCount } : module);
    const sourceDistance = projectedEffects.distanceKm === null ? null : projectedEffects.distanceKm * 1000;
    const modeIds = fittingTacticalModes.get(Number(usage.hull.id));
    const modeId = tacticalModeByHull.get(Number(usage.hull.id)) ?? modeIds?.[0];
    const tacticalMode = fittingDogma.types[modeId];
    const tacticalModeSelect = modeIds ? `<label class="fit-drone-flight"><span>Tactical mode</span>
      <select data-fit-tactical-mode data-hull-id="${usage.hull.id}">${modeIds.map(id =>
        `<option value="${id}"${id === modeId ? ' selected' : ''}>${escapeHtml(fittingDogma.types[id].name.split(' ').slice(1).join(' '))}</option>`
      ).join('')}</select></label>` : '';
    const dampening = fittingProjectedDampening(sourceModules, sourceUsage?.hull?.id, sourceRank, sourceDistance, modules,
      usage.hull.id, rank, capacitorPreviewBooster, tacticalMode);
    const dogmaHullAttributes = selectionIndependent('hull', () =>
      fittedDogmaHullAttributes(usage.hull.id, modules, dogmaSkillRank, pilot?.implants, dampening, tacticalMode));
    const jamChance = fittingProjectedEcm(sourceModules, sourceUsage?.hull?.id, sourceRank, sourceDistance, {
      attributes: dogmaHullAttributes, modules, hullId: usage.hull.id, rank, boosterId: capacitorPreviewBooster, mode: tacticalMode
    });
    const operational = selectionIndependent('operational', () =>
      fittingOperationalStats(hullGroups, modules, rank, usage.hull.id, null, pilot?.implants, capacitorPreviewBooster, tacticalMode));
    const cargoBase = fittingBayCapacities[usage.hull.id]?.[0];
    const cargoCapacity = (cargoBase + operational.cargoAddition) * operational.cargoMultiplier;
    const cargoUsed = usage.rows[6].reduce((sum, item) => {
      const reference = fittingItemsByName.get(item.name.toLowerCase());
      return sum + (reference?.[4] ?? reference?.[3]) * item.count;
    }, 0);
    renderBayCapacity(6, cargoUsed, cargoCapacity);
    const incomingRepair = sourceUsage?.hull
      ? fittingIncomingRepair(sourceUsage.hull.id, sourceModules, sourceRank, sourceDistance, usage.hull.id, modules)
      : null;
    const projectedRepair = fits.some(canProjectFit) ? `<label class="fit-drone-flight">
      <span>Projected effects source</span>
      <select data-fit-repair-source></select></label>${incomingRepair ? `
      ${linkedProfiles.length ? `<label class="fit-drone-flight"><span>Source pilot</span>
        <select data-fit-repair-pilot><option value="">Current pilot</option>${linkedProfiles.map(profile =>
          `<option value="${escapeHtml(String(profile.id))}"${profile === sourcePilot ? ' selected' : ''}>${escapeHtml(profile.name)}</option>`
        ).join('')}</select></label>` : ''}
      <label class="fit-drone-flight"><span>Distance (km)</span>
        <input data-fit-repair-distance type="number" min="0" step="any" placeholder="Optimal" value="${projectedEffects.distanceKm ?? ''}"></label>
      ${heatOptions}
      <dl class="fit-stat-pairs">${incomingRepair.map(([layer, rate]) =>
        row(`Incoming ${layer} repair`, `${format(rate)} HP/s`)
      ).join('') || '<div>No incoming repair at these settings.</div>'}</dl>` : ''}` : '';
    const {
      capacity: capacitorCapacity, recharge: capacitorRecharge, warfareResistance = 0
    } = fittedDogmaCapacitor(usage.hull.id, modules, dogmaSkillRank,
      [...(pilot?.implants ?? []), capacitorPreviewBooster]) ?? {};
    const capacitorBoosterSelect = `<label class="fit-drone-flight"><span>Consumable booster preview</span>
      <select data-fit-capacitor-booster title="Preview a booster with no side effects"><option value="">None</option>${[...fittingCapacitorPreviewBoosters, ...fittingRepairPreviewBoosters, ...fittingDisruptionResistanceBoosters, ...fittingResistancePreviewBoosters()].map(id =>
        `<option value="${id}"${id === capacitorPreviewBooster ? ' selected' : ''}>${escapeHtml(fittingDogma.boosterChoices[id][0])}</option>`
      ).join('')}</select></label>`;
    const cyclingModules = modules.filter(module => module.activeCount > 0)
      .map(module => ({ ...module, count: module.activeCount }));
    const signatureRow = hullGroups.get('Targeting')?.find(([label]) => /^signature radius$/i.test(label));
    const targetSignature = signatureRow ? operational.signatureBase * operational.signatureMultiplier *
      fittingTacticalMultiplier(tacticalMode, 552) : undefined;
    const triage = fittingActiveTriage(modules);
    const projectedCapacitor = fittingProjectedCapacitor(sourceModules, sourceDistance,
      warfareResistance, sourceUsage?.hull?.id, sourceRank, targetSignature, modules, sourceImplants);
    const capacitor = selectionIndependent('capacitor', () =>
      fittingCapacitor(capacitorCapacity, capacitorRecharge, cyclingModules, rank, ship, modules,
        projectedCapacitor, pilot?.implants, tacticalMode));
    renderedFlightStats ??= {
      dps: fittingDps(usage, modules, fittingItemsByName, ship, rank, Boolean(activeCharacterRanks), pilot?.implants, tacticalMode),
      fighters: fittingFighterStats(usage, modules, ship.typeId, rank, enabledFighterBombs)
    };
    const { dps, fighters } = renderedFlightStats;
    const projectedDisruption = fittingProjectedWeaponDisruption(sourceModules, sourceUsage?.hull?.id, sourceRank, sourceDistance,
      fittingDisruptionSusceptibility(2113, modules, usage.hull.id, rank, capacitorPreviewBooster, tacticalMode));
    const weaponStats = selectionIndependent('weapons', () =>
      fittingWeaponStats(modules, usage.hull.id, rank, tacticalMode, pilot?.implants, projectedDisruption));
    const spoolRow = dps?.longestSpool > 0
      ? `<div><dt>Fully spooled weapon DPS</dt><dd>${format(dps.maxSpooledWeapon)} DPS after ${format(dps.longestSpool)} s</dd></div>` : '';
    const weaponDetails = weaponStats.length ? `<dl>${spoolRow}${weaponStats.map(weapon => {
      const label = `${weapon.name}${weapon.count > 1 ? ` ×${weapon.count}` : ''}${weapon.charge ? ` · ${weapon.charge}` : ''}`;
      const values = weapon.bomb
        ? `${format(weapon.bomb.damage)} HP per bomb · ${format(weapon.bomb.travel / 1000)} km travel · ${format(weapon.bomb.blastRadius / 1000)} km blast radius`
        : weapon.area ? `${format(weapon.area.damage)} HP per pulse · ${formatTwoDecimals.format(weapon.area.radius / 1000)} km blast radius`
        : weapon.chainTargets ? `${formatTwoDecimals.format(weapon.optimal / 1000)} km optimal · up to ${format(weapon.chainTargets)} targets · ${format(weapon.arcRange / 1000)} km arc range`
        : Number.isFinite(weapon.velocity)
        ? `${formatTwoDecimals.format(weapon.velocity)} m/s · ${formatTwoDecimals.format(weapon.flightTime)} s flight time · ${formatTwoDecimals.format(weapon.explosionRadius)} m explosion radius · ${formatTwoDecimals.format(weapon.explosionVelocity)} m/s explosion velocity`
        : `${formatTwoDecimals.format(weapon.optimal / 1000)} km optimal · ${formatTwoDecimals.format(weapon.falloff / 1000)} km falloff · ${formatTracking.format(weapon.tracking)} tracking`;
      return `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(values)}</dd></div>`;
    }).join('')}</dl>` : '';
    const selection = readout.querySelector('[data-fit-drone-flight]')?.value;
    const mixed = selection === ':mixed' && dps?.flights.length > 1
      ? fittingMixedDroneFlight(dps, mixedDroneQuantities) : null;
    const flight = mixed ?? (selection === '' ? undefined : dps?.flights.find(entry => entry.name === selection) ?? dps?.flights[0]);
    if (triage) {
      const fuelUnits = usage.rows[6].reduce((sum, item) => sum + (fittingItemsByName.get(item.name.toLowerCase())?.[0] ===
        triage.attributes[713] ? item.count : 0), 0);
      const { perCycle, secondsPerCycle, cycles } = fittingTriageFuel(triage, rank, fuelUnits);
      extraStats.push(row('Triage fuel', `${format(perCycle)} units / ${format(secondsPerCycle)} s · ${format(cycles)} full cycles`,
        'Strontium Clathrates in Cargo', 'cargo'));
    }
    const flightSelect = dps?.flights.length ? `<label class="fit-readout-option">Drone flight
      <select data-fit-drone-flight><option value="">None</option>${dps.flights.map(entry =>
        `<option value="${escapeHtml(entry.name)}"${entry === flight ? ' selected' : ''}>${escapeHtml(entry.name)} ×${entry.active}</option>`).join('')}
      ${dps.flights.length > 1 ? `<option value=":mixed"${mixed ? ' selected' : ''}>Mixed flight</option>` : ''}
      </select></label>${mixed ? dps.flights.map(entry => {
        const count = mixed.selected.get(entry.name);
        const max = Math.min(entry.active, count + dps.droneLimit - mixed.active,
          count + Math.floor((dps.bandwidth - mixed.used) / entry.bandwidth));
        return `<label class="fit-drone-flight"><span>${escapeHtml(entry.name)}</span>
          <input data-fit-drone-count="${escapeHtml(entry.name)}" type="number" min="0" max="${max}" step="1" value="${count}"></label>`;
      }).join('') : ''}` : '';
    const flightDurabilityRows = (unit, stats) => [
      row(`${unit} HP`, `${format(stats.shield)} shield · ${format(stats.armor)} armor · ${format(stats.hull)} hull`),
      row(`${unit} EHP`, `${format(stats.effectiveHp)} EHP`, `Per ${unit.toLowerCase()} against an even damage mix`),
      row('Shield recharge', `${format(stats.peakRecharge)} HP/s peak · ${format(stats.recharge)} s recharge`),
      row(`${unit} signature`, `${format(stats.signature)} m`)
    ].join('');
    const selectedDrones = (dps?.flights ?? []).filter(entry => mixed ? mixed.selected.get(entry.name) > 0 : entry === flight);
    const miningRates = mixed ? mixed.miningRates : flight?.mining ? { [flight.mining.resource]: flight.mining.rate } : {};
    const droneMining = Object.entries(miningRates).map(([resource, rate]) =>
      row(`${resource} mining rate`, `${format(rate)} m³/min`, 'Mining rate at the target')).join('') +
      selectedDrones.filter(entry => entry.mining).map(({ name, mining, speed }) =>
        row(name, `${format(mining.yieldPerCycle)} m³ per drone · ${format(mining.cycle)} s cycle · ${format(speed)} m/s`)).join('');
    const droneApplication = selectedDrones.filter(entry => Number.isFinite(entry.optimal))
      .map(({ name, optimal, falloff, tracking, speed, utility }) => row(name, [
        `${formatTwoDecimals.format(optimal / 1000)} km optimal`,
        ...(falloff > 0 ? [`${formatTwoDecimals.format(falloff / 1000)} km falloff`] : []),
        ...(Number.isFinite(tracking) ? [`${formatTracking.format(tracking)} tracking`] : []),
        speed < .01 ? 'Stationary' : `${format(speed)} m/s`
      ].join(' · ')) + (utility ? row('Effect per drone', [
        ...utility.effects.map(({ label, value, unit }) => `${label} ${format(value)}${unit}`),
        ...(utility.optimal !== undefined && utility.optimal !== optimal
          ? [`${formatTwoDecimals.format(utility.optimal / 1000)} km optimal`] : []),
        `${format(utility.cycle)} s cycle`
      ].join(' · '), 'Base effect before target modifiers') : '')).join('');
    const openDroneDetails = new Set([...readout.querySelectorAll('[data-fit-drone-durability][open]')]
      .map(details => details.dataset.fitDroneDurability));
    const droneDurability = selectedDrones.map(({ name, durability }) =>
      `<details data-fit-drone-durability="${escapeHtml(name)}"${openDroneDetails.has(name) ? ' open' : ''}>
        <summary>${escapeHtml(name)} durability</summary><dl>${flightDurabilityRows('Drone', durability)}</dl></details>`).join('');
    const depletionSeconds = Math.floor(capacitor?.seconds);
    const depletionTime = [Math.floor(depletionSeconds / 60), depletionSeconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    const capStatus = !capacitor ? '—' : capacitor.seconds !== undefined ? `Depletes in ${depletionTime}`
      : capacitor.projectedStability !== null ? `Stable at ~${formatCapacity.format(capacitor.projectedStability * 100)}%`
      : capacitor.stable !== null ? `Stable at ~${format(capacitor.stable * 100)}%` : 'Unstable';
    const shieldBoostTooltip = operational.shieldReloads.length ? [
      'Local shield boost',
      `${format(operational.sustainedShieldBoost)} HP/s including reloads`,
      ...operational.shieldReloads.map(({ name, cycles, reload, cycleSeconds }) =>
        `${name} · ${cycles} cycles / ${format(cycles * cycleSeconds)} s · ${format(reload)} s reload`)
    ].join(' · ') : undefined;
    const sectionRows = {
      Defense: row('Local armor repair', `${format(operational.armorRepair)} HP/s`, operational.armorReloads.length ? [
        'Local armor repair',
        ...operational.armorReloads.map(({ name, cycles, reload, cycleSeconds }) =>
          `${name} · ${cycles} cycles / ${format(cycles * cycleSeconds)} s · ${format(reload)} s reload`)
      ].join(' · ') : undefined) +
        (operational.shieldBoost > 0 ? row('Local shield boost', `${format(operational.shieldBoost)} HP/s`, shieldBoostTooltip) : '') +
        (operational.hullRepair > 0 ? row('Local hull repair', `${format(operational.hullRepair)} HP/s`) : '') +
        (operational.remoteArmorRepair > 0 ? row('Outgoing armor repair', `${format(operational.remoteArmorRepair)} HP/s`) : '') +
        (operational.remoteShieldRepair > 0 ? row('Outgoing shield repair', `${format(operational.remoteShieldRepair)} HP/s`) : '') +
        (operational.remoteHullRepair > 0 ? row('Outgoing hull repair', `${format(operational.remoteHullRepair)} HP/s`) : '') +
        Object.entries(flight?.repairs ?? {}).filter(([, rate]) => rate > 0).map(([layer, rate]) =>
          row(`Drone ${layer.toLowerCase()} repair`, `${format(rate)} HP/s`, undefined, `outgoing ${layer.toLowerCase()} repair`)).join('')
    };
    const fighterFlight = fighters && fittingMixedFighterFlight(fighters, mixedFighterQuantities);
    if (fighterFlight) mixedFighterQuantities = fighterFlight.selected;
    const bay = fittingBayUsage(usage, fittingItemsByName, rank, modules);
    const bayLabel = fighterBayHullIds.has(usage.hull.id) ? 'Fighter Bay' : 'Drone Bay';
    droneBayButton.title = `${bayLabel} · ${renderBayCapacity(5, bay.used, bay.capacity, bay.overLimit)}`;
    const fighterRows = fighters ? row('Fighter tubes', `${fighterFlight.active}/${fighters.tubes}`) +
      [...fighters.limits].filter(([, limit]) => limit > 0).map(([role, limit]) =>
        row(`${role} squadrons`, `${fighterFlight.usedByRole.get(role) ?? 0}/${limit}`)).join('') +
      row('Selected fighters', fighterFlight.selectedFighters) +
      row('Reserve fighters', fighters.onboard - fighterFlight.selectedFighters) +
      row('Fighter DPS', `${format(fighterFlight.dps)} DPS`) +
      row('Sustained fighter DPS', `${format(fighterFlight.sustainedDps)} DPS`,
        'Uses the better average of recalling to rearm or firing without limited ordnance') +
      row('Fighter volley', `${format(fighterFlight.volley)} HP`) : '';
    const openFighterDetails = new Set([...readout.querySelectorAll('[data-fit-fighter-abilities][open]')]
      .map(details => details.dataset.fitFighterAbilities));
    const fighterRange = (optimal, falloff) => `${format(optimal / 1000)} km${falloff > 0 ? ` + ${format(falloff / 1000)} km falloff` : ''}`;
    const fighterMagazine = magazine => magazine
      ? ` · ${magazine.charges} charges · ${format(magazine.fullRearm)} s full rearm` : '';
    const fighterRearm = magazine => magazine ? `${format(magazine.perCharge)} s per spent charge plus refueling` : undefined;
    const fighterSelect = fighters?.squadrons.map(squadron => {
      const { name, available, size, maxSize, role, dps, speed, orbit, lockRange, propulsion, support, attacks,
        jump, refuel, bomb, kamikaze, durability } = squadron;
      const count = fighterFlight.selected.get(name);
      const max = fittingFighterSelectionLimit(squadron, count + fighters.tubes - fighterFlight.active,
        count + fighters.limits.get(role) - fighterFlight.usedByRole.get(role));
      const abilityRows = [
        row('Speed', `${format(speed)} m/s`),
        row('Orbit range', fighterRange(orbit)),
        row('Lock range', fighterRange(lockRange)),
        flightDurabilityRows('Fighter', durability),
        ...(durability.microwarpSignature !== null ? [row('Microwarpdrive signature', `${format(durability.microwarpSignature)} m`)] : []),
        ...(durability.evasive ? [row('Evasive durability',
          `${format(durability.evasive.effectiveHp)} EHP · ${format(durability.evasive.signature)} m signature`)] : []),
        row('Refuel time', `${format(refuel)} s`),
        ...propulsion.map(ability => row(ability.label, `${format(ability.speed)} m/s · ${format(ability.cycle)} s`)),
        ...(jump ? [row('Micro jump drive', `${fighterRange(jump.distance)} · ${format(jump.cycle)} s`)] : []),
        ...attacks.filter(ability => ability.optimal > 0).map(ability =>
          row(ability.label, fighterRange(ability.optimal, ability.falloff) + fighterMagazine(ability.magazine),
            fighterRearm(ability.magazine))),
        ...(bomb ? [
          row(bomb.name, `${format(bomb.damage)} HP per bomb · ${format(bomb.damage * size)} HP per squadron launch`),
          row('Bomb travel', `${fighterRange(bomb.travel)} · ${fighterRange(bomb.blastRadius)} blast radius`),
          row('Bomb cycle', `${format(bomb.cycle)} s${fighterMagazine(bomb.magazine)}`, fighterRearm(bomb.magazine))
        ] : []),
        ...(kamikaze ? [row('Kamikaze base damage',
          kamikaze.damage.map((damage, index) => `${format(damage)} ${['EM', 'thermal', 'kinetic', 'explosive'][index]}`).join(' · '),
          'One-time ability attributes, separate from the recurring DPS estimate'),
        row('Kamikaze range', `${format(kamikaze.range)} m · ${format(kamikaze.signature)} m signature attribute`)] : []),
        ...support.map(ability => {
          const values = ability.label === 'ECM' && ability.strengths.every(({ amount }) => amount === ability.strengths[0].amount)
            ? `${format(ability.strengths[0].amount)} strength per sensor`
            : ability.strengths.map(({ unit, amount }) => `${format(amount)}${unit.startsWith('%') ? '' : ' '}${unit}`).join(' · ');
          return row(ability.label, `${fighterRange(ability.optimal, ability.falloff)} · ${values} · ${format(ability.cycle)} s`,
            'Listed strength per fighter');
        })
      ].join('');
      return `<label class="fit-drone-flight"><span>${escapeHtml(name)} · ${role} · ${size}/${maxSize} fighters · ${format(dps)} DPS</span>
        <input data-fit-fighter-count="${escapeHtml(name)}" type="number" min="0" max="${max}" step="1" value="${count}" aria-label="${escapeHtml(name)} squadrons"></label>
        <details data-fit-fighter-abilities="${escapeHtml(name)}"${openFighterDetails.has(name) ? ' open' : ''}>
          <summary>${escapeHtml(name)} abilities</summary><dl>${abilityRows}</dl>
          ${bomb ? `<label class="fit-readout-option"><input type="checkbox" data-fit-fighter-bombs="${escapeHtml(name)}"${bomb.enabled ? ' checked' : ''}> Include bombs in DPS</label>` : ''}</details>`;
    }).join('') ?? '';
    const screenshotOrder = {
      Capacitor: [['capacitor capacity', 'capacitor recharge time'], ['net capacitor'], ['single-use activations']],
      Offense: [['weapon dps', 'weapon volley'], ['sustained total dps']],
      Targeting: [['sensor strength', 'scan resolution'],
        ['signature radius', 'max locked targets', 'maximum locked targets'], ['projected jam chance']],
      Navigation: [['mass', 'inertia modifier'], ['ship warp speed', 'align time']],
      Drones: fighters ? [['fighter squadrons']] : [['drone bandwidth', 'drone control range'], ['active drones', 'drone volley']]
    };
    const headerStats = {
      Capacitor: ['Capacitor stability', capStatus],
      Offense: ['Total DPS', dps ? `${formatCapacity.format(dps.weapon + (flight?.dps ?? 0) + (fighterFlight?.dps ?? 0))}${dps.incomplete ? '+' : ''} DPS` : '—'],
      Drones: fighters ? null : ['Drone DPS', dps ? `${formatCapacity.format(flight?.dps ?? 0)} DPS` : '—']
    };
    const orderedRows = new Map([
      ['net capacitor', capacitor ? row('Net capacitor', `${formatCapacity.format(capacitor.peak - capacitor.drain)} GJ/s`,
        `Net capacitor · Peak recharge ${format(capacitor.peak)} GJ/s · Net cycling draw ${format(capacitor.drain)} GJ/s` +
        (projectedCapacitor.length ? ` · Projected net draw ${format(projectedCapacitor.reduce((sum, cycle) => sum + cycle.energy / cycle.duration, 0))} GJ/s` : '') +
        (warfareResistance > 0 ? ` · Capacitor warfare resistance ${formatCapacity.format(warfareResistance * 100)}%` : '')) : ''],
      ['single-use activations', capacitor?.activations.map(({ name, energy, duration, canActivate }) =>
        row('Hull energizer', canActivate ? `${format(duration)} s protection · ${format(energy)} GJ once`
          : `Requires ${format(energy)} GJ`, name, 'structure')).join('')],
      ['weapon dps', row('Weapon DPS', dps ? format(dps.weapon) : '—',
        dps?.sustainedWeapon < dps?.weapon ? `Weapon DPS · ${format(dps.sustainedWeapon)} DPS including reloads` : undefined)],
      ['weapon volley', row('Weapon volley', dps ? `${format(dps.volley)} HP` : '—')],
      ['sustained total dps', dps && fighterFlight?.active > 0 ? row('Sustained total DPS',
        `${format(dps.sustainedWeapon + (flight?.dps ?? 0) + fighterFlight.sustainedDps)} DPS`,
        'Includes weapon reloads and fighter rearm') : ''],
      ['projected jam chance', jamChance === null ? '' : row('Projected jam chance',
        `${jamChance > 0 && jamChance < .0001 ? '<0.01' : formatTwoDecimals.format(jamChance * 100)}% per cycle`)],
      ['align time', row('Align time', Number.isFinite(operational.align) ? `${formatTwoDecimals.format(operational.align)} s` : '—')],
      ['drone control range', row('Drone control range', `${formatTwoDecimals.format(operational.droneRange)} km`) ],
      ['active drones', row('Active drones', flight?.active ?? 0)],
      ['drone volley', flight?.volley > 0 ? row('Drone volley', `${format(flight.volley)} HP`) : ''],
      ['fighter squadrons', fighterRows]
    ]);
    const openGroups = new Set([...readout.querySelectorAll('details[data-fit-stat-section][open]')]
      .map(section => section.dataset.fitStatSection));
    const formatEhp = new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format;
    const firstReadout = !readout.querySelector('details');
    const sections = [
      ['Capacitor', ['Capacitor']],
      ['Offense', []],
      ['Defense', ['Shield', 'Armor', 'Structure']],
      ['Targeting', ['Targeting']],
      ['Navigation', ['Navigation']],
      ['Drones', ['Drones']]
    ];
    const renderedSections = updateFlightSections ? sections.filter(([heading]) => flightSections.includes(heading)) : sections;
    const stats = renderedSections.map(([heading, groups]) => {
      const statLines = screenshotOrder[heading];
      const statKeys = statLines?.flat();
      const open = openGroups.has(heading) || firstReadout;
      const layerEhp = new Map();
      const damageTypes = ['EM', 'Thermal', 'Kinetic', 'Explosive'];
      let peakShield = '';
      const rows = groups.map(group => {
        const values = hullGroups.get(group) ?? [];
        if (!values.length) return '';
        const isDefense = heading === 'Defense';
        const shieldRecharge = group === 'Shield' && values.find(([label]) => /^shield recharge time$/i.test(label));
        const recharge = shieldRecharge ? dogmaHullAttributes.get(479) / 1000 : 0;
        let hp;
        const resistances = new Map();
        let layerHp = '';
        let rechargeDisplay = '';
        const entries = values.map(([label, value]) => {
          const baseText = String(value);
          const [attribute, scale, unit] = fittingDogmaHullStats[label.toLowerCase()] ?? [];
          const base = unit === 's' ? fittingStatSeconds(baseText) : fittingStatNumber(baseText);
          const dogmaValue = dogmaHullAttributes.get(attribute) / scale;
          let numericValue = Number.isFinite(dogmaValue) ? dogmaValue : base;
          const format = formatResource.format;
          const targetingDisplay = group === 'Targeting' && /^(maximum target(?:ing)? range|scan resolution)$/i.test(label);
          const navigationSpeed = group === 'Navigation' && /^maximum velocity$/i.test(label);
          const adjusted = Number.isFinite(dogmaValue) && dogmaValue !== base
            ? `${format(dogmaValue)} ${unit} (base ${baseText})` : baseText;
          let fitted = isDefense
            ? fittedDamageResistance(group, label, adjusted, modules,
              activeCharacterRanks, hullResistances[group], resistance => {
                numericValue = resistance;
              }, tacticalMode, capacitorPreviewBooster, usage.hull.id)
            : adjusted;
          if (group === 'Capacitor' && /^capacitor capacity$/i.test(label)) {
            if (Number.isFinite(capacitorCapacity)) {
              const baseNote = capacitorCapacity === base ? '' : ` (base ${baseText})`;
              fitted = `${formatCapacity.format(Math.round(capacitorCapacity))} GJ${baseNote}`;
            }
          }
          if (group === 'Capacitor' && /^capacitor recharge time$/i.test(label) && capacitorRecharge > 0) {
            const seconds = Math.floor(capacitorRecharge);
            const baseNote = capacitorRecharge === fittingStatSeconds(baseText) ? '' : ` (base ${baseText})`;
            fitted = `${Math.floor(seconds / 60)}m ${seconds % 60}s${baseNote}`;
          }
          if (label === shieldRecharge?.[0] && recharge > 0) {
            rechargeDisplay = `<span class="fit-defense-shield-recharge" title="Shield recharge time">${format(Math.round(recharge))} s</span>`;
            return '';
          }
          if (group === 'Navigation') {
            if (/^mass$/i.test(label) && Number.isFinite(operational.mass)) fitted = `${formatTwoDecimals.format(operational.mass / 1000)} t`;
            if (/^inertia modifier$/i.test(label) && Number.isFinite(operational.inertia)) fitted = `${operational.inertia.toFixed(4)}x`;
            if (navigationSpeed) {
              const speed = numericValue * operational.speedMultiplier * fittingTacticalMultiplier(tacticalMode, 37);
              if (Number.isFinite(speed)) fitted = `${formatCapacity.format(speed)} m/s`;
            }
            if (/^ship warp speed$/i.test(label)) {
              const warpSpeed = (numericValue + operational.warpSpeedAddition) * operational.warpSpeedMultiplier;
              if (Number.isFinite(warpSpeed)) fitted = `${formatTwoDecimals.format(warpSpeed)} AU/s`;
            }
          }
          if (group === 'Targeting') {
            if (/^sensor strength$/i.test(label)) {
              const sensor = /\b(radar|ladar|magnetometric|gravimetric)\b/i.exec(baseText)?.[1];
              const strength = dogmaHullAttributes.get(fittingSensorStrengthAttributes[sensor?.toLowerCase()]);
              if (Number.isFinite(strength)) {
                fitted = baseText.replace(/[\d,.]+(?=\s+points\b)/i, value =>
                  Number(value.replaceAll(',', '')) === strength ? value : formatTwoDecimals.format(strength));
              }
            }
            if (/^(max|maximum) locked targets$/i.test(label)) fitted = format(operational.lockedTargets);
            if (/^signature radius$/i.test(label) && Number.isFinite(targetSignature)) {
              fitted = `${format(targetSignature)} m`;
            }
            if (targetingDisplay) {
              if (Number.isFinite(numericValue)) {
                const scanResolution = /^scan resolution$/i.test(label);
                const displayValue = scanResolution ? Math.floor(numericValue + 1e-9) : numericValue;
                fitted = scanResolution ? `${format(displayValue)} mm` : `${formatTwoDecimals.format(displayValue)} km`;
              }
            }
          }
          if (group === 'Drones' && /^drone bandwidth$/i.test(label)) {
            const bandwidth = dps?.bandwidth ?? fittingDroneBandwidth(usage.hull.id, modules);
            const used = flight?.used ?? (flight?.active ?? 0) * (flight?.bandwidth ?? 0);
            if (Number.isFinite(bandwidth)) fitted = `${format(used)}/${format(bandwidth)} Mbit/s`;
          }
          if (isDefense && /^(shield capacity|armor hitpoints|structure hitpoints)$/i.test(label)) {
            hp = numericValue;
            layerHp = `${fittingStatLabel(group, '')}<span title="${escapeHtml(adjusted)}">${Number.isFinite(hp) ? format(Math.round(hp)) + ' HP' : '—'}</span>`;
            return '';
          }
          const resistanceType = isDefense && /^(EM|Thermal|Kinetic|Explosive) resistance$/i.exec(label)?.[1];
          if (resistanceType) {
            const damageType = resistanceType.toLowerCase();
            resistances.set(damageType, { amount: numericValue, display: fitted.split(' (base ')[0] });
            return '';
          }
          if (navigationSpeed || (targetingDisplay && !/^scan resolution$/i.test(label))) {
            headerStats[heading] = [label, fitted];
            return '';
          }
          const markup = row(label, fitted);
          if (isDefense) {
            extraStats.push(markup);
            return '';
          }
          if (statKeys) {
            const key = label.toLowerCase();
            if (statKeys.includes(key)) orderedRows.set(key, markup);
            else if (key !== 'drone capacity' || fighterBayHullIds.has(usage.hull.id) ||
              !Number.isFinite(bay.capacity)) extraStats.push(markup);
            return '';
          }
          return markup;
        }).join('');
        const amounts = [...resistances.values()].map(resistance => resistance.amount);
        if (isDefense && Number.isFinite(hp) && amounts.length === damageTypes.length && amounts.every(Number.isFinite)) {
          const averageResistance = amounts.reduce((sum, value) => sum + value, 0) / amounts.length;
          const ehp = hp / (1 - averageResistance / 100);
          layerEhp.set(group, ehp);
        }
        if (recharge > 0 && Number.isFinite(hp)) peakShield = row('Peak shield recharge', `${format(2.5 * hp / recharge)} HP/s`);
        if (!isDefense) return entries;
        const cells = damageTypes.map(type => {
          const resistance = resistances.get(type.toLowerCase());
          return `<td title="${type} resistance">${Number.isFinite(resistance?.amount)
            ? renderResistanceMeter(type.toLowerCase(), resistance.amount, resistance.display) : '—'}</td>`;
        }).join('');
        return `<tr><th scope="row"><span class="fit-defense-hp">${layerHp || escapeHtml(group)}${rechargeDisplay}</span></th>${cells}</tr>`;
      }).join('');
      const ordered = statLines?.map(keys => {
        const items = keys.map(key => orderedRows.get(key)).filter(Boolean);
        return items.length === 1 ? items[0].replace('<div>', '<div class="fit-stat-full-line">') : items.join('');
      }).join('') ?? sectionRows[heading];
      const mainRows = ordered ? `<dl${statLines || heading === 'Defense' ? ' class="fit-stat-pairs"' : ''}>${ordered}${peakShield}</dl>` : '';
      const body = heading === 'Defense' && rows
        ? `<table class="fit-defense-table" aria-label="Fitted resistances"><thead><tr><th scope="col"><span class="sr-only">Defense layer</span></th>
          ${damageTypes.map(type => `<th scope="col">${fittingStatLabel(`${type} resistance`, '')}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`
        : rows;
      const totalEhp = layerEhp.size === groups.length && heading === 'Defense'
        ? `<span class="fit-defense-total-ehp" title="Total effective HP against an even damage mix">${formatEhp([...layerEhp.values()].reduce((sum, value) => sum + value, 0))} EHP</span>` : '';
      const ehp = layerEhp.size ? `<span class="fit-defense-ehp">${[...layerEhp].map(([group, value]) =>
        `<span class="fit-defense-layer-ehp">${fittingStatLabel(`${group} EHP`, '', group)}${formatEhp(value)}</span>`).join('')}${totalEhp}</span>` : '';
      const headerStat = headerStats[heading];
      const depleting = heading === 'Capacitor' && capacitor?.seconds !== undefined;
      const headerValue = headerStat ? `<span class="fit-header-stat${depleting ? ' is-depleting' : ''}" title="${escapeHtml(headerStat[0])}">${escapeHtml(headerStat[1])}</span>` : '';
      return `<details data-fit-stat-section="${heading}"${open ? ' open' : ''}><summary>${heading}${ehp}${headerValue}</summary>
        ${heading === 'Navigation' ? tacticalModeSelect : ''}${mainRows}${body}${heading === 'Offense' ? weaponDetails : ''}${heading === 'Capacitor' ? capacitorBoosterSelect : ''}${heading === 'Defense' ? projectedRepair : ''}${heading === 'Drones' ? (fighters ? fighterSelect :
          flightSelect + (droneApplication || droneMining ? `<dl>${droneApplication}${droneMining}</dl>` : '') + droneDurability) : ''}${!body && !mainRows ? '<p>No hull data available.</p>' : ''}</details>`;
    });
    const panels = renderedSections.map(([heading], index) => [heading, stats[index]]);
    if (updateFlightSections) {
      for (const [heading, html] of panels) updateReadoutSection(readout, heading, html);
      return;
    }
    panels.push(['Fitting Resources',
      `<details data-fit-stat-section="Fitting Resources"${firstReadout || openGroups.has('Fitting Resources') ? ' open' : ''}>
        <summary>Fitting Resources</summary><dl class="fit-stat-pairs fit-resource-pair">${resources}</dl></details>`],
      ['Fit Prices',
      `<details data-fit-stat-section="Fit Prices"${firstReadout || openGroups.has('Fit Prices') ? ' open' : ''}>
      <summary>Fit Prices</summary><dl class="fit-stat-pairs">
      <div><dt>${fittingStatLabel('Estimated fit price', price)}</dt><dd><button class="text-button fit-price-trigger"
        type="button" data-open-fit-prices aria-haspopup="dialog" aria-controls="fit-price-dialog" title="ESI average · View fit prices" aria-label="View fit prices, ESI average, ${escapeHtml(price)}">${escapeHtml(price)}</button></dd></div>
      <div><dt>${fittingStatLabel('Jita 4-4 buy-now', '')}</dt><dd><button class="text-button fit-price-trigger"
        type="button" data-open-fit-prices data-fit-jita-price aria-haspopup="dialog" aria-controls="fit-price-dialog" aria-live="polite" title="Jita 4-4 buy-now · View fit prices" aria-label="View fit prices, Jita 4-4 buy-now"></button></dd></div></dl></details>`],
      ['Extra Stats',
      `<details data-fit-stat-section="Extra Stats"${openGroups.has('Extra Stats') ? ' open' : ''}><summary>Extra Stats</summary>
      <dl>${extraStats.join('')}</dl></details>`]);
    const hullChanged = renderedReadoutHull !== usage.hull.id;
    if (hullChanged) {
      renderedReadoutHull = usage.hull.id;
      readout.innerHTML = panels.map(([, html]) => html).join('');
      renderedReadout.clear();
      panels.forEach(([heading, html], index) => {
        renderedReadout.set(heading, { markup: readoutMarkup(html), element: readout.children[index] });
      });
    } else {
      for (const [heading, html] of panels) updateReadoutSection(readout, heading, html, priceChanged && heading === 'Fit Prices');
    }
    const sourcePlaceholder = readout.querySelector('[data-fit-repair-source]');
    if (sourcePlaceholder) {
      const sourceSelect = projectedSourceControl?.select ?? sourcePlaceholder;
      if (sourcePlaceholder !== sourceSelect) sourcePlaceholder.replaceWith(sourceSelect);
      if (!projectedSourceControl || projectedSourceControl.fits !== fits || projectedSourceControl.excludedId !== fittingDraft.id) {
        sourceSelect.replaceChildren(new Option('None', ''), ...fits.filter(canProjectFit).map(fit =>
          new Option(`${fit.name} · ${fit.hull}`, fit.id)));
        projectedSourceControl = { select: sourceSelect, fits, excludedId: fittingDraft.id };
      }
      sourceSelect.value = repairSource?.id ?? '';
    } else projectedSourceControl = undefined;
    if (!priceChanged && !hullChanged) return;
    clearTimeout(fittingPriceReadout.quoteTimer);
    const jitaPrice = readout.querySelector('[data-fit-jita-price]');
    if (!navigator.onLine) {
      jitaPrice.textContent = 'Offline';
    } else {
      jitaPrice.textContent = 'Checking sell orders…';
      const priceCells = new Map([...priceContent.querySelectorAll('[data-jita-item]')].map(cell => [cell.dataset.jitaItem, cell]));
      const priceTotal = priceContent.querySelector('[data-jita-total]');
      fittingPriceReadout.quoteTimer = setTimeout(() => void quoteJitaFitting(jitaPrice, priceQuantities, priceCells, priceTotal), 350);
    }
  }
  const dogmaStatus = byId('fit-dogma-status');
  const dogmaRetry = byId('fit-dogma-retry');
  const readoutValues = visual.querySelector('.fit-readout-values');
  let pendingStatistics;
  function ensureFittingStatistics(usage, openingStatistics) {
    const source = projectedEffects.sourceId ? projectedSourceFit() : undefined;
    const sourceUsage = source && fitSlotUsage(source);
    const sourcePilot = sourceUsage?.hull && linkedProfiles.find(profile => String(profile.id) === projectedEffects.pilotId);
    const implants = activeLinkedProfile()?.implants;
    const sourceImplants = sourcePilot?.implants;
    const boosterId = capacitorPreviewBooster;
    let signature;
    const identifyLoad = () => signature ??= JSON.stringify([
      usage.hull?.id, fittingDraft.slots.slice(0, 6), implants, boosterId,
      sourceUsage?.hull?.id, sourceUsage?.hull ? source.slots.slice(0, 6) : null, sourceImplants
    ]);
    const pending = pendingStatistics && pendingStatistics.signature === identifyLoad()
      ? pendingStatistics : undefined;
    const loading = usage.hull && (openingStatistics ?? pending?.loading ??
      loadFittingStatistics(usage, sourceUsage, { implants, sourceImplants, boosterId }));
    dogmaStatus.hidden = !loading;
    readoutValues.hidden = Boolean(loading);
    dogmaRetry.hidden = true;
    if (!loading) {
      pendingStatistics = undefined;
      return true;
    }
    dogmaStatus.textContent = 'Loading fitting statistics…';
    if (pending?.loading === loading) return false;
    const request = { signature: identifyLoad(), loading };
    pendingStatistics = request;
    void loading.then(() => {
      if (pendingStatistics !== request) return;
      pendingStatistics = undefined;
      if (!editor.isConnected) return;
      const focusedSlot = document.activeElement?.closest('[data-visual-rack][data-visual-slot]');
      refreshFit();
      if (focusedSlot && !focusedSlot.isConnected) {
        const { visualRack, visualSlot } = focusedSlot.dataset;
        visual.querySelector(`[data-visual-rack="${visualRack}"][data-visual-slot="${visualSlot}"]`)
          ?.focus({ preventScroll: true });
      }
    }, error => {
      if (pendingStatistics !== request) return;
      pendingStatistics = undefined;
      if (!editor.isConnected) return;
      dogmaStatus.textContent = error.message;
      dogmaRetry.hidden = false;
      finishPreviousPreview?.();
    });
    return false;
  }
  dogmaRetry.addEventListener('click', () => refreshFit());
  const refreshReadout = options => {
    const usage = fitSlotUsage(fittingDraft);
    if (ensureFittingStatistics(usage)) {
      renderFittingResources(usage, options);
      finishPreviousPreview?.();
    }
  };
  refreshFittingPilotResources = () => refreshReadout();
  visual.querySelector('.fit-readout').addEventListener('click', event => {
    if (event.target.closest('[data-open-fit-prices]')) byId('fit-price-dialog').showModal();
  });
  visual.querySelector('.fit-readout').addEventListener('change', event => {
    if (event.target.matches('[data-fit-fighter-bombs]')) {
      const name = event.target.dataset.fitFighterBombs;
      if (event.target.checked) enabledFighterBombs.add(name);
      else enabledFighterBombs.delete(name);
      refreshFittingPilotResources();
      visual.querySelector(`[data-fit-fighter-bombs="${CSS.escape(name)}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (event.target.matches('[data-fit-drone-count], [data-fit-fighter-count]')) {
      const input = event.target;
      const fighter = input.hasAttribute('data-fit-fighter-count');
      const attr = fighter ? 'data-fit-fighter-count' : 'data-fit-drone-count';
      const name = input.getAttribute(attr);
      const quantities = fighter ? mixedFighterQuantities : mixedDroneQuantities;
      quantities.set(name,
        Math.max(0, Math.min(Number(input.max), Math.floor(input.valueAsNumber || 0))));
      refreshReadout({ selectionOnly: true });
      visual.querySelector(`[${attr}="${CSS.escape(name)}"]`)?.focus({ preventScroll: true });
      return;
    }
    const selector = ['[data-fit-repair-source]', '[data-fit-repair-pilot]', '[data-fit-repair-distance]', '[data-fit-drone-flight]',
      '[data-fit-capacitor-booster]', '[data-fit-tactical-mode]', ...projectedEffects.heatControls.keys()]
      .find(candidate => event.target.matches(candidate));
    if (selector) {
      if (selector === '[data-fit-repair-source]') projectedEffects.sourceId = event.target.value;
      const heatedSources = projectedEffects.heatControls.get(selector)?.sources;
      if (heatedSources) {
        if (event.target.checked) heatedSources.add(projectedEffects.sourceId);
        else heatedSources.delete(projectedEffects.sourceId);
      }
      if (selector === '[data-fit-tactical-mode]') {
        const { hullId } = event.target.dataset;
        const modeId = Number(event.target.value);
        if (fittingTacticalModes.get(Number(hullId))?.includes(modeId)) {
          tacticalModeByHull.set(Number(hullId), modeId);
        }
      }
      if (selector === '[data-fit-capacitor-booster]') capacitorPreviewBooster = Number(event.target.value);
      if (selector === '[data-fit-repair-pilot]') projectedEffects.pilotId = event.target.value;
      if (selector === '[data-fit-repair-distance]') projectedEffects.distanceKm =
        Number.isFinite(event.target.valueAsNumber) ? Math.max(0, event.target.valueAsNumber) : null;
      if (selector === '[data-fit-drone-flight]') refreshReadout({ selectionOnly: true });
      else if (selector.startsWith('[data-fit-repair-') || heatedSources) {
        refreshReadout({ reuseFlightStats: true });
      } else refreshFittingPilotResources();
      visual.querySelector(selector)?.focus({ preventScroll: true });
    }
  });
  let draftCargoLoad;
  function renderFittingPreview(usage) {
    const art = visual.querySelector('.fit-hull-art');
    const subsystems = usage.hull?.id === 29984 ? tenguFittingSubsystems(usage.fittedSubsystems) : null;
    if (previewHull !== usage.hull?.id) {
      previewHull = usage.hull?.id;
      closeShipModel();
      const ship = shipsByTypeId.get(previewHull);
      const image = ship?.image || ship?.catalogIcon;
      if (subsystems) art.dataset.tenguSubsystems = subsystems;
      else delete art.dataset.tenguSubsystems;
      const hasModel = shipPreviewIds.has(ship?.id) && (window.eveDesktop || location.protocol !== 'file:');
      resetPreview.hidden = !hasModel;
      resetPreview.disabled = true;
      const skinField = editor.querySelector('[data-fit-preview-skin]');
      const skinPicker = skinField.querySelector('select');
      // Fitting assembles the Tengu from individual subsystem meshes. These SKINs use
      // material and faction overrides that work without a full-hull pattern projection.
      const tenguSubsystemSkins = [4338, 4488, 4499, 4540, 5234];
      const skins = hasModel ? (window.eveShipSkins?.[ship.id] ?? []).filter(([id, , , unavailable]) =>
        !unavailable && (ship.id !== 'tengu' || tenguSubsystemSkins.includes(Number(id)))) : [];
      skinField.hidden = !skins.length;
      skinPicker.disabled = true;
      skinPicker.replaceChildren(new Option('Default SKIN', ''), ...skins.map(([id, nameIndex]) =>
        new Option(window.eveShipSkinNames[nameIndex], id)));
      art.innerHTML = `${shipSnapshotImage(ship, 'fit-hull-image', image)}
        ${hasModel ? '<p class="ship-model-status" role="status">Loading 3D view…</p>' : ''}`;
      const thumbnail = art.querySelector('img[data-ship-snapshot]');
      if (thumbnail) void applyShipSnapshot(thumbnail, thumbnail.dataset.shipSnapshot);
      if (hasModel) void showDefaultShipModel(art, ship, performance.now(), true, skins.length ? skinPicker : null).then(() => {
        if (previewHull === usage.hull.id && art.isConnected) {
          resetPreview.disabled = !art.querySelector('iframe:not([inert])');
        }
      });
    } else if (subsystems && art.dataset.tenguSubsystems !== subsystems) {
      art.dataset.tenguSubsystems = subsystems;
      const frame = art.querySelector('iframe:not([inert])');
      if (frame) updateTenguPreview(frame, subsystems);
    }
  }
  function refreshFit(usage = fitSlotUsage(fittingDraft), openingStatistics) {
    const ready = ensureFittingStatistics(usage, openingStatistics);
    const hullChanged = previewHull !== usage.hull?.id;
    visual.dataset.empty = String(!usage.hull);
    if (ready) visual.removeAttribute('data-hull-preview-pending');
    else if (hullChanged) visual.setAttribute('data-hull-preview-pending', '');
    renderFittingPreview(usage);
    if (!ready) return usage;
    if (!usage.hull) renderFittingResources(usage);
    const fighterBay = hasFittingFighterBay(usage.hull?.id);
    const bayName = fighterBay ? 'Fighter Bay' : fittingGroups[5];
    byId('fit-inventory-name-5').textContent = bayName;
    droneBayButton.title = bayName;
    droneBayButton.setAttribute('aria-label', bayName);
    droneBayButton.querySelector('img').setAttribute('src',
      localArtwork(`assets/icons/fitting/${fighterBay ? 'fighter_bay' : 'drone_bay'}.png`));
    byId('fit-save-actions').disabled = !usage.hull;
    if (usage.hull) {
      if (!fittingCargoCatalog && usage.rows.some((rows, rack) => rows.some(item =>
        !fittingItemsByName.has((rack < 5 ? item.module?.name ?? item.name : item.name).toLowerCase())))) {
        draftCargoLoad ??= loadFittingCargo().then(() => {
          if (editor.isConnected) refreshFit();
        }, () => {
          if (editor.isConnected && !status.textContent) {
            status.textContent = 'Some item details are unavailable. Open Cargo search to retry.';
          }
        }).finally(() => { draftCargoLoad = undefined; });
      }
      for (const index of [5, 6]) {
        byId(`fit-bay-${index}`).querySelector('[data-inventory-items]').innerHTML = usage.rows[index].map((item, position) =>
          `<li><button class="fit-inventory-item" type="button" data-edit-inventory="${position}" title="${escapeHtml(item.name)}">
            ${fittingInventoryIcon(item.name)}<span class="fit-inventory-item-name">${escapeHtml(item.name)}</span>
            <span class="fit-inventory-quantity">×${item.count.toLocaleString()}</span>
          </button></li>`).join('') || '<li class="fit-inventory-empty">Empty</li>';
      }
      renderFittingResources(usage);
      const gauge = visual.querySelector('[data-resource-gauge="calibration"]');
      const capacity = usage.hull.calibration;
      const percent = capacity > 0 ? usage.calibration / capacity * 100 : 0;
      const percentText = `${percent.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
      gauge.hidden = capacity <= 0;
      gauge.dataset.overLimit = String(usage.calibration > capacity);
      gauge.querySelector('.fit-calibration-fill').setAttribute('stroke-dasharray', `${Math.min(percent, 100)} 100`);
      gauge.querySelector('.fit-calibration-value').textContent =
        `${usage.calibration} / ${capacity} points · ${percentText}`;
      const hardpoints = visual.querySelector('.fit-hardpoints');
      hardpoints.innerHTML = [
        ['Turret', usage.turrets, usage.maxTurrets, 'Limits how many weapon and mining turrets can be fitted.'],
        ['Launcher', usage.launchers, usage.maxLaunchers, 'Limits how many missile launchers can be fitted.']
      ].map(([label, used, limit, description]) => `
        <div class="fit-hardpoint" role="img" aria-label="${label} Hardpoints, ${used} of ${limit}" data-over-limit="${used > limit}" tabindex="0" aria-describedby="fit-${label.toLowerCase()}-hardpoint-help">
          <span class="fit-hardpoint-dots" aria-hidden="true">
            ${Array.from({ length: limit }, (_, i) =>
              `<i data-used="${i < used}"></i>`).join('')}
            ${limit ? `<img src="${localArtwork(`assets/icons/fitting/${label.toLowerCase()}_hardpoint.png`)}" alt="">` : ''}
          </span>
          ${limit ? '' : `<img src="${localArtwork(`assets/icons/fitting/${label.toLowerCase()}_hardpoint.png`)}" alt="">`}
          <span class="fit-hardpoint-help" id="fit-${label.toLowerCase()}-hardpoint-help" role="tooltip">
            <strong>${label} Hardpoints</strong> <strong>${used} / ${limit}</strong><br>${description}
          </span>
        </div>`).join('');
      for (const track of hardpoints.querySelectorAll('.fit-hardpoint-dots')) {
        const dots = [...track.querySelectorAll('i')];
        const center = (dots.length - 1) / 2;
        track.style.setProperty('--icon-arc-offset', `${(.24 * (center + 1) ** 2).toFixed(2)}px`);
        for (const [index, dot] of dots.entries()) {
          dot.style.setProperty('--dot-offset', `${(.24 * (index - center) ** 2).toFixed(2)}px`);
        }
      }
      visual.querySelector('.fit-visual-racks').innerHTML = [2, 1, 0, 3, 4].map(index => {
        const icon = fittingRackIcons[index];
        const limit = usage.limits[index];
        const fitted = new Map(Array.from({length: limit}, (_, slot) => [slot, null]));
        for (const item of usage.rows[index]) {
          if (Number.isSafeInteger(item.count) && item.count > 0) {
            for (let offset = 0; offset < Math.min(item.count, 8); offset++) fitted.set(item.slot + offset, item);
          }
        }
        if (!fitted.size) return '';
        return `<div class="fit-visual-rack" data-rack-position="${index}" role="group" aria-label="${fittingGroups[index]}">
          ${[...fitted].map(([slot, item], order) => {
            const unavailable = slot >= limit;
            const rackSize = unavailable ? fitted.size - limit : limit;
            const rackOrder = unavailable ? order - limit : order;
            const angle = fittingSlotAngle(index, rackOrder, rackSize, unavailable);
            const label = item?.text ?? `Empty ${fittingGroups[index].toLowerCase()} slot ${slot + 1}`;
            const title = unavailable ? `${label} · Slot ${slot + 1} unavailable. Click to remove or drag to an available slot.` : label;
            const module = item?.module;
            const artwork = fittingModuleIcon(module?.typeId) ||
              (icon ? `<img src="${localArtwork(`assets/icons/fitting/filtericon${icon}.png`)}" alt="">` : '◇');
            const key = !unavailable && module?.rack === index && !/ \/offline$/i.test(item.fittedText) &&
              canActivate(module, fittingModuleStatistics(module.name)) ? activationKey(index, slot, item) : '';
            const activation = key ? ` data-activation-key="${escapeHtml(key)}" aria-pressed="${!inactiveSlots.has(key)}"` : '';
            const canHeat = key && fittingHeatRules(module.name).length > 0;
            const heat = canHeat ? ` data-overheated="${overheatedSlots.has(key)}"` : '';
            const help = key ? ` · ${canHeat ? 'Click to cycle active, inactive, and overheated' : 'Click to toggle activation'} · Right-click or Shift-click to edit` : '';
            return `<button class="fit-visual-slot" type="button" data-visual-rack="${index}" data-visual-slot="${slot}" data-filled="${Boolean(item)}"
              data-slot-angle="${angle}" data-unavailable="${unavailable}" draggable="${Boolean(item)}"${activation}${heat} aria-label="${escapeHtml(key ? `${label} · ${fittingGroups[index]} ${slot + 1}${help}` : title)}" title="${escapeHtml(item && !unavailable ? `${label} · ${fittingGroups[index]} ${slot + 1}${help}` : title)}">${artwork}</button>`;
          }).join('')}</div>`;
      }).join('');
      for (const button of visual.querySelectorAll('[data-slot-angle]')) {
        button.style.setProperty('--slot-angle', `${button.dataset.slotAngle}deg`);
      }
    }
    validation.innerHTML = usage.issues.length
      ? `<ul>${usage.issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join('')}</ul>`
      : '';
    finishPreviousPreview?.();
    return usage;
  }

  function openDraft(draft, eveSource) {
    mixedDroneQuantities.clear();
    mixedFighterQuantities.clear();
    enabledFighterBombs.clear();
    fittingDraft = draft;
    fittingDraftEveSource = eveSource;
    rememberFittingDraft();
    renderShipFitting();
  }

  authorizeLibrary.addEventListener('click', () => { void authorizeEveFittings?.(); });
  libraryList.addEventListener('click', event => {
    const more = event.target.closest('[data-more-fits]');
    if (more) {
      const page = fittingPages[Number(more.dataset.moreFits)];
      const rows = more.previousElementSibling;
      const start = rows.childElementCount;
      rows.insertAdjacentHTML('beforeend', renderFittingLibraryRows(page.slice(start, start + fittingPageSize), fittingLibrarySource));
      more.hidden = rows.childElementCount >= page.length;
      rows.children[start]?.querySelector('[data-select-fit]')?.focus();
      return;
    }
    const deleteButton = event.target.closest('[data-delete-fit]');
    if (deleteButton) {
      void deleteSavedFit(deleteButton);
      return;
    }
    const entry = event.target.closest('[data-select-fit]');
    if (!entry) return;
    fitTree.querySelector('[data-select-fit][aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    selectedFitId = entry.dataset.selectFit;
    entry.setAttribute('aria-pressed', 'true');
    showLibraryPreview(visibleLibraryFits, activeLinkedProfile(), fittingLibrarySource === 'online');
  });
  libraryOpen.addEventListener('click', () => {
    if (!selectedFitting || !canReplaceFit(fits)) return;
    const { draft, source } = selectedFitting;
    library.close();
    openDraft(draft, source);
    byId('fit-name').focus({ preventScroll: true });
  });
  async function deleteSavedFit(button) {
    const online = button.dataset.deleteSource === 'online';
    const pilot = online ? activeLinkedProfile() : null;
    if (online && (!pilot || fittingPilotFits?.id !== pilot.id || !characterBridge?.deleteFitting)) return;
    const id = button.dataset.deleteFit;
    const fit = (online ? fittingPilotFits.fits : fits).find(entry => String(entry.id) === id);
    const key = online ? `online/${pilot.id}/${id}` : `local/${id}`;
    if (!fit || pendingFitDeletes.has(key)) return;
    const location = online ? `${pilot.name}’s saved fittings in EVE` : 'the local saved fittings';
    if (!confirm(`Delete “${fit.name}” from ${location}?`)) return;
    pendingFitDeletes.add(key);
    button.disabled = true;
    try {
      if (online) {
        if (!pilot.canWriteFittings && !await authorizeEveFitWrite(pilot.id)) {
          showToast('EVE fitting write access is required to delete this fit.');
          return;
        }
        if (!library.isConnected || activeLinkedProfile()?.id !== pilot.id) return;
        const result = await characterBridge.deleteFitting({ id: pilot.id, fittingId: fit.id });
        if (result.error) throw new Error(result.error);
        if (fittingPilotFits?.id === pilot.id) {
          fittingPilotFits.fits = fittingPilotFits.fits.filter(entry => entry.id !== fit.id);
        }
        if (fittingDraftEveSource?.pilotId === pilot.id && fittingDraftEveSource.fitId === fit.id) {
          fittingDraftEveSource = undefined;
          rememberFittingDraft();
        }
      } else if (window.eveLocalFits) {
        await initialFitRefresh;
        fits = await requestSharedSavedFits({ action: 'delete', id });
      } else {
        const remaining = fits.filter(entry => entry.id !== id);
        if (!saveFits(remaining)) return;
        fits = remaining;
      }
      if (!online && fittingDraft.id === id) {
        fittingDraft.id = '';
        rememberFittingDraft();
      }
      renderFittingPilotFits?.();
      if (!online && editor.isConnected) refreshReadout({ reuseFlightStats: true });
      showToast(`Deleted “${fit.name}” from ${location}.`);
    } catch (error) {
      showToast(error.message || `Could not delete “${fit.name}”.`);
    } finally {
      pendingFitDeletes.delete(key);
      button.disabled = false;
    }
  }
  const importDialog = byId('eft-import-dialog');
  const importText = byId('eft-import-text');
  const importStatus = byId('eft-import-status');
  let clipboardRequest = 0;
  byId('fit-library-import').addEventListener('click', async () => {
    const request = ++clipboardRequest;
    const previousText = importText.value;
    importStatus.textContent = '';
    importDialog.showModal();

    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // The clipboard may be blocked by browser permissions.
    }
    if (request !== clipboardRequest || !importDialog.open || importText.value !== previousText) return;
    if (text?.trim()) {
      importText.value = text;
    } else {
      importStatus.textContent = text === undefined
        ? 'Clipboard access is unavailable. Press Ctrl+V or ⌘V to paste your fit here.'
        : 'Your clipboard has no text. Copy a fit from EVE, then paste it here.';
    }
  });
  byId('close-eft-import').addEventListener('click', () => importDialog.close());
  byId('eft-import-form').addEventListener('submit', event => {
    event.preventDefault();
    try {
      const { draft, unclassified } = importEftFit(importText.value);
      if (!canReplaceFit(fits)) return;
      importDialog.close();
      openDraft(draft);
      byId('fit-status').textContent = unclassified
        ? `Fit imported. Review ${unclassified} unclassified entries in Cargo before saving.`
        : 'Fit imported. Save it to keep a local copy.';
      byId('fit-name').focus();
    } catch (error) {
      importStatus.textContent = error.message;
    }
  });
  function updateFittingHull() {
    hullInput.setCustomValidity('');
    fittingDraft.hull = hullInput.value;
    rememberFittingDraft();
    refreshFit();
  }
  hullInput.addEventListener('input', () => {
    showHullList(hullInput.value.trim().toLowerCase());
    updateFittingHull();
  });
  nameInput.addEventListener('input', () => {
    nameInput.setCustomValidity('');
    fittingDraft.name = nameInput.value;
    rememberFittingDraft();
  });
  for (const rack of racks) {
    rack.addEventListener('input', () => {
      fittingDraft.slots[Number(rack.dataset.fitRack)] = rack.value;
      rememberFittingDraft();
      refreshFit();
    });
  }
  function validateHeading() {
    const hull = fittingHulls.get(hullInput.value.trim().toLowerCase());
    hullInput.setCustomValidity(hull ? '' : 'Choose a ship hull from the list.');
    nameInput.setCustomValidity(nameInput.value.trim() ? '' : 'Enter a fit name.');
    return editor.reportValidity();
  }
  editor.addEventListener('submit', async event => {
    event.preventDefault();
    if (!validateHeading()) return;
    const hull = fittingHulls.get(hullInput.value.trim().toLowerCase());
    const fit = { ...fittingDraft, id: fittingDraft.id || crypto.randomUUID(), hull: hull.name, name: nameInput.value.trim() };
    const saveButton = editor.querySelector('[type="submit"]');
    if (saveButton.disabled) return;
    const saved = fits.find(entry => entry.id === fit.id);
    const prompt = saved
      ? `Replace the locally saved fit “${saved.name}” with “${fit.name}”?`
      : `Save “${fit.name}” to Local Fittings?`;
    if (!window.confirm(prompt)) return;
    saveButton.disabled = true;
    try {
      if (window.eveLocalFits) {
        await initialFitRefresh;
        await requestSharedSavedFits({ action: 'save', fit });
      } else if (!saveFits([...fits.filter(entry => entry.id !== fit.id), fit])) return;
      if (!editor.isConnected) return;
      openDraft({ ...fit, slots: [...fit.slots] });
      byId('fit-status').textContent = 'Fit saved locally.';
      byId('fit-editor').querySelector('[type="submit"]').focus();
    } catch {
      showToast('Could not save the fit to the shared library.');
    } finally {
      saveButton.disabled = false;
    }
  });
  byId('close-eft-output').addEventListener('click', () => outputDialog.close());
  async function copyFitting(draft, usage) {
    const output = byId('eft-output');
    const copyStatus = byId('eft-output-status');
    output.value = exportEftFit(draft, usage);
    copyStatus.textContent = '';
    outputDialog.showModal();
    try {
      await navigator.clipboard.writeText(output.value);
      copyStatus.textContent = 'Fit copied. In EVE, choose Import from Clipboard.';
    } catch {
      if (outputDialog.open) {
        output.focus();
        output.select();
      }
      copyStatus.textContent = 'Copy the selected fit text, then use Import from Clipboard in EVE.';
    }
  }
  libraryExport.addEventListener('click', () => {
    if (selectedFitting) void copyFitting(selectedFitting.draft, selectedFitting.usage);
  });
  const saveToEve = byId('save-fit-to-eve');
  saveToEve.addEventListener('click', async () => {
    if (saveToEve.disabled) return;
    if (!validateHeading()) return;
    const usage = refreshFit();
    if (usage.issues.length) {
      status.textContent = 'Resolve the fitting issues before saving to EVE.';
      return;
    }
    const pilot = activeLinkedProfile();
    if (!pilot || !characterBridge?.saveFitting) {
      status.textContent = 'Connect an EVE pilot in Profiles to save fits directly.';
      return;
    }
    if (!window.confirm(`Save “${nameInput.value.trim()}” to ${pilot.name}’s fittings in EVE?`)) return;
    saveToEve.disabled = true;
    try {
      const fit = makeEveFittingPayload(pilot.id, fittingDraft, usage);
      if (!pilot.canWriteFittings) {
        status.textContent = 'Waiting for EVE fitting authorization…';
        if (!await authorizeEveFitWrite(pilot.id)) {
          status.textContent = 'Write access is required to save this fit to EVE.';
          return;
        }
      }
      if (!saveToEve.isConnected || activeLinkedProfile()?.id !== pilot.id) return;
      status.textContent = `Saving to ${pilot.name}’s fittings…`;
      const result = await characterBridge.saveFitting(fit);
      status.textContent = result.error || `Saved “${fit.name}” to ${pilot.name}’s EVE fittings.`;
    } catch (error) {
      status.textContent = error.message || 'Could not save this fit to EVE.';
    } finally {
      saveToEve.disabled = false;
    }
  });
  refreshFit(openingUsage, openingStatistics);
  refreshSharedFitLibrary = async () => {
    if (!window.eveLocalFits || !library.isConnected) return;
    let legacy;
    try {
      if (!localStorage.getItem(sharedFitsMigrationKey)) legacy = loadSavedFits();
    } catch {
      // Shared fits can still load without browser storage.
    }
    try {
      const previous = fits;
      fits = await requestSharedSavedFits({ action: 'load', legacy });
      if (library.isConnected) {
        renderFittingPilotFits();
        if (projectedSourcesKey(previous) !== projectedSourcesKey(fits)) refreshReadout({ reuseFlightStats: true });
      }
      if (legacy) localStorage.setItem(sharedFitsMigrationKey, '1');
    } catch {
      // Leave the visible library in place so a temporary failure does not clear it.
    }
  };
  const initialFitRefresh = refreshSharedFitLibrary();
}
