// Type IDs and exact SOF DNA from the EVE client type and graphics tables.
const solarStructureDna = new Map([
  [16, "csg:caldaribase:caldari"],
  [17, "asg:amarrbase:amarr"],
  [54, "cs4:caldaribase:caldari"],
  [56, "gs1:gallentebase:gallente"],
  [57, "gs2:gallentebase:gallente"],
  [1529, "cs1:caldaribase:caldari"],
  [1530, "cs2:caldaribase:caldari"],
  [1531, "cs3:caldaribase:caldari"],
  [1926, "as2:amarrbase:amarr"],
  [1927, "as1:amarrbase:amarr"],
  [1928, "as5:amarrbase:amarr"],
  [1929, "as7:amarrbase:amarr"],
  [1930, "as9:amarrbase:amarr"],
  [1931, "as3:amarrbase:amarr"],
  [1932, "as4:amarrbase:amarr"],
  [2496, "ms2:minmatarbase:minmatar"],
  [2497, "ms4:minmatarbase:minmatar"],
  [2498, "ms1:minmatarbase:minmatar"],
  [2499, "ms5:minmatarbase:minmatar"],
  [2500, "ms6:minmatarbase:minmatar"],
  [2501, "ms7:minmatarbase:minmatar"],
  [2502, "ms3:minmatarbase:minmatar"],
  [3865, "gs3:gallentebase:gallente"],
  [3866, "gs4:gallentebase:gallente"],
  [3867, "gs5:gallentebase:gallente"],
  [3868, "gs6:gallentebase:gallente"],
  [3869, "gs7:gallentebase:gallente"],
  [3870, "gs8:gallentebase:gallente"],
  [3871, "cs5:caldaribase:caldari"],
  [3872, "cs7:caldaribase:caldari"],
  [3873, "cbg:caldaribase:caldari"],
  [3874, "gsg:gallentebase:gallente"],
  [3875, "gsmg:gallentebase:gallente"],
  [3876, "gbg:gallentebase:gallente"],
  [3877, "msg:minmatarbase:minmatar"],
  [4023, "cs7:caldaribase:caldari"],
  [4024, "cs8:caldaribase:caldari"],
  [9868, "cons1_wreck:concordbase:concord"],
  [10795, "js1:jovebase:jove"],
  [12292, "ssg:smuggler:generic"],
  [29323, "cs1:caldaribase:caldari"],
  [29387, "as2:amarrbase:amarr"],
  [29388, "as1:amarrbase:amarr"],
  [29389, "as4:amarrbase:amarr"],
  [29624, "asmg:amarrbase:amarr"],
  [29625, "abg:amarrbase:amarr"],
  [29626, "ahg:amarrbase:amarr"],
  [29627, "csmg:caldaribase:caldari"],
  [29629, "chg:caldaribase:caldari"],
  [29632, "ghg:gallentebase:gallente"],
  [29633, "msmg:minmatarbase:minmatar"],
  [29634, "mbg:minmatarbase:minmatar"],
  [29635, "mhg:minmatarbase:minmatar"],
  [34325, "soes1:soebase:soe"],
  [34326, "soes2:soebase:soe"],
  [52678, "jita:caldarinavy:caldari"],
  [56317, "tgg2_tspace:triglavianbase:triglavian"],
  [57760, "gvg:gallentebase:gallente"],
  [59956, "airs1:air:caldari"],
  [71361, "go1_t1:paragon:gallente:mesh?red_pure_emissive;black_gunmetal_brushed;grey_darksteel_brushed;white_bone_matt:pattern?paragon;green_azure_coated;grey_darksteel_matt"],
  [74397, "ms3_wreck:minmatarbase:minmatar"],
  [77918, "jbg5:jovebase:jove"],
  [77921, "jbg5:jovebase:jove"],
  [78264, "jbg5:jovebase:jove"],
  [78265, "jbg5:jovebase:jove"],
  [78266, "jbg5:jovebase:jove"],
  [78334, "js4:jovebase:jove"],
  [92885, "airs2:air:generic"],
  [93250, "csg_damaged:caldaribase:caldari"],
  [93251, "chg_damaged:caldaribase:caldari"],
  [93252, "csmg_damaged:caldaribase:caldari"],
  [93638, "consmg:concordbase:concord"],
  [93639, "conhg:concordbase:concord"],
  [98019, "ghg:gallentebase:gallente"],
  [98020, "gsmg:gallentebase:gallente"],
  [98021, "csg:caldaribase:caldari"],
]);

const worldRadius = 153_600;
const overviewDistance = 360_000;
const maximumViewDistance = 720_000;
const focusDistance = 72_000;
const gateFocusDistance = 3_600;
const gateModelRadius = 650;
const killMarkerRadius = 12;
const beltMarkerRadius = 11;
const beltRocks = new Path2D('M-11 1l3-3 4 1 1 3-4 3-4-1z M-4-5l2-3 4 1 1 2-3 3z M0 1l4-3 4 2-1 4-5 1z M6-5l2-2 3 1v3l-3 1z M-3 5l2-1 3 2-2 2z');
const planetViewUnitsPerAu = 200_000;
const moonViewUnitsPerAu = 1_600_000;
const kilometersPerAu = 149_597_870.7;
const stationMapRadius = 3;
const stationFocusDistance = 28;
const minimumStationClearance = 14;
const jitaTradeHubType = 52678;
const positionedTradeHubMeshes = new WeakSet();
const colors = { star: '#ffe59c', planet: '#6fcae8', moon: '#c1cbda', belt: '#eab676',
  station: '#c0a8ee', stargate: '#71d9b9' };

function positionTradeHubMesh(geometry, scale, translation) {
  if (positionedTradeHubMeshes.has(geometry)) return;
  const gl = tw2.device.gl;
  const previous = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
  try {
    for (const mesh of geometry.meshes) {
      const position = mesh.declaration.elements.find(element => element.usage === 0 && element.usageIndex === 0);
      if (!mesh.buffer || !position || position.elements !== 3 || position.type !== gl.FLOAT) {
        throw new Error('Unexpected trade hub vertex layout');
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      const vertices = new Float32Array(gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE) / 4);
      gl.getBufferSubData(gl.ARRAY_BUFFER, 0, vertices);
      for (let index = position.offset / 4; index < vertices.length; index += mesh.declaration.stride / 4) {
        for (let axis = 0; axis < 3; axis++) vertices[index + axis] = translation[axis] + vertices[index + axis] * scale;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    }
  } finally {
    gl.bindBuffer(gl.ARRAY_BUFFER, previous);
  }
  positionedTradeHubMeshes.add(geometry);
}

export function installSolarScene({ initializeShipPreview, loadPreviewConfiguration, bindPreviewNavigation, createCameraPan,
  fetchNebulaEffect, signal, setFrame }) {
  let started = false;
  let showOrbits = true;
  let showKills = true;
  let selectedId;
  let killMarkers = [];
  let updateKillMarkers;
  let focusObject;
  let resetView;
  let pendingFocusId;
  let overlayDirty = true;
  const post = (type, data = {}) => parent.postMessage({ type, ...data }, '*');
  // The parent popover cannot light-dismiss from pointer input inside this frame.
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.solar-scene-kill-layer button')) post('solar-scene-dismiss-kill-group');
  }, { capture: true, signal });
  window.addEventListener('message', event => {
    if (event.source !== parent || (event.origin !== location.origin && event.origin !== 'null')) return;
    const { type, objects, value, background } = event.data ?? {};
    if (type === 'solar-scene-killmails' && Array.isArray(value)) {
      killMarkers = value;
      updateKillMarkers?.();
    }
    if (type === 'solar-scene-selection' && selectedId !== value) {
      selectedId = value;
      overlayDirty = true;
    }
    if (type === 'solar-scene-focus') {
      if (focusObject) focusObject(value);
      else pendingFocusId = value;
    }
    if (type === 'solar-scene-reset-view') resetView?.();
    if (type !== 'solar-scene-start' || started || !Array.isArray(objects)) return;
    started = true;
    showOrbits = event.data.orbits;
    showKills = event.data.showKills !== false;
    selectedId = event.data.selected;
    killMarkers = event.data.killMarkers ?? [];
    void start(objects, background).catch(() => {
      if (!signal.aborted) post('solar-scene-error');
    });
  }, { signal });
  post('solar-scene-listening');

  async function loadBackground(space, background) {
    if (typeof background !== 'string' || !/^res:\/dx9\/scene\/(universe|wormholes|abyssal)\/[a-z0-9_]+\.dds$/.test(background)) return;
    try {
      const effect = await fetchNebulaEffect(background, tw2.Fetch('res:/dx9/scene/fitting/fitting.black'));
      signal.throwIfAborted();
      effect.SetTextures({ NebulaMap: background });
      await tw2.Watch(effect);
      signal.throwIfAborted();
      if (!effect.IsGood()) throw new Error('The nebula effect did not load.');
      space.backgroundEffect = effect;
      space.backgroundRenderingEnabled = true;
      post('solar-scene-background', { background });
    } catch (error) {
      if (!signal.aborted) console.warn('Solar system background could not load', error);
    }
  }

  async function start(objects, background) {
    const { scene, space, canvas, loadLighting } = await initializeShipPreview();
    signal.throwIfAborted();
    scene.treatPlanetsAsObjects = true;
    let worldDirty = true;
    let loadingModels = true;
    const lastPose = new Float64Array(7).fill(NaN);
    let lastWidth, lastHeight, lastRatio;
    let framesToSettle = 0;
    void loadBackground(space, background).then(() => { worldDirty = true; });
    void loadLighting().then(() => { worldDirty = true; });
    canvas.addEventListener('webglcontextlost', () => {
      if (!signal.aborted) post('solar-scene-error');
    }, { signal, once: true });
    const camera = tny.GetCamera();
    let localViewActive = false;
    let overviewStructureFocused = false;
    let localStationFocused = false;
    const obstructingBodies = new Map();
    const restoreGateOccluders = () => {
      for (const model of obstructingBodies.values()) model.display = true;
      obstructingBodies.clear();
    };
    let atSystemZoomLimit = false;
    let leaveLocalView;
    resetView = () => {
      pendingFocusId = undefined;
      overviewStructureFocused = false;
      localStationFocused = false;
      restoreGateOccluders();
      leaveLocalView?.();
      camera.wrapped.ResetMotion();
      camera.poi = [0, 0, 0];
      camera.distance = overviewDistance;
      camera.rotationX = 0.35;
      camera.rotationY = 0.45 * Math.PI / 2;
      camera.Update(0);
    };
    resetView();
    bindPreviewNavigation(canvas, camera, {
      resetView,
      pick: event => {
        const point = hit(event);
        if (point) post('solar-scene-picked', { id: point.id });
      },
      zoom: factor => {
        const minimum = localStationFocused || localAnchor?.kind === 'moon' ? 16 : localViewActive ? 250 : overviewStructureFocused ? 1800 : 9000;
        camera.distance = Math.max(minimum, Math.min(maximumViewDistance, camera.distance * factor));
      },
      panByPixels: createCameraPan(canvas, camera)
    });
    const systemViewLabel = '3D solar system. Left-drag to rotate, right-drag to pan, scroll to zoom, or click an object.';
    canvas.setAttribute('aria-label', systemViewLabel);
    const controls = document.createElement('div');
    controls.className = 'solar-scene-controls';
    const label = document.createElement('label');
    const orbits = document.createElement('input');
    orbits.type = 'checkbox';
    orbits.checked = showOrbits;
    label.append(orbits, 'Orbit lines');
    const killLabel = document.createElement('label');
    const kills = document.createElement('input');
    kills.type = 'checkbox';
    kills.checked = showKills;
    killLabel.append(kills, 'Killmails');
    controls.append(label, killLabel, document.getElementById('reset-view'));
    document.body.append(controls);
    orbits.addEventListener('change', () => {
      showOrbits = orbits.checked;
      overlayDirty = true;
      post('solar-scene-orbits', { value: showOrbits });
    }, { signal });
    const overlay = document.createElement('canvas');
    overlay.className = 'solar-scene-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    const killLayer = document.createElement('div');
    killLayer.className = 'solar-scene-kill-layer';
    killLayer.setAttribute('aria-label', 'Killmail locations');
    canvas.after(overlay, killLayer);
    const context = overlay.getContext('2d');
    const view = new Float32Array(16);
    const projection = new Float32Array(16);
    let projectedRings;
    let renderedPlanets;
    let renderedBodies;
    let viewportObjectKey;
    let killMarkersDirty = true;
    let killLeaders;
    const furthest = Math.max(0.01, ...objects.map(object => Math.hypot(...object.position)));
    const placeObject = object => {
      const distance = Math.hypot(...object.position);
      // Keep inner orbits readable with less compression than the old square-root scale.
      const scale = distance ? worldRadius * (distance / furthest) ** 0.75 / distance : 1;
      return { ...object, world: object.position.map(value => value * scale) };
    };
    const systems = objects.map(placeObject);
    const objectsById = new Map(systems.map(object => [object.id, object]));
    const orbitingObjects = Map.groupBy(systems.filter(object =>
      object.parentId && ['moon', 'station', 'belt'].includes(object.kind)), object => object.parentId);
    const sceneRadius = Math.max(worldRadius, ...systems.map(object => Math.hypot(...object.world)));
    const overviewObjects = systems.filter(object => ['star', 'planet', 'stargate'].includes(object.kind) ||
      (object.kind === 'station' && !objectsById.has(object.parentId)));
    const overviewBodies = new Map();
    const localModels = [];
    const moonAssetsWarmed = new Set();
    let localAnchor;
    let localLoadState;
    let localViewDistance;
    let visibleObjects = overviewObjects;
    let localRings = [];

    function updateLocalView(anchor) {
      if (localAnchor === anchor) return;
      const wasLocal = Boolean(localAnchor);
      localAnchor = anchor;
      localViewActive = Boolean(anchor);
      const moonView = anchor?.kind === 'moon';
      const unitsPerAu = moonView ? moonViewUnitsPerAu : planetViewUnitsPerAu;
      const nextObjects = anchor ? [anchor, ...(orbitingObjects.get(anchor.id) ?? [])] : overviewObjects;
      // Planet shaders derive their sun vector from the system origin. Keep
      // that origin when switching to planet-scale distances.
      const localPosition = object => object.position.map((value, axis) =>
        anchor.world[axis] + (value - anchor.position[axis]) * unitsPerAu);
      const localBodyRadius = object => Math.max(2, (object.radius || 1000) * unitsPerAu / kilometersPerAu);
      killLayer.hidden = localViewActive || !showKills;
      for (const model of localModels.splice(0)) scene.RemoveObject(model);
      if (wasLocal !== localViewActive) {
        for (const model of overviewBodies.values()) {
          if (localViewActive) scene.RemoveObject(model);
          else scene.AddObject(model);
        }
      }
      visibleObjects = anchor ? nextObjects.map(object => {
        let world = localPosition(object);
        if (object.kind === 'station') {
          const parentBody = objectsById.get(object.parentId);
          if (parentBody) {
            const center = localPosition(parentBody);
            const offset = world.map((value, axis) => value - center[axis]);
            const distance = Math.hypot(...offset);
            const clearance = Math.max(minimumStationClearance, localBodyRadius(parentBody) + stationMapRadius);
            // Preserve the orbit direction while keeping the model outside the map body.
            if (distance > 0 && distance < clearance) {
              world = offset.map((value, axis) => center[axis] + value * clearance / distance);
            }
          }
        }
        const modelRadius = object.kind === 'station' && solarStructureDna.has(object.typeId) ? stationMapRadius / 2
          : object.typeId && (object === anchor || object.kind === 'moon')
            ? localBodyRadius(object) : 0;
        return { ...object, model: false, modelRadius, world };
      }) : nextObjects;
      localLoadState = anchor ? { attempted: new Set(), pending: 0 } : undefined;
      const relativeToAnchor = object => object.world.map((value, axis) => value - anchor.world[axis]);
      localRings = anchor ? visibleObjects.filter(object => object.kind === 'moon' && object.id !== anchor.id)
        .map(object => orbitPath(relativeToAnchor(object), anchor.world)) : [];
      localViewDistance = anchor ? 3 * Math.max(moonView ? 24 : 250,
        ...visibleObjects.map(object => Math.hypot(...relativeToAnchor(object)))) : 0;
      canvas.setAttribute('aria-label', anchor ? `3D ${anchor.kind} view of ${anchor.name}. Left-drag to rotate, right-drag to pan, scroll to zoom.` : systemViewLabel);
      post('solar-scene-local-view', { id: anchor?.id });
      worldDirty = true;
    }

    function loadVisibleLocalModels(projected, width, height, focalLength) {
      const state = localLoadState;
      const objects = visibleObjects;
      const anchor = objects.find(object => object.id === localAnchor.id);
      const targets = state.attempted.has(anchor) ? projected.filter(({ object, x, y, depth }) => {
        const radius = object.modelRadius * focalLength / depth;
        return radius >= 2 && x + radius >= 0 && x - radius <= width && y + radius >= 0 && y - radius <= height;
      }).map(({ object }) => object) : [anchor];
      for (const object of targets) {
        if (state.pending >= 2) break;
        if (!object.modelRadius || state.attempted.has(object)) continue;
        state.attempted.add(object);
        state.pending++;
        void loadLocalModel(object, objects).finally(() => {
          state.pending--;
          if (state === localLoadState && !signal.aborted) worldDirty = true;
        });
      }
    }

    async function loadLocalModel(object, objects) {
      const station = object.kind === 'station';
      const model = await (station
        ? loadStructureModel(object, stationMapRadius)
        : loadBody(object, object.modelRadius));
      if (!model || objects !== visibleObjects || signal.aborted) return;
      if (!station) model.wrapped.minScreenSize = 0;
      localModels.push(model);
      attachBody(object, model, object.modelRadius);
      if (object.kind === 'planet') {
        for (const moon of objects) {
          if (moon.kind !== 'moon' || !moon.typeId || moonAssetsWarmed.has(moon.typeId)) continue;
          moonAssetsWarmed.add(moon.typeId);
          void loadPreviewConfiguration(`object-${moon.typeId}`).then(({ planet }) =>
            planet?.resPath && !signal.aborted ? tw2.Fetch(planet.resPath) : undefined
          ).catch(() => moonAssetsWarmed.delete(moon.typeId));
        }
      }
    }

    async function loadStructureModel(object, radius) {
      try {
        const model = await scene.Fetch(solarStructureDna.get(object.typeId), null, true);
        if (signal.aborted) return;
        const geometry = model.GetGeometryResource();
        const { minBounds, maxBounds } = geometry;
        const diameter = Math.hypot(...maxBounds.map((value, axis) => value - minBounds[axis]));
        if (!Number.isFinite(diameter) || diameter <= 0) throw new Error('Model has no bounds');
        const scale = 2 * radius / diameter;
        const translation = object.world.map((value, axis) =>
          value - (minBounds[axis] + maxBounds[axis]) * scale / 2);
        const structure = model.wrapped;
        if (object.typeId === jitaTradeHubType) {
          // The unique trade hub mesh needs its placement baked into its vertices.
          positionTradeHubMesh(geometry, scale, translation);
        } else {
          const transform = new Float32Array([
            scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, ...translation, 1
          ]);
          // Repeated station and gate types share meshes and have independent placement.
          const updateView = structure.UpdateViewDependentData;
          structure.UpdateViewDependentData = function (_parent, ...args) {
            updateView.call(this, transform, ...args);
          };
        }
        structure.UpdateLod = function () { this.ResetLod(); };
        if (object.kind === 'station') {
          // Station effects are authored for the full-size scene.
          for (const group of ['effectChildren', 'attachments', 'decals']) {
            if (structure[group]) structure[group].length = 0;
          }
        }
        return model;
      } catch (error) {
        if (!signal.aborted) console.warn('Could not load the solar system structure', object.name, error);
      }
    }

    const loadingOverviewStructures = new Set();
    async function loadOverviewStructure(object) {
      if (overviewBodies.has(object) || loadingOverviewStructures.has(object)) return;
      loadingOverviewStructures.add(object);
      try {
        const model = await loadStructureModel(object, gateModelRadius);
        if (!model || signal.aborted) return;
        overviewBodies.set(object, model);
        attachBody(object, model, gateModelRadius / 2);
        if (localViewActive) scene.RemoveObject(model);
      } finally {
        loadingOverviewStructures.delete(object);
      }
    }

    leaveLocalView = () => updateLocalView(undefined);
    focusObject = id => {
      const object = objectsById.get(id);
      if (!object) return;
      if (loadingModels) {
        pendingFocusId = id;
        return;
      }
      pendingFocusId = undefined;
      restoreGateOccluders();
      const primary = object.kind === 'planet' || object.kind === 'moon' ? object : objectsById.get(object.parentId);
      const keepMoonSystem = localAnchor && primary === localAnchor;
      const localDistance = camera.distance;
      updateLocalView(primary?.kind === 'planet' || primary?.kind === 'moon' ? primary : undefined);
      const hasStructureModel = ['station', 'stargate'].includes(object.kind) && solarStructureDna.has(object.typeId);
      localStationFocused = localViewActive && object.kind === 'station' && hasStructureModel;
      overviewStructureFocused = !localViewActive && hasStructureModel;
      camera.wrapped.ResetMotion();
      camera.poi = (visibleObjects.find(candidate => candidate.id === id)?.world ?? object.world).slice();
      // Keep nearby objects in view while orbiting the selection.
      camera.distance = localViewActive ? (keepMoonSystem && object !== primary ? localDistance : localViewDistance) : focusDistance;
      if (overviewStructureFocused) {
        camera.distance = gateFocusDistance;
        // Oversized map bodies can physically enclose a gate at its recorded position.
        for (const [body, model] of overviewBodies) {
          if (body.kind !== 'planet' && body.kind !== 'star') continue;
          const separation = Math.hypot(...body.world.map((value, axis) => value - object.world[axis]));
          if (separation > body.displayRadius + gateModelRadius || !model.wrapped.display) continue;
          model.wrapped.display = false;
          obstructingBodies.set(body, model.wrapped);
        }
        void loadOverviewStructure(object);
      }
      worldDirty = true;
      if (localStationFocused) {
        camera.distance = Math.min(camera.distance, stationFocusDistance);
        // Start on the station side of the orbiting body.
        const [x, y, z] = camera.poi.map((value, axis) => value - primary.world[axis]);
        if (x || y || z) {
          camera.rotationX = Math.atan2(-x, z);
          camera.rotationY = Math.max(-1.55, Math.min(1.55, Math.atan2(y, Math.hypot(x, z))));
        }
      }
      camera.Update(0);
    };
    let positionedKills;
    const markerButtons = [];
    updateKillMarkers = () => {
      positionedKills = killMarkers.map(placeObject);
      killMarkersDirty = true;
      overlayDirty = true;
    };
    updateKillMarkers();
    kills.addEventListener('change', () => {
      showKills = kills.checked;
      killLayer.hidden = localViewActive || !showKills;
      if (showKills) killMarkersDirty = true;
      overlayDirty = true;
      post('solar-scene-kill-visibility', { value: showKills });
    }, { signal });
    killLayer.hidden = !showKills;

    function layoutKillMarkers(project, width, height) {
      const groups = [];
      for (const marker of positionedKills) {
        const point = project(marker.world);
        if (!point) continue;
        const [x, y] = point;
        if (x < 0 || x > width || y < 0 || y > height) continue;
        const nearby = groups.find(group => Math.abs(group.x - x) < 24 && Math.abs(group.y - y) < 24);
        if (nearby) nearby.markers.push(marker);
        else groups.push({ x, y, markers: [marker] });
      }
      killLeaders = new Path2D();
      const placed = [];
      const obstacles = renderedBodies.slice();
      const fits = (x, y) => x >= killMarkerRadius && x <= width - killMarkerRadius &&
        y >= killMarkerRadius && y <= height - killMarkerRadius &&
        obstacles.every(body => Math.hypot(body.x - x, body.y - y) >= body.radius + killMarkerRadius + 2);
      for (const group of groups) {
        const { x, y } = group;
        let markerX = x, markerY = y;
        let found = fits(x, y);
        for (let distance = 16; !found && distance <= Math.hypot(width, height); distance += 16) {
          const steps = Math.max(8, Math.ceil(2 * Math.PI * distance / 16));
          for (let step = 0; step < steps; step++) {
            const angle = 2 * Math.PI * step / steps;
            markerX = x + distance * Math.cos(angle);
            markerY = y + distance * Math.sin(angle);
            if (fits(markerX, markerY)) { found = true; break; }
          }
        }
        if (!found) continue;
        if (markerX !== x || markerY !== y) {
          killLeaders.moveTo(x, y);
          killLeaders.lineTo(markerX, markerY);
        }
        placed.push({ ...group, x: markerX, y: markerY });
        obstacles.push({ x: markerX, y: markerY, radius: killMarkerRadius });
      }
      for (const [index, group] of placed.entries()) {
        let button = markerButtons[index];
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.addEventListener('click', () => {
            const ids = button.dataset.kills.split(',').map(Number);
            const bounds = button.getBoundingClientRect();
            post('solar-scene-kills-picked', { ids, x: bounds.right, y: bounds.bottom });
          }, { signal });
          markerButtons.push(button);
          killLayer.append(button);
        }
        const ids = group.markers.map(marker => marker.id).join(',');
        if (button.dataset.kills !== ids) {
          button.dataset.kills = ids;
          const count = group.markers.length;
          button.textContent = count > 1 ? count : '';
          button.title = count > 1 ? `${count} killmails` : group.markers[0].name;
          button.setAttribute('aria-label', count > 1 ? `Show ${count} killmails` : 'Open killmail · ' + button.title);
        }
        button.hidden = false;
        button.style.transform = `translate(${group.x - killMarkerRadius}px, ${group.y - killMarkerRadius}px)`;
      }
      for (let index = placed.length; index < markerButtons.length; index++) markerButtons[index].hidden = true;
    }

    const planets = systems.filter(object => object.kind === 'planet' || object.kind === 'star');
    let points = [];
    let hoverId;
    function setHover(id) {
      if (hoverId === id) return;
      hoverId = id;
      overlayDirty = true;
      canvas.style.cursor = id === undefined ? '' : 'pointer';
    }

    const orbitPath = ([x, y, z], center = [0, 0, 0]) => {
      const length = Math.hypot(x, y, z);
      const horizontal = Math.hypot(x, z);
      const perpendicular = horizontal ? [z * length / horizontal, 0, -x * length / horizontal] : [length, 0, 0];
      return Array.from({ length: 65 }, (_, index) => {
        const angle = index * Math.PI / 32;
        return [x, y, z].map((axis, index) => center[index] + axis * Math.cos(angle) + perpendicular[index] * Math.sin(angle));
      });
    };
    const rings = planets.filter(object => object.kind === 'planet').map(object => orbitPath(object.world));
    function draw(width, height, ratio, projectionDirty) {
      if (!width || !height || !context) return;
      overlayDirty = false;
      const dw = Math.round(width * ratio);
      const dh = Math.round(height * ratio);
      if (overlay.width !== dw || overlay.height !== dh) {
        overlay.width = dw;
        overlay.height = dh;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      if (projectionDirty) {
        camera.GetView(view);
        camera.GetProjection(projection, width / height);
        projectedRings = undefined;
        killMarkersDirty = true;
      }
      const project = ([x, y, z]) => {
        const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
        const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
        const vz = view[2] * x + view[6] * y + view[10] * z + view[14];
        const w = projection[11] * vz + projection[15];
        if (w <= 0) return null;
        return [width * (1 + (projection[0] * vx + projection[8] * vz) / w) / 2,
          height * (1 - (projection[5] * vy + projection[9] * vz) / w) / 2, w];
      };
      if (showOrbits) {
        context.strokeStyle = 'rgba(102, 178, 214, 0.45)';
        projectedRings ??= (localViewActive ? localRings : rings).map(ring => {
          const path = new Path2D();
          let connected = false;
          for (const point of ring) {
            const pixel = project(point);
            if (!pixel) { connected = false; continue; }
            if (connected) path.lineTo(pixel[0], pixel[1]);
            else path.moveTo(pixel[0], pixel[1]);
            connected = true;
          }
          return path;
        });
        for (const ring of projectedRings) context.stroke(ring);
      }
      if (projectionDirty || !renderedPlanets) {
        const projected = visibleObjects.flatMap(object => {
          if (obstructingBodies.has(object)) return [];
          const point = project(object.world);
          if (!point) return [];
          const [x, y, depth] = point;
          if (x < -20 || x > width + 20 || y < -20 || y > height + 20) return [];
          // The planet mesh spans two model units from its center to the surface.
          const silhouette = object.model ? object.displayRadius * projection[5] * height / depth : 0;
          const radius = object.kind === 'belt' ? beltMarkerRadius : object.model ? Math.max(6, silhouette) : 3;
          return [{ object, id: object.id, model: object.model, x, y, depth, radius, silhouette }];
        });
        if (localLoadState) loadVisibleLocalModels(projected, width, height, projection[5] * height);
        renderedBodies = projected.filter(({ model }) => model);
        renderedPlanets = renderedBodies.filter(({ object }) => object.kind === 'planet' || object.kind === 'moon');
        const viewportIds = projected.filter(({ x, y, silhouette }) =>
          x + silhouette >= 0 && x - silhouette <= width && y + silhouette >= 0 && y - silhouette <= height
        ).map(({ id }) => id);
        const key = viewportIds.join(',');
        if (key !== viewportObjectKey) {
          viewportObjectKey = key;
          post('solar-scene-viewport-objects', { ids: viewportIds });
        }
        // Keep nearby marker dots from covering planet models.
        points = projected.filter(({ object, model, x, y, depth, radius }) => {
          if (object.kind === 'belt') {
            return !renderedPlanets.some(planet => planet.depth < depth &&
              Math.hypot(x - planet.x, y - planet.y) < planet.silhouette);
          }
          return localViewActive || model || !renderedPlanets.some(planet =>
            Math.hypot(x - planet.x, y - planet.y) <= radius + planet.radius);
        });
      }
      if (showOrbits && renderedPlanets.length) {
        // The overlay sits above WebGL. Keep orbit strokes off the planet faces.
        context.save();
        context.globalCompositeOperation = 'destination-out';
        context.beginPath();
        for (const { x, y, silhouette } of renderedPlanets) {
          context.moveTo(x + silhouette, y);
          context.arc(x, y, silhouette, 0, Math.PI * 2);
        }
        context.fill();
        context.restore();
      }
      if (showKills && !localViewActive) {
        if (killMarkersDirty) {
          layoutKillMarkers(project, width, height);
          killMarkersDirty = false;
        }
        context.strokeStyle = 'rgba(240, 113, 112, 0.8)';
        context.stroke(killLeaders);
      }
      for (const { object, x, y, radius, silhouette } of points) {
        const highlighted = object.id === selectedId || object.id === hoverId;
        const showMarker = object.kind === 'stargate' ? silhouette <= 6 : !object.model || (highlighted && object.kind !== 'planet');
        if (object.kind === 'belt') {
          context.save();
          context.translate(x, y);
          context.fillStyle = highlighted ? '#ffe5b9' : colors.belt;
          context.strokeStyle = '#121b23';
          context.stroke(beltRocks);
          context.fill(beltRocks);
          context.restore();
        } else if (!localViewActive && showMarker) {
          context.beginPath();
          context.arc(x, y, radius + (highlighted ? 3 : 0), 0, Math.PI * 2);
          context.strokeStyle = colors[object.kind];
          context.fillStyle = colors[object.kind];
          if (highlighted) context.stroke();
          else context.fill();
        }
        if (highlighted) {
          context.font = '12px system-ui';
          context.fillStyle = '#edf3f7';
          context.fillText(object.name, x + radius + 7, y - 7);
        }
      }
    }
    setFrame((delta, force) => {
      const { clientWidth: width, clientHeight: height } = canvas;
      const ratio = devicePixelRatio;
      const { rotationX, rotationY, distance, fov, poi } = camera;
      const atZoomLimit = !localViewActive && distance >= maximumViewDistance;
      if (atZoomLimit !== atSystemZoomLimit) {
        atSystemZoomLimit = atZoomLimit;
        post('solar-scene-overview-zoom', { value: atZoomLimit });
      }
      const resized = width !== lastWidth || height !== lastHeight || ratio !== lastRatio;
      const cameraMoved = rotationX !== lastPose[0] || rotationY !== lastPose[1] || distance !== lastPose[2] ||
        fov !== lastPose[3] || poi[0] !== lastPose[4] || poi[1] !== lastPose[5] || poi[2] !== lastPose[6];
      if (cameraMoved) {
        // The default far plane is twice the zoom distance and can cut through
        // the system when the camera orbits a planet up close.
        const radius = localViewActive ? localViewDistance / 3 : sceneRadius;
        camera.wrapped.farPlane = Math.max(2 * distance,
          distance + Math.hypot(poi[0], poi[1], poi[2]) + radius * 1.1);
      }
      const projectionDirty = resized || cameraMoved || worldDirty || force;
      // Let render targets and planet passes settle before pausing the scene.
      if (projectionDirty) framesToSettle = 3;
      // Each body attachment and its texture completion invalidate the scene.
      // Waiting for the next pair to load doesn't require more identical GPU passes.
      if (framesToSettle) {
        worldDirty = false;
        framesToSettle = Math.max(0, framesToSettle - 1);
        tny.Render(delta);
      }
      if (projectionDirty || overlayDirty) draw(width, height, Math.min(ratio, 1.5), projectionDirty);
      if (resized) { lastWidth = width; lastHeight = height; lastRatio = ratio; }
      if (cameraMoved) lastPose.set([rotationX, rotationY, distance, fov, poi[0], poi[1], poi[2]]);
    });
    function hit(event) {
      let closest;
      let bestDistance = Infinity;
      for (const point of points) {
        if (localViewActive && !point.model && point.object.kind !== 'belt') continue;
        const distance = (event.offsetX - point.x) ** 2 + (event.offsetY - point.y) ** 2;
        if (distance > Math.max(8, point.radius) ** 2 || (!localViewActive && closest?.model && !point.model)) continue;
        if (!closest || (!localViewActive && point.model && !closest.model) || distance < bestDistance) {
          closest = point;
          bestDistance = distance;
        }
      }
      return closest;
    }
    canvas.addEventListener('pointermove', event => {
      setHover(event.buttons ? undefined : hit(event)?.id);
    }, { signal });
    canvas.addEventListener('pointerleave', () => setHover(undefined), { signal });
    async function loadBody(object, radius) {
      if (!object.typeId || signal.aborted) return;
      try {
        const configuration = await loadPreviewConfiguration(`object-${object.typeId}`);
        if (!configuration.planet || signal.aborted) return;
        return await scene.FetchPlanet({ ...configuration.planet, name: object.name,
          radius, translation: object.world }, () => {}, true);
      } catch (error) {
        console.warn('Could not load a solar system model', object.name, error);
      }
    }

    function attachBody(object, model, radius) {
      scene.AddObject(model);
      void tw2.Watch(model.wrapped).then(() => { worldDirty = true; }).catch(() => {});
      object.displayRadius = radius;
      object.model = true;
      worldDirty = true;
    }

    tny.options.render = true;
    let loaded = 0;
    // Shared texture resources stay in this scene while the meshes load in pairs.
    for (let index = 0; index < planets.length; index += 2) {
      await Promise.all(planets.slice(index, index + 2).map(async object => {
        const radius = object.kind === 'star' ? 2300
          : 2 * Math.max(350, Math.min(1050, Math.sqrt(object.radius ?? 3000) * 5));
        const model = await loadBody(object, radius);
        if (!model || signal.aborted) return;
        overviewBodies.set(object, model);
        attachBody(object, model, radius);
        loaded++;
      }));
    }
    if (signal.aborted) return;
    loadingModels = false;
    if (pendingFocusId !== undefined) focusObject(pendingFocusId);
    worldDirty = true;
    const loadedPlanets = planets.filter(object => object.kind === 'planet' && object.model).length;
    const hasPlanetModels = planets.some(object => object.kind === 'planet' && object.typeId);
    if (!(hasPlanetModels ? loadedPlanets : loaded)) throw new Error('No suitable system models loaded.');
    post('solar-scene-ready', { loaded, loadedPlanets });
  }
}
