// Exercise the production preview in a clean, isolated browser. Log resource names
// at the HTTP boundary, including loads initiated by the engine's workers.
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createShipPreviewHost, previewPath, sendPreviewResponse } = require('../../js/ship-preview-host');

const root = path.resolve(__dirname, '../..');
const folder = path.join(root, previewPath);
const ships = require(path.join(folder, 'ships.json'));
const resources = require(path.join(folder, 'resources.json'));
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(fs.existsSync);
if (!chrome) throw Error('Set CHROME_PATH to the test browser executable.');
const [output, client, ...selection] = process.argv.slice(2);
if (!output || !client) throw new Error('Usage: node scripts/artwork/audit-model-resources.js <output> <ResFiles or -> [model ids]');
fs.mkdirSync(output, { recursive: true });
const log = path.resolve(output, 'results.jsonl');
if (fs.existsSync(log) || fs.existsSync(path.resolve(output, 'used.txt'))) throw Error('Use a fresh output directory for each audit');
const work = fs.mkdtempSync(path.resolve(output, 'profile-'));
const solar = selection[0] === '--solar';
const objectsOnly = selection[0] === '--objects';
const hullsOnly = selection[0] === '--hulls';
const fittingOnly = selection[0] === '--fitting';
const billboards = selection[0] === '--billboards';
const network = new Set();
const serve = createShipPreviewHost(root, work, async url => {
  network.add(url);
  throw Error('Unexpected network request');
}, process.env.AUDIT_PACK_DIRECTORY, client === '-' ? null : path.resolve(client));
const files = new Set();
const missing = new Set();
const used = new Map();
const entries = [];
for (const [id, entry] of Object.entries(ships)) {
  const object = id.startsWith('object-');
  if ((objectsOnly && !object) || ((hullsOnly || fittingOnly) && object)) continue;
  if (!objectsOnly && !hullsOnly && !fittingOnly && selection.length && !selection.includes(id)) continue;
  if (entry.model && (!selection.length || objectsOnly)) {
    // These entries change catalogue labels only. Fail if an alias gains a model override.
    if (!ships[entry.model] || Object.keys(entry).some(k => !['name', 'typeId', 'model', 'structureFaction', 'example'].includes(k))) {
      throw Error('Check model alias ' + id);
    }
    continue;
  }
  const skinsFile = path.join(folder, 'skins', id + '.json');
  const skins = fs.existsSync(skinsFile) ? JSON.parse(fs.readFileSync(skinsFile)) : entry.skins || {};
  entries.push({ id, skins: hullsOnly || fittingOnly ? [] : Object.keys(skins), fitting: fittingOnly });
}
if (solar) {
  const source = fs.readFileSync(path.join(folder, 'solar-system-preview.js'), 'utf8').split(']);')[0];
  const structures = new Map([...source.matchAll(/\[(\d+), "([^"]+)"/g)].map(m => [m[2], Number(m[1])]));
  const nebulae = fs.readFileSync(path.join(root, 'data/solar-nebulae.js'), 'utf8');
  const skies = [...new Set(nebulae.match(/res:[^"]+\.dds/g))];
  if (!structures.size || !skies.length) throw Error('Empty Solar System catalogue');
  const types = [...structures.values()];
  for (let i = 0; i < Math.max(types.length, skies.length); i++) {
    if (selection.length > 1 && !selection.slice(1).includes(String(types[i]))) continue;
    entries.push({ id: 'solar-' + i, skins: [], typeId: types[i], background: skies[i] });
  }
}
if (billboards) {
  // Billboard controllers choose a random visual. Enumerate the real playlists
  // on loaded objects, then ask the engine to load each choice and its children.
  const choices = new Set();
  for (const directory of selection.slice(1)) {
    const trace = fs.readFileSync(path.join(directory, 'used.txt'), 'utf8').trim().split('\n');
    for (const name of trace) {
      if (!name.endsWith('.black')) continue;
      const data = fs.readFileSync(path.join(folder, 'resources', resources[name])).toString('latin1').toLowerCase();
      for (const match of data.matchAll(/res:\/(dx9\/model\/shared\/fx\/advertisement\/[a-z0-9_./-]+)\.(?:red|black)\x00/g)) {
        choices.add(match[1] + '.black');
      }
    }
  }
  const paths = [...choices].sort();
  for (let i = 0; i < paths.length; i += 10) {
    entries.push({ id: 'object-11', skins: [], effects: paths.slice(i, i + 10) });
  }
}
if (!entries.length) throw Error('No models selected');
if (!selection.length || fittingOnly) {
  for (const background of ['amarr', 'caldari', 'gallente', 'minmatar']) entries.push({ id: 'raven', skins: [], background });
  for (const subsystems of ['1111','2222','3333']) entries.push({ id: 'tengu', skins: [], subsystems, fitting: true });
}
let cursor = 0, count = 0;
const started = Date.now();
const done = Promise.withResolvers();
const audit = async () => {
  async function run({id, skins, fitting, subsystems, background, typeId, effects}) {
    const frame = document.createElement('iframe');
    frame.width = 150;
    frame.height = 130;
    const query = new URLSearchParams({ ship: id });
    const system = id.startsWith('solar-');
    if (system) {
      query.delete('ship');
      query.set('solar', '1');
    }
    else {
      // Skip continuous idle animation between loads. The viewer still draws its
      // initial frame, and we draw each SKIN explicitly once it has been applied.
      frame.style.position = 'absolute';
      frame.style.top = '-500px';
    }
    if (fitting) query.set('fitting', '1');
    if (subsystems) query.set('subsystems', subsystems);
    if (background) query.set('background', background);
    const errors = [];
    let skyLoaded = false;
    let structureLoaded = false;
    let pending;
    function receive(event) {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.type === 'solar-scene-listening') {
        const objects = [{ id: 1, name: 'Planet', kind: 'planet', typeId: 11, position: [1,0,0], radius: 3000 }];
        if (typeId) objects.push({ id: 2, name: 'Structure', kind: 'stargate', typeId, position: [2,0,2] });
        event.source.postMessage({ type: 'solar-scene-start', objects, background }, location.origin);
      }
      if (event.data?.type === 'solar-scene-background') skyLoaded = event.data.background === background;
      if (event.data?.type === 'solar-scene-error') pending(false);
      if (event.data?.type === 'solar-scene-ready') {
        if (typeId) {
          const scene = event.source.tny.GetScene();
          const add = scene.AddObject.bind(scene);
          scene.AddObject = (...args) => { structureLoaded = true; return add(...args); };
          event.source.postMessage({ type: 'solar-scene-focus', value: 2 }, location.origin);
        }
        pending(true);
      }
      if (event.data === 'ship-preview-ready') pending(true);
      if (event.data === 'ship-preview-error') pending(false);
      if (event.data?.type === 'ship-preview-skin-result') pending(event.data.ok);
    }
    window.addEventListener('message', receive);
    function wait(start) {
      return new Promise(resolve => {
        const timer = setTimeout(() => resolve('timeout'), 60000);
        pending = value => { clearTimeout(timer); resolve(value); };
        start();
      });
    }
    try {
      const loaded = await wait(() => {
        frame.src = '/assets/ships/ship_preview/index.html?' + query;
        document.body.append(frame);
      });
      if (loaded !== true) return { errors: [id + ': ' + loaded], applied: 0 };
      const win = frame.contentWindow;
      const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
      if (effects) {
        for (const name of effects) {
          try {
            const effect = await win.tw2.Fetch('res:/' + name);
            if (!effect) throw Error('No effect');
            await win.tw2.Watch(effect);
          } catch (e) { errors.push(name + ' ' + e.message); }
        }
      }
      if (system) {
        for (let i = 0; i < 1200 && (!skyLoaded || (typeId && !structureLoaded)); i++) await delay(50);
        if (!skyLoaded) errors.push('Background failed: ' + background);
        if (typeId && !structureLoaded) errors.push('Structure failed: ' + typeId);
      }
      await delay(100);
      for (let i = 0; i < 120 && win.tw2?.resMan.pendingLoads; i++) await delay(50);
      let applied = 0;
      for (const skinId of skins) {
        const ok = await wait(() => win.postMessage({ type: 'ship-preview-skin', skinId }, location.origin));
        if (ok === true) {
          applied++;
          win.tny.Render(0);
        }
        else errors.push(id + ':' + skinId + ' ' + ok);
        if (ok === 'timeout') break;
      }
      return { errors, applied };
    } finally {
      window.removeEventListener('message', receive);
      frame.remove();
    }
  }
  for (;;) {
    const response = await fetch('/next', { cache: 'no-store' });
    if (response.status === 204) return;
    const item = await response.json();
    let result;
    try { result = await run(item); }
    catch (e) { result = { errors: [String(e)] }; }
    await fetch('/result', { method: 'POST', body: JSON.stringify({ ...item, skins: item.skins.length, ...result }) });
  }
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><body><script>const audit = ' + audit + '; for(let i=0;i<' + (solar ? 2 : 3) + ';i++)audit();</script>');
      return;
    }
    if (url.pathname === '/next') {
      if (cursor >= entries.length) return res.writeHead(204).end();
      res.end(JSON.stringify(entries[cursor++]));
      return;
    }
    if (url.pathname === '/result') {
      const data = [];
      for await (const chunk of req) data.push(chunk);
      const result = JSON.parse(Buffer.concat(data).toString());
      fs.appendFileSync(log, JSON.stringify(result) + '\n');
      count++;
      if (count % 20 === 0 || result.errors.length || count === entries.length) {
        console.log(count, '/', entries.length, Math.round((Date.now() - started) / 1000), 'seconds', used.size, 'resources', missing.size, 'missing', result.errors.slice(0, 2));
        fs.writeFileSync(path.resolve(output, 'requests.json'), JSON.stringify({
          used: [...used.keys()].sort(), missing: [...missing].sort(), network: [...network].sort()
        }, null, 2));
      }
      res.end();
      if (count === entries.length) done.resolve();
      return;
    }
    if (!url.pathname.startsWith(previewPath)) return res.writeHead(404).end();
    const file = decodeURIComponent(url.pathname.slice(previewPath.length));
    if (file.startsWith('res/')) {
      const name = file.slice(4).toLowerCase();
      const key = resources[name];
      if (!key) {
        missing.add(name);
        return res.writeHead(404).end();
      }
      const result = await serve(previewPath + file, 'GET', null, req.headers);
      if (!result.ok && result.status !== 304) {
        missing.add(name);
        await sendPreviewResponse(res, result, true);
        return;
      }
      used.set(name, key);
      if (!files.has(key)) {
        files.add(key);
        fs.appendFileSync(path.resolve(output, 'used.txt'), name + '\n');
      }
      await sendPreviewResponse(res, result, true);
      return;
    }
    const result = await serve(previewPath + file, 'GET', url.searchParams.get('ship'), req.headers);
    if (!result.ok && result.status !== 304) missing.add(file);
    await sendPreviewResponse(res, result, true);
  } catch (e) {
    if (req.aborted || res.destroyed) return;
    if (!res.headersSent) res.writeHead(500);
    res.end();
    done.reject(e);
  }
});
async function main() {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const browser = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir=' + work, 'http://127.0.0.1:' + server.address().port], {
    env: { ...process.env, TEMP: work, TMP: work, TMPDIR: work },
    windowsHide: true, stdio: 'ignore'
  });
  const closed = once(browser, 'close');
  try {
    await Promise.race([done.promise, once(browser, 'exit').then(() => { throw Error('Audit browser exited early'); })]);
    // The engine also probes names that don't exist in the game index.
    // Keep them visible in the report, distinct from missing catalogue files.
    const failures = fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse)
      .filter(r => r.errors.length || r.applied !== r.skins);
    const unavailable = [...missing].filter(name => Object.hasOwn(resources, name) || !/^.+\.(dds|black|sm_hi|gr2|webm)$/.test(name));
    if (network.size || unavailable.length || failures.length) process.exitCode = 1;
  } finally {
    browser.kill();
    server.closeAllConnections();
    server.close();
    await closed;
    // Only the per-run Chrome profile and downloaded cache are disposable.
    // The request list and results live alongside the profile.
    await fs.promises.rm(work, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
