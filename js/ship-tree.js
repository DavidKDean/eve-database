const shipTreeMainClasses = ['Capsule', 'Corvette', 'Frigate', 'Destroyer', 'Cruiser', 'Battlecruiser', 'Battleship'];
let shipTreeSnapshotObserver;
const shipTreeSpecializationOrder = new Map([
  ['Frigate', ['interceptor', 'assault frigate', 'covert ops', 'electronic attack ship', 'logistics frigate']],
  ['Destroyer', ['interdictor', 'command destroyer', 'tactical destroyer']],
  ['Cruiser', ['recon ship', 'heavy assault cruiser', 'heavy interdiction cruiser', 'logistics cruiser']]
]);
const shipTreeReadinessLabels = { ready: 'Can fly', training: 'Skills needed', unknown: 'Requirements unavailable' };
const shipTreeHullIcons = new Map(Object.entries({
  capsule: ['Capsule'],
  rookie: ['Corvette'],
  shuttle: ['Shuttle'],
  frigate: ['Frigate', 'Navy Frigate', 'Interceptor', 'Assault Frigate', 'Covert Ops',
    'Electronic Attack Ship', 'Logistics Frigates', 'Stealth Bomber', 'Prototype Exploration Ship'],
  destroyer: ['Destroyer', 'Navy Destroyer', 'Interdictor', 'Tactical Destroyer', 'Command Destroyer'],
  cruiser: ['Cruiser', 'Navy Cruiser', 'Recon Ship', 'Heavy Assault Cruiser', 'Heavy Interdiction Cruiser',
    'Logistics Cruisers', 'Strategic Cruiser', 'Flag Cruiser'],
  battlecruiser: ['Battlecruiser', 'Navy Battlecruiser', 'Command Ships', 'Combat Battlecruiser', 'Attack Battlecruiser'],
  battleship: ['Battleship', 'Navy Battleship', 'Black Ops', 'Marauder'],
  industrial: ['Hauler', 'ORE Hauler', 'Industrial', 'Transport Ship', 'Blockade Runner', 'Deep Space Transport'],
  freighter: ['Freighter', 'Jump Freighters'],
  miningfrigate: ['Mining Frigate', 'Faction Mining Frigate', 'Expedition Frigate'],
  miningdestroyer: ['Mining Destroyer', 'Faction Mining Destroyer', 'Mining Command Destroyer'],
  miningbarge: ['Mining Barge', 'Exhumer'],
  industrialcommand: ['Industrial Command Ship', 'Expedition Command Ship'],
  capital: ['Dreadnought', 'Navy Dreadnought', 'Lancer Dreadnought', 'Carrier', 'Command Carrier',
    'Force Auxiliary', 'Capital Industrial Ship'],
  supercapital: ['Supercapital'],
  supercarrier: ['Supercarrier'],
  titan: ['Titan']
}).flatMap(([icon, groups]) => groups.map(group => [group, icon])));

function shipTreeReadiness(ship) {
  if (!activeCharacterRanks) return 'unlinked';
  if (ship.page?.noFlightRequirements === true) return 'ready';
  const requirements = (ship.page?.requiredSkills || []).map(entry =>
    readSkillRequirement(typeof entry === 'string' ? entry : entry.name)
  );
  if (!requirements.length || requirements.some(requirement => !requirement.rank)) return 'unknown';
  return requirements.every(requirement => requirement.complete) ? 'ready' : 'training';
}

const shipTreeOmegaBranchCache = new WeakMap();
function shipTreeOmegaBranches(nodes) {
  const cached = shipTreeOmegaBranchCache.get(nodes);
  if (cached) return cached;
  const eligibility = nodes.map(([, , , , , , external, members]) => external ? 0 :
    (members ?? []).reduce((state, [id]) => {
      const requirements = catalogGroupRecords.get(id)?.page.requiredSkills ?? [];
      const requiresOmega = requirements.some(({ name: label }) => {
        const { name, rank } = parseSkillRequirement(label);
        const skill = trainingSkillsByName.get(name.toLowerCase());
        return skill && rank > (alphaSkillLimits.get(skill.id) ?? 0);
      });
      return state | (requiresOmega ? 2 : 1);
    }, 0));
  // Combine the ships reachable from each link, ignoring cross-faction reference links.
  for (let index = nodes.length - 1; index >= 0; index--) {
    const parent = nodes[index][2];
    if (parent !== null && !nodes[index][6] && !nodes[parent][6]) eligibility[parent] |= eligibility[index];
  }
  const branches = nodes.flatMap((node, index) => {
    const parent = node[2];
    return parent !== null && !node[6] && !nodes[parent][6] && eligibility[index] === 2 &&
      (eligibility[parent] !== 2 || nodes[parent][2] === null) ? [index] : [];
  });
  shipTreeOmegaBranchCache.set(nodes, branches);
  return branches;
}

function renderShipTreeHullSkills(groupShips, icon, officialSkills) {
  if (['capsule', 'rookie', 'shuttle'].includes(icon)) return { bars: '', names: [] };
  const hullTypes = {
    frigate: 'Frigate', destroyer: 'Destroyer', cruiser: 'Cruiser',
    battlecruiser: 'Battlecruiser', battleship: 'Battleship',
    miningfrigate: 'Mining Frigate', miningdestroyer: 'Mining Destroyer',
    industrialcommand: 'Industrial Command Ship', freighter: 'Freighter'
  };
  const skills = new Set(officialSkills);
  for (const ship of officialSkills ? [] : groupShips) {
    const hullType = hullTypes[icon] ?? ship.class;
    if (!hullType) continue;
    for (const entry of ship.page?.requiredSkills ?? []) {
      const { name } = parseSkillRequirement(typeof entry === 'string' ? entry : entry.name);
      const family = name.replace(/^(Amarr|Caldari|Gallente|Minmatar|ORE) /, '').replace(/s$/, '');
      if (family === hullType.replace(/s$/, '')) skills.add(name);
    }
  }
  if (!skills.size) return { bars: '', names: [] };
  const rows = [...skills].map(name => {
    const rank = readLearnedSkillRank(name);
    const label = escapeHtml(activeCharacterRanks ? `${name} · ${rank}/5` : `${name} · No pilot selected`);
    const segments = masteryLevels.map((_, index) => `<i class="${index < rank ? 'is-trained' : ''}"></i>`).join('');
    return `<span class="ship-tree-hull-skill" role="img" aria-label="${label}">${segments}</span>`;
  }).join('');
  return { bars: `<div class="ship-tree-hull-skills">${rows}</div>`, names: [...skills] };
}

function renderShipTreeGroup(name, groupShips, navy = false, factionId) {
  const shipsWithReadiness = groupShips.map(ship => [ship, shipTreeReadiness(ship)]);
  const hasFlyableShip = shipsWithReadiness.some(([, readiness]) => readiness === 'ready');
  const hullIcon = shipTreeHullIcons.get(name) ?? shipTreeHullIcons.get(groupShips[0]?.class);
  const groupDetails = eveShipTreeGroupDetails[name];
  const hullSkills = hullIcon && renderShipTreeHullSkills(groupShips, hullIcon, groupDetails?.skillGroups[factionId]);
  const hullImage = hullIcon ? `<img src="${localArtwork(`assets/icons/ship_tree/groupicons/${hullIcon}_64.png`)}" alt="">` : '';
  const skillNames = hullSkills?.names ?? [];
  const hullSymbol = hullIcon ? `<span class="ship-tree-hull-symbol" role="img" aria-label="${escapeHtml(name)}" tabindex="0">${hullImage}</span>` : '';
  const characteristics = (groupDetails?.characteristics ?? []).map(([label, icon]) =>
    `<img src="${localArtwork(`assets/icons/ship_characteristics/${icon}`)}" alt="${escapeHtml(label)}" title="${escapeHtml(label)}">`).join('');
  const tooltipSkills = skillNames.map(skill => {
    const label = escapeHtml(skill);
    return `<li><button type="button" class="ship-reference" data-skill-reference="${label}" ${skillDetailsTriggerAttributes}>${label}</button>${activeCharacterRanks ? renderSkillDiodes(5, readLearnedSkillRank(skill)) : ''}</li>`;
  }).join('');
  const tooltip = hullIcon ? `<template class="ship-tree-hull-tooltip">
    <div class="hull-tooltip-header">${hullImage}<div><strong>${escapeHtml(name)}</strong>
      ${characteristics ? `<div class="ship-hover-characteristics">${characteristics}</div>` : ''}</div></div>
    ${groupDetails?.description ? `<p>${escapeHtml(groupDetails.description)}</p>` : ''}
    ${tooltipSkills ? `<h4>Ship group bonus skills</h4><ul>${tooltipSkills}</ul>
      <p class="hull-tooltip-note">Train these skills to unlock bonuses for ships in this group.</p>` : ''}
  </template>` : '';
  return `<section class="ship-tree-group" data-tree-ready="${hasFlyableShip}" data-tree-navy="${navy}">
    <h3>${escapeHtml(name)}</h3>
    ${hullSymbol}
    ${tooltip}
    ${hullSkills?.bars ?? ''}
    <ul>${shipsWithReadiness.map(([ship, readiness]) => {
      const localIcon = window.sdeCatalogIconFiles?.[ship.typeId];
      const image = ship.catalogIcon || (localIcon && `assets/ships/ship_catalog/${localIcon}`);
      const readinessLabel = shipTreeReadinessLabels[readiness];
      const masteryTier = activeCharacterRanks
        ? masteryLevels.findLast(tier => {
          const groups = ship.page?.masteryTiers?.find(entry => entry.tier === tier)?.groups;
          const skills = groups?.flatMap(group => group.skills ?? []) ?? [];
          return skills.length > 0 && skills.every(skill => readSkillRequirement(skill).complete);
        })
        : undefined;
      const description = [ship.name, readinessLabel, masteryTier && `Mastery ${masteryTier}`].filter(Boolean).join(', ');
      return `<li><button type="button" class="ship-tree-node" ${ship.id ? `data-database-ship="${escapeHtml(ship.id)}"` : 'disabled'}
        data-tree-readiness="${readiness}" aria-label="${escapeHtml(description)}">
        ${shipSnapshotImage(ship, 'ship-tree-icon', image, { defer: true })}
        <span class="ship-tree-node-name">${escapeHtml(ship.name)}</span>
        <span class="ship-tree-mastery" aria-hidden="true"><img src="${localArtwork(`assets/icons/mastery/classes_mastery_masterysmall${masteryLevels.indexOf(masteryTier) + 1}.png`)}" alt=""></span>
      </button></li>`;
    }).join('')}</ul>
  </section>`;
}

function shipTreeVariantRank(name, order) {
  const normalized = name.toLowerCase();
  if (/\bnavy\b/.test(normalized)) return 0;
  const index = order.findIndex(group => normalized === group || normalized === `${group}s`);
  return index < 0 ? order.length + 1 : index + 1;
}

function shipTreeSubgroup(ship) {
  const subgroup = ship.subgroup || '';
  if (ship.class === 'Frigate' && subgroup === 'Stealth Bombers') return 'Covert Ops';
  if (ship.faction === 'Minmatar Republic' && subgroup.startsWith('Faction ') &&
    (/\bFleet Issue$/.test(ship.name) || ship.name.startsWith('Republic Fleet '))) {
    return `Navy ${subgroup}`;
  }
  return subgroup;
}

function renderShipTreeLanes(factionShips) {
  const classes = new Map();
  for (const ship of [...factionShips].sort((a, b) => a.name.localeCompare(b.name))) {
    const shipClass = ship.class || 'Uncategorized';
    if (!classes.has(shipClass)) classes.set(shipClass, new Map());
    const subgroups = classes.get(shipClass);
    const subgroup = shipTreeSubgroup(ship);
    if (!subgroups.has(subgroup)) subgroups.set(subgroup, []);
    subgroups.get(subgroup).push(ship);
  }
  return [...classes.keys()].sort(compareShipClasses).map(name => {
    const subgroups = classes.get(name);
    const baseGroups = [...subgroups.keys()].filter(group => !group || /^Tech 1\b/i.test(group));
    if (!baseGroups.length) baseGroups.push(subgroups.keys().next().value);
    const baseShips = baseGroups.flatMap(group => subgroups.get(group)).sort((a, b) => a.name.localeCompare(b.name));
    const order = shipTreeSpecializationOrder.get(name) || [];
    const variants = [...subgroups].filter(([group]) => !baseGroups.includes(group)).sort(([a], [b]) =>
      shipTreeVariantRank(a, order) - shipTreeVariantRank(b, order) || a.localeCompare(b)
    );
    return `<div class="ship-tree-lane" data-tree-class="${escapeHtml(name)}">
      ${renderShipTreeGroup(name, baseShips)}
      ${variants.length ? `<div class="ship-tree-branch">${variants.map(([group, groupShips]) =>
        renderShipTreeGroup(group, groupShips, /\bnavy\b/i.test(group))
      ).join('')}</div>` : ''}
    </div>`;
  }).join('');
}

function drawShipTreeConnections(map) {
  const layer = map.querySelector('.ship-tree-lines');
  const connectors = document.createDocumentFragment();
  const markers = document.createDocumentFragment();
  function connector(className, ready) {
    const line = document.createElement('span');
    line.className = className;
    line.dataset.treeReady = ready;
    connectors.append(line);
    return line;
  }

  function segment(x1, y1, x2, y2, ready) {
    const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
    if (!length) return;
    const line = connector('ship-tree-line', ready);
    line.style.left = `${Math.min(x1, x2)}px`;
    line.style.top = `${Math.min(y1, y2) - 1}px`;
    line.style.width = `${length}px`;
    if (x1 === x2) line.style.transform = 'rotate(90deg)';
  }

  function turn(start, end, ready, shape) {
    const line = connector('ship-tree-turn', ready);
    line.dataset.treeTurn = shape;
    line.style.left = `${start.x}px`;
    line.style.top = `${end.y - 1}px`;
    line.style.width = `${end.x - start.x + 1}px`;
    line.style.height = `${start.y - end.y + 2}px`;
  }

  function classAnchor(group, fromRight) {
    const tiles = [...group.querySelectorAll('li')];
    const first = tiles[0];
    const tile = fromRight ? tiles.findLast(item => item.offsetTop === first.offsetTop) : first;
    const symbol = !fromRight && group.querySelector('.ship-tree-hull-symbol');
    return {
      x: group.offsetLeft + (symbol ? symbol.offsetLeft + symbol.offsetWidth / 2
        : tile.offsetLeft + (fromRight ? tile.offsetWidth : 0)),
      y: group.offsetTop + (symbol ? symbol.offsetTop + symbol.offsetHeight / 2
        : tile.offsetTop + Math.round(tile.offsetHeight / 2))
    };
  }

  let previousBase;
  let previousClass = -1;
  for (const lane of map.querySelectorAll('.ship-tree-lane')) {
    const base = lane.firstElementChild;
    const classIndex = shipTreeMainClasses.indexOf(lane.dataset.treeClass);
    const baseAnchor = classAnchor(base, false);
    const spineX = baseAnchor.x - 12;
    const groups = [...lane.querySelectorAll('.ship-tree-branch > .ship-tree-group')];
    if (previousBase && classIndex > 0 && classIndex === previousClass + 1) {
      const start = classAnchor(previousBase, true);
      const ready = base.dataset.treeReady;
      if (start.y > baseAnchor.y) {
        const cornerSize = 34;
        const turnStart = { x: spineX - cornerSize + 1, y: start.y };
        const turnEnd = { x: spineX, y: start.y - cornerSize + 2 };
        segment(start.x, start.y, turnStart.x, start.y, ready);
        turn(turnStart, turnEnd, ready, 'corner');
        segment(spineX, turnEnd.y, spineX, baseAnchor.y, ready);
        if (!groups.length) segment(spineX, baseAnchor.y, baseAnchor.x, baseAnchor.y, ready);
      } else {
        segment(start.x, start.y, baseAnchor.x, start.y, ready);
      }
    }
    previousBase = base;
    previousClass = classIndex;

    if (!groups.length) continue;
    segment(spineX, baseAnchor.y, baseAnchor.x, baseAnchor.y, base.dataset.treeReady);
    let previousY;
    let spineReady = false;
    // Draw from the top back down so each section reflects the groups it leads to.
    for (const group of [...groups].reverse()) {
      const { x, y } = classAnchor(group, false);
      const navy = group.dataset.treeNavy === 'true';
      const junctionY = navy ? y : y + 18;
      const ready = group.dataset.treeReady === 'true';
      if (navy) {
        segment(spineX, y, x, y, ready);
      } else {
        turn({ x: spineX, y: junctionY }, { x, y }, ready, 'branch');
      }
      if (previousY !== undefined) segment(spineX, previousY, spineX, junctionY, spineReady);
      spineReady ||= ready;
      previousY = junctionY;
    }
    segment(spineX, previousY, spineX, baseAnchor.y, spineReady);

    if (lane.dataset.treeClass === 'Frigate') {
      const interceptors = groups.find(group => /^interceptors?$/i.test(group.querySelector('h3').textContent));
      const navy = interceptors?.previousElementSibling;
      if (navy?.dataset.treeNavy === 'true') {
        const omega = document.createElement('img');
        omega.className = 'ship-tree-omega';
        omega.src = 'assets/icons/ship_tree/eveicon_service_icons_omega_16px.webp';
        omega.alt = 'Omega required';
        omega.style.left = `${spineX}px`;
        omega.style.top = `${(interceptors.offsetTop + interceptors.offsetHeight + navy.offsetTop) / 2}px`;
        markers.append(omega);
      }
    }
  }
  layer.append(connectors);
  map.append(markers);
}

function setShipTreeZoom(panel, zoom, anchor) {
  hideShipHoverTooltip();
  const viewport = panel.querySelector('.ship-tree-viewport');
  const canvas = panel.querySelector('.ship-tree-canvas');
  const map = panel.querySelector('.ship-tree-map');
  const previous = Number(viewport.dataset.zoom) || 1;
  const mapPoint = anchor && {
    x: (viewport.scrollLeft + anchor.x) / previous,
    y: (viewport.scrollTop + anchor.y - canvas.offsetHeight) / previous
  };
  canvas.style.width = `${Math.ceil(map.offsetWidth * zoom)}px`;
  canvas.style.height = `${Math.ceil(map.offsetHeight * zoom)}px`;
  map.style.transform = `scale(${zoom})`;
  viewport.dataset.zoom = zoom;
  panel.querySelector('.ship-tree-scale').textContent = `${Math.round(zoom * 100)}%`;
  if (mapPoint) {
    viewport.scrollLeft = mapPoint.x * zoom - anchor.x;
    viewport.scrollTop = canvas.offsetHeight + mapPoint.y * zoom - anchor.y;
  } else {
    const startY = map.dataset.startY === undefined
      ? viewport.scrollHeight
      : Number(map.dataset.startY) * zoom - viewport.clientHeight / 2;
    viewport.scrollTo(0, startY);
  }
}

// Each entry uses a ship on the rightmost tile edge of its branch.
const shipTreeEmpireEdges = {
  'Amarr Empire': ['Impairor', 'Purifier', 'Confessor', 'Sacrilege', 'Damnation', 'Abaddon'],
  'Caldari State': ['Ibis', 'Manticore', 'Jackdaw', 'Cerberus', 'Vulture', 'Raven'],
  'Gallente Federation': ['Velator', 'Nemesis', 'Hecate', 'Deimos', 'Eos', 'Hyperion'],
  'Minmatar Republic': ['Reaper', 'Hound', 'Svipul', 'Vagabond', 'Sleipnir', 'Tempest']
};

function tightenEmpireConnection(points, nodes, viewport, capsuleSpace, fromGroup, toGroup, edgeShip, measureToGroup = false) {
  const findGroup = name => nodes.findIndex(node => !node[6] && eveShipTreeGroups[node[3]] === name);
  const start = findGroup(fromGroup);
  let branch = findGroup(toGroup);
  const destination = branch;
  if (start < 0 || branch < 0) return;

  while (nodes[branch][2] !== start) {
    branch = nodes[branch][2];
    if (branch === null) return;
  }
  if (points[branch][1] !== points[start][1]) return;

  const moving = new Set([branch]);
  for (const parent of moving) nodes.forEach((node, i) => {
    if (node[2] === parent) moving.add(i);
  });
  const edgeGroup = nodes.findIndex(node => !node[6] && node[7]?.some(([, name]) => name === edgeShip));
  if (edgeGroup < 0 || moving.has(edgeGroup)) return;
  const members = nodes[edgeGroup][7];
  const column = members.findIndex(([, name]) => name === edgeShip) % Math.min(nodes[edgeGroup][5], members.length);
  const leftEdge = points[edgeGroup][0] + 21 + column * 107 + 105;
  const originalGap = points[measureToGroup ? destination : branch][0] - leftEdge;
  spaceTreeGap(points, moving, viewport, capsuleSpace, originalGap);
}

function spaceTreeGap(points, moving, viewport, capsuleSpace, originalGap, allowExpansion = false) {
  const minX = Math.min(...points.map(([x]) => x));
  const ys = points.map(([, y]) => y);
  const height = Math.max(...ys) - Math.min(...ys) + 442;
  let reduction = 0;
  for (let attempt = 0; attempt < 8; attempt++) {
    const maxX = Math.max(...points.map(([x], index) => x - (moving.has(index) ? reduction : 0)));
    const width = maxX - minX + capsuleSpace + 726;
    const zoom = shipTreeFitZoom(viewport, width, height, .4);
    if (!zoom) return;
    const adjustment = Math.round(originalGap - 48 / zoom);
    reduction = allowExpansion ? adjustment : Math.max(0, adjustment);
  }
  // Translate the entire branch so only its connection to the main bar changes length.
  for (const index of moving) points[index][0] -= reduction;
}

const shipTreePirateFactions = new Set([
  'Angel Cartel', 'Blood Raiders', 'Deathless Circle', 'Guristas', "Mordu's Legion",
  "Sansha's Nation", 'Serpentis', 'Servant Sisters of EVE'
]);

function tightenPirateTree(points, nodes, viewport, capsuleSpace, startIndex) {
  const gaps = [];
  let parent = startIndex;
  const row = nodes[startIndex][1];
  // Follow the main row. Emblem links attach to it at matching coordinates.
  while (true) {
    const branch = nodes.findIndex(node => node[2] === parent && node[1] === row && !node[6]);
    if (branch < 0) break;
    if (nodes[parent][7]?.length) {
      const moving = new Set([branch]);
      for (const root of moving) nodes.forEach((node, index) => {
        if (node[2] === root) moving.add(index);
        if (node[6] && node[0] === nodes[root][0] && node[3] === nodes[root][3]) moving.add(index);
      });
      const tileCount = Math.min(nodes[parent][5], nodes[parent][7].length);
      gaps.push({ parent, branch, moving, tileEdge: 126 + (tileCount - 1) * 107 });
    }
    parent = branch;
  }
  // A narrower tree can raise minimum zoom, so recheck against the new width.
  for (let pass = 0; pass < 8; pass++) {
    for (const { parent, branch, moving, tileEdge } of gaps) {
      const gap = points[branch][0] - points[parent][0] - tileEdge;
      spaceTreeGap(points, moving, viewport, capsuleSpace, gap);
    }
  }
}

function alignSistersExpeditionBranch(points, nodes) {
  const shipIndex = name => nodes.findIndex(node => !node[6] && node[7]?.some(([, ship]) => ship === name));
  const stratios = shipIndex('Stratios');
  const nestor = shipIndex('Nestor');
  const odysseus = shipIndex('Odysseus');
  if (stratios < 0 || nestor < 0 || odysseus < 0) return;

  const gapCenter = (points[stratios][0] + 126 + points[nestor][0]) / 2;
  const shift = Math.round(gapCenter - 21 - 105 / 2 - points[odysseus][0]);
  const branch = new Set([nodes[odysseus][2]]);
  for (const index of branch) {
    points[index][0] += shift;
    nodes.forEach((node, child) => {
      if (node[2] === index) branch.add(child);
    });
  }
}

function spaceOtherFactionTree(points, nodes, viewport, capsuleSpace) {
  function descendants(root) {
    const branch = new Set([root]);
    for (const parent of branch) nodes.forEach((node, index) => {
      if (node[2] === parent) branch.add(index);
    });
    return branch;
  }

  const gaps = [];
  nodes.forEach(([x, y, , , , , , members], parent) => {
    if (!members?.length) return;
    const branches = nodes.flatMap((node, index) => node[2] === parent && node[1] === y && node[0] > x ? [index] : []);
    if (!branches.length) return;
    const source = new Set([...descendants(parent)].filter(index => nodes[index][1] <= y));
    for (const branch of branches) {
      const moving = descendants(branch);
      for (const index of moving) source.delete(index);
      gaps.push({ branch, moving, source });
    }
  });

  // Recheck after translating branches because the map width also controls minimum zoom.
  for (let pass = 0; pass < 8; pass++) {
    for (const { branch, moving, source } of gaps) {
      const rightEdge = Math.max(...[...source].flatMap(index => {
        const [, , , , , columns, external, members] = nodes[index];
        return !external && members?.length ? [points[index][0] + 126 + (Math.min(columns, members.length) - 1) * 107] : [];
      }));
      spaceTreeGap(points, moving, viewport, capsuleSpace, points[branch][0] - rightEdge, true);
    }
  }
}

function visibleTreeLineCenter([px, py], [x, y], masks) {
  const dx = x - px;
  const dy = y - py;
  if (!dx && !dy) return null;
  let visible = [[0, 1]];
  for (const { left, right, top, bottom } of masks) {
    let start = 0;
    let end = 1;
    for (const [origin, delta, min, max] of [[px, dx, left, right], [py, dy, top, bottom]]) {
      if (!delta) {
        if (origin < min || origin > max) end = -1;
        continue;
      }
      const a = (min - origin) / delta;
      const b = (max - origin) / delta;
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
    }
    if (start >= end) continue;
    visible = visible.flatMap(([from, to]) => {
      if (to <= start || from >= end) return [[from, to]];
      const pieces = [];
      if (from < start) pieces.push([from, start]);
      if (to > end) pieces.push([end, to]);
      return pieces;
    });
  }
  if (!visible.length) return null;
  const [from, to] = visible.reduce((longest, piece) => piece[1] - piece[0] > longest[1] - longest[0] ? piece : longest);
  const midpoint = (from + to) / 2;
  return [px + dx * midpoint, py + dy * midpoint];
}

function renderOfficialShipTree(map, tree, catalog, viewport) {
  map.classList.add('ship-tree-official');
  map.replaceChildren();
  const capsule = catalog.get(670);
  const startIndex = tree.nodes.findIndex(([, , parent, group]) => parent === null && !group);
  const showCapsule = capsule && startIndex >= 0 && !tree.nodes.some(node => node[7]?.some(([id]) => id === 670));
  const capsuleSpace = showCapsule ? 170 : 0;
  const positions = tree.nodes.map(([x, y]) => [Math.round(x * 560), Math.round(y * 420)]);
  const empireEdges = shipTreeEmpireEdges[tree.name];
  if (empireEdges) {
    const [corvette, frigate, destroyer, cruiser, battlecruiser, battleship] = empireEdges;
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Destroyer', 'Cruiser', destroyer);
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Cruiser', 'Battlecruiser', cruiser);
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Battlecruiser', 'Battleship', battlecruiser);
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Battleship', 'Dreadnought', battleship);
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Frigate', 'Destroyer', frigate);
    tightenEmpireConnection(positions, tree.nodes, viewport, capsuleSpace, 'Corvette', 'Frigate', corvette, true);
  }
  if (startIndex >= 0 && shipTreePirateFactions.has(tree.name)) {
    tightenPirateTree(positions, tree.nodes, viewport, capsuleSpace, startIndex);
    if (tree.name === 'Servant Sisters of EVE') alignSistersExpeditionBranch(positions, tree.nodes);
  } else if (!empireEdges && tree.name !== 'ORE') {
    spaceOtherFactionTree(positions, tree.nodes, viewport, capsuleSpace);
  }
  const minX = Math.min(...positions.map(([x]) => x));
  const minY = Math.min(...positions.map(([, y]) => y));
  const points = positions.map(([x, y]) => [x - minX + 36 + capsuleSpace, y - minY + 221]);
  const width = Math.max(...points.map(([x]) => x)) + 690;
  const height = Math.max(...points.map(([, y]) => y)) + 221;
  if (empireEdges) {
    const groupIndex = name => tree.nodes.findIndex(node => !node[6] && eveShipTreeGroups[node[3]] === name);
    for (const [baseGroup, upperGroup, anchorGroup, targetGroup] of [
      ['Freighter', 'Jump Freighters', 'Jump Freighters', 'Dreadnought'],
      ['Hauler', 'Transport Ship', 'Hauler', 'Battlecruiser']
    ]) {
      const base = groupIndex(baseGroup);
      const upper = groupIndex(upperGroup);
      const target = groupIndex(targetGroup);
      const elbow = tree.nodes[upper]?.[2];
      if (base < 0 || target < 0 || tree.nodes[elbow]?.[2] !== base) continue;
      const anchor = anchorGroup === baseGroup ? base : upper;
      const shift = points[target][0] - points[anchor][0];
      for (const index of [base, elbow, upper]) points[index][0] += shift;
    }
  }
  const seen = new Set();
  const cards = [];
  const links = [];
  const capsuleDestination = showCapsule && empireEdges
    ? tree.nodes.findIndex(node => node[2] === startIndex && eveShipTreeGroups[node[3]] === 'Corvette')
    : -1;
  if (showCapsule) {
    const [x, y] = points[startIndex];
    cards.push(`<div class="tree-coordinate tree-capsule-start" data-tree-x="${x - capsuleSpace}" data-tree-y="${y}" data-tree-columns="1">${renderShipTreeGroup('Capsule', [capsule])}</div>`);
  }
  tree.nodes.forEach(([, , parent, group, faction, columns, external, members], index) => {
    const [x, y] = points[index];
    if (parent !== null && index !== capsuleDestination) {
      const [px, py] = points[parent];
      const isExternalDiagonal = external && px !== x && py !== y;
      if (!isExternalDiagonal && (px !== x || py !== y)) {
        links.push(`<path d="M ${px} ${py} L ${x} ${y}"/>`);
      }
    }
    if (!group) return;
    const key = [x, y, group, faction].join('/');
    if (seen.has(key)) return;
    seen.add(key);
    const label = eveShipTreeGroups[group];
    if (external) {
      const target = eveShipTreeFactions[faction]?.name;
      if (target) {
        const name = escapeHtml(target);
        const emblem = catalogFactionEmblem(target) || `<span aria-hidden="true">${name[0]}</span>`;
        cards.push(`<button type="button" class="tree-faction-link" data-tree-x="${x}" data-tree-y="${y}" data-tree-faction-link="${name}" data-faction-tooltip="${name}" aria-label="${name}">${emblem}</button>`);
      }
      return;
    }
    const groupShips = members.map(([id, name]) => catalog.get(id) ?? { name, typeId: id });
    if (!groupShips.length) return;
    cards.push(`<div class="tree-coordinate" data-tree-x="${x}" data-tree-y="${y}" data-tree-columns="${Math.min(columns, groupShips.length)}">${renderShipTreeGroup(label, groupShips, /^Navy\b/.test(label), faction)}</div>`);
  });
  map.style.width = `${width}px`;
  map.style.height = `${height}px`;
  map.insertAdjacentHTML('beforeend', `<svg class="tree-topology-lines" width="${width}" height="${height}" aria-hidden="true">
    <defs><mask id="ship-tree-line-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" stroke="none">
      <rect width="${width}" height="${height}" fill="white"/>
    </mask></defs>
    <g mask="url(#ship-tree-line-mask)">${links.join('')}</g>
  </svg>${cards.join('')}`);
  const lineMask = map.querySelector('#ship-tree-line-mask');
  const linePaths = lineMask.closest('svg').querySelector('g');
  const coordinates = [...map.querySelectorAll('[data-tree-x]')];
  // Set every card's horizontal layout before reading any dimensions.
  for (const card of coordinates) {
    card.style.left = card.dataset.treeX + 'px';
    if (card.dataset.treeColumns) card.style.setProperty('--tree-columns', card.dataset.treeColumns);
  }
  const layout = coordinates.map(card => {
    const tiles = card.querySelector('.ship-tree-group ul');
    const symbol = card.querySelector('.ship-tree-hull-symbol');
    const symbolHeight = symbol?.offsetHeight;
    const centerY = tiles ? tiles.offsetTop + (symbolHeight ?? tiles.offsetHeight) / 2 : card.offsetHeight / 2;
    const top = Number(card.dataset.treeY) - centerY;
    return { card, tiles, symbol, centerY, symbolHeight, top };
  });
  for (const { card, tiles, symbol, centerY, symbolHeight, top } of layout) {
    card.style.top = (tiles ? top : card.dataset.treeY) + 'px';
    if (symbol) symbol.parentElement.style.setProperty('--hull-symbol-top', `${centerY - symbolHeight / 2}px`);
  }
  const gaps = document.createDocumentFragment();
  const connectors = document.createDocumentFragment();
  for (const { card, tiles, symbol, top } of layout) {
    if (symbol) {
      const symbolGap = document.createElementNS(lineMask.namespaceURI, 'rect');
      symbolGap.setAttribute('x', card.offsetLeft + symbol.offsetLeft);
      symbolGap.setAttribute('y', top + symbol.offsetTop);
      symbolGap.setAttribute('width', symbol.offsetWidth);
      symbolGap.setAttribute('height', symbol.offsetHeight);
      symbolGap.setAttribute('fill', 'black');
      gaps.append(symbolGap);
    }
    if (card.classList.contains('tree-capsule-start')) {
      const connector = document.createElementNS(lineMask.namespaceURI, 'path');
      const y = Number(card.dataset.treeY);
      const endX = points[capsuleDestination >= 0 ? capsuleDestination : startIndex][0];
      const tileRight = tiles.offsetLeft + tiles.offsetWidth;
      if (capsuleDestination >= 0) {
        const zoom = shipTreeFitZoom(viewport, width, height, .4);
        if (zoom > 0) card.style.left = `${Math.max(card.offsetLeft, Math.round(endX - 48 / zoom - tileRight))}px`;
      }
      connector.setAttribute('d', `M ${card.offsetLeft + tileRight} ${y} H ${endX}`);
      connectors.append(connector);
      continue;
    }
    const gap = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // Begin at the ship tiles so the vertical branch beside the group stays visible.
    const leadingInset = tiles?.offsetLeft ?? 0;
    gap.setAttribute('x', card.offsetLeft + leadingInset);
    gap.setAttribute('y', top);
    gap.setAttribute('width', tiles ? tiles.offsetWidth : card.offsetWidth);
    gap.setAttribute('height', card.offsetHeight);
    gap.setAttribute('fill', 'black');
    gaps.append(gap);
    if (tiles && leadingInset) {
      // Diagonal branches end at the group anchor. Bridge the padding to the frame.
      const connector = document.createElementNS(gap.namespaceURI, 'path');
      connector.setAttribute('d', `M ${card.dataset.treeX} ${card.dataset.treeY} h ${leadingInset}`);
      connectors.append(connector);
    }
  }
  lineMask.append(gaps);
  linePaths.append(connectors);
  const masks = [...lineMask.querySelectorAll('rect[fill="black"]')].map(({ x, y, width, height }) => {
    const left = x.baseVal.value;
    const top = y.baseVal.value;
    return { left, top, right: left + width.baseVal.value, bottom: top + height.baseVal.value };
  });
  for (const index of shipTreeOmegaBranches(tree.nodes)) {
    const center = visibleTreeLineCenter(points[tree.nodes[index][2]], points[index], masks);
    if (!center) continue;
    const omega = document.createElement('span');
    omega.className = 'ship-tree-omega-lock';
    omega.setAttribute('role', 'img');
    omega.setAttribute('aria-label', 'Omega required');
    omega.title = 'Omega required';
    omega.style.left = `${center[0]}px`;
    omega.style.top = `${center[1]}px`;
    map.append(omega);
  }
  const startGroup = map.querySelector('.tree-capsule-start') ?? map.querySelector('.tree-coordinate[data-tree-y]');
  map.dataset.startY = startGroup?.dataset.treeY ?? 0;
}
function stopShipTreeSnapshotLoading() {
  shipTreeSnapshotObserver?.disconnect();
  shipTreeSnapshotObserver = undefined;
}

function renderShipTreeFaction(panel, factionShips, tree, catalog) {
  stopShipTreeSnapshotLoading();
  const viewport = panel.querySelector('.ship-tree-viewport');
  const map = panel.querySelector('.ship-tree-map');
  map.classList.remove('ship-tree-official');
  map.style.width = '';
  map.style.height = '';
  delete map.dataset.startY;
  if (tree) {
    renderOfficialShipTree(map, tree, catalog, viewport);
  } else {
    map.innerHTML = `<div class="ship-tree-lines" aria-hidden="true"></div>${renderShipTreeLanes(factionShips)}`;
    drawShipTreeConnections(map);
    const capsule = map.querySelector('[data-tree-class="Capsule"] .ship-tree-node[data-database-ship="capsule"]');
    if (capsule) {
      const lane = capsule.closest('.ship-tree-lane');
      const group = capsule.closest('.ship-tree-group');
      map.dataset.startY = lane.offsetTop + group.offsetTop + capsule.offsetTop + capsule.offsetHeight / 2;
    }
  }
  for (const image of map.querySelectorAll('img:not(.ship-tree-icon)')) {
    image.addEventListener('error', () => { image.hidden = true; });
    if (image.complete && !image.naturalWidth) image.hidden = true;
  }
  setShipTreeZoom(panel, Number(viewport.dataset.zoom) || .54);
  const observer = new IntersectionObserver((entries) => {
    if (shipTreeSnapshotObserver !== observer) return;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      const image = target.querySelector('.ship-tree-icon');
      const { snapshotSrc, shipSnapshot } = image.dataset;
      if (snapshotSrc) {
        image.addEventListener('load', () => { image.hidden = false; });
        image.addEventListener('error', () => {
          image.hidden = true;
          if (shipSnapshot) void applyShipSnapshot(image, shipSnapshot);
        }, { once: true });
        image.src = snapshotSrc;
      } else if (shipSnapshot) {
        void applyShipSnapshot(image, shipSnapshot);
      }
    }
  }, { root: viewport });
  shipTreeSnapshotObserver = observer;
  for (const image of map.querySelectorAll('.ship-tree-icon')) observer.observe(image.parentElement);
}

const treeTypeId = ship => ship.typeId ?? eveShipTypeIds.get(ship.name.toLowerCase());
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

function shipTreeFitZoom(viewport, width, height, maxZoom = 1) {
  return Math.min(maxZoom, viewport.clientWidth / width, viewport.clientHeight / height);
}

function bindShipTreeViewport(panel) {
  const viewport = panel.querySelector('.ship-tree-viewport');
  const map = panel.querySelector('.ship-tree-map');
  const fitZoom = () => shipTreeFitZoom(viewport, map.offsetWidth, map.offsetHeight);
  const zoomBy = (factor, anchor) => {
    const current = Number(viewport.dataset.zoom);
    const next = Math.max(Math.min(.4, fitZoom()), Math.min(1.6, current * factor));
    if (next !== current) setShipTreeZoom(panel, next, anchor);
  };
  panel.addEventListener('click', event => {
    const zoomAction = event.target.closest('[data-tree-zoom]')?.dataset.treeZoom;
    if (!zoomAction) return;
    if (zoomAction === 'fit') {
      setShipTreeZoom(panel, fitZoom());
      return;
    }
    zoomBy(zoomAction === 'in' ? 1.2 : 1 / 1.2, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 });
  });
  viewport.addEventListener('wheel', event => {
    if (!event.deltaY || event.shiftKey) return;
    event.preventDefault();
    let delta = event.deltaY;
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 16;
    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= viewport.clientHeight;
    const bounds = viewport.getBoundingClientRect();
    zoomBy(1.2 ** (-delta / 100), {
      x: event.clientX - bounds.left - viewport.clientLeft,
      y: event.clientY - bounds.top - viewport.clientTop
    });
  }, { passive: false });
  let drag;
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: viewport.scrollLeft, top: viewport.scrollTop
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-dragging');
  });
  viewport.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
    viewport.scrollTop = drag.top + drag.y - event.clientY;
  });
  viewport.addEventListener('lostpointercapture', () => {
    drag = undefined;
    viewport.classList.remove('is-dragging');
  });
}

let shipTreeDirectory;
function buildShipTreeDirectory() {
  const official = new Map(Object.values(eveShipTreeFactions)
    .filter(tree => tree.nodes.some(node => node[7]?.length))
    .map(tree => [tree.name, tree]));
  const catalog = new Map();
  const factions = new Map();
  const capsule = ships.find(ship => ship.id === 'capsule' && !ship.isCatalogHidden);
  for (const ship of ships) {
    if (ship.isCatalogHidden) continue;
    catalog.set(treeTypeId(ship), ship);
    if (ship === capsule) continue;
    const faction = ship.faction || 'Unassigned';
    if (!factions.has(faction)) factions.set(faction, []);
    factions.get(faction).push(ship);
  }
  for (const name of official.keys()) if (!factions.has(name)) factions.set(name, []);
  const factionGroups = groupShipFactionFilters(factions);
  const options = factionGroups.flatMap(([, names]) => names);
  return { official, catalog, factions, capsule, factionGroups, options };
}

function renderShipTree() {
  shipTreeDirectory ??= buildShipTreeDirectory();
  const { official, catalog, factions, capsule, factionGroups, options } = shipTreeDirectory;
  databaseContent.innerHTML = `<section class="ship-tree" aria-label="Ship Tree" tabindex="-1">
    ${options.length ? `<div class="ship-tree-toolbar">
      <div class="ship-tree-faction" role="group" aria-label="Faction">
        ${renderShipFactionFilterGroups(factionGroups)}
      </div>
      <div class="ship-tree-zoom" role="group" aria-label="Zoom controls">
        <button type="button" class="quiet-button" data-tree-zoom="out" aria-label="Zoom out">−</button>
        <span class="ship-tree-scale" aria-live="polite"></span>
        <button type="button" class="quiet-button" data-tree-zoom="in" aria-label="Zoom in">+</button>
        <button type="button" class="quiet-button" data-tree-zoom="fit">Fit</button>
      </div>
    </div>
    <div class="ship-tree-viewport" role="region" aria-label="Ship tree map" tabindex="0">
      <div class="ship-tree-canvas"><div class="ship-tree-map"></div></div>
    </div>`
      : '<p class="subhead">No ships have been added yet.</p>'}
  </section>`;
  if (!options.length) return;

  const panel = databaseContent.querySelector('.ship-tree');
  const factionButtons = new Map([...panel.querySelectorAll('[data-tree-faction]')]
    .map(button => [button.dataset.treeFaction, button]));
  const renderFaction = faction => {
    if (!factionButtons.has(faction) || panel.dataset.selectedFaction === faction) return;
    factionButtons.get(panel.dataset.selectedFaction)?.setAttribute('aria-pressed', 'false');
    panel.dataset.selectedFaction = faction;
    factionButtons.get(faction).setAttribute('aria-pressed', 'true');
    const factionShips = factions.get(faction);
    const tree = official.get(faction);
    const treeShips = !tree && capsule ? [capsule, ...factionShips] : factionShips;
    renderShipTreeFaction(panel, treeShips, tree, catalog);
  };
  panel.addEventListener('click', event => {
    const factionButton = event.target.closest('[data-tree-faction], [data-tree-faction-link]');
    if (factionButton) {
      renderFaction(factionButton.dataset.treeFaction ?? factionButton.dataset.treeFactionLink);
      return;
    }
  });
  bindShipTreeViewport(panel);
  renderFaction(options[0]);
}

function captureShipTreePosition() {
  const panel = databaseContent.querySelector('.ship-tree');
  const faction = panel?.dataset.selectedFaction;
  if (!faction) return undefined;
  const viewport = panel.querySelector('.ship-tree-viewport');
  return { faction, zoom: Number(viewport.dataset.zoom), x: viewport.scrollLeft, y: viewport.scrollTop };
}

function restoreShipTreePosition({ faction, zoom, x, y }) {
  const panel = databaseContent.querySelector('.ship-tree');
  const button = panel?.querySelector(`[data-tree-faction="${CSS.escape(faction)}"]`);
  if (!button) return;
  if (panel.dataset.selectedFaction !== faction) button.click();
  setShipTreeZoom(panel, zoom);
  panel.querySelector('.ship-tree-viewport').scrollTo(x, y);
}
