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

// Stable regional tints for New Eden, keyed by the last digits of CCP region IDs.
const regionGlowColors = new Map([
  [[81, 186, 255], [4, 8, 13, 20, 26, 33, 39, 46, 50, 55, 62, 68]],
  [[61, 228, 162], [2, 7, 12, 18, 23, 30, 36, 41, 47, 53, 59, 65]],
  [[236, 96, 188], [5, 10, 15, 22, 27, 32, 37, 43, 49, 52, 58, 64, 70]],
  [[255, 87, 101], [3, 9, 16, 21, 28, 34, 40, 45, 54, 57, 63, 69]],
  [[255, 218, 78], [1, 6, 11, 17, 25, 31, 38, 42, 48, 51, 56, 61, 67, 1000]],
  [[152, 119, 255], [14, 19, 29, 35, 44, 60, 66, 1004]]
].flatMap(([color, ids]) => ids.map(id => [10000000 + id, color])));

function buildCombatMapCatalogue(data) {
  const systems = new Map(data.systems.map(([id, name, region, , , known, security, planets, gateCount,
    constellation, star, planetTypes, outerOrbit, spatial], mapIndex) => [id, {
    id, mapIndex, name, regionId: region, region: data.regions[region], known, security, planets, gateCount,
    constellation: data.constellations?.[constellation], star, planetTypes, outerOrbit, spatial, neighbors: []
  }]));
  for (const [a, b] of data.gates) {
    if (systems.has(a) && systems.has(b)) {
      systems.get(a).neighbors.push(systems.get(b));
      systems.get(b).neighbors.push(systems.get(a));
    }
  }
  const planetNames = new Map((window.eveCelestialTypes ?? []).filter(([, , kind]) => kind === 'Planet')
    .map(([id, name]) => [id, name.slice(8, -1)]));
  const regionLabels = [...Map.groupBy([...systems.values()].filter(system => system.known && system.spatial),
    system => system.region)].filter(([name]) => name).map(([name, members]) => ({
      name, spatial: [0, 1, 2].map(axis =>
        members.reduce((sum, system) => sum + system.spatial[axis], 0) / members.length)
    }));
  const names = new Map([...systems.values()].map(system => [system.name.toLowerCase(), system]));
  return { systems, names, planetNames, regionLabels, connections: data.gates };
}

function shortestStargateRoute(start, destination) {
  const previous = new Map([[start, null]]);
  const queue = [start];
  for (let index = 0; index < queue.length; index++) {
    const system = queue[index];
    if (system === destination) {
      const route = [];
      for (let step = system; step; step = previous.get(step)) route.push(step);
      return route.reverse();
    }
    for (const neighbor of system.neighbors) {
      if (previous.has(neighbor)) continue;
      previous.set(neighbor, system);
      queue.push(neighbor);
    }
  }
  return [];
}

function stargateRouteThrough(stops) {
  const steps = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const leg = shortestStargateRoute(stops[i - 1], stops[i]);
    if (!leg.length) return [];
    steps.push(...leg.slice(1));
  }
  return steps;
}

async function renderCombatMap(container, hours, firstResponse, selection) {
  const route = currentRoute;
  container.innerHTML = `<section class="combat-map" aria-label="Map">
    <section class="combat-coverage" aria-label="Activity data coverage">
      <p data-combat-coverage role="status">Loading solar system map…</p>
      <div class="combat-coverage-meter">
        <progress data-combat-progress aria-label="Window covered by complete UTC archives" aria-describedby="combat-coverage-tooltip" tabindex="0" max="1" value="0"></progress>
        <span id="combat-coverage-tooltip" data-combat-sources role="tooltip"></span>
      </div>
      <div class="combat-hotspot-ticker">
        <h3 id="combat-hotspot-heading" data-combat-hotspot-heading>Most active systems</h3>
        <div class="home-kill-track"><ul data-combat-hotspots aria-labelledby="combat-hotspot-heading"></ul></div>
        <button type="button" data-combat-pause-hotspots aria-label="Pause or resume active systems ticker" hidden>Pause</button>
      </div>
    </section>
    <div class="combat-map-layout">
      <div class="combat-map-viewport">
        <canvas tabindex="0" aria-label="New Eden map. Left-drag or use arrow keys to rotate. Right-drag or use Shift with arrow keys to pan. Scroll or use plus and minus to zoom. Select a system and use Options for actions."></canvas>
        <svg class="combat-map-compass" viewBox="-44 -44 88 88" role="img" aria-label="Map orientation">
          <circle r="43" fill="#09141ee8" stroke="#354a5e"/>
          <circle r="27" fill="none" stroke="#344759" stroke-dasharray="1 4.3"/>
          <g data-map-plane fill="none" stroke="#65859c">
            <circle r="24"/>
            <g data-map-heading>
              <path d="M-24 0H24 M0 -24V24"/>
              <path d="M0 -25L-4 -14L0 -17L4 -14Z" fill="#ffda91" stroke="none"/>
            </g>
          </g>
          <text fill="#ffda91">N</text><text>E</text><text>S</text><text>W</text>
          <path data-map-lift stroke="#6ce4db" stroke-width="2"/>
          <circle r="2.5" fill="#6ce4db"/>
          <text data-map-up fill="#6ce4db">UP</text>
        </svg>
        <p class="subhead combat-map-preview-status" role="status" hidden>The map preview is unavailable. Search for a system or select one from Most active systems to see its details and killmails.</p>
        <div class="combat-system-popup" data-combat-popup hidden aria-hidden="true">
          <h3></h3><p></p><dl class="combat-system-details"></dl>
        </div>
        <div class="combat-map-controls">
          <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
          <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
          <button type="button" data-zoom="reset">Reset View</button>
          <button type="button" data-combat-leave-region hidden>All systems</button>
        </div>
        <aside class="combat-navigation" aria-label="System search and route">
          <div class="combat-nav-bar">
            <form data-combat-search role="search">
              <input type="search" list="combat-systems" aria-label="System" placeholder="Find a system" required>
              <datalist id="combat-systems"></datalist>
              <button type="submit" aria-label="Find system" title="Find system">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <circle cx="8" cy="8" r="5.5"/><path d="M12 12l6 6"/>
                </svg>
              </button>
            </form>
            <button type="button" data-nav-filters aria-controls="combat-filters" aria-expanded="false">Filters</button>
          </div>
          <div id="combat-filters" hidden>
            <label>Time window <select data-combat-window>${combatMapWindows.map(([hours, label]) =>
              `<option value="${hours}">${label}</option>`).join('')}</select></label>
            <label>Space <select data-combat-space><option value="known">New Eden</option>
              <option value="other">Wormholes and other systems</option></select></label>
            <button type="button" data-combat-refresh>Refresh</button>
          </div>
          <section data-pilot-location aria-label="Pilot location" hidden>
            <header>
              <strong data-location-name></strong>
              <label hidden><input type="checkbox" data-follow-pilot> Follow pilot</label>
              <button type="button" data-location-action>Enable location</button>
            </header>
            <div data-pilot-system hidden></div>
            <div data-location-status role="status"></div>
          </section>
          <section class="combat-selected-system" aria-label="Selected system" hidden>
            <header>
              <h3 id="combat-selection-title" data-combat-selection aria-live="polite">Select a system</h3>
              <button type="button" id="combat-selection-actions" data-combat-system-actions hidden aria-haspopup="dialog">Options</button>
            </header>
            <button type="button" data-combat-toggle-overlay hidden aria-expanded="true"
              aria-controls="combat-selection-actions combat-selection-details"
              aria-label="Minimize system overlay" title="Minimize system overlay"></button>
            <div id="combat-selection-details" data-combat-details hidden>
              ${renderCatalogueInfoTabs([
                ['overview', 'Overview', `
                  <dl class="combat-system-details" data-combat-detail-group="overview"></dl>
                  <div class="combat-system-neighbors" data-combat-neighbors aria-label="Connected systems"></div>`],
                ['combat', 'Combat', `
                  <dl class="combat-system-details" data-combat-detail-group="combat"></dl>
                  <h4 data-combat-kill-heading>Recent killmails</h4>
                  <ol data-combat-kills aria-label="Recent killmails"></ol>`]
              ], 'combat-selection', 'Selected system details')}
            </div>
          </section>
          <div data-nav-location hidden></div>
          <section class="combat-route" data-combat-route hidden aria-label="Stargate route">
            <header>
              <h3>Route <span data-nav-jumps></span></h3>
              <button type="button" data-nav-expand aria-expanded="false" aria-controls="combat-jump-list">Jump list</button>
            </header>
            <p data-nav-hint role="status" hidden></p>
            <div data-nav-next></div>
            <div data-nav-strip role="group" aria-label="Jumps by security status"></div>
            <div data-nav-end></div>
            <div id="combat-jump-list" hidden>
              <p data-combat-route-summary role="status"></p>
              <ol data-combat-route-steps></ol>
            </div>
            <div class="combat-route-actions">
              <button type="button" data-combat-clear-route>Clear route</button>
              <button type="button" data-combat-send-route aria-haspopup="dialog" disabled>Send route to EVE</button>
            </div>
            <p data-route-result role="status" hidden></p>
            <dialog class="eve-route-review" data-route-review aria-labelledby="eve-route-title">
              <form>
                <h2 id="eve-route-title">Send route to EVE</h2>
                <p>Character <strong data-route-pilot></strong></p>
                <p>Log in as this character in EVE. EVE calculates the jumps between these stops.</p>
                <label><input type="checkbox" name="includeStart" checked> Include <strong data-route-start-name></strong> as the first stop</label>
                <ol data-route-preview aria-label="Waypoints in order"></ol>
                <fieldset>
                  <legend>Current route in EVE</legend>
                  <label><input type="radio" name="mode" value="replace" required> Replace current route</label>
                  <label><input type="radio" name="mode" value="append" required> Append to current route</label>
                </fieldset>
                <p data-route-feedback role="status"></p>
                <footer>
                  <button type="button" data-route-cancel>Cancel</button>
                  <button type="submit" data-route-confirm disabled>Send route to EVE</button>
                </footer>
              </form>
            </dialog>
          </section>
        </aside>
        <button type="button" data-pilot-marker hidden>
          <svg viewBox="-13 -13 26 26" aria-hidden="true">
            <path class="pilot-pin" fill-rule="evenodd" d="M0 12C-2 8-9 1-9-3a9 9 0 1 1 18 0C9 1 2 8 0 12ZM-3.5-3a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0Z"/>
            <path class="pilot-arrow" d="M12 0-9-9-5 0-9 9Z"/>
          </svg>
        </button>
        <div class="combat-map-legend" aria-label="Map legend">
          <span data-pilot-legend hidden>Active pilot</span>
          <span class="combat-highsec">High-sec</span><span class="combat-lowsec">Low-sec</span>
          <span class="combat-nullsec">Null-sec / other</span><span class="combat-hotspot">Reported kills</span>
        </div>
      </div>
    </div>
    <div class="combat-system-actions" data-combat-menu popover role="dialog" aria-label="System actions" aria-describedby="combat-selection-title">
      <button type="button" data-combat-action="solar">Solar System View</button>
      <button type="button" data-combat-action="region">View region</button>
      <button type="button" data-combat-action="start">Set route start</button>
      <button type="button" data-combat-action="destination">Set route end</button>
      <button type="button" data-combat-waypoint hidden></button>
    </div>
    <section class="solar-system-view" data-solar-view hidden aria-label="Solar System View">
      <header><h2></h2><button type="button" data-solar-back>Back to Map</button></header>
      <div data-solar-content></div>
    </section>
  </section>`;
  const panel = container.firstElementChild;
  const find = selector => panel.querySelector(selector);
  const hotspotList = find('[data-combat-hotspots]');
  const pauseHotspots = find('[data-combat-pause-hotspots]');
  const syncHotspotTicker = bindCombatTicker(find('.combat-hotspot-ticker'), hotspotList, pauseHotspots);
  let previousHotspots;
  const overlayToggle = find('[data-combat-toggle-overlay]');
  const systemDetails = find('[data-combat-details]');
  const systemActions = find('[data-combat-system-actions]');
  overlayToggle.addEventListener('click', () => {
    const expand = overlayToggle.getAttribute('aria-expanded') !== 'true';
    overlayToggle.setAttribute('aria-expanded', String(expand));
    overlayToggle.title = expand ? 'Minimize system overlay' : 'Maximize system overlay';
    overlayToggle.setAttribute('aria-label', overlayToggle.title);
    systemDetails.hidden = systemActions.hidden = !expand;
  });
  const selectedTabs = systemDetails.querySelector('[role="tablist"]');
  selectedTabs.addEventListener('click', event => {
    if (event.target.matches('[role="tab"]')) selectInformationTab(event.target);
  });
  selectedTabs.addEventListener('keydown', event => {
    if (event.target.matches('[role="tab"]')) navigateInformationTabs(event);
  });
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
  const menu = find('[data-combat-menu]');
  const leaveRegion = find('[data-combat-leave-region]');
  const solarView = find('[data-solar-view]');
  const solarContent = find('[data-solar-content]');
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

  let selected, positioned, visibleConnections, bounds, centerX, centerY, centerZ, zoom = 1;
  let yaw, pitch, right, up;
  let focusPilotOnOpen = false;
  let activeRegion, menuSystem, routeStart, routeDestination;
  const waypoints = [];
  let routeSteps = [];
  let solarRequest, disposeSolarView;
  let killsBySystem = new Map();
  let width = 1, height = 1;
  let hoverPoint, hoveredSystem;
  let panFrame, pilotPanFrame;
  const screenX = new Float64Array(systems.size);
  const screenY = new Float64Array(systems.size);
  const projection = [0, 0];
  const pickRadius = 12;
  const pickCell = pickRadius * 2;
  let pickGrid;
  let lastProjection;
  const labelWidths = new Map();
  const regionLabelWidths = new Map();
  let labelCells = new Uint8Array(0);
  const projectedRegions = new Map();
  const systemRegions = new Array(systems.size);
  for (const system of systems.values()) {
    if (!system.region) continue;
    if (!projectedRegions.has(system.region)) {
      projectedRegions.set(system.region, { color: regionGlowColors.get(system.regionId) });
    }
    systemRegions[system.mapIndex] = projectedRegions.get(system.region);
  }
  const fitScale = (w = width, h = height) => Math.min(w / bounds.width, h / bounds.height);
  const drawScale = () => zoom * fitScale();
  // The rim shows the heading even when the projected plane turns edge-on.
  const compass = find('.combat-map-compass');
  const plane = compass.querySelector('[data-map-plane]');
  const heading = compass.querySelector('[data-map-heading]');
  const cardinalLabels = compass.querySelectorAll('text:not([data-map-up])');
  const liftLine = compass.querySelector('[data-map-lift]');
  const liftLabel = compass.querySelector('[data-map-up]');
  function updateCompass(cosine, sine, lift) {
    plane.setAttribute('transform', `scale(1 ${lift})`);
    heading.setAttribute('transform', `rotate(${-yaw * 180 / Math.PI})`);
    // Keep the labels upright. North is -Z in our stored coordinates.
    const east = [cosine, -sine], north = [-sine, -cosine];
    const points = [north, east, north, east];
    cardinalLabels.forEach((label, index) => {
      const radius = index < 2 ? 35 : -35;
      label.setAttribute('x', points[index][0] * radius);
      label.setAttribute('y', points[index][1] * radius);
    });
    // Match the signed screen-space drag: an upward tilt has negative pitch.
    const y = up[1] * 23;
    liftLine.setAttribute('d', `M0 0V${y}`);
    liftLabel.setAttribute('y', y);
    compass.setAttribute('aria-label', `Map orientation. Heading ${(Math.round(yaw * 180 / Math.PI) % 360 + 360) % 360}°, tilt ${Math.round(pitch * 180 / Math.PI)}°.`);
  }

  function orientMap(angle, tilt) {
    yaw = angle;
    pitch = Math.max(-1.55, Math.min(1.55, tilt));
    const cosine = Math.cos(yaw), sine = Math.sin(yaw);
    // The catalogue stores depth as -Z. Zero tilt faces down with New Eden's north up.
    const lift = Math.cos(pitch);
    right = [cosine, 0, sine];
    up = [sine * lift, Math.sin(pitch), -cosine * lift];
    updateCompass(cosine, sine, lift);
  }

  function project({ spatial }, scale, target = [0, 0]) {
    const x = spatial[0] - centerX, y = spatial[1] - centerY, z = spatial[2] - centerZ;
    target[0] = width / 2 + (x * right[0] + z * right[2]) * scale;
    target[1] = height / 2 - (x * up[0] + y * up[1] + z * up[2]) * scale;
    return target;
  }

  function shiftCenter(x, y) {
    centerX += x * right[0] + y * up[0];
    centerY += y * up[1];
    centerZ += x * right[2] + y * up[2];
  }
  const hasPosition = system => Boolean(system?.spatial);
  const systemInView = system => system && system.known === (space.value === 'known') &&
    (!activeRegion || system.region === activeRegion);

  function systemAt([x, y]) {
    const columns = Math.ceil(width / pickCell) + 2;
    if (!pickGrid) {
      pickGrid = new Map();
      for (const system of positioned) {
        const px = screenX[system.mapIndex], py = screenY[system.mapIndex];
        if (px < -pickRadius || px > width + pickRadius || py < -pickRadius || py > height + pickRadius) continue;
        const key = Math.floor(py / pickCell) * columns + Math.floor(px / pickCell);
        const systemsInCell = pickGrid.get(key);
        if (systemsInCell) systemsInCell.push(system);
        else pickGrid.set(key, [system]);
      }
    }
    let nearest, distance = pickRadius ** 2;
    const left = Math.floor((x - pickRadius) / pickCell), right = Math.floor((x + pickRadius) / pickCell);
    const top = Math.floor((y - pickRadius) / pickCell), bottom = Math.floor((y + pickRadius) / pickCell);
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        for (const system of pickGrid.get(row * columns + column) ?? []) {
          const offset = (screenX[system.mapIndex] - x) ** 2 + (screenY[system.mapIndex] - y) ** 2;
          if (offset < distance || (nearest && offset === distance && system.mapIndex < nearest.mapIndex)) {
            nearest = system;
            distance = offset;
          }
        }
      }
    }
    return nearest;
  }

  function systemHeading(system, kills) {
    return kills.length ? `${system.name} · ${kills.length.toLocaleString()} reported` : system.name;
  }

  function updateSystemHover(reposition = false) {
    const system = !menu.matches(':popover-open') && hoverPoint && systemAt(hoverPoint);
    if (!system) {
      popup.hidden = true;
      hoveredSystem = undefined;
      return;
    }
    if (system === hoveredSystem && !reposition) return;
    if (system !== hoveredSystem) {
      hoveredSystem = system;
      const kills = killsBySystem.get(system.id) ?? [];
      popup.querySelector('h3').textContent = systemHeading(system, kills);
      popup.querySelector('p').textContent = `Combat · ${windowControl.selectedOptions[0].textContent}`;
      const details = popup.querySelector('dl');
      details.replaceChildren();
      renderSystemDetails(details, system, kills);
    }
    popup.hidden = false;
    const x = screenX[system.mapIndex], y = screenY[system.mapIndex];
    const { offsetWidth: popupWidth, offsetHeight: popupHeight } = popup;
    const left = x + popupWidth + 16 <= width ? x + 14 : x - popupWidth - 14;
    popup.style.left = `${Math.max(6, Math.min(width - popupWidth - 6, left))}px`;
    popup.style.top = `${Math.max(6, Math.min(height - popupHeight - 6, y + 10))}px`;
  }

  function drawSystemLabels(candidates) {
    const columns = Math.ceil(width / 16) + 1;
    const size = columns * (Math.ceil(height / 16) + 1);
    if (labelCells.length < size) labelCells = new Uint8Array(size);
    else labelCells.fill(0, 0, size);
    context.font = '12px system-ui';
    context.textBaseline = 'middle';
    context.strokeStyle = '#09141e';
    context.lineWidth = 3;
    candidate: for (const { system, x, y, count } of candidates) {
      if (x < 0 || x > width || y < 8 || y > height - 8) continue;
      if (!labelWidths.has(system.name)) labelWidths.set(system.name, context.measureText(system.name).width);
      const labelWidth = labelWidths.get(system.name);
      const left = x + 9 + labelWidth <= width - 2 ? x + 9 : x - labelWidth - 9;
      if (left < 2) continue;
      // A 16px-high label covers two adjacent grid rows. Reject on the first collision.
      const start = Math.floor((y - 8) / 16) * columns + Math.floor(left / 16);
      const end = start + Math.floor((left + labelWidth + 4) / 16) - Math.floor(left / 16);
      for (let cell = start; cell <= end; cell++) {
        if (labelCells[cell] || labelCells[cell + columns]) continue candidate;
      }
      for (let cell = start; cell <= end; cell++) labelCells[cell] = labelCells[cell + columns] = 1;
      context.fillStyle = system === selected ? '#edf5fa' : count ? '#fff4cb' : '#a7bdcd';
      context.strokeText(system.name, left, y);
      context.fillText(system.name, left, y);
    }
  }

  // Cache the soft light separately from the sharp stars and activity overlays.
  const glowLayer = document.createElement('canvas');
  const light = glowLayer.getContext('2d');
  let glowImage, glowScaleX, glowScaleY, glowRadius;

  // Stamp a soft falloff into one small pixel buffer. Keeping the strongest light
  // per pixel prevents dense clusters from washing out their security dots.
  function lightStar(x, y, color, radius) {
    const { width: w, height: h, data } = glowImage;
    const left = Math.max(0, Math.ceil(x - radius)), right = Math.min(w - 1, Math.floor(x + radius));
    const top = Math.max(0, Math.ceil(y - radius)), bottom = Math.min(h - 1, Math.floor(y + radius));
    const inverse = 1 / (radius * radius);
    for (let row = top; row <= bottom; row++) {
      const vertical = 1 - (row - y) ** 2 * inverse;
      let pixel = (row * w + left) * 4;
      for (let col = left; col <= right; col++, pixel += 4) {
        const weight = vertical - (col - x) ** 2 * inverse;
        if (weight <= 0) continue;
        const alpha = 175 * weight * weight;
        if (alpha <= data[pixel + 3]) continue;
        data[pixel] = color[0];
        data[pixel + 1] = color[1];
        data[pixel + 2] = color[2];
        data[pixel + 3] = alpha;
      }
    }
  }

  // Rasterize each intra-region gate once along its longer axis. Sampling the
  // perpendicular distance avoids stamping overlapping halos along the line.
  function lightGate(x, y, dx, dy, color, radius) {
    const { width: w, height: h, data } = glowImage;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const length = horizontal ? dx : dy;
    const slope = (horizontal ? dy : dx) / length;
    const start = horizontal ? x : y, across = horizontal ? y : x;
    const first = Math.max(0, Math.ceil(Math.min(start, start + length)));
    const last = Math.min((horizontal ? w : h) - 1, Math.floor(Math.max(start, start + length)));
    const span = radius * Math.sqrt(1 + slope * slope);
    const inverse = 1 / (span * span);
    const limit = (horizontal ? h : w) - 1;
    // ImageData is row-major. A horizontal gate advances by one pixel
    // along the line and one full row across it (the reverse for vertical).
    const stride = horizontal ? 1 : w, step = horizontal ? w : 1;
    for (let col = first; col <= last; col++) {
      const middle = across + (col - start) * slope;
      const low = Math.max(0, Math.ceil(middle - span)), high = Math.min(limit, Math.floor(middle + span));
      let pixel = (col * stride + low * step) * 4;
      for (let row = low; row <= high; row++, pixel += step * 4) {
        const weight = 1 - (row - middle) ** 2 * inverse;
        const alpha = 75 * weight * weight;
        if (alpha <= data[pixel + 3]) continue;
        data[pixel] = color[0];
        data[pixel + 1] = color[1];
        data[pixel + 2] = color[2];
        data[pixel + 3] = alpha;
      }
    }
  }

  function prepareGlowLayer() {
    // Use a smaller light buffer for the dense overview. Preserve halo size
    // in CSS pixels and the full glow resolution for regional views.
    const divisor = activeRegion || zoom >= 4 ? 4 : 6;
    const w = Math.ceil(width / divisor), h = Math.ceil(height / divisor);
    if (!glowImage || glowLayer.width !== w || glowLayer.height !== h) {
      glowLayer.width = w;
      glowLayer.height = h;
      glowImage = light.createImageData(w, h);
    } else glowImage.data.fill(0);
    glowScaleX = w / width;
    glowScaleY = h / height;
    glowRadius = Math.min(20, 7 + 2 * Math.sqrt(zoom * (activeRegion ? 10 : 1))) / divisor;
  }

  function lightConnection(a, b, x, y, tx, ty) {
    const region = systemRegions[a];
    if (!region?.color || region !== systemRegions[b]) return;
    const dx = (tx - x) * glowScaleX, dy = (ty - y) * glowScaleY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < glowRadius) return;
    lightGate(x * glowScaleX, y * glowScaleY, dx, dy, region.color, glowRadius * 0.65);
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
    const trackRegions = !activeRegion && zoom > 1 && space.value === 'known';
    const camera = [positioned, width, height, scale, centerX, centerY, centerZ, yaw, pitch];
    const projectionChanged = !lastProjection || camera.some((value, index) => value !== lastProjection[index]);
    // Reuse the star projections and gate visibility checks from the main pass.
    const refreshGlow = projectionChanged && space.value === 'known';
    if (projectionChanged) {
      if (refreshGlow) prepareGlowLayer();
      lastProjection = camera;
      pickGrid = undefined;
      if (trackRegions) {
        for (const region of projectedRegions.values()) {
          region.left = region.top = Infinity;
          region.right = region.bottom = -Infinity;
          region.visibleX = region.visibleY = region.count = 0;
        }
      }
      for (const system of positioned) {
        project(system, scale, projection);
        screenX[system.mapIndex] = projection[0];
        screenY[system.mapIndex] = projection[1];
        const region = systemRegions[system.mapIndex];
        if (refreshGlow && region?.color) {
          const gx = projection[0] * glowScaleX, gy = projection[1] * glowScaleY;
          if (gx >= -glowRadius && gx <= glowImage.width + glowRadius &&
              gy >= -glowRadius && gy <= glowImage.height + glowRadius) {
            lightStar(gx, gy, region.color, glowRadius);
          }
        }
        if (!trackRegions || !region) continue;
        const x = projection[0], y = projection[1];
        region.left = Math.min(region.left, x);
        region.right = Math.max(region.right, x);
        region.top = Math.min(region.top, y);
        region.bottom = Math.max(region.bottom, y);
        if (x >= 0 && x <= width && y >= 0 && y <= height) {
          region.visibleX += x;
          region.visibleY += y;
          region.count++;
        }
      }
      // Use the complete projected region for both system names and killmail rings.
      if (trackRegions) {
        for (const region of projectedRegions.values()) {
          region.showSystems = region.right - region.left >= width / 2 || region.bottom - region.top >= height / 2;
        }
      }
    }

    context.strokeStyle = '#26394e';
    context.beginPath();
    for (let i = 0; i < visibleConnections.length; i += 2) {
      const a = visibleConnections[i], b = visibleConnections[i + 1];
      const x = screenX[a], y = screenY[a], tx = screenX[b], ty = screenY[b];
      // Keep lines that cross the viewport even when both endpoints are outside.
      if ((x < -1 && tx < -1) || (x > width + 1 && tx > width + 1) ||
          (y < -1 && ty < -1) || (y > height + 1 && ty > height + 1)) continue;
      if (refreshGlow) lightConnection(a, b, x, y, tx, ty);
      context.moveTo(x, y);
      context.lineTo(tx, ty);
    }
    // Composite before stroking the current path so gate lines remain sharp.
    if (refreshGlow) light.putImageData(glowImage, 0, 0);
    if (space.value === 'known') {
      context.globalAlpha = 0.32;
      context.drawImage(glowLayer, 0, 0, width, height);
      context.globalAlpha = 1;
    }
    context.lineWidth = 0.55;
    context.stroke();
    if (routeSteps.length > 1) {
      context.beginPath();
      for (let index = 1; index < routeSteps.length; index++) {
        const previous = routeSteps[index - 1];
        const next = routeSteps[index];
        if (!systemInView(previous) || !systemInView(next) || !hasPosition(previous) || !hasPosition(next)) continue;
        context.moveTo(screenX[previous.mapIndex], screenY[previous.mapIndex]);
        context.lineTo(screenX[next.mapIndex], screenY[next.mapIndex]);
      }
      context.strokeStyle = '#f4ce79';
      context.lineWidth = 2.3;
      context.stroke();
    }
    if (selected && positioned.includes(selected)) {
      const x = screenX[selected.mapIndex], y = screenY[selected.mapIndex];
      context.beginPath();
      for (const neighbor of selected.neighbors) {
        if (!systemInView(neighbor) || !hasPosition(neighbor)) continue;
        const tx = screenX[neighbor.mapIndex], ty = screenY[neighbor.mapIndex];
        context.moveTo(x, y);
        context.lineTo(tx, ty);
      }
      context.strokeStyle = '#5caab7';
      context.lineWidth = 1.1;
      context.stroke();
    }
    const systemLabels = [];
    for (const system of positioned) {
      const x = screenX[system.mapIndex], y = screenY[system.mapIndex];
      if (x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      const count = killsBySystem.get(system.id)?.length ?? 0;
      const detailed = activeRegion || (trackRegions && systemRegions[system.mapIndex]?.showSystems);
      if (detailed && system !== selected) systemLabels.push({ system, x, y, count });
      if (detailed && count) {
        const radius = Math.min(18, 3 + Math.log2(count + 1) * 1.6);
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fillStyle = '#fa803432';
        context.fill();
        context.strokeStyle = '#ff9b57';
        context.lineWidth = 1;
        context.stroke();
      }
      context.fillStyle = system.known && system.security >= 0.45 ? '#69d8b8'
        : system.known && system.security > 0 ? '#e5a16d' : '#8d9cce';
      context.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
    }
    systemLabels.sort((a, b) => b.count - a.count);
    if (!activeRegion && space.value === 'known') {
      context.font = '10px system-ui';
      context.textBaseline = 'middle';
      context.fillStyle = '#9aaac4';
      const visible = [];
      for (const region of regionLabels) {
        let [x, y] = project(region, scale);
        if (!regionLabelWidths.has(region.name)) {
          regionLabelWidths.set(region.name, context.measureText(region.name).width);
        }
        const extent = regionLabelWidths.get(region.name);
        const projected = projectedRegions.get(region.name);
        if (trackRegions && projected?.count && projected.showSystems &&
            (x < extent / 2 || x > width - extent / 2 || y < 12 || y > height - 12)) {
          x = Math.max(extent / 2, Math.min(width - extent / 2, projected.visibleX / projected.count));
          y = Math.max(12, Math.min(height - 12, projected.visibleY / projected.count));
        }
        if (x < extent / 2 || x > width - extent / 2 || y < 12 || y > height - 12 ||
            visible.some(label => Math.abs(y - label.y) < 15 && Math.abs(x - label.x) < 12 + (extent + label.extent) / 2)) continue;
        context.fillText(region.name, x - extent / 2, y);
        visible.push({ x, y, extent });
      }
    }
    if (selected && positioned.includes(selected)) {
      const x = screenX[selected.mapIndex], y = screenY[selected.mapIndex];
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.strokeStyle = '#7de8df';
      context.lineWidth = 1.5;
      context.stroke();
      systemLabels.unshift({ system: selected, x, y });
    }
    if (systemLabels.length) drawSystemLabels(systemLabels);
    positionPilotMarker();
    if (hoverPoint) updateSystemHover(true);
  }

  function resetMap() {
    cancelPilotPan();
    focusPilotOnOpen = false;
    [centerX, centerY, centerZ] = bounds.center;
    orientMap(0, 0);
    zoom = 1;
    draw();
  }

  function mapBounds(members) {
    if (!members.length) return { center: [0, 0, 0], width: 1, height: 1 };
    const center = [0, 1, 2].map(axis => {
      const coordinates = members.map(system => system.spatial[axis]);
      return (Math.min(...coordinates) + Math.max(...coordinates)) / 2;
    });
    let radius = 0;
    for (const { spatial } of members) {
      radius = Math.max(radius, Math.hypot(spatial[0] - center[0], spatial[1] - center[1], spatial[2] - center[2]));
    }
    const diameter = Math.max(1e-6, radius * 2.24);
    return { center, width: diameter, height: diameter };
  }

  function updateSpace({ preserveView = false } = {}) {
    // Region and universe views fit different extents. Preserve pixels per map unit.
    const previousScale = preserveView ? drawScale() : undefined;
    hoverPoint = undefined;
    updateSystemHover();
    const visible = system => systemInView(system) && hasPosition(system);
    positioned = [...systems.values()].filter(visible);
    bounds = mapBounds(positioned);
    const edges = [];
    for (const [a, b] of connections) {
      const start = systems.get(a), end = systems.get(b);
      if (visible(start) && visible(end)) {
        edges.push(start.mapIndex, end.mapIndex);
      }
    }
    visibleConnections = new Uint32Array(edges);
    leaveRegion.hidden = !activeRegion;
    find('[data-combat-hotspot-heading]').textContent = activeRegion ? `${activeRegion} activity` : 'Most active systems';
    if (preserveView) zoom = previousScale / fitScale();
    else resetMap();
  }

  function renderSystemDetails(details, system, kills) {
    const row = (term, value, title, group = 'combat') => {
      if (value === null || value === undefined || value === '') return;
      const label = document.createElement('dt');
      const description = document.createElement('dd');
      label.textContent = term;
      description.textContent = value;
      if (title) label.title = title;
      (details.querySelector(`[data-combat-detail-group="${group}"]`) ?? details).append(label, description);
    };
    const security = system.known ? (system.security >= 0.45 ? 'High-sec' : system.security > 0 ? 'Low-sec' : 'Null-sec') : 'Other space';
    const location = [system.security.toFixed(2), security, system.region, system.constellation].filter(Boolean).join(' · ');
    const [spectralClass, temperature] = system.star ?? [];
    row('Star', [spectralClass, temperature && `${temperature.toLocaleString()} K`].filter(Boolean).join(' · '), undefined, 'overview');
    const types = Object.entries(system.planetTypes ?? {}).sort((a, b) => b[1] - a[1])
      .map(([type, count]) => `${count} ${planetNames.get(Number(type)) ?? `type ${type}`}`).join(', ');
    const planets = [system.planets, types, system.outerOrbit ? `Outer orbit ${system.outerOrbit.toFixed(1)} AU` : null];
    row('Planets', planets.filter(value => value || value === 0).join(' · '), undefined, 'overview');
    row('Location', location, undefined, 'overview');
    row('Stargates', system.gateCount, undefined, 'overview');
    if (!kills.length) return;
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
  }

  function renderSystemSelection() {
    const list = find('[data-combat-kills]');
    const neighbors = find('[data-combat-neighbors]');
    list.replaceChildren();
    for (const group of systemDetails.querySelectorAll('dl')) group.replaceChildren();
    neighbors.replaceChildren();
    find('.combat-selected-system').hidden = !selected;
    overlayToggle.hidden = !selected;
    systemDetails.hidden = systemActions.hidden = !selected || overlayToggle.getAttribute('aria-expanded') === 'false';
    if (selected) {
      const kills = killsBySystem.get(selected.id) ?? [];
      find('[data-combat-selection]').textContent = systemHeading(selected, kills);
      selectedTabs.hidden = kills.length === 0;
      if (selectedTabs.hidden) selectInformationTab(find('#combat-selection-tab-overview'));
      renderSystemDetails(systemDetails, selected, kills);
      if (selected.neighbors.length) {
        neighbors.append(...selected.neighbors.map(system => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = system.name;
          button.addEventListener('click', () => selectSystem(system, true));
          return button;
        }));
      } else neighbors.textContent = 'No mapped stargate connections.';
      find('[data-combat-kill-heading]').textContent = `Killmails · ${windowControl.selectedOptions[0].textContent}`;
      for (const row of kills.slice(0, 25)) {
        const [, time, , type] = row;
        const item = document.createElement('li');
        const name = catalogGroupRecords.get(type)?.name;
        const timestamp = combatMapTime(time);
        const label = name ? `${name} · ${timestamp}` : timestamp;
        const button = combatKillmailButton(row, label);
        button.title = label;
        const text = document.createElement('span');
        text.textContent = label;
        button.replaceChildren(text);
        addKillmailSnapshot(button, type);
        item.append(button);
        list.append(item);
      }
      fitKillmailRowText(list);
    }
  }

  function renderHotspots() {
    const hotspots = [...killsBySystem].filter(([id]) => systemInView(systems.get(id)))
      .sort(([a, killsA], [b, killsB]) => killsB.length - killsA.length || killsB[0][1] - killsA[0][1] || a - b);
    const top = hotspots.slice(0, 20);
    const key = top.map(([id, kills]) => `${id}:${kills.length}`).join();
    if (key === previousHotspots) return;
    previousHotspots = key;
    const listItems = top.map(([id, kills]) => {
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
    hotspotList.replaceChildren(...listItems);
    pauseHotspots.hidden = !top.length;
    syncHotspotTicker(top.length);
  }

  function renderSide() {
    renderSystemSelection();
    renderHotspots();
    updateRouteActivity();
  }

  function cancelPilotPan() {
    if (pilotPanFrame === undefined) return;
    cancelAnimationFrame(pilotPanFrame);
    pilotPanFrame = undefined;
    canvas.removeAttribute('aria-busy');
  }

  function panFrom([x, y, z]) {
    const targetX = centerX, targetY = centerY, targetZ = centerZ;
    const dx = targetX - x, dy = targetY - y, dz = targetZ - z;
    const [fromX, fromY] = project({ spatial: [x, y, z] }, drawScale());
    const distance = Math.hypot(fromX - width / 2, fromY - height / 2);
    if (distance < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Ease between camera centers, including the offset for the navigation panel.
    // Only translation changes, so zoom and orientation stay fixed during the jump.
    const duration = Math.min(720, 320 + distance * 0.45);
    let start;
    function step(time) {
      start ??= time;
      const t = Math.min(1, (time - start) / duration);
      if (t < 1) {
        const progress = t * t * (3 - 2 * t);
        centerX = x + dx * progress;
        centerY = y + dy * progress;
        centerZ = z + dz * progress;
        pilotPanFrame = requestAnimationFrame(step);
      } else {
        centerX = targetX;
        centerY = targetY;
        centerZ = targetZ;
        pilotPanFrame = undefined;
        canvas.removeAttribute('aria-busy');
      }
      draw();
    }
    centerX = x;
    centerY = y;
    centerZ = z;
    canvas.setAttribute('aria-busy', 'true');
    pilotPanFrame = requestAnimationFrame(step);
  }

  function selectSystem(system, focus, { remember = true, pan = false } = {}) {
    cancelPilotPan();
    focusPilotOnOpen = false;
    selected = system;
    if (remember) rememberLastViewed({ type: 'combat-system', id: system.id, name: system.name,
      description: ['Map', system.region].filter(Boolean).join(' · ') });
    const targetSpace = system.known ? 'known' : 'other';
    if (space.value !== targetSpace || (activeRegion && system.region !== activeRegion)) {
      space.value = targetSpace;
      activeRegion = undefined;
      updateSpace({ preserveView: !focus });
      renderHotspots();
    }
    renderSystemSelection();
    renderNavigationLocation();
    if (hasPosition(system)) {
      const origin = pan && [centerX, centerY, centerZ];
      [centerX, centerY, centerZ] = system.spatial;
      if (focus) zoom = Math.max(zoom, activeRegion ? 1 : 8);
      const map = canvas.getBoundingClientRect();
      const nav = find('.combat-navigation').getBoundingClientRect();
      // The coverage ticker can resize the map before its ResizeObserver fires.
      const scale = zoom * fitScale(map.width, map.height);
      if (scale > 0) shiftCenter(Math.min(map.right - nav.left, map.width * 0.45) / (2 * scale), 0);
      if (origin) panFrom(origin);
    }
    draw();
  }

  const sendRoute = find('[data-combat-send-route]');
  const routeResult = find('[data-route-result]');
  const review = find('[data-route-review]');
  const routeForm = review.querySelector('form');
  const confirmRoute = find('[data-route-confirm]');
  const cancelRoute = find('[data-route-cancel]');
  const feedback = find('[data-route-feedback]');
  let reviewPilot, sending = false;

  function reviewedStops() {
    return [...(routeForm.elements.includeStart.checked ? [routeStart] : []), ...waypoints, routeDestination];
  }

  function updateRoutePreview() {
    const stops = reviewedStops();
    find('[data-route-preview]').replaceChildren(...stops.map(system => {
      const item = document.createElement('li');
      item.textContent = system.name;
      return item;
    }));
    const mode = routeForm.elements.mode.value;
    confirmRoute.disabled = !mode;
    feedback.textContent = mode === 'replace' ? 'This clears all existing waypoints in EVE.'
      : mode === 'append' ? 'These stops will follow your existing waypoints.' : 'Choose how to send these stops.';
  }

  sendRoute.addEventListener('click', async () => {
    if (!routeSteps.length || sending || review.open) return;
    routeResult.hidden = false;
    routeResult.textContent = '';
    if (!characterBridge?.sendRoute) {
      routeResult.textContent = 'Open EVE Database in the desktop app or local browser host to send routes.';
      return;
    }
    const pilot = activeLinkedProfile();
    if (!pilot?.canWriteWaypoints && !(await authorizeEveWaypoints(pilot?.id))) {
      routeResult.textContent = 'Connect a character and approve waypoint access to send a route.';
      return;
    }
    if (!panel.isConnected || currentRoute !== route || !routeSteps.length) return;
    reviewPilot = activeLinkedProfile();
    if (!reviewPilot?.canWriteWaypoints) return;
    routeResult.hidden = true;
    routeForm.reset();
    routeForm.elements.includeStart.checked = routeStart !== pilotSystem;
    find('[data-route-pilot]').textContent = reviewPilot.name;
    find('[data-route-start-name]').textContent = routeStart.name;
    updateRoutePreview();
    review.showModal();
  });
  routeForm.addEventListener('change', updateRoutePreview);
  cancelRoute.addEventListener('click', () => review.close());
  review.addEventListener('cancel', event => { if (sending) event.preventDefault(); });
  routeForm.addEventListener('submit', async event => {
    event.preventDefault();
    const mode = routeForm.elements.mode.value;
    if (sending || !review.open || !mode || !routeSteps.length) return;
    if (activeLinkedProfile()?.id !== reviewPilot.id) {
      feedback.textContent = 'The active character changed. Close this window and review the route again.';
      return;
    }
    const stops = reviewedStops();
    const systemIds = stops.map(system => system.id);
    sending = true;
    sendRoute.disabled = true;
    for (const control of routeForm.elements) control.disabled = true;
    const count = `${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`;
    feedback.textContent = `Sending ${count} to ${reviewPilot.name}…`;
    try {
      const result = await characterBridge.sendRoute({ id: String(reviewPilot.id), systemIds, mode });
      if (result.error) {
        feedback.textContent = result.error;
        return;
      }
      if (result.data?.sent !== systemIds.length) throw new Error('Incomplete route acknowledgement');
      routeResult.textContent = `EVE accepted ${count} for ${reviewPilot.name}.`;
      routeResult.hidden = false;
      review.close();
    } catch {
      feedback.textContent = 'Could not confirm delivery. Check your route in EVE before trying again.';
    } finally {
      sending = false;
      sendRoute.disabled = !routeSteps.length;
      for (const control of routeForm.elements) control.disabled = false;
    }
  });

  // Use the rounded in-game security band, including low-sec systems just above zero.
  const securityColors = ['#f45b54', '#f36b3c', '#ff893b', '#ffa838', '#ffd461', '#fff457',
    '#9bec55', '#59e584', '#39dcc5', '#4caeff', '#40dbff'];
  function navigationSecurity(system) {
    if (!system.known) return { rating: '—', color: '#c4b2ff' };
    const band = system.security > 0 ? Math.max(1, Math.min(10, Math.round(system.security * 10))) : 0;
    return { rating: (band / 10).toFixed(1), color: securityColors[band] };
  }

  function navigationSystem(target, system, label) {
    target.hidden = !system;
    target.replaceChildren();
    if (!system) return;
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('strong');
    const security = document.createElement('span');
    const location = document.createElement('span');
    const { rating, color } = navigationSecurity(system);
    name.textContent = system.name;
    security.textContent = rating;
    security.style.color = color;
    location.textContent = [system.constellation, system.region].filter(Boolean).join(' ‹ ');
    button.title = [label, system.name, security.textContent, location.textContent].join(' · ');
    button.addEventListener('click', () => selectSystem(system, true));
    const caption = document.createElement('span');
    caption.textContent = label;
    button.append(caption, name, security, location);
    target.append(button);
  }

  const pilotPanel = find('[data-pilot-location]');
  const followPilot = find('[data-follow-pilot]');
  try { followPilot.checked = localStorage.getItem('eve-map-follow-pilot') === 'true'; } catch {}
  const locationButton = find('[data-location-action]');
  const locationStatus = find('[data-location-status]');
  let pilotSystem, routeFollowsPilot = false, locationPending = false;
  let locationTimer, locationRequest, locationPilot, locationAllowed;

  const pilotMarker = find('[data-pilot-marker]');
  const pilotLegend = find('[data-pilot-legend]');
  const navigation = find('.combat-navigation');

  function positionPilotMarker() {
    // Filtered systems have no current screen coordinates.
    const visible = context && systemInView(pilotSystem) && hasPosition(pilotSystem);
    pilotMarker.hidden = !visible;
    if (!visible) return;
    const x = screenX[pilotSystem.mapIndex], y = screenY[pilotSystem.mapIndex];
    // The pin tip sits just outside the selection ring. Keep the star itself clickable.
    const inset = 16;
    let left = Math.max(inset, Math.min(width - inset, x));
    let top = Math.max(inset, Math.min(height - inset, y - 20));
    const navLeft = width - navigation.offsetWidth - 8;
    const navBottom = navigation.offsetHeight + 8;
    if (left > navLeft - inset && top < navBottom + inset) {
      if (left - navLeft < navBottom - top) left = navLeft - inset;
      else top = navBottom + inset;
    }
    const outside = left !== x || top !== y - 20;
    const angle = outside ? Math.atan2(y - top, x - left) : 0;
    pilotMarker.classList.toggle('is-edge', outside);
    pilotMarker.style.transform = `translate(${left - 13}px,${top - 13}px) rotate(${angle}rad)`;
  }

  pilotMarker.addEventListener('click', () => {
    if (pilotSystem) selectSystem(pilotSystem, true);
  });

  function renderPilotSystem() {
    navigationSystem(find('[data-pilot-system]'), pilotSystem, routeFollowsPilot && routeStart ? 'Start' : 'Here');
  }

  function usePilotStart(system) {
    if (!system) cancelPilotPan();
    pilotSystem = system;
    pilotLegend.hidden = !hasPosition(system);
    if (system) {
      pilotMarker.title = 'Center on ' + activeLinkedProfile().name + ' · ' + system.name;
      pilotMarker.setAttribute('aria-label', pilotMarker.title);
    } else {
      pilotMarker.removeAttribute('title');
      pilotMarker.removeAttribute('aria-label');
    }
    positionPilotMarker();
    if (!routeStart && routeDestination && !waypoints.length && system && system !== routeDestination && locationPending) {
      routeFollowsPilot = true;
    }
    locationPending = false;
    if (routeFollowsPilot && routeStart !== system) {
      routeStart = system;
      // A pilot may have moved while a route was being planned.
      if (routeStart && waypoints[0] === routeStart) waypoints.shift();
      if (routeStart && routeStart === routeDestination && !waypoints.length) {
        routeStart = routeDestination = undefined;
        routeFollowsPilot = false;
      }
      routeResult.hidden = true;
      calculateRoute(false);
    }
    renderPilotSystem();
  }

  // Follow the camera independently of the route's automatic start.
  let lastPilotSystemId;
  function centerOnPilot({ pan = false } = {}) {
    if (hasPosition(pilotSystem)) selectSystem(pilotSystem, !pan, { remember: false, pan });
  }

  followPilot.addEventListener('change', () => {
    try { localStorage.setItem('eve-map-follow-pilot', String(followPilot.checked)); } catch {}
    if (followPilot.checked) centerOnPilot();
    else cancelPilotPan();
  });

  function onVisibilityChange() {
    if (document.hidden) clearTimeout(locationTimer);
    else void refreshLocation();
  }

  async function refreshLocation() {
    clearTimeout(locationTimer);
    const pilot = activeLinkedProfile();
    if (locationPilot !== pilot?.id || locationAllowed !== pilot?.canReadLocation) {
      locationRequest = undefined;
      locationButton.disabled = false;
      if (locationPilot && locationPilot !== pilot?.id && followPilot.checked) focusPilotOnOpen = true;
      lastPilotSystemId = undefined;
      locationPilot = pilot?.id;
      locationAllowed = pilot?.canReadLocation;
      usePilotStart(undefined);
      locationStatus.textContent = '';
    }
    pilotPanel.hidden = !characterBridge?.pilotLocation;
    if (pilotPanel.hidden) return;
    find('[data-location-name]').textContent = pilot?.name ?? 'Pilot location';
    locationButton.textContent = !pilot ? 'Connect pilot' : !locationAllowed ? 'Enable location' : 'Refresh';
    followPilot.parentElement.hidden = !locationAllowed;
    if (!locationAllowed || locationRequest || !solarView.hidden || review.open || sending) return;
    const request = locationRequest = {};
    locationButton.disabled = true;
    if (!pilotSystem) locationStatus.textContent = 'Locating pilot…';
    try {
      const result = await characterBridge.pilotLocation(String(pilot.id));
      if (locationRequest !== request) return;
      // Keep the stops stable between opening the review and confirming it.
      if (review.open || sending || !solarView.hidden) return;
      const system = systems.get(result.data?.systemId);
      if (!system) {
        usePilotStart(undefined);
        locationStatus.textContent = result.error || 'Location unavailable';
      } else {
        usePilotStart(system);
        // A linked system wins on first load. Subsequent jumps follow the pilot,
        // while docking and routine refreshes leave the camera where the user put it.
        const jumped = lastPilotSystemId !== undefined && lastPilotSystemId !== system.id;
        lastPilotSystemId = system.id;
        if (focusPilotOnOpen) centerOnPilot();
        else if (followPilot.checked && jumped && !drag) centerOnPilot({ pan: true });
        locationStatus.textContent = result.data.stationName || (result.data.inStructure ? 'Docked in a structure' : 'In space');
      }
    } catch {
      if (locationRequest !== request || review.open || sending) return;
      usePilotStart(undefined);
      locationStatus.textContent = 'Location unavailable';
    } finally {
      if (locationRequest === request) {
        locationRequest = undefined;
        locationButton.disabled = false;
        if (!document.hidden) locationTimer = setTimeout(refreshLocation, 15000);
      }
    }
  }

  locationButton.addEventListener('click', async () => {
    const pilot = activeLinkedProfile();
    if (!pilot?.canReadLocation) {
      await authorizeEveLocation(pilot?.id);
      return;
    }
    if (panel.isConnected) void refreshLocation();
  });

  function renderNavigationLocation() {
    renderPilotSystem();
    navigationSystem(find('[data-nav-location]'), routeFollowsPilot ? undefined : routeStart, 'Start');
  }

  const filters = find('#combat-filters');
  const jumpList = find('#combat-jump-list');
  for (const [button, content] of [[find('[data-nav-filters]'), filters], [find('[data-nav-expand]'), jumpList]]) {
    button.addEventListener('click', () => {
      content.hidden = !content.hidden;
      button.setAttribute('aria-expanded', String(!content.hidden));
    });
  }

  function renderRoute() {
    const routePanel = find('[data-combat-route]');
    routePanel.hidden = !routeStart && !routeDestination && !waypoints.length;
    sendRoute.disabled = !routeSteps.length || sending;
    const list = find('[data-combat-route-steps]');
    const strip = find('[data-nav-strip]');
    const jumps = Math.max(0, routeSteps.length - 1);
    if (!routeSteps.length) {
      find('[data-nav-expand]').setAttribute('aria-expanded', 'false');
      find('[data-combat-route-summary]').textContent = '';
    }
    renderNavigationLocation();
    find('[data-nav-jumps]').textContent = routeSteps.length ? jumps + (jumps === 1 ? ' jump' : ' jumps') : '';
    find('[data-nav-expand]').hidden = !routeSteps.length;
    jumpList.hidden = !routeSteps.length || find('[data-nav-expand]').getAttribute('aria-expanded') !== 'true';
    const hint = find('[data-nav-hint]');
    hint.hidden = Boolean(routeSteps.length);
    hint.textContent = !routeStart ? 'Set route start' : !routeDestination ? 'Set route end' : 'No mapped stargate route';
    navigationSystem(find('[data-nav-next]'), jumps > 1 ? routeSteps[1] : null, 'Next');
    navigationSystem(find('[data-nav-end]'), routeDestination, 'End');
    strip.hidden = !jumps;
    strip.replaceChildren(...routeSteps.slice(1).map((system, index) => {
      const jump = document.createElement('button');
      jump.type = 'button';
      const { rating, color } = navigationSecurity(system);
      jump.style.setProperty('--jump-color', color);
      jump.title = [`Jump ${index + 1}`, system.name, rating, system.constellation, system.region].filter(Boolean).join(' · ');
      jump.setAttribute('aria-label', jump.title);
      jump.addEventListener('click', () => selectSystem(system, true));
      return jump;
    }));
    list.replaceChildren(...routeSteps.map(system => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', () => selectSystem(system, true));
      item.append(button);
      return item;
    }));
    updateRouteActivity();
  }

  function updateRouteActivity() {
    if (!routeSteps.length) return;
    const summary = find('[data-combat-route-summary]');
    const endpoints = [routeStart, ...waypoints, routeDestination].map(stop => stop.name).join(' → ');
    // Count each system once even if the route returns to it.
    const total = [...new Set(routeSteps)].reduce((sum, system) => sum + (killsBySystem.get(system.id)?.length ?? 0), 0);
    summary.textContent = endpoints + ' · ' + find('[data-nav-jumps]').textContent + ' · ' + total +
      ' reported kills (' + windowControl.selectedOptions[0].textContent + ')';
    const list = find('[data-combat-route-steps]');
    routeSteps.forEach((system, index) => {
      const button = list.children[index].firstElementChild;
      const count = killsBySystem.get(system.id)?.length ?? 0;
      button.textContent = `${system.name} · ${navigationSecurity(system).rating} · ${count} reported`;
    });
  }

  function canSetEndpoint(system, endpoint, opposite) {
    return system !== opposite && (!endpoint || endpoint === system);
  }

  function canBeWaypoint(system) {
    return routeSteps.length > 0 && system !== routeStart && system !== routeDestination;
  }

  function setRouteStop(action, system) {
    if (!system || sending) return;
    routeResult.hidden = true;
    if (action === 'start') {
      if (!canSetEndpoint(system, routeStart, routeDestination)) return;
      routeFollowsPilot = locationPending = false;
      routeStart = routeStart ? undefined : system;
    } else if (action === 'destination') {
      if (!canSetEndpoint(system, routeDestination, routeStart)) return;
      routeDestination = routeDestination ? undefined : system;
      locationPending = Boolean(routeDestination && !routeStart && !pilotSystem);
      if (!routeDestination && routeFollowsPilot) {
        routeFollowsPilot = false;
        routeStart = undefined;
      } else if (routeDestination && !routeStart && pilotSystem && pilotSystem !== system) {
        routeFollowsPilot = true;
        routeStart = pilotSystem;
      }
    } else if (action === 'waypoint') {
      if (!canBeWaypoint(system) || waypoints.includes(system)) return;
      waypoints.push(system);
    } else if (action === 'remove-waypoint') {
      const index = waypoints.indexOf(system);
      if (index < 0) return;
      waypoints.splice(index, 1);
    } else return;
    calculateRoute(true);
  }

  function calculateRoute(fit) {
    routeSteps = routeStart && routeDestination
      ? stargateRouteThrough([routeStart, ...waypoints, routeDestination]) : [];
    if (fit && routeSteps.length > 1) {
      activeRegion = undefined;
      space.value = routeStart.known ? 'known' : 'other';
      updateSpace();
      const routeBounds = mapBounds(routeSteps.filter(step => systemInView(step) && hasPosition(step)));
      [centerX, centerY, centerZ] = routeBounds.center;
      const navWidth = find('.combat-navigation').offsetWidth + 16;
      const rightInset = Math.min(navWidth, width * 0.45);
      const fitScale = Math.min((width - rightInset) / routeBounds.width, height / routeBounds.height);
      zoom = Math.max(1, Math.min(80, fitScale / drawScale()));
      shiftCenter(rightInset / (2 * drawScale()), 0);
      renderHotspots();
    }
    renderRoute();
    draw();
  }

  function showSystemMenu() {
    const system = selected;
    if (!system) return;
    menuSystem = system;
    const start = find('[data-combat-action="start"]');
    const end = find('[data-combat-action="destination"]');
    start.hidden = !canSetEndpoint(system, routeStart, routeDestination);
    end.hidden = !canSetEndpoint(system, routeDestination, routeStart);
    start.textContent = system === routeStart ? 'Remove route start' : 'Set route start';
    end.textContent = system === routeDestination ? 'Remove route end' : 'Set route end';
    const waypoint = find('[data-combat-waypoint]');
    const isWaypoint = waypoints.includes(system);
    waypoint.hidden = !isWaypoint && !canBeWaypoint(system);
    waypoint.dataset.combatAction = isWaypoint ? 'remove-waypoint' : 'waypoint';
    waypoint.textContent = isWaypoint ? 'Remove waypoint' : 'Add waypoint';
    find('[data-combat-action="region"]').disabled = !context || !system.region || !hasPosition(system);
    if (!menu.matches(':popover-open')) menu.showPopover();
    const button = systemActions.getBoundingClientRect();
    const map = find('.combat-map-viewport').getBoundingClientRect();
    const gap = 4;
    const below = Math.min(map.bottom, innerHeight) - button.bottom - gap;
    const above = button.top - Math.max(map.top, 0) - gap;
    menu.style.maxHeight = '';
    const { width, height } = menu.getBoundingClientRect();
    const openAbove = height > below && above > 0;
    const available = Math.max(0, openAbove ? above : below);
    menu.style.maxHeight = `${available}px`;
    const y = openAbove ? button.top - gap - Math.min(height, available) : button.bottom + gap;
    menu.style.left = `${Math.max(map.left, 8, Math.min(button.left, Math.min(map.right, innerWidth) - width - 8))}px`;
    menu.style.top = `${y}px`;
    updateSystemHover();
    menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  function closeSolarView() {
    solarRequest = undefined;
    disposeSolarView?.();
    disposeSolarView = undefined;
    solarContent.replaceChildren();
    solarView.hidden = true;
    delete panel.dataset.solarOpen;
    void refreshLocation();
    draw();
    if (selected) systemActions.focus();
    else canvas.focus();
  }

  async function openSolarView(system) {
    cancelPilotPan();
    const request = {};
    solarRequest = request;
    disposeSolarView?.();
    disposeSolarView = undefined;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Loading system objects…';
    solarContent.replaceChildren(status);
    solarView.querySelector('h2').textContent = `${system.name} · Solar System View`;
    solarView.hidden = false;
    panel.dataset.solarOpen = '';
    find('[data-solar-back]').focus();
    try {
      await loadSolarSystemFeature();
      const objects = await loadSolarSystemData(system.id);
      if (solarRequest !== request || !panel.isConnected) return;
      if (objects.length) {
        rememberLastViewed({ type: 'solar-system', id: system.id, name: system.name,
          starTypeId: objects.find(row => row[1] === 'star')?.[7],
          description: ['Solar System View', system.region].filter(Boolean).join(' · ') });
        disposeSolarView = renderSolarSystemView(solarContent, system, objects, planetNames, id => {
          const destination = systems.get(id);
          if (destination) void openSolarView(destination);
        });
      } else status.textContent = 'No positioned objects are available for this system.';
    } catch {
      status.textContent = 'Could not load the system objects.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => void openSolarView(system));
      status.after(retry);
    }
  }

  find('[data-solar-back]').addEventListener('click', closeSolarView);
  solarView.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSolarView();
    }
  });

  canvas.addEventListener('contextmenu', event => event.preventDefault());
  systemActions.addEventListener('click', showSystemMenu);
  menu.addEventListener('click', event => {
    const action = event.target.closest('[data-combat-action]')?.dataset.combatAction;
    if (!action || !menuSystem) return;
    menu.hidePopover();
    if (action === 'region') {
      activeRegion = menuSystem.region;
      space.value = menuSystem.known ? 'known' : 'other';
      updateSpace();
      selectSystem(menuSystem, false);
      renderHotspots();
    } else if (action === 'solar') void openSolarView(menuSystem);
    else setRouteStop(action, menuSystem);
  });
  leaveRegion.addEventListener('click', () => {
    activeRegion = undefined;
    updateSpace();
    renderHotspots();
  });
  find('[data-combat-clear-route]').addEventListener('click', () => {
    routeResult.hidden = true;
    routeFollowsPilot = locationPending = false;
    routeStart = routeDestination = undefined;
    waypoints.length = 0;
    routeSteps = [];
    renderRoute();
    draw();
  });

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
    const unmapped = result.kills.filter(kill => !hasPosition(systems.get(kill[2]))).length;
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
    activeRegion = undefined;
    find('[data-combat-selection]').textContent = 'Select a system';
    updateSpace();
    renderSide();
    renderNavigationLocation();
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
  hotspotList.addEventListener('click', event => {
    const button = event.target.closest('[data-combat-system]');
    if (button) selectSystem(systems.get(Number(button.dataset.combatSystem)), true);
  });

  function changeZoom(factor, x = width / 2, y = height / 2) {
    cancelPilotPan();
    focusPilotOnOpen = false;
    const before = drawScale();
    // A region jump can put the camera past the usual overview limits.
    // Allow a gradual return without snapping back on the next wheel event.
    zoom = Math.min(Math.max(80, zoom), Math.max(Math.min(1, zoom), zoom * factor));
    const delta = 1 / before - 1 / drawScale();
    shiftCenter((x - width / 2) * delta, (height / 2 - y) * delta);
    draw();
  }

  function rotateMap(dx, dy) {
    const anchor = selected && positioned.includes(selected) ? selected : undefined;
    orientMap(yaw + dx, pitch + dy);
    // Rotate about the selected system without moving it underneath the overlay.
    if (anchor) {
      const x = screenX[anchor.mapIndex], y = screenY[anchor.mapIndex];
      if (x >= 0 && x <= width && y >= 0 && y <= height) {
        [centerX, centerY, centerZ] = anchor.spatial;
        const scale = drawScale();
        shiftCenter((width / 2 - x) / scale, (y - height / 2) / scale);
      }
    }
  }

  find('.combat-map-controls').addEventListener('click', event => {
    const action = event.target.dataset.zoom;
    if (action === 'reset') resetMap();
    else if (action) changeZoom(action === 'in' ? 1.12 : 1 / 1.12);
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const pixels = event.deltaMode === 1 ? event.deltaY * 16
      : event.deltaMode === 2 ? event.deltaY * canvas.clientHeight : event.deltaY;
    const steps = Math.max(-2, Math.min(2, pixels / 100));
    changeZoom(1.12 ** -steps, event.offsetX, event.offsetY);
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const movement = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!movement && !['+', '=', '-', 'Home'].includes(event.key)) return;
    event.preventDefault();
    cancelPilotPan();
    focusPilotOnOpen = false;
    if (movement) {
      if (event.shiftKey) {
        shiftCenter(-movement[0] * 40 / drawScale(), movement[1] * 40 / drawScale());
      } else rotateMap(movement[0] * 0.12, movement[1] * 0.12);
      draw();
    } else if (event.key === 'Home') resetMap();
    else changeZoom(event.key === '-' ? 1 / 1.12 : 1.12);
  });
  let drag;
  canvas.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
    cancelPilotPan();
    focusPilotOnOpen = false;
    canvas.setPointerCapture(event.pointerId);
    hoverPoint = undefined;
    updateSystemHover();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      moved: false, pan: event.button === 2 };
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      if (event.pointerType !== 'touch') {
        hoverPoint = [event.offsetX, event.offsetY];
        updateSystemHover();
      }
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.pan) {
      shiftCenter(-dx / drawScale(), dy / drawScale());
    } else rotateMap(dx * 0.008, dy * 0.008);
    panFrame ??= requestAnimationFrame(() => {
      panFrame = undefined;
      draw();
    });
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const click = !drag.pan && !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4;
    drag = undefined;
    if (!click) return;
    const nearest = systemAt([event.offsetX, event.offsetY]);
    if (nearest) selectSystem(nearest, false);
  });
  canvas.addEventListener('pointerleave', () => {
    hoverPoint = undefined;
    updateSystemHover();
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
  const resizeObserver = new ResizeObserver(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) draw();
    else positionPilotMarker();
  });
  resizeObserver.observe(canvas);
  resizeObserver.observe(navigation);
  const killList = find('[data-combat-kills]');
  const killListObserver = new ResizeObserver(() => fitKillmailRowText(killList));
  killListObserver.observe(killList);
  window.addEventListener('eve-pilot-changed', refreshLocation);
  document.addEventListener('visibilitychange', onVisibilityChange);
  review.addEventListener('close', refreshLocation);
  disposeCurrentCombatView = () => {
    window.removeEventListener('eve-pilot-changed', refreshLocation);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    review.removeEventListener('close', refreshLocation);
    clearTimeout(locationTimer);
    locationRequest = undefined;
    review.close();
    stop();
    solarRequest = undefined;
    disposeSolarView?.();
    resizeObserver.disconnect();
    killListObserver.disconnect();
    cancelPilotPan();
    if (panFrame !== undefined) cancelAnimationFrame(panFrame);
    glowImage = undefined;
    glowLayer.width = glowLayer.height = 0;
    canvas.width = canvas.height = 0;
  };

  updateSpace();
  loadWindow(firstResponse);
  const solarSystemId = selection?.solarSystemId;
  const linkedSystem = systems.get(solarSystemId ?? selection?.systemId);
  if (linkedSystem) {
    selectSystem(linkedSystem, true);
    if (solarSystemId) void openSolarView(linkedSystem);
  } else {
    // Only a normal Map opening may move the camera when the location arrives.
    focusPilotOnOpen = true;
  }
  void refreshLocation();
}
