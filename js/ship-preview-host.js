const { createHash, randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { readFile, mkdir, stat, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { gunzip } = require('node:zlib');
const { promisify } = require('node:util');

const decompress = promisify(gunzip);
const previewPath = '/assets/ships/ship_preview/';
const preparedGeometryByteLimit = 16 * 1024 * 1024;
const previewEngineFile = 'vendor/ccpwgl2_int.min.js';
const engineFiles = [
  'vendor/ccpwgl2_int.min.js?rev=lossless-dds',
  'vendor/ccpwgl2_gr2.worker.js',
  'vendor/ccpwgl2_resman.worker.js'
];
const skyResources = new Set([
  'dx9/scene/fitting/fitting.black',
  'graphics/effect.dx11/managed/space/specialfx/background.sm_hi',
  'dx9/scene/fitting/fitting_cube.dds',
  'dx9/scene/fitting/fitting_cube_refl_10.dds',
  'dx9/scene/fitting/fitting_cube_blur.dds',
  'texture/global/black.dds',
  'texture/fx/misc/rgb_01a.dds'
]);

function previewBytes(bytes, headers) {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    }
  });
  return new Response(body, { headers: { ...headers, 'Content-Length': String(bytes.length) } });
}
const previewFiles = new Map([
  ['index.html', 'text/html; charset=utf-8'],
  ['preview.css', 'text/css; charset=utf-8'],
  ['preview.js', 'text/javascript; charset=utf-8'],
  ['solar-system-preview.js', 'text/javascript; charset=utf-8'],
  ['ships.json', 'application/json; charset=utf-8'],
  ['shader-packages.json', 'application/json; charset=utf-8'],
  ['vendor/ccpwgl2_int.min.js', 'text/javascript; charset=utf-8'],
  ['vendor/ccpwgl2_gr2.worker.js', 'text/javascript; charset=utf-8'],
  ['vendor/ccpwgl2_resman.worker.js', 'text/javascript; charset=utf-8']
]);
const previewPolicy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'";

function versionedPreviewFile(filename, decode) {
  let cached;
  let version;
  let pending;
  return (refresh = false) => {
    if (pending) return pending;
    if (!refresh && cached) return cached;
    pending = stat(filename, { bigint: true }).then(async info => {
      const nextVersion = `${info.ino}-${info.size}-${info.mtimeNs}-${info.ctimeNs}`;
      if (nextVersion !== version) {
        cached = decode(await readFile(filename));
        version = nextVersion;
      }
      return cached;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

function createShipPreviewHost(directory, cacheDirectory, fetchResource, modelPackDirectory,
  clientDirectory = 'C:/CCP/EVE/ResFiles', resourceDirectory = path.join(directory, previewPath, 'resources')) {
  const previewDirectory = path.join(directory, previewPath);
  const previewSources = new Map();
  for (const file of previewFiles.keys()) {
    if (file === 'ships.json' || file.startsWith('vendor/')) continue;
    previewSources.set(file, versionedPreviewFile(path.join(previewDirectory, file), bytes => bytes));
  }
  const pending = new Map();
  const preparedAssets = new Map();
  const geometryLoads = new Map();
  const recentGeometry = new Map();
  let recentGeometryBytes = 0;
  const skyAssets = new Map();
  const loadManifest = versionedPreviewFile(path.join(previewDirectory, 'resources.json'), JSON.parse);
  const loadShipConfiguration = versionedPreviewFile(path.join(previewDirectory, 'ships.json'), bytes => {
    const configurations = JSON.parse(bytes);
    const geometryResources = new Map();
    for (const { geometry } of Object.values(configurations)) {
      if (!geometry?.prepared || typeof geometry.resource !== 'string') continue;
      if (!geometryResources.has(geometry.prepared)) geometryResources.set(geometry.prepared, []);
      geometryResources.get(geometry.prepared).push(geometry.resource.slice(5));
    }
    return { bytes, configurations, geometryResources };
  });
  const preparedFiles = Promise.all([
    loadManifest(),
    readFile(path.join(previewDirectory, 'shader-packages.json'), 'utf8').then(JSON.parse)
  ]).then(([resources, packages]) => {
    const permitted = new Set();
    for (const [shader, depths] of Object.entries(packages)) {
      const particle = shader === 'graphics/effect.dx11/managed/space/specialfx/particles/motionvector.sm_hi';
      if (!particle && !/^[a-z0-9_]+(?:\.sm_depth)?$/.test(shader)) continue;
      const shaderFile = shader.endsWith('.sm_depth') ? shader : `${shader}.sm_hi`;
      const resource = particle ? shader : `graphics/effect.dx11/managed/space/spaceobject/v5/quad/${shaderFile}`;
      const digest = resources[resource]?.split('_').at(-1);
      if (!/^[a-f0-9]{32}$/.test(digest)) continue;
      for (const [depth, budgets] of Object.entries(depths)) {
        if (depth !== 'forward' && depth !== 'none') continue;
        for (const [budget, file] of Object.entries(budgets)) {
          const prefix = `shaders/${path.basename(shader)}-${digest}-${depth}`;
          if (['16', '32'].includes(budget) &&
              [`${prefix}.bin.gz`, `${prefix}-${budget}.bin.gz`].includes(file)) permitted.add(file);
        }
      }
    }
    return permitted;
  }).catch(error => {
    console.warn('Could not index prepared ship shaders', error.message);
    return new Set();
  });

  function loadPreparedAsset(file) {
    if (!preparedAssets.has(file)) {
      const source = readFile(path.join(previewDirectory, file)).catch(async error => {
        if (file === previewEngineFile && error.code === 'ENOENT') {
          const compressed = await loadCompressedEngine();
          if (compressed) return decompress(compressed);
        }
        throw error;
      });
      preparedAssets.set(file, source.catch(error => {
        preparedAssets.delete(file);
        throw error;
      }));
    }
    return preparedAssets.get(file);
  }

  let compressedEngine;
  function loadCompressedEngine() {
    compressedEngine ??= (async () => {
      const source = path.join(previewDirectory, previewEngineFile);
      const sourceInfo = await stat(source).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      for (const file of [source + '.gz', path.join(directory, '.build/startup', previewPath, previewEngineFile + '.gz')]) {
        const candidate = await stat(file).catch(() => null);
        if (candidate?.isFile() && (!sourceInfo || candidate.mtimeMs >= sourceInfo.mtimeMs)) {
          return readFile(file).catch(() => null);
        }
      }
      return null;
    })().catch(() => null);
    return compressedEngine;
  }

  function loadPreparedGeometry(file) {
    const cached = recentGeometry.get(file);
    if (cached) {
      recentGeometry.delete(file);
      recentGeometry.set(file, cached);
      return cached;
    }
    if (!geometryLoads.has(file)) {
      const pendingLoad = readFile(path.join(previewDirectory, file)).then(bytes => {
        if (bytes.length <= preparedGeometryByteLimit) {
          while (recentGeometryBytes + bytes.length > preparedGeometryByteLimit) {
            const [oldestFile, oldestBytes] = recentGeometry.entries().next().value;
            recentGeometry.delete(oldestFile);
            recentGeometryBytes -= oldestBytes.length;
          }
          recentGeometry.set(file, bytes);
          recentGeometryBytes += bytes.length;
        }
        return bytes;
      }).finally(() => geometryLoads.delete(file));
      geometryLoads.set(file, pendingLoad);
    }
    return geometryLoads.get(file);
  }

  // Start preparing assets when the host starts. Home renders independently.
  void preparedFiles.then(files => Promise.allSettled([...files].map(loadPreparedAsset)));
  void Promise.allSettled(engineFiles.map(entry => {
    const file = entry.split('?')[0];
    return file === previewEngineFile
      ? loadCompressedEngine().then(bytes => bytes ?? loadPreparedAsset(file))
      : loadPreparedAsset(file);
  }));
  void preloadSky().catch(error => console.warn('Could not preload the ship preview sky', error.message));

  async function loadClientResource(key) {
    if (pending.has(key)) return pending.get(key);
    const request = (async () => {
      const cachedFile = path.join(cacheDirectory, path.basename(key));
      const bundledFile = path.join(resourceDirectory, key);
      const digest = key.split('_').at(-1);
      const valid = bytes => bytes && createHash('md5').update(bytes).digest('hex') === digest;
      const localFiles = [bundledFile];
      if (clientDirectory) localFiles.push(path.join(clientDirectory, key));
      localFiles.push(cachedFile);
      const packDirectory = typeof modelPackDirectory === 'function' ? await modelPackDirectory() : modelPackDirectory;
      if (packDirectory) localFiles.unshift(path.join(packDirectory, key));
      for (const file of localFiles) {
        const bytes = await readFile(file).catch(() => null);
        if (valid(bytes)) return bytes;
      }

      const response = await fetchResource(`https://resources.eveonline.com/${key}`, {
        signal: AbortSignal.timeout(20_000)
      });
      if (!response.ok) throw new Error(`CCP resource returned ${response.status}`);
      const body = Buffer.from(await response.arrayBuffer());
      const bytes = body[0] === 0x1f && body[1] === 0x8b ? await decompress(body) : body;
      if (!valid(bytes)) throw new Error('CCP resource checksum mismatch');
      try {
        await mkdir(cacheDirectory, { recursive: true });
        await writeFile(cachedFile, bytes);
      } catch {
        // The verified resource can still be served when the cache is unavailable.
      }
      return bytes;
    })();
    pending.set(key, request);
    try {
      return await request;
    } finally {
      pending.delete(key);
    }
  }

  function loadSkyAsset(key) {
    if (!skyAssets.has(key)) {
      skyAssets.set(key, loadClientResource(key).catch(error => {
        skyAssets.delete(key);
        throw error;
      }));
    }
    return skyAssets.get(key);
  }

  async function preloadSky() {
    const resources = await loadManifest();
    for (const name of skyResources) {
      if (Object.hasOwn(resources, name)) await loadSkyAsset(resources[name]).catch(() => {});
    }
  }

  return async function servePreview(pathname, method, shipId, {
    'if-none-match': ifNoneMatch,
    'accept-encoding': acceptEncoding
  } = {}) {
    if (method !== 'GET') return new Response(null, { status: 405 });
    const file = pathname.slice(previewPath.length);
    const type = previewFiles.get(file);
    const headers = {
      'Content-Security-Policy': previewPolicy,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store'
    };
    try {
      if (file === 'startup-assets.json') {
        return Response.json(engineFiles, { headers });
      }
      const selectedPreview = /^config\/([a-z0-9-]+)\.json$/.exec(file);
      if (selectedPreview) {
        const [{ configurations }] = await Promise.all([loadShipConfiguration(true), loadManifest(true)]);
        const id = selectedPreview[1];
        if (!Object.hasOwn(configurations, id)) return new Response(null, { status: 404, headers });
        const entry = configurations[id];
        return Response.json(entry.model ? { ...configurations[entry.model], ...entry } : entry, { headers });
      }
      if (type) {
        const isVendor = file.startsWith('vendor/');
        if (file === 'index.html' && /^[a-z0-9-]+$/.test(shipId ?? '')) {
          headers.Link = `<config/${shipId}.json>; rel=preload; as=fetch; crossorigin=anonymous`;
        }
        // A new preview can use ship assets added since this host started.
        if (file === 'ships.json') {
          const [{ bytes }] = await Promise.all([loadShipConfiguration(true), loadManifest(true)]);
          return previewBytes(bytes, { ...headers, 'Content-Type': type });
        }
        let compressed;
        if (file === previewEngineFile) {
          headers.Vary = 'Accept-Encoding';
          const acceptsGzip = acceptEncoding?.split(',').some(value => value.trim() === 'gzip');
          if (acceptsGzip) compressed = await loadCompressedEngine();
          if (compressed) headers['Content-Encoding'] = 'gzip';
        }
        const bytes = compressed ?? (isVendor ? await loadPreparedAsset(file) : await previewSources.get(file)(true));
        if (isVendor) headers['Cache-Control'] = 'private, max-age=300';
        return previewBytes(bytes, { ...headers, 'Content-Type': type });
      }
      if (/^skins\/[a-z0-9-]+\.json$/.test(file)) {
        const bytes = await readFile(path.join(previewDirectory, file)).catch(() => null);
        if (bytes) return previewBytes(bytes, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      }
      if (file.startsWith('shaders/') && (await preparedFiles).has(file)) {
        const bytes = await loadPreparedAsset(file);
        return previewBytes(bytes, {
          ...headers, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=86400'
        });
      }
      const preparedGeometry = /^geometry\/([a-z0-9-]+)-([0-9a-f]{32})\.bin\.gz$/.exec(file);
      if (preparedGeometry) {
        const [, , digest] = preparedGeometry;
        const [{ geometryResources }, resources] = await Promise.all([loadShipConfiguration(true), loadManifest()]);
        const sources = geometryResources.get(file) ?? [];
        if (sources.some(resource => resources[resource]?.endsWith('_' + digest))) {
          const bytes = await loadPreparedGeometry(file);
          return previewBytes(bytes, {
            ...headers, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=86400'
          });
        }
      }
      if (file.startsWith('res/')) {
        const resources = await loadManifest();
        const name = file.slice(4).toLowerCase();
        if (Object.hasOwn(resources, name)) {
          const key = resources[name];
          const tag = `"${key.split('_').at(-1)}"`;
          const assetHeaders = { ...headers, ETag: tag, 'Cache-Control': 'private, max-age=300' };
          if (ifNoneMatch?.split(',').some(value => value.trim().replace(/^W\//, '') === tag)) {
            return new Response(null, { status: 304, headers: assetHeaders });
          }
          const load = skyResources.has(name) ? loadSkyAsset : loadClientResource;
          const bytes = await load(key);
          return previewBytes(bytes, { ...assetHeaders, 'Content-Type': 'application/octet-stream' });
        }
      }
      return new Response(null, { status: 404, headers });
    } catch (error) {
      console.warn('Ship preview resource failed', file, error.message);
      return new Response(null, { status: 502, headers });
    }
  };
}

async function sendPreviewResponse(response, result, embeddedInBrowser = false) {
  const headers = Object.fromEntries(result.headers);
  if (embeddedInBrowser) headers['content-security-policy'] += "; frame-ancestors 'self'";
  response.writeHead(result.status, headers);
  if (result.body) await pipeline(Readable.fromWeb(result.body), response);
  else response.end();
}

function startDesktopShipPreview(servePreview) {
  const prefix = `/${randomUUID()}`;
  const server = createServer(async (request, response) => {
    const origin = `http://127.0.0.1:${server.address().port}`;
    try {
      const { pathname, searchParams } = new URL(request.url, origin);
      if (request.headers.host !== new URL(origin).host || !pathname.startsWith(prefix + previewPath)) {
        response.writeHead(404).end();
        return;
      }
      await sendPreviewResponse(response, await servePreview(pathname.slice(prefix.length), request.method,
        searchParams.get('ship'), request.headers));
    } catch {
      if (response.headersSent) response.destroy();
      else response.writeHead(400).end();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.unref();
      resolve(`http://127.0.0.1:${server.address().port}${prefix}${previewPath}index.html`);
    });
  });
}

module.exports = { createShipPreviewHost, previewPath, sendPreviewResponse, startDesktopShipPreview };
