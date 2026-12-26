const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { pipeline } = require('node:stream');
const { stat } = require('node:fs/promises');
const path = require('node:path');
const { previewPath, sendPreviewResponse } = require('./ship-preview-host');
const { maxShipSnapshotLength } = require('./ship-snapshot-store');

const browserUrl = 'http://127.0.0.1:47654';
const generatedScripts = new Set([
  'data/startup-data.js', 'js/startup-core.js', 'js/combat-map-feature.js',
  'js/fitting-editor-feature.js', 'js/fitting-statistics-feature.js', 'js/industry-feature.js',
  'js/ship-tree-feature.js', 'js/training-feature.js', 'js/masteries-feature.js', 'js/skills-feature.js',
  'js/ships-directory-feature.js'
]);
const staticFiles = new Set([
  'index.html', 'index.bundled.html', 'css/styles.css', 'js/character-profiles.js', 'js/renderer.js',
  'js/market-prices.js', 'js/ship-tree.js', 'js/catalogue.js', 'js/industry.js',
  'js/fitting-calculations.js', 'js/ship-fitting.js', 'js/skill-training.js', 'js/training-plans.js',
  'js/ship-model.js', 'js/ship-preview-preload.js', 'js/combat-map.js', 'js/combat-feed.js', 'js/solar-system-view.js',
  'js/combat-killmail.js', 'js/fitting-shared.js', 'js/object-viewer.js', 'js/masteries.js',
  'js/skills-directory.js', 'js/ships-directory.js', ...generatedScripts
]);
const apiActions = new Set(['load', 'cancel', 'refresh', 'disconnect', 'list-fittings', 'save-fitting', 'delete-fitting', 'send-route', 'pilot-location']);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};

async function readArgument(request, maxBytes = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

function startBrowserHost(directory, runCharacterAction, serveShipPreview, runLocalFitAction, saveShipSnapshot, combatActivity, appSettings, { port } = {}) {
  const origin = new URL(browserUrl);
  // Electron synthesizes metadata for entries inside an ASAR archive.
  const archiveMetadata = path.extname(directory).toLowerCase() === '.asar'
    ? require('original-fs').promises.stat(directory, { bigint: true }).catch(() => null)
    : null;
  let attempt;

  async function startConnect(options) {
    if (attempt && !attempt.done) return { error: 'Another EVE sign-in is in progress.' };
    const id = randomUUID();
    const ready = Promise.withResolvers();
    const result = runCharacterAction('connect', options, authorizationUrl => ready.resolve({
      data: { id, authorizationUrl }
    }));
    const current = { id, result, done: false };
    attempt = current;
    void result.then(() => {
      current.done = true;
      setTimeout(() => { if (attempt === current) attempt = undefined; }, 60_000).unref();
    });
    return Promise.race([ready.promise, result]);
  }

  async function api(pathname, request, response) {
    if (request.method !== 'POST' || request.headers.origin !== origin.origin ||
        request.headers['content-type'] !== 'application/json') {
      response.writeHead(403).end();
      return;
    }
    const action = pathname.slice('/api/'.length);
    const maxBytes = action === 'local-fits' ? 8 * 1024 * 1024
      : action === 'ship-snapshot' ? maxShipSnapshotLength + 256 : 4096;
    const value = await readArgument(request, maxBytes);
    let result = { error: 'Request denied.' };
    if (action === 'app-version' && appSettings) {
      result = { data: appSettings.version };
    } else if (action === 'app-version-status' && appSettings?.getVersionStatus) {
      result = { data: await appSettings.getVersionStatus() };
    } else if (action === 'open-model-packs' && appSettings) {
      await appSettings.openModelPacks();
      result = { data: true };
    } else if (action === 'model-packs-location' && appSettings?.modelPacksLocation) {
      result = { data: await appSettings.modelPacksLocation() };
    } else if (action === 'move-model-packs' && appSettings?.moveModelPacks) {
      result = await appSettings.moveModelPacks();
    } else if (action === 'check-model-packs' && appSettings?.modelPackInstaller) {
      result = { data: appSettings.modelPackInstaller.check() };
    } else if (action === 'install-model-packs' && appSettings?.modelPackInstaller) {
      result = { data: appSettings.modelPackInstaller.apply(value) };
    } else if (action === 'model-packs-progress' && appSettings?.modelPackInstaller) {
      result = { data: await appSettings.modelPackInstaller.settingsStatus() };
    } else if (action === 'combat-map' && combatActivity) {
      result = await combatActivity(value);
    } else if (action === 'local-fits' && runLocalFitAction) {
      result = runLocalFitAction(value);
    } else if (action === 'ship-snapshot' && saveShipSnapshot) {
      result = { data: await saveShipSnapshot(value) };
    } else if (action === 'start-connect') {
      result = await startConnect(value);
    } else if (action === 'finish-connect' && attempt?.id === value) {
      result = await attempt.result;
    } else if (apiActions.has(action)) {
      result = await runCharacterAction(action, value);
    }
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(result));
  }

  async function sendFile(pathname, request, response) {
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    const type = contentTypes[path.extname(file).toLowerCase()];
    const dataFile = /^data\/.+\.js$/.test(file) && !/^data\/+solar-sde\//i.test(file);
    const assetFile = file.startsWith('assets/') && !/^assets\/+(?:model-packs|originals)\//i.test(file) &&
      type && !type.startsWith('text/');
    if ((!staticFiles.has(file) && !dataFile && !assetFile) || /(?:^|\/)\.{1,2}(?:\/|$)|[\\:]/.test(file)) {
      response.writeHead(404).end();
      return;
    }
    let filename = path.join(directory, file === 'index.bundled.html' ? '.build/startup/index.html' : file);
    let entry = await stat(filename, { bigint: true }).catch(() => null);
    if (!entry && generatedScripts.has(file)) {
      filename = path.join(directory, '.build/startup', file);
      entry = await stat(filename, { bigint: true }).catch(() => null);
    }
    if (!entry?.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const revalidate = assetFile || file.endsWith('.js') || file.endsWith('.css');
    const version = revalidate && (archiveMetadata ? await archiveMetadata : entry);
    const validator = version
      ? `W/"${version.ino}-${version.size}-${version.mtimeNs}-${version.ctimeNs}-${entry.size}"`
      : null;
    const headers = {
      'Content-Type': type,
      'Cache-Control': validator ? 'no-cache' : 'no-store',
      'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'"
    };
    if (generatedScripts.has(file)) headers.Vary = 'Accept-Encoding';
    if (validator) {
      headers.ETag = validator;
      if (request.headers['if-none-match']?.split(',').some(value => {
        const tag = value.trim();
        return tag === '*' || tag.replace(/^W\//, '') === validator.slice(2);
      })) {
        response.writeHead(304, headers).end();
        return;
      }
    }
    const acceptsGzip = request.headers['accept-encoding']?.split(',').some(value => value.trim() === 'gzip');
    if (generatedScripts.has(file) && acceptsGzip) {
      const compressed = await stat(filename + '.gz', { bigint: true }).catch(() => null);
      if (compressed?.isFile() && compressed.mtimeNs >= entry.mtimeNs) {
        filename += '.gz';
        entry = compressed;
        headers['Content-Encoding'] = 'gzip';
      }
    }
    response.writeHead(200, { ...headers, 'Content-Length': String(entry.size) });
    pipeline(createReadStream(filename), response, () => {});
  }

  const server = createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (request.headers.host !== origin.host) {
      response.writeHead(403).end();
      return;
    }
    try {
      const url = new URL(request.url, origin);
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith('/api/')) {
        await api(pathname, request, response);
      } else if (pathname.startsWith(previewPath) && serveShipPreview) {
        await sendPreviewResponse(response, await serveShipPreview(pathname, request.method,
          url.searchParams.get('ship'), request.headers), true);
      } else if (request.method === 'GET') {
        await sendFile(pathname, request, response);
      } else {
        response.writeHead(405).end();
      }
    } catch {
      if (!response.headersSent) response.writeHead(400).end();
      else response.destroy();
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port ?? Number(origin.port), origin.hostname, () => {
      origin.port = String(server.address().port);
      resolve(server);
    });
  });
}

module.exports = { browserUrl, startBrowserHost };
