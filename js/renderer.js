const LAST_VIEWED_KEY = 'eve-last-viewed-v1';
const removedSkinShipIds = new Set([
  'sarum-magnate',
  'tash-murkon-magnate',
  'sukuuvestaa-heron',
  'inner-zone-shipping-imicus',
  'vherokior-probe'
]);
const masteryLevels = ['I', 'II', 'III', 'IV', 'V'];
const shipMasteryTierLoaders = new WeakMap();
const defaultShips = buildShipCatalogue();
const shipsById = new Map();
const shipsByName = new Map();
const shipsByTypeId = new Map();
for (const ship of defaultShips) {
  const name = ship.name.toLowerCase();
  const typeId = ship.typeId ?? eveShipTypeIds.get(ship.id);
  if (!shipsById.has(ship.id)) shipsById.set(ship.id, ship);
  if (!shipsByName.has(name)) shipsByName.set(name, ship);
  if (typeId != null && !shipsByTypeId.has(typeId)) shipsByTypeId.set(typeId, ship);
}
const catalogGroupRecords = new Map((window.sdeShipData?.ships ?? []).map(ship => [ship.typeId, ship]));
const shipAttributeLoaders = new Map();
const loadShipBonusLinks = createCatalogueLoader('data/ship-bonus-links.js?v=by-ship-type', () => {
  if (!window.eveShipBonusLinks) throw new Error('Could not load ship bonus links.');
}, 'Could not load ship bonus links.', { removeScript: true });
function shipHullClass(ship, fallback = 'Uncategorized') {
  return catalogGroupRecords.get(ship.typeId ?? eveShipTypeIds.get(ship.id))?.officialGroup || ship.class || fallback;
}

function specificShipHullLabel(ship) {
  const typeId = ship.typeId ?? eveShipTypeIds.get(ship.id);
  const record = catalogGroupRecords.get(typeId);
  if (shipTreeHullLabels.has(typeId)) return shipTreeHullLabels.get(typeId);
  if (record?.subgroup?.startsWith('Navy Faction ')) return `Navy ${record.class}`;
  if (record?.officialGroup === 'Logistics') return 'Logistics Cruiser';
}

function shipHullLabel(ship, fallback) {
  return specificShipHullLabel(ship) || shipHullClass(ship, fallback);
}

function shipStatLabelKey(label) {
  return label.trim().toLowerCase().replace(/^(high|medium|low) power slots$/, '$1 slots');
}

function loadShipAttributeData(typeId) {
  if (!catalogGroupRecords.has(typeId)) return;
  const index = typeId % window.eveShipAttributeShardCount;
  if (window.eveShipAttributeShards[index]?.rows?.[typeId]) return;
  if (!shipAttributeLoaders.has(index)) {
    const error = 'Could not load ship attributes.';
    shipAttributeLoaders.set(index, createCatalogueLoader(`data/ship-attributes/${index}.js?v=local-labels`, () => {
      const shard = window.eveShipAttributeShards[index];
      if (!shard?.labels || !shard.rows?.[typeId]) throw new Error(error);
    }, error, { removeScript: true }));
  }
  return shipAttributeLoaders.get(index)();
}

function mergeShipStatRows(preferred, fallback = [], omittedLabels = []) {
  const seen = new Set(omittedLabels);
  const merged = [];
  for (const rows of [preferred, fallback]) {
    for (const row of rows) {
      const key = shipStatLabelKey(row[0]);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
    }
  }
  return merged;
}

function buildShipCatalogue() {
  const curated = window.shipCatalogSeed || [];
  const { ships: records = [], certificates = {}, clientSkillOrder = false } = window.sdeShipData || {};
  const catalogIconFiles = window.sdeCatalogIconFiles || {};
  const recordsByName = new Map(records.map(record => [record.name.toLowerCase(), record]));
  for (const [name, { description }] of Object.entries(certificates)) {
    if (description && !skillCertificateDetails[name]) skillCertificateDetails[name] = { description };
  }
  function combine(record, curatedShip) {
    const { certificates: recommendations, ...ship } = record;
    const result = { ...ship, ...curatedShip };
    const existing = curatedShip?.page ?? {};
    let tiers;
    const readMasteryTiers = () => tiers ??= buildMasteryTiers(existing, recommendations);
    shipMasteryTierLoaders.set(result, readMasteryTiers);
    Object.defineProperty(result, 'page', {
      enumerable: true,
      configurable: true,
      get() {
        const page = buildShipPage(ship, existing, readMasteryTiers);
        migrateShipPageArtwork(page);
        Object.defineProperty(result, 'page', { value: page, enumerable: true, configurable: true, writable: true });
        return page;
      }
    });
    const catalogIconFile = catalogIconFiles[result.typeId];
    if (catalogIconFile) {
      result.catalogIcon = `assets/ships/ship_catalog/${catalogIconFile}`;
    }
    if (!result.description) result.description = ship.description;
    delete result.isPlaceholder;
    return result;
  }
  function buildMasteryTiers(existing, recommendations) {
    const existingTiers = new Map((existing.masteryTiers || []).map(tier => [tier.tier, tier]));
    return masteryLevels.map((tier, index) => {
      if (existing.noMasteryRequirements) return { tier, groups: [] };
      const confirmed = existingTiers.get(tier);
      if (confirmed?.groups?.some(group => group.skills?.length)) return confirmed;
      const names = existing.masteryCertificateNamesByTier?.[tier];
      const groups = (names ?? recommendations).flatMap(name => {
        const skills = certificates[name]?.tiers[index];
        return skills?.length ? [{ name, skills }] : [];
      });
      return names ? { tier, groups } : { tier, groups, fromRecommendations: true };
    });
  }
  function buildShipPage(ship, existing, readMasteryTiers) {
    const generated = ship.page;
    const page = { ...generated, ...existing };
    if (!existing.quote) {
      const quoteSource = generated.quote ? generated : window.eveClientShipQuotes?.[ship.typeId];
      page.quote = quoteSource?.quote;
      page.quoteBy = quoteSource?.quoteBy;
    }
    page.baseSensorStrength = Object.hasOwn(generated, 'baseSensorStrength') ? generated.baseSensorStrength ?? undefined
      : generated.attributes.find(group => group.group === 'Targeting')
        ?.values.find(([label]) => label === 'Sensor strength')?.[1];
    page.intro = existing.intro ?? generated.intro;
    if (generated.variations?.length) {
      const variations = new Map((existing.variations || []).filter(name => name.toLowerCase() !== 'none')
        .map(name => [name.toLowerCase(), name]));
      for (const name of generated.variations) variations.set(name.toLowerCase(), name);
      page.variations = [...variations.values()];
    }
    for (const field of ['bonusGroups', 'characteristics']) {
      if (!existing[field]?.length) page[field] = generated[field];
    }
    if (!existing.requiredSkills?.length ||
        (clientSkillOrder && generated.requiredSkills?.length && !existing.noFlightRequirements)) {
      page.requiredSkills = generated.requiredSkills;
    }
    if (existing.noShipCharacteristics) page.characteristics = [];
    // Prefer base hull data over rounded or outdated screenshot values.
    page.quick = mergeShipStatRows(generated.quick ?? [], existing.statsFromInGameScreenshot ? existing.quick :
      (existing.quick || []).filter(([label]) => /^long axis$/i.test(label)));
    Object.defineProperty(page, 'attributes', {
      enumerable: true,
      configurable: true,
      get() {
        const value = generated.attributes ?? window.readSdeShipAttributes(ship.typeId);
        if (!value) return existing.statsFromInGameScreenshot ? existing.attributes || [] : [];
        Object.defineProperty(page, 'attributes', { value, enumerable: true, configurable: true, writable: true });
        return value;
      }
    });
    Object.defineProperty(page, 'masteryTiers', {
      enumerable: true,
      configurable: true,
      get() {
        const value = readMasteryTiers();
        Object.defineProperty(page, 'masteryTiers', { value, enumerable: true, configurable: true, writable: true });
        return value;
      }
    });
    page.source = [...new Set([existing.source, generated.source].filter(Boolean))].join(' ');
    return page;
  }
  const merged = curated.map(ship => {
    const name = ship.name.toLowerCase();
    const record = recordsByName.get(name);
    if (!record) return ship;
    recordsByName.delete(name);
    return combine(record, ship);
  });
  for (const record of recordsByName.values()) {
    if (!isRemovedSkinShip(record)) merged.push(combine(record));
  }
  return merged;
}

function buildSkillCatalogue() {
  const existing = new Map((window.skillCatalogSeed || []).map(skill => [skill.name.toLowerCase(), skill]));
  const categories = new Map((window.skillCategorySeed || []).map(category => [category.name, category.id]));
  const rows = window.evePlanningData?.skills;
  if (!rows?.length) return [...existing.values()];
  const names = new Map(rows.map(([id, name]) => [id, name]));
  const levels = ['I', 'II', 'III', 'IV', 'V'];
  const capitalize = word => word[0].toUpperCase() + word.slice(1);
  return rows.map(([typeId, name, rank, primary, secondary, prerequisites, info = {}]) => {
    const previous = existing.get(name.toLowerCase());
    const description = info.description?.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:b|i|u)\b[^>]*>/gi, '');
    return {
      id: previous?.id ?? `skill-${typeId}`,
      typeId,
      name,
      category: categories.get(info.category) ?? previous?.category,
      description: description || previous?.description,
      attributes: [
        ...(primary ? [['Primary attribute', capitalize(primary)]] : []),
        ...(secondary ? [['Secondary attribute', capitalize(secondary)]] : []),
        ...(rank ? [['Training time multiplier', `${rank}×`]] : []),
        ...(info.volume != null ? [['Volume', `${info.volume} m³`]] : []),
        ...(info.bonuses ?? [])
      ],
      requirements: prerequisites.flatMap(([id, level]) =>
        names.has(id) && levels[level - 1] ? [`${names.get(id)} ${levels[level - 1]}`] : []
      )
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
const toast = document.getElementById('toast');
const skillDetails = document.getElementById('skill-details');
const skillDetailsStack = document.getElementById('skill-details-stack');
const nestedSkillTriggerAttributes = 'aria-haspopup="dialog" aria-expanded="false"';
const skillDetailsTriggerAttributes = `${nestedSkillTriggerAttributes} aria-controls="skill-details"`;
const skillDetailsTriggers = new Map();
const maxSkillDetailsCards = 3;
let nextSkillDetailsId = 1;
let toastTimer;
let navigationHistory = [];
let currentRoute = null;
let lastViewedEntry = null;
try {
  lastViewedEntry = JSON.parse(localStorage.getItem(LAST_VIEWED_KEY));
} catch {
  // The landing page can still show the default ship.
}

const characteristicIconFolder = 'assets/icons/ship_characteristics/';
const legacyCharacteristicIcons = new Map([
  ['characteristic_1.png', 'small'],
  ['characteristic_2.png', 'combat'],
  ['characteristic_3.png', 'disruption'],
  ['characteristic_4.png', 'energy_turrets'],
  ['characteristic_5.png', 'armor'],
  ['characteristic_6.png', 'weapon_disruption'],
  ['energy_destabilization.png', 'energy_destabilization'],
  ['stasis_webifier.png', 'stasis_webifying'],
  ['ibis_characteristics.png#missiles', 'missiles'],
  ['ibis_characteristics.png#hybrid-turrets', 'hybrid_turrets'],
  ['ibis_characteristics.png#shield', 'shields'],
  ['ibis_characteristics.png#ecm', 'ecm'],
  ['inquisitor_characteristics.png#support', 'support'],
  ['magnate_characteristics.png#exploration', 'exploration'],
  ['velator_characteristics.png#resource-harvesting', 'resource_harvesting'],
  ['velator_characteristics.png#sensor-dampening', 'sensor_dampening'],
  ['violator_characteristics.png#attack', 'attack']
]);

const legacyBundledShipImages = new Map();
for (const ship of defaultShips) {
  if (ship.id === 'capsule') {
    legacyBundledShipImages.set('assets/ships/ship_catalog/capsule.png', ship.image);
    legacyBundledShipImages.set('assets/ships/unaffiliated/capsule.png', ship.image);
  }
  const image = ship.image;
  if (typeof image === 'string' && /^assets\/ships\/.*\.webp$/.test(image)) {
    legacyBundledShipImages.set(image.replace(/\.webp$/, '.png'), image);
  }
}
const ships = defaultShips.map(migrateShipAssets);

function migrateShipAssets(ship) {
  const relocateCatalogPath = image => typeof image === 'string'
    ? image.replace(/^assets\/icons\/ship_catalog\//, 'assets/ships/ship_catalog/')
    : image;
  ship.image = relocateCatalogPath(ship.image);
  ship.catalogIcon = relocateCatalogPath(ship.catalogIcon);
  if (ship.id === 'capsule' && ship.faction === 'Unaffiliated') {
    ship.faction = 'Jovian Directorate';
  }
  if (ship.id === 'echo' && /^assets\/ships\/ship_catalog\/echo\.(png|svg)$/.test(ship.catalogIcon)) {
    ship.catalogIcon = 'assets/ships/ship_catalog/angel_cartel/echo.webp';
  }
  if (ship.id === 'dragoon' && ship.catalogIcon === 'assets/ships/ship_catalog/dragoon.svg') {
    ship.catalogIcon = 'assets/ships/ship_catalog/amarr_empire/dragoon.webp';
  }
  if (typeof ship.corner === 'string' && ship.corner.startsWith('assets/corners/')) {
    ship.corner = localArtwork(ship.corner.replace('assets/corners/', 'assets/icons/ship_badges/'));
  }
  const angled = legacyBundledShipImages.get(ship.image);
  const catalogIcon = legacyBundledShipImages.get(ship.catalogIcon);
  if (angled) ship.image = angled;
  if (catalogIcon) ship.catalogIcon = catalogIcon;
  if (shipPreviewIds.has(ship.id)) {
    const snapshot = shipSnapshotPath(ship.id);
    ship.image = snapshot;
    ship.catalogIcon = snapshot;
  }

  if (!Object.getOwnPropertyDescriptor(ship, 'page')?.get && ship.page) {
    if (Object.hasOwn(ship.page, 'topViewImage')) ship.page = { ...ship.page };
    migrateShipPageArtwork(ship.page);
  }
  return ship;
}

function migrateShipPageArtwork(page) {
  delete page.topViewImage;
  const characteristics = page.characteristics;
  if (!Array.isArray(characteristics)) return;
  for (const characteristic of characteristics) {
    const image = characteristic?.image;
    if (image === 'assets/icons/drone_capacity.png') {
      characteristic.image = localArtwork(`${characteristicIconFolder}characteristic_drones.png`);
      continue;
    }
    if (typeof image !== 'string' || !image.startsWith(characteristicIconFolder)) continue;
    const name = legacyCharacteristicIcons.get(image.slice(characteristicIconFolder.length));
    characteristic.image = localArtwork(name ? `${characteristicIconFolder}characteristic_${name}.png` : image);
  }
}

function isRemovedSkinShip({ id, name }) {
  return removedSkinShipIds.has(id) || removedSkinShipIds.has(name.trim().toLowerCase().replace(/\s+/g, '-'));
}

function getFactionFolder(faction = '') {
  return String(faction).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function showToast(message) {
  toast.textContent = message; toast.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}
function updateBackButton() {
  document.getElementById('back-button').disabled = navigationHistory.length === 0;
}

const homeLinks = [
  ['Skills', 'skill-list'], ['Masteries', 'masteries'], ['Training', 'skill-training'], ['Celestials', 'celestial-viewer'],
  ['Ships', 'catalog'], ['Ship Tree', 'ship-tree'], ['Fitting', 'ship-fitting'], ['Structures', 'structure-viewer']
];
const homeInventoryLinks = [['Items', 'item-list'], ['Blueprints', 'blueprint-list'], ['Modules', 'module-list'],
  ['Map', 'combat-map']];
function renderHomeLink([label, destination], topbar = false) {
  if (topbar) {
    return `<button type="button" class="open-page database-choice topbar-card" data-database-view="${destination}" aria-label="${label}" title="${label}"></button>`;
  }
  return `<button type="button" class="open-page database-choice" data-database-view="${destination}">${label}</button>`;
}
const databaseHub = document.getElementById('database-hub');
const databaseContent = document.getElementById('database-content');
const topbar = document.querySelector('.topbar');
const topbarSections = document.getElementById('topbar-sections');
topbarSections.innerHTML = [...homeLinks, ...homeInventoryLinks].map(link => renderHomeLink(link, true)).join('');

let skillCatalogue;
function getSkillCatalogue() {
  if (skillCatalogue) return skillCatalogue;
  const skills = buildSkillCatalogue();
  const byName = new Map();
  const categories = new Map((window.skillCategorySeed || []).map(category => [category.id, { ...category, skills: [] }]));
  for (const skill of skills) {
    byName.set(skill.name, skill);
    const id = categories.has(skill.category) ? skill.category : 'uncategorized';
    if (!categories.has(id)) categories.set(id, { id, name: 'Uncategorized', skills: [] });
    categories.get(id).skills.push(skill);
  }
  for (const category of categories.values()) category.skills.sort((a, b) => a.name.localeCompare(b.name));
  return skillCatalogue = { skills, byName, categories };
}

let shipMasteryIndex;
function collectMasteries() {
  if (shipMasteryIndex) return shipMasteryIndex;
  const masteries = new Map();
  const skillLists = new WeakMap();
  for (const ship of ships) {
    const readTiers = shipMasteryTierLoaders.get(ship);
    const mastery = readTiers ? readTiers() : ship.page?.masteryTiers;
    for (const { tier, groups } of mastery ?? []) {
      if (!masteryLevels.includes(tier)) continue;
      for (const group of groups || []) {
        if (!masteries.has(group.name)) masteries.set(group.name, { tiers: new Map(), ships: new Map() });
        const { tiers, ships } = masteries.get(group.name);
        if (!ships.has(ship.id)) ships.set(ship.id, { name: ship.name, levels: new Set() });
        ships.get(ship.id).levels.add(tier);

        if (!group.skills?.length) continue;
        let skillList = skillLists.get(group.skills);
        if (!skillList) {
          const skills = group.skills.map(skill => typeof skill === 'string' ? skill : skill.name);
          skillList = { skills, signature: JSON.stringify([...skills].sort()) };
          skillLists.set(group.skills, skillList);
        }
        const { skills, signature } = skillList;
        if (!tiers.has(tier)) tiers.set(tier, new Map());
        const variants = tiers.get(tier);
        if (!variants.has(signature)) variants.set(signature, { skills, ships: new Set() });
        variants.get(signature).ships.add(ship.name);
      }
    }
  }
  shipMasteryIndex = masteries;
  return shipMasteryIndex;
}

const skillTrainingAttributes = new Set(['charisma', 'intelligence', 'memory', 'perception', 'willpower']);
const skillAttributeIcons = new Map([
  ['mass penalty reduction', 'mass_penalty_reduction.png'],
  ['volume', 'structure_hp.png'],
  ['training time multiplier', 'shield_recharge.png']
]);

function parseSkillRequirement(label) {
  const match = String(label).match(/^(.*)\s+(IV|III|II|I|V)$/);
  const name = match ? match[1] : label;
  const rank = match ? masteryLevels.indexOf(match[2]) + 1 : 0;
  return { name, rank };
}

function readSkillRequirement(label) {
  const { name, rank } = parseSkillRequirement(label);
  const learnedRank = rank ? readLearnedSkillRank(name) : 0;
  return { name, rank, learnedRank, complete: rank > 0 && learnedRank >= rank };
}

function renderCertificateBadge(tier) {
  const rank = masteryLevels.indexOf(tier) + 1;
  return `<img class="certificate-level-icon" src="${localArtwork(`assets/icons/mastery/certificates_level_${rank}.png`)}" alt="" width="22" height="22">`;
}

function renderSkillDiodes(rank, learnedRank) {
  const diodes = Array.from({ length: rank }, (_, index) =>
    `<img src="${localArtwork(`assets/icons/mastery/square_diode_${learnedRank > index ? 'fill' : 'shadow'}.png`)}" alt="" width="10" height="10">`
  ).join('');
  return `<span class="skill-rank-diodes" aria-hidden="true">${diodes}</span>`;
}

function renderMasteryStatus(complete) {
  if (!activeCharacterRanks) return '';
  return `<span class="mastery-status${complete ? ' is-complete' : ''}" role="img" aria-label="${complete ? 'Complete' : 'Pending'}">${complete ? '✓' : '·'}</span>`;
}

function renderShipSkillList(skills, {
  triggerAttributes = skillDetailsTriggerAttributes,
  groupPrerequisites = false,
  collapsiblePrerequisites = false,
  showRequiredLevel = false
} = {}) {
  let learned = 0;
  const groups = [[]];
  for (const skill of skills) {
    const label = typeof skill === 'string' ? skill : skill.name;
    const { name, rank, learnedRank, complete } = readSkillRequirement(label);
    const depth = Number(skill.level) || 0;
    if (complete && (!collapsiblePrerequisites || groupPrerequisites || depth === 0)) learned++;
    if ((groupPrerequisites || collapsiblePrerequisites) && depth === 0 && groups.at(-1).length) groups.push([]);
    const row = `<li class="mastery-skill-row level-${depth}" data-skill-complete="${complete}">${renderSkillDiodes(rank, learnedRank)}
      <button type="button" class="ship-reference" data-skill-reference="${escapeHtml(name)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${triggerAttributes}>${escapeHtml(showRequiredLevel ? label : name)}</button>
      ${renderMasteryStatus(complete)}</li>`;
    groups.at(-1).push({ depth, row, label, children: [] });
  }
  const renderRows = (rows, parentDepth, expanded = false) => `<ul class="mastery-skill-list" role="list"${parentDepth === undefined ? '' : ` data-parent-skill-depth="${parentDepth}"${expanded ? '' : ' hidden'}`}>${rows.join('')}</ul>`;
  function renderBranch({ depth, row, label, children }, topLevel) {
    const expanded = groupPrerequisites && topLevel;
    const toggle = children.length
      ? `<button type="button" class="skill-branch-toggle" data-skill-branch-toggle data-branch-depth="${depth}" aria-expanded="${expanded}" aria-label="Toggle prerequisites for ${escapeHtml(label)}"><span class="mastery-chevron" aria-hidden="true"></span></button>`
      : '';
    const rootMarkup = toggle + renderRows([row]);
    const heading = groupPrerequisites && topLevel ? `<div class="flight-requirement-heading">${rootMarkup}</div>` : rootMarkup;
    const tag = topLevel ? 'div' : 'li';
    return `<${tag} class="skill-prerequisite-branch">${heading}${children.length ? renderRows(children.map(child => child.children.length ? renderBranch(child, false) : child.row), depth, expanded) : ''}</${tag}>`;
  }
  const markup = groups.map(rows => {
    if (!collapsiblePrerequisites || !rows.length) return renderRows(rows.map(item => item.row));
    const parents = [rows[0]];
    for (const item of rows.slice(1)) {
      while (parents.length > 1 && parents.at(-1).depth >= item.depth) parents.pop();
      parents.at(-1).children.push(item);
      parents.push(item);
    }
    return renderBranch(rows[0], true);
  }).join('');
  return { learned, markup: groupPrerequisites ? `<div class="flight-requirement-groups">${markup}</div>` : markup };
}

function renderRequirementSectionToggle(hasBranches, expanded = false) {
  const label = expanded ? 'Collapse All Groups' : 'Expand All Groups';
  return hasBranches
    ? `<button type="button" class="mastery-collapse-branches" data-toggle-mastery-branches aria-label="${label}" title="${label}"><img src="assets/icons/fitting/fit_collapse_groups.webp" alt=""></button>`
    : '<span class="mastery-chevron" aria-hidden="true"></span>';
}

function renderMasteryRequirements(skills, showSectionToggle, { showRequiredLevel = false } = {}) {
  const requirements = expandRequirementBranches(skills);
  const { markup } = renderShipSkillList(requirements, { collapsiblePrerequisites: true, showRequiredLevel });
  const toggle = showSectionToggle && requirements.some(skill => skill.level > 0) ? renderRequirementSectionToggle(true) : '';
  return `<div class="certificate-skill-tree">${toggle}<div class="mastery-group-scroll" role="region" aria-label="Skill requirements" tabindex="0">${markup}</div></div>`;
}

function renderPlanMissingMasteryButton(skills, label = 'Plan Missing Skills') {
  const canPlan = Boolean(activeCharacterRanks) && skills.some(skill => {
    const { rank, complete } = readSkillRequirement(skill);
    return rank > 0 && !complete;
  });
  if (!canPlan) return '';
  const estimate = estimateMissingSkillRequirements(skills);
  return `<div class="mastery-plan-action">
    ${estimate ? `<span class="mastery-plan-estimate" title="Includes prerequisites. Clone restrictions are excluded.">${escapeHtml(estimate)}</span>` : ''}
    <button type="button" class="quiet-button mastery-plan-missing" data-plan-mastery-skills="${escapeHtml(JSON.stringify(skills))}">${escapeHtml(label)}</button>
  </div>`;
}

function handleMasteryPlanning(event) {
  const button = event.target.closest('[data-plan-mastery-skills]');
  if (!button) return false;
  planMissingSkillRequirements(JSON.parse(button.dataset.planMasterySkills), 'There are no untrained mastery skills to add.');
  return true;
}

function countMissingMasterySkills(skills) {
  const missing = new Set();
  for (const skill of skills) {
    const { name, rank, complete } = readSkillRequirement(skill);
    if (rank > 0 && !complete) missing.add(name.toLowerCase());
  }
  return missing.size;
}

const loadObjectSnapshots = createCatalogueLoader('data/object-snapshots.js',
  () => window.eveObjectSnapshots, 'Object snapshots could not load.', { removeScript: true });
const loadSolarSystemFeature = createCatalogueLoader('js/solar-system-view.js', () => {
  if (typeof renderSolarSystemView !== 'function') throw new Error('Solar System View did not start.');
}, 'Solar System View could not load.');

const lastViewedCatalogueLabels = { 'item-list': 'Item', 'blueprint-list': 'Blueprint', 'module-list': 'Module' };

function lastViewedObjectImage(typeId, systemId) {
  if (Number.isSafeInteger(typeId)) {
    return `<img class="last-viewed-image" data-object-snapshot="${typeId}" alt="" hidden>`;
  }
  if (Number.isSafeInteger(systemId)) {
    return `<img class="last-viewed-image" data-star-system="${systemId}" alt="" hidden>`;
  }
  return '';
}

function resolveLastViewed(entry) {
  const { type, id, name, description, view, selection, row, label, starTypeId } = entry ?? {};
  const location = { name, description, target: 'data-last-viewed-location' };
  switch (type) {
    case 'object':
      return { ...location, image: lastViewedObjectImage(id), open: () => showDatabase(view, true, id) };
    case 'combat-system':
    case 'solar-system': {
      const solar = type === 'solar-system';
      return { ...location, description: solar ? description : description?.replace(/^Combat Map(?= · |$)/, 'Map'),
        image: lastViewedObjectImage(starTypeId, id),
        open: () => showDatabase('combat-map', true, solar ? { solarSystemId: id } : { systemId: id }) };
    }
    case 'killmail': {
      const ship = shipsByTypeId.get(row?.[3]);
      if (Array.isArray(row)) return { ...location,
        image: ship ? shipSnapshotImage(ship, 'last-viewed-image', ship.image) : lastViewedObjectImage(row[3]),
        open: card => void showCombatKillmail(row, label, card) };
      break;
    }
    case 'catalogue': {
      if (!Object.hasOwn(lastViewedCatalogueLabels, view)) break;
      let icon = entry.icon;
      if (view === 'module-list' && icon?.startsWith('assets/icons/fitting/modules/')) {
        const index = evePlanningData.modules.findIndex(([module]) => module === selection);
        if (index >= 0) icon = fittingModuleIconPath(evePlanningData.moduleTypeIds[index]) ?? icon;
      }
      return { name, description: lastViewedCatalogueLabels[view], target: 'data-last-viewed-catalogue',
        image: icon ? `<img class="last-viewed-image last-viewed-item-icon" src="${escapeHtml(localArtwork(icon))}" alt="">` : '',
        open: () => showDatabase(view, true, selection, undefined, view === 'module-list' ? undefined : { text: '' }) };
    }
    case 'skill': {
      const skill = getSkillCatalogue().byName.get(name);
      if (skill) return { name: skill.name, description: 'Skill',
        target: `data-skill-reference="${escapeHtml(skill.name)}" ${skillDetailsTriggerAttributes}` };
      break;
    }
  }
  const ship = (type === 'ship' && shipsById.get(id)) || shipsById.get('impairor');
  if (!ship) return null;
  return { name: ship.name, target: `data-database-ship="${escapeHtml(ship.id)}"`,
    description: [ship.faction, ship.class || 'Ship'].filter(Boolean).join(' · '),
    image: shipSnapshotImage(ship, 'last-viewed-image', ship.isPlaceholder ? '' : ship.image),
    emblem: shipArtEmblem(ship.faction) };
}

function refreshLastViewedCard() {
  const entry = resolveLastViewed(lastViewedEntry);
  const oldCard = databaseContent.querySelector('.last-viewed-card');
  if (oldCard) lastViewedTitleObserver.unobserve(oldCard.querySelector('.last-viewed-copy'));
  oldCard?.remove();
  const divider = databaseContent.querySelector('.last-viewed-divider');
  divider.hidden = !entry;
  if (!entry) return;
  const { name, description, target, image = '', emblem = '', open } = entry;
  databaseContent.querySelector('.home-summary').insertAdjacentHTML('afterbegin', `<button type="button" class="open-page last-viewed-card" ${target}>
    <span class="last-viewed-copy">
      <span class="eyebrow">Last Viewed</span>
      <strong>${escapeHtml(name)}</strong>
      <span class="last-viewed-meta">${escapeHtml(description)}</span>
    </span>
    ${image}${emblem}
  </button>`);
  const card = databaseContent.querySelector('.last-viewed-card');
  if (open) card.addEventListener('click', () => open(card));
  lastViewedTitleObserver.observe(card.querySelector('.last-viewed-copy'));
  const artwork = card.querySelector('.last-viewed-image');
  if (!artwork) return;
  artwork.addEventListener('error', () => {
    const source = artwork.getAttribute('src') ?? '';
    if (source.startsWith('assets/icons/modules/info/') && /\.(png|jpe?g)$/i.test(source)) {
      artwork.addEventListener('error', () => { artwork.hidden = true; }, { once: true });
      artwork.src = source.replace(/\.(png|jpe?g)$/i, '.webp');
    } else {
      artwork.hidden = true;
    }
  }, { once: true });
  if (artwork.dataset.shipSnapshot) void applyShipSnapshot(artwork, artwork.dataset.shipSnapshot);
  if (artwork.dataset.objectSnapshot || artwork.dataset.starSystem) {
    const type = artwork.dataset.objectSnapshot ?? loadSolarSystemFeature()
      .then(() => loadSolarSystemData(Number(artwork.dataset.starSystem)))
      .then(rows => rows.find(row => row[1] === 'star')?.[7]);
    void Promise.all([loadObjectSnapshots(), type]).then(([snapshots, typeId]) => {
      const id = snapshots?.[typeId];
      if (!artwork.isConnected || !/^object-\d+$/.test(id)) return;
      artwork.addEventListener('load', () => { artwork.hidden = false; }, { once: true });
      artwork.src = `assets/ships/object_snapshots/${id}.webp`;
    }).catch(() => {});
  }
}

function skillCatalogueLevel(learnedRank) {
  const level = masteryLevels[learnedRank - 1];
  return level ? `Level ${level}` : 'Unlearned';
}

const loadObjectViewerFeature = createCatalogueLoader('js/object-viewer.js?v=lazy-viewer', () => {
  if (typeof renderObjectViewer !== 'function') throw new Error('Object viewer script did not initialize.');
}, 'Object viewer script could not load.');

const loadMasteriesFeature = createCatalogueLoader(featureBundleSource('masteries') ?? 'js/masteries.js', () => {
  if (typeof renderMasteryDatabase !== 'function') throw new Error('Masteries script did not initialize.');
}, 'Masteries script could not load.');

const loadSkillsFeature = createCatalogueLoader(featureBundleSource('skills') ?? 'js/skills-directory.js', () => {
  if (typeof renderSkillBrowser !== 'function') throw new Error('Skills script did not initialize.');
}, 'Skills script could not load.');

const loadShipsDirectoryFeature = createCatalogueLoader(featureBundleSource('ships-directory') ?? 'js/ships-directory.js', () => {
  if (typeof renderCatalog !== 'function') throw new Error('Ships directory script did not initialize.');
}, 'Ships directory script could not load.');

const trainingBundleSource = featureBundleSource('training');
const loadTrainingView = createCatalogueLoader(trainingBundleSource ?? 'js/skill-training.js', () => {
  if (typeof renderSkillTraining !== 'function' ||
      (trainingBundleSource && typeof corePlanGoals === 'undefined')) {
    throw new Error('Training script did not initialize.');
  }
}, 'Training script could not load.');
const loadTrainingPresets = trainingBundleSource ? null : createCatalogueLoader('data/training-presets.js', () => {
  if (typeof corePlanGoals === 'undefined') throw new Error('Training presets did not initialize.');
}, 'Training presets could not load.');
let trainingReady = false;

const shipTreeBundleSource = featureBundleSource('ship-tree');
const shipTreeInitialized = () => typeof renderShipTree === 'function' &&
  typeof eveShipTreeFactions !== 'undefined' && typeof eveShipTreeGroupDetails !== 'undefined';
const shipTreeSources = shipTreeBundleSource
  ? [[shipTreeBundleSource, shipTreeInitialized]]
  : [
    ['data/ship-tree-layout.js', () => typeof eveShipTreeFactions !== 'undefined'],
    ['data/ship-tree-group-details.js', () => typeof eveShipTreeGroupDetails !== 'undefined'],
    ['js/ship-tree.js', () => typeof renderShipTree === 'function']
  ];
const shipTreeLoaders = shipTreeSources.map(([source, initialized]) => createCatalogueLoader(source, () => {
  if (!initialized()) throw new Error('Ship Tree script did not initialize.');
}, 'Ship Tree script could not load.'));
let shipTreeReady = false;

const loadFittingFeature = createCatalogueLoader(featureBundleSource('fitting-editor') ?? 'js/ship-fitting.js?v=lazy-feature', () => {
  if (typeof renderShipFitting !== 'function') throw new Error('Fitting script did not initialize.');
}, 'Fitting script could not load.');
const loadCombatMapFeature = createCatalogueLoader(featureBundleSource('combat-map') ?? 'js/combat-map.js?v=lazy-feature', () => {
  if (typeof renderCombatMap !== 'function') throw new Error('Combat Map script did not initialize.');
}, 'Combat Map script could not load.');

function renderFeatureError(title, retry) {
  databaseContent.innerHTML = `<section class="subhead"><p role="status">${title} could not start.</p>
    <button type="button" class="quiet-button">Retry</button></section>`;
  databaseContent.querySelector('button').addEventListener('click', retry);
}

async function openFittingForShip(ship) {
  const route = currentRoute;
  try {
    if (typeof selectFittingHull !== 'function') await loadFittingFeature();
    if (currentRoute === route) selectFittingHull(ship);
  } catch (error) {
    console.error('Fitting failed to open', error);
    if (currentRoute === route) showDatabase('ship-fitting');
  }
}

function showDatabase(view, trackHistory = true, itemSelection, moduleTab, moduleSearch, cataloguePosition) {
  const title = {
    masteries: 'Mastery Database', 'skill-list': 'Skills', 'skill-training': 'Skill Training',
    'item-list': 'Item Database', 'blueprint-list': 'Blueprints', 'module-list': 'Modules', 'ship-tree': 'Ship Tree', 'ship-fitting': 'Fitting',
    'celestial-viewer': 'Celestials', 'structure-viewer': 'Structures', 'combat-map': 'Map'
  }[view] || '';
  const isInitialView = currentRoute === null;
  setRoute({ type: 'database', view, itemSelection, moduleTab, moduleSearch }, trackHistory);
  databaseHub.dataset.view = view;
  document.getElementById('catalog-view').hidden = true;
  document.getElementById('page-view').hidden = true;
  if (view === 'home') {
    databaseContent.innerHTML = `<div class="database-choices">
      ${homeLinks.map(link => renderHomeLink(link)).join('')}
      <div class="home-bottom-row">
        ${homeInventoryLinks.map(link => renderHomeLink(link)).join('')}
      </div>
      <hr class="last-viewed-divider" hidden>
      <div class="home-summary">
        <section class="home-kill-ticker" aria-label="Last Hour Kills">
          <div class="home-kill-header"><h2>Last Hour Kills</h2>
            <p role="status">Loading recent kills…</p>
            <button type="button" class="top-action" data-pause-kills hidden>Pause</button>
          </div>
          <div class="home-kill-track" hidden><ul aria-label="Recent kill locations"></ul></div>
        </section>
      </div>
    </div>`;
    const ticker = databaseContent.querySelector('.home-kill-ticker');
    renderLastHourKills(ticker);
    refreshLastViewedCard();
  } else if (view === 'masteries') {
    if (typeof renderMasteryDatabase === 'function') {
      renderMasteryDatabase();
    } else {
      const route = currentRoute;
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Masteries…</p>';
      void loadMasteriesFeature().then(() => {
        if (currentRoute === route) renderMasteryDatabase();
      }).catch(error => {
        console.error('Masteries failed to open', error);
        if (currentRoute === route) renderFeatureError('Masteries', () => showDatabase(view, false));
      });
    }
  } else if (view === 'skill-list') {
    if (typeof renderSkillBrowser === 'function') {
      renderSkillBrowser();
    } else {
      const route = currentRoute;
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Skills…</p>';
      void loadSkillsFeature().then(() => {
        if (currentRoute !== route) return;
        renderSkillBrowser();
        if (document.activeElement === databaseHub) {
          document.getElementById('skill-browser-title').focus({ preventScroll: true });
        }
      }).catch(error => {
        console.error('Skills failed to open', error);
        if (currentRoute === route) renderFeatureError(title, () => showDatabase(view, false));
      });
    }
  } else if (view === 'skill-training') {
    if (trainingReady) {
      renderSkillTraining();
    } else {
      const route = currentRoute;
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Training…</p>';
      void Promise.all([loadTrainingView(), loadTrainingPresets?.()]).then(() => {
        trainingReady = true;
        if (currentRoute !== route) return;
        renderSkillTraining();
        if (document.activeElement === databaseHub) {
          databaseContent.querySelector('.planning-page').focus({ preventScroll: true });
        }
      }).catch(error => {
        console.error('Training failed to open', error);
        if (currentRoute === route) renderFeatureError(title, () => showDatabase(view, false));
      });
    }
  } else if (view === 'ship-fitting') {
    if (typeof renderShipFitting === 'function') {
      renderShipFitting();
    } else {
      const route = currentRoute;
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Fitting…</p>';
      void loadFittingFeature().then(() => {
        if (currentRoute === route) renderShipFitting();
      }).catch(error => {
        console.error('Fitting failed to open', error);
        if (currentRoute === route) renderFeatureError('Fitting', () => showDatabase(view, false));
      });
    }
  } else if (view === 'ship-tree') {
    if (shipTreeReady) {
      renderShipTree();
    } else {
      const route = currentRoute;
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Ship Tree…</p>';
      void Promise.all(shipTreeLoaders.map(load => load())).then(() => {
        shipTreeReady = true;
        if (currentRoute === route) renderShipTree();
      }).catch(error => {
        console.error('Ship Tree failed to open', error);
        if (currentRoute === route) renderFeatureError(title, () => showDatabase(view, false));
      });
    }
  } else if (view === 'combat-map') {
    const route = currentRoute;
    if (typeof renderCombatMap !== 'function') {
      databaseContent.innerHTML = '<p class="subhead" role="status">Loading Map…</p>';
    }
    const openCombatMap = async () => {
      const hours = combatMapWindowHours(itemSelection?.hours ?? itemSelection);
      const firstResponse = queryCombatActivity({ hours }).catch(() => ({ error: true }));
      if (typeof renderCombatMap !== 'function') await loadCombatMapFeature();
      if (currentRoute === route) await renderCombatMap(databaseContent, hours, firstResponse, itemSelection);
    };
    void openCombatMap().catch(error => {
      console.error('Combat Map failed to open', error);
      if (currentRoute === route) renderFeatureError('Map', () => showDatabase(view, false, itemSelection));
    });
  } else if (view === 'celestial-viewer' || view === 'structure-viewer') {
    const route = currentRoute;
    databaseContent.innerHTML = `<p class="subhead" role="status">Loading ${title}…</p>`;
    const loading = databaseContent.firstElementChild;
    const directoryRequest = loadObjectDirectory();
    void Promise.all([directoryRequest, loadObjectViewerFeature().then(() => {
      if (currentRoute === route && loading.isConnected) {
        return renderObjectViewer(databaseContent, view === 'structure-viewer', directoryRequest, itemSelection);
      }
    })]).catch(error => {
      console.error(`${title} failed to open`, error);
      if (currentRoute === route) renderFeatureError(title, () => showDatabase(view, false));
    });
  } else if (view === 'module-list') {
    renderModuleCatalogue(itemSelection, moduleTab, moduleSearch, cataloguePosition);
  } else if (view === 'item-list' || view === 'blueprint-list') {
    renderItemCatalogue(itemSelection, moduleTab, view === 'blueprint-list', moduleSearch, cataloguePosition);
  } else {
    databaseContent.innerHTML = '<p class="subhead">No items have been added yet.</p>';
  }
  document.title = view === 'home' ? 'EVE Database' : `EVE Database — ${title}`;
  window.scrollTo(0, 0);
  if (!isInitialView) {
    const focusTarget = databaseContent.querySelector('[tabindex="-1"]') || databaseHub;
    focusTarget.focus({ preventScroll: ['masteries', 'skill-training', 'ship-tree', 'module-list', 'item-list', 'blueprint-list'].includes(view) });
  }
}

function transitionHomeCards(update) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  const from = currentRoute;
  document.startViewTransition(() => {
    if (currentRoute === from) update();
  });
}

function handleDatabaseNavigation(event) {
  const button = event.target.closest('[data-database-view]');
  const choice = button?.dataset.databaseView;
  if (!choice) return;
  if (choice === (currentRoute?.view ?? currentRoute?.type)) {
    if (choice === 'masteries' || choice === 'ship-tree') window.scrollTo(0, 0);
    return;
  }
  const open = () => {
    if (choice === 'catalog') {
      const { catalogFaction, catalogClass } = button.dataset;
      showCatalog(true, catalogFaction === undefined ? undefined : { faction: catalogFaction, shipClass: catalogClass });
    } else showDatabase(choice, true);
  };
  if (choice === 'home' || (currentRoute?.view === 'home' && button.matches('.database-choice'))) {
    if (choice === 'masteries' && typeof renderMasteryDatabase !== 'function') {
      // Start the request during the Home transition. The view handles load errors.
      void loadMasteriesFeature().catch(() => {});
    }
    if (choice === 'skill-list' && typeof renderSkillBrowser !== 'function') {
      void loadSkillsFeature().catch(() => {});
    }
    if (choice === 'catalog' && typeof renderCatalog !== 'function') {
      void loadShipsDirectoryFeature().catch(() => {});
    }
    transitionHomeCards(open);
  } else {
    open();
  }
}

topbar.addEventListener('click', handleDatabaseNavigation);
databaseContent.addEventListener('change', event => {
  if (event.target.matches('[data-mastery-missing-only]')) setMasteryMissingOnly(event.target.checked);
});
document.getElementById('ship-page').addEventListener('click', handleDatabaseNavigation);
document.getElementById('catalog-view').addEventListener('click', handleDatabaseNavigation);
document.addEventListener('click', event => {
  const popup = databaseContent.querySelector('.certificate-compare[open]');
  if (popup && !popup.contains(event.target) && !event.target.closest('[data-open-mastery-comparison]')) {
    popup.close();
  }
});
databaseHub.addEventListener('click', event => {
  if (toggleRequirementSection(event)) return;
  if (toggleSkillBranch(event)) return;
  if (handleMasteryPlanning(event)) return;
  const compare = event.target.closest('[data-open-mastery-comparison]');
  if (compare) {
    const popup = compare.nextElementSibling;
    popup.style.setProperty('--compare-width', `${databaseContent.clientWidth}px`);
    popup.show();
    return;
  }
  const tier = event.target.closest('[data-mastery-tier]');
  if (tier) {
    selectMasteryTier(tier);
    return;
  }
  handleDatabaseNavigation(event);
  const ship = event.target.closest('[data-database-ship]')?.dataset.databaseShip;
  if (ship) openPage(ship);
});

function setCurrentNavigation(navigation, view) {
  for (const button of navigation.querySelectorAll('[data-database-view]')) {
    if (button.dataset.databaseView === view) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  }
}

function renderBreadcrumbs(parents, title) {
  const links = parents.map(([label, destination, filters]) => {
    const filterAttributes = filters
      ? ` data-catalog-faction="${escapeHtml(filters.faction ?? '')}" data-catalog-class="${escapeHtml(filters.shipClass ?? '')}"`
      : '';
    return `<li><button type="button" data-database-view="${destination}"${filterAttributes}>${escapeHtml(label)}</button></li>`;
  }).join('');
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${links}<li aria-current="page">${escapeHtml(title)}</li></ol></nav>`;
}

function routeContent(route) {
  if (route.type === 'ship') return document.getElementById('ship-page');
  if (route.type === 'database') return databaseContent;
  return null;
}

function captureRoutePosition(route) {
  const content = routeContent(route);
  const position = { x: window.scrollX, y: window.scrollY };
  if (route.type === 'catalog' && typeof captureShipsDirectoryPosition === 'function') {
    position.shipsDirectory = captureShipsDirectoryPosition();
  }
  if (['module-list', 'item-list', 'blueprint-list'].includes(route.view)) {
    position.catalogue = captureCataloguePosition(content, position.x, position.y);
  }
  if (!content) return position;

  const skillDetails = captureSkillDetails(content);
  if (skillDetails) position.skillDetails = skillDetails;
  const details = content.querySelectorAll('details');
  if (details.length) position.details = Array.from(details, section => section.open);

  if (route.type === 'ship') {
    position.shipTab = content.querySelector('[data-ship-tab][aria-selected="true"]')?.dataset.shipTab;
    position.skillTab = content.querySelector('[data-skill-tab][aria-selected="true"]')?.dataset.skillTab;
    if (position.skillTab) {
      position.shipMasteryMissingOnly = content.querySelector('#ship-mastery-missing-only')?.checked;
      position.shipMasteryTiers = Array.from(
        content.querySelectorAll('#ship-skills [data-skill-panel^="mastery-"]:not(:empty)'),
        panel => panel.dataset.skillPanel
      );
    }
  } else if (route.view === 'skill-list') {
    position.skillCategory = content.querySelector('[data-skill-category][aria-pressed="true"]')?.dataset.skillCategory;
    position.skillCategoryScroll = content.querySelector('.skill-category-scroll')?.scrollTop;
    position.skillListScroll = content.querySelector('#skill-category-results')?.scrollTop;
  } else if (route.view === 'ship-tree' && shipTreeReady) {
    position.shipTree = captureShipTreePosition();
  } else if (route.view === 'masteries') {
    position.masteryEntry = content.querySelector('[data-mastery-entry][aria-pressed="true"]')?.dataset.masteryEntry;
    position.masteryTier = content.querySelector('[data-mastery-tier][aria-pressed="true"]')?.dataset.masteryTier;
    position.masterySearch = content.querySelector('#mastery-search')?.value;
    position.masteryShip = content.querySelector('#mastery-ship-filter')?.value;
    position.masteryMissingOnly = content.querySelector('#mastery-selection')?.dataset.showMissingSkills === 'true';
  }
  return position;
}

function restoreRoutePosition(route, position) {
  const content = routeContent(route);
  if (content) {
    if (position.skillCategory) {
      selectSkillCategory(position.skillCategory);
      content.querySelector('.skill-category-scroll')?.scrollTo(0, position.skillCategoryScroll ?? 0);
      content.querySelector('#skill-category-results').scrollTop = position.skillListScroll;
    }
    if (position.skillTab) {
      content.querySelector('#ship-skills')?.dispatchEvent(new Event('ship-skills-open'));
      for (const panel of content.querySelectorAll('#ship-skills [data-skill-panel^="mastery-"]')) {
        if (position.shipMasteryTiers?.includes(panel.dataset.skillPanel)) panel.dispatchEvent(new Event('skill-panel-open'));
      }
      const skillTab = content.querySelector(`[data-skill-tab="${CSS.escape(position.skillTab)}"]`);
      if (skillTab) selectSkillTab(skillTab);
      const shipMissingOnly = content.querySelector('#ship-mastery-missing-only');
      if (shipMissingOnly) shipMissingOnly.checked = Boolean(position.shipMasteryMissingOnly);
    }
    if (position.shipTab) {
      const shipTab = content.querySelector(`[data-ship-tab="${CSS.escape(position.shipTab)}"]`);
      if (shipTab) selectInformationTab(shipTab);
    }
    if (position.masterySearch !== undefined) {
      const masterySearch = content.querySelector('#mastery-search');
      if (masterySearch) {
        masterySearch.value = position.masterySearch;
        const filter = content.querySelector('#mastery-ship-filter');
        filter.value = position.masteryShip;
        if (filter.selectedIndex < 0) filter.value = '';
        masterySearch.dispatchEvent(new Event('input'));
        [...content.querySelectorAll('[data-mastery-entry]:not([hidden])')]
          .find(entry => entry.dataset.masteryEntry === position.masteryEntry)?.click();
        const tier = [...content.querySelectorAll('[data-mastery-tier]:not(:disabled)')]
          .find(option => option.dataset.masteryTier === position.masteryTier);
        if (tier) selectMasteryTier(tier);
        setMasteryMissingOnly(Boolean(position.masteryMissingOnly));
      }
    }
    if (position.details) {
      content.querySelectorAll('details').forEach((section, index) => {
        if (index < position.details.length) section.open = position.details[index];
      });
    }
    if (position.skillDetails) restoreSkillDetails(content, position.skillDetails);
    if (position.shipTree) restoreShipTreePosition(position.shipTree);
  }
  window.scrollTo(position.x, position.y);
}

function reopenRoute(route, position) {
  if (route.type === 'ship') openPage(route.id, false);
  else if (route.type === 'catalog') showCatalog(false, undefined, position.shipsDirectory);
  else if (route.type === 'database') showDatabase(route.view, false, route.itemSelection, route.moduleTab, route.moduleSearch, position.catalogue);
  restoreRoutePosition(route, position);
}

function refreshProfileSkillViews() {
  const route = currentRoute;
  if (!route || !['ship', 'database'].includes(route.type)) return;
  if (route.type === 'ship') {
    const position = captureRoutePosition(route);
    const skillsPanel = document.getElementById('ship-skills');
    if (position.skillTab && skillsPanel) renderShipSkillPanel(skillsPanel, shipsById.get(route.id));
    if (position.skillDetails) closeSkillDetails();
    restoreRoutePosition(route, position);
    return;
  }
  if (route.view === 'ship-fitting') {
    if (typeof refreshFittingPilotResources === 'function') refreshFittingPilotResources();
    return;
  }
  if (['combat-map', 'structure-viewer', 'celestial-viewer'].includes(route.view)) return;
  reopenRoute(route, captureRoutePosition(route));
}

function rememberLastViewed(entry) {
  lastViewedEntry = entry;
  try {
    localStorage.setItem(LAST_VIEWED_KEY, JSON.stringify(entry));
  } catch {
    // The last entry stays available until the app closes.
  }
  if (databaseHub.dataset.view === 'home') refreshLastViewedCard();
}

function setRoute(route, trackHistory = true) {
  const previousView = currentRoute?.view;
  if (route.type !== 'catalog' && route.type !== 'ship') document.getElementById('ship-engine-preload')?.remove();
  if (previousView === 'home') lastViewedTitleObserver.disconnect();
  if (previousView === 'ship') shipOverlayObserver.disconnect();
  if (previousView === 'ship-tree' && shipTreeReady) stopShipTreeSnapshotLoading();
  if (previousView === 'skill-training' && trainingReady) stopTrainingQueueUpdates();
  if (previousView === 'home' || previousView === 'combat-map') stopCombatView();
  if ((previousView === 'structure-viewer' || previousView === 'celestial-viewer') &&
      typeof rememberObjectViewerScroll === 'function') {
    rememberObjectViewerScroll(databaseContent, previousView === 'structure-viewer');
  }
  if (trackHistory && currentRoute) {
    navigationHistory.push({ route: currentRoute, position: captureRoutePosition(currentRoute) });
  }
  closeSkillDetails();
  hideShipHoverTooltip();
  closeShipModel();
  if (previousView === 'ship-fitting') {
    if (typeof closeShipFittingView === 'function') closeShipFittingView();
    if (route.type !== 'database') databaseContent.replaceChildren();
  }
  if (currentRoute?.type === 'ship' && route.type !== 'ship') shipPage.replaceChildren();
  databaseHub.hidden = route.type !== 'database';
  currentRoute = route;
  const view = route.view ?? route.type;
  setCurrentNavigation(topbar, view === 'ship' ? 'catalog' : view);
  topbarSections.hidden = view === 'home';
  if (route.type === 'ship') rememberLastViewed(route);
  updateBackButton();
}
function navigateBack() {
  const entry = navigationHistory.pop();
  if (!entry) { updateBackButton(); return false; }
  const { route: previous, position } = entry;
  if (previous.view === 'home') {
    transitionHomeCards(() => reopenRoute(previous, position));
    return true;
  }
  reopenRoute(previous, position);
  return true;
}
function jovianFactionEmblem(className, background = false) {
  const bounds = '26 9 80 73';
  const alignment = background ? ' preserveAspectRatio="xMaxYMin"' : '';
  return `<svg class="${className}" data-faction="jovian_directorate" viewBox="${bounds}"${alignment} aria-hidden="true">
    <svg x="26" y="9" width="80" height="73" viewBox="${bounds}" overflow="hidden">
      <image href="assets/factions/logos/jovian_directorate.webp" width="128" height="128"/>
    </svg>
  </svg>`;
}

const shipTreeFactionIcons = new Map(Object.entries({
  'Amarr Empire': 'amarr_empire', 'Caldari State': 'caldari_state',
  'Gallente Federation': 'gallente_federation', 'Minmatar Republic': 'minmatar_republic',
  'Blood Raiders': 'the_blood_raider_covenant', Guristas: 'guristas_pirates',
  Serpentis: 'serpentis', 'Angel Cartel': 'angel_cartel',
  'Deathless Circle': 'deathless_circle',
  'AIR Academy': 'air_academy',
  'Sisters of EVE': 'soe',
  'Servant Sisters of EVE': 'soe',
  CONCORD: 'concord',
  'CONCORD Assembly': 'concord',
  EDENCOM: 'edencom',
  ORE: 'ore',
  "Sansha's Nation": 'sanshas_nation', "Mordu's Legion": 'mordus_legion',
  'Society of Conscious Thought': 'society_of_conscious_thought',
  'Triglavian Collective': 'triglavian_collective'
}));
const standaloneFactionLogos = new Map([
  ['Jovian Directorate', 'jovian_directorate'],
  ['The Syndicate', 'the_syndicate'],
  ['Upwell Consortium', 'upwell_consortium']
]);
const factionLogosFromShipTree = new Set(['air_academy', 'concord', 'edencom', 'ore', 'soe']);

function factionIcon(faction) {
  if (faction === 'Jovian Directorate') return jovianFactionEmblem('faction-logo');
  const icon = standaloneFactionLogos.get(faction) ?? shipTreeFactionIcons.get(faction);
  if (!icon) return '';
  const folder = factionLogosFromShipTree.has(icon) ? 'shiptree' : 'logos';
  return `<img class="faction-logo" src="${localArtwork(`assets/factions/${folder}/${icon}.png`)}" alt="">`;
}

function shipTreeFactionIcon(faction) {
  const icon = shipTreeFactionIcons.get(faction);
  return icon ? `<img class="faction-tree-icon" src="${localArtwork(`assets/factions/shiptree/${icon}.png`)}" alt="">` : factionIcon(faction);
}

function catalogFactionEmblem(faction) {
  const logo = standaloneFactionLogos.get(faction);
  return logo ? `<img class="faction-logo" src="${localArtwork(`assets/factions/logos/${logo}.png`)}" alt="">` : shipTreeFactionIcon(faction);
}

const shipTreeEmblemBounds = {
  air: '115 559 1170 482',
  amarr_empire: '106 416 1188 768',
  angel_cartel: '13 218 1374 1164',
  caldari_state: '234 335 932 931',
  concord: '174 300 1052 1000',
  deathless_circle: '92 263 1216 1074',
  edencom: '0 189 1400 1222',
  gallente_federation: '104 222 1192 1157',
  guristas_pirates: '106 125 1048 1350',
  minmatar_republic: '258 370 885 861',
  mordus_legion: '16 370 1368 1022',
  ore: '281 486 838 628',
  sanshas_nation: '118 335 1164 931',
  serpentis: '176 404 1049 793',
  society_of_conscious_thought: '180 280 1040 1040',
  soe: '106 218 1188 1164',
  the_blood_raider_covenant: '234 79 932 1443',
  triglavian_collective: '116 186 1170 1230'
};

function shipArtEmblem(faction, { background = false } = {}) {
  const folder = getFactionFolder(faction);
  if (folder === 'jovian_directorate') return jovianFactionEmblem('ship-art-emblem', background);
  const name = { blood_raiders: 'the_blood_raider_covenant', guristas: 'guristas_pirates', sisters_of_eve: 'soe' }[folder] || folder;
  if (!Object.hasOwn(shipTreeEmblemBounds, name)) return '';
  let viewBox = shipTreeEmblemBounds[name];
  if (background) {
    // Fit the emblem's longest edge to a shared square and anchor its upper-right corner.
    const [left, top, width, height] = viewBox.split(' ').map(Number);
    const size = Math.max(width, height);
    viewBox = `${left + width - size} ${top} ${size} ${size}`;
  }
  const alignment = background ? ' preserveAspectRatio="xMaxYMin"' : '';
  return `<svg class="ship-art-emblem" data-faction="${name}" viewBox="${viewBox}"${alignment} aria-hidden="true"><image href="${localArtwork(`assets/factions/shiptree/${name}_bg.png`)}" width="1400" height="1600"/></svg>`;
}

const empireFactions = ['Amarr Empire', 'Caldari State', 'Gallente Federation', 'Minmatar Republic'];
const pirateFactions = ['Angel Cartel', 'Blood Raiders', 'Deathless Circle', 'Guristas', "Mordu's Legion", "Sansha's Nation", 'Serpentis', 'Servant Sisters of EVE'];
const shipTreePirateFactions = new Set([
  'Angel Cartel', 'Blood Raiders', 'Deathless Circle', 'Guristas', "Mordu's Legion",
  "Sansha's Nation", 'Serpentis', 'Servant Sisters of EVE'
]);

function factionEmblemButton(faction, selected = false) {
  const name = escapeHtml(faction);
  const emblem = catalogFactionEmblem(faction) || `<span aria-hidden="true">${faction === 'All factions' ? 'All' : name[0]}</span>`;
  return `<button type="button" class="ship-tree-faction-button" data-tree-faction="${name}"
    data-faction-tooltip="${name}" aria-label="${name}" aria-pressed="${selected}">${emblem}</button>`;
}

function groupShipFactionFilters(factions) {
  const isPirateFaction = faction => pirateFactions.includes(faction) || shipTreePirateFactions.has(faction);
  const nonEmpireFactions = [...factions.keys()].filter(faction => !empireFactions.includes(faction)).sort();
  return [
    ['Main factions', empireFactions.filter(faction => factions.has(faction))],
    ['Pirate factions', nonEmpireFactions.filter(isPirateFaction)],
    ['Other factions', nonEmpireFactions.filter(faction => !isPirateFaction(faction))]
  ].filter(([, names]) => names.length);
}

function renderShipFactionFilterGroups(groups, selected) {
  return groups.map(([label, names]) => `<div class="ship-tree-faction-group" role="group" aria-label="${label}">
    ${names.map(faction => factionEmblemButton(faction, faction === selected)).join('')}
  </div>`).join('');
}

const shipClassOrder = ['Capsule', 'Corvette', 'Frigate', 'Destroyer', 'Cruiser', 'Battlecruiser', 'Battleship', 'Hauler', 'Mining Barge', 'Exhumer', 'Industrial', 'Carrier', 'Dreadnought', 'Titan'];
function compareShipClasses(a, b) {
  const ai = shipClassOrder.indexOf(a);
  const bi = shipClassOrder.indexOf(b);
  if (ai === -1 && bi === -1) return a.localeCompare(b);
  if (ai === -1) return 1;
  if (bi === -1) return -1;
  return ai - bi;
}

function shipBonusGroups(page) {
  return page?.bonusGroups || [[page?.bonusHeading || 'Ship Bonuses', page?.bonuses || []]];
}

function renderShipBonusSections(ship, hover = false) {
  return shipBonusGroups(ship.page).filter(([, bonuses]) => !hover || bonuses.length).map(([heading, bonuses]) => {
    const items = bonuses.map(item => renderShipBonus(item, ship)).join('');
    const title = escapeHtml(heading);
    return hover
      ? `<section class="ship-hover-bonuses"><h4>${title}</h4><ul>${items}</ul></section>`
      : `<section class="ship-bonus-group">${title && title.toLowerCase() !== 'ship bonuses' ? `<h4>${title}</h4>` : ''}<ul class="ship-page-bonus-list">${items}</ul></section>`;
  }).join('');
}

function enhanceShipBonusLinks(container, ship, hover = false, refreshLayout) {
  if (!container || window.eveShipBonusLinks) return;
  void loadShipBonusLinks().then(() => {
    if (!container.isConnected) return;
    container.innerHTML = renderShipBonusSections(ship, hover);
    refreshLayout?.();
  }).catch(() => {});
}

function renderLinkedShipBonus(item, typeId, description = item) {
  const textId = window.eveShipBonusTextIds?.[item];
  const targetsId = window.eveShipBonusLinks?.[typeId]?.[textId];
  const links = window.eveShipBonusTargets?.[targetsId];
  if (!links?.length) return null;
  let html = '';
  let offset = 0;
  const prefixLength = item.length - description.length;
  for (const [position, length, id] of links) {
    const start = position - prefixLength;
    const label = description.slice(start, start + length);
    const skill = trainingSkillsById.get(id);
    const target = skill
      ? `data-skill-reference="${escapeHtml(skill.name)}" ${skillDetailsTriggerAttributes}`
      : `data-ship-bonus-link="${id}"`;
    html += escapeHtml(description.slice(offset, start));
    html += `<button type="button" class="ship-reference" ${target}>${escapeHtml(label)}</button>`;
    offset = start + length;
  }
  return html + escapeHtml(description.slice(offset));
}

function renderShipBonus(item, ship) {
  const typeId = ship.typeId ?? eveShipTypeIds.get(ship.id);
  const numeric = item.match(/^([+−-]?\d+(?:[.,]\d+)?(?:%|[×x+])?)\s+(.+)$/);
  if (numeric) {
    const [, amount, description] = numeric;
    const value = /^\d+$/.test(amount) && /^bonus to (?:ship )?warp core strength\b/i.test(description)
      ? `${amount}+` : amount;
    return `<li><strong class="ship-bonus-value">${escapeHtml(value)}</strong><span>${renderLinkedShipBonus(item, typeId, description) ?? escapeHtml(description)}</span></li>`;
  }
  const permission = item.match(/^(Can (?:fit|use) (?:an? |three )?)(.+?)( modules?)$/i);
  const description = renderLinkedShipBonus(item, typeId) ?? (permission
    ? `${escapeHtml(permission[1])}<strong>${escapeHtml(permission[2])}</strong>${escapeHtml(permission[3])}`
    : escapeHtml(item));
  return `<li><span class="ship-bonus-bullet" aria-hidden="true">•</span><span>${description}</span></li>`;
}

function renderResistanceMeter(type, amount, label) {
  const width = Math.max(0, Math.min(100, amount));
  return `<span class="resistance-meter inline-resistance-meter" aria-hidden="true"><svg class="resistance-svg" viewBox="0 0 100 18" preserveAspectRatio="none" focusable="false"><rect class="resistance-track" width="100" height="18" rx="2"></rect><rect class="resistance-fill ${type}" width="${width}" height="18" rx="2"></rect></svg></span><span class="resistance-percent">${escapeHtml(label)}</span>`;
}

function renderShipPrice(price, label = price?.label || 'Estimated Price') {
  return `<span>${escapeHtml(label)}</span><strong>${escapeHtml(price?.value || '—')}</strong>`;
}

function updateShipMarketPriceDisplay(state, updatedAt) {
  const status = document.getElementById('market-price-status');
  status.dataset.state = state;
  const date = new Date(updatedAt);
  const hasDate = updatedAt != null && Number.isFinite(date.getTime());
  const stateLabel = {
    current: 'Current',
    cached: 'Cached',
    unavailable: 'Unavailable',
    offline: hasDate ? 'Offline · cached' : 'Offline'
  }[state];
  const details = hasDate ? `${stateLabel} · Updated ${formatMarketTimestamp(date)}` : stateLabel;
  status.title = details;
  document.getElementById('market-price-status-text').textContent = details;
  for (const item of document.querySelectorAll('[data-ship-market-price]')) {
    const ship = shipsById.get(item.dataset.shipMarketPrice);
    if (ship) item.innerHTML = renderShipPrice(getShipMarketPrice(ship), item.dataset.priceLabel);
  }
  if (currentRoute?.view === 'ship-fitting' && typeof refreshFittingPilotResources === 'function') refreshFittingPilotResources();
  for (const estimate of document.querySelectorAll('[data-manufacturing-cost]')) {
    refreshManufacturingEstimate(estimate);
  }
  for (const estimate of document.querySelectorAll('[data-invention-cost]')) refreshInventionEstimate(estimate);
  for (const field of document.querySelectorAll('[data-invention-unit-price]')) {
    field.placeholder = inventionPricePlaceholder(field.dataset.inventionUnitPrice);
  }
  if (shipHoverTrigger) positionShipHoverTooltip(shipHoverTrigger);
}

function renderShipSkills(ship) {
  const page = ship.page;
  const skills = page?.requiredSkills || [];
  const masteryTiers = Array.isArray(page?.masteryTiers)
    ? page.masteryTiers
    : ['I', 'II', 'III', 'IV', 'V'].map(tier => ({ tier, skills: [] }));
  const skillsPanelId = `ship-skills-${ship.id.replace(/[^a-z0-9_-]/gi, '-')}`;
  const renderMasteryTab = mastery => {
    const tier = typeof mastery === 'string' ? mastery : String(mastery.tier || '');
    const key = `mastery-${tier.toLowerCase()}`;
    const tabLabel = `Mastery ${tier}`;
    const groups = typeof mastery === 'string' ? [] : (mastery.groups || []);
    const certificates = groups.map(group => {
      const required = group.skills || [];
      const learned = required.filter(skill => readSkillRequirement(typeof skill === 'string' ? skill : skill.name).complete).length;
      return { group, required, learned, complete: required.length > 0 && learned === required.length };
    });
    const complete = certificates.length > 0 && certificates.every(entry => entry.complete);
    const renderCertificate = ({ group, required, learned, complete }) => {
      const requirements = expandRequirementBranches(required);
      const { markup } = renderShipSkillList(requirements, { collapsiblePrerequisites: true });
      const description = skillCertificateDetails[group.name]?.description;
      const title = description ? ` title="${escapeHtml(description)}"` : '';
      return `
        <details class="mastery-certificate" data-skill-complete="${complete}" open>
          <summary class="mastery-certificate-heading"${title}>
            ${renderRequirementSectionToggle(requirements.some(skill => skill.level > 0))}
            ${renderCertificateBadge(tier)}
            <span>${escapeHtml(group.name)}</span>
            ${activeCharacterRanks && required.length ? `<span class="mastery-progress">[${learned}/${required.length}]</span>` : ''}
            ${renderMasteryStatus(complete)}
          </summary>
          ${required.length ? `<div class="mastery-group-scroll" role="region" aria-label="${escapeHtml(group.name)} skill requirements" tabindex="0">${markup}</div>` : '<p class="mastery-placeholder">Requirements pending</p>'}
        </details>`;
    };
    const renderCertificates = () => {
      const certificateMarkup = certificates.length
        ? certificates.map(renderCertificate).join('')
        : `<p class="mastery-placeholder">${page?.noMasteryRequirements ? 'No mastery requirements are listed in game for this tier.' : 'Mastery skills have not been added for this tier yet.'}</p>`;
      return `<div class="mastery-certificate-list">${mastery.fromRecommendations && groups.length ? '<p class="subhead">SDE certificate recommendations. Exact ship tiers can differ in game.</p>' : ''}${certificateMarkup}${complete ? '<p class="subhead ship-mastery-complete">All skills for this tier are trained.</p>' : ''}</div>`;
    };
    const tierSkills = groups.flatMap(group => group.skills || []);
    const planButton = renderPlanMissingMasteryButton(tierSkills);
    const missingCount = activeCharacterRanks && tierSkills.length ? countMissingMasterySkills(tierSkills) : null;
    const countLabel = complete ? ', all required skills learned' : missingCount === null ? '' :
      `, ${missingCount} missing ${missingCount === 1 ? 'skill' : 'skills'}`;
    const countMarkup = complete || missingCount === null ? '' :
      `<span class="mastery-tier-count" aria-hidden="true">${missingCount}</span>`;
    return {
      plan: planButton ? `<div data-mastery-plan-for="${key}" hidden>${planButton}</div>` : '',
      tab: `<button type="button" class="skills-tab${complete ? ' is-complete' : ''}" role="tab" id="${skillsPanelId}-tab-${key}" aria-selected="false" aria-controls="${skillsPanelId}-panel-${key}" data-skill-tab="${key}" aria-label="${escapeHtml(tabLabel + countLabel)}" title="${escapeHtml(tabLabel + countLabel)}"><span class="mastery-tab-frame" aria-hidden="true"></span>${countMarkup}</button>`,
      renderCertificates,
      panel: `<div class="skills-tab-panel mastery-tab-panel" role="tabpanel" id="${skillsPanelId}-panel-${key}" aria-labelledby="${skillsPanelId}-tab-${key}" data-skill-panel="${key}" hidden></div>`
    };
  };
  const masteryTabMarkup = masteryTiers.map(renderMasteryTab);
  const requirements = renderShipSkillList(skills, { groupPrerequisites: true, collapsiblePrerequisites: true });
  const noFlightRequirements = page?.noFlightRequirements === true;
  const canFlyShip = Boolean(activeCharacterRanks) &&
    (noFlightRequirements || (skills.length > 0 && requirements.learned === skills.length));
  const requirementsBody = skills.length ? requirements.markup : `<p class="mastery-placeholder">${noFlightRequirements ? 'No flight skills required.' : 'No flight requirements listed.'}</p>`;
  const hasMissingFlightSkills = Boolean(activeCharacterRanks) && skills.length > 0 && !canFlyShip;
  const flightEstimate = hasMissingFlightSkills ? estimateMissingSkillRequirements(skills) : '';
  const planButton = hasMissingFlightSkills ? `
    <div data-mastery-plan-for="requirements">
      <div class="mastery-plan-action">
        ${flightEstimate ? `<span class="mastery-plan-estimate" title="Includes prerequisites. Clone restrictions are excluded.">${escapeHtml(flightEstimate)}</span>` : ''}
        <button type="button" class="quiet-button mastery-plan-missing" data-plan-flight-skills>Plan Missing Skills</button>
      </div>
    </div>` : '';
  const requirementsList = `<div class="mastery-certificate-list">
    <details class="mastery-certificate" data-skill-complete="${canFlyShip && skills.length > 0}" open>
      <summary class="mastery-certificate-heading">
        ${renderRequirementSectionToggle(skills.some(skill => skill.level > 0), true)}
        ${renderCertificateBadge()}<span>${activeCharacterRanks ? 'Can Fly Ship' : 'Flight Requirements'}</span>
        ${activeCharacterRanks && skills.length ? `<span class="mastery-progress">[${requirements.learned}/${skills.length}]</span>` : ''}
        ${renderMasteryStatus(canFlyShip)}
      </summary>
      ${requirementsBody}
    </details>
    ${canFlyShip && skills.length ? '<p class="subhead ship-mastery-complete">All flight requirements are trained.</p>' : ''}
  </div>`;
  const masteryFilter = activeCharacterRanks ? `<div class="ship-mastery-controls">
    <label class="mastery-missing-toggle">
      <input type="checkbox" id="ship-mastery-missing-only"${hasMissingFlightSkills ? '' : ' disabled'}> <span>Show Missing Skills</span>
    </label>
    ${planButton}${masteryTabMarkup.map(item => item.plan).join('')}
  </div>` : '';
  const markup = `<div class="skills-tab-view">${activeCharacterRanks ? '' : `<div class="ship-skill-sign-in">${renderConnectCharacterButton()}</div>`}<div class="skills-tab-list" role="tablist" aria-label="Ship skills"><button type="button" class="skills-tab is-active${canFlyShip ? ' is-complete' : hasMissingFlightSkills ? ' is-locked' : ''}" role="tab" id="${skillsPanelId}-tab-requirements" aria-selected="true" aria-controls="${skillsPanelId}-panel-requirements" data-skill-tab="requirements" aria-label="Requirements${canFlyShip ? ', all required skills learned' : ''}" title="Requirements"><span class="mastery-tab-frame" aria-hidden="true"></span></button>${masteryTabMarkup.map(item => item.tab).join('')}</div>${masteryFilter}<div class="skills-tab-panel mastery-tab-panel" role="tabpanel" id="${skillsPanelId}-panel-requirements" aria-labelledby="${skillsPanelId}-tab-requirements" data-skill-panel="requirements">${requirementsList}</div>${masteryTabMarkup.map(item => item.panel).join('')}</div>`;
  return { markup, masteryTabMarkup };
}

function renderShipSkillPanel(panel, ship) {
  const { markup, masteryTabMarkup } = renderShipSkills(ship);
  panel.innerHTML = markup;
  panel.querySelectorAll('[data-skill-panel^="mastery-"]').forEach((tierPanel, index) => {
    tierPanel.addEventListener('skill-panel-open', () => {
      tierPanel.innerHTML = masteryTabMarkup[index].renderCertificates();
    }, { once: true });
  });
}

function renderShipAttributes(ship) {
  const page = ship.page;
  const attributes = page?.statsFromInGameScreenshot || page?.statsFromSde ? page.attributes ?? [] : [];
  if (!attributes.length) return '<p class="subhead">No attributes available.</p>';
  const iconByAttribute = {
    "Warp speed": "assets/icons/attributes/warp_speed.webp",
    "Ship Warp Speed": "assets/icons/attributes/warp_speed.webp",
    "Align Time": "assets/icons/attributes/warp_time.webp",
    "Base time to warp": "assets/icons/attributes/warp_time.webp",
    "Shield recharge time": "assets/icons/attributes/shield_recharge.webp",
    "Sensor strength": "assets/icons/attributes/sensor_strength.webp",
    "Structure hitpoints": "assets/icons/attributes/structure_hp.webp",
    "Mass": "assets/icons/attributes/mass.webp"
  };
  const iconByGroup = {
    Fitting: 'assets/icons/attributes/fitting.webp',
    Shield: 'assets/icons/attributes/shield_group.webp',
    Armor: 'assets/icons/attributes/armor_group.webp',
    Structure: 'assets/icons/attributes/structure_group.webp',
    Capacitor: 'assets/icons/attributes/capacitor_group.webp',
    Navigation: 'assets/icons/attributes/navigation_group.webp',
    Targeting: 'assets/icons/attributes/targeting_group.webp',
    Drones: 'assets/icons/attributes/drones_group.webp',
    Inventory: 'assets/icons/attributes/inventory_group.webp',
    'Electronic Resistances': 'assets/icons/attributes/electronic_resistances_group.webp'
  };
  const groupKey = group => group === 'Fittings' ? 'Fitting' : group;
  const attributeGroupOrder = [
    'Shield', 'Armor', 'Structure', 'Capacitor', 'Navigation', 'Targeting',
    'Drones', 'Inventory', 'Electronic Resistances', 'Fitting'
  ];
  const resistanceTypes = [
    { label: 'EM resistance', short: 'EM', type: 'em' },
    { label: 'Thermal resistance', short: 'THR', type: 'thermal' },
    { label: 'Kinetic resistance', short: 'KIN', type: 'kinetic' },
    { label: 'Explosive resistance', short: 'EXP', type: 'explosive' }
  ];
  let nextAttributeTooltip = 0;
  const renderAttributeLabel = (text, help) => {
    const label = escapeHtml(text);
    if (!help) return `<span>${label}</span>`;
    const id = `ship-attribute-tooltip-${++nextAttributeTooltip}`;
    return `<button type="button" class="tooltip-trigger" aria-describedby="${id}">${label}</button><span class="row-tooltip" id="${id}" role="tooltip"><strong>${escapeHtml(help.title)}</strong> ${escapeHtml(help.description)}</span>`;
  };
  const renderAttribute = ([label, value], group) => {
    const key = label.trim().toLowerCase();
    const fuelIcon = key === 'jump drive fuel need' ? officialJumpFuelIcons.get(value) : undefined;
    const official = fuelIcon || officialShipAttributeIcons[key];
    const icon = official ? localArtwork(`assets/icons/attributes/${official}`)
      : iconByAttribute[key === 'sensor strength' ? 'Sensor strength' : label];
    const resistance = resistanceTypes.find(type => type.label === label);
    const displayLabel = label.replace(/\b[a-z]/g, letter => letter.toUpperCase());
    const help = shipAttributeHelp(group, displayLabel, value);
    const rowClasses = [help && 'has-tooltip', resistance && 'resistance-row'].filter(Boolean).join(' ');
    const rowAttributes = rowClasses ? ` class="${rowClasses}"` : '';
    const sensorValues = text => [...String(text ?? '').matchAll(/\b(radar|ladar|magnetometric|gravimetric)\s+([^,]+)/gi)];
    let sensors = key === 'sensor strength' ? sensorValues(value) : [];
    if (key === 'sensor strength' && !sensors.length) {
      sensors = sensorValues(page?.baseSensorStrength);
      if (sensors.length === 1 && /^\s*\d+(?:\.\d+)?(?:\s+points?)?\s*$/i.test(value)) {
        sensors[0][2] = String(value).trim();
      }
    }
    const sensorIcons = sensors.map(([, type, strength]) => {
      const sensorIcon = officialShipAttributeIcons[`sensor: ${type.toLowerCase()}`];
      const name = type[0].toUpperCase() + type.slice(1).toLowerCase();
      const id = `ship-attribute-tooltip-${++nextAttributeTooltip}`;
      return `<span class="sensor-strength-value"><button type="button" class="tooltip-trigger sensor-strength-trigger" aria-label="${name}" aria-describedby="${id}"><img class="attribute-icon" src="${localArtwork(`assets/icons/attributes/${sensorIcon}`)}" alt=""></button><span class="row-tooltip sensor-strength-tooltip" role="tooltip" id="${id}"><strong>${name}</strong></span><span>${escapeHtml(strength.trim())}</span></span>`;
    }).join('');
    let valueMarkup = sensorIcons ? `<dd class="sensor-strength-icons">${sensorIcons}</dd>` : `<dd>${escapeHtml(value)}</dd>`;
    if (resistance) {
      const amount = Math.max(0, Math.min(100, Number.parseFloat(value) || 0));
      valueMarkup = `<dd class="resistance-value-cell">${renderResistanceMeter(resistance.type, amount, value)}</dd>`;
    }
    return `<div${rowAttributes}><dt>${icon ? `<img class="attribute-icon" src="${icon}" alt="">` : ''}${renderAttributeLabel(displayLabel, help)}</dt>${valueMarkup}</div>`;
  };
  const orderedAttributes = [...attributes].sort((a, b) => {
    const groupOrder = group => {
      const index = attributeGroupOrder.indexOf(groupKey(group));
      return index === -1 ? attributeGroupOrder.length : index;
    };
    return groupOrder(a.group) - groupOrder(b.group);
  });
  const fittingIndex = orderedAttributes.findIndex(({ group }) => groupKey(group) === 'Fitting');
  const jumpDriveIndex = orderedAttributes.findIndex(({ group }) => group === 'Jump Drive Systems');
  if (fittingIndex !== -1 && jumpDriveIndex !== -1) {
    [orderedAttributes[fittingIndex], orderedAttributes[jumpDriveIndex]] =
      [orderedAttributes[jumpDriveIndex], orderedAttributes[fittingIndex]];
  }
  const renderAttributeGroups = groups => groups.map(group => {
    const key = groupKey(group.group);
    const groupClass = key === 'Fitting' ? ' fitting-attribute-group'
      : ['Structure', 'Armor', 'Shield'].includes(key) ? ' bottom-attribute-group' : '';
    const groupIcon = iconByGroup[key];
    const header = group.headerStat;
    const help = header && shipAttributeHelp(group.group, header.label, header.value);
    const headingStat = header ? `<span class="attribute-group-header-stat">${renderAttributeLabel(`${header.label}:`, help)} ${escapeHtml(header.value)}</span>` : '';
    return `<section class="attribute-group${groupClass}"><h4${help ? ' class="has-tooltip"' : ''}>${groupIcon ? `<img class="attribute-group-icon" src="${groupIcon}" alt="">` : ''}<span>${escapeHtml(group.group)}</span>${headingStat}</h4><dl>${group.values.map(row => renderAttribute(row, group.group)).join('')}</dl></section>`;
  }).join('');
  const statGrid = renderAttributeGroups(orderedAttributes);
  return `<div class="attribute-grid">${statGrid}</div>`;
}

function fitShipBonuses(content) {
  const area = content.parentElement;
  const { width, height } = area.getBoundingClientRect();
  if (!width || !height) return;

  // Measure the wrapped text at its normal size first, including any loaded links.
  content.style.removeProperty('font-size');
  content.classList.remove('compact');
  const fits = () => content.getBoundingClientRect().height <= height && content.scrollWidth <= area.clientWidth;
  if (fits()) return;

  // Tighten spacing before reducing the font. Find the largest percentage that fits.
  content.classList.add('compact');
  if (fits()) return;
  let low = 0;
  let high = 100;
  while (high - low > 1) {
    const percent = Math.floor((low + high) / 2);
    content.style.fontSize = percent + '%';
    if (fits()) low = percent;
    else high = percent;
  }
  content.style.fontSize = low + '%';
}

function sizeShipSkinGrid(visuals, { height }) {
  const picker = visuals.querySelector('.ship-skin-options');
  const width = picker.clientWidth;
  const variations = visuals.querySelector('.ship-variations');
  if (variations) height -= variations.offsetHeight + parseFloat(getComputedStyle(visuals).rowGap);
  height -= picker.offsetTop - picker.parentElement.offsetTop;
  const count = picker.childElementCount;
  const gap = parseFloat(getComputedStyle(picker).columnGap);
  // Try each column count to fit whole rows of square buttons above Variations.
  let size = 0;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const pitch = Math.min((width + gap) / columns, (height + gap) / rows);
    size = Math.max(size, Math.floor(pitch - gap));
  }
  picker.style.setProperty('--skin-size', Math.min(size, 48) + 'px');
}

const shipOverlayObserver = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    if (!contentRect.width || !contentRect.height || !target.isConnected) continue;
    if (target.id === 'ship-visuals') sizeShipSkinGrid(target, contentRect);
    else fitShipBonuses(target.firstElementChild);
  }
});

function renderPage(ship, openedAt) {
  const page = ship.page;
  const faction = ship.faction || '';
  const shipClass = shipHullLabel(ship);
  const breadcrumb = renderBreadcrumbs([
    ['Ships', 'catalog', {}],
    ...(faction ? [[faction, 'catalog', { faction }]] : []),
    [shipClass, 'catalog', { faction, shipClass }]
  ], ship.name);
  const price = getShipMarketPrice(ship);
  const priceStat = `<div class="quick-stat" data-ship-market-price="${escapeHtml(ship.id)}" data-price-label="Price">${renderShipPrice(price, 'Price')}</div>`;
  const fitButton = fittingHulls.has(ship.name.toLowerCase())
    ? '<button class="quiet-button" type="button" data-fit-this-ship>Fit Ship</button>' : '';
  if (ship.isPlaceholder) {
    document.getElementById('ship-page').innerHTML = `
      <div class="article-heading"><div>${breadcrumb}<div class="ship-title-block">${factionIcon(ship.faction)}<div class="ship-title-copy"><h2>${escapeHtml(ship.name)}</h2></div></div></div></div>
      <div class="placeholder-card"><p>This ship is referenced here; its page will be added when we gather its details.</p></div>
      ${fitButton}
      ${price ? `<div class="quick-stats">${priceStat}</div>` : ''}`;
    return;
  }
  const bonusSections = renderShipBonusSections(ship);
  const characteristics = page?.characteristics || [];
  const characteristicIcons = characteristics.length ? `<div class="ship-characteristic-icons" role="group" aria-label="Ship characteristics">${characteristics.map(item => { const description = item.description || ''; const label = description ? `${item.name}: ${description}` : item.name; return `<button type="button" class="ship-characteristic" aria-label="${escapeHtml(label)}">${item.image ? `<img src="${escapeHtml(item.image)}" alt="" aria-hidden="true">` : `<span aria-hidden="true">${escapeHtml(item.name)}</span>`}<span class="ship-characteristic-tooltip" role="tooltip"><strong>${escapeHtml(item.name)}</strong>${description ? `<span>${escapeHtml(description)}</span>` : ''}</span></button>`; }).join('')}</div>` : '';
  const savedQuick = visibleShipQuickStats(ship);
  const quick = mergeShipStatRows(savedQuick, [], ['estimated price']);
  const longAxisIndex = quick.findIndex(([label]) => shipStatLabelKey(label) === 'long axis');
  if (longAxisIndex >= 0) {
    const [longAxis] = quick.splice(longAxisIndex, 1);
    quick.push(longAxis);
  } else if (quick.length || price) {
    quick.push(['Long Axis', '—']);
  }
  const quickStatLabels = { 'high slots': 'High', 'medium slots': 'Mid', 'low slots': 'Low', 'long axis': 'Axis' };
  const quickStats = quick.map(([label, value]) => `<div class="quick-stat"><span>${escapeHtml(quickStatLabels[shipStatLabelKey(label)] || label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('') +
    (quick.length || price ? priceStat : '');
  const variations = (page?.variations || []).filter(name => !isRemovedSkinShip({ name }))
    .sort((a, b) => a.localeCompare(b));
  const variationPanel = variations.length ? `<section class="ship-variations"><h3 class="panel-title">Variations</h3><ul>${variations.map(name => {
    const variant = shipsByName.get(name.toLowerCase());
    const label = escapeHtml(name);
    if (!variant) return `<li>${label}</li>`;
    const snapshot = shipSnapshotImage(variant, 'ship-variation-image', variant.image);
    return `<li><button type="button" class="ship-reference" data-reference="${label}" aria-label="${label}">${snapshot || label}</button></li>`;
  }).join('')}</ul></section>` : '';
  const skinOptions = window.eveShipSkins?.[ship.id] ?? [];
  const skinControls = skinOptions.length ? `<div class="ship-skin-options" role="group" aria-label="Preview SKIN">
    <button type="button" data-ship-skin="" aria-pressed="true" aria-label="Default SKIN" title="Default SKIN" disabled>
      <img src="assets/icons/ui/ship-skin-default.webp" alt="" width="16" height="16">
    </button>
    ${skinOptions.map(([id, nameIndex, icon, unavailable]) => {
      const name = window.eveShipSkinNames[nameIndex];
      const image = icon ? localArtwork(`assets/icons/skins/${icon}.png`) : skinFallbackIcon;
      const title = unavailable ? name + ' · Client assets unavailable' : name;
      return `<button type="button" data-ship-skin="${id}" aria-pressed="false" aria-label="${escapeHtml(name)}"
        title="${escapeHtml(title)}" disabled${unavailable ? ' data-skin-unavailable' : ''}>
        <img src="${image}" alt="" width="16" height="16" loading="lazy">
      </button>`;
    }).join('')}
  </div>` : '';
  const hasModel = shipPreviewIds.has(ship.id);
  const modelContent = hasModel ? "Loading 3D view…" : "3D view unavailable";
  const intro = (Array.isArray(page?.intro) ? page.intro : [page?.intro]).filter(Boolean);
  const description = page?.quote || intro.length ? `
    <div class="ship-drawer ship-description-drawer">
      <button class="ship-drawer-toggle" id="ship-description-toggle" type="button" aria-label="Ship description" title="Ship description"
        aria-controls="ship-description" aria-expanded="false"></button>
      <section id="ship-description" aria-labelledby="ship-description-toggle" tabindex="0" inert>
        <header>
          <h3 class="panel-title">${escapeHtml(ship.name)}</h3>
        </header>
        ${page?.quote ? `<blockquote>“${escapeHtml(page.quote)}”${page.quoteBy ? `<cite>— ${escapeHtml(page.quoteBy)}</cite>` : ''}</blockquote>` : ''}
        ${intro.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')}
      </section>
    </div>` : '';
  const tabs = [['overview', 'Overview'], ['attributes', 'Attributes'], ['skills', 'Skills']];
  document.getElementById('ship-page').innerHTML = `
    <div class="ship-page-tabs" role="tablist" aria-label="Ship information">
      ${tabs.map(([key, label], index) => `<button type="button" role="tab" id="ship-tab-${key}" aria-controls="ship-${key}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" data-ship-tab="${key}">${label}</button>`).join('')}
    </div>
    <div class="ship-page-panel" id="ship-overview" role="tabpanel" aria-labelledby="ship-tab-overview" tabindex="0">
    <div class="article-heading ship-page-heading"><div class="ship-heading-details">
      ${breadcrumb}
      <div class="ship-title-block">${factionIcon(ship.faction)}<div class="ship-title-copy"><div class="ship-title-row"><h2>${escapeHtml(ship.name)}</h2>${fitButton}</div></div></div>
    </div>
    </div>
    ${page?.statusNote ? `<div class="ship-status-note">${escapeHtml(page.statusNote)}</div>` : ''}
    <div class="ship-overview ship-overview-model">
      <div class="ship-art"><span class="ship-model-status" role="status">${modelContent}</span>
        ${description}
        <div class="ship-info-overlay">
          ${characteristicIcons ? `<h3 class="panel-title">Ship Characteristics</h3>${characteristicIcons}` : ''}
          ${quickStats ? `<h3 class="panel-title">Quick Stats</h3><div class="quick-stats">${quickStats}</div>` : ''}
          ${bonusSections ? `<h3 class="panel-title">Ship Bonuses</h3><div class="ship-viewport-bonuses">
            <div class="ship-bonus-content" role="group" aria-label="Ship bonuses">${bonusSections}</div>
          </div>` : ''}
        </div>
        ${skinControls || variationPanel ? `<div class="ship-visual-overlay">
          <div class="ship-drawer ship-visual-drawer">
            <button class="ship-drawer-toggle" id="ship-visual-toggle" type="button"
              aria-label="${[skinControls && 'SKINs', variationPanel && 'Variations'].filter(Boolean).join(' and ')}"
              aria-controls="ship-visuals" aria-expanded="false"></button>
            <div id="ship-visuals" inert>
              ${skinControls ? `<section class="ship-skins"><h3 class="panel-title">SKINs</h3>${skinControls}</section>` : ''}
              ${variationPanel}
            </div>
          </div>
        </div>` : ''}
      </div>
    </div>
    </div>
    <div class="ship-page-panel ship-page-panel-content" id="ship-attributes" role="tabpanel" aria-labelledby="ship-tab-attributes" tabindex="0" hidden></div>
    <div class="ship-page-panel ship-page-panel-content" id="ship-skills" role="tabpanel" aria-labelledby="ship-tab-skills" tabindex="0" hidden></div>`;
  const bonusContent = document.querySelector('#ship-page .ship-bonus-content');
  enhanceShipBonusLinks(bonusContent, ship, false, () => fitShipBonuses(bonusContent));
  const attributesPanel = document.getElementById('ship-attributes');
  let attributesPending = false;
  async function openAttributes() {
    if (attributesPending) return;
    attributesPending = true;
    try {
      const loading = loadShipAttributeData(ship.typeId);
      if (loading) {
        attributesPanel.innerHTML = '<p class="subhead" role="status">Loading ship attributes…</p>';
        await loading;
      }
      if (!attributesPanel.isConnected) return;
      attributesPanel.innerHTML = renderShipAttributes(ship);
      attributesPanel.removeEventListener('ship-attributes-open', openAttributes);
    } catch (error) {
      if (!attributesPanel.isConnected) return;
      console.error('Could not display ship attributes for ' + ship.name, error);
      attributesPanel.innerHTML = '<p class="subhead" role="status">Could not display ship attributes.</p>' +
        '<button class="quiet-button" type="button">Retry</button>';
      attributesPanel.querySelector('button').addEventListener('click', openAttributes, { once: true });
    } finally {
      attributesPending = false;
    }
  }
  attributesPanel.addEventListener('ship-attributes-open', openAttributes);
  const skillsPanel = document.getElementById('ship-skills');
  skillsPanel.addEventListener('ship-skills-open', () => renderShipSkillPanel(skillsPanel, ship), { once: true });
  const art = document.querySelector('#ship-page .ship-art');
  const skinPicker = document.querySelector('#ship-page .ship-skin-options');
  const handles = art.querySelectorAll('.ship-drawer-toggle');
  function setDrawerOpen(toggle, open) {
    const panel = document.getElementById(toggle.getAttribute('aria-controls'));
    toggle.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    if (panel.id === 'ship-description') art.querySelector('.ship-info-overlay').inert = open;
    if (!open && shipHoverTrigger && panel.contains(shipHoverTrigger)) hideShipHoverTooltip();
    toggle.focus({ preventScroll: true });
  }
  for (const handle of handles) {
    handle.addEventListener('click', () => setDrawerOpen(handle, handle.getAttribute('aria-expanded') !== 'true'));
  }
  document.getElementById('ship-overview').addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = [...handles].filter(handle => handle.getAttribute('aria-expanded') === 'true');
    const active = open.find(handle => handle.parentElement.contains(event.target)) ?? open[0];
    if (active) {
      event.preventDefault();
      setDrawerOpen(active, false);
    }
  });
  if (bonusContent) shipOverlayObserver.observe(bonusContent.parentElement);
  if (skinPicker) shipOverlayObserver.observe(art.querySelector('#ship-visuals'));
  for (const image of art.querySelectorAll('.ship-variations [data-ship-snapshot]')) {
    void applyShipSnapshot(image, image.dataset.shipSnapshot);
  }
  if (hasModel) void showDefaultShipModel(art, ship, openedAt, false, skinPicker);

}
let shipHoverTooltip;
let shipHoverTrigger;
const shipPreviewSelector = '[data-open], [data-reference], .mastery-ship-table [data-database-ship], .ship-tree-node, .ship-tree-hull-symbol, [data-faction-tooltip]';
function shipSnapshotImage(ship, className, fallback, { lazy = false, defer = false } = {}) {
  const hasModel = shipPreviewIds.has(ship?.id);
  if (!fallback && !hasModel) return '';
  const source = fallback ? ` ${defer ? 'data-snapshot-src' : 'src'}="${escapeHtml(fallback)}"` : '';
  return `<img class="${className}"${hasModel ? ` data-ship-snapshot="${escapeHtml(ship.id)}"` : ''}${source}${defer || !fallback ? ' hidden' : ''}${lazy ? ' loading="lazy"' : ''} alt="">`;
}

function shipPreviewMarkup(ship) {
  const page = ship.page || {};
  const image = ship.image || (ship.isPlaceholder ? '' : `assets/ships/${getFactionFolder(ship.faction)}/${ship.id}.jpg`);
  const characteristics = page.characteristics || [];
  const characteristicStrip = characteristics.length ? `<div class="ship-hover-characteristics">${characteristics.filter(item => item.image).map(item => `<img src="${escapeHtml(item.image)}" alt="" title="${escapeHtml(item.name)}">`).join('')}</div>` : '';
  const bonusList = renderShipBonusSections(ship, true);
  const price = getShipMarketPrice(ship);
  const priceMarkup = price ? `<div class="ship-hover-price" data-ship-market-price="${escapeHtml(ship.id)}">${renderShipPrice(price)}</div>` : '';
  return `<div class="ship-hover-top">${shipSnapshotImage(ship, 'ship-hover-image', image)}<div class="ship-hover-identity"><strong>${escapeHtml(ship.name)}</strong><span>${escapeHtml(shipHullLabel(ship, 'Ship'))}</span>${characteristicStrip}</div>${shipArtEmblem(ship.faction)}</div>${priceMarkup}${bonusList ? `<div data-hover-ship-bonuses>${bonusList}</div>` : ''}`;
}
function showShipHoverTooltip(trigger, ship) {
  const tooltipName = trigger.dataset.factionTooltip || (trigger.closest('.ship-variations') && trigger.dataset.reference);
  const hullTooltip = trigger.matches('.ship-tree-hull-symbol')
    ? trigger.closest('.ship-tree-group').querySelector('.ship-tree-hull-tooltip') : null;
  if (!ship && !tooltipName && !hullTooltip) return;
  if (!shipHoverTooltip) {
    shipHoverTooltip = document.createElement('div');
    shipHoverTooltip.className = 'ship-hover-tooltip';
    shipHoverTooltip.setAttribute('role', 'tooltip');
    shipHoverTooltip.hidden = true;
    document.body.append(shipHoverTooltip);
  }
  shipHoverTrigger = trigger;
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-catalog', Boolean(trigger.closest('#catalog-view')));
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-name', Boolean(tooltipName));
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-hull', Boolean(hullTooltip));
  shipHoverTooltip.setAttribute('role', hullTooltip ? 'group' : 'tooltip');
  if (hullTooltip) shipHoverTooltip.replaceChildren(hullTooltip.content.cloneNode(true));
  else if (tooltipName) shipHoverTooltip.textContent = tooltipName;
  else shipHoverTooltip.innerHTML = shipPreviewMarkup(ship);
  shipHoverTooltip.hidden = false;
  shipHoverTooltip.scrollTop = 0;
  positionShipHoverTooltip(trigger);
  if (ship && !tooltipName && !hullTooltip) {
    enhanceShipBonusLinks(shipHoverTooltip.querySelector('[data-hover-ship-bonuses]'), ship, true, () => {
      if (shipHoverTrigger === trigger && !shipHoverTooltip.hidden) positionShipHoverTooltip(trigger);
    });
  }
  const image = shipHoverTooltip.querySelector('.ship-hover-image[data-ship-snapshot]');
  if (image) void applyShipSnapshot(image, image.dataset.shipSnapshot).then(() => {
    if (image.isConnected && !shipHoverTooltip.hidden) positionShipHoverTooltip(trigger);
  });
}
function positionShipHoverTooltip(trigger) {
  shipHoverTooltip.style.maxHeight = '';
  const anchor = trigger.getBoundingClientRect();
  const gutter = 12;
  if (shipHoverTooltip.classList.contains('ship-hover-tooltip-catalog')) {
    positionCatalogShipTooltip(shipHoverTooltip, anchor, gutter);
    return;
  }
  const tip = shipHoverTooltip.getBoundingClientRect();
  const left = Math.max(gutter, Math.min(anchor.left, window.innerWidth - tip.width - gutter));
  const spaceBelow = window.innerHeight - gutter - anchor.bottom;
  const spaceAbove = anchor.top - gutter;
  const placeAbove = tip.height > spaceBelow && spaceAbove > spaceBelow;
  const availableHeight = Math.max(0, placeAbove ? spaceAbove : spaceBelow);
  const top = placeAbove ? anchor.top - Math.min(tip.height, availableHeight) : anchor.bottom;
  shipHoverTooltip.style.maxHeight = `${availableHeight}px`;
  shipHoverTooltip.style.left = `${left}px`;
  shipHoverTooltip.style.top = `${top}px`;
}
function positionCatalogShipTooltip(tooltip, anchor, gutter) {
  tooltip.style.maxHeight = `${Math.max(0, window.innerHeight - 2 * gutter)}px`;
  const bonuses = tooltip.querySelector('.ship-hover-bonuses');
  if (bonuses) {
    bonuses.style.fontSize = '';
    if (tooltip.scrollHeight > tooltip.clientHeight) bonuses.style.fontSize = 'var(--type-micro)';
  }

  const { width, height } = tooltip.getBoundingClientRect();
  const right = window.innerWidth - gutter - width;
  const bottom = window.innerHeight - gutter - height;
  const below = window.innerHeight - gutter - anchor.bottom;
  const above = anchor.top - gutter;
  let left = anchor.left;
  let top = anchor.bottom;
  if (height > below) {
    if (height <= above) {
      top = anchor.top - height;
    } else {
      const roomRight = window.innerWidth - gutter - anchor.right;
      left = roomRight >= width || roomRight >= anchor.left - gutter ? anchor.right : anchor.left - width;
      top = (anchor.top + anchor.bottom - height) / 2;
    }
  }
  tooltip.style.left = `${Math.max(gutter, Math.min(left, right))}px`;
  tooltip.style.top = `${Math.max(gutter, Math.min(top, bottom))}px`;
}
function hideShipHoverTooltip() {
  if (!shipHoverTooltip) return;
  shipHoverTooltip.hidden = true;
  shipHoverTrigger = null;
}
function getShipFromPreviewTrigger(trigger) {
  const id = trigger.dataset.open ?? trigger.dataset.databaseShip;
  const reference = trigger.dataset.reference;
  return id ? shipsById.get(id) : shipsByName.get((reference || '').toLowerCase());
}
document.addEventListener('mouseover', event => {
  const trigger = event.target.closest(shipPreviewSelector);
  if (!trigger || (event.relatedTarget && trigger.contains(event.relatedTarget))) return;
  if (trigger === shipHoverTrigger) return;
  showShipHoverTooltip(trigger, getShipFromPreviewTrigger(trigger));
});
function handleShipPreviewExit(event) {
  if (!shipHoverTrigger) return;
  const catalog = shipHoverTooltip.classList.contains('ship-hover-tooltip-catalog');
  const withinPreview = target => shipHoverTrigger.contains(target) || (!catalog && shipHoverTooltip.contains(target));
  if (withinPreview(event.target) && !withinPreview(event.relatedTarget)) hideShipHoverTooltip();
}
document.addEventListener('mouseout', handleShipPreviewExit);
document.addEventListener('focusin', event => {
  const trigger = event.target.closest(shipPreviewSelector);
  if (trigger && trigger !== shipHoverTrigger) showShipHoverTooltip(trigger, getShipFromPreviewTrigger(trigger));
});
document.addEventListener('focusout', handleShipPreviewExit);
document.addEventListener('keydown', event => {
  if (!shipHoverTrigger) return;
  if (event.key === 'Tab' && !event.shiftKey && event.target === shipHoverTrigger &&
      shipHoverTooltip.classList.contains('ship-hover-tooltip-hull')) {
    const firstSkill = shipHoverTooltip.querySelector('[data-skill-reference]');
    if (firstSkill) {
      event.preventDefault();
      firstSkill.focus();
      return;
    }
  }
  if (event.key === 'Escape') {
    hideShipHoverTooltip();
    return;
  }
  if (event.target !== shipHoverTrigger || shipHoverTooltip.scrollHeight <= shipHoverTooltip.clientHeight) return;
  const page = shipHoverTooltip.clientHeight;
  const steps = { ArrowUp: -32, ArrowDown: 32, PageUp: -page, PageDown: page };
  if (!Object.hasOwn(steps, event.key)) return;
  event.preventDefault();
  shipHoverTooltip.scrollTop += steps[event.key];
});
window.addEventListener('scroll', event => {
  if (event.target !== shipHoverTooltip) hideShipHoverTooltip();
}, true);
window.addEventListener('wheel', () => {
  if (shipHoverTrigger && shipHoverTooltip.classList.contains('ship-hover-tooltip-catalog')) hideShipHoverTooltip();
}, { capture: true, passive: true });
window.addEventListener('resize', hideShipHoverTooltip);
window.addEventListener('resize', fitPageTitles);
document.fonts.addEventListener('loadingdone', () => {
  fitPageTitles();
  const bonuses = document.querySelector('#ship-overview .ship-bonus-content');
  if (bonuses) fitShipBonuses(bonuses);
  fitSingleLineTitle(databaseContent.querySelector('.last-viewed-copy strong'), true);
});

const lastViewedTitleWidths = new WeakMap();
const lastViewedTitleObserver = new ResizeObserver(entries => {
  for (const { target, contentRect: { width } } of entries) {
    if (!width || lastViewedTitleWidths.get(target) === width) continue;
    lastViewedTitleWidths.set(target, width);
    fitSingleLineTitle(target.querySelector('strong'), true);
  }
});

function fitPageTitles() {
  fitSingleLineTitle(document.querySelector('#page-view:not([hidden]) .ship-title-row > h2'));
}

function fitSingleLineTitle(title, noWrapByDefault = false) {
  if (!title) return;
  const availableWidth = title.parentElement.clientWidth;
  if (!availableWidth) return;

  title.style.fontSize = '';
  title.style.whiteSpace = noWrapByDefault ? '' : 'nowrap';
  if (title.scrollWidth <= availableWidth) return;
  title.style.fontSize = 'var(--type-heading)';
  if (title.scrollWidth <= availableWidth) return;
  title.style.fontSize = 'var(--type-body)';
  if (title.scrollWidth > availableWidth) title.style.whiteSpace = 'normal';
}

function openPage(id, trackHistory = true) {
  const openedAt = performance.now();
  const ship = shipsById.get(id); if (!ship) return;
  setRoute({ type: 'ship', id: ship.id }, trackHistory);
  renderPage(ship, openedAt); activePageId = ship.id; document.getElementById('catalog-view').hidden = true; document.getElementById('page-view').hidden = false;
  fitSingleLineTitle(document.querySelector('#ship-page .ship-title-row > h2'));
  document.title = `EVE Database — ${ship.name}`; window.scrollTo(0, 0);
}
function createNestedSkillDetails() {
  const card = document.createElement('section');
  card.className = 'skill-details';
  card.id = `skill-details-${nextSkillDetailsId++}`;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-labelledby', `${card.id}-title`);
  skillDetailsStack.append(card);
  return card;
}

function setSkillDetailsTrigger(card, trigger) {
  const previous = skillDetailsTriggers.get(card);
  previous?.setAttribute('aria-expanded', 'false');
  if (card !== skillDetails) previous?.removeAttribute('aria-controls');
  if (trigger) {
    skillDetailsTriggers.set(card, trigger);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', card.id);
  } else {
    skillDetailsTriggers.delete(card);
  }
}

function closeSkillDetails(returnFocus = false, card = skillDetails) {
  if (skillDetailsStack.hidden) return;
  const trigger = skillDetailsTriggers.get(card);
  const parent = card.previousElementSibling;
  let current = skillDetailsStack.lastElementChild;
  while (current) {
    const previous = current.previousElementSibling;
    setSkillDetailsTrigger(current);
    if (current === skillDetails) {
      current.hidden = true;
      delete current.dataset.skillName;
      current.replaceChildren();
      skillDetailsStack.hidden = true;
      delete skillDetailsStack.dataset.corner;
    } else {
      current.remove();
    }
    if (current === card) break;
    current = previous;
  }
  if (returnFocus) {
    trigger?.focus({ preventScroll: card === skillDetails });
    if (parent && document.activeElement !== trigger) parent.querySelector('h3').focus();
  }
}

function captureSkillDetails(content) {
  if (skillDetailsStack.hidden) return undefined;
  let openerContainer = content;
  const cards = [...skillDetailsStack.children].map(card => {
    const details = {
      name: card.dataset.skillName,
      tab: card.querySelector('[aria-selected="true"]').dataset.skillTab,
      scrollTop: card.scrollTop,
      triggerIndex: [...openerContainer.querySelectorAll('[data-skill-reference]')].indexOf(skillDetailsTriggers.get(card))
    };
    openerContainer = card;
    return details;
  });
  return { cards, corner: skillDetailsStack.dataset.corner, scrollTop: skillDetailsStack.scrollTop };
}

function restoreSkillDetails(content, snapshot) {
  skillDetailsStack.dataset.corner = snapshot.corner;
  let openerContainer = content;
  for (const [index, { name, tab, triggerIndex }] of snapshot.cards.entries()) {
    const card = index === 0 ? skillDetails : createNestedSkillDetails();
    renderSkillDetails(card, name);
    setSkillDetailsTrigger(card, openerContainer.querySelectorAll('[data-skill-reference]')[triggerIndex]);
    selectSkillTab(card.querySelector(`[data-skill-tab="${tab}"]`));
    openerContainer = card;
  }
  for (const [index, card] of [...skillDetailsStack.children].entries()) {
    card.scrollTop = snapshot.cards[index].scrollTop;
  }
  skillDetailsStack.scrollTop = snapshot.scrollTop;
}

function positionSkillDetails(trigger) {
  skillDetailsStack.dataset.corner = 'right';
  const card = skillDetails.getBoundingClientRect();
  const button = trigger.getBoundingClientRect();
  if (button.bottom <= card.top || button.top >= card.bottom) return;

  const viewportWidth = document.documentElement.clientWidth;
  const overlap = (left, right) => Math.max(0, Math.min(button.right, right) - Math.max(button.left, left));
  const rightOverlap = overlap(card.left, card.right);
  const leftOverlap = overlap(viewportWidth - card.right, viewportWidth - card.left);
  if (leftOverlap < rightOverlap) skillDetailsStack.dataset.corner = 'left';
}

let skillUsageIndex;
function buildSkillUsageIndex() {
  const usages = new Map();
  function usageFor(name) {
    const key = name.toLowerCase();
    if (!usages.has(key)) usages.set(key, { dependentSkills: new Map(), certificates: new Map() });
    return usages.get(key);
  }
  for (const skill of getSkillCatalogue().skills) {
    for (const requirement of skill.requirements ?? []) {
      const { name, rank } = parseSkillRequirement(requirement);
      if (!rank) continue;
      const { dependentSkills } = usageFor(name);
      dependentSkills.set(skill.name, Math.max(dependentSkills.get(skill.name) ?? 0, rank));
    }
  }
  function record(certificate, tier, skills) {
    for (const requirement of skills) {
      const { name, rank } = parseSkillRequirement(requirement);
      if (!rank) continue;
      const { certificates } = usageFor(name);
      if (!certificates.has(certificate)) certificates.set(certificate, new Map());
      const tiers = certificates.get(certificate);
      if (!tiers.has(tier)) tiers.set(tier, new Set());
      tiers.get(tier).add(rank);
    }
  }
  for (const [certificate, tiers] of Object.entries(skillCertificates)) {
    for (const [tier, skills] of Object.entries(tiers)) record(certificate, tier, skills);
  }
  for (const [certificate, { tiers }] of collectMasteries()) {
    for (const [tier, variants] of tiers) {
      for (const { skills } of variants.values()) record(certificate, tier, skills);
    }
  }
  return usages;
}

function renderSkillRequiredFor(skillName) {
  skillUsageIndex ??= buildSkillUsageIndex();
  const usage = skillUsageIndex.get(skillName.toLowerCase());
  if (!usage) return '<p class="subhead">No related skills or mastery certificates are listed.</p>';
  const { certificates } = usage;
  const learnedRank = readLearnedSkillRank(skillName);
  const dependentSkills = [...usage.dependentSkills].map(([skill, requiredRank]) => {
    const name = escapeHtml(skill);
    return `<li><button class="ship-reference" type="button" data-skill-reference="${name}" ${nestedSkillTriggerAttributes}>${name}</button>
      <span role="img" aria-label="Requires level ${masteryLevels[requiredRank - 1]}">${renderSkillDiodes(requiredRank, learnedRank)}</span></li>`;
  });
  const certificateRows = [...certificates].sort(([a], [b]) => a.localeCompare(b)).map(([certificate, tiers]) => {
    const levels = masteryLevels.filter(tier => tiers.has(tier)).map(tier => {
      const ranks = [...tiers.get(tier)].sort((a, b) => a - b);
      const blocks = ranks.map(rank => `<span role="img" aria-label="Requires level ${masteryLevels[rank - 1]}">${renderSkillDiodes(rank, learnedRank)}</span>`).join(' or ');
      return `<span class="skill-detail-tier"><span role="img" aria-label="Tier ${tier}">${renderCertificateBadge(tier)}</span><span class="skill-detail-tier-blocks">${blocks}</span></span>`;
    }).join('');
    return `<li class="skill-detail-certificate"><strong>${escapeHtml(certificate)}</strong><span class="skill-detail-tiers">${levels}</span></li>`;
  }).join('');
  return `${dependentSkills.length ? `<h4>Skills</h4><ul class="skill-detail-related">${dependentSkills.join('')}</ul>` : ''}
    ${certificateRows ? `<h4>Mastery certificates</h4><ul class="skill-detail-related">${certificateRows}</ul>` : ''}`;
}

function expandRequirementBranches(skills) {
  return skills.flatMap(requirement => {
    const label = typeof requirement === 'string' ? requirement : requirement.name;
    const { name } = parseSkillRequirement(label);
    return [{ name: label, level: 0 }, ...expandSkillPrerequisites(getSkillCatalogue().byName.get(name), 1)];
  });
}

function expandSkillPrerequisites(skill, level = 0, ancestors = new Set()) {
  if (!skill || ancestors.has(skill.name)) return [];
  const branch = new Set([...ancestors, skill.name]);
  return (skill.requirements || []).flatMap(requirement => {
    const label = typeof requirement === 'string' ? requirement : requirement.name;
    const { name } = parseSkillRequirement(label);
    if (branch.has(name)) return [];
    return [{ name: label, level }, ...expandSkillPrerequisites(getSkillCatalogue().byName.get(name), level + 1, branch)];
  });
}

function renderSkillDetails(card, skillName) {
  const { byName, categories } = getSkillCatalogue();
  const skill = byName.get(skillName);
  const category = categories.get(skill?.category);
  const learnedRank = readLearnedSkillRank(skillName);
  const escapedName = escapeHtml(skillName);
  const progress = activeCharacterRanks
    ? `<div class="skill-progress">${renderSkillDiodes(masteryLevels.length, learnedRank)} <span>${skillCatalogueLevel(learnedRank)}</span></div>`
    : renderConnectCharacterButton();
  const tabs = [
    ['description', 'Description', (skill?.description
      ? `<p class="skill-detail-description">${escapeHtml(skill.description)}</p>`
      : '<p class="subhead">No description is listed for this skill.</p>') +
      `<section class="skill-time-section" aria-label="Training Time">${renderSkillLevelTimes(skillName)}</section>`],
    ['attributes', 'Attributes', () => skill?.attributes?.length
      ? `<dl class="skill-detail-attributes">${skill.attributes.map(([label, value]) => {
        const attribute = String(value).trim().toLowerCase();
        let filename = skillAttributeIcons.get(label.toLowerCase());
        if (/^(primary|secondary) attribute$/i.test(label) && skillTrainingAttributes.has(attribute)) {
          filename = `attribute_${attribute}.png`;
        }
        const icon = filename ? `<img src="${localArtwork(`assets/icons/attributes/${filename}`)}" alt="" width="18" height="18">` : '';
        return `<div><dt>${icon}${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
      }).join('')}</dl>`
      : '<p class="subhead">No attributes are listed for this skill.</p>'],
    ['requirements', 'Requirements', () => {
      const prerequisites = expandSkillPrerequisites(skill);
      return prerequisites.length
        ? renderShipSkillList(prerequisites, {
          triggerAttributes: nestedSkillTriggerAttributes,
          collapsiblePrerequisites: true
        }).markup
        : '<p class="subhead">No prerequisites are listed for this skill.</p>';
    }],
    ['required-for', 'Required For', () => renderSkillRequiredFor(skillName)]
  ];

  card.dataset.skillName = skillName;
  card.innerHTML = `
    ${renderBreadcrumbs([['Skill List', 'skill-list']], skillName)}
    <header class="skill-details-header">
      <img class="skill-details-icon" src="${localArtwork(`${characteristicIconFolder}characteristic_skillbook_not_learned.png`)}" alt="">
      <div class="skill-details-heading">
        <h3 id="${card.id}-title" tabindex="-1">${escapedName}</h3>
        ${category ? `<span>${escapeHtml(category.name)}</span>` : ''}
      </div>
      <button class="skill-details-close" data-close-skill-details type="button" aria-label="Close skill details" title="Close">×</button>
    </header>
    <div class="skill-details-actions">
      ${progress}
      ${activeCharacterRanks && learnedRank < masteryLevels.length && trainingSkillsByName.has(skillName.toLowerCase()) ? `
        <div class="skill-plan-controls">
          <select aria-label="Target level" data-training-target>${masteryLevels.slice(learnedRank).map((label, index) =>
            `<option value="${learnedRank + index + 1}">Level ${label}</option>`).join('')}</select>
          <button class="quiet-button" type="button" data-plan-this-skill>Add to Plan</button>
        </div>` : ''}
    </div>
    <div class="skills-tab-view">
      <div class="skill-details-tabs" role="tablist" aria-label="Skill information">
        ${tabs.map(([key, label], index) => `
          <button class="skill-details-tab" id="${card.id}-tab-${key}" type="button" role="tab" data-skill-tab="${key}"
            aria-controls="${card.id}-panel-${key}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}">${label}</button>
        `).join('')}
      </div>
      ${tabs.map(([key, , content], index) => `
        <div class="skills-tab-panel skill-detail-panel" id="${card.id}-panel-${key}" role="tabpanel" data-skill-panel="${key}"
          aria-labelledby="${card.id}-tab-${key}" tabindex="0"${index ? ' hidden' : ''}>${index ? '' : content}</div>
      `).join('')}
    </div>`;
  for (const [key, , render] of tabs.slice(1)) {
    const panel = card.querySelector(`[data-skill-panel="${key}"]`);
    panel.addEventListener('skill-panel-open', () => { panel.innerHTML = render(); }, { once: true });
  }
  skillDetailsStack.hidden = false;
  card.hidden = false;
  card.scrollTop = 0;
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-skill-reference]');
  if (!trigger) {
    if (!event.composedPath().includes(skillDetailsStack)) closeSkillDetails();
    return;
  }
  const reference = trigger.dataset.skillReference.trim();
  const opener = shipHoverTooltip?.contains(trigger) ? shipHoverTrigger ?? trigger : trigger;
  const skill = trainingSkillsByName.get(reference.toLowerCase());
  const skillName = skill?.name || reference;
  const source = trigger.closest('.skill-details');
  const existingCard = source ? source.nextElementSibling : skillDetails;
  if (existingCard && skillDetailsTriggers.get(existingCard) === trigger) {
    closeSkillDetails(true, existingCard);
    return;
  }
  if (source && !existingCard && skillDetailsStack.childElementCount >= maxSkillDetailsCards) return;
  hideShipHoverTooltip();
  if (existingCard) closeSkillDetails(false, existingCard);
  const card = source ? createNestedSkillDetails() : skillDetails;
  renderSkillDetails(card, skillName);
  setSkillDetailsTrigger(card, opener);
  if (!source) positionSkillDetails(opener);
  rememberLastViewed({ type: 'skill', name: skillName });
  const heading = card.querySelector('h3');
  heading.focus({ preventScroll: true });
  if (source) skillDetailsStack.scrollTop = skillDetailsStack.clientHeight - skillDetailsStack.scrollHeight;
});

function showCatalog(trackHistory = true, filters, position) {
  setRoute({ type: 'catalog' }, trackHistory);
  document.getElementById('page-view').hidden = true; document.getElementById('catalog-view').hidden = false;
  document.title = 'EVE Database — Ship Database';
  window.scrollTo(0, 0);
  const status = document.getElementById('ship-catalog-status');
  warmShipPreviewEngine(document.getElementById('catalog-view'));
  if (typeof renderCatalog === 'function') {
    status.hidden = true;
    renderCatalog(Boolean(filters), filters, position);
    return;
  }
  const route = currentRoute;
  status.hidden = false;
  status.textContent = 'Loading Ships…';
  void loadShipsDirectoryFeature().then(() => {
    if (currentRoute !== route) return;
    status.hidden = true;
    renderCatalog(Boolean(filters), filters, position);
  }).catch(error => {
    console.error('Ships directory failed to open', error);
    if (currentRoute !== route) return;
    status.innerHTML = 'Ships could not start. <button type="button" class="quiet-button">Retry</button>';
    status.querySelector('button').addEventListener('click', () => showCatalog(false, filters));
  });
}

function visibleShipQuickStats(ship) {
  const page = ship?.page;
  const quick = page?.statsFromInGameScreenshot || page?.statsFromSde ? page.quick ?? [] : [];
  const meters = window.eveClientShipLongAxisMeters?.[ship?.typeId];
  if (!meters) return quick;
  const current = quick.find(([label]) => shipStatLabelKey(label) === 'long axis');
  const currentValue = String(current?.[1] ?? '').trim();
  if (currentValue && currentValue !== '—') return quick;
  const value = meters >= 1000 ? `${Math.trunc(meters / 1000)} km` : `${meters} m`;
  return mergeShipStatRows([['Long Axis', value]], quick);
}

document.getElementById('back-button').addEventListener('click', navigateBack);
function selectSkillTab(skillTab) {
  const view = skillTab.closest('.skills-tab-view');
  const selectedKey = skillTab.dataset.skillTab;
  view.querySelectorAll('[data-skill-tab]').forEach(tab => {
    const selected = tab === skillTab;
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  view.querySelectorAll('[data-skill-panel]').forEach(panel => {
    panel.hidden = panel.dataset.skillPanel !== selectedKey;
    if (!panel.hidden) panel.dispatchEvent(new Event('skill-panel-open'));
  });
  view.querySelectorAll('[data-mastery-plan-for]').forEach(action => {
    action.hidden = action.dataset.masteryPlanFor !== selectedKey;
  });
  const missingOnly = view.querySelector('#ship-mastery-missing-only');
  if (missingOnly) missingOnly.disabled = !view.querySelector('[data-mastery-plan-for]:not([hidden])');
}

function setSkillBranchExpanded(toggle, expanded) {
  const prerequisites = toggle.closest('.skill-prerequisite-branch').querySelector(':scope > [data-parent-skill-depth]');
  if (!prerequisites) return;
  prerequisites.hidden = !expanded;
  toggle.setAttribute('aria-expanded', String(expanded));
}

function updateMasteryBranchToggle(button, branches) {
  const label = branches.some(branch => branch.getAttribute('aria-expanded') === 'true')
    ? 'Collapse All Groups' : 'Expand All Groups';
  button.title = label;
  button.setAttribute('aria-label', label);
}

function toggleSkillBranch(event) {
  const branchToggle = event.target.closest('[data-skill-branch-toggle]');
  if (!branchToggle) return false;
  setSkillBranchExpanded(branchToggle, branchToggle.getAttribute('aria-expanded') !== 'true');
  const section = branchToggle.closest('.certificate-single-tier, .catalogue-requirements') ??
    branchToggle.closest('.mastery-certificate, .certificate-skill-tree');
  const sectionToggle = section?.querySelector('[data-toggle-mastery-branches]');
  if (sectionToggle) updateMasteryBranchToggle(sectionToggle, [...section.querySelectorAll('[data-skill-branch-toggle]')]);
  return true;
}

skillDetailsStack.addEventListener('click', event => {
  if (toggleSkillBranch(event)) return;
  const parent = event.target.closest('.breadcrumbs [data-database-view]');
  if (parent) {
    if (parent.dataset.databaseView === currentRoute?.view) closeSkillDetails(true);
    else handleDatabaseNavigation(event);
    return;
  }
  const plan = event.target.closest('[data-plan-this-skill]');
  if (plan) {
    const card = plan.closest('.skill-details');
    addSkillToTrainingPlan(card.dataset.skillName, Number(card.querySelector('[data-training-target]').value));
    return;
  }
  const close = event.target.closest('[data-close-skill-details]');
  if (close) closeSkillDetails(true, close.closest('.skill-details'));
  const tab = event.target.closest('[data-skill-tab]');
  if (tab) selectSkillTab(tab);
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || skillDetailsStack.hidden || event.defaultPrevented) return;
  closeSkillDetails(skillDetailsStack.contains(event.target), skillDetailsStack.lastElementChild);
});

skillDetailsStack.addEventListener('keydown', event => {
  const tab = event.target.closest('[data-skill-tab]');
  if (!tab) return;
  const tabs = [...tab.parentElement.querySelectorAll('[data-skill-tab]')];
  const index = tabs.indexOf(tab);
  const target = {
    ArrowLeft: (index + tabs.length - 1) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  selectSkillTab(tabs[target]);
  tabs[target].focus();
});

function selectInformationTab(activeTab) {
  if (activeTab.matches('[data-module-tab], [data-item-tab]')) currentRoute.moduleTab = activeTab.id;
  for (const tab of activeTab.parentElement.querySelectorAll('[role="tab"]')) {
    const selected = tab === activeTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.hidden = !selected;
    if (selected && (tab.id === 'module-tab-industry' || tab.id === 'item-tab-industry')) {
      panel.dispatchEvent(new Event('catalogue-industry-open'));
    } else if (selected && tab.id === 'ship-tab-attributes') {
      panel.dispatchEvent(new Event('ship-attributes-open'));
    } else if (selected && tab.id === 'ship-tab-skills') {
      panel.dispatchEvent(new Event('ship-skills-open'));
    }
  }
}

const shipPage = document.getElementById('ship-page');
function restoreShipAttributeTooltip(event) {
  const anchor = event.target.closest('.has-tooltip[data-tooltip-dismissed]');
  if (anchor && !anchor.contains(event.relatedTarget)) delete anchor.dataset.tooltipDismissed;
}
shipPage.addEventListener('pointerover', restoreShipAttributeTooltip);
shipPage.addEventListener('focusin', restoreShipAttributeTooltip);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || !skillDetailsStack.hidden || !shipPage.getClientRects().length) return;
  for (const tooltip of shipPage.querySelectorAll('.row-tooltip')) {
    if (!tooltip.checkVisibility({ visibilityProperty: true })) continue;
    tooltip.closest('.has-tooltip').dataset.tooltipDismissed = '';
    event.preventDefault();
  }
});

function toggleRequirementSection(event) {
  const sectionToggle = event.target.closest('[data-toggle-mastery-branches]');
  if (!sectionToggle) return false;
  event.preventDefault();
  const section = sectionToggle.closest('.mastery-certificate, .certificate-skill-tree, .certificate-single-tier, .catalogue-requirements');
  const branches = [...section.querySelectorAll('[data-skill-branch-toggle]')];
  const expand = branches.every(branch => branch.getAttribute('aria-expanded') === 'false');
  if (section.matches('details')) section.open = true;
  for (const branch of branches) {
    setSkillBranchExpanded(branch, expand && branch.dataset.branchDepth === '0');
  }
  updateMasteryBranchToggle(sectionToggle, branches);
  return true;
}

shipPage.addEventListener('click', async event => {
  const bonusLink = event.target.closest('[data-ship-bonus-link]');
  if (bonusLink) {
    const id = Number(bonusLink.dataset.shipBonusLink);
    const text = bonusLink.textContent.trim().toLowerCase();
    const ship = shipsByTypeId.get(id);
    if (ship) {
      openPage(ship.id);
      return;
    }
    const moduleName = catalogueModuleName(id);
    if (moduleName) {
      const names = [moduleName];
      if (id === 20280) {
        for (const [name] of evePlanningData.modules) {
          if (name !== moduleName && /\bSiege Module\b/i.test(name)) names.push(name);
        }
      }
      showDatabase('module-list', true, moduleName, undefined, { text, names });
      return;
    }
    const source = currentRoute;
    let item;
    try {
      item = await findCatalogueDirectoryEntry(id);
    } catch {
      if (source === currentRoute) showToast('Could not load the linked item.');
      return;
    }
    if (source !== currentRoute) return;
    if (item && !item[4]) {
      showDatabase('item-list', true, id, undefined, { text, ids: [id] });
    } else {
      showToast('This game entry is unavailable in the app.');
    }
    return;
  }
  if (toggleRequirementSection(event)) return;
  if (toggleSkillBranch(event)) return;
  const shipTab = event.target.closest('[data-ship-tab]');
  if (shipTab) {
    selectInformationTab(shipTab);
    return;
  }
  if (handleMasteryPlanning(event)) return;
  const fit = event.target.closest('[data-fit-this-ship]');
  const plan = event.target.closest('[data-plan-flight-skills]');
  if (fit || plan) {
    const ship = shipsById.get(activePageId);
    if (ship && fit) openFittingForShip(ship);
    if (ship && plan) planShipRequirements(ship);
    return;
  }
  const skillTab = event.target.closest('[data-skill-tab]');
  if (skillTab) selectSkillTab(skillTab);
  const reference = event.target.closest('[data-reference]')?.dataset.reference;
  if (reference) {
    const ship = shipsByName.get(reference.toLowerCase());
    if (ship) openPage(ship.id);
  }
});
function navigateInformationTabs(event) {
  const tabs = [...event.target.parentElement.querySelectorAll('[role="tab"]')];
  const index = tabs.indexOf(event.target);
  const next = {
    ArrowLeft: (index + tabs.length - 1) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabs[next].focus();
  selectInformationTab(tabs[next]);
}
shipPage.addEventListener('keydown', event => {
  if (event.target.matches('[data-ship-tab]')) navigateInformationTabs(event);
});
let activePageId = null;
const linkedSolarSystem = /^#solar-system=(\d{1,8})$/.exec(location.hash);
if (linkedSolarSystem) showDatabase('combat-map', false, {
  solarSystemId: Number(linkedSolarSystem[1])
});
else showDatabase('home', false);
startCharacterProfiles();
const localBrowserSettings = location.origin === 'http://127.0.0.1:47654' ? {
  getVersion: () => requestBrowserSetting('app-version'),
  getVersionStatus: () => requestBrowserSetting('app-version-status'),
  checkForUpdates: () => window.open('https://github.com/DavidKDean/eve-database/releases/latest', '_blank', 'noopener,noreferrer'),
  openModelPacks: () => requestBrowserSetting('open-model-packs'),
  modelPacksLocation: () => requestBrowserSetting('model-packs-location'),
  moveModelPacks: () => requestLocalBrowserApi('move-model-packs'),
  checkModelPacks: () => requestBrowserSetting('check-model-packs'),
  installModelPacks: token => requestBrowserSetting('install-model-packs', token),
  modelPacksProgress: () => requestBrowserSetting('model-packs-progress')
} : undefined;
const appSettingsActions = window.eveDesktop ?? localBrowserSettings;
async function requestBrowserSetting(action, value = null) {
  const result = await requestLocalBrowserApi(action, value);
  if (result.error) throw new Error(result.error);
  return result.data;
}
if (appSettingsActions?.modelPacksLocation && appSettingsActions?.moveModelPacks) {
  const settings = document.getElementById('model-packs-settings');
  const label = document.getElementById('model-packs-location');
  const button = document.getElementById('move-model-packs');
  const install = document.getElementById('install-model-packs');
  const check = document.getElementById('check-model-packs');
  let packToken;
  const progress = document.getElementById('model-packs-progress');
  const status = document.getElementById('model-packs-install-status');
  const transfer = document.getElementById('model-packs-transfer');
  void appSettingsActions.modelPacksLocation().then(directory => {
    label.textContent = directory;
    settings.hidden = false;
  }).catch(() => {});
  button.addEventListener('click', async () => {
    check.disabled = button.disabled = install.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = 'Moving model pack…';
    try {
      const result = await appSettingsActions.moveModelPacks();
      if (result.error) showToast(result.error);
      else if (result.data) {
        label.textContent = result.data;
        status.hidden = install.hidden = true;
        packToken = undefined;
        showToast('Model packs moved.');
      }
    } catch {
      showToast('Could not move the model packs.');
    } finally {
      button.textContent = originalLabel;
      check.disabled = button.disabled = install.disabled = false;
    }
  });
  if (appSettingsActions.checkModelPacks && appSettingsActions.installModelPacks && appSettingsActions.modelPacksProgress) {
    function formatPackBytes(bytes) {
      if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
      if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
      if (bytes >= 1000) return `${(bytes / 1000).toFixed(1)} KB`;
      return `${bytes} B`;
    }

    function showPackProgress(result) {
      if (!result) return;
      check.hidden = false;
      if (result.phase === 'installed' || result.phase === 'current' || result.fresh === false) {
        check.textContent = 'Update model pack';
      } else if (result.fresh) {
        check.textContent = 'Install model pack';
      }
      packToken = result.token;
      install.hidden = result.phase !== 'available';
      install.disabled = check.disabled = button.disabled = Boolean(result.running);
      progress.hidden = !result.running;
      status.hidden = result.phase === 'idle';
      transfer.hidden = !result.running || result.phase === 'checking';
      if (result.running) {
        if (result.phase === 'checking') {
          if (result.count) {
            progress.value = Math.floor(result.checked * 100 / result.count);
            status.textContent = `Checking installed files · ${result.checked.toLocaleString()} of ${result.count.toLocaleString()}`;
          } else {
            progress.removeAttribute('value');
            status.textContent = 'Checking model packs…';
          }
          setTimeout(() => void refreshPackProgress(), 800);
          return;
        }
        progress.value = Math.floor(result.bytes * 100 / result.totalBytes);
        const phase = {
          downloading: 'Downloading',
          extracting: 'Verifying and extracting'
        }[result.phase];
        const message = result.pack ? `${phase} · Pack ${result.pack} of ${result.packs}` : phase;
        if (status.textContent !== message) status.textContent = message;
        const details = [`${progress.value}% · ${formatPackBytes(result.bytes)} of ${formatPackBytes(result.totalBytes)}`];
        if (result.phase === 'downloading' && result.bytesPerSecond > 0) {
          const minutes = Math.ceil((result.totalBytes - result.bytes) / result.bytesPerSecond / 60);
          details.push(`${formatPackBytes(result.bytesPerSecond)}/s`);
          if (minutes > 0) {
            const time = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
            details.push(`About ${time} of downloading left`);
          }
        }
        transfer.textContent = details.join(' · ');
        setTimeout(() => void refreshPackProgress(), 800);
      } else {
        const size = formatPackBytes(result.totalBytes);
        if (result.phase === 'available' || result.phase === 'unavailable') {
          status.textContent = `Model packs v${result.version} · ${result.files.toLocaleString()} ${result.files === 1 ? 'file' : 'files'} · Download size ${size}`;
        } else if (result.phase === 'current') {
          status.textContent = `Model packs v${result.version} · All files verified. Nothing to download.`;
        } else {
          status.textContent = result.error ?? (result.phase === 'installed' ? 'Model packs installed.' : '');
        }
        if (result.warning) status.textContent += ' ' + result.warning;
      }
    }
    async function refreshPackProgress() {
      try {
        showPackProgress(await appSettingsActions.modelPacksProgress());
      } catch {
        if (install.disabled) setTimeout(() => void refreshPackProgress(), 2000);
      }
    }
    void refreshPackProgress();
    async function performPackAction(action) {
      install.disabled = check.disabled = button.disabled = true;
      try {
        showPackProgress(await action());
      } catch {
        install.disabled = check.disabled = button.disabled = false;
        showToast('Could not start the model pack operation.');
      }
    }
    check.addEventListener('click', () => performPackAction(appSettingsActions.checkModelPacks));
    install.addEventListener('click', () => performPackAction(() => appSettingsActions.installModelPacks(packToken)));
  }
}
if (appSettingsActions?.getVersion) {
  const dialog = document.getElementById('character-profiles');
  const label = document.getElementById('app-version');
  let nextCheck = 0;
  let checking = false;
  async function refreshVersionStatus(force = false) {
    if (checking || (!force && Date.now() < nextCheck)) return;
    checking = true;
    try {
      const version = await appSettingsActions.getVersion();
      if (!version) return;
      label.textContent = `Version ${version}`;
      label.hidden = false;
      delete label.dataset.state;
      label.title = 'Checking for app updates…';
      const result = await appSettingsActions.getVersionStatus?.();
      if (!result) throw new Error('Version check unavailable');
      label.dataset.state = result.outdated ? 'outdated' : 'current';
      label.title = result.outdated ? `Version ${result.latest} is available` : `Up to date · Latest release ${result.latest}`;
      nextCheck = Date.now() + 15 * 60_000;
    } catch {
      delete label.dataset.state;
      label.title = 'Could not verify the latest app version.';
      nextCheck = Date.now() + 60_000;
    } finally {
      checking = false;
      label.setAttribute('aria-label', `${label.textContent} · ${label.title}`);
    }
  }
  dialog.addEventListener('toggle', () => {
    if (dialog.open) void refreshVersionStatus();
  });
  document.getElementById('check-app-updates').addEventListener('click', () => void refreshVersionStatus(true));
}
for (const [id, action] of [
  ['check-app-updates', appSettingsActions?.checkForUpdates],
  ['open-model-packs', appSettingsActions?.openModelPacks]
]) {
  if (!action) continue;
  const button = document.getElementById(id);
  button.hidden = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await action();
    } catch {
      showToast('Could not complete the desktop action.');
    } finally {
      button.disabled = false;
    }
  });
}
startShipMarketPriceUpdates(updateShipMarketPriceDisplay);

