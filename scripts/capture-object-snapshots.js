const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdir, mkdtemp, readFile, realpath, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { openDevTools, waitFor } = require('./browser-regressions');
const { startBrowserHost } = require('../js/browser-host');
const { createShipPreviewHost } = require('../js/ship-preview-host');
const configurations = require('../assets/ships/ship_preview/ships.json');

const workspace = path.resolve(__dirname, '..');
const output = path.join(workspace, 'assets/ships/object_snapshots');
const prefix = 'data:image/webp;base64,';
const hasTransparency = bytes => bytes.toString('ascii', 12, 16) === 'VP8X' && Boolean(bytes[20] & 0x10);
const groups = new Map();
for (const [id, entry] of Object.entries(configurations)) {
  if (!id.startsWith('object-')) continue;
  const config = { ...configurations[entry.model], ...entry };
  if (config.illustration) continue;
  const { name, typeId, example, structureFaction, model, ...view } = config;
  const key = JSON.stringify(Object.fromEntries(Object.entries(view).sort(([a], [b]) => a.localeCompare(b))));
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(id);
}

async function main() {
  const browser = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'eve-object-snapshots-'));
  const profile = path.join(temporary, 'chrome');
  const preview = createShipPreviewHost(workspace, path.join(temporary, 'resources'), fetch);
  const host = await startBrowserHost(workspace, undefined, preview, undefined, undefined, undefined, undefined, { port: 0 });
  const origin = `http://127.0.0.1:${host.address().port}`;
  const child = spawn(browser, ['--headless=new', '--enable-unsafe-swiftshader', '--disable-background-networking',
    '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0', '--window-size=640,560', `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore', windowsHide: true });
  const exited = once(child, 'exit');
  const manifest = {};
  const failed = [];
  const requestedId = process.argv[2];
  const refreshGlow = requestedId === '--refresh-glow';
  try {
    await mkdir(output, { recursive: true });
    const port = await waitFor(async () => Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]), 'Chrome inspector');
    const endpoint = `http://127.0.0.1:${port}`;
    const jobs = [...groups.values()].filter(ids => !requestedId || refreshGlow || ids.includes(requestedId));
    if (!jobs.length) throw new Error(`No modeled object named ${requestedId}`);
    const total = jobs.length;
    let completed = 0;
    async function captureNext() {
      for (let ids; (ids = jobs.shift());) {
        const cached = ids.find(id => existsSync(path.join(output, id + '.webp')));
        const config = configurations[cached ?? ids[0]];
        const planetPath = (config.planet ?? configurations[config.model]?.planet)?.resPath ?? '';
        const refresh = refreshGlow && /\/sun\/|\/tg_kspace\/lava_/.test(planetPath);
        if (cached && !refresh && hasTransparency(await readFile(path.join(output, cached + '.webp')))) {
          for (const id of ids) manifest[id.slice(7)] = cached;
          completed++;
          continue;
        }
        const id = cached ?? ids[0];
        const tab = await fetch(endpoint + '/json/new?about:blank', { method: 'PUT' }).then(response => response.json());
        const { send, evaluate, close } = await openDevTools(tab.webSocketDebuggerUrl);
        try {
          await send('Page.enable');
          const url = origin + '/assets/ships/ship_preview/index.html?audit=1&snapshot=1&objectSnapshot=1&ship=' + id;
          await send('Page.navigate', { url });
          const image = await waitFor(() => evaluate('window.eveCapturedObjectSnapshot'), id, 35_000);
          if (!image.startsWith(prefix)) throw new Error('Renderer returned no snapshot');
          const bytes = Buffer.from(image.slice(prefix.length), 'base64');
          if (!hasTransparency(bytes)) throw new Error('Renderer returned an opaque snapshot');
          await writeFile(path.join(output, id + '.webp'), bytes);
          for (const modelId of ids) manifest[modelId.slice(7)] = id;
          console.log(`Captured ${++completed}/${total} — ${configurations[id].name}`);
        } catch (error) {
          failed.push(id);
          const stage = await evaluate("performance.getEntriesByType('mark').at(-1)?.name").catch(() => undefined);
          console.warn(id, configurations[id].name, error.message, stage ?? '');
        } finally {
          close();
          await fetch(endpoint + '/json/close/' + tab.id).catch(() => {});
        }
      }
    }
    await captureNext();
    if (!requestedId || refreshGlow) await writeFile(path.join(workspace, 'data/object-snapshots.js'),
      'window.eveObjectSnapshots = ' + JSON.stringify(manifest, null, 2) + ';\n');
    console.log(`${Object.keys(manifest).length} objects mapped. ${failed.length} capture groups failed.`);
    if (failed.length) process.exitCode = 1;
  } finally {
    child.kill();
    await exited.catch(() => {});
    host.closeAllConnections();
    await new Promise(resolve => host.close(resolve));
    const resolved = await realpath(temporary);
    const tempRoot = await realpath(os.tmpdir());
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('eve-object-snapshots-')) {
      await rm(resolved, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
