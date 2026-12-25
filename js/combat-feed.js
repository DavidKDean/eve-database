const loadCombatKillmailFeature = createCatalogueLoader('js/combat-killmail.js', () => {
  if (typeof openCombatKillmail !== 'function') throw new Error('Killmail script did not initialize.');
}, 'Killmail script could not load.');

async function showCombatKillmail(row, label, trigger) {
  const route = currentRoute;
  try {
    if (typeof openCombatKillmail !== 'function') await loadCombatKillmailFeature();
    if (currentRoute === route && (!trigger || trigger.isConnected)) await openCombatKillmail(row, label);
  } catch (error) {
    console.error('Killmail failed to open', error);
    if (currentRoute === route && trigger?.isConnected) {
      trigger.title = 'Killmail could not open. Click to retry.';
    }
  }
}

function loadedCombatSystems() {
  return typeof combatMapCatalogue === 'undefined' ? undefined : combatMapCatalogue?.systems;
}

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

const combatMapWindows = [[1, '1h'], [6, '6h'], [12, '12h'], [24, '24h'], [168, '7 days']];
function combatMapWindowHours(initialHours) {
  let hours = Number(initialHours);
  if (!hours) {
    try { hours = Number(localStorage.getItem('eve-combat-map-hours')); } catch {}
  }
  return combatMapWindows.some(([value]) => value === hours) ? hours : combatMapWindows[0][0];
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

function monitorCombatActivity(panel, render, showError, { live = false, systemId } = {}) {
  let revision, requestId = 0, timer, stopped = false;
  let currentHours;
  async function refresh(hours, { clear = false, firstResponse } = {}) {
    clearTimeout(timer);
    currentHours = hours;
    if (stopped || !panel.isConnected) return;
    if (clear) revision = undefined;
    if (live && document.hidden) return;
    const id = ++requestId;
    const isCurrent = () => !stopped && panel.isConnected && id === requestId;
    let delay = live ? 15_000 : 60_000;
    try {
      const result = await (firstResponse ?? queryCombatActivity({ hours, revision, systemId, ...(live && { live: true, ticker: true }) }));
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
  function updateVisibility() {
    if (document.hidden) {
      clearTimeout(timer);
      requestId++;
    } else if (currentHours !== undefined) {
      void refresh(currentHours);
    }
  }
  if (live) document.addEventListener('visibilitychange', updateVisibility);
  return {
    refresh,
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (live) document.removeEventListener('visibilitychange', updateVisibility);
    }
  };
}

let killmailTextContext;
function fitKillmailRowText(list) {
  const labels = list.querySelectorAll('button > span');
  const first = labels[0];
  const availableWidth = first?.clientWidth;
  if (!availableWidth) return;
  const { fontSize, fontWeight, fontFamily } = getComputedStyle(first.parentElement);
  killmailTextContext ??= document.createElement('canvas').getContext('2d');
  killmailTextContext.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  for (const label of labels) {
    const textWidth = killmailTextContext.measureText(label.textContent).width;
    label.style.fontSize = textWidth > availableWidth - 1 ? 'var(--type-label)' : '';
  }
}

function addKillmailSnapshot(button, typeId) {
  const ship = shipsByTypeId.get(typeId);
  if (!ship) return;
  const image = document.createElement('img');
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.hidden = true;
  image.addEventListener('error', () => { image.hidden = true; }, { once: true });
  button.prepend(image);
  void applyShipSnapshot(image, ship.id).catch(() => {});
}

function combatKillmailButton(row, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'combat-killmail-button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = label;
  button.addEventListener('click', () => void showCombatKillmail(row, label, button));
  return button;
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

function bindCombatTicker(card, list, pause) {
  const track = list.parentElement;
  const setTickerSpeed = speed => {
    for (const animation of list.getAnimations()) animation.updatePlaybackRate(speed);
  };
  track.addEventListener('pointerenter', () => setTickerSpeed(0.5));
  track.addEventListener('pointerleave', () => setTickerSpeed(1));

  pause.addEventListener('click', () => {
    const paused = card.toggleAttribute('data-paused');
    pause.textContent = paused ? 'Resume' : 'Pause';
  });
  return count => {
    list.style.setProperty('--ticker-duration', `${Math.max(15, count * 3.5)}s`);
    setTickerSpeed(track.matches(':hover') ? 0.5 : 1);
  };
}

function renderLastHourKills(card) {
  const list = card.querySelector('ul');
  const track = list.parentElement;
  const status = card.querySelector('[role=status]');
  const pause = card.querySelector('[data-pause-kills]');
  const syncTicker = bindCombatTicker(card, list, pause);
  const extraShipNames = new Map();
  const shipName = type => catalogGroupRecords.get(type)?.name ?? extraShipNames.get(type);
  let time;
  let lastRows;
  const { refresh, stop } = monitorCombatActivity(card, async (result, isCurrent) => {
    const count = result.killCount ?? result.kills.length;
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
        rows.length ? loadedCombatSystems() ?? loadSolarSystemMetadata().catch(() => null) : null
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
    }
    track.hidden = pause.hidden = !count;
    if (count) syncTicker(rows.length);
  }, () => {
    status.textContent = list.children.length ? 'Refresh unavailable · Showing previous reports' : 'Kill data unavailable';
  }, { live: true });
  disposeCurrentCombatView = stop;
  void refresh(1);
}
