function featureBundleSource(name) {
  return document.querySelector(`meta[name="eve-feature-${name}"]`)?.content;
}

function createCatalogueLoader(source, read, errorMessage, { removeScript = false } = {}) {
  let pending;
  return () => {
    if (!pending) {
      const script = document.createElement('script');
      script.src = source;
      pending = new Promise((resolve, reject) => {
        script.addEventListener('load', () => resolve(), { once: true });
        script.addEventListener('error', () => reject(new Error(errorMessage)), { once: true });
        document.head.append(script);
      }).then(() => {
        if (removeScript) script.remove();
        return read();
      }).catch(error => {
        script.remove();
        pending = undefined;
        throw error;
      });
    }
    return pending;
  };
}

function createCatalogueShardCache(limit) {
  const recent = new Map();
  const pending = new Map();
  return (key, source, read, errorMessage) => {
    const cached = recent.get(key);
    if (cached) {
      recent.delete(key);
      recent.set(key, cached);
      return cached;
    }
    if (pending.has(key)) return pending.get(key);

    const load = createCatalogueLoader(source, read, errorMessage, { removeScript: true });
    const request = load().then(value => {
      recent.set(key, request);
      if (recent.size > limit) recent.delete(recent.keys().next().value);
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

const moduleDetailsError = 'Module details are unavailable.';
const moduleInfoShardCount = 32;
const cacheModuleInfoShard = createCatalogueShardCache(12);

function loadModuleInfoShard(typeId, industry = false) {
  if (!Number.isSafeInteger(typeId) || typeId < 1) throw new Error(moduleDetailsError);
  const index = typeId % moduleInfoShardCount;
  const key = industry ? `industry-${index}` : String(index);
  return cacheModuleInfoShard(key, `data/module-info/${key}.js`, async () => {
    const shards = industry ? window.eveModuleIndustry : window.eveModuleInfo;
    const [rows, relatedTypes] = await loadCatalogueShard(shards, index, moduleDetailsError);
    return { rows: indexCatalogueRows(rows), relatedTypes };
  }, moduleDetailsError);
}

const itemCatalogueError = 'Item data is unavailable.';
function catalogueDirectoryLoader(file, name) {
  const dataKey = `${name}Payload`;
  const groupsKey = `${name}Groups`;
  return createCatalogueLoader(file, async () => {
    const encoded = window[dataKey];
    if (typeof encoded === 'string') {
      const [directory, categories, groups] = await decodeCataloguePayload(encoded);
      if (!Array.isArray(directory) || !categories || !Array.isArray(groups)) throw new Error(itemCatalogueError);
      window[name] = directory;
      window.eveItemDirectoryCategories = categories;
      window[groupsKey] = groups;
      delete window[dataKey];
    }
    if (!Array.isArray(window[name])) throw new Error(itemCatalogueError);
    return window[name];
  }, itemCatalogueError, { removeScript: true });
}
const loadItemDirectory = catalogueDirectoryLoader('data/item-directory.js', 'eveItemDirectory');
const loadBlueprintDirectory = catalogueDirectoryLoader('data/blueprint-directory.js', 'eveBlueprintDirectory');

let itemDirectoryIndex;
let blueprintDirectoryIndex;
const catalogueDirectoryViews = new WeakMap();
function indexCatalogueRows(rows) {
  const index = new Map();
  for (const row of rows) index.set(row[0], row);
  return index;
}

function catalogueDirectoryView(directory, labels, blueprintsOnly) {
  let view = catalogueDirectoryViews.get(directory);
  if (view) return view;
  const categories = new Set();
  const items = directory.filter(row => {
    if (row[4]) return false;
    if (!blueprintsOnly) categories.add(row[2]);
    return true;
  });
  view = { items, categories: [...categories].sort((a, b) => labels[a].localeCompare(labels[b])) };
  catalogueDirectoryViews.set(directory, view);
  return view;
}

async function loadItemDirectoryIndex() {
  if (itemDirectoryIndex) return itemDirectoryIndex;
  const items = await loadItemDirectory();
  return itemDirectoryIndex ??= indexCatalogueRows(items);
}

async function loadBlueprintDirectoryIndex() {
  if (blueprintDirectoryIndex) return blueprintDirectoryIndex;
  const blueprints = await loadBlueprintDirectory();
  return blueprintDirectoryIndex ??= indexCatalogueRows(blueprints);
}

async function findCatalogueDirectoryEntry(id) {
  return (await loadItemDirectoryIndex()).get(id) ?? (await loadBlueprintDirectoryIndex()).get(id);
}

const itemInfoShardCount = 256;
const cacheItemInfoShard = createCatalogueShardCache(8);

function loadItemInfoShard(index) {
  return cacheItemInfoShard(index, `data/item-info/${index}.js`, async () => {
    const [rows, relatedTypes, labels] = await loadCatalogueShard(window.eveItemInfo, index);
    if (!Array.isArray(labels)) throw new Error(itemCatalogueError);
    return { rows: indexCatalogueRows(rows), relatedTypes, labels };
  }, itemCatalogueError);
}

async function loadItemInfo(id) {
  const { rows, relatedTypes, labels } = await loadItemInfoShard(id % itemInfoShardCount);
  const item = rows.get(id) ?? (id === skyhookPlaceholder[0] ? skyhookPlaceholder : undefined);
  // Expand labels only for the selected record. Cached records keep their expanded labels.
  if (typeof item?.[3] === 'number') {
    item[3] = labels[item[3]];
    for (const stat of item[8] ?? []) stat[0] = labels[stat[0]];
  }
  return { item, relatedTypes };
}

const skyhookPlaceholder = [81933, 'Orbital Skyhook Reagent Silos', 65, 'Orbital Skyhook',
  'Placeholder for the destination linked from ship bonuses. Detailed game information is pending.'];
const itemIndustryShardCount = 64;
const itemIndustryLoaders = new Map();
const cacheIndustryRecipeData = createCatalogueShardCache(48);
const itemCatalogueById = new Map();
const loadObjectDirectory = createCatalogueLoader('data/object-directory.js', async () => {
  const directory = await decodeCataloguePayload(window.eveObjectDirectoryPayload);
  if (!Array.isArray(directory.structures) || !Array.isArray(directory.celestials)) {
    throw new Error('Object directory is unavailable.');
  }
  delete window.eveObjectDirectoryPayload;
  return directory;
}, 'Object directory is unavailable.', { removeScript: true });

const loadSolarSystemMetadata = createCatalogueLoader('data/combat-system-details.js', async () => {
  const source = window.eveCombatSystemDetails;
  const data = typeof source === 'string' ? await decodeCataloguePayload(source) : source;
  if (!Array.isArray(data?.systems)) throw new Error('Solar system details could not load.');
  delete window.eveCombatSystemDetails;
  return new Map(data.systems.map(([id, region, security, name]) => [id, { name, region: data.regions[region], security }]));
}, 'Solar system details could not load.', { removeScript: true });

async function loadSystemDirectory() {
  if (window.eveIndustrySystems) return window.eveIndustrySystems;
  const systems = await loadSolarSystemMetadata();
  return window.eveIndustrySystems ??= [...systems]
    .filter(([, { name }]) => typeof name === 'string')
    .map(([id, { name, region }]) => region === 'Exordium' ? [id, name, true] : [id, name]);
}
function checkIndustrySharedData() {
  if (!Array.isArray(window.eveInventionDecryptors) || !window.eveItemRelatedTypes) throw new Error(itemCatalogueError);
}
function checkIndustryEngine() {
  if (typeof renderIndustryPanel !== 'function') throw new Error(itemCatalogueError);
}

const industryBundleSource = featureBundleSource('industry');
const loadIndustryShared = createCatalogueLoader('data/item-industry/shared.js', checkIndustrySharedData, itemCatalogueError);
const loadIndustryEngine = createCatalogueLoader('js/industry.js', checkIndustryEngine, itemCatalogueError);
const loadIndustryFeature = industryBundleSource
  ? createCatalogueLoader(industryBundleSource, () => {
    checkIndustrySharedData();
    checkIndustryEngine();
  }, itemCatalogueError)
  : () => Promise.all([loadIndustryShared(), loadIndustryEngine()]);

function decodeCataloguePayload(encoded) {
  const bytes = typeof Uint8Array.fromBase64 === 'function' ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function loadCatalogueShard(payloads, id, error = itemCatalogueError) {
  const shard = payloads?.[id];
  if (typeof shard !== 'string' && !Array.isArray(shard)) throw new Error(error);
  delete payloads[id];
  return typeof shard === 'string' ? decodeCataloguePayload(shard) : shard;
}

function loadIndustryRecipeData(id, part) {
  const key = `${id}-${part}`;
  return cacheIndustryRecipeData(key, `data/item-industry/required-${key}.js`,
    () => loadCatalogueShard(window.eveIndustryRequiredFor, key), itemCatalogueError);
}

function loadItemIndustry(id) {
  const index = id % itemIndustryShardCount;
  if (!itemIndustryLoaders.has(index)) {
    itemIndustryLoaders.set(index, createCatalogueLoader(`data/item-industry/${index}.js`, async () => {
      const [rows, related, requiredFor] = await loadCatalogueShard(window.eveItemIndustry, index);
      await loadIndustryFeature();
      for (const row of rows) {
        const [typeId, name] = row;
        const metadata = related[typeId];
        if (metadata?.[0] === null) metadata[0] = name;
        const existing = itemCatalogueById.get(typeId);
        if (!existing || row.length > existing.length) itemCatalogueById.set(typeId, row);
      }
      Object.assign(window.eveItemRelatedTypes, related);
      for (const [typeId, recipes] of Object.entries(requiredFor)) industryMaterialUses.set(Number(typeId), recipes);
    }, itemCatalogueError, { removeScript: true }));
  }
  return Promise.all([loadIndustryFeature(), itemIndustryLoaders.get(index)()]);
}

function getItemCatalogueById() {
  return itemCatalogueById;
}

const blueprintCategoryId = 9;
const skinCategoryId = 91;
const skinFallbackIcon = 'assets/icons/ui/skin-license.webp';
const loadSkinLicenseIcons = createCatalogueLoader('data/skin-icons.js', () => {
  if (!window.eveSkinIcons) throw new Error('SKIN icons are unavailable.');
}, 'SKIN icons are unavailable.', { removeScript: true });

function skinLicenseIcon(id) {
  const icon = window.eveSkinIcons?.[id];
  return icon ? localArtwork(`assets/icons/skins/${icon}.png`) : skinFallbackIcon;
}

let bundledCatalogueIcons;
const loadBundledCatalogueIcons = createCatalogueLoader('data/catalogue-icons.js', async () => {
  const source = window.eveCatalogueIcons;
  const data = typeof source === 'string' ? await decodeCataloguePayload(source) : source;
  if (!Array.isArray(data?.files) || !Array.isArray(data.entries)) throw new Error('Local item icons could not load.');
  delete window.eveCatalogueIcons;
  return bundledCatalogueIcons = { files: data.files, entries: new Map(data.entries) };
}, 'Local item icons could not load.', { removeScript: true });

function bundledTypeIcon(typeId) {
  const file = bundledCatalogueIcons?.files[bundledCatalogueIcons.entries.get(typeId)];
  return file ? `assets/icons/modules/info/${file}` : null;
}

function catalogueTypeIcon(typeId, blueprint = false) {
  const local = bundledTypeIcon(typeId);
  if (local) return local;
  return Number.isSafeInteger(typeId) ? `https://images.evetech.net/types/${typeId}/${blueprint ? 'bp' : 'icon'}?size=64` : '';
}

function renderCatalogueRequirements(requirements) {
  const skills = requirements.map(([skill, rank]) => `${skill} ${masteryLevels[rank - 1]}`);
  const plan = renderPlanMissingMasteryButton(skills);
  const { byName } = getSkillCatalogue();
  const hasBranches = requirements.some(([skill]) => byName.get(skill)?.requirements?.length);
  return `<div class="catalogue-requirements">
    ${plan || hasBranches ? `<div class="certificate-tier-controls">
      <div class="certificate-tier-leading">
        ${hasBranches ? renderRequirementSectionToggle(true) : ''}
        ${plan ? '<label class="mastery-missing-toggle"><input type="checkbox" data-catalogue-missing-only><span>Show Missing Skills</span></label>' : ''}
      </div>
      ${plan ? `<div class="certificate-tier-plans">${plan}</div>` : ''}
    </div>` : ''}
    ${renderMasteryRequirements(skills, false, { showRequiredLevel: true })}
  </div>`;
}

let moduleDirectoryIndex;
let moduleNamesByTypeId;
function catalogueModuleName(typeId) {
  moduleNamesByTypeId ??= new Map(evePlanningData.moduleTypeIds.map((id, index) =>
    [id, evePlanningData.modules[index][0]]));
  return moduleNamesByTypeId.get(typeId);
}

function buildModuleDirectoryIndex() {
  const categoryByTypeId = new Map(window.eveModuleCategories ?? []);
  const moduleMetadata = new Map();
  for (const [index, [name, rack, hardpoint]] of evePlanningData.modules.entries()) {
    const typeId = evePlanningData.moduleTypeIds[index];
    const category = window.eveModuleCategoryNames?.[categoryByTypeId.get(typeId)] ?? 'Other Modules';
    moduleMetadata.set(name, { name, slot: fittingGroups[rack], typeId, category, hardpoint });
  }
  const orderedModules = [...moduleMetadata.values()].sort((a, b) => a.name.localeCompare(b.name));
  const categories = [...new Set(orderedModules.map(module => module.category))].sort((a, b) => a.localeCompare(b));
  const slots = [2, 1, 0, 3, 4].map(rack => fittingGroups[rack]);
  const grouped = Map.groupBy(orderedModules, module => module.slot);
  const groups = slots.flatMap(name => grouped.has(name) ? [{ name, modules: grouped.get(name) }] : []);
  return { moduleMetadata, orderedModules, categories, slots, groups };
}

function filterModuleDirectory(index, { query, linked, selectedCategory, selectedSlot, selectedModule }) {
  const { orderedModules, categories, slots } = index;
  if (!query && !linked && !selectedCategory && !selectedSlot) {
    return {
      groups: index.groups, categories, slots: index.groups.map(group => group.name),
      total: orderedModules.length, keepsSelection: index.moduleMetadata.has(selectedModule)
    };
  }

  const categoriesMatchingText = new Set(categories.filter(name => name.toLowerCase().includes(query)));
  const slotsMatchingText = new Set(slots.filter(name => name.toLowerCase().includes(query)));
  const availableCategories = new Set([selectedCategory]);
  const availableSlots = new Set([selectedSlot]);
  const grouped = new Map(slots.map(name => [name, []]));
  let total = 0;
  let keepsSelection = false;
  for (const module of orderedModules) {
    const { name, category, slot } = module;
    if (linked ? !linked.has(name) : !categoriesMatchingText.has(category) &&
        !slotsMatchingText.has(slot) && !name.toLowerCase().includes(query)) continue;
    const allowedCategory = !selectedCategory || category === selectedCategory;
    const allowedSlot = !selectedSlot || slot === selectedSlot;
    if (allowedCategory) availableSlots.add(slot);
    if (allowedSlot) availableCategories.add(category);
    if (!allowedCategory || !allowedSlot) continue;
    grouped.get(slot)?.push(module);
    total++;
    if (name === selectedModule) keepsSelection = true;
  }
  return {
    groups: slots.flatMap(name => {
      const modules = grouped.get(name);
      return modules.length ? [{ name, modules }] : [];
    }),
    categories: categories.filter(name => availableCategories.has(name)),
    slots: slots.filter(name => availableSlots.has(name)),
    total, keepsSelection
  };
}

function bindCatalogueDetailNavigation(info, catalogueTab, openRelatedItem) {
  const tabs = `${catalogueTab}, [data-industry-tab]`;
  info.addEventListener('click', event => {
    const related = event.target.closest('[data-related-item]');
    if (related) {
      openRelatedItem(Number(related.dataset.relatedItem), related.dataset.openItemTab);
      return;
    }
    const tab = event.target.closest(tabs);
    if (tab) selectInformationTab(tab);
  });
  info.addEventListener('keydown', event => {
    if (event.target.matches(tabs)) navigateInformationTabs(event);
  });
}

function captureCataloguePosition(content, x, y) {
  const search = content.querySelector('#module-catalogue-search, #item-catalogue-search');
  const results = content.querySelector('[data-module-results], [data-item-results]');
  if (!search || !results) return;
  const industry = content.querySelector('[data-required-for-material]');
  return {
    x, y, search: search.value,
    category: content.querySelector('#module-catalogue-category, #item-catalogue-category')?.value,
    slot: content.querySelector('#module-catalogue-slot')?.value,
    scroll: results.scrollTop,
    detailScroll: content.querySelector('.module-info-panel')?.scrollTop ?? 0,
    rows: results.querySelector('ul')?.childElementCount ?? 0,
    groups: new Map([...results.querySelectorAll('details > ul')].map(list =>
      [list.getAttribute('aria-label'), { open: list.parentElement.open, rows: list.childElementCount }])),
    industry: industry && {
      id: industry.dataset.requiredForMaterial,
      search: industry.querySelector('[data-required-for-search]').value,
      rows: industry.querySelector('.module-related-list').childElementCount,
      scroll: industry.scrollTop
    }
  };
}

function restoreCatalogueScroll(info, position) {
  if (!position || !info.isConnected) return;
  info.closest('.module-info-panel').scrollTop = position.detailScroll;
  window.scrollTo(position.x, position.y);
}

function renderModuleCatalogue(initialModule, initialTab, initialSearch = '', position) {
  const searchText = typeof initialSearch === 'string' ? initialSearch : initialSearch.text;
  const linkedModules = new Set(initialSearch.names);
  moduleDirectoryIndex ??= buildModuleDirectoryIndex();
  const { moduleMetadata } = moduleDirectoryIndex;
  const linkedModule = moduleMetadata.get(initialModule);
  if (linkedModule) void loadModuleInfoShard(linkedModule.typeId).catch(() => {});
  databaseContent.innerHTML = `<section class="module-catalogue mastery-workspace" aria-label="Modules" tabindex="-1">
    <nav class="mastery-directory module-directory" aria-label="Module directory">
      <div class="module-catalogue-filters">
      <div class="field">
        <select id="module-catalogue-slot" aria-label="Fitting Slot">
          <option value="">All Slots</option>
        </select>
      </div>
      <div class="field">
        <select id="module-catalogue-category" aria-label="Module Category">
          <option value="">All Categories</option>
        </select>
      </div>
      <div class="field">
        <input type="search" id="module-catalogue-search" aria-label="Search Modules" placeholder="Search Modules" autocomplete="off">
      </div>
      <button type="button" class="quiet-button" id="module-catalogue-clear" hidden>Clear Filters</button>
      </div>
      <p class="subhead" data-module-count role="status"></p>
      <div class="module-directory-list" data-module-results></div>
    </nav>
    <article class="mastery-detail module-info-panel" id="module-info-panel" aria-label="Module information">
      <h2 id="module-info-title" hidden></h2>
      <div data-module-info><p class="subhead">Select a module to see its details.</p></div>
    </article>
  </section>`;
  const search = databaseContent.querySelector('#module-catalogue-search');
  const categoryFilter = databaseContent.querySelector('#module-catalogue-category');
  const slotFilter = databaseContent.querySelector('#module-catalogue-slot');
  const clearFilters = databaseContent.querySelector('#module-catalogue-clear');
  const count = databaseContent.querySelector('[data-module-count]');
  const results = databaseContent.querySelector('[data-module-results]');
  const infoTitle = databaseContent.querySelector('#module-info-title');
  const info = databaseContent.querySelector('[data-module-info]');
  bindCatalogueDetailNavigation(info, '[data-module-tab]', (itemId, itemTab) => {
    const moduleName = catalogueModuleName(itemId);
    if (moduleName) showDatabase('module-list', true, moduleName);
    else showDatabase('item-list', true, itemId, itemTab);
  });
  info.addEventListener('error', event => {
    if (event.target.matches('img')) event.target.remove();
  }, true);
  let selectedModule = '';
  const directoryRows = new Map();
  const rowTemplate = document.createElement('template');
  const moduleSections = new WeakMap();
  const moduleBatchSize = 100;
  let groupsToRestore = position?.groups;
  function cacheModuleRows(modules) {
    const missing = modules.filter(({ name }) => !directoryRows.has(name));
    if (!missing.length) return;
    rowTemplate.innerHTML = missing.map(({ name, typeId }) => {
      const label = escapeHtml(name);
      return `<li><button type="button" class="ship-reference" data-module-info-name="${label}" aria-current="false" aria-controls="module-info-panel" title="${label}"><span class="module-list-icon">${fittingModuleIcon(typeId, { catalogue: true, lazy: true })}</span><span>${label}</span></button></li>`;
    }).join('');
    missing.forEach(({ name }, index) => directoryRows.set(name, rowTemplate.content.children[index]));
    rowTemplate.content.replaceChildren();
  }
  function appendModuleRows(section, through = 0) {
    const state = moduleSections.get(section);
    const end = Math.max(state.rendered + moduleBatchSize, through);
    const batch = state.modules.slice(state.rendered, end);
    if (!batch.length) return;
    cacheModuleRows(batch);
    state.list.append(...batch.map(({ name }) => directoryRows.get(name)));
    state.rendered += batch.length;
    state.more.hidden = state.rendered === state.modules.length;
    if (document.activeElement === state.more) {
      directoryRows.get(batch[0].name)?.firstElementChild.focus();
    }
  }
  function updateOptions(select, allLabel, choices, selected) {
    const options = `<option value="">${allLabel}</option>` + choices.map(choice =>
      `<option value="${escapeHtml(choice)}">${escapeHtml(choice)}</option>`).join('');
    select.innerHTML = options;
    select.value = selected;
  }
  function updateResults() {
    const query = search.value.trim().toLowerCase();
    const useLinkedModules = linkedModules.size > 0 && query === searchText;
    const selectedCategory = categoryFilter.value;
    const selectedSlot = slotFilter.value;
    const hideClear = !selectedCategory && !selectedSlot && !search.value;
    if (hideClear && document.activeElement === clearFilters) search.focus();
    clearFilters.hidden = hideClear;
    const { groups, categories, slots, total, keepsSelection } = filterModuleDirectory(moduleDirectoryIndex, {
      query, linked: useLinkedModules ? linkedModules : null, selectedCategory, selectedSlot, selectedModule
    });
    updateOptions(categoryFilter, 'All Categories', categories, selectedCategory);
    updateOptions(slotFilter, 'All Slots', slots, selectedSlot);
    count.textContent = total ? `${total.toLocaleString()} ${total === 1 ? 'module' : 'modules'}` : 'No modules match your search.';
    if (selectedModule && !keepsSelection) {
      directoryRows.get(selectedModule)?.firstElementChild.setAttribute('aria-current', 'false');
      selectedModule = '';
      currentRoute.itemSelection = undefined;
      currentRoute.moduleTab = undefined;
      infoTitle.hidden = true;
      info.innerHTML = '<p class="subhead">Select a module to see its details.</p>';
    }
    results.innerHTML = groups.map(({ name, modules }, index) => `
      <details class="module-category"${query || index === 0 || modules.some(module =>
        module.name === selectedModule || (!selectedModule && module.name === initialModule)) ? ' open' : ''}>
        <summary>${escapeHtml(name)} <span>${modules.length.toLocaleString()}</span></summary>
        <ul class="module-category-list" aria-label="${escapeHtml(name)}" tabindex="0">
        </ul>
        <button type="button" class="quiet-button" data-more-module-rows hidden>Show more modules</button>
      </details>`).join('');
    const sections = results.querySelectorAll('details');
    groups.forEach(({ modules }, index) => {
      const section = sections[index];
      const previous = groupsToRestore?.get(groups[index].name);
      if (previous) section.open = previous.open;
      moduleSections.set(section, { modules, list: section.querySelector('ul'),
        more: section.querySelector('[data-more-module-rows]'), rendered: 0 });
      const selectedIndex = modules.findIndex(({ name }) => name === (selectedModule || initialModule));
      if (section.open || previous?.rows || selectedIndex >= 0) {
        appendModuleRows(section, Math.max(previous?.rows ?? 0, selectedIndex + 1));
      }
      if (!section.open) section.addEventListener('toggle', () => {
        if (section.isConnected && section.open && !moduleSections.get(section).rendered) appendModuleRows(section);
      });
    });
    groupsToRestore = undefined;
  }
  async function selectModule(button, scrollToDetails = false) {
    const name = button?.dataset.moduleInfoName;
    if (!name) return;
    results.querySelector('[aria-current="true"]')?.setAttribute('aria-current', 'false');
    button.setAttribute('aria-current', 'true');
    selectedModule = name;
    currentRoute.itemSelection = name;
    currentRoute.moduleTab = undefined;
    infoTitle.textContent = name;
    infoTitle.hidden = false;
    info.innerHTML = '<p class="subhead" role="status">Loading module information…</p>';
    if (scrollToDetails && window.matchMedia('(max-width: 700px)').matches) infoTitle.scrollIntoView({ block: 'start' });
    try {
      const { typeId, slot, category, hardpoint } = moduleMetadata.get(name);
      const { rows, relatedTypes } = await loadModuleInfoShard(typeId);
      const details = rows.get(typeId);
      if (!info.isConnected || selectedModule !== name) return;
      if (!details) throw new Error('Module details are unavailable.');
      const [, family, description, stats, requirements, charges] = details;
      const recentIcon = fittingModuleIconPath(typeId) ?? catalogueTypeIcon(typeId);
      rememberLastViewed({ type: 'catalogue', view: 'module-list', name, selection: name, icon: recentIcon });
      const icon = fittingModuleIcon(typeId, { catalogue: true });
      const fitting = [['Slot', slot], ...stats.filter(([label]) =>
        /^(cpu usage|powergrid usage|calibration cost|rig size|max modules|can be fitted|fits to)/i.test(label))];
      if (hardpoint === 1) fitting.push(['Hardpoint', 'Turret']);
      if (hardpoint === 2) fitting.push(['Hardpoint', 'Launcher']);
      const tabs = [
        ['description', 'Description', description ? `<p class="module-info-description">${escapeHtml(description)}</p>` : '<p class="subhead">No description is listed.</p>'],
        ['attributes', 'Attributes', renderModuleStats(stats)],
        ['fitting', 'Fitting', renderModuleStats(fitting)],
        ['requirements', 'Requirements', requirements.length ? renderCatalogueRequirements(requirements) :
          '<p class="subhead">No required skills are listed.</p>'],
        ['used-with', 'Used With', charges.length ? charges.map(([tier, ids]) =>
          renderModuleRelatedItems(tier, ids.map(id => [id]), relatedTypes)).join('') : '<p class="subhead">No compatible charges are listed.</p>'],
        ['industry', 'Industry', '<p class="subhead" role="status">Loading industry information…</p>']
      ];
      info.innerHTML = `
        <div class="module-info-meta">${icon}<p class="subhead">${escapeHtml([category, family, slot].filter(Boolean).join(' · '))}</p></div>
        ${renderCatalogueInfoTabs(tabs, 'module', 'Module information')}`;
      const industryPanel = info.querySelector('#module-panel-industry');
      let industryPending;
      industryPanel.addEventListener('catalogue-industry-open', async () => {
        if (industryPending) return;
        industryPending = true;
        try {
          const [industry] = await Promise.all([
            loadModuleInfoShard(typeId, true), loadItemIndustry(typeId), loadSystemDirectory().catch(() => null)
          ]);
          if (!industryPanel.isConnected) return;
          const [, recipes, reprocessed] = industry.rows.get(typeId);
          const industryRelatedTypes = Object.assign(
            Object.create(window.eveItemRelatedTypes ?? null), industry.relatedTypes
          );
          const blueprints = recipes.map(([blueprint, , , , , id]) => [id, blueprint]);
          const byId = getItemCatalogueById();
          const requiredFor = renderIndustryRequiredFor(typeId, byId);
          const renderIndustry = (runs, me, te, fees, selectedBlueprint) => {
            const selectedRecipes = recipes.filter(recipe => !selectedBlueprint || recipe[5] === selectedBlueprint);
            return {
              overview: selectedRecipes.map(([blueprint, seconds, output, materials, skills, blueprintId]) =>
                renderManufacturingBlueprint(blueprintId, blueprint, output, industryTimeStat('manufacturing', seconds, skills, runs, te)) +
                renderManufacturingMaterials(blueprintId, materials, runs, me, industryRelatedTypes)
              ).join('') + requiredFor,
              estimate: selectedRecipes.map(([, seconds, output, materials, skills, blueprintId]) =>
                renderManufacturingRecipeEstimate(blueprintId, materials, [[typeId, output]], runs, me, industryRelatedTypes, fees,
                  resolveLinkedInvention(blueprintId), byId?.get(blueprintId)?.[17], { seconds, skills })
              ).join(''),
              skills: selectedRecipes.map(([, , , , skills]) => renderIndustrySkills(skills, 'manufacturing')).join(''),
              reprocessed: reprocessed.length ? renderModuleRelatedItems('Reprocessed Materials', reprocessed, industryRelatedTypes) : ''
            };
          };
          industryPanel.innerHTML = renderIndustryPanel(renderIndustry, recipes.length, '', blueprints, 'manufacturing', resolveLinkedInvention);
          bindIndustryPanel(industryPanel, renderIndustry, resolveLinkedInvention);
          if (position && name === initialModule) {
            await restoreIndustryRecipePosition(industryPanel, position.industry);
            if (industryPanel.isConnected && !industryPanel.hidden) restoreCatalogueScroll(info, position);
          }
        } catch {
          industryPending = false;
          if (industryPanel.isConnected) {
            industryPanel.textContent = 'Industry information could not be loaded. Reopen Industry to retry.';
          }
        }
      });
      if (initialTab && name === initialModule) {
        const tab = [...info.querySelectorAll('[data-module-tab]')].find(button => button.id === initialTab);
        if (tab) selectInformationTab(tab);
        initialTab = undefined;
      }
    } catch {
      if (info.isConnected && selectedModule === name) {
        info.innerHTML = '<p class="subhead" role="status">Module details could not be loaded.</p>';
      }
    }
  }
  results.addEventListener('click', event => {
    const more = event.target.closest('[data-more-module-rows]');
    if (more) {
      appendModuleRows(more.closest('details'));
      return;
    }
    void selectModule(event.target.closest('[data-module-info-name]'), true);
  });
  results.addEventListener('scroll', () => {
    const { top, bottom } = results.getBoundingClientRect();
    for (const more of results.querySelectorAll('details[open] > [data-more-module-rows]:not([hidden])')) {
      const offset = more.getBoundingClientRect().top;
      if (offset >= top && offset <= bottom + 160) appendModuleRows(more.closest('details'));
    }
  }, { passive: true });
  results.addEventListener('error', event => {
    if (event.target.matches('.fit-module-icon')) event.target.remove();
  }, true);
  search.value = position?.search ?? searchText;
  if (position?.category) categoryFilter.add(new Option(position.category, position.category, true, true));
  if (position?.slot) slotFilter.add(new Option(position.slot, position.slot, true, true));
  search.addEventListener('input', updateResults);
  categoryFilter.addEventListener('change', updateResults);
  slotFilter.addEventListener('change', updateResults);
  clearFilters.addEventListener('click', () => {
    slotFilter.value = '';
    categoryFilter.value = '';
    search.value = '';
    updateResults();
  });
  updateResults();
  const entry = directoryRows.get(initialModule)?.firstElementChild ??
    (!position && results.querySelector('[data-module-info-name]'));
  if (entry) {
    if (!position) entry.closest('details').open = true;
    void selectModule(entry, !position && entry.dataset.moduleInfoName === initialModule).then(() => {
      if (selectedModule === entry.dataset.moduleInfoName) restoreCatalogueScroll(info, position);
    });
  }
  if (position) results.scrollTop = position.scroll;
}

function renderCatalogueInfoTabs(tabs, prefix, label) {
  return `<div class="ship-page-tabs module-info-tabs" role="tablist" aria-label="${label}">
    ${tabs.map(([key, title], index) => `<button type="button" id="${prefix}-tab-${key}" role="tab" data-${prefix}-tab aria-controls="${prefix}-panel-${key}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}">${title}</button>`).join('')}
  </div>
  ${tabs.map(([key, , body], index) => `<div class="module-info-tab-panel" id="${prefix}-panel-${key}" role="tabpanel" aria-labelledby="${prefix}-tab-${key}" tabindex="0"${index ? ' hidden' : ''}>${body}</div>`).join('')}`;
}

function renderModuleStats(stats) {
  return `<dl class="module-info-stats">${stats.map(([label, value, file]) => {
    const icon = file ? `<img src="assets/icons/modules/info/${escapeHtml(file)}" alt="">` : '';
    return `<div><dt><span class="module-stat-icon">${icon}</span>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
  }).join('')}</dl>`;
}

function renderRelatedItemInfoButton(id, name, itemTab) {
  return `<button class="module-related-info" type="button" data-related-item="${id}"${itemTab ? ` data-open-item-tab="${escapeHtml(itemTab)}"` : ''} aria-label="Show Info for ${escapeHtml(name)}" title="Show Info"><img src="assets/icons/ui/show-info.webp" width="16" height="16" alt=""></button>`;
}

function renderModuleRelatedItems(heading, items, relatedTypes, itemTab, formatDetails, rowAction, iconForItem) {
  return `<section class="module-related-section">
    <h3 class="panel-title">${escapeHtml(heading)}</h3>
    <ul class="module-related-list">${renderModuleRelatedRows(items, relatedTypes, itemTab, formatDetails, rowAction, iconForItem)}</ul>
  </section>`;
}

function renderModuleRelatedRows(items, relatedTypes, itemTab, formatDetails, rowAction, iconForItem) {
  return items.map(item => {
    const [id, quantity, chance] = item;
    const [name, file] = id == null ? ['No Decryptor'] : relatedTypes?.[id] ?? [String(id)];
    const action = rowAction?.(item);
    const src = iconForItem?.(id) ?? (file ? `assets/icons/modules/info/${escapeHtml(file)}`
      : `https://images.evetech.net/types/${id}/icon?size=32`);
    const details = formatDetails ? formatDetails(item) : [
      quantity == null ? '' : `${quantity.toLocaleString()} units`,
      chance == null ? '' : `${chance.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 2 })} base chance`
    ].filter(Boolean).join(' · ');
    const actionAttribute = action?.invention ? 'data-use-invention' : 'data-apply-finished-invention';
    return `<li${action ? ` class="decryptor-profit-option${action.selected ? ' decryptor-selected' : ''}" ${actionAttribute}="${action.value}"` : ''}><span class="module-related-icon">${id == null ? '' : `<img src="${src}" alt="" loading="lazy">`}</span>${action
      ? `<button type="button" class="decryptor-name-button" aria-pressed="${action.selected}">${escapeHtml(name)}</button>`
      : `<span>${escapeHtml(name)}</span>`}${details ?
      `<span class="module-related-quantity">${details}</span>` : ''}
      ${id == null ? '' : renderRelatedItemInfoButton(id, name, itemTab)}</li>`;
  }).join('');
}

async function renderItemCatalogue(initialItemId, initialTab, blueprintsOnly = false, initialSearch, position) {
  const route = currentRoute;
  if (Number.isSafeInteger(initialItemId) && initialItemId > 0) {
    void loadItemInfo(initialItemId).catch(() => {});
  }
  const catalogueName = blueprintsOnly ? 'Blueprints' : 'Items';
  databaseContent.innerHTML = `<section class="module-catalogue mastery-workspace" aria-label="${catalogueName}" tabindex="-1">
    <nav class="mastery-directory module-directory" aria-label="Item directory">
      <div class="module-catalogue-filters item-catalogue-filters${blueprintsOnly ? ' blueprint-catalogue-filters' : ''}">
        <div class="field"><select id="item-catalogue-category" aria-label="${blueprintsOnly ? 'Blueprint Group' : 'Item Category'}"><option value="">${blueprintsOnly ? 'All Groups' : 'All Categories'}</option></select></div>
        <div class="field"><input id="item-catalogue-search" type="search" aria-label="Search ${catalogueName}" placeholder="Search ${catalogueName}" autocomplete="off"></div>
        <button type="button" class="quiet-button" id="item-catalogue-clear" hidden>Clear Filters</button>
      </div>
      <p class="subhead" data-item-count role="status">Loading items…</p>
      <div class="module-directory-list" data-item-results></div>
    </nav>
    <article class="mastery-detail module-info-panel" id="item-info-panel" aria-label="Item information">
      <h2 id="item-info-title" hidden></h2>
      <div data-item-info><p class="subhead">Select an item to see its details.</p></div>
    </article>
  </section>`;
  const search = databaseContent.querySelector('#item-catalogue-search');
  const searchText = initialSearch?.text ?? '';
  const linkedItems = new Set(initialSearch?.ids);
  search.value = position?.search ?? searchText;
  const category = databaseContent.querySelector('#item-catalogue-category');
  const clear = databaseContent.querySelector('#item-catalogue-clear');
  const count = databaseContent.querySelector('[data-item-count]');
  const results = databaseContent.querySelector('[data-item-results]');
  const title = databaseContent.querySelector('#item-info-title');
  const info = databaseContent.querySelector('[data-item-info]');
  let infoRelatedTypes;
  bindCatalogueDetailNavigation(info, '[data-item-tab]', (id, itemTab) => {
    const [name, , module] = window.eveItemRelatedTypes?.[id] ?? infoRelatedTypes?.[id] ?? [];
    if (module) showDatabase('module-list', true, name, itemTab === 'item-tab-industry' ? 'module-tab-industry' : undefined);
    else showDatabase('item-list', true, id, itemTab);
  });
  let directory;
  let initial;
  try {
    [directory] = await Promise.all([
      blueprintsOnly ? loadBlueprintDirectory() : loadItemDirectory(),
      loadBundledCatalogueIcons().catch(() => null)
    ]);
    if (!results.isConnected || currentRoute !== route) return;
    if (initialItemId != null) {
      initial = directory.find(([id]) => id === initialItemId);
      if (!initial && !blueprintsOnly) {
        const blueprint = (await loadBlueprintDirectory()).find(([id]) => id === initialItemId);
        if (!results.isConnected || currentRoute !== route) return;
        if (blueprint) {
          showDatabase('blueprint-list', false, initialItemId, initialTab);
          return;
        }
      }
    }
  } catch {
    count.textContent = 'Item data could not be loaded.';
    return;
  }
  if (!results.isConnected || currentRoute !== route) return;
  const labels = window.eveItemDirectoryCategories;
  const groups = blueprintsOnly ? window.eveBlueprintDirectoryGroups : window.eveItemDirectoryGroups;
  const lowerGroupNames = groups?.map(name => name.toLowerCase()) ?? [];
  const { items, categories } = catalogueDirectoryView(directory, labels, blueprintsOnly);
  const blueprintGroups = new Map([[6, 'Ship'], [7, 'Module'], [8, 'Ammo'], [0, 'Other']]);
  if (blueprintsOnly) {
    for (const [id, label] of blueprintGroups) category.add(new Option(label, String(id)));
  } else {
    for (const id of categories) category.add(new Option(labels[id], String(id)));
  }
  if (position?.category && [...category.options].some(option => option.value === position.category)) {
    category.value = position.category;
  }
  let selection = initialItemId;
  const itemBatchSize = 100;
  let matches = [];
  let previousFilter;
  let renderedCount = 0;
  let detailRequest = 0;
  let skinIconsPending;

  async function showItem(id) {
    const request = ++detailRequest;
    selection = id;
    currentRoute.itemSelection = id;
    if (title.hidden) info.innerHTML = '<p class="subhead" role="status">Loading item details…</p>';
    let details;
    try {
      details = await loadItemInfo(id);
    } catch {
      if (info.isConnected && currentRoute === route && request === detailRequest) {
        title.hidden = true;
        info.innerHTML = '<p class="subhead" role="status">Item details could not be loaded. Select an item to retry.</p>';
      }
      return;
    }
    if (!info.isConnected || currentRoute !== route || request !== detailRequest) return;
    const { item, relatedTypes } = details;
    if (!item) return;
    const [, name, categoryId, group, description, , , requirements = [], stats = [],
      compatibleModules] = item;
    infoRelatedTypes = relatedTypes;
    title.hidden = false;
    title.textContent = name;
    const file = relatedTypes?.[id]?.[1];
    const icon = bundledTypeIcon(id) ?? (file ? `assets/icons/modules/info/${file}` : catalogueTypeIcon(id, blueprintsOnly));
    rememberLastViewed({ type: 'catalogue', view: blueprintsOnly ? 'blueprint-list' : 'item-list', name, selection: id, icon });
    const src = escapeHtml(icon);
    const tabs = [
      ['description', 'Description', description ? `<p class="module-info-description">${escapeHtml(description)}</p>` : '<p class="subhead">No description is listed.</p>'],
      ['attributes', 'Attributes', stats.length ? renderModuleStats(stats) : '<p class="subhead">No attributes are listed.</p>']
    ];
    if (requirements.length) tabs.push(['requirements', 'Requirements', renderCatalogueRequirements(requirements)]);
    async function renderItemIndustry(industryPanel, byId, relatedTypes) {
      const [, , , , , , , , , , materials, , recipes, blueprintRecipe, inventionRecipe, baseIndustryTimes, reactionRecipes, inventionSources] = byId.get(id) ?? [];
      const resolveInvention = blueprintId => resolveLinkedInvention(blueprintId, id => byId.get(id));
      const blueprints = (recipes ?? []).map(([blueprintId]) => [blueprintId, relatedTypes[blueprintId][0]]);
      if (blueprintRecipe) blueprints.unshift([id, name]);
      const formulas = (reactionRecipes ?? []).map(([formulaId]) => [formulaId, relatedTypes[formulaId][0]]);
      const inventionBlueprint = inventionRecipe ? [id, name]
        : inventionSources?.length ? [inventionSources[0], relatedTypes[inventionSources[0]][0]] : null;
      if (blueprints.length || formulas.length || inventionBlueprint) {
        await loadSystemDirectory().catch(() => null);
        if (!industryPanel.isConnected) return;
      }
      const requiredFor = renderIndustryRequiredFor(id, byId);
      const renderIndustry = (runs, me, te, fees, selectedBlueprint) => {
        const selectedRecipes = (recipes ?? []).filter(([blueprintId]) => blueprintId === selectedBlueprint);
        const overview = selectedRecipes.map(([blueprintId, seconds, output, ingredients, skills]) =>
          renderManufacturingBlueprint(blueprintId, relatedTypes[blueprintId][0], output,
            industryTimeStat('manufacturing', seconds, skills, runs, te)) +
          renderManufacturingMaterials(blueprintId, ingredients, runs, me, relatedTypes));
        const estimates = selectedRecipes.map(([blueprintId, seconds, output, ingredients, skills]) =>
          renderManufacturingRecipeEstimate(blueprintId, ingredients, [[id, output]], runs, me, relatedTypes, fees,
            resolveInvention(blueprintId), byId.get(blueprintId)?.[17], { seconds, skills }));
        const requiredSkills = selectedRecipes.map(([, , , , skills]) => renderIndustrySkills(skills, 'manufacturing'));
        if (blueprintRecipe && id === selectedBlueprint) {
          const [products, seconds, ingredients, skills] = blueprintRecipe;
          overview.push(renderModuleRelatedItems('Manufacturing Output per Run', products, relatedTypes, 'item-tab-industry'),
            renderModuleStats([industryTimeStat('manufacturing', seconds, skills, runs, te)]),
            renderManufacturingMaterials(id, ingredients, runs, me, relatedTypes));
          estimates.push(renderManufacturingRecipeEstimate(id, ingredients, products, runs, me, relatedTypes, fees,
            resolveInvention(id), inventionSources, { seconds, skills }));
          requiredSkills.push(renderIndustrySkills(skills, 'manufacturing'));
        }
        let invention = '';
        if (inventionRecipe) {
          const [products, seconds, ingredients, skills, chanceSkills] = inventionRecipe;
          requiredSkills.push(renderIndustrySkills(skills, 'invention', chanceSkills));
          invention = `<section>
            ${renderModuleRelatedItems('Invention Output Blueprints', products, relatedTypes, 'item-tab-industry')}
            ${renderModuleStats([industryTimeStat('invention', seconds, [], runs)])}
            ${ingredients.length ? renderModuleRelatedItems('Invention Materials', scaleIndustryMaterials(ingredients, runs), relatedTypes) : ''}
            ${renderInventionPrices(id, ingredients, relatedTypes)}
            ${products.map(output => renderInventionEstimate(id, output, chanceSkills, ingredients,
              byId.get(output[0])?.[13]?.[2], fees)).join('')}
          </section>`;
        }
        const copying = Number.isFinite(baseIndustryTimes?.[0]) ? `<section>
          <h3 class="panel-title">Copying</h3>
          ${renderModuleStats([industryTimeStat('copying', baseIndustryTimes[0], [], runs)])}
        </section>` : '';
        const inventedFrom = inventionSources?.length ? `<section>
          <h3 class="panel-title">Invented From</h3>
          ${inventionSources.map(sourceId => {
            const [outputs, seconds, ingredients = [], skills, chanceSkills] = byId.get(sourceId)?.[14] ?? [];
            const output = outputs?.find(([outputId]) => outputId === id);
            if (output) requiredSkills.push(renderIndustrySkills(skills, 'invention', chanceSkills));
            return `<section>
              ${renderModuleRelatedItems('Source Blueprint', [[sourceId, undefined, output?.[2]]], relatedTypes, 'item-tab-industry')}
              ${Number.isFinite(seconds) ? renderModuleStats([industryTimeStat('invention', seconds, [], runs)]) : ''}
              ${ingredients.length ? renderModuleRelatedItems('Invention Materials', scaleIndustryMaterials(ingredients, runs), relatedTypes) : ''}
              ${output ? renderInventionPrices(sourceId, ingredients, relatedTypes) +
                renderInventionEstimate(sourceId, output, chanceSkills, ingredients, byId.get(id)?.[13]?.[2], fees) : ''}
            </section>`;
          }).join('')}
        </section>` : '';
        const reprocessing = materials?.length ? renderModuleRelatedItems('Reprocessed Materials', materials, relatedTypes) : '';
        for (const [formulaId, products, seconds, ingredients, skills] of reactionRecipes ?? []) {
          if (formulaId !== selectedBlueprint) continue;
          overview.push(renderModuleRelatedItems('Reaction Formula', [[formulaId]], relatedTypes, 'item-tab-industry'),
            renderModuleRelatedItems('Reaction Output per Run', products, relatedTypes, 'item-tab-industry'),
            renderModuleStats([industryTimeStat('reaction', seconds, [], runs)]));
          estimates.push(renderIndustryEstimate(formulaId, ingredients, products, runs, 0, relatedTypes, fees, 'reaction'));
          requiredSkills.push(renderIndustrySkills(skills, 'reaction jobs'));
        }
        return {
          overview: overview.join('') + copying + requiredFor,
          estimate: estimates.join('') + inventedFrom + invention,
          skills: requiredSkills.join(''),
          reprocessed: reprocessing
        };
      };
      const hasRuns = recipes?.length || blueprintRecipe || inventionRecipe || inventionSources?.length ||
        reactionRecipes?.length || Number.isFinite(baseIndustryTimes?.[0]);
      const research = renderIndustryResearch('ME', baseIndustryTimes?.[1]) +
        renderIndustryResearch('TE', baseIndustryTimes?.[2]);
      industryPanel.innerHTML = formulas.length ? renderIndustryPanel(renderIndustry, hasRuns, research, formulas, 'reaction')
        : !blueprints.length && inventionBlueprint ? renderIndustryPanel(renderIndustry, hasRuns, research, [inventionBlueprint], 'invention')
        : renderIndustryPanel(renderIndustry, hasRuns, research, blueprints, 'manufacturing', resolveInvention);
      bindIndustryPanel(industryPanel, renderIndustry, resolveInvention);
      if (research) bindIndustryResearch(industryPanel, baseIndustryTimes);
    }
    tabs.push(
      ['used-with', 'Used With', compatibleModules?.length
        ? renderModuleRelatedItems('Compatible Modules', compatibleModules.map(moduleId => [moduleId]), relatedTypes)
        : '<p class="subhead">No compatible modules are listed.</p>'],
      ['industry', 'Industry', '<p class="subhead" role="status">Loading industry information…</p>']
    );
    const previousTab = (id === initialItemId && initialTab) ||
      info.querySelector('[data-item-tab][aria-selected="true"]')?.id;
    info.innerHTML = `<div class="module-info-meta"><img src="${src}" alt="" width="40" height="40"><p class="subhead">${escapeHtml(`${labels[categoryId]} · ${group}`)}</p></div>
      ${renderCatalogueInfoTabs(tabs, 'item', 'Item information')}`;
    const industryPanel = info.querySelector('#item-panel-industry');
    let industryPending;
    industryPanel.addEventListener('catalogue-industry-open', async () => {
      if (industryPending) return;
      industryPending = true;
      try {
        await Promise.all([
          loadItemIndustry(id), blueprintsOnly ? loadSystemDirectory().catch(() => null) : null
        ]);
        if (!industryPanel.isConnected || request !== detailRequest) return;
        await renderItemIndustry(industryPanel, getItemCatalogueById(), window.eveItemRelatedTypes);
        if (position && id === initialItemId) {
          await restoreIndustryRecipePosition(industryPanel, position.industry);
          if (industryPanel.isConnected && !industryPanel.hidden) restoreCatalogueScroll(info, position);
        }
      } catch {
        industryPending = false;
        industryPanel.textContent = 'Industry information could not be loaded. Reopen Industry to retry.';
      }
    });
    const tab = previousTab && info.querySelector(`#${previousTab}`);
    if (tab) {
      selectInformationTab(tab);
      initialTab = undefined;
    }
  }

  function appendItemBatch() {
    const batch = matches.slice(renderedCount, renderedCount + itemBatchSize);
    if (!batch.length) return;
    const pendingIcons = !window.eveSkinIcons && batch.some(item => item[2] === skinCategoryId);
    results.querySelector('ul').insertAdjacentHTML('beforeend', batch.map(([id, name, itemCategory]) => {
      const icon = itemCategory === skinCategoryId ? skinLicenseIcon(id)
        : bundledTypeIcon(id) ?? `https://images.evetech.net/types/${id}/${itemCategory === blueprintCategoryId ? 'bp' : 'icon'}?size=32`;
      const pendingIcon = pendingIcons && itemCategory === skinCategoryId ? ` data-skin-license-icon="${id}"` : '';
      return `<li><button type="button" class="ship-reference" data-item-id="${id}" aria-current="${selection === id}" aria-controls="item-info-panel" title="${escapeHtml(name)}"><span class="module-list-icon"><img class="fit-module-icon" src="${icon}" alt="" loading="lazy"${pendingIcon}></span><span>${escapeHtml(name)}</span></button></li>`;
    }).join(''));
    renderedCount += batch.length;
    if (pendingIcons && !skinIconsPending) {
      skinIconsPending = loadSkinLicenseIcons().then(() => {
        if (!results.isConnected) return;
        for (const image of results.querySelectorAll('[data-skin-license-icon]')) {
          image.src = skinLicenseIcon(image.dataset.skinLicenseIcon);
          delete image.dataset.skinLicenseIcon;
        }
      }, () => {}).finally(() => { skinIconsPending = undefined; });
    }
  }

  function updateResults() {
    const query = search.value.trim().toLowerCase();
    const useLinkedItems = linkedItems.size > 0 && query === searchText;
    const selectedCategory = category.value;
    const categoryId = Number(selectedCategory);
    const canNarrow = previousFilter && !useLinkedItems && !previousFilter.linked
      && selectedCategory === previousFilter.category && query.startsWith(previousFilter.query);
    const candidates = canNarrow ? matches : items;
    const matchingGroups = new Set();
    if (query && !useLinkedItems) {
      lowerGroupNames.forEach((name, index) => {
        if (name.includes(query)) matchingGroups.add(index);
      });
    }
    matches = !useLinkedItems && !query && !selectedCategory ? items : candidates.filter(item => {
      const [, name, id, group, , productCategories] = item;
      if (useLinkedItems ? !linkedItems.has(item[0])
        : query && !matchingGroups.has(group) && !name.toLowerCase().includes(query) &&
          !(typeof group === 'string' && group.toLowerCase().includes(query))) return false;
      if (canNarrow || !selectedCategory) return true;
      if (!blueprintsOnly) return id === categoryId;
      return categoryId === 0
        ? !productCategories.some(productCategory => productCategory && blueprintGroups.has(productCategory))
        : productCategories.includes(categoryId);
    });
    previousFilter = { query, category: selectedCategory, linked: useLinkedItems };
    clear.hidden = !category.value && !search.value;
    const resultName = blueprintsOnly ? 'blueprint' : 'item';
    count.textContent = matches.length ? `${matches.length.toLocaleString()} ${resultName}${matches.length === 1 ? '' : 's'}`
      : `No ${resultName}s match your search.`;
    renderedCount = 0;
    results.innerHTML = '<ul class="module-category-list"></ul>';
    appendItemBatch();
    results.scrollTop = 0;
  }
  search.addEventListener('input', updateResults);
  category.addEventListener('change', updateResults);
  results.addEventListener('scroll', () => {
    if (results.scrollHeight - results.scrollTop - results.clientHeight <= 160) appendItemBatch();
  }, { passive: true });
  clear.addEventListener('click', () => {
    search.value = '';
    category.value = '';
    search.focus();
    updateResults();
  });
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-item-id]');
    if (!button) return;
    results.querySelector('[aria-current="true"]')?.setAttribute('aria-current', 'false');
    button.setAttribute('aria-current', 'true');
    void showItem(Number(button.dataset.itemId)).then(() => {
      if (button.isConnected && button.getAttribute('aria-current') === 'true' &&
          window.matchMedia('(max-width: 700px)').matches) title.scrollIntoView({ block: 'start' });
    });
  });
  for (const container of [results, info]) {
    container.addEventListener('error', event => {
      const image = event.target;
      if (!image.matches('img')) return;
      if (image.getAttribute('src')?.startsWith('assets/icons/skins/')) image.src = skinFallbackIcon;
      else image.remove();
    }, true);
  }
  if (initial) {
    if (!initialSearch && !position) search.value = initial[1];
    void showItem(initialItemId).then(() => {
      if (selection === initialItemId) restoreCatalogueScroll(info, position);
    });
  }
  updateResults();
  if (position) {
    while (renderedCount < Math.min(position.rows, matches.length)) appendItemBatch();
    results.scrollTop = position.scroll;
  }
  if (!initial && !position && matches.length) {
    const [id] = matches[0];
    showItem(id);
    results.querySelector('[data-item-id]')?.setAttribute('aria-current', 'true');
  }
}
