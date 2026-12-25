async function loadCombatSystemDetails(id) {
  const systems = loadedCombatSystems() ?? await loadSolarSystemMetadata();
  return systems.get(id);
}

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

async function openCombatKillmail(row, label) {
  const [id, timestamp, , shipTypeId, count, value, hash] = row;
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
  const isCurrent = () => !preview.signal.aborted && dialog.open && detail.isConnected;
  const report = { id, hash, timestamp };
  const feedShip = shipTypeId == null ? undefined : killmailShip(shipTypeId);
  rememberLastViewed({ type: 'killmail', name: `Killmail #${id}`, description: feedShip?.name ?? label, row, label });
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
      loadedCombatSystems() ? null : loadSolarSystemMetadata().catch(() => null),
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
