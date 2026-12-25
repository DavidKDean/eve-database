const solarSystemShards = createCatalogueShardCache(4);
const solarOrbitPreference = 'eve-solar-orbit-lines';
const solarKillPreference = 'eve-solar-kill-markers';
const solarMetersPerAu = 149_597_870_700;
const loadSolarNebulae = createCatalogueLoader('data/solar-nebulae.js',
  () => window.eveSolarNebulae, 'Solar system backgrounds could not load.', { removeScript: true });
const solarObjectKinds = {
  star: ['Star', '#ffe59c'], planet: ['Planet', '#6fcae8'], moon: ['Moon', '#c1cbda'],
  belt: ['Asteroid belt', '#eab676'], station: ['NPC station', '#c0a8ee'], stargate: ['Stargate', '#71d9b9']
};
const solarObjectGroupLabels = {
  star: 'Stars', planet: 'Planets', moon: 'Moons', station: 'Stations', belt: 'Asteroid belts', stargate: 'Stargates'
};
const solarPlanetColors = new Map([
  [11, '#75c9b5'], [12, '#b4d8ef'], [13, '#e9b576'], [2014, '#428acc'],
  [2015, '#e46e47'], [2016, '#c6aa8c'], [2017, '#7e9fd2'], [2063, '#a282da'], [30889, '#c28c9a']
]);

function loadSolarSystemData(id) {
  const index = id % 128;
  return solarSystemShards(index, `data/solar-systems/${index}.js`, () => {
    const payload = window.eveSolarSystemShards?.[index];
    delete window.eveSolarSystemShards?.[index];
    if (!payload) throw new Error('No solar system data was returned.');
    return decodeCataloguePayload(payload);
  }, 'The solar system objects could not load.').then(shard => shard[id] ?? []);
}

function romanPlanet(index) {
  let name = '';
  for (const [value, letter] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) {
    while (index >= value) {
      name += letter;
      index -= value;
    }
  }
  return name;
}

function createSolarObjects(system, rows) {
  const objects = rows.map(([id, kind, x, y, z, parentId, index, typeId, label, radius, destination, orbitRadius]) => ({
    id, kind, x: -x, y: -z, elevation: y, distance: Math.hypot(x, y, z), parentId, index, typeId, label, radius, destination, orbitRadius
  }));
  const byId = new Map(objects.map(object => [object.id, object]));
  const planetName = object => [system.name, romanPlanet(object?.index)].filter(Boolean).join(' ');
  for (const object of objects) {
    const parent = byId.get(object.parentId);
    const prefix = parent?.kind === 'moon'
      ? `${planetName(byId.get(parent.parentId))} – Moon ${parent.index}`
      : planetName(parent);
    const names = {
      star: system.name,
      planet: planetName(object),
      moon: `${prefix} – Moon ${object.index}`,
      belt: `${prefix} – Belt ${object.index}`,
      station: [prefix, object.label ?? 'Station'].join(' – '),
      stargate: object.label ? `Stargate to ${object.label}` : 'Stargate'
    };
    object.name = names[object.kind];
  }
  return { objects, byId };
}

function renderSolarSystemView(view, system, rows, planetNames, onNavigate) {
  const { objects, byId } = createSolarObjects(system, rows);
  const star = objects.find(object => object.kind === 'star');
  const systemBackground = loadSolarNebulae().then(nebulae => nebulae?.[system.region]).catch(() => undefined);
  const previewIds = new Set(window.eveObjectPreviewIds);
  const supports3D = (window.eveDesktop || location.protocol !== 'file:') &&
    objects.some(object => (object.kind === 'planet' || object.kind === 'star') && previewIds.has(object.typeId));
  view.innerHTML = `
    <div class="solar-system-tools" hidden>
      <button type="button" data-solar-focus disabled>Focus object</button>
      <label><input type="checkbox" data-solar-orbits checked> Orbit lines</label>
      <label><input type="checkbox" data-solar-kills checked> Killmails</label>
      <button type="button" data-solar-reset>Reset view</button>
    </div>
    <div class="solar-system-layout">
      <div class="solar-system-plot">
        <canvas aria-hidden="true" hidden></canvas>
        <div data-solar-markers hidden></div>
        <section class="solar-object-overlay" data-solar-object aria-label="Object details"></section>
      </div>
      <aside class="solar-system-directory">
        ${renderCatalogueInfoTabs([
          ['objects', 'Objects', `
            <button type="button" data-solar-parent hidden></button>
            <button type="button" data-solar-destination hidden>View destination system</button>
            <div class="solar-system-objects" data-solar-list aria-label="Objects in view"></div>`],
          ['kills', 'Kills', `
            <section class="solar-system-killmails" aria-label="Reported kills in the last 6 hours">
              <h4>Last 6 hours</h4>
              <p class="subhead" data-solar-kill-status role="status">Loading reports…</p>
              <ol data-solar-kill-list aria-label="Reported kills in this system"></ol>
            </section>`]
        ], 'solar-directory', 'Solar system directory')}
      </aside>
    </div>
    <div class="combat-system-actions solar-kill-group" data-solar-kill-group popover role="dialog" aria-label="Killmails at this location">
      <strong></strong>
      <ol></ol>
    </div>`;
  const find = selector => view.querySelector(selector);
  const directoryTabs = find('.solar-system-directory [role="tablist"]');
  directoryTabs.addEventListener('click', event => {
    if (event.target.matches('[data-solar-directory-tab]')) selectInformationTab(event.target);
  });
  directoryTabs.addEventListener('keydown', event => {
    if (event.target.matches('[data-solar-directory-tab]')) navigateInformationTabs(event);
  });
  const viewHeading = view.closest('[data-solar-view]')?.querySelector('h2');
  const parentViewButton = find('[data-solar-parent]');
  const destinationButton = find('[data-solar-destination]');
  destinationButton.addEventListener('click', () => {
    if (selected?.destination) onNavigate(selected.destination);
  });
  let localAnchor;
  parentViewButton.addEventListener('click', () => {
    if (localAnchor?.kind === 'moon') {
      const planet = byId.get(localAnchor.parentId);
      if (planet) selectAndFocus(planet);
    } else if (localAnchor?.kind === 'planet') {
      select(star);
      sendSceneMessage('solar-scene-reset-view');
    }
  });
  const plot = find('.solar-system-plot');
  const fallbackTools = find('.solar-system-tools');
  const canvas = find('canvas');
  const context = canvas.getContext('2d');
  const markers = find('[data-solar-markers]');
  const list = find('[data-solar-list]');
  let viewportObjectIds = [];
  const visibleObjectButtons = new Map();
  const visibleObjectGroups = new Map();
  const focusButton = find('[data-solar-focus]');
  const orbits = find('[data-solar-orbits]');
  const showKills = find('[data-solar-kills]');
  const killStatus = find('[data-solar-kill-status]');
  const killList = find('[data-solar-kill-list]');
  const killGroup = find('[data-solar-kill-group]');
  let killsById = new Map();
  let killMarkers = [];
  try {
    orbits.checked = localStorage.getItem(solarOrbitPreference) !== 'off';
    showKills.checked = localStorage.getItem(solarKillPreference) !== 'off';
  } catch {}
  const systemRadius = Math.max(0.01, ...objects.map(object => Math.hypot(object.x, object.y)));
  let focused, selected, sceneFrame, sceneRequest;
  let showStarAtOverviewZoom = false;
  const solarStatus = document.createElement('p');
  solarStatus.className = 'ship-model-status solar-scene-status';
  solarStatus.setAttribute('role', 'status');
  solarStatus.hidden = true;
  plot.append(solarStatus);

  function sendSceneMessage(type, value) {
    if (sceneFrame) sceneFrame.contentWindow?.postMessage({ type, value }, new URL(sceneFrame.src).origin);
  }

  function setOrbitLines(checked) {
    orbits.checked = checked;
    try { localStorage.setItem(solarOrbitPreference, checked ? 'on' : 'off'); } catch {}
    draw();
  }

  function setKillMarkers(checked) {
    showKills.checked = checked;
    try { localStorage.setItem(solarKillPreference, checked ? 'on' : 'off'); } catch {}
    if (!checked) killGroup.hidePopover();
    draw();
  }

  function openKillGroup(ids, x, y, trigger, wasOpen = false) {
    const reports = ids.map(id => killsById.get(id)).filter(Boolean);
    if (reports.length === 1) {
      killGroup.hidePopover();
      void showCombatKillmail(reports[0].row, reports[0].label, trigger);
      return;
    }
    if (!reports.length || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const groupKey = ids.join(',');
    if (wasOpen || (killGroup.matches(':popover-open') && killGroup.dataset.groupKey === groupKey)) {
      killGroup.hidePopover();
      return;
    }
    killGroup.dataset.groupKey = groupKey;
    killGroup.querySelector('strong').textContent = `${reports.length} killmails`;
    killGroup.querySelector('ol').replaceChildren(...reports.map(({ row, label }) => {
      const item = document.createElement('li');
      const button = combatKillmailButton(row, label);
      button.addEventListener('click', () => killGroup.hidePopover());
      addKillmailSnapshot(button, row[3]);
      item.append(button);
      return item;
    }));
    if (!killGroup.matches(':popover-open')) killGroup.showPopover();
    killGroup.style.left = `${Math.max(8, Math.min(x, innerWidth - killGroup.offsetWidth - 8))}px`;
    killGroup.style.top = `${Math.max(8, Math.min(y, innerHeight - killGroup.offsetHeight - 8))}px`;
    killGroup.querySelector('button')?.focus();
  }

  killGroup.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    killGroup.hidePopover();
  });

  function renderKillmails(result) {
    const reports = result.kills.filter(row => row[2] === system.id);
    killsById = new Map();
    killMarkers = [];
    killList.replaceChildren(...reports.map(row => {
      const [id, time, , type, , , , coordinates] = row;
      const name = catalogGroupRecords.get(type)?.name ?? `Killmail #${id}`;
      const timeLabel = combatMapTime(time);
      const label = `${name} · ${timeLabel}`;
      killsById.set(id, { row, label });
      const item = document.createElement('li');
      const button = combatKillmailButton(row, label);
      button.title = label;
      const text = document.createElement('span');
      text.textContent = label;
      button.replaceChildren(text);
      addKillmailSnapshot(button, type);
      item.append(button);
      if (coordinates?.length === 3 && coordinates.every(Number.isFinite)) {
        const [x, y, z] = coordinates;
        killMarkers.push({ id, name: label,
          position: [-x / solarMetersPerAu, y / solarMetersPerAu, -z / solarMetersPerAu] });
      } else {
        const coordinateStatus = ' · No coordinates';
        text.append(coordinateStatus);
        button.title += coordinateStatus;
      }
      return item;
    }));
    fitKillmailRowText(killList);
    killStatus.textContent = result.loading ? 'Loading reports…'
      : `${reports.length} reported · ${killMarkers.length} with coordinates${result.incompleteSources ? ' · Some sources unavailable' : ''}.`;
    sendSceneMessage('solar-scene-killmails', killMarkers);
    draw();
  }

  function closeScene() {
    sceneRequest?.abort();
    sceneRequest = undefined;
    sceneFrame?.remove();
    sceneFrame = undefined;
    solarStatus.hidden = true;
    killGroup.hidePopover();
  }

  function showFallback() {
    closeScene();
    localAnchor = undefined;
    parentViewButton.hidden = true;
    if (showStarAtOverviewZoom) {
      showStarAtOverviewZoom = false;
      renderObjectDetails(selected);
    }
    canvas.hidden = markers.hidden = fallbackTools.hidden = false;
    focusButton.disabled = !selected;
    solarStatus.hidden = false;
    solarStatus.textContent = 'The 3D view could not load. Showing 2D.';
    draw();
  }

  async function openScene() {
    if (!supports3D) {
      showFallback();
      return;
    }
    const request = new AbortController();
    sceneRequest = request;
    solarStatus.hidden = false;
    solarStatus.textContent = `Loading ${system.name}’s 3D models…`;
    const reportFailure = () => {
      if (request.signal.aborted) return;
      showFallback();
    };
    let desktopLoad;
    try {
      const background = await systemBackground;
      if (request.signal.aborted) return;
      desktopLoad = await window.eveDesktop?.startShipPreviewLoad();
      if (request.signal.aborted) {
        if (desktopLoad) window.eveDesktop.finishShipPreviewLoad(desktopLoad.id);
        return;
      }
      const url = new URL(desktopLoad?.url ?? shipPreviewDirectory + 'index.html', location.href);
      url.searchParams.set('solar', '1');
      if (desktopLoad) url.searchParams.set('desktop', '1');
      const frame = document.createElement('iframe');
      frame.className = 'solar-system-scene';
      frame.title = `Interactive 3D view of ${system.name}`;
      frame.src = url.href;
      sceneFrame = frame;
      const timer = setTimeout(reportFailure, 60_000);
      const finishLoad = () => {
        clearTimeout(timer);
        if (desktopLoad) {
          window.eveDesktop.finishShipPreviewLoad(desktopLoad.id);
          desktopLoad = undefined;
        }
      };
      request.signal.addEventListener('abort', finishLoad, { once: true });
      window.addEventListener('message', event => {
        if (event.source !== frame.contentWindow || event.origin !== url.origin) return;
        const { type, id, loadedPlanets } = event.data ?? {};
        if (type === 'solar-scene-listening') {
          frame.contentWindow.postMessage({
            type: 'solar-scene-start', orbits: orbits.checked, showKills: showKills.checked,
            selected: selected?.id, background, killMarkers,
            objects: objects.map(object => ({
              id: object.id, name: object.name, kind: object.kind, parentId: object.parentId, orbitRadius: object.orbitRadius,
              typeId: ['station', 'stargate'].includes(object.kind) || previewIds.has(object.typeId) ? object.typeId : null,
              radius: object.radius,
              position: [object.x, object.elevation, object.y]
            }))
          }, url.origin);
        } else if (type === 'solar-scene-background') {
          frame.dataset.nebula = event.data.background ?? '';
        } else if (type === 'solar-scene-ready') {
          finishLoad();
          frame.dataset.loadedPlanets = loadedPlanets;
          solarStatus.hidden = true;
          sendSceneMessage('solar-scene-selection', selected?.id);
        } else if (type === 'solar-scene-orbits' && typeof event.data.value === 'boolean') {
          setOrbitLines(event.data.value);
        } else if (type === 'solar-scene-kill-visibility' && typeof event.data.value === 'boolean') {
          setKillMarkers(event.data.value);
        } else if (type === 'solar-scene-kills-picked' && Array.isArray(event.data.ids)) {
          const bounds = frame.getBoundingClientRect();
          openKillGroup(event.data.ids, bounds.x + event.data.x, bounds.y + event.data.y, frame);
        } else if (type === 'solar-scene-dismiss-kill-group') {
          killGroup.hidePopover();
        } else if (type === 'solar-scene-local-view') {
          localAnchor = byId.get(id);
          const isMoonView = localAnchor?.kind === 'moon';
          parentViewButton.hidden = !localAnchor;
          parentViewButton.textContent = isMoonView ? 'Back to Planet' : 'Back to Solar System';
          if (viewHeading) viewHeading.textContent = localAnchor
            ? `${localAnchor.name} · ${isMoonView ? 'Moon' : 'Planet'} View` : `${system.name} · Solar System View`;
        } else if (type === 'solar-scene-overview-zoom' && typeof event.data.value === 'boolean') {
          showStarAtOverviewZoom = event.data.value;
          renderObjectDetails((showStarAtOverviewZoom && star) || selected);
        } else if (type === 'solar-scene-viewport-objects' && Array.isArray(event.data.ids)) {
          updateViewportObjects(event.data.ids);
        } else if (type === 'solar-scene-picked') {
          const object = byId.get(id);
          if (object) selectAndFocus(object);
        } else if (type === 'solar-scene-error') reportFailure();
      }, { signal: request.signal });
      frame.addEventListener('error', reportFailure, { once: true, signal: request.signal });
      plot.append(frame);
    } catch {
      if (desktopLoad) window.eveDesktop.finishShipPreviewLoad(desktopLoad.id);
      reportFailure();
    }
  }
  function select(object) {
    if (selected && selected === object) return;
    selected = object;
    destinationButton.hidden = !object?.destination;
    focusButton.disabled = !object || Boolean(sceneFrame);
    sendSceneMessage('solar-scene-selection', object?.id);
    for (const button of view.querySelectorAll('[data-solar-id]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.solarId) === object?.id));
    }
    renderObjectDetails((showStarAtOverviewZoom && star) || object);
  }

  function renderObjectDetails(object) {
    const details = find('[data-solar-object]');
    const heading = document.createElement('h4');
    heading.textContent = object?.name ?? 'Select an object';
    details.replaceChildren(heading);
    if (!object) return;
    const [spectralClass, temperature] = object.kind === 'star' ? system.star ?? [] : [];
    const entries = [
      ['Type', planetNames.get(object.typeId) ?? catalogGroupRecords.get(object.typeId)?.name ?? solarObjectKinds[object.kind][0]],
      ['Spectral class', spectralClass],
      ['Temperature', temperature ? `${temperature.toLocaleString()} K` : null],
      ['Distance from star', object.kind !== 'star' ? `${object.distance.toFixed(3)} AU` : null],
      ['Orbits', byId.get(object.parentId)?.name],
      ['Radius', object.radius ? `${object.radius.toLocaleString()} km` : null],
      ['Destination', object.destination ? object.label : null]
    ];
    const description = document.createElement('dl');
    description.className = 'combat-system-details';
    for (const [label, value] of entries) {
      if (!value) continue;
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      description.append(term, detail);
    }
    details.append(description);
  }

  function selectAndFocus(object) {
    select(object);
    sendSceneMessage('solar-scene-focus', object.id);
  }

  function objectButton(object, marker = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.solarId = object.id;
    button.dataset.solarKind = object.kind;
    button.setAttribute('aria-pressed', String(selected === object));
    if (marker) {
      button.setAttribute('aria-label', object.name);
      button.title = object.name;
    } else {
      button.textContent = object.kind === 'stargate' && object.label ? object.label : object.name;
    }
    button.addEventListener('click', () => selectAndFocus(object));
    return button;
  }

  function draw() {
    if (canvas.hidden) return;
    const width = plot.clientWidth;
    const height = plot.clientHeight;
    if (!width || !height) return;
    const center = focused ?? { x: 0, y: 0 };
    const orbiting = focused ? objects.filter(object => object.parentId === focused.id) : [];
    const radius = focused
      ? Math.max(0.0001, ...orbiting.map(object => Math.hypot(object.x - center.x, object.y - center.y)))
      : systemRadius;
    const scale = Math.min(width, height) * 0.43 / radius;
    const position = object => [width / 2 + (object.x - center.x) * scale, height / 2 + (object.y - center.y) * scale];
    const projected = objects.flatMap(object => {
      const [x, y] = position(object);
      return x >= 5 && x <= width - 5 && y >= 5 && y <= height - 5 ? [{ object, x, y }] : [];
    });
    updateViewportObjects(projected.map(({ object }) => object.id));
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (context && orbits.checked) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.strokeStyle = '#38617c';
      for (const object of focused ? orbiting.filter(body => body.kind === 'moon') : objects.filter(body => body.kind === 'planet')) {
        const [x, y] = position(object);
        context.beginPath();
        context.arc(width / 2, height / 2, Math.hypot(x - width / 2, y - height / 2), 0, Math.PI * 2);
        context.stroke();
      }
    }
    markers.replaceChildren(...projected.map(({ object, x, y }) => {
      const button = objectButton(object, true);
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      button.style.setProperty('--object-color', (object.kind === 'planet' && solarPlanetColors.get(object.typeId)) || solarObjectKinds[object.kind][1]);
      return button;
    }));
    const groups = [];
    for (const marker of showKills.checked ? killMarkers : []) {
      const [x, , y] = marker.position;
      const [left, top] = position({ x, y });
      if (left < 12 || left > width - 12 || top < 12 || top > height - 12) continue;
      const nearby = groups.find(group => Math.abs(group.left - left) < 24 && Math.abs(group.top - top) < 24);
      if (nearby) nearby.ids.push(marker.id);
      else groups.push({ left, top, ids: [marker.id] });
    }
    for (const { left, top, ids } of groups) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = ids.length > 1 ? ids.length : '';
      button.title = ids.length > 1 ? `Show ${ids.length} killmails` : 'Open killmail · ' + killsById.get(ids[0]).label;
      button.setAttribute('aria-label', button.title);
      button.dataset.solarKind = 'killmail';
      button.style.left = `${left}px`;
      button.style.top = `${top}px`;
      let wasOpen = false;
      button.addEventListener('pointerdown', () => {
        wasOpen = killGroup.matches(':popover-open') && killGroup.dataset.groupKey === ids.join(',');
      });
      button.addEventListener('click', () => {
        const bounds = button.getBoundingClientRect();
        openKillGroup(ids, bounds.right, bounds.bottom, button, wasOpen);
        wasOpen = false;
      });
      markers.append(button);
    }
  }

  function updateViewportObjects(ids) {
    if (ids.length === viewportObjectIds.length && ids.every((id, index) => id === viewportObjectIds[index])) return;
    viewportObjectIds = ids;
    renderObjectList();
  }

  function renderObjectList() {
    const visible = viewportObjectIds.map(id => byId.get(id))
      .filter(Boolean);
    const ids = new Set(visible.map(object => object.id));
    for (const [id, button] of visibleObjectButtons) {
      if (ids.has(id)) continue;
      button.remove();
      visibleObjectButtons.delete(id);
    }
    const byKind = Map.groupBy(visible, object => object.kind);
    let nextGroup = list.firstElementChild;
    for (const [kind, label] of Object.entries(solarObjectGroupLabels)) {
      const entries = byKind.get(kind);
      let group = visibleObjectGroups.get(kind);
      if (!entries) {
        if (group === nextGroup) nextGroup = nextGroup?.nextElementSibling;
        group?.remove();
        continue;
      }
      if (!group) {
        group = document.createElement('details');
        group.className = 'solar-system-object-group';
        group.open = true;
        const heading = document.createElement('summary');
        heading.textContent = label;
        group.append(heading, document.createElement('div'));
        visibleObjectGroups.set(kind, group);
      }
      if (group !== nextGroup) list.insertBefore(group, nextGroup);
      else nextGroup = nextGroup.nextElementSibling;

      const entriesContainer = group.lastElementChild;
      let next = entriesContainer.firstElementChild;
      for (const object of entries) {
        let button = visibleObjectButtons.get(object.id);
        if (!button) {
          button = objectButton(object);
          visibleObjectButtons.set(object.id, button);
        }
        if (button !== next) entriesContainer.insertBefore(button, next);
        else next = next.nextElementSibling;
      }
    }
  }

  orbits.addEventListener('change', () => setOrbitLines(orbits.checked));
  showKills.addEventListener('change', () => setKillMarkers(showKills.checked));
  focusButton.addEventListener('click', () => {
    if (!selected) return;
    const parent = byId.get(selected.parentId);
    focused = parent?.kind === 'planet' ? parent : selected;
    draw();
  });
  find('[data-solar-reset]').addEventListener('click', () => {
    focused = undefined;
    draw();
  });
  const observer = new ResizeObserver(draw);
  observer.observe(plot);
  const killListObserver = new ResizeObserver(() => fitKillmailRowText(killList));
  killListObserver.observe(killList);
  draw();
  select(star);
  void openScene();
  const activity = monitorCombatActivity(view, renderKillmails, () => {
    killStatus.textContent = 'Killmail data is temporarily unavailable.';
  }, { systemId: system.id });
  void activity.refresh(6);
  return () => {
    activity.stop();
    closeScene();
    observer.disconnect();
    killListObserver.disconnect();
  };
}
