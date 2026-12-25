const preparedHullShaders = new Map();
const pendingHullShaders = new Map();
const previewLifetime = new AbortController();
let preparedHullShaderManifest;
let updateIdleShipPose;
let renderSolarFrame;

// Authored per-hull settings live in ships.json. Keep code-level preview exceptions here.
const shipPreviewRules = {
  avalanche: {
    particleShader: 'graphics/effect.dx11/managed/space/specialfx/particles/motionvector.sm_hi',
    isBrowserMabebu(dna) {
      return !previewParams.has('desktop') && dna.startsWith('uwfr01_t1:mabebu_upwell:');
    },
    sharesSilhouette(shipId, circular, defaultDna, previousDna, nextDna) {
      // The default hull and Mabebu have the same measured silhouette.
      return shipId === 'avalanche' && !circular && (
        (previousDna === defaultDna && this.isBrowserMabebu(nextDna)) ||
        (nextDna === defaultDna && this.isBrowserMabebu(previousDna))
      );
    },
    skipInitialEffectDelay(shipId, fitting) {
      return shipId === 'avalanche' && fitting && !previewParams.has('desktop');
    }
  },
  upwellIndustrial: {
    dna: /^uwi01_t(?:1|2a|2b):upwell-ship:generic$/,
    // Metallic lapis trim responds differently to preview lighting than the matte plates.
    colorScales: {
      Mtl2DiffuseColor: [1.90, 2.18, 2.53],
      Mtl2FresnelColor: [1.11, 1.22, 1.36],
      Mtl3DiffuseColor: [1.04, 1.11, 1.17],
      Mtl3FresnelColor: [1.04, 1.11, 1.17],
      Mtl4DiffuseColor: [1.25, 1.43, 1.59],
      Mtl4FresnelColor: [1.22, 1.34, 1.46]
    }
  },
  tetrimonPng: {
    authored: 'res:/texture/projection/skinr_texture_assets_published/cosm_gradient_04_2k.png',
    packaged: 'res:/texture/projection/cosm_gradient_04_2k.dds'
  }
};

async function fetchShipHull(scene, dnaHandler, { dna, shaders = [], textureVariants, decalTextures, decalTexturesByName, inheritDecalSurfaceTextures, materialParameters, materialParametersByArea, fresnelScaleByArea, decalGlowByName, idleLighting, hideChildEffects }, loadedData) {
  const route = new URLSearchParams(location.search);
  const isShipPreview = !route.get('ship')?.startsWith('object-');
  const prefetchControllers = shipPreviewRules.avalanche.isBrowserMabebu(dna) && !route.has('fitting');
  const data = loadedData ?? await dnaHandler.Handle(dna);
  if (textureVariants) {
    data.Register({
      resolveHullResPathInserts: (_hull, insert, paths) => {
        const variants = textureVariants[insert];
        return paths.map(path => variants?.[path] ?? path);
      }
    });
  }
  if (decalTextures) {
    // This frame owns its hull data. Apply ship-specific decals before CCPWGL2 builds the mesh.
    const hull = data.GetHull(dna.split(':')[0]);
    for (const decalSet of hull.decalSets) {
      for (const decal of decalSet.items) {
        for (const texture of decal.textures) {
          const replacement = decalTextures[texture.resFilePath];
          const path = typeof replacement === 'string' ? replacement : replacement?.[texture.name];
          if (path) texture.resFilePath = path;
        }
      }
    }
  }
  performance.mark('ship-preview-dna-ready');
  const factory = data.constructor;
  const stages = [
    'SetupSpotlightSets', 'SetupPlaneSets', 'SetupSpriteSets', 'SetupBoosters',
    'SetupImpactEffects', 'SetupChildren', 'SetupAudio', 'SetupHazeSets',
    'SetupSpriteLineSets', 'SetupModelCurves', 'SetupLights', 'SetupObservers',
    'SetupControllers', 'SetupLayout'
  ];
  const originalStages = stages.map(name => [name, factory[name]]);
  const setupMesh = factory.SetupMesh;
  const getShaderConfig = data.generic.GetShaderConfig;
  // The client's depth-quality hull shaders also shade the surface with local lights.
  const localLightShaders = new Map(shaders.filter(name => name.endsWith('.sm_depth'))
    .map(name => [name.replace('.sm_depth', '.fx'), hullShaderPath(name)]));
  const effects = [];
  let setupHeat;

  // Keep the built-in setup order for effects,
  // while letting the mesh, materials, decals and bounds load on their own.
  for (const [name, setup] of originalStages) {
    factory[name] = function (...args) {
      const run = async () => {
        if (name === 'SetupChildren' && hideChildEffects) return;
        if (name === 'SetupControllers') {
          const { hull, faction } = args[2];
          const controllers = hull.controllers;
          hull.controllers = controllers?.filter(controller =>
            !controller.visibilityGroup || faction.HasVisibilityGroup(controller.visibilityGroup));
          try {
            await setup.apply(this, args);
          } finally {
            hull.controllers = controllers;
          }
        } else {
          await setup.apply(this, args);
        }
        if (name === 'SetupSpotlightSets' && idleLighting?.spotlight) {
          const intensities = Object.entries(idleLighting.spotlight);
          adjustIdleLightSets(args[1], 'EveSpotlightSet', item => {
            for (const [name, scale] of intensities) item[name] *= scale;
          });
        }
        if (name === 'SetupSpriteSets' && idleLighting?.spriteColorScale !== undefined) {
          adjustIdleLightSets(args[1], 'EveSpriteSet', item => {
            // The instanced sprite shader reads RGB directly from each light.
            for (let channel = 0; channel < 3; channel++) item.color[channel] *= idleLighting.spriteColorScale;
          });
        }
        // This stage now runs after the ship's normal initialization.
        if (name === 'SetupBoosters') {
          const hull = args[1];
          const boosters = hull.boosters;
          const glowScale = idleLighting?.boosterGlowColorScale;
          if (boosters?.glowColor && glowScale) {
            // Scale the glow at the nozzle.
            for (let channel = 0; channel < 3; channel++) boosters.glowColor[channel] *= glowScale[channel];
          }
          if (boosters && idleLighting?.boosterSpriteColors) {
            for (const [name, color] of Object.entries(idleLighting.boosterSpriteColors)) {
              boosters[name]?.set(color);
            }
          }
          if (boosters && idleLighting?.boosterHaloScale !== undefined) {
            boosters.haloScaleX *= idleLighting.boosterHaloScale;
            boosters.haloScaleY *= idleLighting.boosterHaloScale;
          }
          const symHaloScale = idleLighting?.boosterSymHaloScale ?? idleLighting?.boosterHaloScale;
          if (boosters && symHaloScale !== undefined) {
            boosters.symHaloScale *= symHaloScale;
          }
          if (boosters && idleLighting?.boosterGlowScale !== undefined) {
            boosters.glowScale *= idleLighting.boosterGlowScale;
          } else if (isShipPreview && boosters && Number.isFinite(boosters.glowScale)) {
            boosters.glowScale *= 1.2;
          }
          let plumeColors = idleLighting?.boosterPlumeColors;
          if (!plumeColors && isShipPreview && boosters?.effect && idleLighting?.showBoosterPlumes !== false) {
            const { Color0, Color1 } = boosters.effect.GetParameters();
            if (Color0?.length === 4 && Color1?.length === 4) {
              // Keep the emitter's color and dim the plume for the idle preview.
              plumeColors = {
                Color0: Array.from(Color0, (value, channel) => value * (channel === 3 ? 0.55 : 0.4)),
                Color1: Array.from(Color1, (value, channel) => value * (channel === 3 ? 0.55 : 0.4))
              };
            }
          }
          if (plumeColors) boosters?.effect?.SetParameters(plumeColors);
          hull.RebuildBoosterSet?.();
          if (typeof boosters?.GetRenderable === 'function') {
            const getBatches = boosters.GetBatches;
            boosters.GetBatches = function (...batchArgs) {
              // Draw the idle plume without the long flight trails.
              const renderable = this.GetRenderable();
              const { boostersVisible, trailsVisible } = renderable;
              renderable.boostersVisible = (idleLighting?.showBoosterPlumes ?? Boolean(plumeColors)) && boostersVisible;
              renderable.trailsVisible = false;
              try {
                return getBatches.apply(this, batchArgs);
              } finally {
                renderable.boostersVisible = boostersVisible;
                renderable.trailsVisible = trailsVisible;
              }
            };
          }
        }
      };
      if (name === 'SetupControllers' && prefetchControllers) {
        void prefetchHullControllers(factory, args).catch(() => {});
      }
      effects.push({ name, setup: run });
    };
  }
  factory.SetupMesh = async function (...args) {
    const buildMesh = async () => {
      let result;
      try {
        if (localLightShaders.size) {
          data.generic.GetShaderConfig = function (...configArgs) {
            const config = getShaderConfig.apply(this, configArgs);
            const path = localLightShaders.get(config.effectFilePath?.split('/').at(-1));
            if (path) config.effectFilePath = path;
            return config;
          };
        }
        result = await setupMesh.apply(this, args);
      } finally {
        if (localLightShaders.size) data.generic.GetShaderConfig = getShaderConfig;
      }
      const { dna: industrialDna, colorScales } = shipPreviewRules.upwellIndustrial;
      if (industrialDna.test(dna)) {
        for (const { name, effect } of args[1].mesh.opaqueAreas) {
          if (!name.startsWith('area_hull') || !effect) continue;
          const parameters = effect.GetParameters();
          const updates = {};
          for (const [parameter, scale] of Object.entries(colorScales)) {
            const color = parameters[parameter];
            if (color?.length !== 4) continue;
            const neutral = parameter.startsWith('Mtl2') ? (color[0] + color[1] + color[2]) / 3 * 1.38 : null;
            updates[parameter] = [...scale.map((factor, channel) => factor * (neutral ?? color[channel])), color[3]];
          }
          effect.SetParameters(updates);
        }
      }
      if (materialParameters || materialParametersByArea) {
        for (const { name, effect } of args[1].mesh.opaqueAreas) {
          const areaParameters = materialParametersByArea?.[name];
          if (areaParameters) effect.SetParameters({ ...materialParameters, ...areaParameters });
          else if (materialParameters) effect.SetParameters(materialParameters);
        }
      }
      if (fresnelScaleByArea) {
        const { mesh } = args[1];
        for (const { name, effect } of [...mesh.opaqueAreas, ...mesh.transparentAreas]) {
          const scale = fresnelScaleByArea[name];
          if (!scale || !effect) continue;
          for (const [parameter, color] of Object.entries(effect.GetParameters())) {
            if (!/^Mtl[1-4]FresnelColor$/.test(parameter) || color?.length !== 4) continue;
            effect.SetParameters({ [parameter]: [...scale.map((value, channel) => value * color[channel]), color[3]] });
          }
        }
      }
      return result;
    };
    const hull = args[2].hull;
    const areas = Object.keys(hull).filter(key => key.endsWith('Areas') && Array.isArray(hull[key]));
    const originalAreas = areas.map(key => [key, hull[key]]);
    // The primary shader list omits some transparent or secondary hull areas.
    const secondaryShaders = new Set();
    for (const [, entries] of originalAreas) {
      for (const { shader } of entries) {
        if (!/(?:^|\/)(quadglassv5|quadsailsv5|quaddetailv5)\.fx$/i.test(shader ?? '')) continue;
        const name = data.generic.GetShaderPath(shader, hull.isSkinned).split('/').at(-1).slice(0, -3).toLowerCase();
        if (!shaders.includes(name)) secondaryShaders.add(name);
      }
    }
    if (secondaryShaders.size) await loadPreparedHullShaders([...secondaryShaders]);
    for (const [key, entries] of originalAreas) {
      hull[key] = entries.filter(area => !/quadheatv5\.fx$/i.test(area.shader ?? ''));
    }
    try {
      if (originalAreas.some(([key, entries]) => hull[key].length !== entries.length)) {
        setupHeat = buildMesh;
      }
      return await buildMesh();
    } finally {
      for (const [key, entries] of originalAreas) hull[key] = entries;
    }
  };
  try {
    const ship = await scene.Fetch(dna, () => {}, true);
    if (decalTexturesByName) {
      // The factory can assign the same logo textures to multiple effects.
      const decals = ship.wrapped.decals.filter(decal =>
        decal.decalEffect && Object.hasOwn(decalTexturesByName, decal.name));
      await Promise.all(decals.map(({ name, decalEffect }) => {
        decalEffect.SetTextures(decalTexturesByName[name]);
        return tw2.Watch(decalEffect);
      }));
    }
    if (decalGlowByName) {
      for (const { name, decalEffect } of ship.wrapped.decals) {
        const glow = decalGlowByName[name];
        if (!glow || !decalEffect) continue;
        const parameters = decalEffect.GetParameters();
        const intensity = parameters.DecalIntensityData;
        if (intensity?.length === 4) decalEffect.SetParameters({
          DecalGlowColor: glow.color,
          DecalIntensityData: [intensity[0] * glow.intensityScale, ...Array.from(intensity).slice(1)]
        });
      }
    }
    if (inheritDecalSurfaceTextures) {
      const bindDecalSurfaces = () => {
        const { mesh, decals } = ship.wrapped;
        for (const decal of decals) {
          // These decals name a material area within the hull mesh.
          const surface = mesh.opaqueAreas.find(area => area.index === decal.meshIndex);
          if (!surface?.effect || !decal.decalEffect) continue;
          const surfaceTextures = surface.effect.GetTextures();
          const boundTextures = decal.decalEffect.GetTextures();
          const inherited = Object.fromEntries(Object.entries(boundTextures)
            .filter(([name, path]) => !path && surfaceTextures[name])
            .map(([name]) => [name, surfaceTextures[name]]));
          decal.decalEffect.SetTextures(inherited);
        }
      };
      bindDecalSurfaces();
      if (setupHeat) {
        const finishHeat = setupHeat;
        setupHeat = async () => {
          await finishHeat();
          bindDecalSurfaces();
        };
      }
    }
    performance.mark('ship-preview-hull-assets-ready');
    return { ship, effects, setupHeat };
  } finally {
    factory.SetupMesh = setupMesh;
    for (const [name, setup] of originalStages) factory[name] = setup;
  }
}

async function prefetchHullControllers(factory, args) {
  const { hull, faction } = args[2];
  const filter = args[4] ?? factory.BuildFilter.STANDALONE;
  const urls = new Set();
  for (const controller of hull.controllers ?? []) {
    if ((!controller.visibilityGroup || faction.HasVisibilityGroup(controller.visibilityGroup)) &&
        factory.PassesBuildFilter(controller, filter) &&
        !tw2.resMan.motherLode.Find(controller.path)?.IsGood()) {
      urls.add(tw2.GetURL(controller.path));
    }
  }
  for (const url of urls) {
    try {
      // Fill the HTTP cache without keeping a decoded controller or response buffer.
      const response = await fetch(url, { cache: 'force-cache', priority: 'low' });
      await response.body?.pipeTo(new WritableStream());
    } catch {
      // The regular sequential controller setup handles any load errors.
    }
  }
}

function adjustIdleLightSets(ship, type, adjust) {
  const LightSet = tw2.GetClass(type);
  for (const set of ship.attachments) {
    if (!(set instanceof LightSet)) continue;
    for (const item of set.items) adjust(item);
    set.UpdateValues();
  }
}

function createTenguAssembly(scene, dnaHandler, configuration) {
  const [hull] = configuration.dna.split(':');
  const defaults = configuration.fittingSubsystems;
  const StrategicCruiser = tny.GetClass('TnyStrategicCruiser');
  const offsets = new WeakMap();
  let bounds;
  const ship = new class extends StrategicCruiser {
    _UpdatePartTransform(part, world) {
      const offset = offsets.get(part);
      if (!offset) return super._UpdatePartTransform(part, world);
      const transform = new Float32Array(world ?? this.GetWorldTransform(new Float32Array(16)));
      for (let axis = 0; axis < 3; axis++) {
        transform[12 + axis] += transform[axis] * offset[0] + transform[4 + axis] * offset[1] + transform[8 + axis] * offset[2];
      }
      part.SetTransform(transform);
    }

    GetBoundingSphere(out = new Float32Array(4)) {
      if (!bounds) return null;
      const { center, radius } = bounds;
      const world = this.GetWorldTransform(new Float32Array(16));
      for (let axis = 0; axis < 3; axis++) {
        out[axis] = world[axis] * center[0] + world[4 + axis] * center[1] + world[8 + axis] * center[2] + world[12 + axis];
      }
      out[3] = radius;
      return out;
    }
  }();
  const cache = new Map();
  const variantFor = selection => typeof selection === 'string' && /^[0-3]{4}$/.test(selection)
    ? selection.replace(/0/g, (_, index) => defaults[index]) : defaults;

  async function load(variant, dna = configuration.dna) {
    const parts = [];
    const paint = dna.slice(dna.indexOf(':'));
    for (const [index, digit] of [...variant].entries()) {
      const partDna = `${hull}_s${index + 1}v${digit}${paint}`;
      if (!cache.has(partDna)) {
        // Fetch serially because CCPWGL2's factory is staged during each load.
        const part = await fetchShipHull(scene, dnaHandler, { dna: partDna });
        verifyShipParts([part], configuration.shaders);
        cache.set(partDna, part);
      }
      parts.push(cache.get(partDna));
    }
    return parts;
  }

  function apply(parts) {
    const models = parts.map(part => part.ship.wrapped);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const placements = [];
    const box = new Float32Array(6);
    let offset = [0, 0, 0];
    for (const model of models) {
      if (!model.mesh.geometryResource.GetBoundingBox(box)) throw new Error('A Tengu subsystem has no renderable bounds.');
      placements.push(offset);
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], box[axis] + offset[axis]);
        max[axis] = Math.max(max[axis], box[3 + axis] + offset[axis]);
      }
      // Carbon places each section at the previous section's next_subsystem locator.
      const next = model.locatorSets.find(set => set.name === 'next_subsystem')?.locators[0]?.position;
      if (next) offset = offset.map((value, axis) => value + next[axis]);
    }
    bounds = {
      center: min.map((value, axis) => (max[axis] + value) / 2),
      radius: Math.hypot(...max.map((value, axis) => value - min[axis])) / 2
    };
    models.forEach((model, index) => offsets.set(model, placements[index]));
    ship.SetParts(models);
  }

  return { ship, variantFor, load, apply };
}

function verifyShipParts(parts, shaders) {
  for (const { ship } of parts) {
    const mesh = ship.wrapped.mesh;
    const readyShaders = new Set(mesh?.opaqueAreas.filter(area => area.effect?.IsGood())
      .map(area => area.effect.effectRes?.path));
    if (!mesh?.geometryResource?.IsGood() || !shaders.every(name => readyShaders.has(hullShaderPath(name)))) {
      throw new Error('The client hull shader or geometry did not load.');
    }
  }
}

function releaseLargeTextureDownloads() {
  if (typeof ArrayBuffer.prototype.transfer !== 'function') return;
  // Only detach buffers that belong to a fresh download by this preview.
  const downloads = new WeakSet();
  const manager = tw2.resMan;
  const fetchRaw = manager.FetchRaw;
  manager.FetchRaw = function (url, type) {
    const pending = fetchRaw.call(this, url, type);
    if (type !== 'arraybuffer' || typeof url !== 'string' || !url.endsWith('.dds')) return pending;
    return pending.then(buffer => {
      if (buffer.byteLength >= 8 * 1024 * 1024) downloads.add(buffer);
      return buffer;
    });
  };

  const texture = tw2.GetClass('Tw2TextureRes').prototype;
  const prepare = texture.Prepare;
  texture.Prepare = function (buffer, ...args) {
    const result = prepare.call(this, buffer, ...args);
    // Volume textures can need their source again when the sampler changes.
    if (this.texture && !this._volumeSource && downloads.delete(buffer)) {
      buffer.transfer(0);
    }
    return result;
  };
}

async function initializeShipPreview(canvas = document.getElementById('ship')) {
  const resources = new URL('res/', location.href).href;
  const dnaHandler = new CCPWGL2.EveSOFDataHandler();
  let isPreviewVisible = true;
  let isPreviewCovered = false;
  let needsPresentation = true;
  const frame = window.frameElement;
  if (frame && !previewParams.has('desktop')) {
    const host = frame.ownerDocument;
    const observer = new host.defaultView.IntersectionObserver(([entry]) => {
      isPreviewVisible = entry.isIntersecting;
    });
    observer.observe(frame);
    const updateModalCoverage = () => {
      const modal = host.querySelector('dialog:modal');
      isPreviewCovered = Boolean(modal && !modal.contains(frame));
    };
    const onDialogToggle = event => {
      if (event.target.tagName === 'DIALOG') updateModalCoverage();
    };
    host.addEventListener('toggle', onDialogToggle, { capture: true, signal: previewLifetime.signal });
    updateModalCoverage();
    previewLifetime.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }
  performance.mark('ship-preview-engine-start');
  await tny.Initialize({
    canvas,
    camera: { canvas },
    render: delta => {
      // Skip drawing while obscured. The engine can keep preparing resources.
      if (!isPreviewVisible || isPreviewCovered) {
        needsPresentation = true;
        return;
      }
      // During a layout change the iframe can briefly have no drawing area.
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      if (solarScene) {
        renderSolarFrame?.(delta, needsPresentation);
        needsPresentation = false;
        return;
      }
      updateIdleShipPose?.();
      tny.Render(delta);
    },
    client: { render: false },
    paths: { res: resources, r: resources },
    dnaHandler: dnaHandler.handler,
    resMan: {
      maxConcurrentLoads: 16,
      maxPrepareTime: 0.02,
      geometryWorkerUrl: new URL('vendor/ccpwgl2_gr2.worker.js', location.href).href
    },
    device: {
      effectProfile: tw2.const.DeviceEffectProfile.DX11,
      shaderQuality: tw2.const.DeviceShaderQuality.MEDIUM
    }
  });
  releaseLargeTextureDownloads();
  tw2.SetBlackPathExtensionHandler('png', path => {
    const { authored, packaged } = shipPreviewRules.tetrimonPng;
    if (path === authored) return packaged;
    // Keep CCPWGL2's cube texture handling for other PNG references.
    return path.includes('_cube') ? path.replace('.png', '.qube') : path;
  });
  // Current client hulls include a faction visibility tag on their controllers.
  const hullController = tw2.GetClass('EveSOFDataHullController');
  hullController.blackReaders = {
    ...hullController.blackReaders,
    visibilityGroup: reader => reader.ReadStringU16()
  };
  // Read the client's curve enum so the shared Amarr smart-light set can load.
  const lightColor = tw2.GetClass('EveSmartLightAttributeModifierColor');
  lightColor.blackReaders = {
    ...lightColor.blackReaders,
    crossFadeCurve: reader => reader.ReadU32()
  };
  for (const type of ['Locator', 'EveLocatorSetItem']) {
    const locator = tw2.GetClass(type);
    const readLocator = locator.blackStruct;
    locator.blackStruct = function (reader) {
      const placement = readLocator.call(this, reader);
      // Current client effects can append a 32-bit field after the bone index.
      if (reader.length === 4) reader.ReadU32();
      return placement;
    };
  }
  performance.mark('ship-preview-engine-ready');
  // Keep the artwork sharp on scaled displays without rendering at full high-DPI cost.
  const circular = new URLSearchParams(location.search).get('circular') === '1';
  tw2.device.SetPixelRatio(circular ? 1 : Math.min(1.5, Math.max(1.25, window.devicePixelRatio || 1)));
  const scene = await tny.FetchScene({ background: [0, 0, 0, 1] });
  const space = scene.wrapped;
  // Use the fitting lighting independently of the moving background.
  space.useNebulaAsReflection = false;
  space.sunDiffuseColor.set([1.2, 1.2, 1.2, 1]);
  space.ambientColor.set([0.18, 0.18, 0.18, 1]);
  space.reflectionIntensity = 0.65;
  space.sunDirection.set([0.56, -0.65, -0.35]);
  let lightingReady;
  const loadLighting = () => lightingReady ??= Promise.allSettled([
    space.SetEnvMapReflection('res:/dx9/scene/fitting/fitting_cube_refl_10.dds', true),
    space.SetEnvMapDiffuse('res:/dx9/scene/fitting/fitting_cube.dds', true),
    space.SetEnvMapBlur('res:/dx9/scene/fitting/fitting_cube_blur.dds', true)
  ]).then(() => performance.mark('ship-preview-lighting-ready'));
  // A warm engine can wait for a visible hull before downloading the lighting textures.
  if (previewParams.get('warm') !== '1') void loadLighting();
  return { canvas, dnaHandler, scene, space, loadLighting };
}

function createCameraPan(canvas, camera) {
  const viewMatrix = new Float32Array(16);
  return (x, y) => {
    if (!canvas.clientHeight) return;
    camera.GetView(viewMatrix);
    const unitsPerPixel = 2 * camera.distance * Math.tan(camera.fov * Math.PI / 360) / canvas.clientHeight;
    const dx = x * unitsPerPixel;
    const dy = y * unitsPerPixel;
    camera.poi = camera.poi.map((value, axis) => value - dx * viewMatrix[axis * 4] + dy * viewMatrix[axis * 4 + 1]);
  };
}

function bindPreviewNavigation(canvas, camera, { resetView, panByPixels, zoom, pick, redraw }) {
  let drag;
  const resetButton = document.getElementById('reset-view');
  resetButton.hidden = false;
  resetButton.addEventListener('click', resetView);

  function rotate(dx, dy) {
    camera.rotationX += dx * 0.008;
    camera.rotationY = Math.max(-1.55, Math.min(1.55, camera.rotationY + dy * 0.008));
    redraw?.();
  }
  // Suppress the engine's compatibility mouse drag. It has its own speed and inertia.
  // The engine also listens for touchstart separately. Leave two-finger pinch to it.
  document.addEventListener('touchstart', event => {
    if (event.target === canvas && event.touches.length === 1) event.stopPropagation();
  }, { capture: true, signal: previewLifetime.signal });
  canvas.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
    event.preventDefault();
    canvas.setAttribute('data-pointer-focus', '');
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, pan: event.button === 2, moved: false };
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (pick && !drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.pan) panByPixels(dx, dy);
    else rotate(dx, dy);
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const click = !drag.pan && !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4;
    drag = undefined;
    if (click) pick?.(event);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  document.addEventListener('keydown', () => canvas.removeAttribute('data-pointer-focus'),
    { capture: true, signal: previewLifetime.signal });

  canvas.addEventListener('wheel', event => {
    canvas.setAttribute('data-pointer-focus', '');
    event.preventDefault();
    event.stopPropagation();
    const units = event.deltaMode === 1 ? event.deltaY * 16
      : event.deltaMode === 2 ? event.deltaY * canvas.clientHeight : event.deltaY;
    const steps = Math.max(-2, Math.min(2, units / 100));
    zoom(1.12 ** steps);
  }, { passive: false });
  // CCPWGL2 listens for legacy wheel events at window level.
  for (const type of ['mousewheel', 'DOMMouseScroll']) {
    canvas.addEventListener(type, event => event.stopPropagation());
  }

  canvas.addEventListener('keydown', event => {
    const movement = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (movement) {
      const [x, y] = movement;
      if (event.shiftKey) panByPixels(x * 40, y * 40);
      else rotate(x * 15, y * 15);
    } else if (event.key === 'Home') resetButton.click();
    else if (event.key === '+' || event.key === '=') zoom(1 / 1.12);
    else if (event.key === '-') zoom(1.12);
    else return;
    event.preventDefault();
  });
}

function schedulePreviewFrame(draw) {
  // A covered Electron frame can throttle animation callbacks while WebGL stays active.
  const frame = requestAnimationFrame(() => {
    clearTimeout(fallback);
    draw();
  });
  const fallback = setTimeout(() => {
    cancelAnimationFrame(frame);
    draw();
  }, 80);
}

function renderObjectIllustration(original, { name, illustration: { kind, color } }) {
  const canvas = original.cloneNode();
  original.replaceWith(canvas);
  document.title = `${name} 3D Example`;
  canvas.setAttribute('aria-label', `${name} 3D example. Drag or use arrow keys to rotate. Right-drag to pan. Scroll or use plus and minus to zoom.`);
  const context = canvas.getContext('2d');
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const brush = sprite.getContext('2d');
  const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, `rgb(${color.join(' ')} / 0.45)`);
  glow.addColorStop(0.55, `rgb(${color.join(' ')} / 0.14)`);
  glow.addColorStop(1, `rgb(${color.join(' ')} / 0)`);
  brush.fillStyle = glow;
  brush.fillRect(0, 0, 64, 64);

  let seed = 37;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const field = kind === 'belt' || kind === 'ice';
  const points = Array.from({ length: field ? 105 : 370 }, (_, index) => {
    const angle = random() * Math.PI * 2;
    const height = random() * 2 - 1;
    const spread = Math.sqrt(1 - height * height);
    const radius = Math.cbrt(random());
    if (field) {
      const orbit = 1.25 + random() * 0.48;
      return [orbit * Math.cos(angle), height * 0.31, orbit * Math.sin(angle), 0.022 + random() ** 4 * 0.11];
    }
    if (kind === 'comet' && index > 42) {
      const tail = random() ** 1.8;
      const width = 0.09 + tail * 0.72;
      return [0.68 - tail * 2.55, width * height, width * Math.cos(angle), 0.07 + tail * 0.16];
    }
    const scale = kind === 'comet' ? 0.28 : 1;
    return [scale * (radius * spread * Math.cos(angle) * 1.56) + (kind === 'comet' ? 0.68 : 0),
      scale * radius * height * 0.83, scale * radius * spread * Math.sin(angle), scale * (0.24 + random() * 0.28)];
  });

  const defaultCamera = { rotationX: kind === 'comet' ? 0.26 : 0.65, rotationY: 0.42 };
  const defaultDistance = 4.25;
  const camera = { ...defaultCamera };
  const project = ({ rotationX, rotationY }, distance) => {
    const cosX = Math.cos(rotationX);
    const sinX = Math.sin(rotationX);
    const cosY = Math.cos(rotationY);
    const sinY = Math.sin(rotationY);
    return points.map(([x, y, z, radius]) => {
      const lateral = x * cosX + z * sinX;
      const rear = z * cosX - x * sinX;
      const depth = rear * cosY + y * sinY;
      const scale = 1 / (distance - depth);
      return { x: lateral * scale, y: -(y * cosY - rear * sinY) * scale, depth, radius: radius * scale };
    });
  };
  const initial = project(defaultCamera, defaultDistance);
  const left = Math.min(...initial.map(point => point.x - point.radius));
  const right = Math.max(...initial.map(point => point.x + point.radius));
  const top = Math.min(...initial.map(point => point.y - point.radius));
  const bottom = Math.max(...initial.map(point => point.y + point.radius));
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  let distance, offsetX, offsetY, frame;
  const draw = () => {
    frame = undefined;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    const focal = 0.8 * Math.min(width / (right - left), height / (bottom - top));
    const projection = project(camera, distance).sort((a, b) => a.depth - b.depth);
    for (const point of projection) {
      const x = width / 2 + offsetX + (point.x - centerX) * focal;
      const y = height / 2 + offsetY + (point.y - centerY) * focal;
      const radius = point.radius * focal;
      const { depth } = point;
      if (!field) {
        context.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
        continue;
      }
      const shade = 0.82 + depth * 0.14;
      context.fillStyle = `rgb(${color.map(channel => Math.round(channel * shade)).join(' ')})`;
      context.beginPath();
      context.moveTo(x - radius * 0.94, y - radius * 0.18);
      context.lineTo(x - radius * 0.33, y - radius * 0.86);
      context.lineTo(x + radius * 0.71, y - radius * 0.42);
      context.lineTo(x + radius * 0.76, y + radius * 0.39);
      context.lineTo(x - radius * 0.1, y + radius * 0.72);
      context.closePath();
      context.fill();
    }
  };
  const update = () => { frame ??= requestAnimationFrame(draw); };
  const resetView = () => {
    Object.assign(camera, defaultCamera);
    distance = defaultDistance;
    offsetX = offsetY = 0;
    update();
  };
  const zoom = factor => { distance = Math.max(2.2, Math.min(12, distance * factor)); update(); };
  const panByPixels = (x, y) => { offsetX += x; offsetY += y; update(); };
  bindPreviewNavigation(canvas, camera, { resetView, zoom, panByPixels, redraw: update });
  const resizeObserver = new ResizeObserver(update);
  resizeObserver.observe(canvas);
  previewLifetime.signal.addEventListener('abort', () => {
    resizeObserver.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  }, { once: true });
  resetView();
  return new Promise(resolve => requestAnimationFrame(resolve));
}

async function loadPreviewConfiguration(shipId) {
  const response = await fetch(`config/${encodeURIComponent(shipId)}.json`);
  if (response.ok) return response.json();
  // A running browser host can serve updated assets before it knows the per-ship route.
  if (response.status === 404) {
    const catalogue = await fetch('ships.json');
    if (catalogue.ok) {
      const ships = await catalogue.json();
      if (Object.hasOwn(ships, shipId)) {
        const entry = ships[shipId];
        return entry.model ? { ...ships[entry.model], ...entry } : entry;
      }
    }
  }
  throw new Error(`Could not load 3D preview configuration for ${shipId}.`);
}

function hullBoundingCorners(ship) {
  const geometry = ship.GetGeometryResource?.();
  if (!geometry?.minBounds?.every(Number.isFinite) || !geometry.maxBounds?.every(Number.isFinite)) return [];
  const { minBounds: min, maxBounds: max } = geometry;
  if (min.some((value, axis) => value > max[axis]) || min.every((value, axis) => value === max[axis])) return [];
  const world = ship.GetWorldTransform(new Float32Array(16));
  return [min[0], max[0]].flatMap(x => [min[1], max[1]].flatMap(y => [min[2], max[2]].map(z => [
    x * world[0] + y * world[4] + z * world[8] + world[12],
    x * world[1] + y * world[5] + z * world[9] + world[13],
    x * world[2] + y * world[6] + z * world[10] + world[14]
  ])));
}

function hullFramingClearance(camera, corners, aspect) {
  const view = camera.GetView(new Float32Array(16));
  const projection = camera.GetProjection(new Float32Array(16), aspect);
  // Leave a little space around the hull after applying the ship's authored pan.
  const horizontal = Math.abs(projection[0]) / 0.94;
  const vertical = Math.abs(projection[5]) / 0.94;
  let clearance = 0;
  for (const [x, y, z] of corners) {
    const viewX = x * view[0] + y * view[4] + z * view[8] + view[12];
    const viewY = x * view[1] + y * view[5] + z * view[9] + view[13];
    const depth = -(x * view[2] + y * view[6] + z * view[10] + view[14]);
    clearance = Math.max(clearance, Math.max(Math.abs(viewX) * horizontal,
      Math.abs(viewY) * vertical, camera.GetNearPlane()) - depth);
  }
  return clearance;
}

async function startShipPreview(shipId, base, fitting, subsystems, skinId) {
  const circular = fitting || new URLSearchParams(location.search).get('circular') === '1';
  const { canvas, dnaHandler, scene, space, loadLighting } = await engineReady;
  previewLifetime.signal.throwIfAborted();
  const lightingReady = loadLighting();
  if (base.idleLighting?.localLightBrightness !== undefined) {
    tw2.localLightBrightness = base.idleLighting.localLightBrightness;
  }
  const skinDna = !fitting && skinId ? await readShipSkin(shipId, base, skinId) : null;
  const configuration = skinDna ? shipSkinConfiguration(base, skinDna) : base;
  let renderedDna = configuration.dna;
  document.title = `${configuration.name} 3D View`;
  canvas.setAttribute('aria-label', `${configuration.name} 3D model. Drag or use arrow keys to rotate. Right-drag to pan. Scroll or use plus and minus to zoom.`);
  const assembly = fitting && configuration.fittingSubsystems
    ? createTenguAssembly(scene, dnaHandler, configuration) : null;
  const variant = assembly?.variantFor(subsystems);
  if (!assembly && configuration.geometry) prepareHullGeometry(configuration.geometry);
  if (!skinDna) {
    for (const texture of configuration.preloadTextures ?? []) tw2.GetResource(texture);
  }
  // Load the translated hull shader alongside the ship data.
  const shaderReady = loadPreparedHullShaders(configuration.shaders).then(() => {
    for (const name of configuration.shaders) tw2.GetResource(hullShaderPath(name));
  });
  const loadHull = async () => {
    if (configuration.planet || configuration.sceneObject) return [];
    if (assembly) {
      await shaderReady;
      return assembly.load(variant);
    }
    const [data] = await Promise.all([dnaHandler.Handle(configuration.dna), shaderReady]);
    return [await fetchShipHull(scene, dnaHandler, configuration, data)];
  };
  const loadSceneObject = () => {
    if (configuration.planet) {
      return scene.FetchPlanet({ name: configuration.name, ...configuration.planet }, () => {}, true);
    }
    if (configuration.sceneObject) return scene.Fetch(configuration.sceneObject, () => {}, true);
    return null;
  };
  const [parts, sceneObject] = await Promise.all([loadHull(), loadSceneObject(), lightingReady, shaderReady]);
  previewLifetime.signal.throwIfAborted();
  if (assembly) assembly.apply(parts);
  else if (!sceneObject) verifyShipParts(parts, configuration.shaders);
  let ship = sceneObject ?? assembly?.ship ?? parts[0].ship;
  if (configuration.planet) scene.treatPlanetsAsObjects = true;
  scene.AddObject(ship);
  ship.SetRotationFromEulerDegreeValues(-1.4, 0, 0).UpdateValues();
  const framing = createPreviewFraming({
    canvas, space, ship, fitting, circular, objectPreview: shipId.startsWith('object-'),
    fittingFrame: configuration.fittingFraming, pageFrame: configuration.framing,
    planetResource: configuration.planet?.resPath
  });
  updateIdleShipPose = framing.updateIdlePose;

  const replaceHull = (nextShip, nextDna) => {
    const sameSilhouette = shipPreviewRules.avalanche.sharesSilhouette(shipId, circular, base.dna, renderedDna, nextDna);
    const previousShip = ship;
    scene.AddObject(nextShip);
    scene.RemoveObject(previousShip);
    ship = nextShip;
    renderedDna = nextDna;
    releaseUnusedHullTextures(scene, previousShip);
    framing.changeHull(nextShip, { sameSilhouette, settleMs: configuration.skinFramingSettleMs });
  };
  return { ship, parts, assembly, variant, framing, replaceHull, configuration: base, dnaHandler, scene, space };
}

function createPreviewFraming({ canvas, space, ship: initialShip, fitting, circular, objectPreview,
  fittingFrame, pageFrame, planetResource }) {
  let ship = initialShip;
  const camera = tny.GetCamera();
  const frameStarDisc = planetResource?.includes('/sun/');
  const frameLavaDisc = planetResource?.includes('/tg_kspace/lava_');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const idleStartedAt = performance.now();
  let idlePoseIsNeutral = true;
  const setIdlePose = (neutral = false) => {
    neutral ||= reducedMotion.matches || Boolean(pendingFraming);
    if (neutral && idlePoseIsNeutral) return;
    idlePoseIsNeutral = neutral;
    const phase = (performance.now() - idleStartedAt) / 1800;
    const drift = neutral ? 0 : 1;
    ship.SetRotationFromEulerDegreeValues(
      -1.4 + drift * 0.38 * Math.sin(phase),
      drift * 0.55 * Math.sin(phase * 0.8),
      drift * 0.30 * Math.sin(phase * 1.15)
    ).UpdateValues();
  };
  const updateIdlePose = objectPreview ? undefined : setIdlePose;
  const referenceAspect = fitting ? fittingFrame?.referenceAspect : pageFrame?.referenceAspect;
  let framing = camera.FitToScreen(ship, { margin: 1.15, aspect: referenceAspect });
  if (!framing) throw new Error('The ship has no renderable bounds.');
  let hullCenter = camera.poi.slice();
  const initialFov = camera.fov;
  let hullCorners = hullBoundingCorners(ship);

  const panByPixels = createCameraPan(canvas, camera);
  let viewAdjusted = false;
  let defaultPose;
  const resetView = () => {
    const { distanceScale = 0.563, offsetX = -0.05, offsetY = -0.03 } = fitting
      ? { distanceScale: 0.98, offsetX: 0, offsetY: 0, ...fittingFrame }
      : pageFrame || {};
    const aspect = canvas.clientWidth / canvas.clientHeight;
    const framingScale = referenceAspect && aspect > 0 ? Math.max(1, referenceAspect / aspect) : 1;
    camera.wrapped.ResetMotion();
    camera.poi = hullCenter;
    camera.fov = initialFov;
    camera.distance = framing.distance * distanceScale * framingScale;
    camera.rotationX = fitting ? fittingFrame?.rotationX ?? 0.95 : 0.95;
    camera.rotationY = fitting ? fittingFrame?.rotationY ?? 0.58 : 0.58;
    camera.Update(0);
    const framingWidth = referenceAspect ? canvas.clientHeight * referenceAspect : canvas.clientWidth;
    panByPixels(framingWidth * offsetX / framingScale, canvas.clientHeight * offsetY / framingScale);
    if (Number.isFinite(aspect) && aspect > 0) {
      camera.Update(0);
      const clearance = hullCorners.length ? hullFramingClearance(camera, hullCorners, aspect)
        : Math.max(0, framing.distance * Math.max(1, framing.aspect / aspect) - camera.distance);
      if (clearance > 0) {
        camera.distance += clearance;
        camera.Update(0);
      }
      if (previewParams.has('audit')) {
        const remaining = hullFramingClearance(camera, hullCorners, aspect);
        performance.mark('ship-preview-framing', { detail: { aspect, corners: hullCorners.length, clearance, remaining } });
      }
    }
    viewAdjusted = false;
  };
  const cameraPose = () => ({
    poi: camera.poi.slice(), distance: camera.distance,
    rotationX: camera.rotationX, rotationY: camera.rotationY, fov: camera.fov
  });
  const restorePose = pose => {
    Object.assign(camera, pose);
    camera.Update(0);
  };
  const startingViewSlope = Math.tan(initialFov * Math.PI / 360);
  const zoom = factor => {
    // Narrow the field of view past the orbit limit so close-ups stay outside the hull.
    const viewSlope = Math.tan(camera.fov * Math.PI / 360);
    const minimumOrbitDistance = framing.radius * 1.3;
    const zoomDistance = Math.max(minimumOrbitDistance / 4, Math.min(
      framing.distance * 4, camera.distance * viewSlope / startingViewSlope * factor
    ));
    camera.distance = Math.max(minimumOrbitDistance, zoomDistance);
    camera.fov = Math.atan(startingViewSlope * zoomDistance / camera.distance) * 360 / Math.PI;
  };
  let maskCanvas;
  let maskContext;
  const withHullMask = (resolution, render) => {
    const { gl } = tw2.device;
    if (previewLifetime.signal.aborted || !canvas.clientWidth || !canvas.clientHeight || !gl || gl.isContextLost()) return null;
    // Mask rendering suspends engine updates, including its normal canvas resize.
    tw2.device.Resize();
    if (!gl.drawingBufferWidth || !gl.drawingBufferHeight) return null;
    const { clearColor, colorMask, update } = tny.options;
    const backgroundEffect = space.backgroundEffect;
    const localLightBrightness = tw2.localLightBrightness;
    const effectsToHide = [
      'boosters', 'effectChildren', 'hazeSets', 'lineSets', 'overlayEffects',
      'planeSets', 'spotlightSets', 'spriteLineSets', 'spriteSets'
    ];
    const { mesh, visible } = ship.wrapped ?? {};
    const visibility = visible ? effectsToHide.map(key => [key, visible[key]]) : [];
    const decalGlow = [];
    for (const { decalEffect } of ship.wrapped?.decals ?? []) {
      if (!decalEffect?.GetTextures()?.DecalGlowMap) continue;
      const color = decalEffect.GetParameters().DecalGlowColor;
      if (color?.length === 4) decalGlow.push([decalEffect, Array.from(color)]);
    }
    const { additiveAreas, distortionAreas } = mesh ?? {};
    // The CPU-backed mask is reused only while this preview is open.
    const snapshot = maskCanvas ??= document.createElement('canvas');
    const scale = resolution / Math.max(canvas.width, canvas.height);
    const width = Math.max(1, Math.round(canvas.width * scale));
    const height = Math.max(1, Math.round(canvas.height * scale));
    if (snapshot.width !== width) snapshot.width = width;
    if (snapshot.height !== height) snapshot.height = height;
    const context = maskContext ??= snapshot.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    try {
      updateIdlePose?.(true);
      tny.options.update = false;
      tny.options.clearColor = [0, 0, 0, 0];
      // The normal render makes the canvas opaque after drawing the scene.
      tny.options.colorMask = [0, 0, 0, 0];
      space.backgroundEffect = null;
      tw2.localLightBrightness = 0;
      for (const [key] of visibility) visible[key] = false;
      for (const [effect] of decalGlow) effect.SetParameters({ DecalGlowColor: [0, 0, 0, 0] });
      // Distortion samples the scene color and can write opaque black into transparent gaps.
      if (mesh) {
        mesh.additiveAreas = [];
        mesh.distortionAreas = [];
      }
      return render(snapshot, context);
    } finally {
      space.backgroundEffect = backgroundEffect;
      tw2.localLightBrightness = localLightBrightness;
      for (const [key, value] of visibility) visible[key] = value;
      for (const [effect, color] of decalGlow) effect.SetParameters({ DecalGlowColor: color });
      if (mesh) {
        mesh.additiveAreas = additiveAreas;
        mesh.distortionAreas = distortionAreas;
      }
      tny.options.clearColor = clearColor;
      tny.options.colorMask = colorMask;
      tny.options.update = update;
      updateIdlePose?.();
    }
  };
  const renderHullMask = (snapshot, context) => {
    // Synchronize the camera and new hull transforms without advancing animation.
    tny.Update(0);
    tny.Render(0);
    context.clearRect(0, 0, snapshot.width, snapshot.height);
    context.drawImage(canvas, 0, 0, snapshot.width, snapshot.height);
    return readShipMaskBounds(snapshot, context, frameStarDisc ? 0.72 : frameLavaDisc ? 0.24 : 0);
  };
  // Ship View reserves space for the two overlays while the sky fills the whole canvas.
  let centerX = 0.5;
  let availableWidth = 1;
  const silhouetteFraming = ({ width, height, left, right, top, bottom, radialReach }) => ({
    widthFill: (right - left + 1) / width,
    heightFill: (bottom - top + 1) / height,
    horizontalReach: Math.max(1 - 2 * left / width, 2 * (right + 1) / width - 1),
    verticalReach: Math.max(1 - 2 * top / height, 2 * (bottom + 1) / height - 1),
    radialReach
  });
  const TARGET_HULL_FILL = 0.80;
  // Structures shown in the killmail ring use the same circular clearance as ships.
  const MAX_HULL_REACH = objectPreview && !circular ? 0.91 : 0.94;
  const scaleTolerance = (fitting ? fittingFrame?.scaleTolerance : undefined) ?? (objectPreview && circular ? 0.025 : 0.035);
  const framingScale = (fill, reach) => Math.min(TARGET_HULL_FILL / fill, MAX_HULL_REACH / reach);
  const canvasAspect = () => canvas.clientWidth / canvas.clientHeight;
  // At the same aspect ratio, both ring clearance and page overlays can change.
  const framingSize = () => circular
    ? Math.round(Math.max(canvas.clientWidth, canvas.clientHeight) * devicePixelRatio)
    : availableWidth < 1 ? canvas.clientWidth : 0;
  let calibratedFrame;
  const calibratedAspects = new Map();
  let pendingFraming;
  let silhouetteReadyAt = 0;
  const applyDefaultPose = pose => {
    camera.wrapped.ResetMotion();
    restorePose(pose);
    defaultPose = pose;
    viewAdjusted = false;
  };
  const measurePageFraming = (request, pass = 0, previousSample) => {
    const { aspect, size } = request;
    if (pendingFraming !== request) return;
    if (viewAdjusted) {
      pendingFraming = undefined;
      return;
    }
    if (canvasAspect() !== aspect || framingSize() !== size) {
      framePageHull();
      return;
    }
    const settleTime = silhouetteReadyAt - performance.now();
    if (settleTime > 0) {
      setTimeout(() => measurePageFraming(request, pass, previousSample), settleTime);
      return;
    }
    const retry = (nextPass, sample) => schedulePreviewFrame(() => measurePageFraming(request, nextPass, sample));
    try {
      const bounds = withHullMask(objectPreview ? 360 : 240, renderHullMask);
      if (!bounds || bounds.visiblePixels < 16) {
        if (++request.emptySamples <= 16) setTimeout(() => retry(pass), 70);
        else pendingFraming = undefined;
        return;
      }
      const silhouette = silhouetteFraming(bounds);
      const fill = Math.max(silhouette.widthFill / availableWidth, silhouette.heightFill);
      const reach = circular ? silhouette.radialReach : Math.max(silhouette.horizontalReach, silhouette.verticalReach);
      const scale = framingScale(fill, reach);
      if (!previousSample || (pass < 8 && (
        Math.abs(previousSample.fill - fill) > 0.025 || Math.abs(previousSample.reach - reach) > 0.025
      ))) {
        retry(previousSample ? pass + 1 : pass, { fill, reach });
        return;
      }
      const needsScaleAdjustment = Math.abs(scale - 1) > scaleTolerance || reach > MAX_HULL_REACH + 0.02;
      const canImproveCenter = scale * fill < 0.77 && reach > fill + 0.10 && request.centeringPasses < 2;
      const horizontalError = centerX - (bounds.left + bounds.right + 1) / (2 * bounds.width);
      const alignToPanels = availableWidth < 1 && !needsScaleAdjustment &&
        Math.abs(horizontalError) > 0.006 && request.centeringPasses < 3;
      const shouldCenter = alignToPanels || (canImproveCenter && (needsScaleAdjustment || objectPreview || (circular && !fitting)));
      if (pass < 10 && (needsScaleAdjustment || shouldCenter)) {
        // Center a lopsided silhouette before zooming further, then measure the result.
        if (shouldCenter) {
          request.centeringPasses++;
          const { height, top, bottom } = bounds;
          const verticalError = (0.5 - (top + bottom + 1) / (2 * height)) * 0.6;
          panByPixels(horizontalError * canvas.clientWidth * (alignToPanels ? 0.9 : 0.6), verticalError * canvas.clientHeight);
        } else {
          const slope = Math.tan(camera.fov * Math.PI / 360);
          camera.fov = Math.atan(slope / (reach >= 0.99 ? Math.min(scale, 0.88) : scale)) * 360 / Math.PI;
        }
        camera.Update(0);
        defaultPose = cameraPose();
        retry(pass + 1);
        return;
      }
      if (reach < 0.98) {
        defaultPose = cameraPose();
        calibratedFrame = { aspect, size, pose: defaultPose, silhouette };
        calibratedAspects.set(aspect, calibratedFrame);
        if (calibratedAspects.size > 4) {
          calibratedAspects.delete(calibratedAspects.keys().next().value);
        }
      } else {
        resetView();
        defaultPose = cameraPose();
      }
      if (previewParams.has('audit')) {
        performance.mark('ship-preview-framing-fill', { detail: { fill, reach } });
      }
    } catch (error) {
      console.warn('Ship silhouette could not be measured', error);
    }
    pendingFraming = undefined;
  };
  const framePageHull = (verify = false, { deferSample = false } = {}) => {
    const aspect = canvasAspect();
    const size = framingSize();
    if (Number.isFinite(aspect) && aspect > 0) {
      if (pendingFraming?.aspect === aspect && pendingFraming.size === size && !viewAdjusted) return;
      const cached = calibratedAspects.get(aspect);
      if (cached) {
        pendingFraming = undefined;
        calibratedFrame = cached;
        applyDefaultPose(cached.pose);
        if (!verify && cached.size === size) return;
      } else if (calibratedFrame) {
        const { pose, aspect: previousAspect, silhouette } = calibratedFrame;
        const widthRatio = previousAspect / aspect;
        const scale = framingScale(Math.max(silhouette.widthFill * widthRatio / availableWidth, silhouette.heightFill),
          circular ? silhouette.radialReach * Math.max(1, widthRatio)
            : Math.max(silhouette.horizontalReach * widthRatio, silhouette.verticalReach));
        const slope = Math.tan(pose.fov * Math.PI / 360);
        const fov = Math.atan(slope / scale) * 360 / Math.PI;
        applyDefaultPose({ ...pose, fov });
      } else {
        resetView();
        defaultPose = cameraPose();
      }
      const request = { aspect, size, centeringPasses: 0, emptySamples: 0 };
      pendingFraming = request;
      if (deferSample) schedulePreviewFrame(() => measurePageFraming(request));
      else measurePageFraming(request);
      return;
    }
    pendingFraming = undefined;
    resetView();
    defaultPose = cameraPose();
  };
  tny.options.render = true;
  // The bounds-based pose is ready now. Refine it with the silhouette after the first draw.
  framePageHull(false, { deferSample: true });
  bindPreviewNavigation(canvas, camera, { resetView: () => framePageHull(objectPreview), panByPixels, zoom });
  if (fitting) {
    document.getElementById('reset-view').hidden = true;
    window.addEventListener('message', event => {
      if (event.source === parent && (event.origin === location.origin || event.origin === 'null') &&
          event.data?.type === 'ship-preview-reset') framePageHull();
    }, { signal: previewLifetime.signal });
  }
  const markAdjusted = () => { viewAdjusted = true; };
  for (const event of ['pointerdown', 'wheel', 'keydown']) canvas.addEventListener(event, markAdjusted, { capture: true });
  const resizeObserver = new ResizeObserver(() => {
    if (!viewAdjusted && canvas.clientWidth && canvas.clientHeight) framePageHull();
  });
  resizeObserver.observe(canvas);
  previewLifetime.signal.addEventListener('abort', () => {
    resizeObserver.disconnect();
    pendingFraming = undefined;
    if (maskCanvas) maskCanvas.width = maskCanvas.height = 0;
    maskCanvas = maskContext = undefined;
  }, { once: true });

  const captureSnapshot = () => {
    // Fold any current drag or zoom into the live pose before restoring the initial view.
    camera.CommitMotion();
    const pose = cameraPose();
    let rendered = false;
    try {
      return withHullMask(480, (snapshot, context) => {
        rendered = true;
        const distances = frameStarDisc ? [1.42, 1.62, 1.85] : [1, 1.12, 1.26, 1.42, 1.62, 1.85];
        for (const distanceScale of distances) {
          restorePose({ ...defaultPose, distance: defaultPose.distance * distanceScale });
          let bounds = renderHullMask(snapshot, context);
          if (frameStarDisc || (frameLavaDisc && previewParams.has('objectSnapshot'))) {
            // Glowing shaders can write black as opaque. Preserve the glow as coverage
            // and give it room to fade before the edge of the thumbnail.
            const pixels = context.getImageData(0, 0, snapshot.width, snapshot.height);
            const { data, width, height } = pixels;
            const centerX = (bounds.left + bounds.right) / 2;
            const centerY = (bounds.top + bounds.bottom) / 2;
            const limit = Math.min(centerX, centerY, width - 1 - centerX, height - 1 - centerY) - 10;
            const fadeStart = limit * 0.55;
            const corners = [0, (width - 1) * 4, (height - 1) * width * 4, (width * height - 1) * 4];
            const background = Math.max(...corners.map(i => Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255));
            for (let y = 0; y < height; y++) {
              for (let x = 0; x < width; x++) {
                const i = (y * width + x) * 4;
                const intensity = Math.max(data[i], data[i + 1], data[i + 2]);
                const radius = Math.hypot(x - centerX, y - centerY);
                const fade = Math.max(0, Math.min(1, (limit - radius) / (limit - fadeStart)));
                const opaqueIntensity = data[i + 3] * intensity / 255;
                const coverage = Math.max(0, opaqueIntensity - background - 4) / Math.max(1, 251 - background);
                data[i + 3] = Math.round(255 * coverage * fade * fade * (3 - 2 * fade));
                if (!data[i + 3]) continue;
                for (let channel = 0; channel < 3; channel++) {
                  data[i + channel] = Math.round(data[i + channel] * 255 / intensity);
                }
              }
            }
            context.putImageData(pixels, 0, 0);
            bounds = readShipMaskBounds(snapshot, context);
          }
          const image = cropShipSnapshot(snapshot, bounds);
          if (image) return image;
        }
        return null;
      });
    } finally {
      restorePose(pose);
      if (rendered) tny.Render(0);
    }
  };
  const reframe = (boundsChanged = false) => {
    calibratedAspects.clear();
    pendingFraming = undefined;
    if (boundsChanged) {
      hullCorners = hullBoundingCorners(ship);
      const pose = viewAdjusted ? cameraPose() : null;
      const previousCenter = hullCenter;
      framing = camera.FitToScreen(ship, { margin: 1.15, aspect: referenceAspect }) ?? framing;
      hullCenter = camera.poi.slice();
      if (pose) {
        pose.poi = pose.poi.map((value, axis) => value + hullCenter[axis] - previousCenter[axis]);
        restorePose(pose);
      }
      calibratedFrame = undefined;
    }
    if (!viewAdjusted) framePageHull();
  };
  if (!fitting && !objectPreview && !circular && parent !== window) {
    window.addEventListener('message', event => {
      if (event.source !== parent || (event.origin !== location.origin && event.origin !== 'null') ||
          event.data?.type !== 'ship-preview-layout') return;
      const { left, right } = event.data;
      const width = canvas.clientWidth;
      if (!width || !(left >= 0 && left < width && right >= 0 && right < width)) return;
      centerX = 0.5 + (left - right) / (2 * width);
      // Leave a usable model even when the two columns nearly meet.
      availableWidth = Math.max(0.25, 1 - (left + right) / width);
      if (!viewAdjusted) framePageHull();
    }, { signal: previewLifetime.signal });
    parent.postMessage('ship-preview-layout', '*');
  }
  const changeHull = (nextShip, { sameSilhouette, settleMs }) => {
    const boundsChanged = ship.GetGeometryResource() !== nextShip.GetGeometryResource();
    const reuseCalibration = sameSilhouette && !settleMs && !boundsChanged && !viewAdjusted && !pendingFraming &&
      calibratedFrame?.aspect === canvasAspect() &&
      calibratedFrame.size === framingSize();
    ship = nextShip;
    idlePoseIsNeutral = true;
    if (reuseCalibration) {
      calibratedAspects.clear();
      calibratedAspects.set(calibratedFrame.aspect, calibratedFrame);
      return;
    }
    if (settleMs) {
      silhouetteReadyAt = performance.now() + settleMs;
    }
    reframe(boundsChanged);
  };
  return { captureSnapshot, changeHull, reframe, updateIdlePose };
}

function readShipMaskBounds(snapshot, context, discBrightness = 0) {
  const { width, height } = snapshot;
  const { data } = context.getImageData(0, 0, width, height);
  // Glowing celestial shaders can fill the whole canvas with alpha.
  let discThreshold = 0;
  if (discBrightness) {
    let peak = 0;
    for (let pixel = 0; pixel < data.length; pixel += 4) {
      peak = Math.max(peak, data[pixel] + data[pixel + 1] + data[pixel + 2]);
    }
    discThreshold = peak * discBrightness;
  }
  let left = width, right = -1, top = height, bottom = -1;
  let visiblePixels = 0, radialReachSquared = 0;
  for (let y = 0; y < height; y++) {
    const dy = (2 * y + 1) / height - 1;
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4;
      if (!data[pixel + 3]) continue;
      if (discThreshold && data[pixel] + data[pixel + 1] + data[pixel + 2] < discThreshold) continue;
      const dx = (2 * x + 1) / width - 1;
      radialReachSquared = Math.max(radialReachSquared, dx * dx + dy * dy);
      if (data[pixel + 3] >= 128 && Math.max(data[pixel], data[pixel + 1], data[pixel + 2]) >= 8) {
        visiblePixels++;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return { width, height, left, right, top, bottom, visiblePixels, radialReach: Math.sqrt(radialReachSquared) };
}

function cropShipSnapshot(snapshot, bounds) {
  const { width, height, left, right, top, bottom, visiblePixels } = bounds;
  const padding = 8;
  if (previewParams.has('audit')) {
    performance.mark('ship-preview-snapshot-bounds', { detail: { width, height, left, right, top, bottom, visiblePixels } });
  }
  // A blank render can still write alpha. Require some visible hull color inside a transparent margin.
  if (visiblePixels < 16 || right <= left || bottom <= top ||
      Math.min(left, top, width - 1 - right, height - 1 - bottom) < padding) return null;
  const crop = document.createElement('canvas');
  crop.width = right - left + 1 + 2 * padding;
  crop.height = bottom - top + 1 + 2 * padding;
  crop.getContext('2d').drawImage(snapshot, padding - left, padding - top);
  return crop.toDataURL('image/webp', 0.87);
}

const previewNebulae = {
  blue: 'res:/dx9/scene/fitting/fitting_cube.dds',
  amarr: 'res:/dx9/scene/universe/a05_cube_lowdetail.dds',
  caldari: 'res:/dx9/scene/universe/c05_cube_lowdetail.dds',
  gallente: 'res:/dx9/scene/universe/g04_cube_lowdetail.dds',
  minmatar: 'res:/dx9/scene/universe/m01_cube_lowdetail.dds'
};

async function fetchNebulaEffect(nebula, sky) {
  const [texture, { backgroundEffect: effect }] = await Promise.all([tw2.Fetch(nebula), sky]);
  if (!texture?.IsGood()) throw new Error('The nebula texture did not load.');
  if (!effect) throw new Error('The nebula effect is missing.');
  return effect;
}

async function loadPreviewSky(space, initialBackground, fitting, defaultBackground, { onBackgroundReady, rememberOnSelection = false } = {}) {
  const { signal } = previewLifetime;
  if (signal.aborted) return;
  const defaultChoice = Object.hasOwn(previewNebulae, defaultBackground) ? defaultBackground : 'blue';
  const controls = document.getElementById('preview-background');
  const select = document.getElementById('background-select');
  const status = document.getElementById('background-status');
  const fittingSky = tw2.Fetch('res:/dx9/scene/fitting/fitting.black');
  let activeBackground;
  let backgroundEffect;
  let latestRequest = 0;

  const showBackground = async (choice, remember = false) => {
    const request = ++latestRequest;
    if (remember && rememberOnSelection) parent.postMessage({ type: 'ship-preview-background', choice }, '*');
    status.textContent = '';
    try {
      if (choice !== activeBackground) {
        status.textContent = 'Loading background…';
        const nebula = previewNebulae[choice];
        const effect = await fetchNebulaEffect(nebula, fittingSky);
        if (signal.aborted || request !== latestRequest) return;
        effect.SetTextures({ NebulaMap: nebula });
        if (!backgroundEffect) {
          await tw2.Watch(effect);
          if (signal.aborted || request !== latestRequest) return;
          if (!effect.IsGood()) throw new Error('The nebula effect did not load.');
          backgroundEffect = effect;
          space.backgroundEffect = effect;
          space.backgroundRenderingEnabled = true;
        }
        activeBackground = choice;
        onBackgroundReady?.();
        status.textContent = '';
      }
      if (remember && !rememberOnSelection) parent.postMessage({ type: 'ship-preview-background', choice }, '*');
    } catch (error) {
      if (signal.aborted || request !== latestRequest) return;
      select.value = activeBackground ?? choice;
      status.textContent = 'Background unavailable.';
      console.warn('Ship preview background did not load', error);
    }
  };

  controls.hidden = fitting;
  if (!fitting) document.getElementById('reset-view').addEventListener('click', () => {
    select.value = defaultChoice;
    void showBackground(defaultChoice, true);
  }, { signal });
  select.addEventListener('change', () => void showBackground(select.value, true), { signal });
  select.value = Object.hasOwn(previewNebulae, initialBackground) ? initialBackground : defaultChoice;
  await showBackground(select.value);
}

async function finishShipEffects(parts, name, waitForHeat = false, skipDelay) {
  const pending = parts.filter(part => !part.effectsStarted);
  const heated = [];
  for (const part of pending) {
    part.effectsStarted = true;
    for (const effect of part.effects) {
      try {
        await effect.setup();
      } catch (error) {
        console.warn(`${name} ${effect.name} did not finish loading`, error);
      }
    }
    if (part.setupHeat) heated.push(part.setupHeat);
  }
  if (waitForHeat && heated.length && !skipDelay?.aborted) {
    // Keep the slower precompilation off the first interactive frames.
    await new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer);
        skipDelay?.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, 600);
      skipDelay?.addEventListener('abort', finish, { once: true });
    });
  }
  for (const setup of heated) {
    try {
      await setup();
    } catch (error) {
      console.warn(`${name} exhaust materials did not finish loading`, error);
    }
  }
}

function watchTenguSubsystems(assembly, variant, scene, effectsReady, shipId, configuration, reframe) {
  let current = variant;
  let requested = current;
  let activeSkin = '';
  let requestedSkin = '';
  let reportSkin = false;
  let swapping = false;
  const status = document.getElementById('subsystem-status');
  window.addEventListener('message', async event => {
    if (event.source !== parent || (event.origin !== location.origin && event.origin !== 'null')) return;
    if (event.data?.type === 'ship-preview-tengu-subsystems' && /^[0-3]{4}$/.test(event.data.subsystems)) {
      requested = assembly.variantFor(event.data.subsystems);
    } else if (event.data?.type === 'ship-preview-skin' && typeof event.data.skinId === 'string' && /^\d*$/.test(event.data.skinId)) {
      requestedSkin = event.data.skinId;
      reportSkin = true;
    } else return;
    status.hidden = true;
    if (swapping) return;
    swapping = true;
    const stopResourcePump = startDesktopResourcePump();
    try {
      await effectsReady;
      while (requested !== current || requestedSkin !== activeSkin || reportSkin) {
        const next = requested;
        const nextSkin = requestedSkin;
        try {
          if (next !== current || nextSkin !== activeSkin) {
            const dna = nextSkin ? await readShipSkin(shipId, configuration, nextSkin) : configuration.dna;
            const parts = await assembly.load(next, dna);
            await finishShipEffects(parts, configuration.name);
            if (requested !== next || requestedSkin !== nextSkin) continue;
            assembly.apply(parts);
            scene.Rebuild();
            reframe(next !== current);
          }
          current = next;
          activeSkin = nextSkin;
          if (reportSkin) parent.postMessage({ type: 'ship-preview-skin-result', skinId: nextSkin, activeSkinId: activeSkin, ok: true }, '*');
        } catch (error) {
          console.warn('Tengu preview model could not load', error);
          if (requested !== next || requestedSkin !== nextSkin) continue;
          if (next !== current) status.hidden = false;
          if (reportSkin) parent.postMessage({ type: 'ship-preview-skin-result', skinId: nextSkin, activeSkinId: activeSkin, ok: false }, '*');
          requested = current;
          requestedSkin = activeSkin;
        }
        reportSkin = false;
      }
    } finally {
      stopResourcePump?.();
      swapping = false;
    }
  });
}

const shipSkinRecipes = new Map();

async function readShipSkin(shipId, configuration, skinId) {
  if (!/^\d+$/.test(skinId)) throw new Error('Invalid SKIN identifier.');
  if (configuration.skins && Object.hasOwn(configuration.skins, skinId)) return configuration.skins[skinId];
  if (!shipSkinRecipes.has(shipId)) {
    const pending = fetch(`skins/${shipId}.json`).then(response => {
      if (!response.ok) throw new Error('Ship SKIN data is unavailable.');
      return response.json();
    });
    shipSkinRecipes.set(shipId, pending);
    void pending.catch(() => shipSkinRecipes.delete(shipId));
  }
  const recipes = await shipSkinRecipes.get(shipId);
  if (!Object.hasOwn(recipes, skinId)) throw new Error('SKIN is unavailable for this hull.');
  return recipes[skinId];
}

function shipSkinConfiguration({ name, shaders, geometry, framing, starfield, idleLighting }, dna) {
  return { name, shaders, geometry, framing, starfield, idleLighting, dna };
}

function releaseUnusedHullTextures(scene, hull) {
  const active = new Set(scene.GetResources());
  for (const resource of new Set(hull.GetResources())) {
    if (resource.texture && !resource.doNotPurge && !active.has(resource)) {
      resource.Unload({ hide: true, detail: 'SKIN replaced' });
    }
  }
}

function watchShipSkins(scene, dnaHandler, configuration, shipId, replaceHull, skinId, previewReady, skipInitialEffectDelay) {
  const { shaders, name } = configuration;
  let activePreparedShader;
  let active = skinId || '';
  let requested = active;
  let swapping = false;
  window.addEventListener('message', async event => {
    if (event.source !== parent || (event.origin !== location.origin && event.origin !== 'null') ||
        event.data?.type !== 'ship-preview-skin') return;
    const { skinId } = event.data;
    if (typeof skinId !== 'string' || (skinId && !/^\d+$/.test(skinId))) return;
    requested = skinId;
    if (requested !== active) skipInitialEffectDelay?.abort();
    if (swapping) return;
    swapping = true;
    const stopResourcePump = startDesktopResourcePump();
    try {
      await previewReady;
      for (;;) {
        const next = requested;
        let ok = true;
        let unusedHull;
        let preparedSkinShader;
        let skinShaderReady;
        try {
          if (next !== active) {
            discardPreparedSkinShader(activePreparedShader);
            activePreparedShader = undefined;
            const dna = next ? await readShipSkin(shipId, configuration, next) : configuration.dna;
            const avalancheRules = shipPreviewRules.avalanche;
            const particleShader = avalancheRules.particleShader;
            if (avalancheRules.isBrowserMabebu(dna) && !tw2.resMan.motherLode.Find(`res:/${particleShader}`)?.IsGood()) {
              preparedSkinShader = particleShader;
            }
            const fitting = new URLSearchParams(location.search).has('fitting');
            if (preparedSkinShader && !fitting) {
              // The Ship Viewer can fetch the package while the new hull is built.
              skinShaderReady = loadPreparedHullShaders([preparedSkinShader], { discardAfterUse: true }).catch(() => {});
            }
            const part = await fetchShipHull(scene, dnaHandler, next ? shipSkinConfiguration(configuration, dna) : configuration);
            unusedHull = part.ship;
            if (requested !== next) continue;
            verifyShipParts([part], shaders);
            if (preparedSkinShader) {
              skinShaderReady ??= loadPreparedHullShaders([preparedSkinShader], { discardAfterUse: true }).catch(() => {});
              await skinShaderReady;
            }
            await finishShipEffects([part], name);
            if (requested !== next) continue;
            part.ship.SetRotationFromEulerDegreeValues(-1.4, 0, 0).UpdateValues();
            replaceHull(part.ship, dna);
            unusedHull = undefined;
            active = next;
          }
        } catch (error) {
          console.warn(`${name} SKIN could not load`, error);
          ok = false;
        } finally {
          if (skinShaderReady) {
            await skinShaderReady;
            if (active === next) activePreparedShader = preparedSkinShader;
            else discardPreparedSkinShader(preparedSkinShader);
          }
          if (unusedHull) releaseUnusedHullTextures(scene, unusedHull);
        }
        if (requested !== next) continue;
        parent.postMessage({ type: 'ship-preview-skin-result', skinId: next, activeSkinId: active, ok }, '*');
        break;
      }
    } finally {
      stopResourcePump?.();
      swapping = false;
    }
  });
}

function waitForSnapshotDecision() {
  const { signal } = previewLifetime;
  if (signal.aborted) return Promise.resolve(false);
  return new Promise(resolve => {
    const finish = capture => {
      clearTimeout(timer);
      window.removeEventListener('message', receiveDecision);
      signal.removeEventListener('abort', cancel);
      resolve(capture);
    };
    const cancel = () => finish(false);
    const receiveDecision = event => {
      if (event.source === parent && (event.origin === location.origin || event.origin === 'null') &&
          event.data?.type === 'ship-preview-snapshot-decision') finish(event.data.capture === true);
    };
    const timer = setTimeout(() => finish(false), 35_000);
    window.addEventListener('message', receiveDecision);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

async function showShipPreview(shipId, fitting, capture, background, subsystems, defaultBackground, skinId) {
  const captureRequested = capture === 'check' ? waitForSnapshotDecision() : capture;
  const entry = await loadPreviewConfiguration(shipId);
  if (previewLifetime.signal.aborted) return;
  if (entry.illustration) {
    const skyCanvas = document.getElementById('ship');
    const firstFrame = renderObjectIllustration(skyCanvas, entry);
    skyCanvas.removeAttribute('id');
    skyCanvas.removeAttribute('tabindex');
    skyCanvas.className = 'illustration-sky';
    skyCanvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(skyCanvas);
    await firstFrame;
    if (previewLifetime.signal.aborted) return;
    parent.postMessage('ship-preview-ready', '*');
    try {
      engineReady ??= initializeShipPreview(skyCanvas);
      const { space } = await engineReady;
      if (previewLifetime.signal.aborted) return;
      const drawSky = () => {
        if (previewLifetime.signal.aborted) return;
        tny.options.render = true;
        try { tny.Render(0); }
        finally { tny.options.render = false; }
      };
      const resizeObserver = new ResizeObserver(drawSky);
      resizeObserver.observe(skyCanvas);
      previewLifetime.signal.addEventListener('abort', () => resizeObserver.disconnect(), { once: true });
      await loadPreviewSky(space, background, fitting, defaultBackground, { onBackgroundReady: drawSky, rememberOnSelection: true });
    } finally {
      stopInitialResourcePump?.();
    }
    return;
  }
  engineReady ??= initializeShipPreview();
  const { ship, parts, assembly, variant, framing, replaceHull, configuration, dnaHandler, scene, space } =
    await startShipPreview(shipId, entry, fitting, subsystems, skinId).finally(stopInitialResourcePump);
  if (previewLifetime.signal.aborted) return;
  const { name, starfield } = configuration;
  // The immediate draw bypasses the engine's normal resize step.
  const { device } = tw2;
  const { gl } = device;
  if (gl.canvas.clientWidth && gl.canvas.clientHeight && !gl.isContextLost()) {
    device.Resize();
    if (gl.drawingBufferWidth && gl.drawingBufferHeight) tny.Render(0);
  }
  performance.mark('ship-preview-hull-ready');
  if (previewParams.has('audit')) {
    const shaders = [...new Set(parts.flatMap(({ ship }) => ship.wrapped.mesh?.opaqueAreas
      .filter(area => area.effect?.IsGood()).map(area => area.effect.effectRes?.path) ?? []))];
    performance.mark('ship-preview-active-shaders', { detail: shaders });
  }
  console.debug(`${name} hull startup: ` + JSON.stringify(performance.getEntriesByType('mark')
    .filter(entry => entry.name.startsWith('ship-preview-'))
    .map(entry => [entry.name, Math.round(entry.startTime)])));
  const skipInitialEffectDelay = shipPreviewRules.avalanche.skipInitialEffectDelay(shipId, fitting) ? new AbortController() : undefined;
  const effectsReady = new Promise(resolve => schedulePreviewFrame(() => schedulePreviewFrame(resolve))).then(() => {
    if (previewLifetime.signal.aborted) return;
    const objectPreview = shipId.startsWith('object-');
    if (starfield || objectPreview) {
      void loadPreviewSky(space, background, fitting, defaultBackground, { rememberOnSelection: objectPreview })
        .catch(error => console.warn('Ship preview sky did not load', error));
    }
    performance.mark('ship-preview-effects-start');
    return finishShipEffects(parts, name, true, skipInitialEffectDelay?.signal).then(() => {
      if (!previewLifetime.signal.aborted && (objectPreview || fitting)) framing.reframe();
    });
  });
  if (assembly) watchTenguSubsystems(assembly, variant, scene, effectsReady, shipId, configuration, framing.reframe);
  const previewReady = effectsReady.then(async () => {
    if (!fitting && !configuration.sceneObject && await captureRequested) {
      try {
        await Promise.race([tw2.Watch(ship.wrapped), new Promise(resolve => setTimeout(resolve, 3000))]).catch(() => {});
        if (previewLifetime.signal.aborted) return;
        let image = framing.captureSnapshot();
        // Some hull passes can still return transparent pixels after their resources are ready.
        // Each capture restores the live view so it can render normally before a retry.
        for (let retry = 0; !image && retry < 2 && !tw2.device.gl.isContextLost(); retry++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          image = framing.captureSnapshot();
        }
        if (image?.startsWith('data:image/webp;base64,')) {
          if (previewParams.has('objectSnapshot')) window.eveCapturedObjectSnapshot = image;
          parent.postMessage({ type: 'ship-preview-snapshot', image }, '*');
        } else if (previewParams.has('audit')) {
          if (previewParams.has('objectSnapshot')) window.eveCapturedObjectSnapshot = 'failed';
          parent.postMessage({ type: 'ship-preview-snapshot-empty' }, '*');
        }
      } catch (error) {
        if (previewParams.has('objectSnapshot')) window.eveCapturedObjectSnapshot = 'failed';
        console.warn('Ship snapshot could not be captured', error);
      }
    }
  });
  if (!assembly && configuration.dna && !shipId.startsWith('object-')) {
    watchShipSkins(scene, dnaHandler, configuration, shipId, replaceHull, skinId, previewReady, skipInitialEffectDelay);
  }
  parent.postMessage('ship-preview-ready', '*');
  await previewReady;
}

function displayShipPreview(shipId, fitting, capture, background, subsystems, defaultBackground, skinId) {
  document.documentElement.toggleAttribute('data-ship-view', !fitting && !shipId.startsWith('object-'));
  document.documentElement.toggleAttribute('data-hide-controls',
    new URLSearchParams(location.search).get('hideControls') === '1');
  void showShipPreview(shipId, fitting, capture, background, subsystems, defaultBackground, skinId).catch(error => {
    stopInitialResourcePump?.();
    if (previewLifetime.signal.aborted) return;
    console.warn('Ship client shader preview failed', error);
    if (previewParams.has('objectSnapshot')) window.eveCapturedObjectSnapshot = 'failed';
    parent.postMessage('ship-preview-error', '*');
  });
}

const previewParams = new URLSearchParams(location.search);
function startDesktopResourcePump() {
  if (previewParams.get('desktop') !== '1') return undefined;
  let lastFrame = -1;
  const timer = setInterval(() => {
    const { frameCounter, gl } = tw2.device;
    // A covered desktop iframe can stop receiving animation frames while WebGL stays active.
    // Finish preparing resources without running animation or drawing background frames.
    if (frameCounter === lastFrame && tw2.resMan.pendingLoads && gl && !gl.isContextLost()) {
      tw2.resMan.Tick();
    }
    lastFrame = frameCounter;
  }, 100);
  const stop = () => {
    clearInterval(timer);
    previewLifetime.signal.removeEventListener('abort', stop);
  };
  previewLifetime.signal.addEventListener('abort', stop, { once: true });
  return stop;
}
const stopInitialResourcePump = startDesktopResourcePump();
const requestEngineFrame = tw2.device.RequestAnimationFrame.bind(tw2.device);
let engineFrame;
tw2.device.RequestAnimationFrame = callback => {
  if (previewLifetime.signal.aborted) return;
  engineFrame = requestEngineFrame(callback);
  return engineFrame;
};

function pauseShipPreview() {
  previewLifetime.abort();
  tny.options.render = false;
  updateIdleShipPose = undefined;
  if (engineFrame !== undefined) {
    tw2.device.CancelAnimationFrame(engineFrame);
    engineFrame = undefined;
  }
}
window.pauseShipPreview = pauseShipPreview;
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  pauseShipPreview();
  preparedHullShaders.clear();
  pendingHullShaders.clear();
  shipSkinRecipes.clear();
  const gl = tw2.device.gl;
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
});
const warmingUp = previewParams.get('warm') === '1';
const solarScene = previewParams.get('solar') === '1';
const requestedShipId = previewParams.get('ship') || 'impairor';
let engineReady;
if (!solarScene && (warmingUp || !requestedShipId.startsWith('object-'))) engineReady = initializeShipPreview();
if (solarScene) {
  void import('./solar-system-preview.js').then(({ installSolarScene }) => installSolarScene({
    initializeShipPreview, loadPreviewConfiguration, bindPreviewNavigation, createCameraPan, fetchNebulaEffect,
    signal: previewLifetime.signal, setFrame(render) { renderSolarFrame = render; }
  })).catch(() => parent.postMessage({ type: 'solar-scene-error' }, '*'));
} else if (warmingUp) {
  const selectShip = event => {
    if (event.source !== parent || event.origin !== location.origin ||
        event.data?.type !== 'ship-preview-start' || typeof event.data.shipId !== 'string') return;
    window.removeEventListener('message', selectShip);
    const url = new URL(location.href);
    url.search = new URLSearchParams({ ship: event.data.shipId });
    if (event.data.fitting === true) url.searchParams.set('fitting', '1');
    if (event.data.hideControls === true) url.searchParams.set('hideControls', '1');
    if (event.data.circular === true) url.searchParams.set('circular', '1');
    if (/^[0-3]{4}$/.test(event.data.subsystems ?? '')) url.searchParams.set('subsystems', event.data.subsystems);
    history.replaceState(null, '', url);
    const capture = event.data.capture === 'check' ? 'check' : event.data.capture === true;
    displayShipPreview(event.data.shipId, event.data.fitting === true, capture, event.data.background, event.data.subsystems, event.data.defaultBackground);
  };
  window.addEventListener('message', selectShip);
  document.documentElement.dataset.shipEngineListening = 'true';
  void engineReady.catch(error => {
    delete document.documentElement.dataset.shipEngineListening;
    console.warn('Ship preview engine could not be preloaded', error);
  });
} else {
  const snapshotMode = previewParams.get('snapshot');
  const capture = !previewParams.has('skin') && (snapshotMode === 'check' ? 'check' : snapshotMode === '1');
  displayShipPreview(requestedShipId, previewParams.get('fitting') === '1', capture, previewParams.get('background'), previewParams.get('subsystems'), previewParams.get('defaultBackground'), previewParams.get('skin'));
}

function hullShaderPath(name) {
  const file = name.endsWith('.sm_depth') ? name : `${name}.sm_hi`;
  return `res:/graphics/effect.dx11/managed/space/spaceobject/v5/quad/${file}`;
}

function prepareHullGeometry(geometry) {
  if (geometry.prepared) {
    const prepared = loadPreparedGeometry(geometry.prepared);
    window.ccpwgl2LookupPreparedGeometry = (resource, options) => {
      if (resource === geometry.resource && options.firstMeshOnly && !options.unpackTangents) {
        return prepared.then(decoded => {
          if (decoded) performance.mark('ship-preview-prepared-geometry-used');
          return decoded;
        });
      }
    };
  }
  tw2.GetResource(geometry.resource);
  const textureBase = geometry.resource.slice(0, -4);
  for (const channel of geometry.textures) tw2.GetResource(`${textureBase}_${channel}.dds`);
}

async function loadPreparedGeometry(url) {
  try {
    const asset = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!asset.ok) return null;
    const buffer = await new Response(asset.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const metadataLength = new DataView(buffer).getUint32(0, true);
    const payloadStart = Math.ceil((4 + metadataLength) / 8) * 8;
    if (payloadStart >= buffer.byteLength) return null;
    const types = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int16Array, Int8Array, Float64Array };
    const decoded = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, metadataLength)), (_, value) => {
      if (!value?.$view) return value;
      if (!Object.hasOwn(types, value.$view)) throw new Error('Unknown geometry buffer type.');
      return new types[value.$view](buffer, payloadStart + value.offset, value.length);
    });
    return decoded.meshes?.[0]?._prepared ? decoded : null;
  } catch {
    return null;
  }
}

function discardPreparedSkinShader(name) {
  if (!name) return;
  for (const key of preparedHullShaders.keys()) {
    if (key.startsWith(`res:/${name}|`)) preparedHullShaders.delete(key);
  }
}

async function loadPreparedHullShaders(names, { discardAfterUse = false } = {}) {
  const { gl, emitterDepthRange, clipYFlip } = tw2.device;
  if (!names.length) return;
  const samplerCount = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
  if (!clipYFlip || ![16, 32].includes(samplerCount) || !['forward', 'none'].includes(emitterDepthRange)) return;

  preparedHullShaderManifest ??= fetch('shader-packages.json', { signal: AbortSignal.timeout(1000) })
    .then(response => response.ok ? response.json() : null).catch(() => null);
  const packages = await preparedHullShaderManifest;
  if (!packages) return;
  const keyFor = (path, budget, range) => `${path}|${budget}|${range}`;
  window.ccpwgl2LookupPreparedEffect ??= options => {
    if (!options.emitterOptions.clipYFlip) return;
    const key = keyFor(options.source, options.textureUnitBudget, options.emitterOptions.depthRange);
    const shader = preparedHullShaders.get(key);
    if (shader) {
      // Child effects can reach the resource queue after the SKIN switch is reported.
      if (shader.discardAfterUse) preparedHullShaders.delete(key);
      performance.mark('ship-preview-pretranslated-shader-used');
      return shader;
    }
  };
  await Promise.allSettled(names.flatMap(name => {
    const url = packages[name]?.[emitterDepthRange]?.[samplerCount];
    if (!url) return [];
    const path = name.includes('/') ? `res:/${name}` : hullShaderPath(name);
    const key = keyFor(path, samplerCount, emitterDepthRange);
    if (preparedHullShaders.has(key)) return [];
    if (!pendingHullShaders.has(key)) {
      const load = (async () => {
        const asset = await fetch(url, { signal: AbortSignal.timeout(1000) });
        if (!asset.ok) return;
        const stream = asset.body.pipeThrough(new DecompressionStream('gzip'));
        const buffer = await new Response(stream).arrayBuffer();
        const graphLength = new DataView(buffer).getUint32(0, true);
        if (graphLength >= buffer.byteLength - 4) return;
        const permutationGraph = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, graphLength)));
        preparedHullShaders.set(key, { bytes: new Uint8Array(buffer, 4 + graphLength), permutationGraph, discardAfterUse });
      })().finally(() => pendingHullShaders.delete(key));
      pendingHullShaders.set(key, load);
    }
    return [pendingHullShaders.get(key)];
  }));
}

