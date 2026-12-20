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
const specificShipTreeGroups = new Set([9, 17, 21, 25, 41, 44, 47, 2101, 2102, 2108, 2110, 2111, 2112]);
const shipTreeHullLabels = new Map(Object.values(eveShipTreeFactions).flatMap(({ nodes }) =>
  nodes.flatMap(node => {
    const groupId = node[3];
    if (!specificShipTreeGroups.has(groupId)) return [];
    const label = groupId === 21 ? 'Logistics Cruiser' : eveShipTreeGroups[groupId];
    return (node[7] ?? []).map(([typeId]) => [typeId, label]);
  })
));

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
  if (window.eveShipAttributeShards?.[index]) return;
  if (!shipAttributeLoaders.has(index)) {
    const error = 'Could not load ship attributes.';
    shipAttributeLoaders.set(index, createCatalogueLoader(`data/ship-attributes/${index}.js`, () => {
      if (!window.eveShipAttributeShards[index]) throw new Error(error);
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
    page.quick = mergeShipStatRows(existing.statsFromInGameScreenshot ? existing.quick || [] :
      (existing.quick || []).filter(([label]) => /^long axis$/i.test(label)), generated.quick);
    Object.defineProperty(page, 'attributes', {
      enumerable: true,
      configurable: true,
      get() {
        const authoredGroups = existing.statsFromInGameScreenshot ? existing.attributes || [] : [];
        let value = generated.attributes ?? window.readSdeShipAttributes(ship.typeId);
        if (!value) return authoredGroups;
        if (authoredGroups.length) {
          const generatedGroups = new Map(value.map(group => [group.group, group]));
          value = authoredGroups.map(group => {
            const fallback = generatedGroups.get(group.group);
            generatedGroups.delete(group.group);
            return fallback ? { ...fallback, ...group, values: mergeShipStatRows(group.values || [], fallback.values) } : group;
          }).concat([...generatedGroups.values()]);
        }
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
const list = document.getElementById('ship-list');
const empty = document.getElementById('empty-state');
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
  ['Combat Map', 'combat-map']];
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
let selectedSkillCategory;

let shipMasteryIndex;
function collectMasteries() {
  if (shipMasteryIndex) return shipMasteryIndex;
  const masteries = new Map();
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

        const skills = (group.skills || []).map(skill => typeof skill === 'string' ? skill : skill.name);
        if (!skills.length) continue;
        if (!tiers.has(tier)) tiers.set(tier, new Map());
        const variants = tiers.get(tier);
        const signature = JSON.stringify([...skills].sort());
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

function renderMasteryTierRequirements(tiers, tier, showSectionToggle = true, options) {
  const variants = [...(tiers.get(tier)?.values() || [])];
  if (!variants.length) return '<span class="certificate-level-empty" aria-label="No ship data yet">—</span>';
  const renderRequirements = ({ skills }) => renderMasteryRequirements(skills, showSectionToggle, options);
  if (variants.length === 1) return renderRequirements(variants[0]);
  return `<strong>Needs Verification</strong>${variants.map(variant =>
    `<p>${escapeHtml([...variant.ships].sort().join(', '))}</p>${renderRequirements(variant)}`
  ).join('')}`;
}

function renderMasteryTierControls(tiers, tier) {
  const variants = [...(tiers.get(tier)?.values() || [])];
  if (!variants.length) return '';
  const plans = variants.map(({ skills, ships }) => renderPlanMissingMasteryButton(skills,
    variants.length > 1 ? `Plan Missing Skills · ${[...ships].sort().join(', ')}` : undefined
  )).join('');
  const hasBranches = variants.some(({ skills }) => skills.some(skill =>
    getSkillCatalogue().byName.get(parseSkillRequirement(skill).name)?.requirements?.length));
  const showMissingFilter = !activeCharacterRanks || Boolean(plans);
  if (!hasBranches && !showMissingFilter) return '<div class="certificate-tier-controls" aria-hidden="true"></div>';
  return `<div class="certificate-tier-controls">
    <div class="certificate-tier-leading">
    ${hasBranches ? renderRequirementSectionToggle(true) : ''}
    ${showMissingFilter ? `<label class="mastery-missing-toggle">
      <input type="checkbox" data-mastery-missing-only${activeCharacterRanks ? '' : ' disabled aria-describedby="mastery-missing-hint"'}>
      <span>Show Missing Skills</span>
    </label>` : ''}
    </div>
    ${plans ? `<div class="certificate-tier-plans">${plans}</div>` : ''}
  </div>`;
}

function renderMasteryDatabaseTable(name, tiers) {
  return `<div class="certificate-table-wrap"><table class="certificate-table" aria-label="${escapeHtml(name)} requirements">
    <thead><tr>${masteryLevels.map(tier => `<th scope="col" aria-label="Level ${tier}"><span class="mastery-level-heading">${renderCertificateBadge(tier)}</span></th>`).join('')}</tr></thead>
    <tbody><tr>${masteryLevels.map(tier => `<td><div class="certificate-compare-skills" tabindex="0" role="region" aria-label="Tier ${tier} skills">${renderMasteryTierRequirements(tiers, tier, true, { showRequiredLevel: true })}</div></td>`).join('')}</tr></tbody>
  </table></div>`;
}

function countMissingMasterySkills(skills) {
  const missing = new Set();
  for (const skill of skills) {
    const { name, rank, complete } = readSkillRequirement(skill);
    if (rank > 0 && !complete) missing.add(name.toLowerCase());
  }
  return missing.size;
}

function renderMasteryTierOption(tier, variants, selected, prefix) {
  const available = Boolean(variants?.size);
  const counts = activeCharacterRanks && available
    ? [...variants.values()].map(({ skills }) => countMissingMasterySkills(skills)) : [];
  const low = counts.length ? Math.min(...counts) : null;
  const high = counts.length ? Math.max(...counts) : null;
  const count = low === high ? low : `${low}–${high}`;
  const label = count === 0 ? `Level ${tier}, all required skills learned` :
    count === null ? `Level ${tier}` : `Level ${tier}, ${count} missing ${count === 1 ? 'skill' : 'skills'}`;
  return `<button class="quiet-button" type="button" data-mastery-tier="${tier}"
    aria-label="${label}" title="${label}" aria-pressed="${tier === selected}"
    aria-controls="${prefix}-${tier}"${available ? '' : ' disabled'}>${renderCertificateBadge(tier)}${count === null ? '' :
      `<span class="mastery-tier-count${count === 0 ? ' is-complete' : ''}" aria-hidden="true">${count === 0 ? '✓' : count}</span>`}</button>`;
}

function renderMasteryCertificate(name, tiers, ships, index) {
  const description = skillCertificateDetails[name]?.description;
  const selected = masteryLevels.find(tier => tiers.get(tier)?.size);
  const prefix = `mastery-${index}`;
  return `<article class="mastery-detail" data-mastery-certificate aria-labelledby="${prefix}-heading">
    <h2 id="${prefix}-heading">${escapeHtml(name)}</h2>
    <p class="certificate-description"${description ? ' tabindex="0"' : ' aria-hidden="true"'}>${escapeHtml(description || '')}</p>
    <div class="certificate-tier-picker" role="group" aria-label="Mastery tier">
      ${masteryLevels.map(tier => renderMasteryTierOption(tier, tiers.get(tier), selected, prefix)).join('')}
    </div>
    ${masteryLevels.map(tier => `<div class="certificate-single-tier" id="${prefix}-${tier}" data-mastery-panel="${tier}"
      role="region" aria-label="Level ${tier} requirements"${tier === selected ? '' : ' hidden'}>
      ${renderMasteryTierControls(tiers, tier)}
      <div class="certificate-tier-requirements">${renderMasteryTierRequirements(tiers, tier, false)}</div>
      <p class="subhead certificate-tier-complete">All skills for this tier are trained.</p>
    </div>`).join('')}
    <button type="button" class="quiet-button certificate-compare-button" data-open-mastery-comparison aria-haspopup="dialog">Compare Tiers</button>
    <dialog class="certificate-compare" aria-labelledby="${prefix}-compare-heading" closedby="any">
      <header class="certificate-compare-heading">
        <h2 id="${prefix}-compare-heading">${escapeHtml(name)}</h2>
        <form class="certificate-compare-close" method="dialog">
          <button type="submit" class="quiet-button" autofocus aria-label="Close tier comparison">×</button>
        </form>
      </header>
    </dialog>
    ${renderMasteryShips(ships, selected)}
  </article>`;
}

function selectMasteryTier(button) {
  const certificate = button.closest('[data-mastery-certificate]');
  const selected = button.dataset.masteryTier;
  for (const option of certificate.querySelectorAll('[data-mastery-tier]')) {
    option.setAttribute('aria-pressed', String(option === button));
  }
  for (const panel of certificate.querySelectorAll('[data-mastery-panel]')) {
    panel.hidden = panel.dataset.masteryPanel !== selected;
  }
  for (const row of certificate.querySelectorAll('[data-mastery-ship-tiers]')) {
    row.hidden = !row.dataset.masteryShipTiers.split(' ').includes(selected);
  }
  certificate.querySelector('.mastery-ship-scroll').scrollTop = 0;
}

let masteryDirectoryIndex;
function buildMasteryDirectoryIndex() {
  const certificates = [...collectMasteries()].sort(([a], [b]) => a.localeCompare(b));
  const shipOptions = new Map();
  const searchEntries = certificates.map(([name, { tiers, ships }]) => {
    for (const [id, ship] of ships) shipOptions.set(id, ship.name);
    const terms = new Set([name.toLowerCase()]);
    for (const variants of tiers.values()) {
      for (const { skills } of variants.values()) {
        for (const skill of skills) terms.add(parseSkillRequirement(skill).name.toLowerCase());
      }
    }
    return { terms: [...terms], ships };
  });
  const options = [...shipOptions].sort(([, a], [, b]) => a.localeCompare(b));
  return { certificates, searchEntries, options };
}

function renderMasteryDatabase() {
  masteryDirectoryIndex ??= buildMasteryDirectoryIndex();
  const { certificates, searchEntries, options } = masteryDirectoryIndex;
  if (!certificates.length) {
    databaseContent.innerHTML = '<p class="subhead">No ship mastery data yet.</p>';
    return;
  }
  databaseContent.innerHTML = `
    <div class="mastery-workspace">
      <nav class="mastery-directory" aria-label="Mastery certificates">
        <div class="mastery-filters" aria-label="Mastery filters">
          <label class="field">
            <input type="search" id="mastery-search" aria-label="Search Masteries" placeholder="Search Masteries" autocomplete="off">
          </label>
          <label class="field">
            <select id="mastery-ship-filter" aria-label="Filter by Ship"><option value="">All ships</option>${options.map(([id, name]) =>
              `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`
            ).join('')}</select>
          </label>
        </div>
        ${activeCharacterRanks ? '' : '<p class="subhead" id="mastery-missing-hint">Select a character to filter by training progress.</p>'}
        <p class="subhead" id="mastery-filter-status" role="status"></p>
        <div class="mastery-directory-list">${certificates.map(([name], index) =>
          `<button type="button" data-mastery-entry="${index}" aria-pressed="false">${escapeHtml(name)}</button>`
        ).join('')}</div>
      </nav>
      <div id="mastery-selection"></div>
    </div>`;

  const search = databaseContent.querySelector('#mastery-search');
  const shipFilter = databaseContent.querySelector('#mastery-ship-filter');
  const status = databaseContent.querySelector('#mastery-filter-status');
  const entries = [...databaseContent.querySelectorAll('[data-mastery-entry]')];
  const selection = databaseContent.querySelector('#mastery-selection');
  let selected = null;
  let missingOnly = false;
  function selectCertificate(entry) {
    if (entry === selected) return;
    const toggle = selection.querySelector('[data-mastery-missing-only]');
    if (toggle) missingOnly = toggle.checked;
    selected?.setAttribute('aria-pressed', 'false');
    selected = entry;
    if (!entry) {
      selection.innerHTML = '';
      return;
    }
    const index = Number(entry.dataset.masteryEntry);
    const [name, { tiers, ships }] = certificates[index];
    entry.setAttribute('aria-pressed', 'true');
    selection.innerHTML = renderMasteryCertificate(name, tiers, ships, index);
    selection.querySelector('[data-open-mastery-comparison]').addEventListener('click', event => {
      event.currentTarget.nextElementSibling.insertAdjacentHTML('beforeend', renderMasteryDatabaseTable(name, tiers));
    }, { once: true });
    setMasteryMissingOnly(missingOnly);
  }
  for (const entry of entries) entry.addEventListener('click', () => selectCertificate(entry));
  function filterCertificates() {
    const query = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const shipId = shipFilter.value;
    let matches = 0;
    entries.forEach((entry, index) => {
      const certificate = searchEntries[index];
      const match = (!shipId || certificate.ships.has(shipId)) &&
        (!query.length || certificate.terms.some(term => query.every(word => term.includes(word))));
      entry.hidden = !match;
      if (match) matches++;
    });
    status.textContent = matches ? `${matches} ${matches === 1 ? 'certificate' : 'certificates'}` : 'No certificates match these filters.';
    if (!selected || selected.hidden) selectCertificate(entries.find(entry => !entry.hidden) ?? null);
  }
  search.addEventListener('input', filterCertificates);
  shipFilter.addEventListener('change', filterCertificates);
  filterCertificates();
}

function setMasteryMissingOnly(checked) {
  for (const toggle of databaseContent.querySelectorAll('[data-mastery-missing-only]')) {
    toggle.checked = !toggle.disabled && checked;
  }
}

function renderMasteryShips(ships, selectedTier) {
  const rows = [...ships].sort(([, a], [, b]) => a.name.localeCompare(b.name));
  return `<section class="mastery-ship-list">
    <h3>Ships Using This Mastery</h3>
    <div class="mastery-ship-scroll" role="region" aria-label="Ships Using This Mastery" tabindex="0">
    <table class="mastery-ship-table" aria-label="Ships Using This Mastery">
    <thead><tr><th scope="col">Ship</th><th scope="col">Mastery levels</th></tr></thead>
    <tbody>${rows.map(([id, { name, levels }]) => {
      const tiers = masteryLevels.filter(tier => levels.has(tier));
      return `<tr data-mastery-ship-tiers="${tiers.join(' ')}"${tiers.includes(selectedTier) ? '' : ' hidden'}>
      <td><button type="button" class="ship-reference" data-database-ship="${escapeHtml(id)}">${escapeHtml(name)}</button></td>
      <td><span class="mastery-ship-badges">${tiers.map(tier =>
        `<span role="img" aria-label="Mastery level ${tier}">${renderCertificateBadge(tier)}</span>`
      ).join('')}</span></td>
    </tr>`;
    }).join('')}</tbody>
    </table></div>
  </section>`;
}

function renderLastViewedCard() {
  const catalogueLabels = { 'item-list': 'Item', 'blueprint-list': 'Blueprint', 'module-list': 'Module' };
  const recentCatalogue = lastViewedEntry?.type === 'catalogue' && Object.hasOwn(catalogueLabels, lastViewedEntry.view)
    ? lastViewedEntry : null;
  const skill = lastViewedEntry?.type === 'skill'
    ? getSkillCatalogue().byName.get(lastViewedEntry.name)
    : null;
  const recentShip = lastViewedEntry?.type === 'ship'
    ? shipsById.get(lastViewedEntry.id)
    : null;
  const ship = recentShip || shipsById.get('impairor');
  const entry = recentCatalogue || skill || ship;
  if (!entry) return '';

  const target = recentCatalogue ? 'data-last-viewed-catalogue'
    : skill
    ? `data-skill-reference="${escapeHtml(skill.name)}" ${skillDetailsTriggerAttributes}`
    : `data-database-ship="${escapeHtml(ship.id)}"`;
  const description = recentCatalogue ? catalogueLabels[recentCatalogue.view]
    : skill ? 'Skill' : [ship.faction, ship.class || 'Ship'].filter(Boolean).join(' · ');
  let icon = recentCatalogue?.icon;
  if (recentCatalogue?.view === 'module-list' && icon?.startsWith('assets/icons/fitting/modules/')) {
    const index = evePlanningData.modules.findIndex(([name]) => name === recentCatalogue.selection);
    if (index >= 0) icon = fittingModuleIconPath(evePlanningData.moduleTypeIds[index]) ?? icon;
  }
  const image = recentCatalogue
    ? icon ? `<img class="last-viewed-image last-viewed-item-icon" src="${escapeHtml(localArtwork(icon))}" alt="">` : ''
    : skill ? '' : shipSnapshotImage(ship, 'last-viewed-image', ship.isPlaceholder ? '' : ship.image);
  const emblem = recentCatalogue || skill ? '' : shipArtEmblem(ship.faction);
  return `<button type="button" class="open-page last-viewed-card" ${target}>
    <span class="last-viewed-copy">
      <span class="eyebrow">Last Viewed</span>
      <strong>${escapeHtml(entry.name)}</strong>
      <span class="last-viewed-meta">${escapeHtml(description)}</span>
    </span>
    ${image}${emblem}
  </button>`;
}

function renderSkillBrowser() {
  const { categories } = getSkillCatalogue();
  databaseContent.innerHTML = `
    <div class="skill-browser">
      <div class="skill-browser-heading">
        <h2 id="skill-browser-title" tabindex="-1">Skills</h2>
        ${activeCharacterRanks ? '' : renderConnectCharacterButton()}
      </div>
      <div class="skill-category-grid" role="group" aria-label="Skill categories">
        ${[...categories.values()].map(({ id, name, icon, skills }) => `
          <button type="button" class="skill-category" data-skill-category="${escapeHtml(id)}"
            aria-controls="skill-category-results" aria-pressed="false">
            ${icon ? `<span class="skill-category-icon" aria-hidden="true"><img src="${escapeHtml(localArtwork(icon))}" alt=""></span>` : ''}
            <span class="skill-category-name">${escapeHtml(name)}</span>
            <span class="skill-category-count">${skills.length}</span>
          </button>`).join('')}
      </div>
      <section class="skill-browser-section" aria-labelledby="skill-results-heading">
        <h3 id="skill-results-heading" aria-live="polite"></h3>
        <div class="skill-browser-results" id="skill-category-results"></div>
      </section>
    </div>`;
  if (activeCharacterRanks) refreshSkillCategoryProgress();
  selectSkillCategory(selectedSkillCategory ?? categories.keys().next().value);
}

function refreshSkillCategoryProgress() {
  const { categories } = getSkillCatalogue();
  for (const button of databaseContent.querySelectorAll('[data-skill-category]')) {
    const { skills } = categories.get(button.dataset.skillCategory);
    const totalLevels = skills.length * masteryLevels.length;
    const learnedLevels = skills.reduce((total, { name }) => {
      const rank = readLearnedSkillRank(name);
      return Number.isInteger(rank) && rank > 0 && rank <= masteryLevels.length ? total + rank : total;
    }, 0);
    const progress = totalLevels ? learnedLevels / totalLevels * 100 : 0;
    const description = `${learnedLevels} of ${totalLevels} levels learned`;
    button.style.setProperty('--skill-category-progress', `${progress}%`);
    button.classList.toggle('is-complete', totalLevels > 0 && learnedLevels === totalLevels);
    button.setAttribute('aria-description', description);
    button.title = description;
  }
}

function skillCatalogueLevel(learnedRank) {
  const level = masteryLevels[learnedRank - 1];
  return level ? `Level ${level}` : 'Unlearned';
}

function selectSkillCategory(id) {
  const category = getSkillCatalogue().categories.get(id);
  if (!category) return;

  if (id !== selectedSkillCategory) closeSkillDetails();
  selectedSkillCategory = id;
  for (const button of databaseContent.querySelectorAll('[data-skill-category]')) {
    button.setAttribute('aria-pressed', String(button.dataset.skillCategory === id));
  }
  databaseContent.querySelector('#skill-results-heading').textContent = category.name;
  const results = databaseContent.querySelector('#skill-category-results');
  const skillDetailsTrigger = skillDetailsTriggers.get(skillDetails);
  const opener = skillDetailsTrigger && results.contains(skillDetailsTrigger) ? skillDetailsTrigger.dataset.skillReference : undefined;
  const { skills } = category;
  results.innerHTML = skills.length ? `<ul class="database-skill-list" role="list">${skills.map(skill => {
    const skillId = escapeHtml(skill.id);
    const name = escapeHtml(skill.name);
    const learnedRank = readLearnedSkillRank(skill.name);
    return `<li class="skill-catalogue-entry">
      <button type="button" class="skill-catalogue-row${activeCharacterRanks ? '' : ' is-reference-only'}" data-skill-reference="${name}"
        ${skillDetailsTriggerAttributes}
        aria-labelledby="skill-name-${skillId}"${activeCharacterRanks ? ` aria-describedby="skill-level-${skillId}"` : ''}>
        ${activeCharacterRanks ? renderSkillDiodes(masteryLevels.length, learnedRank) : ''}
        <span class="skill-catalogue-name" id="skill-name-${skillId}">${name}</span>
        ${activeCharacterRanks ? `<span class="skill-catalogue-level${learnedRank ? '' : ' sr-only'}" id="skill-level-${skillId}">${skillCatalogueLevel(learnedRank)}</span>` : ''}
      </button>
    </li>`;
  }).join('')}</ul>` : '<p class="subhead">No skills have been added in this category yet.</p>';
  if (opener) setSkillDetailsTrigger(skillDetails, [...results.querySelectorAll('[data-skill-reference]')]
    .find(button => button.dataset.skillReference === opener));
  results.scrollTop = 0;
}

const objectViewerStates = new Map();

const objectDirectories = new Map();
const loadObjectDirectory = createCatalogueLoader('data/object-directory.js', async () => {
  const directory = await decodeCataloguePayload(window.eveObjectDirectoryPayload);
  if (!Array.isArray(directory.structures) || !Array.isArray(directory.celestials)) {
    throw new Error('Object directory is unavailable.');
  }
  delete window.eveObjectDirectoryPayload;
  return directory;
}, 'Object directory is unavailable.', { removeScript: true });

function objectDirectoryRecords(directory, structures) {
  const cached = objectDirectories.get(structures);
  if (cached?.directory === directory) return cached;
  const knownFactions = { Amarr: 'Amarr Empire', Caldari: 'Caldari State', Gallente: 'Gallente Federation', Minmatar: 'Minmatar Republic' };
  const records = structures ? directory.structures
    .map(([id, name, category, type]) => {
      return { id, name, type,
        faction: window.eveStructureFactions?.[id] ?? (category === 65 || type === 'Skyhook' || type === 'Sovereignty Hub'
          ? 'Upwell Consortium' : knownFactions[name.split(' ')[0]] ?? 'Unspecified') };
    })
    : [...window.eveCelestialTypes.map(([id, name, type, description]) => ({ id, name, type: type === 'Sun' ? 'Star' : name.startsWith('Gas Cloud ') ? 'Gas Cloud' : type, description })),
      ...directory.celestials.map(([id, name, type]) => ({ id, name, type }))];
  records.sort((a, b) => (a.faction ?? '').localeCompare(b.faction ?? '') || a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  for (const record of records) record.searchName = record.name.toLowerCase();
  const entry = { directory, records, fullMarkup: null };
  objectDirectories.set(structures, entry);
  return entry;
}

async function renderObjectViewer(structures) {
  const route = currentRoute;
  const saved = objectViewerStates.get(structures) ?? {};
  const state = { ...saved };
  objectViewerStates.set(structures, state);
  const title = structures ? 'Structures' : 'Celestials';
  databaseContent.innerHTML = `<section class="object-viewer" aria-label="${title}">
    <nav aria-label="${title} directory"><h2>${title}</h2>
    ${structures ? '<label class="field">Faction<select data-object-faction></select></label>' : ''}
    <label class="field">Type<select data-object-type></select></label>
    <label class="field">Search<input type="search" data-object-search></label>
    <p role="status" data-object-status>Loading…</p><ul data-object-results></ul></nav>
    <article data-object-detail aria-label="Object details"></article></section>`;
  const panel = databaseContent.firstElementChild;
  const status = panel.querySelector('[data-object-status]');
  let directoryEntry;
  try {
    const directory = await loadObjectDirectory();
    if (!panel.isConnected || currentRoute !== route) return;
    directoryEntry = objectDirectoryRecords(directory, structures);
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  const { records } = directoryEntry;
  const faction = panel.querySelector('[data-object-faction]');
  const type = panel.querySelector('[data-object-type]');
  const search = panel.querySelector('[data-object-search]');
  const list = panel.querySelector('[data-object-results]');
  const detail = panel.querySelector('[data-object-detail]');
  const supports3D = window.eveDesktop || location.protocol !== 'file:';
  const previewIds = new Set(supports3D ? window.eveObjectPreviewIds : []);
  const exampleIds = new Set(window.eveObjectExampleIds);
  const options = (select, label, values) => {
    select.replaceChildren(new Option(label, ''), ...[...new Set(values)].sort().map(value => new Option(value, value)));
  };
  if (faction) options(faction, 'All factions', records.map(record => record.faction));
  options(type, 'All types', records.map(record => record.type));
  if (faction) faction.value = saved.faction ?? '';
  type.value = saved.type ?? '';
  search.value = saved.search ?? '';
  let matches = [];
  let renderedResults = false;
  let selectedId;
  let selectedButton;
  let previewPending = false;
  let previewTimer;
  const show = record => {
    selectedButton?.setAttribute('aria-current', 'false');
    selectedButton = record && list.querySelector(`[data-object-id="${record.id}"]`);
    selectedButton?.setAttribute('aria-current', 'true');
    if (record?.id === selectedId) return;
    selectedId = record?.id;
    state.selectedId = selectedId;
    clearTimeout(previewTimer);
    const replacingPendingPreview = previewPending;
    previewPending = false;
    closeShipModel();
    if (!record) { detail.replaceChildren(); return; }
    const canPreview = previewIds.has(record.id);
    const previewLabel = canPreview ? (exampleIds.has(record.id) ? 'Representative 3D model' : 'Object-specific 3D model') : 'Artwork preview';
    detail.innerHTML = `<h2>${escapeHtml(record.name)}</h2><p class="subhead">${escapeHtml([record.faction, record.type].filter(Boolean).join(' · '))}</p>
      <p class="subhead" data-object-preview-kind>${previewLabel}</p>
      <div class="object-viewer-art${canPreview ? ' object-viewer-interactive' : ''}">
        ${canPreview ? '<span class="ship-model-status" role="status">Loading 3D view…</span>' : ''}
        <p>Preview unavailable</p><img hidden alt="${escapeHtml(record.name)}">
      </div>
      <p class="object-viewer-description">${escapeHtml(record.description || 'No description available.')}</p>`;
    const art = detail.querySelector('.object-viewer-art');
    if (record.description === undefined) {
      const description = detail.querySelector('.object-viewer-description');
      void loadItemInfo(record.id).then(({ item }) => {
        if (description.isConnected && item?.[4]) description.textContent = item[4];
      }).catch(error => console.warn('Object description could not be loaded', error));
    }
    const showArtwork = () => {
      art.querySelector('.ship-model-status')?.remove();
      const kind = detail.querySelector('[data-object-preview-kind]');
      kind.textContent = 'Artwork preview';
      const image = art.querySelector('img');
      image.addEventListener('load', () => { image.hidden = false; art.querySelector('p').hidden = true; }, { once: true });
      image.addEventListener('error', () => {
        image.addEventListener('error', () => { kind.textContent = 'Preview unavailable'; }, { once: true });
        image.src = `https://images.evetech.net/types/${record.id}/icon?size=128`;
      }, { once: true });
      image.src = `https://images.evetech.net/types/${record.id}/render?size=512`;
    };
    if (canPreview) {
      const openedAt = performance.now();
      previewPending = true;
      const openPreview = async () => {
        if (!art.isConnected) return;
        await showDefaultShipModel(art, { ...record, id: `object-${record.id}`,
          objectPreview: structures ? 'structures' : 'celestials' }, openedAt);
        if (!art.isConnected) return;
        previewPending = false;
        if (!art.querySelector('iframe:not([inert])')) showArtwork();
      };
      // Let a burst of selections settle before starting another WebGL frame.
      if (replacingPendingPreview) previewTimer = setTimeout(openPreview, 60);
      else void openPreview();
    } else showArtwork();
  };
  const refresh = () => {
    const query = search.value.trim().toLowerCase();
    const selectedFaction = faction?.value;
    const selectedType = type.value;
    state.faction = selectedFaction;
    state.type = selectedType;
    state.search = search.value;
    const fullDirectory = !selectedFaction && !selectedType && !query;
    const nextMatches = fullDirectory ? records : records.filter(record => (!selectedFaction || record.faction === selectedFaction) &&
      (!selectedType || record.type === selectedType) && (!query || record.searchName.includes(query)));
    if (renderedResults && nextMatches.length === matches.length &&
        nextMatches.every((record, index) => record === matches[index])) return;
    matches = nextMatches;
    renderedResults = true;
    let group;
    const markup = (fullDirectory ? directoryEntry.fullMarkup : null) ?? matches.map(record => {
      const heading = [record.faction, record.type].filter(Boolean).join(' · ');
      const label = group === heading ? '' : `<li class="object-viewer-group">${escapeHtml(heading)}</li>`;
      group = heading;
      return `${label}<li><button type="button" class="ship-reference" data-object-id="${record.id}" aria-current="false">${escapeHtml(record.name)}</button></li>`;
    }).join('');
    if (fullDirectory) directoryEntry.fullMarkup = markup;
    list.innerHTML = markup;
    status.textContent = matches.length ? `${matches.length} results` : 'No matches.';
    const preferredId = selectedId ?? state.selectedId ?? (structures ? 35832 : 11);
    show(matches.find(record => record.id === preferredId) ?? matches[0]);
  };
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-object-id]');
    if (button) show(matches.find(record => record.id === Number(button.dataset.objectId)));
  });
  type.addEventListener('change', refresh);
  faction?.addEventListener('change', refresh);
  search.addEventListener('input', refresh);
  refresh();
  list.scrollTop = saved.scrollTop ?? 0;
}

function showDatabase(view, trackHistory = true, itemSelection, moduleTab, moduleSearch) {
  databaseHub.dataset.view = view;
  const title = {
    masteries: 'Mastery Database', 'skill-list': 'Skills', 'skill-training': 'Skill Training',
    'item-list': 'Item Database', 'blueprint-list': 'Blueprints', 'module-list': 'Modules', 'ship-tree': 'Ship Tree', 'ship-fitting': 'Fitting',
    'celestial-viewer': 'Celestials', 'structure-viewer': 'Structures', 'combat-map': 'Combat Map'
  }[view] || '';
  const isInitialView = currentRoute === null;
  setRoute({ type: 'database', view, itemSelection, moduleTab, moduleSearch }, trackHistory);
  document.getElementById('catalog-view').hidden = true;
  document.getElementById('page-view').hidden = true;
  if (view === 'home') {
    const lastViewedCard = renderLastViewedCard();
    databaseContent.innerHTML = `<div class="database-choices">
      ${homeLinks.map(link => renderHomeLink(link)).join('')}
      <div class="home-bottom-row">
        ${homeInventoryLinks.map(link => renderHomeLink(link)).join('')}
      </div>
      ${lastViewedCard ? `<hr class="last-viewed-divider">${lastViewedCard}` : ''}
      <section class="home-kill-ticker" aria-label="Last Hour Kills">
        <div class="home-kill-header"><h2>Last Hour Kills</h2>
          <p role="status">Loading recent kills…</p>
          <button type="button" class="top-action" data-pause-kills hidden>Pause</button>
          <button type="button" class="top-action" data-database-view="combat-map" data-combat-hour>Open Combat Map</button>
        </div>
        <div class="home-kill-track" hidden><ul aria-label="Recent kill locations"></ul></div>
      </section>
    </div>`;
    const ticker = databaseContent.querySelector('.home-kill-ticker');
    if (typeof renderLastHourKills === 'function') renderLastHourKills(ticker);
    else ticker.querySelector('[role=status]').textContent = 'Kill data unavailable';
    const recentTitle = databaseContent.querySelector('.last-viewed-copy strong');
    if (recentTitle) lastViewedTitleObserver.observe(recentTitle.parentElement);
    databaseContent.querySelector('.last-viewed-image')?.addEventListener('error', event => {
      const image = event.currentTarget;
      const source = image.getAttribute('src') ?? '';
      if (source.startsWith('assets/icons/modules/info/') && /\.(png|jpe?g)$/i.test(source)) {
        image.addEventListener('error', () => { image.hidden = true; }, { once: true });
        image.src = source.replace(/\.(png|jpe?g)$/i, '.webp');
      } else {
        image.hidden = true;
      }
    }, { once: true });
    const recentImage = databaseContent.querySelector('.last-viewed-image[data-ship-snapshot]');
    if (recentImage) void applyShipSnapshot(recentImage, recentImage.dataset.shipSnapshot);
  } else if (view === 'masteries') {
    renderMasteryDatabase();
  } else if (view === 'skill-list') {
    renderSkillBrowser();
  } else if (view === 'skill-training') {
    renderSkillTraining();
  } else if (view === 'ship-fitting') {
    renderShipFitting();
  } else if (view === 'ship-tree') {
    renderShipTree();
  } else if (view === 'combat-map') {
    const route = currentRoute;
    const showCombatMapError = () => {
      if (currentRoute !== route) return;
      databaseContent.innerHTML = '<section class="combat-map"><h2>Combat Map</h2>' +
        '<p role="status">Combat Map could not start.</p><button type="button" class="quiet-button">Retry</button></section>';
      databaseContent.querySelector('button').addEventListener('click', () => showDatabase('combat-map', false, itemSelection));
    };
    const openCombatMap = async () => {
      if (typeof renderCombatMap !== 'function') {
        const loadScript = createCatalogueLoader('js/combat-map.js', () => {
          if (typeof renderCombatMap !== 'function') throw new Error('Combat Map script did not initialize.');
        }, 'Combat Map script could not load.');
        await loadScript();
      }
      if (currentRoute === route) await renderCombatMap(databaseContent, itemSelection);
    };
    void openCombatMap().catch(error => {
      console.error('Combat Map failed to open', error);
      showCombatMapError();
    });
  } else if (view === 'celestial-viewer' || view === 'structure-viewer') {
    void renderObjectViewer(view === 'structure-viewer');
  } else if (view === 'module-list') {
    renderModuleCatalogue(itemSelection, moduleTab, moduleSearch);
  } else if (view === 'item-list' || view === 'blueprint-list') {
    renderItemCatalogue(itemSelection, moduleTab, view === 'blueprint-list', moduleSearch);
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
    } else showDatabase(choice, true, button.hasAttribute('data-combat-hour') ? 1 : undefined);
  };
  if (choice === 'home' || (currentRoute?.view === 'home' && button.matches('.database-choice'))) {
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
  const category = event.target.closest('[data-skill-category]')?.dataset.skillCategory;
  if (category) {
    selectSkillCategory(category);
    return;
  }
  handleDatabaseNavigation(event);
  if (event.target.closest('[data-last-viewed-catalogue]') && lastViewedEntry?.type === 'catalogue') {
    const { view, selection } = lastViewedEntry;
    showDatabase(view, true, selection, undefined, view === 'module-list' ? undefined : { text: '' });
    return;
  }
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
    position.skillCategory = selectedSkillCategory;
    position.skillListScroll = content.querySelector('#skill-category-results')?.scrollTop;
  } else if (route.view === 'ship-tree') {
    position.shipTree = captureShipTreePosition();
  } else if (route.view === 'masteries') {
    position.masteryEntry = content.querySelector('[data-mastery-entry][aria-pressed="true"]')?.dataset.masteryEntry;
    position.masteryTier = content.querySelector('[data-mastery-tier][aria-pressed="true"]')?.dataset.masteryTier;
    position.masterySearch = content.querySelector('#mastery-search')?.value;
    position.masteryShip = content.querySelector('#mastery-ship-filter')?.value;
    position.masteryMissingOnly = content.querySelector('[data-mastery-missing-only]')?.checked;
  }
  return position;
}

function restoreRoutePosition(route, position) {
  const content = routeContent(route);
  if (content) {
    if (position.skillCategory) {
      selectSkillCategory(position.skillCategory);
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
  else if (route.type === 'catalog') showCatalog(false);
  else if (route.type === 'database') showDatabase(route.view, false, route.itemSelection, route.moduleTab, route.moduleSearch);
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
    refreshFittingPilotResources?.();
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
}

function setRoute(route, trackHistory = true) {
  const previousView = currentRoute?.view;
  if (previousView === 'home') lastViewedTitleObserver.disconnect();
  if (previousView === 'ship-tree') stopShipTreeSnapshotLoading();
  if (previousView === 'skill-training') stopTrainingQueueUpdates();
  if ((previousView === 'home' || previousView === 'combat-map') && typeof stopCombatView === 'function') stopCombatView();
  if (previousView === 'structure-viewer' || previousView === 'celestial-viewer') {
    const state = objectViewerStates.get(previousView === 'structure-viewer');
    const list = databaseContent.querySelector('[data-object-results]');
    if (state && list?.firstElementChild) state.scrollTop = list.scrollTop;
  }
  if (trackHistory && currentRoute) {
    navigationHistory.push({ route: currentRoute, position: captureRoutePosition(currentRoute) });
  }
  closeSkillDetails();
  hideShipHoverTooltip();
  closeShipModel();
  if (previousView === 'ship-fitting') {
    closeShipFittingView();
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

function updateCatalogFilter(select, values) {
  if (select.options.length === values.length + 1 &&
      values.every((value, index) => select.options[index + 1].value === value)) return;
  const current = select.value;
  select.replaceChildren(select.options[0], ...values.map(value => new Option(value, value)));
  select.value = values.includes(current) ? current : '';
}
const empireFactions = ['Amarr Empire', 'Caldari State', 'Gallente Federation', 'Minmatar Republic'];
const pirateFactions = ['Angel Cartel', 'Blood Raiders', 'Deathless Circle', 'Guristas', "Mordu's Legion", "Sansha's Nation", 'Serpentis', 'Servant Sisters of EVE'];
const otherCatalogFactions = ['CONCORD', 'EDENCOM', 'Society of Conscious Thought', 'Triglavian Collective', 'Upwell Consortium'];
const catalogTabList = document.getElementById('catalog-faction-tabs');
const catalogTabs = [...catalogTabList.querySelectorAll('[data-catalog-tab]')];
let selectedCatalogTab = 'empire';
const shipClassOrder = ['Capsule', 'Corvette', 'Frigate', 'Destroyer', 'Cruiser', 'Battlecruiser', 'Battleship', 'Hauler', 'Mining Barge', 'Exhumer', 'Industrial', 'Carrier', 'Dreadnought', 'Titan'];
function compareShipClasses(a, b) {
  const ai = shipClassOrder.indexOf(a);
  const bi = shipClassOrder.indexOf(b);
  if (ai === -1 && bi === -1) return a.localeCompare(b);
  if (ai === -1) return 1;
  if (bi === -1) return -1;
  return ai - bi;
}

const catalogFrigateOrder = new Map([
  '', 'Navy Frigates', 'Interceptors', 'Assault Frigates', 'Covert Ops',
  'Electronic Attack Ships', 'Logistics Frigates', 'Stealth Bombers'
].map((name, index) => [name, index]));

function catalogShipFamily(ship) {
  return catalogGroupRecords.get(ship.typeId ?? eveShipTypeIds.get(ship.id))?.class || ship.class || 'Uncategorized';
}

function catalogShipSubgroup(ship) {
  const family = catalogShipFamily(ship);
  const hull = shipHullLabel(ship, family);
  if (hull === family) return '';
  return hull.endsWith(' Ops') ? hull : `${hull}s`;
}

function catalogTabForFaction(faction) {
  if (empireFactions.includes(faction)) return 'empire';
  if (pirateFactions.includes(faction)) return 'pirate';
  return 'other';
}

let catalogIndex;
let renderedCatalog;
function buildCatalogIndex() {
  const entries = ships.filter(ship => !ship.isCatalogHidden).map(ship => ({
    ship,
    classes: [catalogShipFamily(ship), shipHullClass(ship), shipHullLabel(ship)],
    searchText: Object.values(ship).join(' ').toLowerCase()
  }));
  return {
    entries,
    factions: [...new Set(entries.map(({ ship }) => ship.faction).filter(Boolean))].sort(),
    classes: [...new Set(entries.flatMap(entry => entry.classes))].sort(compareShipClasses)
  };
}

function renderCatalog(revealMatches = false, filters) {
  if (filters) document.getElementById('search').value = '';
  const search = document.getElementById('search').value.trim().toLowerCase();
  const factionFilter = document.getElementById('faction-filter');
  const classFilter = document.getElementById('class-filter');
  catalogIndex ??= buildCatalogIndex();
  const { entries } = catalogIndex;
  updateCatalogFilter(factionFilter, catalogIndex.factions);
  updateCatalogFilter(classFilter, catalogIndex.classes);
  if (filters) {
    factionFilter.value = filters.faction;
    classFilter.value = filters.shipClass;
  }
  const faction = factionFilter.value;
  const shipClass = classFilter.value;
  const filtered = entries.filter(({ ship, classes, searchText }) =>
    (!faction || ship.faction === faction) &&
    (!shipClass || classes.includes(shipClass)) &&
    (!search || searchText.includes(search))
  ).map(({ ship }) => ship);
  const shipsByTab = Map.groupBy(filtered, ship => catalogTabForFaction(ship.faction));
  if (faction) selectedCatalogTab = catalogTabForFaction(faction);
  else if (revealMatches && !shipsByTab.has(selectedCatalogTab)) {
    selectedCatalogTab = catalogTabs.find(tab => shipsByTab.has(tab.dataset.catalogTab))?.dataset.catalogTab ?? selectedCatalogTab;
  }
  const visibleShips = shipsByTab.get(selectedCatalogTab) ?? [];
  let factions = faction ? [faction] : { empire: empireFactions, pirate: pirateFactions }[selectedCatalogTab];
  if (!factions) {
    const additional = [...new Set(visibleShips.map(ship => ship.faction).filter(name => name && !otherCatalogFactions.includes(name)))].sort();
    if (visibleShips.some(ship => !ship.faction)) additional.push('Unassigned');
    factions = [...otherCatalogFactions, ...additional];
  }
  if (revealMatches && !filters && renderedCatalog?.tab === selectedCatalogTab &&
      factions.length === renderedCatalog.factions.length &&
      factions.every((name, index) => name === renderedCatalog.factions[index]) &&
      visibleShips.length === renderedCatalog.ships.length &&
      visibleShips.every((ship, index) => ship === renderedCatalog.ships[index])) return;
  renderedCatalog = { tab: selectedCatalogTab, factions, ships: visibleShips };
  document.getElementById('ship-count').textContent = `${entries.length} ${entries.length === 1 ? 'ship' : 'ships'}`;
  function renderShipTable(factions, tableShips) {
    const factionHeaders = factions.map(name =>
      `<div class="directory-faction-heading" tabindex="0" data-faction-tooltip="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">${catalogFactionEmblem(name) || `<span aria-hidden="true">${escapeHtml(name.slice(0, 1))}</span>`}</div>`
    ).join('');
    const classLabels = { Corvette: 'Corvettes', Frigate: 'Frigates', Destroyer: 'Destroyers', Cruiser: 'Cruisers', Battlecruiser: 'Battlecruisers', Battleship: 'Battleships', Shuttle: 'Shuttles' };
    const shipsByClass = Map.groupBy(tableShips, catalogShipFamily);
    const tableClasses = [...shipsByClass.keys()].sort(compareShipClasses);
    const classRows = tableClasses.map(shipClass => {
      const shipsBySubgroup = Map.groupBy(shipsByClass.get(shipClass), catalogShipSubgroup);
      const subgroups = [...shipsBySubgroup.keys()];
      if (shipClass === 'Frigate') {
        subgroups.sort((a, b) =>
          (catalogFrigateOrder.get(a) ?? catalogFrigateOrder.size) - (catalogFrigateOrder.get(b) ?? catalogFrigateOrder.size)
        );
      }
      const subgroupRows = subgroups.map(subgroup => {
        const shipsByFaction = Map.groupBy(shipsBySubgroup.get(subgroup), ship => ship.faction || 'Unassigned');
        const factionColumns = factions.map(factionName => {
          const entries = shipsByFaction.get(factionName) || [];
          entries.sort((a, b) => a.name.localeCompare(b.name));
          const shipsMarkup = entries.map(ship => {
            const id = escapeHtml(ship.id);
            const name = escapeHtml(ship.name);
            const initials = escapeHtml(ship.name.trim().split(/\s+/).slice(0, 3).map(word => word.charAt(0)).join(''));
            const snapshot = shipPreviewIds.has(ship.id) ? shipSnapshotPath(ship.id) : '';
            const icon = snapshot || ship.catalogIcon;
            const fallback = snapshot ? ` data-catalog-fallback="${escapeHtml(ship.catalogIcon || '')}" data-catalog-initials="${initials}"` : '';
            const emblem = icon ? `<img class="directory-ship-icon" src="${escapeHtml(icon)}"${fallback} loading="lazy" alt="">` : initials;
            return `<li class="directory-ship-entry${ship.isPlaceholder ? ' is-placeholder' : ''}">
              <button type="button" class="directory-ship-link" data-open="${id}" aria-label="${name}"><span class="directory-ship-icon-frame" aria-hidden="true">${emblem}</span></button>
            </li>`;
          }).join('');
          return `<div class="directory-class-faction"><ul class="directory-ship-grid">${shipsMarkup}</ul></div>`;
        }).join('');
        const heading = subgroup ? `<h5 class="directory-subgroup-title">${escapeHtml(subgroup)}</h5>` : '';
        return `<div class="directory-subgroup-row">${heading}<div class="directory-class-factions">${factionColumns}</div></div>`;
      }).join('');
      const classSlug = shipClass.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return `<section class="directory-class-row class-${escapeHtml(classSlug)}"><h4 class="directory-class-row-title">${escapeHtml(classLabels[shipClass] || shipClass)}</h4>${subgroupRows}</section>`;
    }).join('');
    return `<section class="directory-table">
      <div class="directory-table-frame"><div class="directory-table-layout">
        <div class="directory-faction-headings">${factionHeaders}</div>${classRows}
      </div></div>
    </section>`;
  }
  for (const tab of catalogTabs) {
    const selected = tab.dataset.catalogTab === selectedCatalogTab;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.hidden = !selected;
    if (selected) {
      panel.innerHTML = visibleShips.length ? renderShipTable(factions, visibleShips) : '';
      panel.append(empty);
    } else {
      panel.replaceChildren();
    }
  }
  empty.hidden = visibleShips.length > 0;
  if (visibleShips.length === 0 && entries.length > 0) {
    empty.querySelector('h3').textContent = 'No ships found'; empty.querySelector('p').textContent = 'Try another search or choose a different faction.';
  } else {
    empty.querySelector('h3').textContent = 'No ship records available'; empty.querySelector('p').textContent = 'No bundled ship records could be loaded.';
  }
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
      : `<section class="ship-bonus-group"><h3>${title}</h3><ul class="ship-page-bonus-list">${items}</ul></section>`;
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
  document.getElementById('market-price-status-text').textContent = {
    current: 'ESI Prices',
    cached: 'Cached ESI Prices',
    unavailable: 'ESI Prices Unavailable',
    offline: 'ESI Prices Offline'
  }[state];
  const timestamp = document.getElementById('market-price-updated');
  const date = new Date(updatedAt);
  timestamp.hidden = updatedAt == null || !Number.isFinite(date.getTime());
  status.tabIndex = timestamp.hidden ? -1 : 0;
  if (!timestamp.hidden) {
    timestamp.dateTime = date.toISOString();
    timestamp.textContent = `Updated ${formatMarketTimestamp(date)}`;
  }
  for (const item of document.querySelectorAll('[data-ship-market-price]')) {
    const ship = shipsById.get(item.dataset.shipMarketPrice);
    if (ship) item.innerHTML = renderShipPrice(getShipMarketPrice(ship), item.dataset.priceLabel);
  }
  if (currentRoute?.view === 'ship-fitting') refreshFittingPilotResources?.();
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
      return `<span class="sensor-strength-value"><button type="button" class="tooltip-trigger sensor-strength-trigger" aria-label="${name}" aria-describedby="${id}"><img class="attribute-icon" src="assets/icons/attributes/${sensorIcon}" alt=""></button><span class="row-tooltip sensor-strength-tooltip" role="tooltip" id="${id}"><strong>${name}</strong></span><span>${escapeHtml(strength.trim())}</span></span>`;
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
      const normalized = group === 'Fittings' ? 'Fitting' : group;
      const index = attributeGroupOrder.indexOf(normalized);
      return index === -1 ? attributeGroupOrder.length : index;
    };
    return groupOrder(a.group) - groupOrder(b.group);
  });
  const fittingIndex = orderedAttributes.findIndex(({ group }) => group === 'Fitting' || group === 'Fittings');
  const jumpDriveIndex = orderedAttributes.findIndex(({ group }) => group === 'Jump Drive Systems');
  if (fittingIndex !== -1 && jumpDriveIndex !== -1) {
    [orderedAttributes[fittingIndex], orderedAttributes[jumpDriveIndex]] =
      [orderedAttributes[jumpDriveIndex], orderedAttributes[fittingIndex]];
  }
  const renderAttributeGroups = groups => groups.map(group => {
    const bottomGroup = ['Structure', 'Armor', 'Shield'].includes(group.group) ? ' bottom-attribute-group' : '';
    const groupIcon = iconByGroup[group.group];
    const header = group.headerStat;
    const help = header && shipAttributeHelp(group.group, header.label, header.value);
    const headingStat = header ? `<span class="attribute-group-header-stat">${renderAttributeLabel(`${header.label}:`, help)} ${escapeHtml(header.value)}</span>` : '';
    return `<section class="attribute-group${bottomGroup}"><h4${help ? ' class="has-tooltip"' : ''}>${groupIcon ? `<img class="attribute-group-icon" src="${groupIcon}" alt="">` : ''}<span>${escapeHtml(group.group)}</span>${headingStat}</h4><dl>${group.values.map(row => renderAttribute(row, group.group)).join('')}</dl></section>`;
  }).join('');
  const statGrid = renderAttributeGroups(orderedAttributes);
  return `<div class="attribute-grid">${statGrid}</div>`;
}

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
  const characteristicIcons = characteristics.length ? `<div class="overview-panel ship-characteristics-panel"><div class="panel-title">Ship Characteristics</div><div class="ship-characteristic-icons" role="group" aria-label="Ship characteristics">${characteristics.map(item => { const description = item.description || ''; const label = description ? `${item.name}: ${description}` : item.name; return `<button type="button" class="ship-characteristic" aria-label="${escapeHtml(label)}">${item.image ? `<img src="${escapeHtml(item.image)}" alt="" aria-hidden="true">` : `<span aria-hidden="true">${escapeHtml(item.name)}</span>`}<span class="ship-characteristic-tooltip" role="tooltip"><strong>${escapeHtml(item.name)}</strong>${description ? `<span>${escapeHtml(description)}</span>` : ''}</span></button>`; }).join('')}</div></div>` : '';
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
  const skinOptions = window.eveShipSkins?.[ship.id] ?? [];
  const skinControls = skinOptions.length ? `<div class="ship-skin-options" role="group" aria-label="Preview SKIN">
    <button type="button" class="quiet-button" data-ship-skin="" aria-pressed="true" aria-label="Default" title="Default" disabled><img src="assets/icons/ui/ship-skin-default.webp" alt="" width="32" height="32"></button>
    ${skinOptions.map(([id, nameIndex, icon, unavailable]) => {
      const name = window.eveShipSkinNames[nameIndex];
      return `<button type="button" class="quiet-button" data-ship-skin="${id}" aria-pressed="false" aria-label="${escapeHtml(name)}" title="${escapeHtml(unavailable ? name + ' · Client assets unavailable' : name)}"${unavailable ? ' data-skin-unavailable' : ''} disabled>
      <img src="${icon ? localArtwork(`assets/icons/skins/${icon}.png`) : skinFallbackIcon}" alt="" width="32" height="32" loading="lazy">
    </button>`;
    }).join('')}
    </div>` : '';
  const hasModel = shipPreviewIds.has(ship.id);
  const modelContent = hasModel ? "Loading 3D view…" : "3D view unavailable";
  const intro = (Array.isArray(page?.intro) ? page.intro : [page?.intro]).filter(Boolean);
  const lead = page?.quote || intro.length ? `<div class="article-lead">
    ${page?.quote ? `<blockquote>“${escapeHtml(page.quote)}”${page.quoteBy ? `<cite>— ${escapeHtml(page.quoteBy)}</cite>` : ''}</blockquote>` : ''}
    ${intro.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')}</div>` : '';
  const tabs = [['overview', 'Overview'], ['attributes', 'Attributes'], ['skills', 'Skills']];
  document.getElementById('ship-page').innerHTML = `
    <div class="ship-page-tabs" role="tablist" aria-label="Ship information">
      ${tabs.map(([key, label], index) => `<button type="button" role="tab" id="ship-tab-${key}" aria-controls="ship-${key}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" data-ship-tab="${key}">${label}</button>`).join('')}
    </div>
    <div class="ship-page-panel" id="ship-overview" role="tabpanel" aria-labelledby="ship-tab-overview" tabindex="0">
    <div class="article-heading ship-page-heading"><div>${breadcrumb}<div class="ship-title-block">${factionIcon(ship.faction)}<div class="ship-title-copy"><div class="ship-title-row"><h2>${escapeHtml(ship.name)}</h2>${fitButton}</div></div></div></div>
    ${lead}
    </div>
    ${page?.statusNote ? `<div class="ship-status-note">${escapeHtml(page.statusNote)}</div>` : ''}
    <div class="ship-overview ship-overview-model">
      <div class="ship-art"><span class="ship-model-status" role="status">${modelContent}</span></div>
      <div class="overview-side">${quickStats ? `<div class="quick-stats">${quickStats}</div>` : ''}${characteristicIcons}<div class="overview-top-panels overview-top-panels-single"><div class="overview-panel" role="group" aria-label="Ship bonuses">${bonusSections}</div></div>${variations.length ? `<div class="overview-panel"><div class="panel-title">Variations</div><ul class="bonus-list">${variations.map(name => `<li>${name.toLowerCase() === 'none' ? escapeHtml(name) : `<button type="button" class="ship-reference" data-reference="${escapeHtml(name)}">${escapeHtml(name)}</button>`}</li>`).join('')}</ul></div>` : ''}${skinControls ? `<div class="overview-panel"><div class="panel-title">SKINs</div>${skinControls}</div>` : ''}</div>
    </div>
    </div>
    <div class="ship-page-panel ship-page-panel-content" id="ship-attributes" role="tabpanel" aria-labelledby="ship-tab-attributes" tabindex="0" hidden></div>
    <div class="ship-page-panel ship-page-panel-content" id="ship-skills" role="tabpanel" aria-labelledby="ship-tab-skills" tabindex="0" hidden></div>`;
  enhanceShipBonusLinks(document.querySelector('#ship-page [aria-label="Ship bonuses"]'), ship);
  const attributesPanel = document.getElementById('ship-attributes');
  let attributesPending;
  function showAttributes() {
    attributesPanel.innerHTML = renderShipAttributes(ship);
    attributesPanel.removeEventListener('ship-attributes-open', openAttributes);
  }
  function openAttributes() {
    if (attributesPending) return;
    const loading = loadShipAttributeData(ship.typeId);
    if (!loading) return showAttributes();
    attributesPanel.innerHTML = '<p class="subhead" role="status">Loading ship attributes…</p>';
    attributesPending = loading.then(() => {
      if (attributesPanel.isConnected) showAttributes();
    }, () => {
      if (!attributesPanel.isConnected) return;
      attributesPanel.innerHTML = '<p class="subhead" role="status">Could not load ship attributes.</p>' +
        '<button class="quiet-button" type="button">Retry</button>';
      attributesPanel.querySelector('button').addEventListener('click', openAttributes, { once: true });
    }).finally(() => { attributesPending = undefined; });
  }
  attributesPanel.addEventListener('ship-attributes-open', openAttributes);
  const skillsPanel = document.getElementById('ship-skills');
  skillsPanel.addEventListener('ship-skills-open', () => renderShipSkillPanel(skillsPanel, ship), { once: true });
  const art = document.querySelector('#ship-page .ship-art');
  const skinPicker = document.querySelector('#ship-page .ship-skin-options');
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
  const factionName = trigger.dataset.factionTooltip;
  const hullTooltip = trigger.matches('.ship-tree-hull-symbol')
    ? trigger.closest('.ship-tree-group').querySelector('.ship-tree-hull-tooltip') : null;
  if (!ship && !factionName && !hullTooltip) return;
  if (!shipHoverTooltip) {
    shipHoverTooltip = document.createElement('div');
    shipHoverTooltip.className = 'ship-hover-tooltip';
    shipHoverTooltip.setAttribute('role', 'tooltip');
    shipHoverTooltip.hidden = true;
    document.body.append(shipHoverTooltip);
  }
  shipHoverTrigger = trigger;
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-catalog', Boolean(trigger.closest('#catalog-view')));
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-name', Boolean(factionName));
  shipHoverTooltip.classList.toggle('ship-hover-tooltip-hull', Boolean(hullTooltip));
  shipHoverTooltip.setAttribute('role', hullTooltip ? 'group' : 'tooltip');
  if (hullTooltip) shipHoverTooltip.replaceChildren(hullTooltip.content.cloneNode(true));
  else if (factionName) shipHoverTooltip.textContent = factionName;
  else shipHoverTooltip.innerHTML = shipPreviewMarkup(ship);
  shipHoverTooltip.hidden = false;
  shipHoverTooltip.scrollTop = 0;
  positionShipHoverTooltip(trigger);
  if (ship && !factionName && !hullTooltip) {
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
  shipHoverTooltip.style.removeProperty('--ship-hover-bonus-size');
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
  if (tooltip.querySelector('.ship-hover-bonuses') && tooltip.scrollHeight > tooltip.clientHeight) {
    // Find the largest bonus font that fits, to the nearest tenth of a pixel.
    let low = 10;
    let high = 100;
    while (low < high) {
      const size = Math.ceil((low + high) / 2);
      tooltip.style.setProperty('--ship-hover-bonus-size', `${size / 10}px`);
      if (tooltip.scrollHeight <= tooltip.clientHeight) low = size;
      else high = size - 1;
    }
    tooltip.style.setProperty('--ship-hover-bonus-size', `${low / 10}px`);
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
  fitSingleLineTitle(databaseContent.querySelector('.last-viewed-copy strong'), 12, true);
});

const lastViewedTitleWidths = new WeakMap();
const lastViewedTitleObserver = new ResizeObserver(entries => {
  for (const { target, contentRect: { width } } of entries) {
    if (!width || lastViewedTitleWidths.get(target) === width) continue;
    lastViewedTitleWidths.set(target, width);
    fitSingleLineTitle(target.querySelector('strong'), 12, true);
  }
});

function fitPageTitles() {
  fitSingleLineTitle(document.querySelector('#page-view:not([hidden]) .ship-title-row > h2'));
}

function fitSingleLineTitle(title, minimumSize = 14, noWrapByDefault = false) {
  if (!title) return;
  const availableWidth = title.parentElement.clientWidth;
  if (!availableWidth) return;

  title.style.fontSize = '';
  title.style.whiteSpace = noWrapByDefault ? '' : 'nowrap';
  const titleWidth = title.scrollWidth;
  if (titleWidth <= availableWidth) return;

  const fontSize = parseFloat(getComputedStyle(title).fontSize);
  const fittedSize = fontSize * (availableWidth - 1) / titleWidth;
  title.style.fontSize = `${Math.max(minimumSize, fittedSize)}px`;
  if (fittedSize < minimumSize) title.style.whiteSpace = 'normal';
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

function showCatalog(trackHistory = true, filters) {
  setRoute({ type: 'catalog' }, trackHistory);
  document.getElementById('page-view').hidden = true; document.getElementById('catalog-view').hidden = false;
  document.title = 'EVE Database — Ship Database'; window.scrollTo(0, 0); renderCatalog(Boolean(filters), filters);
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
list.addEventListener('error', event => {
  const image = event.target;
  if (!image.matches?.('.directory-ship-icon[data-catalog-fallback]')) return;
  const fallback = image.dataset.catalogFallback;
  if (fallback) {
    image.removeAttribute('data-catalog-fallback');
    image.src = fallback;
  } else {
    image.replaceWith(image.dataset.catalogInitials);
  }
}, true);
list.addEventListener('click', event => {
  const openId = event.target.closest('[data-open]')?.dataset.open;
  if (openId) openPage(openId);
});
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
catalogTabList.addEventListener('click', event => {
  const tab = event.target.closest('[data-catalog-tab]');
  if (!tab || tab.dataset.catalogTab === selectedCatalogTab) return;
  selectedCatalogTab = tab.dataset.catalogTab;
  const factionFilter = document.getElementById('faction-filter');
  if (factionFilter.value && catalogTabForFaction(factionFilter.value) !== selectedCatalogTab) factionFilter.value = '';
  hideShipHoverTooltip();
  renderCatalog();
});
catalogTabList.addEventListener('keydown', event => {
  const index = catalogTabs.indexOf(event.target);
  if (index < 0) return;
  const next = {
    ArrowLeft: (index + catalogTabs.length - 1) % catalogTabs.length,
    ArrowRight: (index + 1) % catalogTabs.length,
    Home: 0,
    End: catalogTabs.length - 1
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  catalogTabs[next].focus();
  catalogTabs[next].click();
});
document.getElementById('search').addEventListener('input', () => renderCatalog(true));
document.getElementById('faction-filter').addEventListener('change', () => renderCatalog(true));
document.getElementById('class-filter').addEventListener('change', () => renderCatalog(true));
let activePageId = null;
showDatabase('home', false);
warmShipPreviewEngine(databaseHub);
startCharacterProfiles();
const desktopSettings = document.getElementById('desktop-app-settings');
if (window.eveDesktop?.getVersion) {
  void window.eveDesktop.getVersion().then(version => {
    if (!version) return;
    const label = document.getElementById('app-version');
    label.textContent = `Version ${version}`;
    label.hidden = false;
  }).catch(error => console.warn('Could not load app version', error));
}
for (const [id, action] of [
  ['check-app-updates', window.eveDesktop?.checkForUpdates],
  ['open-model-packs', window.eveDesktop?.openModelPacks]
]) {
  if (!action) continue;
  const button = document.getElementById(id);
  desktopSettings.hidden = button.hidden = false;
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

