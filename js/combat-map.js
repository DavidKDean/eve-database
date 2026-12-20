let combatMapCatalogue;
const loadCombatMapData = createCatalogueLoader('data/combat-map.js', async () => {
  const source = window.eveCombatMapData;
  const data = typeof source === 'string' ? await decodeCataloguePayload(source) : source;
  if (!Array.isArray(data?.systems)) throw new Error('The solar system map could not load.');
  combatMapCatalogue = buildCombatMapCatalogue(data);
  delete window.eveCombatMapData;
  return combatMapCatalogue;
}, 'The solar system map could not load.', { removeScript: true });

async function loadCombatSystemDetails(id) {
  const systems = combatMapCatalogue?.systems ?? await loadSolarSystemMetadata();
  return systems.get(id);
}
const combatMapWindows = [[1, '1h'], [6, '6h'], [12, '12h'], [24, '24h'], [168, '7 days']];
let combatMapDate;
function combatMapTime(value) {
  combatMapDate ??= new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  return combatMapDate.format(value) + ' UTC';
}
const queryCombatActivity = window.eveCombatActivity ?? (async request => {
  const response = await fetch('/api/combat-map', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request)
  });
  if (!response.ok) throw new Error('Activity service is unavailable');
  return response.json();
});

async function loadKillmailJitaValues(rows, signal, isVisible, onUpdate) {
  const eligible = rows.filter(item => Number.isSafeInteger(item.id) && !item.untradeable && !item.quoted);
  const setPrice = (item, text) => {
    item.priceText = text;
    if (item.price) item.price.textContent = text;
  };
  if (!navigator.onLine) {
    for (const item of eligible) setPrice(item, 'Offline');
    return;
  }
  const groups = [...Map.groupBy(eligible, item => item.id)];
  for (let offset = 0; offset < groups.length && !signal.aborted && isVisible(); offset += 4) {
    const group = groups.slice(offset, offset + 4);
    for (const [, items] of group) for (const item of items) setPrice(item, 'Checking…');
    const prices = await Promise.allSettled(group.map(async ([id, items]) =>
      costJitaSellOrders(await loadJitaSellOrders(id), items.map(item => item.count))));
    if (signal.aborted) return;
    prices.forEach((result, index) => {
      group[index][1].forEach((item, rowIndex) => {
        item.quoted = true;
        item.cost = result.value?.[rowIndex];
        setPrice(item, Number.isFinite(item.cost) ? formatFitPrice(item.cost / 100) :
          result.status === 'rejected' ? 'Unavailable' : 'No stock');
      });
    });
    onUpdate();
  }
}

function combatArchiveCoverage({ archives, now, oldest }) {
  const duration = archives.reduce((sum, [from, to]) => sum + to - from, 0);
  return duration / (now - oldest);
}

let disposeCurrentCombatView;
function stopCombatView() {
  disposeCurrentCombatView?.();
  disposeCurrentCombatView = undefined;
}

function monitorCombatActivity(panel, render, showError, { live = false } = {}) {
  let revision, requestId = 0, timer, stopped = false;
  async function refresh(hours, { clear = false } = {}) {
    clearTimeout(timer);
    if (stopped || !panel.isConnected) return;
    if (clear) revision = undefined;
    const id = ++requestId;
    const isCurrent = () => !stopped && panel.isConnected && id === requestId;
    let delay = live ? 15_000 : 60_000;
    try {
      const result = await queryCombatActivity({ hours, revision, ...(live && { live: true }) });
      if (!isCurrent()) return;
      if (result.error) throw new Error(result.error);
      if (!result.unchanged) await render(result, isCurrent);
      if (!isCurrent()) return;
      revision = result.revision;
      if (result.loading) delay = 1800;
    } catch {
      if (!isCurrent()) return;
      showError(Boolean(revision));
    }
    timer = setTimeout(() => void refresh(hours), delay);
  }
  return {
    refresh,
    stop() {
      stopped = true;
      clearTimeout(timer);
    }
  };
}

function combatKillmailButton(row, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'combat-killmail-button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = label;
  button.addEventListener('click', () => void showCombatKillmail(row, label));
  return button;
}

function observeKillmailPortraits(signal) {
  if (!navigator.onLine || signal.aborted) return () => {};
  const sources = new Map();
  const portraits = new Set();
  const targets = new WeakMap();
  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting || signal.aborted) continue;
      observer.unobserve(target);
      const url = targets.get(target);
      if (!sources.has(url)) {
        sources.set(url, fetch(url, { cache: 'no-store', credentials: 'omit', signal })
          .then(async response => {
            if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
            const blob = await response.blob();
            return signal.aborted ? null : URL.createObjectURL(blob);
          }).catch(() => null));
      }
      void sources.get(url).then(src => {
        if (!src || signal.aborted || !target.isConnected) return;
        const image = document.createElement('img');
        image.className = 'killmail-portrait';
        image.alt = '';
        image.addEventListener('error', () => image.remove(), { once: true });
        image.src = src;
        target.prepend(image);
        portraits.add(image);
      });
    }
  });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    for (const portrait of portraits) portrait.remove();
    for (const source of sources.values()) {
      void source.then(src => { if (src) URL.revokeObjectURL(src); });
    }
    portraits.clear();
    sources.clear();
  }, { once: true });
  return (target, pilot) => {
    if (!Number.isSafeInteger(pilot.character_id) || pilot.character_id <= 0) return;
    targets.set(target, characterPortraitUrl(pilot.character_id));
    observer.observe(target);
  };
}

let combatKillmailDialog;
let combatKillmailPreview;

function killmailShip(typeId) {
  return shipsByTypeId.get(typeId);
}

function createKillmailLayout(detail) {
  detail.innerHTML = `<section class="killmail-hero">
    <div class="killmail-fitting-preview">
      <div class="fit-hull-preview"><div class="fit-hull-art killmail-ship-art"></div></div>
    </div>
    <div class="killmail-details"></div>
  </section>`;
  return {
    ring: detail.querySelector('.fit-hull-preview'),
    art: detail.querySelector('.killmail-ship-art'),
    details: detail.querySelector('.killmail-details')
  };
}

function afterKillmailPaint(callback) {
  let frame;
  const run = () => {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    callback();
  };
  // A reloaded or occluded window may postpone animation frames.
  const timeout = setTimeout(run, 100);
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(run);
  });
}

function startKillmailModel(art, model, lifetime, { painted = false } = {}) {
  const status = document.createElement('p');
  status.className = 'ship-model-status';
  status.textContent = 'Loading 3D view…';
  art.append(status);
  const openedAt = performance.now();
  const launch = () => {
    if (!art.isConnected || lifetime.aborted) return;
    void showDefaultShipModel(art, model, openedAt, false, undefined, {
      lifetime, hideControls: true, circular: true
    });
  };
  if (painted) launch();
  else afterKillmailPaint(launch);
}

async function showCombatKillmail([id, timestamp, , shipTypeId, count, value, hash], label) {
  if (!combatKillmailDialog) {
    const dialog = document.createElement('dialog');
    dialog.className = 'combat-killmail';
    dialog.setAttribute('aria-labelledby', 'combat-killmail-title');
    dialog.innerHTML = `<form method="dialog">
      <div class="dialog-heading">
        <h2 id="combat-killmail-title">Killmail</h2>
        <button class="quiet-button" autofocus>Close</button>
      </div>
      <p data-report-summary></p>
      <p data-report-feed></p>
      <p role="status"></p>
      <div data-report-detail></div>
      <div class="killmail-footer">
        <a data-killmail-source target="_blank" rel="noopener noreferrer">View on zKillboard</a>
      </div>
    </form>`;
    document.body.append(dialog);
    new MutationObserver(() => {
      if (dialog.open) return;
      combatKillmailPreview?.abort();
      combatKillmailPreview = undefined;
      dialog.querySelector('[data-report-detail]').replaceChildren();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    combatKillmailDialog = dialog;
  }
  const dialog = combatKillmailDialog;
  combatKillmailPreview?.abort();
  const preview = new AbortController();
  combatKillmailPreview = preview;
  const summary = dialog.querySelector('[data-report-summary]');
  const feed = dialog.querySelector('[data-report-feed]');
  const detail = document.createElement('div');
  dialog.querySelector('[data-report-detail]').replaceChildren(detail);
  dialog.querySelector('#combat-killmail-title').textContent = `Killmail #${id}`;
  const source = dialog.querySelector('[data-killmail-source]');
  source.href = `https://zkillboard.com/kill/${id}/`;
  source.onclick = window.eveOpenKillmail ? event => {
    event.preventDefault();
    return window.eveOpenKillmail(id);
  } : null;
  summary.hidden = feed.hidden = false;
  summary.textContent = label;
  feed.textContent = [
    Number.isFinite(count) ? `${count} attackers` : '',
    Number.isFinite(value) ? `${formatCombatValue(value)} ISK estimated loss` : ''
  ].filter(Boolean).join(' · ');
  const status = dialog.querySelector('[role=status]');
  status.textContent = 'Loading killmail…';
  if (!dialog.open) dialog.showModal();
  const isCurrent = () => dialog.open && detail.isConnected;
  const report = { id, hash, timestamp };
  const feedShip = shipTypeId == null ? undefined : killmailShip(shipTypeId);
  let earlyLayout;
  let earlyLoad;
  const discardEarlyPreview = () => {
    if (!earlyLayout) return;
    earlyLoad.abort();
    detail.replaceChildren();
    earlyLayout = undefined;
  };

  try {
    let reportSettled = false;
    const pendingReport = queryCombatActivity({ report: { ...report, deferLocation: true } })
      .finally(() => { reportSettled = true; });
    if (shipPreviewIds.has(feedShip?.id)) {
      afterKillmailPaint(() => {
        // Cached reports usually resolve before this paint and can use the confirmed model directly.
        if (reportSettled || preview.signal.aborted || !isCurrent()) return;
        earlyLayout = createKillmailLayout(detail);
        earlyLayout.art.inert = true;
        earlyLoad = new AbortController();
        startKillmailModel(earlyLayout.art, feedShip, AbortSignal.any([preview.signal, earlyLoad.signal]), { painted: true });
      });
    }
    const [result, itemsByType] = await Promise.all([
      pendingReport,
      loadItemDirectoryIndex().catch(() => new Map()),
      combatMapCatalogue ? null : loadSolarSystemMetadata().catch(() => null),
      loadBundledCatalogueIcons().catch(() => null)
    ]);
    if (!isCurrent()) return;
    if (result.error) {
      discardEarlyPreview();
      status.textContent = result.error;
      return;
    }
    if (earlyLayout && result.mail.victim.ship_type_id !== shipTypeId) discardEarlyPreview();
    const reportedTypeNames = new Map(result.typeNames);
    const needsBlueprints = items => items.some(item =>
      (!itemsByType.has(item.item_type_id) && !reportedTypeNames.has(item.item_type_id) && !catalogueModuleName(item.item_type_id)) ||
      needsBlueprints(item.items ?? []));
    const [blueprints, system] = await Promise.all([
      needsBlueprints(result.mail.victim.items ?? []) ? loadBlueprintDirectoryIndex().catch(() => new Map()) : new Map(),
      loadCombatSystemDetails(result.mail.solar_system_id).catch(() => null)
    ]);
    if (!isCurrent()) return;
    renderCombatKillmail(detail, result, itemsByType, blueprints, reportedTypeNames, value, preview.signal, system, earlyLayout);
    if (earlyLayout) earlyLayout.art.inert = false;
    summary.hidden = feed.hidden = true;
    status.textContent = '';
    if (result.locationPending) {
      const locationField = detail.querySelector('[data-killmail-closest]');
      void queryCombatActivity({ report: { ...report, locationOnly: true } })
        .then(({ location }) => {
          if (isCurrent()) locationField.textContent = formatKillmailLocation(location);
        }, () => {
          if (isCurrent()) locationField.textContent = formatKillmailLocation(null);
        });
    }
  } catch {
    if (isCurrent()) {
      discardEarlyPreview();
      status.textContent = 'The app could not reach the killmail service. Restart EVE Database and try again.';
    }
  }
}

function formatKillmailLocation(location) {
  if (!location) return 'Unavailable';
  const { name, meters } = location;
  if (!Number.isFinite(meters)) return name;
  const distance = meters >= 149_597_870.7
    ? `${(meters / 149_597_870_700).toFixed(2)} AU`
    : `${(meters / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} km`;
  return `${name} (${distance})`;
}

function renderCombatKillmail(detail, { mail, names, metadata = {}, locationPending },
  itemsByType, blueprints, reportedTypeNames, value, previewSignal, systemDetails, startedLayout) {
  const observePortrait = observeKillmailPortraits(previewSignal);
  const entityNames = new Map(names);
  const typeName = id => catalogGroupRecords.get(id)?.name ?? itemsByType.get(id)?.[1] ??
    catalogueModuleName(id) ?? blueprints.get(id)?.[1] ?? reportedTypeNames.get(id) ?? (id ? `Type ${id}` : 'Unknown');
  const system = systemDetails?.name ?? entityNames.get(mail.solar_system_id) ?? `System ${mail.solar_system_id}`;
  const number = value => Number(value ?? 0).toLocaleString();
  const affiliations = pilot => [pilot.corporation_id, pilot.alliance_id, pilot.faction_id]
    .filter(Boolean).map(id => entityNames.get(id) ?? `ID ${id}`).join(' · ');
  const pilotName = pilot => pilot.character_id
    ? entityNames.get(pilot.character_id) ?? `Pilot ${pilot.character_id}`
    : affiliations(pilot) || 'Unknown pilot';
  const append = (parent, tag, text = '', className = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  };
  const image = (parent, src, className, onError) => {
    if (!src) return;
    const node = append(parent, 'img', '', className);
    node.alt = '';
    node.loading = 'lazy';
    node.addEventListener('error', () => {
      node.hidden = true;
      onError?.();
    }, { once: true });
    node.src = src;
    return node;
  };
  const moduleImage = (parent, typeId, className, onError) => {
    return image(parent, bundledTypeIcon(typeId) ?? fittingModuleIconPath(typeId), className, onError);
  };
  const victim = mail.victim;
  const shipId = victim.ship_type_id;
  const { ring, art, details } = startedLayout ?? createKillmailLayout(detail);
  const ship = killmailShip(shipId);
  if (!startedLayout) {
    const model = shipPreviewIds.has(ship?.id) ? ship :
      window.eveObjectPreviewIds?.includes(shipId)
        ? { id: `object-${shipId}`, name: typeName(shipId), objectPreview: 'structures' }
        : null;
    if (model) startKillmailModel(art, model, previewSignal);
    else append(art, 'p', `3D view unavailable for ${typeName(shipId)}.`);
  }
  details.innerHTML = renderCatalogueInfoTabs([
    ['overview', 'Overview', ''], ['items', 'Items', ''], ['attackers', 'Attackers', '']
  ], 'killmail', 'Killmail details');
  const tabs = details.querySelector('[role="tablist"]');
  const losses = details.querySelector('#killmail-panel-items');
  const combatants = details.querySelector('#killmail-panel-attackers');
  let activateItems;
  function showSelectedDetails() {
    if (!losses.hidden) {
      activateItems ??= renderItems();
      activateItems();
    } else if (!combatants.hidden && !combatants.firstElementChild) {
      renderAttackers();
    }
  }
  tabs.addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectInformationTab(tab);
    showSelectedDetails();
  });
  tabs.addEventListener('keydown', event => {
    navigateInformationTabs(event);
    showSelectedDetails();
  });
  const overview = append(details.querySelector('#killmail-panel-overview'), 'div', '', 'killmail-overview');
  append(overview, 'h3', typeName(shipId));
  const identity = append(overview, 'div', '', 'killmail-person');
  observePortrait(identity, victim);
  const victimInfo = append(identity, 'div');
  append(victimInfo, 'strong', pilotName(victim));
  if (victim.character_id && affiliations(victim)) append(victimInfo, 'small', affiliations(victim));
  if (metadata.verified) append(overview, 'small', 'Verified killmail', 'killmail-verified');
  const metrics = append(overview, 'dl', '', 'killmail-metrics');
  const isk = amount => Number.isFinite(amount) ? `${formatCombatValue(amount)} ISK` : 'Unavailable';
  const percent = (amount, total) => Number.isFinite(amount) && total > 0
    ? `${(amount / total * 100).toFixed(1)}%` : '';
  const total = metadata.totalValue ?? value;
  const { destroyedValue, droppedValue, fittedValue, totalDroppableValue, hullValue, location } = metadata;
  const destroyedItems = Number.isFinite(hullValue) && hullValue <= destroyedValue ? destroyedValue - hullValue : null;
  const itemTotal = Number.isFinite(destroyedItems) && Number.isFinite(droppedValue) ? destroyedItems + droppedValue : null;
  const security = Number.isFinite(systemDetails?.security) ? ` (${systemDetails.security.toFixed(1)})` : '';
  const systemLabel = [`${system}${security}`, systemDetails?.region].filter(Boolean).join(' / ');
  const droppableBreakdown = Number.isFinite(droppedValue) && totalDroppableValue > 0 && droppedValue <= totalDroppableValue
    ? `${percent(droppedValue, totalDroppableValue)} dropped · ${percent(totalDroppableValue - droppedValue, totalDroppableValue)} destroyed`
    : '';
  for (const [term, metric, share, tone] of [
    ['Faction', victim.faction_id ? entityNames.get(victim.faction_id) ?? `Faction ${victim.faction_id}` : '—'],
    ['Ship', [typeName(shipId), ship?.class].filter(Boolean).join(' · ')],
    ['System', systemLabel],
    ['Closest', locationPending ? 'Loading location…' : formatKillmailLocation(location)],
    ['Time', mail.killmail_time.replace('T', ' ').slice(0, 16) + ' UTC'],
    ['Points', Number.isFinite(metadata.points) ? number(metadata.points) : 'Unavailable'],
    ['Damage taken', number(victim.damage_taken)],
    ['Attackers', number(mail.attackers.length)],
    ['Destroyed with hull', isk(destroyedValue), percent(destroyedValue, total), 'killmail-destroyed'],
    ['Destroyed items (est.)', isk(destroyedItems), percent(destroyedItems, itemTotal), 'killmail-destroyed'],
    ['Dropped', isk(droppedValue), percent(droppedValue, itemTotal), 'killmail-dropped'],
    ['Ship + fit', isk(fittedValue), percent(fittedValue, total)],
    ['Droppable', isk(totalDroppableValue), droppableBreakdown],
    ['Total', isk(total), '', 'killmail-dropped']
  ]) {
    const entry = append(metrics, 'div');
    append(entry, 'dt', term);
    const amount = append(entry, 'dd', metric, tone);
    if (term === 'Closest') amount.dataset.killmailClosest = '';
    if (share) append(amount, 'small', share);
  }
  const racks = killmailFittingRacks(victim, itemsByType);
  if (racks.length) {
    const rackLayer = append(ring, 'div', '', 'fit-visual-racks');
    for (const { rack, name, slots } of racks) {
      const group = append(rackLayer, 'div', '', 'fit-visual-rack');
      group.dataset.rackPosition = rack;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', name);
      for (let index = 0; index < slots.length; index++) {
        const items = slots[index] ?? [];
        const first = items[0];
        const slot = append(group, 'span', '', 'fit-visual-slot');
        const label = items.length ? items.map(item => typeName(item.item_type_id)).join(' · ') : 'No item recorded';
        slot.dataset.unavailable = 'false';
        slot.dataset.filled = String(Boolean(first));
        slot.style.setProperty('--slot-angle', `${fittingSlotAngle(rack, index, slots.length)}deg`);
        slot.title = label;
        append(slot, 'span', `Slot ${index + 1} · ${label}`, 'sr-only');
        if (first) {
          moduleImage(slot, first.item_type_id, 'fit-module-icon');
          if (!slot.querySelector('img')) append(slot, 'span', '•');
        } else if (fittingRackIcons[rack]) {
          image(slot, localArtwork(`assets/icons/fitting/filtericon${fittingRackIcons[rack]}.png`), 'killmail-rack-icon');
        }
      }
    }
  }

  function renderItems() {
    const outcomes = ['dropped', 'destroyed'];
    const filters = append(losses, 'div', '', 'killmail-item-filters');
    const checked = new Map(outcomes.map(outcome => {
      const label = append(filters, 'label', '', `killmail-${outcome}`);
      const input = append(label, 'input');
      input.type = 'checkbox';
      input.checked = true;
      append(label, 'span', outcome === 'dropped' ? 'Dropped' : 'Destroyed');
      return [outcome, input];
    }));
    append(filters, 'small', 'Current Jita 4-4 sell orders');
    const table = append(losses, 'table', '', 'killmail-items');
    const headings = append(append(table, 'thead'), 'tr');
    for (const heading of ['Item', 'Qty', 'Jita value']) append(headings, 'th', heading).scope = 'col';
    const iconsByEntry = new Map();
    const iconObserver = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || previewSignal.aborted) continue;
        iconObserver.unobserve(target);
        loadItemIcon(iconsByEntry.get(target));
        iconsByEntry.delete(target);
      }
    }, { root: losses });
    previewSignal.addEventListener('abort', () => iconObserver.disconnect(), { once: true });
    function loadItemIcon({ entry, id, reportMissing }) {
      const icon = id === shipId && shipPreviewIds.has(ship?.id)
        ? getShipSnapshot(ship.id)
        : itemsByType.has(id) ? loadItemInfo(id).then(({ relatedTypes }) => {
          const file = relatedTypes?.[id]?.[1];
          return file ? `assets/icons/modules/info/${file}` : null;
        }) : Promise.resolve(null);
      void icon.then(src => {
        if (!entry.isConnected || previewSignal.aborted) return;
        if (src) entry.prepend(image(entry, src, 'killmail-item-icon', reportMissing));
        else reportMissing();
      }).catch(() => reportMissing('Could not check local icon'));
    }
    const priceRows = [];
    const groupSections = [];
    const groupNames = [...[2, 1, 0, 3, 4].map(rack => fittingGroups[rack]), 'Drone Bay', 'Fighter Bay',
      'Implants', 'Cargo', 'Other', 'Ship'];
    const itemBays = new Map([[5, 'Cargo'], [87, 'Drone Bay'], [89, 'Implants'], [158, 'Fighter Bay']]);
    const groupedItems = Map.groupBy(victim.items ?? [], item => {
      const rack = fittingRackFlagStarts.findIndex(start => item.flag >= start && item.flag < start + 8);
      return rack >= 0 ? fittingGroups[rack] : itemBays.get(item.flag) ?? 'Other';
    });
    groupedItems.set('Ship', [{ item_type_id: shipId, quantity_destroyed: 1 }]);
    function describeItems(items, depth = 0) {
      const rows = [];
      const stacks = new Map();
      for (const item of items) {
        for (const outcome of outcomes) {
          const count = item[`quantity_${outcome}`];
          if (!Number.isSafeInteger(count) || count < 1) continue;
          const key = `${item.item_type_id}:${item.singleton ?? 0}:${outcome}`;
          const existing = !item.items?.length && stacks.get(key);
          if (existing) existing.count += count;
          else {
            const entry = { item, outcome, count };
            if (!item.items?.length) stacks.set(key, entry);
            rows.push(entry);
          }
        }
      }
      const expanded = new Set();
      return rows.flatMap(({ item, outcome, count }) => {
        const entry = { id: item.item_type_id, count, outcome, depth, untradeable: item.singleton === 2 };
        if (!item.items?.length || expanded.has(item)) return [entry];
        expanded.add(item);
        return [entry, ...describeItems(item.items, depth + 1)];
      });
    }
    function mountItem(item) {
      const { id, outcome, count, depth, body, subtotal } = item;
      const row = document.createElement('tr');
      item.row = row;
      row.dataset.outcome = outcome;
      row.hidden = !checked.get(outcome).checked;
      const cell = append(row, 'td');
      cell.style.paddingInlineStart = `${8 + depth * 12}px`;
      const entry = append(cell, 'span', '', 'killmail-item');
      const label = append(entry, 'span', typeName(id));
      const reportMissing = (message = 'Missing local icon') => {
        if (entry.isConnected && !label.querySelector('.killmail-icon-status')) {
          append(label, 'small', `${message} · Type ID ${id}`, 'killmail-icon-status');
        }
      };
      const icon = moduleImage(entry, id, 'killmail-item-icon', reportMissing);
      if (icon) entry.prepend(icon);
      else {
        iconsByEntry.set(entry, { entry, id, reportMissing });
        iconObserver.observe(entry);
      }
      append(row, 'td', number(count), `killmail-${outcome}`)
        .setAttribute('aria-label', `${number(count)} ${outcome}`);
      item.price = append(row, 'td', item.priceText ?? '—', 'killmail-item-price');
      body.insertBefore(row, subtotal.parentElement);
    }
    const totalCell = (parent, label) => {
      const row = append(parent, 'tr', '', 'killmail-item-subtotal');
      const heading = append(row, 'th', label);
      heading.scope = 'row';
      heading.colSpan = 2;
      return append(row, 'td');
    };
    for (const name of groupNames) {
      const group = groupedItems.get(name);
      if (!group?.length) continue;
      const body = append(table, 'tbody');
      const section = append(append(body, 'tr', '', 'killmail-item-group'), 'th', name);
      section.scope = 'rowgroup';
      section.colSpan = 3;
      const subtotal = totalCell(body, 'Subtotal');
      const rows = describeItems(group);
      for (const item of rows) {
        item.body = body;
        item.subtotal = subtotal;
      }
      priceRows.push(...rows);
      groupSections.push({ body, rows, subtotal });
    }
    const footer = append(table, 'tfoot');
    const totals = new Map(outcomes.map(outcome => [outcome,
      totalCell(footer, outcome === 'dropped' ? 'Total dropped' : 'Total destroyed')]));
    const grandTotal = totalCell(footer, 'Grand total');
    const emptyItems = append(losses, 'p', 'No items match the selected filters.', 'killmail-items-empty');
    function updatePriceTotals() {
      const summarize = rows => {
        const priced = rows.filter(item => Number.isFinite(item.cost));
        const total = priced.reduce((sum, item) => sum + item.cost, 0);
        return priced.length ? `${formatFitPrice(total / 100)}${priced.length < rows.length ? ' (partial)' : ''}` : '—';
      };
      const isChecked = item => checked.get(item.outcome).checked;
      const visible = priceRows.filter(isChecked);
      for (const { rows, subtotal } of groupSections) subtotal.textContent = summarize(rows.filter(isChecked));
      for (const [outcome, cell] of totals) cell.textContent = summarize(visible.filter(item => item.outcome === outcome));
      grandTotal.textContent = summarize(visible);
    }
    function updateItemFilters() {
      for (const item of priceRows) if (item.row) item.row.hidden = !checked.get(item.outcome).checked;
      for (const { body, rows } of groupSections) body.hidden = rows.every(item => !checked.get(item.outcome).checked);
      for (const [outcome, cell] of totals) cell.parentElement.hidden = !checked.get(outcome).checked;
      table.hidden = groupSections.every(({ body }) => body.hidden);
      emptyItems.hidden = !table.hidden;
      updatePriceTotals();
    }
    filters.addEventListener('change', updateItemFilters);
    updateItemFilters();

    let nextRow = 0;
    let rowTask;
    const isVisible = () => !losses.hidden && losses.isConnected && !previewSignal.aborted;
    function mountNextBatch() {
      rowTask = undefined;
      if (!isVisible()) return;
      const end = Math.min(nextRow + 20, priceRows.length);
      while (nextRow < end) mountItem(priceRows[nextRow++]);
      if (nextRow < priceRows.length) rowTask = setTimeout(mountNextBatch, 0);
    }
    let pricing;
    return () => {
      if (!rowTask && nextRow < priceRows.length) mountNextBatch();
      if (pricing) return;
      pricing = requestAnimationFrame(() => {
        void loadKillmailJitaValues(priceRows, previewSignal, isVisible, updatePriceTotals)
          .finally(() => { pricing = undefined; });
      });
    };
  }

  function renderAttackers() {
    const ranked = mail.attackers.toSorted((a, b) => b.damage_done - a.damage_done);
    const highlights = append(combatants, 'div', '', 'killmail-highlights');
    for (const [role, pilot] of [['Final blow', ranked.find(pilot => pilot.final_blow)], ['Top damage', ranked[0]]]) {
      if (!pilot) continue;
      const entry = append(highlights, 'div');
      append(entry, 'span', role);
      const person = append(entry, 'div', '', 'killmail-person');
      append(person, 'strong', pilotName(pilot));
      observePortrait(person, pilot);
    }
    const attackers = append(combatants, 'ol', '', 'killmail-attackers');
    for (const pilot of ranked) {
      const entry = append(attackers, 'li', '', 'killmail-person');
      observePortrait(entry, pilot);
      const info = append(entry, 'div');
      append(info, 'strong', pilotName(pilot));
      if (pilot.character_id && affiliations(pilot)) append(info, 'small', affiliations(pilot));
      append(info, 'small', [pilot.ship_type_id && typeName(pilot.ship_type_id),
        pilot.weapon_type_id && typeName(pilot.weapon_type_id)].filter(Boolean).join(' · '));
      const damage = append(entry, 'div', number(pilot.damage_done), 'killmail-damage');
      if (victim.damage_taken > 0) {
        append(damage, 'small', `${(100 * pilot.damage_done / victim.damage_taken).toFixed(1)}%`);
      }
    }
  }
}

let compactIsk;
function formatCombatValue(value) {
  compactIsk ??= new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  return compactIsk.format(value);
}

async function loadTickerVictimNames(ids) {
  if (!ids.size) return [];
  const directory = await loadObjectDirectory().catch(() => null);
  const names = new Map();
  for (const [id, name] of directory?.structures ?? []) {
    if (ids.has(id)) names.set(id, name);
  }
  if (names.size < ids.size) {
    const items = await loadItemDirectoryIndex().catch(() => new Map());
    for (const id of ids) {
      const name = items.get(id)?.[1];
      if (name) names.set(id, name);
    }
  }
  return names;
}

function buildCombatMapCatalogue(data) {
  const systems = new Map(data.systems.map(([id, name, region, x, y, known, security, planets, gateCount,
    constellation, star, planetTypes, outerOrbit]) => [id, {
    id, name, region: data.regions[region], x, y, known, security, planets, gateCount,
    constellation: data.constellations?.[constellation], star, planetTypes, outerOrbit, neighbors: []
  }]));
  for (const [a, b] of data.gates) {
    if (systems.has(a) && systems.has(b)) {
      systems.get(a).neighbors.push(systems.get(b));
      systems.get(b).neighbors.push(systems.get(a));
    }
  }
  const planetNames = new Map((window.eveCelestialTypes ?? []).filter(([, , kind]) => kind === 'Planet')
    .map(([id, name]) => [id, name.slice(8, -1)]));
  const regionLabels = [...Map.groupBy([...systems.values()].filter(system => system.known && system.x !== null),
    system => system.region)].filter(([name]) => name).map(([name, members]) => ({
      name, x: members.reduce((sum, system) => sum + system.x, 0) / members.length,
      y: members.reduce((sum, system) => sum + system.y, 0) / members.length
    }));
  const names = new Map([...systems.values()].map(system => [system.name.toLowerCase(), system]));
  return { systems, names, planetNames, regionLabels, connections: data.gates };
}

function renderLastHourKills(card) {
  const list = card.querySelector('ul');
  const track = list.parentElement;
  const status = card.querySelector('[role=status]');
  const pause = card.querySelector('[data-pause-kills]');
  const extraShipNames = new Map();
  const shipName = type => catalogGroupRecords.get(type)?.name ?? extraShipNames.get(type);
  let time;
  let lastRows;

  const setTickerSpeed = speed => {
    for (const animation of list.getAnimations()) animation.updatePlaybackRate(speed);
  };
  track.addEventListener('pointerenter', () => setTickerSpeed(0.5));
  track.addEventListener('pointerleave', () => setTickerSpeed(1));

  pause.addEventListener('click', () => {
    const paused = card.toggleAttribute('data-paused');
    pause.textContent = paused ? 'Resume' : 'Pause';
  });

  const { refresh, stop } = monitorCombatActivity(card, async (result, isCurrent) => {
    const count = result.kills.length;
    const archived = combatArchiveCoverage(result);
    if (count) {
      status.textContent = `${count.toLocaleString()} reported ${count === 1 ? 'kill' : 'kills'}` +
        (archived < 1 ? ' · Partial coverage' : '') +
        (result.liveUnavailable ? ' · Live feed unavailable' : '');
    } else if (result.loading) {
      status.textContent = 'Loading recent kills…';
    } else {
      status.textContent = result.fetchedAt || archived ? 'No kills in the available data' : 'Kill data unavailable';
    }
    const rows = result.kills.slice(0, 15);
    const ids = rows.map(([id, , , shipType]) => `${id}:${shipType ?? ''}`).join();
    if (ids !== lastRows) {
      const unknown = new Set(rows.flatMap(([, , , type]) => type && !shipName(type) ? [type] : []));
      const [victims, systems] = await Promise.all([
        loadTickerVictimNames(unknown),
        rows.length ? combatMapCatalogue?.systems ?? loadSolarSystemMetadata().catch(() => null) : null
      ]);
      if (!isCurrent()) return;
      lastRows = ids;
      for (const [id, name] of victims) extraShipNames.set(id, name);
      list.replaceChildren(...rows.map(row => {
        const [, timestamp, systemId, shipType] = row;
        time ??= new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        const item = document.createElement('li');
        const ship = shipName(shipType) ?? (shipType ? `Ship type ${shipType}` : 'Unknown ship');
        const location = systems?.get(systemId)?.name ?? `System ${systemId}`;
        item.append(combatKillmailButton(row, `${ship} · ${location} · ${time.format(timestamp)} UTC`));
        return item;
      }));
      list.style.setProperty('--ticker-duration', `${Math.max(15, rows.length * 3.5)}s`);
    }
    track.hidden = pause.hidden = !count;
    if (count) setTickerSpeed(track.matches(':hover') ? 0.5 : 1);
  }, () => {
    status.textContent = list.children.length ? 'Refresh unavailable · Showing previous reports' : 'Kill data unavailable';
  }, { live: true });
  disposeCurrentCombatView = stop;
  void refresh(1);
}

async function renderCombatMap(container, initialHours) {
  const route = currentRoute;
  container.innerHTML = `<section class="combat-map" aria-label="Combat Map">
    <div class="combat-map-toolbar">
      <h2>Combat Map</h2>
      <label>Time window <select data-combat-window>${combatMapWindows.map(([hours, label]) =>
        `<option value="${hours}">${label}</option>`).join('')}</select></label>
      <label>Space <select data-combat-space><option value="known">New Eden</option>
        <option value="other">Wormholes and other systems</option></select></label>
      <form data-combat-search><label>System <input type="search" list="combat-systems" placeholder="Find a system" required></label>
        <datalist id="combat-systems"></datalist><button type="submit">Go</button></form>
      <button type="button" data-combat-refresh>Refresh</button>
    </div>
    <section class="combat-coverage" aria-label="Activity data coverage">
      <p data-combat-coverage role="status">Loading solar system map…</p>
      <div class="combat-coverage-meter">
        <progress data-combat-progress aria-label="Window covered by complete UTC archives" aria-describedby="combat-coverage-tooltip" tabindex="0" max="1" value="0"></progress>
        <span id="combat-coverage-tooltip" data-combat-sources role="tooltip"></span>
      </div>
    </section>
    <div class="combat-map-layout">
      <div class="combat-map-viewport">
        <canvas tabindex="0" aria-label="Solar system map. Drag or use arrow keys to pan. Scroll or use plus and minus to zoom."></canvas>
        <p class="subhead combat-map-preview-status" role="status" hidden>The map preview is unavailable. Search for a system or select one from Most active systems to see its details and killmails.</p>
        <div class="combat-system-popup" data-combat-popup hidden aria-hidden="true">
          <h3></h3><p></p><dl class="combat-system-details"></dl>
        </div>
        <div class="combat-map-controls">
          <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
          <button type="button" data-zoom="reset">Reset View</button>
        </div>
        <div class="combat-map-legend" aria-label="Map legend">
          <span class="combat-highsec">High-sec</span><span class="combat-lowsec">Low-sec</span>
          <span class="combat-nullsec">Null-sec / other</span><span class="combat-hotspot">Reported kills</span>
        </div>
      </div>
      <aside class="combat-map-side">
        <h3 data-combat-selection aria-live="polite">Select a system</h3>
        <dl class="combat-system-details" data-combat-details hidden></dl>
        <div class="combat-system-neighbors" data-combat-neighbors hidden></div>
        <h4 data-combat-kill-heading hidden>Recent killmails</h4>
        <ol data-combat-kills aria-label="Recent killmails"></ol>
        <h3>Most active systems</h3><ol data-combat-hotspots></ol>
      </aside>
    </div>
  </section>`;
  const panel = container.firstElementChild;
  const find = selector => panel.querySelector(selector);
  const coverage = find('[data-combat-coverage]');
  const sources = find('[data-combat-sources]');
  const windowControl = find('[data-combat-window]');
  const space = find('[data-combat-space]');
  const search = find('[data-combat-search] input');
  const canvas = find('canvas');
  const context = canvas.getContext('2d') ?? canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    canvas.hidden = true;
    find('.combat-map-controls').hidden = true;
    find('.combat-map-preview-status').hidden = false;
  }
  const popup = find('[data-combat-popup]');
  const progress = find('[data-combat-progress]');
  try {
    const saved = initialHours ? String(initialHours) : localStorage.getItem('eve-combat-map-hours');
    if (combatMapWindows.some(([hours]) => String(hours) === saved)) windowControl.value = saved;
  } catch {}

  const data = await loadCombatMapData();
  if (!panel.isConnected || currentRoute !== route) return;
  const { systems, names, planetNames, regionLabels, connections } = data;
  const searchOptions = find('datalist');
  search.addEventListener('input', () => {
    search.setCustomValidity('');
    const term = search.value.trim().toLowerCase();
    const options = [];
    if (term) {
      for (const [name, system] of names) {
        if (!name.includes(term)) continue;
        options.push(new Option(system.name));
        if (options.length === 30) break;
      }
    }
    searchOptions.replaceChildren(...options);
  });

  let selected, positioned, gatePath, bounds, centerX, centerY, zoom = 1;
  let killsBySystem = new Map();
  let width = 1, height = 1;
  let hoverPoint, hoveredSystem;
  let panFrame;
  const labelWidths = new Map();
  const drawScale = () => zoom * Math.min(width / bounds.width, height / bounds.height);
  const project = (system, scale) => [
    (system.x - centerX) * scale + width / 2,
    (centerY - system.y) * scale + height / 2
  ];

  function systemAt([x, y]) {
    const scale = drawScale();
    const mapX = centerX + (x - width / 2) / scale;
    const mapY = centerY - (y - height / 2) / scale;
    let nearest, distance = (12 / scale) ** 2;
    for (const system of positioned) {
      const offset = (system.x - mapX) ** 2 + (system.y - mapY) ** 2;
      if (offset < distance) { nearest = system; distance = offset; }
    }
    return nearest;
  }

  function updateSystemHover(reposition = false) {
    const system = hoverPoint && systemAt(hoverPoint);
    if (!system) {
      popup.hidden = true;
      hoveredSystem = undefined;
      return;
    }
    if (system === hoveredSystem && !reposition) return;
    if (system !== hoveredSystem) {
      hoveredSystem = system;
      const kills = killsBySystem.get(system.id) ?? [];
      popup.querySelector('h3').textContent = `${system.name} · ${kills.length.toLocaleString()} reported`;
      popup.querySelector('p').textContent = `Combat · ${windowControl.selectedOptions[0].textContent}`;
      const details = popup.querySelector('dl');
      details.replaceChildren();
      renderSystemDetails(details, system, kills);
    }
    popup.hidden = false;
    const [x, y] = project(system, drawScale());
    const { offsetWidth: popupWidth, offsetHeight: popupHeight } = popup;
    const left = x + popupWidth + 16 <= width ? x + 14 : x - popupWidth - 14;
    popup.style.left = `${Math.max(6, Math.min(width - popupWidth - 6, left))}px`;
    popup.style.top = `${Math.max(6, Math.min(height - popupHeight - 6, y + 10))}px`;
  }

  function drawSystemLabels(candidates) {
    const occupied = new Set();
    const columns = Math.ceil(width / 16) + 1;
    context.font = '12px system-ui';
    context.textBaseline = 'middle';
    context.strokeStyle = '#09141e';
    context.lineWidth = 3;
    for (const { system, x, y, count } of candidates) {
      if (x < 0 || x > width || y < 8 || y > height - 8) continue;
      if (!labelWidths.has(system.name)) labelWidths.set(system.name, context.measureText(system.name).width);
      const labelWidth = labelWidths.get(system.name);
      const left = x + 9 + labelWidth <= width - 2 ? x + 9 : x - labelWidth - 9;
      if (left < 2) continue;
      const cells = [];
      for (let row = Math.floor((y - 8) / 16); row <= Math.floor((y + 8) / 16); row++) {
        for (let column = Math.floor(left / 16); column <= Math.floor((left + labelWidth + 4) / 16); column++) {
          cells.push(row * columns + column);
        }
      }
      if (cells.some(cell => occupied.has(cell))) continue;
      for (const cell of cells) occupied.add(cell);
      context.fillStyle = system === selected ? '#edf5fa' : count ? '#fff4cb' : '#a7bdcd';
      context.strokeText(system.name, left, y);
      context.fillText(system.name, left, y);
    }
  }

  function draw() {
    if (panFrame !== undefined) {
      cancelAnimationFrame(panFrame);
      panFrame = undefined;
    }
    if (!context || !bounds || !panel.isConnected || currentRoute !== route) return;
    const ratio = Math.min(devicePixelRatio, 2);
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const scale = drawScale();
    context.save();
    context.translate(width / 2, height / 2);
    context.scale(scale, -scale);
    context.translate(-centerX, -centerY);
    context.strokeStyle = '#26394e';
    context.lineWidth = 0.55 / scale;
    context.stroke(gatePath);
    context.restore();
    if (selected && positioned.includes(selected)) {
      const [x, y] = project(selected, scale);
      context.beginPath();
      for (const neighbor of selected.neighbors) {
        if (neighbor.known !== selected.known || neighbor.x === null) continue;
        const [tx, ty] = project(neighbor, scale);
        context.moveTo(x, y);
        context.lineTo(tx, ty);
      }
      context.strokeStyle = '#5caab7';
      context.lineWidth = 1.1;
      context.stroke();
    }
    const labels = [];
    for (const system of positioned) {
      const [x, y] = project(system, scale);
      if (x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      const count = killsBySystem.get(system.id)?.length ?? 0;
      if (zoom >= 2 && system !== selected) labels.push({ system, x, y, count });
      if (count) {
        const radius = Math.min(18, 3 + Math.log2(count + 1) * 1.6);
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fillStyle = '#fa803432';
        context.fill();
        context.strokeStyle = '#ff9b57';
        context.lineWidth = 1;
        context.stroke();
      }
      context.fillStyle = count ? '#fff4cb' : system.known && system.security >= 0.45 ? '#69d8b8'
        : system.known && system.security > 0 ? '#e5a16d' : '#8d9cce';
      context.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
    }
    labels.sort((a, b) => b.count - a.count);
    if (zoom < 2 && space.value === 'known') {
      context.font = '10px system-ui';
      context.textBaseline = 'middle';
      context.fillStyle = '#9aaac4';
      const visible = [];
      for (const region of regionLabels) {
        const [x, y] = project(region, scale);
        const extent = context.measureText(region.name).width;
        if (x < extent / 2 || x > width - extent / 2 || y < 12 || y > height - 12 ||
            visible.some(label => Math.abs(y - label.y) < 15 && Math.abs(x - label.x) < 12 + (extent + label.extent) / 2)) continue;
        context.fillText(region.name, x - extent / 2, y);
        visible.push({ x, y, extent });
      }
    }
    if (selected && positioned.includes(selected)) {
      const [x, y] = project(selected, scale);
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.strokeStyle = '#7de8df';
      context.lineWidth = 1.5;
      context.stroke();
      labels.unshift({ system: selected, x, y });
    }
    if (labels.length) drawSystemLabels(labels);
    if (hoverPoint) updateSystemHover(true);
  }

  function resetMap() {
    centerX = bounds.x;
    centerY = bounds.y;
    zoom = 1;
    draw();
  }

  function updateSpace() {
    const known = space.value === 'known';
    positioned = [...systems.values()].filter(system => system.known === known && system.x !== null);
    const x = positioned.map(system => system.x);
    const y = positioned.map(system => system.y);
    const [left, right, bottom, top] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
    bounds = { x: (left + right) / 2, y: (bottom + top) / 2, width: (right - left) * 1.12, height: (top - bottom) * 1.12 };
    const visibleIds = new Set(positioned.map(system => system.id));
    gatePath = new Path2D();
    for (const [a, b] of connections) {
      if (!visibleIds.has(a) || !visibleIds.has(b)) continue;
      const start = systems.get(a);
      const end = systems.get(b);
      gatePath.moveTo(start.x, start.y);
      gatePath.lineTo(end.x, end.y);
    }
    resetMap();
  }

  function renderSystemDetails(details, system, kills) {
    const row = (term, value, title) => {
      if (value === null || value === undefined || value === '') return;
      const label = document.createElement('dt');
      const description = document.createElement('dd');
      label.textContent = term;
      description.textContent = value;
      if (title) label.title = title;
      details.append(label, description);
    };
    const security = system.known ? (system.security >= 0.45 ? 'High-sec' : system.security > 0 ? 'Low-sec' : 'Null-sec') : 'Other space';
    const location = [system.security.toFixed(2), security, system.region, system.constellation].filter(Boolean).join(' · ');
    row('Location', location);
    const pods = kills.filter(kill => kill[3] === 670 || kill[3] === 33328).length;
    const shipLosses = kills.filter(kill => catalogGroupRecords.has(kill[3]) && kill[3] !== 670 && kill[3] !== 33328).length;
    row('Losses', `${shipLosses} ${shipLosses === 1 ? 'ship' : 'ships'} · ${pods} ${pods === 1 ? 'pod' : 'pods'}` +
      (kills.length > shipLosses + pods ? ` · ${kills.length - shipLosses - pods} other or unknown` : ''));
    const priced = kills.filter(kill => Number.isFinite(kill[5]));
    row('Destroyed', priced.length ? `${formatCombatValue(priced.reduce((sum, kill) => sum + kill[5], 0))} ISK${priced.length < kills.length ? ` · ${priced.length}/${kills.length} valued` : ''}` : 'Value unavailable');
    const profiles = [0, 0, 0, 0];
    for (const [, , , , attackers] of kills) if (attackers > 0) {
      profiles[attackers === 1 ? 0 : attackers <= 10 ? 1 : attackers <= 50 ? 2 : 3]++;
    }
    const profiled = profiles.reduce((sum, count) => sum + count, 0);
    if (profiled) row('Profile', profiles.map((count, index) => `${['Solo', 'Small', 'Medium', 'Fleet'][index]} ${count}`).join(' · ') +
      (profiled < kills.length ? ` · ${profiled}/${kills.length} classified` : ''),
    'Attackers listed on the killmail: Solo 1, Small 2–10, Medium 11–50, Fleet 51+.');
    const [spectralClass, temperature] = system.star ?? [];
    row('Star', [spectralClass, temperature && `${temperature.toLocaleString()} K`].filter(Boolean).join(' · '));
    const types = Object.entries(system.planetTypes ?? {}).sort((a, b) => b[1] - a[1])
      .map(([type, count]) => `${count} ${planetNames.get(Number(type)) ?? `type ${type}`}`).join(', ');
    row('Planets', types ? `${system.planets} · ${types}` : system.planets);
    row('Outer orbit', system.outerOrbit ? `${system.outerOrbit.toFixed(1)} AU` : null);
    row('Stargates', system.gateCount);
  }

  function renderSystemSelection() {
    const list = find('[data-combat-kills]');
    const details = find('[data-combat-details]');
    const neighbors = find('[data-combat-neighbors]');
    const killHeading = find('[data-combat-kill-heading]');
    list.replaceChildren();
    details.replaceChildren();
    neighbors.replaceChildren();
    details.hidden = !selected;
    neighbors.hidden = !selected?.neighbors.length;
    killHeading.hidden = !selected;
    if (selected) {
      const kills = killsBySystem.get(selected.id) ?? [];
      find('[data-combat-selection]').textContent = `${selected.name} · ${kills.length.toLocaleString()} reported`;
      renderSystemDetails(details, selected, kills);
      if (selected.neighbors.length) {
        const heading = document.createElement('h4');
        heading.textContent = 'Connected systems';
        neighbors.append(heading, ...selected.neighbors.map(system => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = system.name;
          button.addEventListener('click', () => selectSystem(system, true));
          return button;
        }));
      }
      killHeading.textContent = `Killmails · ${windowControl.selectedOptions[0].textContent}`;
      for (const row of kills.slice(0, 25)) {
        const [, time, , type] = row;
        const item = document.createElement('li');
        const name = catalogGroupRecords.get(type)?.name;
        item.append(combatKillmailButton(row, name ? `${name} · ${combatMapTime(time)}` : combatMapTime(time)));
        list.append(item);
      }
    }
  }

  function renderHotspots() {
    const hotspots = [...killsBySystem].filter(([id]) => systems.has(id) &&
      systems.get(id).known === (space.value === 'known'))
      .sort(([a, killsA], [b, killsB]) => killsB.length - killsA.length || killsB[0][1] - killsA[0][1] || a - b);
    const listItems = hotspots.slice(0, 20).map(([id, kills]) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.combatSystem = id;
      button.textContent = `${systems.get(id).name} · ${kills.length.toLocaleString()}`;
      item.append(button);
      return item;
    });
    if (!listItems.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No hotspots in the loaded data.';
      listItems.push(empty);
    }
    find('[data-combat-hotspots]').replaceChildren(...listItems);
  }

  function renderSide() {
    renderSystemSelection();
    renderHotspots();
  }

  function selectSystem(system, focus) {
    selected = system;
    const targetSpace = system.known ? 'known' : 'other';
    if (space.value !== targetSpace) {
      space.value = targetSpace;
      updateSpace();
      renderHotspots();
    }
    if (focus && system.x !== null) {
      centerX = system.x;
      centerY = system.y;
      zoom = Math.max(zoom, 8);
    }
    renderSystemSelection();
    draw();
  }

  function renderActivity(result) {
    hoveredSystem = undefined;
    killsBySystem = new Map();
    for (const kill of result.kills) {
      const id = kill[2];
      if (!killsBySystem.has(id)) killsBySystem.set(id, []);
      killsBySystem.get(id).push(kill);
    }
    const archived = combatArchiveCoverage(result);
    const percent = Math.floor(100 * archived);
    progress.value = archived;
    const unmapped = result.kills.filter(kill => !systems.has(kill[2]) || systems.get(kill[2]).x === null).length;
    coverage.textContent = `${result.kills.length.toLocaleString()} reported kills · ${percent}% of this window covered by completed UTC archives`;
    sources.textContent = [
      result.sampled ? `Recent sample spans ${Math.round((result.sampled[1] - result.sampled[0]) / 60_000)} min, from ${combatMapTime(result.sampled[0])} to ${combatMapTime(result.sampled[1])}.` :
        'No recent sample in this window.',
      result.fetchedAt ? `Sample fetched ${combatMapTime(result.fetchedAt)}.` : '',
      result.recentStale ? 'Showing cached recent data.' : '',
      result.loading ? 'Loading available history…' : '',
      result.incompleteSources ? `${result.incompleteSources} requested ${result.incompleteSources === 1 ? 'source' : 'sources'} unavailable.` : '',
      unmapped ? `${unmapped.toLocaleString()} kills lack a map position.` : ''
    ].filter(Boolean).join(' ');
    renderSide();
    draw();
  }

  const { refresh, stop } = monitorCombatActivity(panel, renderActivity, hasData => {
    sources.textContent = hasData ? 'Activity refresh unavailable. Showing the last loaded data.' :
      'Activity is unavailable. The solar system map is still available.';
    if (!hasData) coverage.textContent = 'No verified activity coverage.';
  });
  function loadWindow() {
    hoveredSystem = undefined;
    killsBySystem = new Map();
    progress.value = 0;
    coverage.textContent = 'Loading combat activity…';
    sources.textContent = '';
    renderSide();
    draw();
    void refresh(Number(windowControl.value), { clear: true });
  }

  windowControl.addEventListener('change', () => {
    try { localStorage.setItem('eve-combat-map-hours', windowControl.value); } catch {}
    loadWindow();
  });
  find('[data-combat-refresh]').addEventListener('click', () => void refresh(Number(windowControl.value)));
  space.addEventListener('change', () => {
    selected = undefined;
    find('[data-combat-selection]').textContent = 'Select a system';
    updateSpace();
    renderSide();
  });
  find('[data-combat-search]').addEventListener('submit', event => {
    event.preventDefault();
    const system = names.get(search.value.trim().toLowerCase());
    if (system) selectSystem(system, true);
    else {
      search.setCustomValidity('Select a solar system from the results.');
      search.reportValidity();
    }
  });
  find('[data-combat-hotspots]').addEventListener('click', event => {
    const button = event.target.closest('[data-combat-system]');
    if (button) selectSystem(systems.get(Number(button.dataset.combatSystem)), true);
  });

  function changeZoom(factor, x = width / 2, y = height / 2) {
    const before = drawScale();
    zoom = Math.min(80, Math.max(1, zoom * factor));
    const delta = 1 / before - 1 / drawScale();
    centerX += (x - width / 2) * delta;
    centerY -= (y - height / 2) * delta;
    draw();
  }

  find('.combat-map-controls').addEventListener('click', event => {
    const action = event.target.dataset.zoom;
    if (action === 'reset') resetMap();
    else if (action) changeZoom(action === 'in' ? 1.35 : 1 / 1.35);
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    changeZoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.offsetX, event.offsetY);
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const movement = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[event.key];
    if (!movement && !['+', '=', '-', 'Home'].includes(event.key)) return;
    event.preventDefault();
    if (movement) {
      centerX += movement[0] / drawScale();
      centerY += movement[1] / drawScale();
      draw();
    } else if (event.key === 'Home') resetMap();
    else changeZoom(event.key === '-' ? 1 / 1.35 : 1.35);
  });
  let drag;
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    hoverPoint = undefined;
    updateSystemHover();
    drag = { x: event.clientX, y: event.clientY, distance: 0 };
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      if (event.pointerType !== 'touch') {
        hoverPoint = [event.offsetX, event.offsetY];
        updateSystemHover();
      }
      return;
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag = { x: event.clientX, y: event.clientY, distance: drag.distance + Math.hypot(dx, dy) };
    centerX -= dx / drawScale();
    centerY += dy / drawScale();
    panFrame ??= requestAnimationFrame(() => {
      panFrame = undefined;
      draw();
    });
  });
  canvas.addEventListener('pointerup', event => {
    const click = drag && drag.distance < 4;
    drag = undefined;
    if (!click) return;
    const nearest = systemAt([event.offsetX, event.offsetY]);
    if (nearest) selectSystem(nearest, false);
  });
  canvas.addEventListener('pointerleave', () => {
    hoverPoint = undefined;
    updateSystemHover();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  const resizeObserver = new ResizeObserver(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) draw();
  });
  resizeObserver.observe(canvas);
  disposeCurrentCombatView = () => {
    stop();
    resizeObserver.disconnect();
    if (panFrame !== undefined) cancelAnimationFrame(panFrame);
    canvas.width = canvas.height = 0;
  };

  updateSpace();
  loadWindow();
}
