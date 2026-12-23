const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, readFile, realpath, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { bundleStartupData } = require('./bundle-startup-data');
const { startBrowserHost } = require('../js/browser-host');
const { createCombatMapService } = require('../js/combat-map-service');
const { createLocalFitLibrary } = require('../js/local-fit-library');
const { createShipPreviewHost } = require('../js/ship-preview-host');

const workspace = path.resolve(__dirname, '..');
const chrome = process.env.CHROME_PATH ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(existsSync);

async function waitFor(check, label, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let recentError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      recentError = error;
    }
    await pause(50);
  }
  throw new Error(`Timed out waiting for ${label}`, { cause: recentError });
}

async function openDevTools(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let count = 0;
  const calls = new Map();
  const exceptions = [];
  socket.addEventListener('close', () => {
    for (const { timer, reject } of calls.values()) {
      clearTimeout(timer);
      reject(new Error('DevTools connection closed'));
    }
    calls.clear();
  });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const pending = calls.get(message.id);
    if (pending) {
      calls.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails;
      exceptions.push(detail.exception?.description ?? detail.text);
    }
  });
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++count;
    const timer = setTimeout(() => {
      calls.delete(id);
      reject(new Error(`Chrome did not answer ${method}`));
    }, 25_000);
    calls.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    }
    return result.result.value;
  };
  return { send, evaluate, exceptions, close: () => socket.close() };
}

function combatFixture(directory) {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const mails = Array.from({ length: 120 }, (_, index) => ({
    killmail_id: 901001 + index, killmail_time: new Date(now - 1000 * (index + 1)).toISOString(),
    solar_system_id: 30000142, victim: { ship_type_id: 81040, damage_taken: 1250, items: [] }, attackers: []
  }));
  return createCombatMapService(directory, async url => {
    if (url.endsWith('/api/kills/')) return Response.json(mails);
    if (url.endsWith('/sequence.json')) return Response.json({ sequence: 1000 });
    return new Response(null, { status: 404 });
  }, () => now);
}

async function exerciseBrowser(origin, entry, profile, calls) {
  const child = spawn(chrome, [
    '--headless=new', '--no-first-run', '--disable-background-networking', '--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-port=0',
    '--window-size=1280,900', `--user-data-dir=${profile}`, 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' });
  const exited = once(child, 'exit');
  let devtools;
  try {
    const port = await waitFor(async () => Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]), 'Chrome debugging port');
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    devtools = await openDevTools(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    const { send, evaluate, exceptions } = devtools;
    const ready = (expression, label) => waitFor(() => evaluate(expression), label);
    const visible = selector => ready(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`, selector);
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      if (location.origin !== ${JSON.stringify(origin)} || window !== window.top) return;
      performance.setResourceTimingBufferSize(4000);
      const api = (name, value = null) => fetch('/api/' + name, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value)
      }).then(response => response.json());
      window.eveCharacters = { load: () => api('load'), refresh: id => api('refresh', id) };
      window.eveLocalFits = value => api('local-fits', value);
      window.regressionHidden = true;
      Object.defineProperty(document, 'hidden', { get: () => window.regressionHidden });
      window.setRegressionVisibility = hidden => {
        window.regressionHidden = hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      };
    })()` });
    const initialCalls = calls.ticker;
    await send('Page.navigate', { url: origin + entry });
    await visible('.database-choices');
    await ready('activeLinkedProfile()?.id===90000771', 'fixture pilot');
    assert.equal(calls.ticker, initialCalls);
    assert.equal(await evaluate('document.hidden'), true);
    await evaluate('setRegressionVisibility(false)');
    await visible('.home-kill-ticker .combat-killmail-button');
    assert.equal(calls.ticker, initialCalls + 1);
    assert.equal(await evaluate("document.querySelectorAll('.home-kill-ticker .combat-killmail-button').length"), 15);
    assert.match(await evaluate("document.querySelector('.home-kill-ticker [role=status]').textContent"), /120 reported kills/);
    await click('.home-kill-ticker .combat-killmail-button');
    await visible('.combat-killmail[open]');
    const frameSelector = '.combat-killmail[open] iframe:not([inert])';
    await ready(`document.querySelector(${JSON.stringify(frameSelector)})?.contentWindow?.performance.getEntriesByName('ship-preview-hull-ready').length`, 'killmail hull');
    await evaluate(`(() => {
      const child = document.querySelector(${JSON.stringify(frameSelector)}).contentWindow;
      const gl = child.tw2.device.gl;
      window.previewCleanup = { pagehide: 0, contextLoss: 0 };
      child.addEventListener('pagehide', () => previewCleanup.pagehide++);
      const getExtension = gl.getExtension.bind(gl);
      gl.getExtension = name => {
        const extension = getExtension(name);
        if (name !== 'WEBGL_lose_context' || !extension) return extension;
        return { loseContext() { previewCleanup.contextLoss++; extension.loseContext(); } };
      };
    })()`);
    await evaluate("document.querySelector('.combat-killmail[open]').close()");
    await ready('previewCleanup.pagehide === 1 && previewCleanup.contextLoss === 1', 'preview cleanup');

    await evaluate("showDatabase('item-list',false,34)");
    await visible('#item-tab-industry');
    await click('#item-tab-industry');
    await visible('[data-required-for-search]');
    await evaluate(`(() => {
      const search=document.querySelector('[data-required-for-search]');
      search.value='Rifter';
      search.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    const recipe = '[data-required-for-material="34"] [data-related-item]';
    await visible(recipe);
    await ready("!document.querySelector('[data-required-for-status]').textContent", 'filtered recipes');
    await click(recipe);
    await ready('currentRoute.itemSelection!==34', 'recipe navigation');
    await click('#back-button');
    await ready(`currentRoute.itemSelection===34 && document.querySelector('[data-required-for-search]')?.value==='Rifter' && !!document.querySelector(${JSON.stringify(recipe)})`, 'restored recipe search');
    assert.equal(await evaluate("document.getElementById('item-tab-industry').getAttribute('aria-selected')"), 'true');

    for (const [view, prefix, query] of [['item-list', 'item', 'Projectile'], ['blueprint-list', 'item', 'Blueprint'], ['module-list', 'module', 'I']]) {
      await evaluate(`showDatabase(${JSON.stringify(view)},false)`);
      const results = `[data-${prefix}-results]`;
      await visible(results + ' button');
      const snapshot = () => evaluate(`({
        search:document.getElementById('${prefix}-catalogue-search').value,
        category:document.getElementById('${prefix}-catalogue-category').value,
        scroll:document.querySelector('${results}').scrollTop
      })`);
      await evaluate(`(() => {
        const category=document.getElementById('${prefix}-catalogue-category');
        category.selectedIndex=1; category.dispatchEvent(new Event('change'));
        const search=document.getElementById('${prefix}-catalogue-search');
        search.value=${JSON.stringify(query)}; search.dispatchEvent(new Event('input'));
        document.querySelector('${results}').scrollTop=180;
      })()`);
      const before = await snapshot();
      await evaluate("showDatabase('skill-list')");
      await click('#back-button');
      await ready(`currentRoute.view===${JSON.stringify(view)} && !!document.querySelector('${results} ul')`, `Back to ${view}`);
      assert.deepEqual(await snapshot(), before, view);
    }

    await evaluate("showDatabase('skill-training',false)");
    await visible('[data-magic-level="IV"]');
    await click('[data-magic-level="IV"]');
    await click('[data-magic-level="V"]');
    const goals = await evaluate('loadTrainingPlan().goals');
    assert.ok(goals.length > 0);
    assert.equal(new Set(goals.map(goal => goal.id)).size, goals.length);
    assert.ok(goals.every(goal => goal.level === 5));
    await click('[data-pilot-id="eve-90000772"]');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), []);
    await click('[data-pilot-id="eve-90000771"]');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), goals);
    await send('Page.reload');
    await ready('activeLinkedProfile()?.id===90000771', 'reloaded pilot');
    await evaluate("showDatabase('skill-training',false)");
    await visible('#training-sequence-title');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), goals);

    await evaluate("showDatabase('ship-fitting',false)");
    await visible('#open-fit-library');
    await ready('sharedSavedFits?.length===1600', 'fixture fitting library');
    await click('#open-fit-library');
    await evaluate(`(() => {
      const source=document.getElementById('fit-library-source');
      source.value='local'; source.dispatchEvent(new Event('change'));
      const query=document.getElementById('fit-library-search');
      query.value='Raven'; query.dispatchEvent(new Event('input'));
    })()`);
    assert.equal(await evaluate("document.querySelectorAll('[data-select-fit]').length"), 60);
    await click('[data-more-fits]');
    assert.equal(await evaluate("document.querySelectorAll('[data-select-fit]').length"), 120);
    await evaluate(`(() => {
      const query=document.getElementById('fit-library-search');
      query.value='fixture 1501'; query.dispatchEvent(new Event('input'));
    })()`);
    await click('[data-select-fit="fixture-1501"]');
    assert.equal(await evaluate("document.querySelector('#fit-library-details h4').textContent"), 'Fleet fixture 1501');
    await click('#fit-library-open');
    await ready("fittingDraft.hull==='Raven'", 'opened saved Raven');
    await visible('#fit-editor');
    await ready("!!document.querySelector('.fit-readout-values:not([hidden])')?.textContent.trim()", 'saved fit stats');
    assert.equal(await evaluate("performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.startsWith('/js/ships-directory'))"), false);
    await evaluate("showCatalog()");
    await visible('#ship-list [data-open]');
    await evaluate(`(() => {
      const search=document.getElementById('search');
      search.value='punisher'; search.dispatchEvent(new Event('input'));
    })()`);
    await click('#ship-list [data-open="punisher"]');
    await click('#back-button');
    assert.equal(await evaluate("document.getElementById('search').value"), 'punisher');
    await evaluate("showDatabase('combat-map',false)");
    await visible('.combat-map canvas');
    await ready("!!document.querySelector('.combat-map canvas')?.width", 'Combat Map canvas');
    assert.deepEqual(exceptions, []);
    console.log(`Passed ${entry} — ticker, preview cleanup, catalogue Back, Training persistence, Fitting, Ships and Combat Map`);
  } finally {
    devtools?.close();
    child.kill();
    await exited.catch(() => {});
  }
}

async function main() {
  if (!chrome) throw new Error('Chrome was not found. Set CHROME_PATH to its executable.');
  bundleStartupData();
  const parent = await realpath(os.tmpdir());
  const directory = await mkdtemp(path.join(parent, 'eve-browser-regression-'));
  let server;
  try {
    const pilot = id => ({
      id, name: `Test pilot ${id}`, updatedAt: new Date().toISOString(), totalSkillPoints: 0, skills: [], queue: [],
      attributes: { intelligence: 22, memory: 21, perception: 20, willpower: 20, charisma: 19 }
    });
    const profiles = [pilot(90000771), pilot(90000772)];
    const fittingLibrary = createLocalFitLibrary(path.join(directory, 'fits.json'));
    fittingLibrary({
      action: 'load', legacy: Array.from({ length: 1600 }, (_, i) => ({
        id: `fixture-${i}`, name: `Fleet fixture ${String(i).padStart(4, '0')}`,
        hull: ['Punisher', 'Raven', 'Dominix', 'Thanatos'][i % 4], slots: Array(7).fill('')
      }))
    });
    const combatActivity = combatFixture(path.join(directory, 'combat'));
    const full = await waitFor(() => {
      const result = combatActivity({ hours: 1 });
      return result.kills.length && result;
    }, 'fixture combat feed');
    const calls = { ticker: 0 };
    const preview = createShipPreviewHost(workspace, path.join(directory, 'preview'), async () => new Response(null, { status: 404 }));
    server = await startBrowserHost(workspace, async () => ({ data: { profiles, clientId: 'browser-regression' } }),
      preview, fittingLibrary, undefined, request => {
        if (request.ticker) calls.ticker++;
        return combatActivity(request);
      }, undefined, { port: 0 });
    const limited = await waitFor(() => {
      const result = combatActivity({ hours: 1, live: true, ticker: true });
      return !result.loading && result;
    }, 'limited ticker feed');
    assert.equal(limited.killCount, full.kills.length);
    assert.deepEqual(limited.kills, full.kills.slice(0, 15));
    console.log(`Ticker fixture payload ${Buffer.byteLength(JSON.stringify(full))} → ${Buffer.byteLength(JSON.stringify(limited))} bytes`);
    const origin = `http://127.0.0.1:${server.address().port}`;
    await exerciseBrowser(origin, '/index.html', path.join(directory, 'source-chrome'), calls);
    await exerciseBrowser(origin, '/index.bundled.html', path.join(directory, 'bundled-chrome'), calls);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    const resolved = await realpath(directory);
    if (path.dirname(resolved) !== parent || !path.basename(resolved).startsWith('eve-browser-regression-')) {
      throw new Error('Unexpected browser regression directory');
    }
    await rm(resolved, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
  }
}

module.exports = { openDevTools, waitFor };

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
