let combatMapCatalogue;
async function indexCombatMapData() {
  const source = window.eveCombatMapData;
  const data = typeof source === 'string' ? await decodeCataloguePayload(source) : source;
  if (!Array.isArray(data?.systems)) throw new Error('The solar system map could not load.');
  combatMapCatalogue = buildCombatMapCatalogue(data);
  delete window.eveCombatMapData;
  return combatMapCatalogue;
}
let pendingCombatMapData;
const loadCombatMapData = featureBundleSource('combat-map')
  ? () => {
    pendingCombatMapData ??= indexCombatMapData().catch(error => {
      pendingCombatMapData = undefined;
      throw error;
    });
    return pendingCombatMapData;
  }
  : createCatalogueLoader('data/combat-map.js', indexCombatMapData,
    'The solar system map could not load.', { removeScript: true });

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

async function renderCombatMap(container, hours, firstResponse) {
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
  windowControl.value = String(hours);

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
  function loadWindow(response) {
    hoveredSystem = undefined;
    killsBySystem = new Map();
    progress.value = 0;
    coverage.textContent = 'Loading combat activity…';
    sources.textContent = '';
    renderSide();
    if (!response) draw();
    void refresh(Number(windowControl.value), { clear: true, firstResponse: response });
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
  loadWindow(firstResponse);
}
