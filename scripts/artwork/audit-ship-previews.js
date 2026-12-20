const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');

const root = path.resolve(__dirname, '../..');
const work = path.resolve(process.argv[2] || '.fleet-audit');
const preview = path.join(root, 'assets/ships/ship_preview');
const installed = 'C:/CCP/EVE/ResFiles';
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const existing = readJson(path.join(preview, 'ships.json'));
const candidates = readJson(path.join(work, 'client-ships.json'));
const indexed = { ...readJson(path.join(work, 'client-index.json')), ...readJson(path.join(preview, 'resources.json')) };
const overridesFile = path.join(work, 'overrides.json');
const configurations = { ...candidates, ...existing,
  ...(process.env.EVE_AUDIT_RELEASE !== '1' && fs.existsSync(overridesFile) ? readJson(overridesFile) : {}) };
const selection = process.argv.slice(3);
const ids = selection.length ? selection : Object.keys(candidates).filter(id => !Object.hasOwn(existing, id));
const localOnly = process.env.EVE_AUDIT_BUNDLED === '1';
const repetitions = Number(process.env.EVE_AUDIT_REPEAT) || 1;
const renderTimeout = Number(process.env.EVE_AUDIT_RENDER_TIMEOUT_MS) || 24_000;
const benchmark = process.env.EVE_AUDIT_BENCHMARK === '1';
const framingOnly = process.env.EVE_AUDIT_FRAMING_ONLY === '1';
const chromePath = process.env.EVE_AUDIT_BROWSER_EXE ??
  'C:/Program Files/Google/Chrome/Application/chrome.exe';
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };
const previewUrl = '/assets/ships/ship_preview/';
const runs = [];
const resources = {};
const attempts = new Map();
let active;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (pathname === '/audit') {
      const id = url.searchParams.get('ship');
      const resultUrl = '/result?' + new URLSearchParams({ trial: url.searchParams.get('trial') });
      const fitting = url.searchParams.has('fitting');
      const skin = url.searchParams.get('skin');
      const frame = previewUrl + 'index.html?' + new URLSearchParams({
        ship: id, background: 'blue', defaultBackground: 'blue', audit: '1',
        ...(fitting ? { fitting: '1' } : benchmark || framingOnly || skin ? {} : { snapshot: '1' })
      });
      res.setHeader('Content-Type', 'text/html');
      res.end(`<!doctype html><style>iframe{border:0;width:${fitting ? 480 : Number(process.env.EVE_AUDIT_WIDTH) || 920}px;height:${fitting ? 480 : Number(process.env.EVE_AUDIT_HEIGHT) || 600}px}</style>
        <script>
        const start = performance.now();
        let frame;
        addEventListener('message', event => {
          if (event.source !== frame?.contentWindow) return;
          if (event.data === 'ship-preview-ready') {
            const marks = frame.contentWindow.performance.getEntriesByType('mark');
            const rendered = marks.find(mark => mark.name === 'ship-preview-hull-ready');
            fetch(${JSON.stringify(resultUrl)}, { method:'POST', body: JSON.stringify({
              hullMs: performance.now() - start, hullMarkMs: rendered?.startTime,
              prepared: marks.some(mark => mark.name === 'ship-preview-prepared-geometry-used'),
              framing: marks.findLast(mark => mark.name === 'ship-preview-framing')?.detail,
              silhouette: marks.findLast(mark => mark.name === 'ship-preview-framing-fill')?.detail,
              shaders: marks.find(mark => mark.name === 'ship-preview-active-shaders')?.detail
            }) });
            const skin = ${JSON.stringify(skin)};
            if (skin) frame.contentWindow.postMessage({ type: 'ship-preview-skin', skinId: skin }, location.origin);
          } else if (event.data?.type === 'ship-preview-skin-result') {
            fetch(${JSON.stringify(resultUrl)}, { method:'POST', body: JSON.stringify(event.data) });
          } else if (event.data === 'ship-preview-error' || event.data?.type?.startsWith('ship-preview-snapshot')) {
            const bounds = frame.contentWindow.performance.getEntriesByName('ship-preview-snapshot-bounds').map(mark => mark.detail);
            fetch(${JSON.stringify(resultUrl)}, { method:'POST', body:JSON.stringify(
              typeof event.data === 'string' ? event.data : { ...event.data, bounds }) });
          }
        });
        window.addEventListener('DOMContentLoaded', () => {
          frame = document.createElement('iframe'); frame.src = ${JSON.stringify(frame)};
          document.body.append(frame);
        });
        </script><body></body>`);
      return;
    }
    if (pathname === '/result') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const result = JSON.parse(Buffer.concat(chunks).toString());
      if (active?.trial === url.searchParams.get('trial')) active.result(result);
      res.end();
      return;
    }
    if (!pathname.startsWith(previewUrl)) {
      res.writeHead(404).end();
      return;
    }
    const name = pathname.slice(previewUrl.length);
    if (name === 'ships.json') {
      const ship = active && configurations[active.id];
      const ships = benchmark && ship && !active.usePrepared
        ? { ...configurations, [active.id]: { ...ship, geometry: { ...ship.geometry, prepared: undefined } } }
        : configurations;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(ships));
      return;
    }
    let file = path.resolve(preview, name);
    if (!file.startsWith(preview + path.sep)) {
      res.writeHead(404).end();
      return;
    }
    if (name.startsWith('res/')) {
      const resource = name.slice(4).toLowerCase();
      const key = indexed[resource];
      attempts.get(active?.id)?.add(resource);
      const bundled = key && path.join(preview, 'resources', key);
      if (bundled && fs.existsSync(bundled)) file = bundled;
      else if (!localOnly && key && fs.existsSync(path.join(installed, key))) file = path.join(installed, key);
      else {
        res.writeHead(404).end();
        return;
      }
      resources[resource] = key;
    }
    res.setHeader('Content-Type', mime[path.extname(name)] || 'application/octet-stream');
    const stream = fs.createReadStream(file);
    stream.once('error', () => res.writeHead(404).end());
    stream.pipe(res);
  } catch {
    res.writeHead(500).end();
  }
});

async function getBrowserSocket(profile) {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 80; i++) {
    if (fs.existsSync(portFile)) {
      const [port] = fs.readFileSync(portFile, 'utf8').split(/\r?\n/);
      if (port) {
        const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        if (pages[0]?.webSocketDebuggerUrl) return new WebSocket(pages[0].webSocketDebuggerUrl);
      }
    }
    await delay(250);
  }
  throw new Error('Chrome did not start its test session.');
}

async function main() {
  fs.mkdirSync(work, { recursive: true });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = path.join(work, `chrome-${process.pid}`);
  const browser = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--enable-unsafe-swiftshader', 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' });
  try {
    const socket = await getBrowserSocket(profile);
    socket.addEventListener('error', () => {});
    await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
    let sequence = 0;
    const logs = [];
    socket.addEventListener('message', event => {
      const data = JSON.parse(event.data);
      if (data.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(data.params.type)) {
        logs.push(data.params.args.map(arg => arg.value ?? arg.description).join(' '));
      }
      if (data.method === 'Runtime.exceptionThrown') logs.push(data.params.exceptionDetails.exception?.description);
    });
    const send = (method, params) => socket.send(JSON.stringify({ id: ++sequence, method, params }));
    send('Runtime.enable');
    send('Page.enable');
    const trials = ids.flatMap(id => Array.from({ length: repetitions }, (_, index) =>
      benchmark ? [index % 2 === 0, index % 2 !== 0] : [true]).flat().map(usePrepared => ({ id, usePrepared })));
    for (const [index, { id: selection, usePrepared }] of trials.entries()) {
      const [id, skin] = selection.split(':');
      if (!Object.hasOwn(configurations, id)) continue;
      const fitting = process.env.EVE_AUDIT_FITTING === '1';
      attempts.set(id, new Set());
      logs.length = 0;
      const result = { id, fitting, usePrepared, skin };
      const complete = Promise.withResolvers();
      const trial = String(index);
      active = { id, usePrepared, trial, result: message => {
        if (message === 'ship-preview-error') {
          result.error = 'Preview failed';
          complete.resolve();
        } else if (message?.type === 'ship-preview-skin-result') {
          result.applied = message.ok && message.activeSkinId === skin;
          complete.resolve();
        } else if (message?.type?.startsWith('ship-preview-snapshot')) {
          result.snapshot = Boolean(message.image);
          result.bounds = message.bounds;
          if (message.image) {
            fs.writeFileSync(path.join(work, `${id}.webp`), Buffer.from(message.image.split(',')[1], 'base64'));
          }
          complete.resolve();
        } else if (message?.hullMs) {
          Object.assign(result, message);
          if (fitting || benchmark || framingOnly) complete.resolve();
        }
      } };
      send('Page.navigate', { url: `${origin}/audit?trial=${trial}&ship=${encodeURIComponent(id)}${fitting ? '&fitting=1' : ''}${skin ? '&skin=' + encodeURIComponent(skin) : ''}` });
      const timer = setTimeout(complete.resolve, renderTimeout);
      await complete.promise;
      clearTimeout(timer);
      active = undefined;
      send('Page.navigate', { url: 'about:blank' });
      await delay(250);
      runs.push({ ...result, missing: [...attempts.get(id)].filter(name => !resources[name]), logs: [...logs] });
      console.log(selection, result.error ?? (result.hullMs ? `${Math.round(result.hullMs)} ms` : 'Timed out'),
        skin ? (result.applied ? 'SKIN applied' : 'SKIN failed') : result.snapshot ? 'snapshot' : '',
        runs.at(-1).missing.length, 'missing');
      const suffix = `${localOnly ? '-offline' : ''}${fitting ? '-fitting' : ''}`;
      fs.writeFileSync(path.join(work, `audit${suffix}-${process.pid}.json`), JSON.stringify({ runs, resources }, null, 2));
    }
    socket.close();
  } finally {
    browser.kill();
    server.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
