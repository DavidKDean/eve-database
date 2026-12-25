const shipPreviewDirectory = '/assets/ships/ship_preview/';
const shipPreviewIds = new Set(window.eveShipPreviewIds ?? []);
const shipSnapshotCache = new Map();
let shipSnapshotFactions;
let shipSnapshotDatabase;
let activeShipModel;
let retiringShipModel;
const fittingPreviewReplaced = Symbol('fitting preview replaced');
const shipModelLoads = new WeakMap();
const shipPreviewBackgroundKey = 'eve-ship-preview-background';
const shipPreviewFactionBackgrounds = new Map([
  ['Amarr Empire', 'amarr'],
  ['Caldari State', 'caldari'],
  ['Gallente Federation', 'gallente'],
  ['Minmatar Republic', 'minmatar']
]);
const shipPreviewBackgrounds = new Set(['blue', ...shipPreviewFactionBackgrounds.values()]);
const shipPreviewBackgroundOverrides = new Map();

function getShipPreviewBackgroundOverride(storageKey) {
  if (shipPreviewBackgroundOverrides.has(storageKey)) return shipPreviewBackgroundOverrides.get(storageKey);
  try {
    const saved = localStorage.getItem(storageKey);
    if (shipPreviewBackgrounds.has(saved)) return saved;
  } catch {
    // The background can still be selected for this session.
  }
  return null;
}

function shipSnapshotStore(mode, action) {
  shipSnapshotDatabase ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('eve-ship-snapshots-v2', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('ships');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Ship snapshot storage is blocked.'));
  });
  return shipSnapshotDatabase.then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction('ships', mode);
    const request = action(transaction.objectStore('ships'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  }));
}

function getShipSnapshot(id) {
  if (!shipPreviewIds.has(id)) return Promise.resolve(null);
  if (!shipSnapshotCache.has(id)) {
    const file = shipSnapshotPath(id);
    const lookup = (async () => {
      const image = new Image();
      image.src = file;
      if (await image.decode().then(() => true, () => false)) return file;
      const cached = await shipSnapshotStore('readonly', store => store.get(id)).catch(() => null);
      return cached && await saveSharedShipSnapshot(id, cached) ? file : cached;
    })();
    shipSnapshotCache.set(id, lookup);
    // Another window may save the shared file after this lookup.
    void lookup.then(snapshot => {
      if (snapshot !== file && shipSnapshotCache.get(id) === lookup) {
        shipSnapshotCache.delete(id);
      }
    });
  }
  return shipSnapshotCache.get(id);
}

function shipSnapshotPath(id) {
  return `assets/ships/ship_snapshots/${shipSnapshotFaction(id)}/${id}.webp`;
}

function shipSnapshotFaction(id) {
  if (!shipSnapshotFactions) {
    shipSnapshotFactions = new Map();
    for (const ship of window.sdeShipData?.ships ?? []) {
      if (!shipSnapshotFactions.has(ship.id)) shipSnapshotFactions.set(ship.id, ship.faction);
    }
  }
  const faction = shipSnapshotFactions.get(id) ?? shipsById.get(id)?.faction;
  return getFactionFolder(faction) || 'unaffiliated';
}

async function saveSharedShipSnapshot(id, image) {
  try {
    const request = { id, faction: shipSnapshotFaction(id), image };
    if (window.eveDesktop?.saveShipSnapshot) return await window.eveDesktop.saveShipSnapshot(request) === true;
    if (location.origin !== 'http://127.0.0.1:47654') return false;
    const response = await fetch('/api/ship-snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });
    return response.ok && (await response.json()).data === true;
  } catch {
    return false;
  }
}

async function saveCapturedShipSnapshot(id, image) {
  if (await saveSharedShipSnapshot(id, image)) return shipSnapshotPath(id);
  await shipSnapshotStore('readwrite', store => store.put(image, id)).catch(() => {});
  return image;
}

async function applyShipSnapshot(image, id) {
  const snapshot = await getShipSnapshot(id);
  if (snapshot && image?.isConnected) {
    image.src = snapshot;
    image.hidden = false;
  }
}

// Home only caches scripts. Start the 3D engine once the user browses ships.
let shipEnginePreloaded = false;
function warmShipPreviewEngine(catalog) {
  if (shipEnginePreloaded || location.protocol === 'file:' || typeof Element.prototype.moveBefore !== 'function') return;
  const warmEngine = () => {
    if (shipEnginePreloaded || catalog.hidden || document.hidden) return;
    shipEnginePreloaded = true;
    const frame = document.createElement('iframe');
    frame.id = 'ship-engine-preload';
    frame.className = 'ship-model-warmup';
    frame.loading = 'lazy';
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.src = shipPreviewDirectory + 'index.html?warm=1';
    document.body.append(frame);
    setTimeout(() => document.getElementById('ship-engine-preload')?.remove(), 30_000);
  };
  if (window.requestIdleCallback) requestIdleCallback(warmEngine);
  else requestAnimationFrame(() => requestAnimationFrame(warmEngine));
}

function updateTenguPreview(frame, subsystems) {
  frame.contentWindow.postMessage({ type: 'ship-preview-tengu-subsystems', subsystems }, new URL(frame.src).origin);
}

function openShipClientPreview(anchor, ship, signal, fitting, previewUrl = shipPreviewDirectory + 'index.html',
  { hideControls, circular } = {}) {
  signal.throwIfAborted();
  const snapshot = fitting || ship.objectPreview ? null : getShipSnapshot(ship.id).catch(() => null);
  const url = new URL(previewUrl, location.href);
  const backgroundKey = `${shipPreviewBackgroundKey}:${ship.objectPreview ?? ship.id}`;
  const defaultBackground = ship.objectPreview ? 'blue' : shipPreviewFactionBackgrounds.get(ship.faction) ?? 'blue';
  const background = getShipPreviewBackgroundOverride(backgroundKey) ?? defaultBackground;
  const art = anchor.parentElement;
  const subsystems = fitting ? art.dataset.tenguSubsystems : undefined;
  url.searchParams.set('ship', ship.id);
  url.searchParams.set('defaultBackground', defaultBackground);
  url.searchParams.set('background', background);
  if (window.eveDesktop) url.searchParams.set('desktop', '1');
  if (fitting) url.searchParams.set('fitting', '1');
  if (hideControls) url.searchParams.set('hideControls', '1');
  if (circular) url.searchParams.set('circular', '1');
  if (subsystems) url.searchParams.set('subsystems', subsystems);
  if (snapshot) url.searchParams.set('snapshot', 'check');
  const warmingFrame = document.getElementById('ship-engine-preload');
  const warmingDocument = warmingFrame?.contentDocument;
  const engineListening = warmingDocument?.documentElement?.dataset.shipEngineListening === 'true';
  const engineWarm = !circular && warmingDocument && warmingDocument.URL === warmingFrame.src &&
    (engineListening || warmingDocument.readyState !== 'complete');
  const frame = engineWarm ? warmingFrame : document.createElement('iframe');
  if (engineWarm) {
    frame.removeAttribute('id');
    frame.removeAttribute('aria-hidden');
  } else {
    warmingFrame?.remove();
    frame.src = url;
  }
  frame.className = 'ship-model-view ship-model-frame';
  frame.title = `${ship.name} interactive 3D model`;
  frame.inert = true;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  if (!fitting) {
    window.addEventListener('message', event => {
      if (event.source !== frame.contentWindow || event.origin !== url.origin ||
          event.data?.type !== 'ship-preview-background') return;
      const { choice } = event.data;
      if (!shipPreviewBackgrounds.has(choice)) return;
      const override = choice === defaultBackground ? null : choice;
      shipPreviewBackgroundOverrides.set(backgroundKey, override);
      try {
        if (override) localStorage.setItem(backgroundKey, override);
        else localStorage.removeItem(backgroundKey);
      } catch {
        // Keep the selection in memory when local storage is unavailable.
      }
    }, { signal });
  }
  let receiveSnapshot;
  if (snapshot) {
    receiveSnapshot = event => {
      if (event.source !== frame.contentWindow || event.origin !== url.origin ||
          event.data?.type !== 'ship-preview-snapshot') return;
      const image = event.data.image;
      if (typeof image !== 'string' || image.length > 400_000 || !image.startsWith('data:image/webp;base64,')) return;
      window.removeEventListener('message', receiveSnapshot);
      const save = saveCapturedShipSnapshot(ship.id, image);
      shipSnapshotCache.set(ship.id, save);
      void save.then(snapshot => {
        if (snapshot === image && shipSnapshotCache.get(ship.id) === save) shipSnapshotCache.delete(ship.id);
      });
    };
    window.addEventListener('message', receiveSnapshot, { signal });
  }

  return new Promise((resolve, reject) => {
    let waiting = true;
    const finish = (settle, value) => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      settle(value);
    };
    const dispose = () => {
      if (signal.reason !== fittingPreviewReplaced || !deferFittingPreviewRemoval(frame)) frame.remove();
      finish(reject, signal.reason);
    };
    const onMessage = event => {
      if (event.source !== frame.contentWindow || event.origin !== url.origin) return;
      if (event.data === 'ship-preview-layout') {
        const info = art.querySelector('.ship-info-overlay');
        const visuals = art.querySelector('.ship-visual-overlay');
        if (!info || !visuals) return;
        // The desktop preview runs on a separate origin and cannot read the page layout.
        const layout = new ResizeObserver(() => {
          const rect = frame.getBoundingClientRect();
          if (!rect.width) return;
          const left = info.getBoundingClientRect().right - rect.left;
          const right = rect.right - visuals.getBoundingClientRect().left;
          frame.contentWindow.postMessage({ type: 'ship-preview-layout', left, right }, url.origin);
        });
        for (const element of [frame, info, visuals]) layout.observe(element);
        signal.addEventListener('abort', () => layout.disconnect(), { once: true });
      } else if (event.data === 'ship-preview-ready') {
        frame.inert = false;
        if (snapshot) void snapshot.then(image => {
          if (signal.aborted || !frame.isConnected) return;
          if (image) window.removeEventListener('message', receiveSnapshot);
          frame.contentWindow.postMessage({ type: 'ship-preview-snapshot-decision', capture: !image }, url.origin);
        });
        if (subsystems && art.dataset.tenguSubsystems !== subsystems) updateTenguPreview(frame, art.dataset.tenguSubsystems);
        finish(resolve, frame);
      } else if (event.data === 'ship-preview-error') {
        finish(reject, new Error('The client shader preview could not start.'));
      }
    };
    const timer = setTimeout(() => finish(reject, new Error('The client shader preview timed out.')), 32_000);
    signal.addEventListener('abort', dispose, { once: true });
    window.addEventListener('message', onMessage);
    if (engineWarm) {
      anchor.parentElement.moveBefore(frame, anchor.nextSibling);
      performance.mark('ship-preview-prewarmed-engine-used');
      const showShip = () => frame.contentWindow.postMessage({
        type: 'ship-preview-start', shipId: ship.id, fitting, capture: snapshot ? 'check' : false, background, subsystems, defaultBackground,
        hideControls, circular
      }, url.origin);
      if (engineListening) showShip();
      else frame.addEventListener('load', showShip, { once: true, signal });
    } else {
      anchor.after(frame);
    }
  });
}

function deferFittingPreviewRemoval(frame) {
  if (retiringShipModel || !frame.isConnected || typeof document.body.moveBefore !== 'function') return false;
  try {
    const preview = frame.contentWindow;
    if (typeof preview?.pauseShipPreview !== 'function') return false;
    preview.pauseShipPreview();
  } catch {
    return false;
  }
  // Keep the old iframe connected until the readout can paint. Removing it can synchronously drain WebGL.
  frame.hidden = true;
  frame.inert = true;
  frame.classList.remove('ship-model-frame');
  frame.dataset.fittingPreviewRetiring = '';
  document.body.moveBefore(frame, null);

  let complete;
  const done = new Promise(resolve => { complete = resolve; });
  let scheduled = false;
  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    clearTimeout(deadline);
    frame.remove();
    retiringShipModel = undefined;
    complete();
  };
  const deadline = setTimeout(remove, 160);
  const afterPaint = () => {
    if (removed || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => setTimeout(remove, 0));
  };
  retiringShipModel = { done, afterPaint };
  return true;
}

function retireFittingShipModel() {
  activeShipModel?.abort(fittingPreviewReplaced);
  return retiringShipModel?.afterPaint;
}

function closeShipModel() {
  activeShipModel?.abort();
}

async function showDefaultShipModel(art, ship, openedAt, fitting = false, skinPicker, { lifetime, hideControls, circular } = {}) {
  const status = art.querySelector('.ship-model-status');
  if (!status?.isConnected || lifetime?.aborted) return;
  if (!window.eveDesktop && location.protocol === 'file:') {
    status.textContent = '3D view unavailable';
    return;
  }

  const load = new AbortController();
  const signal = lifetime ? AbortSignal.any([lifetime, load.signal]) : load.signal;
  shipModelLoads.get(art)?.abort();
  if (!lifetime) {
    closeShipModel();
    activeShipModel = load;
  }
  shipModelLoads.set(art, load);
  signal.addEventListener('abort', () => {
    if (shipModelLoads.get(art) === load) shipModelLoads.delete(art);
    if (activeShipModel === load) activeShipModel = undefined;
  }, { once: true });

  let desktopLoad;
  try {
    if (retiringShipModel) {
      await retiringShipModel.done;
      signal.throwIfAborted();
    }
    desktopLoad = await window.eveDesktop?.startShipPreviewLoad();
    if (!status.isConnected) {
      load.abort();
      return;
    }
    const preview = await openShipClientPreview(status, ship, signal, fitting, desktopLoad?.url, { hideControls, circular });
    signal.throwIfAborted();
    status.textContent = '';
    if (skinPicker) {
      const previewOrigin = new URL(preview.src).origin;
      const select = skinPicker.matches('select') ? skinPicker : null;
      const buttons = skinPicker.querySelectorAll('button[data-ship-skin]');
      let requestedSkinId = '';
      function selectSkin(skinId) {
        requestedSkinId = skinId;
        if (select) select.value = skinId;
        for (const button of buttons) {
          button.setAttribute('aria-pressed', String(button.dataset.shipSkin === skinId));
        }
      }
      function requestSkin(skinId) {
        if (skinId === requestedSkinId) return;
        selectSkin(skinId);
        status.textContent = 'Applying SKIN…';
        preview.contentWindow.postMessage({ type: 'ship-preview-skin', skinId }, previewOrigin);
      }
      if (select) {
        select.addEventListener('change', () => requestSkin(select.value), { signal });
        select.disabled = false;
      } else {
        for (const button of buttons) {
          button.disabled = button.hasAttribute('data-skin-unavailable');
          button.addEventListener('click', () => requestSkin(button.dataset.shipSkin), { signal });
        }
      }
      window.addEventListener('message', event => {
        if (event.source !== preview.contentWindow || event.origin !== previewOrigin ||
            event.data?.type !== 'ship-preview-skin-result' || event.data.skinId !== requestedSkinId) return;
        selectSkin(event.data.activeSkinId);
        status.textContent = event.data.ok ? '' : 'SKIN preview unavailable.';
      }, { signal });
    }
    const timingName = ship.id + '-page-to-hull';
    performance.clearMeasures(timingName);
    const timing = performance.measure(timingName, { start: openedAt, end: performance.now() });
    console.debug(ship.name + ' page to hull: ' + Math.round(timing.duration) + ' ms');
  } catch (error) {
    if (signal.aborted) return;
    load.abort();
    console.warn(ship.name + ' 3D view failed', error);
    status.textContent = '3D view unavailable';
  } finally {
    if (desktopLoad) window.eveDesktop.finishShipPreviewLoad(desktopLoad.id);
  }
}
