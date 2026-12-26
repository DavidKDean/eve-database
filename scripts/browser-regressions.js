const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdir, mkdtemp, readFile, realpath, rm } = require('node:fs/promises');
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
  // A synchronous WebGL draw on a CPU runner also blocks unrelated DevTools calls.
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++count;
    const timer = setTimeout(() => {
      calls.delete(id);
      const request = method === 'Runtime.evaluate' ? ' (' + params.expression.trim().slice(0, 120) + ')' : '';
      reject(new Error(`Browser did not answer ${method}${request}`));
    }, 70_000);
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
    solar_system_id: 30000142, victim: { ship_type_id: 81040, damage_taken: 1250, items: [],
      ...(index < 3 && { position: { x: index === 2 ? -500_000_000_000 : 500_000_000_000, y: 100_000_000_000, z: -500_000_000_000 } })
    }, attackers: []
  }));
  mails.push({ ...mails[0], killmail_id: 902001, killmail_time: new Date(now - 7 * 3_600_000).toISOString() });
  return createCombatMapService(directory, async url => {
    if (url.endsWith('/api/kills/') || url.endsWith('/solarSystemID/30000142/pastSeconds/21600/')) return Response.json(mails);
    if (url.endsWith('/sequence.json')) return Response.json({ sequence: 1000 });
    return new Response(null, { status: 404 });
  }, () => now);
}

// Chrome writes importer scratch directories outside --user-data-dir. Keep them
// in the same disposable workspace, even when the caller sets TEMP to the repo.
async function createBrowserWorkspace(prefix) {
  const build = path.join(workspace, '.build');
  await mkdir(build, { recursive: true });
  const parent = await realpath(build);
  const directory = await mkdtemp(path.join(parent, prefix));
  return {
    directory,
    env: { ...process.env, TEMP: directory, TMP: directory, TMPDIR: directory },
    async cleanup() {
      const resolved = await realpath(directory);
      if (resolved !== directory || path.dirname(resolved) !== parent) {
        throw new Error('Unexpected browser test directory');
      }
      await rm(resolved, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
    }
  };
}

async function exerciseBrowser(origin, entry, sandbox, calls, missingResources) {
  const profile = path.join(sandbox.directory, entry === '/index.html' ? 'source-chrome' : 'bundled-chrome');
  const child = spawn(chrome, [
    // Use the same WebGL backend on virtual Windows hosts as on headless development machines.
    '--use-angle=swiftshader',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--headless=new', '--no-first-run', '--disable-background-networking', '--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-port=0',
    '--window-size=1280,900', `--user-data-dir=${profile}`, 'about:blank'
  ], { env: sandbox.env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = once(child, 'exit');
  let startupLog = '';
  const captureStartup = chunk => { startupLog = (startupLog + chunk).slice(-4096); };
  child.stderr.setEncoding('utf8').on('data', captureStartup);
  let devtools;
  try {
    // A failed Crashpad launch can terminate Chrome before it creates DevToolsActivePort.
    const port = await waitFor(async () => {
      if (child.exitCode !== null || child.signalCode) return 'exited';
      const portFile = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
      return Number(portFile.split('\n')[0]);
    }, 'Chrome debugging port');
    child.stderr.off('data', captureStartup);
    if (port === 'exited') {
      throw new Error(`Browser exited before opening the debugging port (${child.signalCode ?? child.exitCode}).\n${startupLog.trim()}`);
    }
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    devtools = await openDevTools(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    const { send, evaluate, exceptions } = devtools;
    const ready = (expression, label) => waitFor(() => evaluate(expression), label);
    // Offline 3D startup can exceed the normal UI deadline on software WebGL.
    const waitForHull = async (selector, label) => {
      const result = await waitFor(() => missingResources.size || evaluate(
        `document.querySelector(${JSON.stringify(selector)})?.contentWindow?.performance.getEntriesByName('ship-preview-hull-ready').length`
      ), label, 45_000);
      assert.ok(result && !missingResources.size, 'Missing offline resources for ' + label + ': ' + [...missingResources].join(', '));
    };
    const visible = selector => ready(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`, selector);
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    async function waitForSolarScene(label, expectedPlanets) {
      // Context loss removes the iframe. Stop waiting as soon as the view switches to 2D.
      const started = Date.now();
      const result = await waitFor(() => evaluate(`(() => {
        const view = document.querySelector('[data-solar-view]:not([hidden])');
        const count = view?.querySelector('.solar-system-scene')?.dataset.loadedPlanets;
        if (count !== undefined) return { planets: Number(count) };
        if (view?.querySelector('[data-solar-markers]:not([hidden])')) {
          return { error: view.querySelector('.solar-scene-status')?.textContent || '2D fallback' };
        }
        return null;
      })()`), label, 70_000);
      if (result.error) throw new Error(`${label} after ${Date.now() - started} ms: ${result.error}`);
      if (expectedPlanets === undefined) assert.ok(result.planets > 0, label);
      else assert.equal(result.planets, expectedPlanets, label);
    }
    async function checkNavigation(selector) {
      const frame = `document.querySelector(${JSON.stringify(selector)})`;
      const pose = `(() => {
        const camera = ${frame}.contentWindow.tny.GetCamera();
        const { rotationX, rotationY, poi, distance } = camera.GetControlValues();
        return [rotationX, rotationY, ...poi, distance * Math.tan(camera.fov * Math.PI / 360)];
      })()`;
      const [x, y] = await evaluate(`(() => {
        ${frame}.scrollIntoView({ block: 'center' });
        const rect = ${frame}.getBoundingClientRect();
        return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)];
      })()`);
      async function drag(button, buttons) {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + 15, y: y + 15, button, buttons });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + 15, y: y + 15, button, buttons: 0, clickCount: 1 });
      }
      const initial = await evaluate(pose);
      await drag('left', 1);
      const rotated = await evaluate(pose);
      for (const axis of [0, 1]) {
        assert.ok(Math.abs(rotated[axis] - initial[axis] - 0.12) < 1e-6, `${selector} drag axis ${axis} moved by ${rotated[axis] - initial[axis]}`);
      }
      await drag('right', 2);
      const panned = await evaluate(pose);
      assert.deepEqual(panned.slice(0, 2), rotated.slice(0, 2), selector + ' pan preserves rotation');
      assert.notDeepEqual(panned.slice(2, 5), initial.slice(2, 5), selector + ' right drag pans');
      await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100 });
      await ready(`${pose}[5] < ${panned[5]}`, selector + ' wheel up zooms in');
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Home', code: 'Home' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Home', code: 'Home' });
      const restored = await evaluate(pose);
      // A reset can finish centering and sizing the hull after the first frame.
      assert.deepEqual(restored.slice(0, 2), initial.slice(0, 2), selector + ' Home restores rotation');
      assert.notDeepEqual(restored.slice(2, 5), panned.slice(2, 5), selector + ' Home clears pan');
      await evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
      console.log(`Passed ${entry} - rotation, pan, zoom and reset for ${selector}`);
    }
    await send('Page.enable');
    await send('Runtime.enable');
    // Hosted Windows profiles can disable motion. Test both settings explicitly.
    const setMotion = value => send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value }]
    });
    await setMotion('no-preference');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      if (location.origin !== ${JSON.stringify(origin)} || window !== window.top) return;
      performance.setResourceTimingBufferSize(4000);
      const api = (name, value = null) => fetch('/api/' + name, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value)
      }).then(response => response.json());
      window.routeRequests = [];
      // A slow runner can trigger the 15-minute profile refresh during a pilot switch.
      // Keep simulated grants across loads and refreshes, scoped to this browser page.
      const authorizedPilots = new Set();
      const loadPilots = async (action, id) => {
        const result = await api(action, id);
        for (const pilot of result.data?.profiles ?? []) {
          if (authorizedPilots.has(pilot.id)) {
            pilot.canReadLocation = true;
            pilot.canWriteWaypoints = true;
          }
        }
        return result;
      };
      window.eveCharacters = {
        load: () => loadPilots('load'), refresh: id => loadPilots('refresh', id),
        connect: async options => {
          if (options.expectedPilotId == null) {
            return { error: 'Sign-in canceled' };
          }
          authorizedPilots.add(options.expectedPilotId);
          const result = await loadPilots('load');
          return { data: { ...result.data, connectedId: options.expectedPilotId } };
        },
        pilotLocation: async id => {
          window.locationPilotId = id;
          return { data: window.testLocation || { systemId: 30000142, stationName: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant' } };
        },
        sendRoute: route => {
          window.routeRequests.push(route);
          return api('send-route', route);
        }
      };
      window.eveLocalFits = value => api('local-fits', value);
      // Only supply the Settings bridge during startup. The preview tests use browser loading.
      document.addEventListener('DOMContentLoaded', () => { delete window.eveDesktop; }, { once: true });
      window.eveDesktop = {
        getVersion: async () => '1.0.6',
        getVersionStatus: async () => window.versionFixture === 'offline' ? null :
          { latest: window.versionFixture ?? '1.0.6', outdated: Boolean(window.versionFixture) },
        checkForUpdates: async () => {},
        modelPacksLocation: async () => 'Test model packs',
        moveModelPacks: async () => ({}),
        modelPacksProgress: async () => ({ phase: 'idle', fresh: location.pathname === '/index.html' }),
        checkModelPacks: async () => ({ phase: 'available', token: 'fixture', version: '2', files: 3, totalBytes: 1250000 }),
        installModelPacks: async token => {
          window.confirmedPlan = token;
          return { phase: 'installed' };
        }
      };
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
    assert.ok(await evaluate(`(() => {
      const header = document.querySelector('.topbar').getBoundingClientRect();
      const home = document.querySelector('.database-choices').getBoundingClientRect();
      return header.left === home.left && header.right === home.right &&
        header.width > innerWidth - 100;
    })()`), 'Home fills the same usable width as the shared navigation');
    await ready('activeLinkedProfile()?.id===90000771', 'fixture pilot');
    assert.equal(calls.ticker, initialCalls);
    assert.equal(await evaluate('document.hidden'), true);
    await evaluate('setRegressionVisibility(false)');
    await visible('.home-kill-ticker .combat-killmail-button');
    assert.equal(calls.ticker, initialCalls + 1);
    assert.equal(await evaluate("!!document.getElementById('ship-engine-preload')"), false, 'Home starts without a hidden ship engine');
    await click('[data-open-profiles]');
    await visible('#check-model-packs');
    assert.equal(await evaluate(`(() => {
      const heading = document.querySelector('#character-profiles .profile-heading');
      const connect = document.querySelector('#connect-eve-character');
      const button = connect.getBoundingClientRect();
      const title = heading.querySelector('h2').getBoundingClientRect();
      return connect.textContent === 'Connect Another Character' &&
        button.left > title.right && button.right === heading.getBoundingClientRect().right &&
        button.top <= title.bottom && button.bottom >= title.top &&
        !document.querySelector('#open-character-lookup, #character-lookup-dialog');
    })()`), true, 'Character connection is right-aligned beside the Settings title');
    await visible('#app-version[data-state="current"]');
    assert.equal(await evaluate(`(() => {
      const prices = document.querySelector('#market-price-status').getBoundingClientRect();
      const version = document.querySelector('#app-version').getBoundingClientRect();
      return prices.right < version.left && prices.top === version.top;
    })()`), true, 'ESI Prices sits immediately left of the app version');
    assert.equal(await evaluate("document.querySelector('#app-version').textContent"), 'Version 1.0.6');
    assert.equal(await evaluate(`(() => {
      const version = document.querySelector('#app-version');
      updateShipMarketPriceDisplay('current', Date.now());
      const prices = document.querySelector('#market-price-status');
      return ['color', 'backgroundColor', 'borderColor', 'fontSize', 'padding'].every(property =>
        getComputedStyle(version)[property] === getComputedStyle(prices)[property]);
    })()`), true, 'Current version matches the ESI price badge');
    await evaluate("window.versionFixture = '1.0.10'");
    await click('#check-app-updates');
    await visible('#app-version[data-state="outdated"]');
    assert.match(await evaluate("document.querySelector('#app-version').title"), /1\.0\.10/);
    await evaluate("window.versionFixture = 'offline'");
    await click('#check-app-updates');
    await ready("document.querySelector('#app-version').title.includes('Could not verify')", 'offline version check');
    assert.equal(await evaluate("document.querySelector('#app-version').hasAttribute('data-state')"), false);
    await evaluate("delete window.versionFixture");
    await click('#check-app-updates');
    await visible('#app-version[data-state="current"]');
    assert.equal(await evaluate(`document.querySelector('#model-packs-location').getBoundingClientRect().top >
      document.querySelector('#check-model-packs').getBoundingClientRect().bottom`), true, 'Pack path below the controls');
    assert.equal(await evaluate(`(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const portrait = rect('#active-character-portrait');
      const pilot = rect('.profile-pilot-picker');
      const badge = rect('#active-character-clone');
      const refresh = rect('#refresh-character-profile');
      const disconnect = rect('#remove-character-profile');
      const synced = rect('#character-profile-synced');
      const corporation = rect('.profile-organizations > div:first-child');
      return portrait.width === portrait.height && pilot.left > portrait.right &&
        pilot.left === corporation.left && pilot.right === corporation.right && pilot.height === 30 &&
        pilot.bottom <= corporation.top && synced.left >= pilot.right && synced.bottom <= corporation.top &&
        (!badge.width || (badge.left >= portrait.left && badge.top >= portrait.top &&
          badge.right <= portrait.right && badge.bottom <= portrait.top + portrait.height / 2)) &&
        refresh.top >= Math.max(portrait.bottom, badge.bottom) &&
        disconnect.top >= refresh.bottom && refresh.left === portrait.left && refresh.left === disconnect.left &&
        refresh.width === portrait.width && refresh.width === disconnect.width &&
        refresh.height === disconnect.height && refresh.height <= 28;
    })()`), true, 'Portrait with clone badge and actions beside the pilot name and sync time');
    const pilotLayout = () => evaluate(`Array.from(document.querySelectorAll(
      '#active-character-profile, #active-character-clone, .profile-summary-stats .profile-details > div'
    ), el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height];
    })`);
    const originalLayout = await pilotLayout();
    const [, , corporation, alliance, security, points, unallocated, intelligence, ...remaining] = originalLayout;
    const rightEdge = ([left, , width]) => left + width;
    assert.equal(corporation[0], security[0]);
    assert.equal(rightEdge(corporation), rightEdge(points));
    assert.equal(alliance[0], unallocated[0]);
    assert.equal(rightEdge(alliance), rightEdge(intelligence));
    assert.deepEqual(remaining.map(card => card[0]), [security, points, unallocated, intelligence].map(card => card[0]));
    for (const index of [1, 0]) {
      await evaluate(`(() => {
        const picker = document.querySelector('#active-character-profile');
        picker.selectedIndex = ${index};
        picker.dispatchEvent(new Event('change'));
      })()`);
      await ready("document.querySelector('#active-character-name').textContent === document.querySelector('#active-character-profile').selectedOptions[0].textContent", 'selected pilot name');
      assert.deepEqual(await pilotLayout(), originalLayout, 'Changing pilot names keeps the profile cards in place');
    }
    await click('#refresh-character-profile');
    await ready("!document.querySelector('#refresh-character-profile').disabled", 'pilot refresh');
    assert.match(await evaluate("document.querySelector('#character-profile-synced').textContent"), /^Last synced .+/);
    assert.equal(await evaluate("document.querySelector('#character-profile-status').textContent"), '');
    assert.equal(await evaluate("document.querySelector('#check-model-packs').textContent"),
      entry === '/index.html' ? 'Install model pack' : 'Update model pack');
    await click('#check-model-packs');
    await visible('#install-model-packs');
    assert.match(await evaluate("document.querySelector('#model-packs-install-status').textContent"), /3 files · Download size 1.3 MB/);
    assert.equal(await evaluate('window.confirmedPlan ?? null'), null);
    await click('#install-model-packs');
    await ready("window.confirmedPlan === 'fixture'", 'confirmed model pack update');
    await ready("document.querySelector('#check-model-packs').textContent === 'Update model pack'", 'installed model pack action');
    await click('#connect-eve-character');
    await ready("document.querySelector('#character-profile-status').textContent === 'Sign-in canceled'", 'simulated character sign-in');
    assert.match(await evaluate("document.querySelector('#character-sign-in-hint').textContent"), /location.*waypoints.*confirm/i);
    assert.deepEqual(await evaluate('window.routeRequests'), [], 'Connecting a pilot never sends a route');
    assert.equal(await evaluate("document.querySelector('#character-profiles .profile-heading form[method=dialog]')"), null);
    await click('#character-profiles-title');
    assert.equal(await evaluate("document.querySelector('#character-profiles').open"), true);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x: 4, y: 4, button: 'left', clickCount: 1 });
    }
    await ready("!document.querySelector('#character-profiles').open", 'Settings dismissed by backdrop');
    await click('[data-open-profiles]');
    await visible('#character-profiles[open]');
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
    await ready("!document.querySelector('#character-profiles').open", 'Settings dismissed by Escape');
    assert.equal(await evaluate("document.querySelectorAll('.home-kill-ticker .combat-killmail-button').length"), 15);
    assert.match(await evaluate("document.querySelector('.home-kill-ticker [role=status]').textContent"), /120 reported kills/);
    await click('.home-kill-ticker .combat-killmail-button');
    await visible('.combat-killmail[open]');
    const frameSelector = '.combat-killmail[open] iframe:not([inert])';
    await waitForHull(frameSelector, 'killmail hull');
    console.log(`Passed ${entry} - killmail hull rendered offline`);
    await checkNavigation(frameSelector);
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
    const recentCard = '[data-last-viewed-location]';
    const mailTitle = await evaluate("document.querySelector('#combat-killmail-title').textContent");
    assert.equal(await evaluate(`document.querySelector('${recentCard} strong').textContent`), mailTitle);
    for (const [width, height] of [[1536, 841], [768, 650], [1280, 600], [768, 540], [412, 850]]) {
      await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
      const layout = await evaluate(`(() => {
        const root = document.documentElement;
        const last = document.querySelector('.last-viewed-card').getBoundingClientRect();
        const ticker = document.querySelector('.home-kill-ticker').getBoundingClientRect();
        const footer = document.querySelector('.app-footer').getBoundingClientRect();
        const banners = document.querySelectorAll('.database-choices .database-choice');
        const artworkFits = Array.from(banners).every(card => {
          const art = getComputedStyle(card, '::before');
          return art.backgroundSize === 'cover' && art.backgroundImage !== 'none' &&
            Math.abs(parseFloat(art.width) - card.clientWidth) <= 1 &&
            Math.abs(parseFloat(art.height) - card.clientHeight) <= 1;
        });
        return {
          banners: banners.length, artworkFits, height: root.scrollHeight, width: root.scrollWidth,
          availableWidth: root.clientWidth, lastHeight: last.height, tickerHeight: ticker.height,
          lastBottom: last.bottom, tickerTop: ticker.top, tickerBottom: ticker.bottom,
          footerTop: footer.top, footerBottom: footer.bottom
        };
      })()`);
      assert.ok(layout.banners === 12 && layout.artworkFits && layout.height <= height &&
        layout.width <= layout.availableWidth && layout.lastHeight > 0 &&
        Math.abs(layout.lastHeight - layout.tickerHeight) < 1 && layout.lastBottom <= layout.tickerTop &&
        layout.tickerBottom <= layout.footerTop && layout.footerBottom <= height,
      `Home layout at ${width} x ${height}: ${JSON.stringify(layout)}`);
    }
    console.log(`Passed ${entry} - Home viewport checks`);
    await send('Emulation.clearDeviceMetricsOverride');
    await click(recentCard);
    await visible('.combat-killmail[open]');
    assert.equal(await evaluate("document.querySelector('#combat-killmail-title').textContent"), mailTitle);
    await evaluate("document.querySelector('.combat-killmail[open]').close()");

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
    assert.ok(await evaluate(`(() => {
      const panels = Array.from(document.querySelectorAll('.training-panel'), panel => panel.getBoundingClientRect());
      return panels.length === 3 && panels[0].bottom <= panels[1].top && panels[1].bottom <= panels[2].top &&
        document.documentElement.scrollHeight > innerHeight;
    })()`), 'Training Order, queue and plans stack and scroll with the page');
    assert.equal(new Set(goals.map(goal => goal.id)).size, goals.length);
    assert.ok(goals.every(goal => goal.level === 5));
    await click('#training-rate');
    await click('[data-training-goal="0"] [data-goal-action="down"]');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), [goals[1], goals[0], ...goals.slice(2)]);
    const movedOrder = await evaluate("document.querySelector('.training-steps').innerHTML");
    await evaluate("showDatabase('skill-training',false)");
    assert.equal(await evaluate("document.querySelector('.training-steps').innerHTML"), movedOrder,
      'Incremental training times and prerequisites match a freshly opened plan');
    await click('[data-training-goal="1"] [data-goal-action="up"]');
    await click('[data-pilot-id="eve-90000772"]');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), []);
    await click('[data-pilot-id="eve-90000771"]');
    assert.deepEqual(await evaluate('loadTrainingPlan().goals'), goals);
    await send('Page.reload');
    await ready('activeLinkedProfile()?.id===90000771', 'reloaded pilot');
    await evaluate("showDatabase('skill-training',false)");
    await visible('#training-sequence-title');
    assert.ok(await evaluate(`(() => {
      const icons = document.querySelectorAll('.topbar-card');
      return icons.length === 12 && Array.from(icons).every(icon =>
        icon.clientWidth > 0 && getComputedStyle(icon, '::before').backgroundSize === 'cover');
    })()`), 'All compact navigation banners fill their buttons');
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
    const fittingFrame = '.fit-hull-art iframe:not([inert])';
    await waitForHull(fittingFrame, 'Fitting hull');
    await checkNavigation(fittingFrame);
    await ready("!!document.querySelector('.fit-readout-values:not([hidden])')?.textContent.trim()", 'saved fit stats');
    assert.equal(await evaluate("performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.startsWith('/js/ships-directory'))"), false);
    await evaluate("showCatalog()");
    await visible('#ship-list [data-open]');
    const shipFrame = '#ship-page iframe:not([inert])';
    const openShip = async hull => {
      await evaluate(`(() => {
        const search = document.getElementById('search');
        search.value = ${JSON.stringify(hull)};
        search.dispatchEvent(new Event('input'));
      })()`);
      await click(`#ship-list [data-open="${hull}"]`);
      await waitForHull(shipFrame, 'Ship View ' + hull);
    };
    await openShip('magnate');
    // The Magnate loads its glow and vent effects after the first hull draw.
    await ready(`document.querySelector('${shipFrame}').contentWindow.performance.getEntriesByName('ship-preview-effects-start').length`, 'Magnate effects');
    await checkNavigation(shipFrame);
    await click('#back-button');
    await visible('#ship-list [data-open]');
    await openShip('punisher');
    const visualsClosed = "document.querySelector('#ship-visuals').inert && document.querySelector('#ship-visual-toggle').getBoundingClientRect().right >= document.querySelector('#ship-overview .ship-art').getBoundingClientRect().right - 2";
    await ready(visualsClosed, 'SKINs and Variations start closed');
    await click('#ship-visual-toggle');
    await ready("!document.querySelector('#ship-visuals').inert && document.querySelector('#ship-visual-toggle').getBoundingClientRect().right <= document.querySelector('#ship-overview .ship-visual-overlay').getBoundingClientRect().left - 7", 'Right handle moves to the open panel’s left edge');
    assert.ok(await evaluate(`(() => {
      const art = document.querySelector('#ship-overview .ship-art');
      const picker = art.querySelector('.ship-skin-options');
      const buttons = picker.querySelectorAll('button[data-ship-skin]');
      const frame = art.getBoundingClientRect();
      const stats = art.querySelector('.quick-stats').getBoundingClientRect();
      const traits = art.querySelector('.ship-characteristic-icons').getBoundingClientRect();
      const bonuses = art.querySelector('.ship-bonus-content').getBoundingClientRect();
      const skins = buttons[buttons.length - 1].getBoundingClientRect();
      const variants = art.querySelector('.ship-variations').getBoundingClientRect();
      return Math.abs(frame.width - art.parentElement.clientWidth) <= 2 &&
        Math.abs(frame.bottom - document.querySelector('.app-footer').getBoundingClientRect().top) <= 2 &&
        frame.height >= parseFloat(getComputedStyle(art).minHeight) &&
        document.documentElement.scrollHeight <= innerHeight + 1 &&
        traits.bottom <= stats.top && stats.bottom <= bonuses.top &&
        art.querySelector('.ship-viewport-bonuses').previousElementSibling.textContent === 'Ship Bonuses' &&
        skins.bottom <= variants.top && bonuses.right < variants.left &&
        variants.top - skins.bottom <= 13 &&
        variants.bottom < frame.bottom && art.querySelector('.ship-variations [data-reference] img') &&
        !['auto','scroll'].includes(getComputedStyle(art).overflowY) &&
        buttons.length === window.eveShipSkins.punisher.length + 1 &&
        buttons[0].matches('[data-ship-skin=""][aria-pressed="true"]') &&
        Array.from(buttons).every(button => {
          const icon = button.querySelector('img')?.getBoundingClientRect();
          const tile = button.getBoundingClientRect();
          return button.title && icon?.width > 0 && icon.width < tile.width && tile.bottom <= variants.top;
        }) &&
        Math.abs(skins.right - picker.getBoundingClientRect().right) <= 1;
    })()`), 'Ship View keeps stats on the left and lists SKINs with icons above variations on the right');
    // Measure the visible artwork because equal image boxes can hide transparent padding.
    assert.ok(await evaluate(`(async () => {
      const images = document.querySelectorAll('.ship-skin-options img');
      const sizes = await Promise.all([images[0], images[1]].map(async img => {
        await img.decode();
        const canvas = document.createElement('canvas');
        const width = canvas.width = img.naturalWidth;
        const height = canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, width, height).data;
        let left = width, right = -1;
        for (let i = 0; i < width * height; i++) {
          if (pixels[4*i+3] < 64) continue;
          left = Math.min(left, i % width);
          right = Math.max(right, i % width);
        }
        return img.getBoundingClientRect().width * (right - left + 1) / width;
      }));
      return sizes[0] > 0 && Math.abs(sizes[0] - sizes[1]) <= 1;
    })()`), 'Default and alternate SKIN artwork match within one pixel');
    await ready("document.querySelector('.ship-variations img')?.naturalWidth > 0", 'Variation snapshot loads');
    assert.ok(await evaluate(`(() => {
      const button = document.querySelector('.ship-variations button');
      button.dispatchEvent(new MouseEvent('mouseover', { bubbles:true }));
      const tip = document.querySelector('.ship-hover-tooltip');
      return tip && !tip.hidden && tip.textContent === button.dataset.reference;
    })()`), 'Hovering a snapshot shows its variation name');
    await click('#ship-visual-toggle');
    await ready(visualsClosed, 'Right handle restores the closed panel');
    await checkNavigation(shipFrame);
    const panelBounds = () => evaluate(`Array.from(document.querySelectorAll('#ship-overview .ship-info-overlay, #ship-overview .ship-visual-overlay, #ship-overview iframe:not([inert])'), element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height];
    })`);
    const beforeDescription = await panelBounds();
    const handleAccessible = () => evaluate(`(() => {
      const handle = document.getElementById('ship-description-toggle');
      const box = handle.getBoundingClientRect();
      const viewport = document.querySelector('#ship-overview .ship-art').getBoundingClientRect();
      const panel = document.getElementById('ship-description');
      const edge = panel.inert ? viewport.left : panel.getBoundingClientRect().right;
      return Math.abs(box.left - edge) <= 1 &&
        document.elementFromPoint(box.left + 5, box.y + box.height / 2) === handle;
    })()`);
    assert.ok(await handleAccessible(), 'Description handle is clickable at the left edge');
    await click('#ship-description-toggle');
    await ready("document.querySelector('#ship-description').getBoundingClientRect().left >= document.querySelector('#ship-overview .ship-art').getBoundingClientRect().left", 'Description slides over the stats');
    assert.ok(await evaluate(`(() => {
      const panel = document.getElementById('ship-description');
      const stats = document.querySelector('#ship-overview .ship-info-overlay');
      const box = panel.getBoundingClientRect();
      const info = stats.getBoundingClientRect();
      return stats.inert && getComputedStyle(stats).visibility === 'hidden' &&
        !panel.inert && panel.querySelector('blockquote cite')?.textContent.trim() &&
        panel.querySelector('p')?.textContent.trim() && panel.scrollWidth <= panel.clientWidth + 1 &&
        box.left <= info.left && box.right >= info.right && box.top <= info.top && box.bottom >= info.bottom;
    })()`), 'Description shows the quote, attribution and introduction over the stats');
    assert.ok(await handleAccessible(), 'Handle sits on the open flyout’s right edge');
    assert.deepEqual(await panelBounds(), beforeDescription, 'Opening Description preserves the model and panel layout');
    await click('#ship-description-toggle');
    await ready("document.querySelector('#ship-description').inert && !document.querySelector('.ship-info-overlay').inert", 'Description toggle restores stats');
    await ready("document.getElementById('ship-description-toggle').getBoundingClientRect().left <= document.querySelector('#ship-overview .ship-art').getBoundingClientRect().left + 1", 'Handle returns to the viewport edge');
    assert.ok(await handleAccessible(), 'Closed handle remains clickable');
    await click('#ship-description-toggle');
    assert.ok(await evaluate("!document.querySelector('#ship-description button') && document.activeElement.id === 'ship-description-toggle'"), 'Handle is the only description toggle and keeps focus');
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
    await ready("document.getElementById('ship-description').inert && document.activeElement.id === 'ship-description-toggle'", 'Escape returns focus to Description');
    assert.deepEqual(await panelBounds(), beforeDescription, 'Closing Description restores the same viewport');
    await visible('#ship-overview .ship-art');
    // A successful script load can still fail when the tab decodes its rows.
    await evaluate(`(() => {
      const read = window.readSdeShipAttributes;
      window.readSdeShipAttributes = () => {
        window.readSdeShipAttributes = read;
        throw new Error('Simulated attribute decode failure');
      };
    })()`);
    await click('#ship-tab-attributes');
    await visible('#ship-attributes button.quiet-button');
    await click('#ship-attributes button.quiet-button');
    await visible('#ship-attributes .sensor-strength-trigger img');
    assert.ok(await evaluate(`(async () => {
      const icon = document.querySelector('#ship-attributes .sensor-strength-trigger img');
      await icon.decode();
      return icon.naturalWidth > 0;
    })()`), 'Ship sensor strength uses a loadable local icon');
    for (const [width, height] of [[1920, 1080], [960, 1080], [768, 840]]) {
      await send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
      assert.ok(await evaluate(`(() => {
        const grid = document.querySelector('#ship-attributes .attribute-grid');
        const footer = document.querySelector('.app-footer').getBoundingClientRect();
        const bounds = grid.getBoundingClientRect();
        const cards = Array.from(grid.children);
        const slots = cards.at(-1);
        const bars = cards.slice(0, 3).map(card =>
          Array.from(card.querySelectorAll('.resistance-row'), row => row.getBoundingClientRect().top));
        const [capacity, recharge] = cards[0].querySelectorAll('dl > div');
        const gap = bars[0][0] - recharge.getBoundingClientRect().bottom;
        return Math.abs(bounds.bottom - footer.top) <= 2 && document.documentElement.scrollHeight <= innerHeight + 1 &&
          cards.every(card => Math.abs(card.offsetHeight - cards[0].offsetHeight) <= 1) &&
          Math.abs(slots.offsetWidth - grid.clientWidth) <= 1 &&
          Math.abs(gap - capacity.offsetHeight) <= 1 &&
          bars.every(group => group.length === 4 && group.every((y, i) => Math.abs(y - bars[0][i]) <= 1));
      })()`), 'Attributes fit above profiles with equal cards, aligned resistance bars and a full-width Fitting card at ' + width);
      const point = await evaluate(`(() => {
        const trigger = document.querySelectorAll('#ship-attributes .fitting-attribute-group .tooltip-trigger')[1];
        const box = trigger.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      })()`);
      await send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...point});
      assert.ok(await evaluate(`(() => {
        const tip = document.querySelector('.fitting-attribute-group dl > div:hover .row-tooltip');
        if (!tip) return false;
        const rect = tip.getBoundingClientRect();
        const overview = document.querySelector('.ship-characteristic-tooltip');
        const style = getComputedStyle(tip);
        // A tooltip can have full bounds even when a column clips its painted content.
        tip.style.pointerEvents = 'auto';
        const painted = tip.contains(document.elementFromPoint(rect.left + 5, rect.top + 5));
        tip.style.removeProperty('pointer-events');
        return painted && rect.top >= 0 && rect.bottom <= innerHeight &&
          style.backgroundColor === getComputedStyle(overview).backgroundColor;
      })()`), 'Fitting tooltip clears the card and matches Ship Characteristics at ' + width);
    }
    await send('Emulation.clearDeviceMetricsOverride');
    await click('#back-button');
    assert.equal(await evaluate("document.getElementById('search').value"), 'punisher');
    await evaluate("showDatabase('combat-map',false)");
    await visible('.combat-map canvas');
    await ready("!!document.querySelector('.combat-map canvas')?.width", 'Combat Map canvas');
    await ready(`(() => {
      const input = document.querySelector('[data-combat-search] input');
      input.value = 'Jita';
      input.dispatchEvent(new Event('input'));
      return [...input.list.options].some(option => option.value === 'Jita');
    })()`, 'Combat Map search ready');
    await visible('[data-combat-system="30000142"]');
    const compassState = () => evaluate(`(() => {
      const compass = document.querySelector('.combat-map-compass');
      const north = compass.querySelector('text');
      return [Number(north.getAttribute('x')), Number(north.getAttribute('y')),
        Number(compass.querySelector('[data-map-up]').getAttribute('y'))];
    })()`);
    // Count activity rings independently of the cyan selection outline.
    await evaluate(`(() => {
      const ctx = document.querySelector('.combat-map canvas').getContext('2d');
      const { clearRect, stroke, fillRect, drawImage } = ctx;
      ctx.clearRect = function (...args) {
        this.killRings = 0;
        this.glowLayer = undefined;
        this.leftmostStar = Infinity;
        this.starColors = new Set();
        return clearRect.apply(this, args);
      };
      ctx.drawImage = function (...args) {
        if (args[0] instanceof HTMLCanvasElement) this.glowLayer = args[0];
        return drawImage.apply(this, args);
      };
      ctx.fillRect = function (...args) {
        if (args[2] === 1.4 && args[3] === 1.4) {
          this.starColors.add(this.fillStyle);
          this.leftmostStar = Math.min(this.leftmostStar, args[0]);
        }
        return fillRect.apply(this, args);
      };
      ctx.stroke = function (...args) {
        if (this.strokeStyle === '#ff9b57') this.killRings++;
        return stroke.apply(this, args);
      };
    })()`);
    const mapColors = () => evaluate("Array.from(document.querySelector('.combat-map canvas').getContext('2d').starColors)");
    // A composited but empty image would also pass a draw-call count.
    const hasGlow = () => evaluate(`(() => {
      const layer = document.querySelector('.combat-map canvas').getContext('2d').glowLayer;
      if (!layer) return false;
      const { data } = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height);
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 0) return true;
      }
      return false;
    })()`);
    const killRings = () => evaluate("document.querySelector('.combat-map canvas').getContext('2d').killRings");
    await click('[data-zoom="reset"]');
    assert.equal(await killRings(), 0, 'New Eden overview hides killmail rings');
    assert.ok(await hasGlow(), 'New Eden draws the cached glow layer');
    assert.deepEqual(await compassState(), [0, -35, 0], 'Reset places north at the top');
    for (const key of ['ArrowUp', 'ArrowDown']) {
      await click('[data-zoom="reset"]');
      await evaluate(`document.querySelector('.combat-map canvas').dispatchEvent(
        new KeyboardEvent('keydown', { key: ${JSON.stringify(key)} }))`);
      const [, , liftY] = await compassState();
      assert.ok(key === 'ArrowUp' ? liftY < 0 : liftY > 0, key + ' moves UP in the input direction');
    }
    await click('[data-zoom="reset"]');
    // Gate light must stay within the projected systems, even on a wide map.
    assert.ok(await evaluate(`(() => {
      const ctx = document.querySelector('.combat-map canvas').getContext('2d');
      const layer = ctx.glowLayer;
      const left = Math.floor((ctx.leftmostStar - 20) * layer.width / ctx.canvas.clientWidth);
      if (left <= 0) return false;
      const { data } = layer.getContext('2d').getImageData(0, 0, left, layer.height);
      return !data.some((value, i) => i % 4 === 3 && value > 0);
    })()`), 'No duplicate glow to the left of the cluster');
    assert.deepEqual((await mapColors()).sort(), ['#69d8b8', '#8d9cce', '#e5a16d'], 'Only security colors on the overview');
    await evaluate(`(() => {
      const search = document.querySelector('[data-combat-search]');
      search.querySelector('input').value = 'Jita';
      search.requestSubmit();
    })()`);
    await ready("document.querySelector('[data-combat-selection]').textContent.startsWith('Jita')", 'Jita pin');
    const overlayToggle = '[data-combat-toggle-overlay]';
    await click('#combat-selection-tab-combat');
    await click(overlayToggle);
    await visible('[data-combat-toggle-overlay][aria-expanded="false"]');
    assert.ok(await evaluate("!document.querySelector('[data-combat-details]').getClientRects().length && !document.querySelector('[data-combat-system-actions]').getClientRects().length"), 'Minimized overlay hides details and route actions');
    await evaluate("document.querySelector('[data-combat-search]').requestSubmit()");
    await visible('[data-combat-toggle-overlay][aria-expanded="false"]');
    await click(overlayToggle);
    await visible('#combat-selection-panel-combat');
    await visible('[data-combat-system-actions]');
    assert.match(await evaluate("document.querySelector('[data-combat-selection]').textContent"), /^Jita · 120 reported$/);
    await evaluate(`(() => {
      const search = document.querySelector('[data-combat-search]');
      search.querySelector('input').value = 'Tash-Murkon Prime';
      search.requestSubmit();
    })()`);
    await visible('#combat-selection-panel-overview');
    assert.equal(await evaluate("document.querySelector('[data-combat-selection]').textContent"), 'Tash-Murkon Prime');
    assert.equal(await evaluate("document.querySelector('[data-combat-details] [role=tablist]').getClientRects().length"), 0, 'No tabs without killmails');
    assert.deepEqual(await evaluate(`(() => {
      const gates = [...document.querySelectorAll('[data-combat-neighbors] button')];
      return [gates.length, new Set(gates.map(gate => gate.offsetTop)).size];
    })()`), [8, 2], 'Eight stargates fit in two rows');
    await evaluate(`(() => {
      const search = document.querySelector('[data-combat-search]');
      search.querySelector('input').value = 'Jita';
      search.requestSubmit();
    })()`);
    await visible('#combat-selection-tab-overview');
    await visible('#combat-selection-tab-combat');
    for (let i = 0; i < 6; i++) await click('[data-zoom="in"]');
    assert.equal(await killRings(), 1, 'Zooming to regional detail reveals the Jita activity ring');
    assert.ok(await hasGlow(), 'Zooming to regional detail retains the glow');
    await click('[data-zoom="reset"]');
    assert.equal(await killRings(), 0, 'Reset hides the activity ring even on a pinned system');
    await evaluate("document.querySelector('[data-combat-search]').requestSubmit()");
    assert.equal(await evaluate("document.querySelectorAll('[data-combat-dimension]').length"), 0);
    assert.ok(await evaluate(`(() => {
      const canvas = document.querySelector('.combat-map canvas');
      const before = canvas.toDataURL();
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      return canvas.toDataURL() !== before;
    })()`), 'The first rotation responds immediately');
    assert.ok(await evaluate(`(async () => {
      const canvas = document.querySelector('.combat-map canvas');
      const afterInput = canvas.toDataURL();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return canvas.toDataURL() === afterInput;
    })()`), 'Rotation stops when input stops');
    const rotatedCompass = await compassState();
    assert.ok(rotatedCompass[0] < 0, 'North moves left as east rotates up');
    // A 15px rightward drag should match one ArrowRight step (0.12 radians).
    const rightRotation = await evaluate("document.querySelector('.combat-map canvas').toDataURL()");
    const [mapX, mapY] = await evaluate(`(() => {
      const canvas = document.querySelector('.combat-map canvas');
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      const rect = canvas.getBoundingClientRect();
      return [Math.round(rect.left + rect.width * 0.38), Math.round(rect.top + rect.height / 2)];
    })()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: mapX, y: mapY, button: 'left', buttons: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mapX + 15, y: mapY, button: 'left', buttons: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: mapX + 15, y: mapY, button: 'left', buttons: 0 });
    const matchesRotation = () => evaluate(`(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return document.querySelector('.combat-map canvas').toDataURL() === ${JSON.stringify(rightRotation)};
    })()`);
    assert.ok(await matchesRotation(), 'Dragging right rotates the map in the same direction as ArrowRight');
    const [pinX, pinY] = await evaluate(`(() => {
      const { left, top, right, bottom, width, height } = document.querySelector('.combat-map canvas').getBoundingClientRect();
      const nav = document.querySelector('.combat-navigation').getBoundingClientRect();
      return [left + (width - Math.min(right - nav.left, width * 0.45)) / 2, top + height / 2];
    })()`);
    const mapMouse = (type, x, button = 'right') => send('Input.dispatchMouseEvent', {
      type, x, y: pinY, button, buttons: type === 'mouseReleased' ? 0 : button === 'right' ? 2 : 1, clickCount: 1
    });
    await mapMouse('mousePressed', pinX);
    await mapMouse('mouseReleased', pinX);
    assert.equal(await evaluate("document.querySelector('[data-combat-menu]').matches(':popover-open')"), false, 'Right-click leaves system options closed');
    await mapMouse('mousePressed', pinX);
    await mapMouse('mouseMoved', pinX + 22);
    await mapMouse('mouseReleased', pinX + 22);
    assert.equal(await matchesRotation(), false, 'Right-drag pans the map');
    await mapMouse('mousePressed', pinX + 22, 'left');
    await mapMouse('mouseReleased', pinX + 22, 'left');
    assert.ok(await matchesRotation(), 'Clicking the panned system restores its original framing');
    await click('[data-combat-system-actions]');
    await visible('[data-combat-menu]:popover-open');
    const optionsPlacement = () => evaluate(`(() => {
      const map = document.querySelector('.combat-map-viewport').getBoundingClientRect();
      const button = document.querySelector('[data-combat-system-actions]').getBoundingClientRect();
      const menu = document.querySelector('[data-combat-menu]').getBoundingClientRect();
      if (menu.bottom > map.bottom || menu.top < map.top) return 'outside';
      return menu.bottom <= button.top ? 'above' : menu.top >= button.bottom ? 'below' : 'overlapping';
    })()`);
    assert.equal(await optionsPlacement(), 'below', 'Options opens below when there is space');
    await evaluate(`(() => {
      document.querySelector('[data-combat-menu]').hidePopover();
      document.querySelector('.combat-map-viewport').style.height = '360px';
      document.querySelector('.combat-navigation').style.top = '165px';
    })()`);
    await click('[data-combat-system-actions]');
    assert.equal(await optionsPlacement(), 'above', 'Options flips above the button on a short map');
    await evaluate(`(() => {
      document.querySelector('.combat-map-viewport').style.height = '';
      document.querySelector('.combat-navigation').style.top = '';
    })()`);
    assert.match(await evaluate("document.querySelector('[data-combat-selection]').textContent"), /^Jita/);
    assert.equal(await evaluate("document.querySelector('[data-combat-menu]').textContent.includes('Jita')"), false);
    assert.equal(await evaluate("document.querySelector('[data-combat-action=\"center\"]')"), null);
    await click('[data-combat-action="region"]');
    await visible('[data-combat-leave-region]');
    assert.deepEqual(await compassState(), [0, -35, 0], 'View Region resets the compass');
    assert.equal(await killRings(), 1, 'Region view includes the activity ring at its default scale');
    assert.ok(await hasGlow(), 'View Region retains the glow');
    assert.ok(!(await mapColors()).includes('#fff4cb'), 'Activity leaves the security dot intact');
    await evaluate(`(() => {
      const ctx = document.querySelector('.combat-map canvas').getContext('2d');
      delete ctx.clearRect;
      delete ctx.stroke;
      delete ctx.fillRect;
      delete ctx.drawImage;
      delete ctx.glowLayer;
      delete ctx.leftmostStar;
      delete ctx.starColors;
      delete ctx.killRings;
    })()`);
    assert.equal(await evaluate("document.querySelector('[data-combat-hotspot-heading]').textContent"), 'The Forge activity');
    await click('[data-combat-system-actions]');
    const waypointHidden = () => evaluate("document.querySelector('[data-combat-waypoint]').hidden");
    assert.ok(await waypointHidden(), 'No Add waypoint before a route is set');
    assert.ok(await evaluate("document.querySelector('[data-combat-send-route]').disabled"));
    await click('[data-combat-action="start"]');
    await visible('[data-combat-neighbors] button');
    await click('[data-combat-neighbors] button');
    await click('[data-combat-system-actions]');
    assert.ok(await waypointHidden(), 'A start alone does not enable waypoints');
    const endpointActions = () => evaluate(`Array.from(document.querySelectorAll(
      '[data-combat-menu] :is([data-combat-action="start"], [data-combat-action="destination"])'
    )).filter(button => button.getClientRects().length).map(button => button.textContent)`);
    assert.deepEqual(await endpointActions(), ['Set route end']);
    await click('[data-combat-action="destination"]');
    assert.match(await evaluate("document.querySelector('[data-combat-route-summary]').textContent"), /Jita.*1 jump/);
    assert.equal(await evaluate("document.querySelectorAll('[data-combat-route-steps] li').length"), 2);
    const routeNames = () => evaluate("Array.from(document.querySelectorAll('[data-combat-route-steps] button'), b => b.textContent.split(' · ')[0])");
    const [, routeEnd] = await routeNames();
    assert.ok(await evaluate(`(() => {
      const map = document.querySelector('.combat-map-viewport');
      const nav = map.querySelector('.combat-navigation');
      const rect = nav.getBoundingClientRect(), bounds = map.getBoundingClientRect();
      return bounds.right - rect.right < 12 && rect.top - bounds.top < 12 &&
        nav.contains(document.querySelector('.combat-selected-system')) && nav.contains(document.querySelector('[data-combat-search]')) && nav.contains(document.querySelector('[data-combat-route]'));
    })()`), 'Search and route share the top-right overlay');
    assert.equal(await evaluate("document.querySelector('[data-nav-jumps]').textContent"), '1 jump');
    assert.equal(await evaluate("document.querySelector('[data-nav-strip]').childElementCount"), 1);
    await click('[data-nav-filters]');
    await visible('[data-combat-window]');
    await visible('[data-combat-space]');
    await click('[data-nav-filters]');
    const waypointButton = '[data-combat-action="destination"] + [data-combat-waypoint]';
    const waypointLabel = () => evaluate(`document.querySelector('${waypointButton}').textContent`);
    for (const waypoint of ['Amarr', 'Dodixie']) {
      await evaluate(`(() => {
        const form = document.querySelector('[data-combat-search]');
        form.querySelector('input').value = ${JSON.stringify(waypoint)};
        form.requestSubmit();
      })()`);
      await click('[data-combat-system-actions]');
      assert.deepEqual(await endpointActions(), [], 'A third system cannot replace either endpoint');
      await visible(waypointButton);
      assert.equal(await waypointLabel(), 'Add waypoint');
      await click(waypointButton);
    }
    const steps = await routeNames();
    const jumps = await evaluate("Array.from(document.querySelectorAll('[data-nav-strip] button'), button => button.title.split(' · ')[1])");
    assert.deepEqual(jumps, steps.slice(1), 'Each security square follows the planned jump order');
    assert.equal(await evaluate("document.querySelector('[data-nav-location] strong').textContent"), 'Jita');
    assert.equal(await evaluate("document.querySelector('[data-nav-next] strong').textContent"), steps[1]);
    assert.equal(await evaluate("document.querySelector('[data-nav-end] strong').textContent"), routeEnd);
    await click('[data-nav-strip] button');
    assert.ok(await evaluate(`document.querySelector('[data-combat-selection]').textContent.startsWith(${JSON.stringify(steps[1])})`));
    await click('[data-nav-expand]');
    await visible('[data-combat-route-steps] button');
    await click('[data-nav-expand]');
    await click(`[data-nav-strip] button:nth-child(${steps.indexOf('Dodixie')})`);
    assert.equal(steps[0], 'Jita');
    assert.equal(steps.at(-1), routeEnd);
    assert.ok(steps.indexOf('Amarr') > 0 && steps.indexOf('Dodixie') > steps.indexOf('Amarr'), 'Route visits waypoints in order');
    assert.ok(steps.every((name, i) => name !== steps[i - 1]), 'No duplicated jump at leg boundaries');
    await click('[data-combat-system-actions]');
    assert.equal(await waypointLabel(), 'Remove waypoint');
    assert.equal(await evaluate("document.querySelector('[data-combat-action=waypoint]')"), null);
    await click(waypointButton);
    const remainingSteps = await routeNames();
    assert.ok(remainingSteps.includes('Amarr') && !remainingSteps.includes('Dodixie'));
    assert.equal(remainingSteps.at(-1), routeEnd);
    await click('[data-combat-system-actions]');
    assert.equal(await waypointLabel(), 'Add waypoint');
    await click(waypointButton);
    assert.deepEqual(await routeNames(), steps, 'Adding the waypoint back restores the route');
    const reviewButton = '[data-combat-send-route]';
    const previewNames = () => evaluate("Array.from(document.querySelectorAll('[data-route-preview] li'), li => li.textContent)");
    const plannedStops = ['Jita', 'Amarr', 'Dodixie', routeEnd];
    await click(reviewButton);
    await visible('#character-profiles[open]');
    assert.match(await evaluate("document.querySelector('#character-sign-in-hint').textContent"), /waypoint/i);
    await click('#connect-eve-character');
    await visible('[data-route-review][open]');
    assert.deepEqual(await evaluate('window.routeRequests'), [], 'Approving permissions opens review without sending');
    assert.equal(await evaluate("document.querySelector('[data-route-pilot]').textContent"), 'Test pilot 90000771');
    // Location may resolve before or after the first review opens. The open review stays stable.
    const includeStart = '[data-route-review] [name=includeStart]';
    if (!await evaluate("document.querySelector('[data-route-review] [name=includeStart]').checked")) await click(includeStart);
    assert.deepEqual(await previewNames(), plannedStops, 'Send the ordered stops, not every gate');
    assert.ok(await evaluate("document.querySelector('[data-route-confirm]').disabled"), 'Require a deliberate route choice');
    await click('[data-route-cancel]');
    assert.deepEqual(await evaluate('window.routeRequests'), []);
    await visible('[data-pilot-system] button');
    assert.equal(await evaluate("document.querySelector('[data-location-action]').textContent"), 'Refresh', 'One sign-in covers location and waypoints');
    for (const mode of ['append', 'replace']) {
      await click(reviewButton);
      await visible('[data-route-review][open]');
      assert.ok(await evaluate("document.querySelector('[data-route-confirm]').disabled"));
      if (mode === 'replace') await click(includeStart);
      const stops = mode === 'append' ? plannedStops.slice(1) : plannedStops;
      assert.deepEqual(await previewNames(), stops);
      await click(`[data-route-review] [value="${mode}"]`);
      assert.equal(await evaluate('window.routeRequests.length'), mode === 'append' ? 0 : 1, 'Selecting a route mode waits for confirmation');
      await click('[data-route-confirm]');
      await ready("!document.querySelector('[data-route-review]').open", 'route accepted by fixture');
      assert.match(await evaluate("document.querySelector('[data-route-result]').textContent"), /EVE accepted/);
      const sent = await evaluate('window.routeRequests.at(-1)');
      assert.equal(sent.mode, mode);
      assert.equal(sent.id, '90000771');
      assert.deepEqual(sent.systemIds, await evaluate(`${JSON.stringify(stops)}.map(name => combatMapCatalogue.names.get(name.toLowerCase()).id)`));
    }
    assert.equal(await evaluate('window.routeRequests.length'), 2);
    await click(reviewButton);
    await click('[data-route-review] [value="append"]');
    await evaluate("window.eveCharacters.sendRoute = async () => ({ error: 'EVE confirmed 1 of 4 stops. Check the in-game route.' })");
    await click('[data-route-confirm]');
    await ready("document.querySelector('[data-route-feedback]').textContent.includes('1 of 4 stops')", 'partial waypoint failure');
    await visible('[data-route-review][open]');
    await click('[data-route-cancel]');
    assert.deepEqual(await routeNames(), steps);
    for (const [stop, label, step] of [['start', 'start', 'first'], ['destination', 'end', 'last']]) {
      const button = `[data-combat-action="${stop}"]`;
      await click(`[data-combat-route-steps] li:${step}-child button`);
      await click('[data-combat-system-actions]');
      await visible(button);
      assert.deepEqual(await endpointActions(), ['Remove route ' + label]);
      assert.ok(await waypointHidden(), 'Hide Add waypoint at the route ' + label);
      await click(button);
      assert.deepEqual(await routeNames(), []);
      await click('[data-combat-system-actions]');
      assert.deepEqual(await endpointActions(), ['Set route ' + label], 'Only the vacant endpoint can be set');
      assert.ok(await waypointHidden());
      await click(button);
      assert.deepEqual(await routeNames(), steps, 'Restoring the ' + label + ' preserves waypoints');
    }
    await click('[data-combat-clear-route]');
    const followToggle = '[data-follow-pilot]';
    assert.equal(await evaluate('window.locationPilotId'), '90000771');
    assert.match(await evaluate("document.querySelector('[data-location-status]').textContent"), /Caldari Navy Assembly Plant/);
    await evaluate("document.querySelector('[data-combat-search] input').value = 'Amarr';document.querySelector('[data-combat-search]').requestSubmit()");
    await click('[data-combat-system-actions]');
    await click('[data-combat-action="destination"]');
    assert.equal((await routeNames())[0], 'Jita');
    await click(reviewButton);
    await visible('[data-route-review][open]');
    assert.deepEqual(await previewNames(), ['Amarr'], 'Skip the current system when sending from here');
    await click('[data-route-cancel]');
    await evaluate('window.testLocation = { systemId: 30000144 }');
    await click('[data-location-action]');
    await ready("document.querySelector('[data-location-status]').textContent === 'In space'", 'Undocked pilot');
    assert.equal((await routeNames())[0], 'Perimeter');
    await click('[data-combat-clear-route]');
    await evaluate("document.querySelector('[data-combat-search] input').value='Jita';document.querySelector('[data-combat-search]').requestSubmit()");
    await click('[data-combat-system-actions]');
    await click('[data-combat-action="start"]');
    await evaluate('window.testLocation = {systemId: 30002187, inStructure: true}');
    await click('[data-location-action]');
    await ready("document.querySelector('[data-location-status]').textContent.includes('structure')", 'Structure docking');
    assert.equal(await evaluate("document.querySelector('[data-nav-location] strong').textContent"), 'Jita', 'Respect manual start');
    await click('[data-pilot-id="eve-90000772"]');
    assert.ok(await evaluate("document.querySelector('[data-pilot-system]').hidden && !document.querySelector('[data-location-status]').textContent"), 'Clear location on pilot switch');
    assert.ok(await evaluate("document.querySelector('[data-pilot-marker]').hidden"), 'Pilot switch clears the map marker');
    await click('[data-pilot-id="eve-90000771"]');
    await visible('[data-pilot-system] button');
    await click('[data-combat-clear-route]');
    assert.equal(await evaluate("document.querySelector('[data-combat-route]').hidden"), true);
    assert.equal(await evaluate("document.querySelector('[data-nav-strip]').childElementCount"), 0);
    const openPilotMap = async target => {
      await evaluate("showDatabase('skill-training',false)");
      await evaluate("showDatabase('combat-map',false," + JSON.stringify(target) + ")");
      await visible('[data-pilot-system] button');
    };
    const selectedName = () => evaluate("document.querySelector('[data-combat-selection]').textContent");
    const mapImage = "document.querySelector('.combat-map canvas').toDataURL()";
    await openPilotMap();
    assert.match(await selectedName(), /^Amarr/, 'Map opens on the active pilot');
    const marker = '[data-pilot-marker]';
    await visible(marker);
    const pilotPosition = () => evaluate("document.querySelector('[data-pilot-marker]').style.transform");
    const markerLabel = () => evaluate("document.querySelector('[data-pilot-marker]').getAttribute('aria-label')");
    assert.match(await markerLabel(), /Amarr$/);
    assert.ok(await evaluate("document.querySelector('[data-pilot-marker] .pilot-pin').getBoundingClientRect().width > 0"), 'Pin above the selected star');
    await visible(followToggle);
    const follows = () => evaluate("document.querySelector('[data-follow-pilot]').checked");
    assert.equal(await follows(), false, 'Follow is opt-in');
    const initialFocus = await evaluate(mapImage);
    await click('[data-pilot-system] button');
    assert.equal(await evaluate(mapImage + ' === ' + JSON.stringify(initialFocus)), true, 'Opening centers just like clicking the pilot system');
    await click('[data-zoom="in"]');
    const zoomedPilot = await evaluate(mapImage);
    const previousMarker = await pilotPosition();
    await evaluate('window.testLocation = {systemId: 30000142}');
    await click('[data-location-action]');
    await ready("document.querySelector('[data-pilot-system] strong').textContent === 'Jita'", 'Pilot moved while browsing');
    assert.match(await selectedName(), /^Amarr/);
    assert.ok(await evaluate(mapImage + ' === ' + JSON.stringify(zoomedPilot)), 'Refresh preserves the camera');
    assert.match(await markerLabel(), /Jita$/);
    assert.notEqual(await pilotPosition(), previousMarker, 'Only the pilot marker moves with the pilot');
    await visible('[data-pilot-marker].is-edge');
    await click(marker);
    assert.match(await selectedName(), /^Jita/, 'Edge arrow returns to the pilot');
    await openPilotMap({systemId: 30000144});
    assert.match(await selectedName(), /^Perimeter/, 'A linked system takes priority over pilot location');
    await visible(marker);
    assert.match(await markerLabel(), /Jita$/, 'Selecting another system keeps the active pilot marked');
    await click(followToggle);
    assert.match(await selectedName(), /^Jita/, 'Checking Follow pilot centers immediately');
    await openPilotMap({systemId: 30000144});
    assert.ok(await follows(), 'Remember Follow pilot on reopening');
    assert.match(await selectedName(), /^Perimeter/, 'Follow respects an explicit link until the pilot jumps');
    await click('[data-zoom="in"]');
    const browsing = await evaluate(mapImage);
    await evaluate("window.testLocation = {systemId: 30000142, stationName: 'Another station'}");
    await click('[data-location-action]');
    await ready("document.querySelector('[data-location-status]').textContent === 'Another station'", 'Docking in the same system');
    assert.match(await selectedName(), /^Perimeter/);
    assert.ok(await evaluate(mapImage + ' === ' + JSON.stringify(browsing)), 'Docking leaves manual camera adjustments alone');
    const jumpTo = async (systemId, name) => {
      await evaluate('window.testLocation = {systemId: ' + systemId + '}');
      await click('[data-location-action]');
      await ready("document.querySelector('[data-combat-selection]').textContent.startsWith(" + JSON.stringify(name) + ")", 'Follow jump to ' + name);
      await ready("!document.querySelector('.combat-map canvas').hasAttribute('aria-busy')", 'Pilot pan finished');
      await visible('[data-pilot-marker]:not(.is-edge)');
    };
    const adjustView = async () => {
      await evaluate(`(() => {
        const canvas = document.querySelector('.combat-map canvas');
        for (const key of ['ArrowRight', 'ArrowUp', 'ArrowUp']) {
          canvas.dispatchEvent(new KeyboardEvent('keydown', {key}));
        }
      })()`);
    };
    await jumpTo(30002187, 'Amarr');
    const afterJump = await evaluate(mapImage);
    await click('[data-pilot-system] button');
    assert.ok(await evaluate(mapImage + ' === ' + JSON.stringify(afterJump)), 'Jump centers on the new system');

    // Compare the projected stargate distances, independent of the camera center
    // and region labels. The overview test starts below the normal search zoom.
    await evaluate(`(() => {
      const ctx = document.querySelector('.combat-map canvas').getContext('2d');
      const { beginPath, moveTo, lineTo, stroke } = ctx;
      // Software WebGL can skip the entire 320–720 ms pan between two paints.
      // Keep real browser frames and real draws, stepping the pan clock by 100 ms.
      const frame = window.requestAnimationFrame.bind(window);
      let panTime = 0;
      window.requestAnimationFrame = callback => {
        if (!ctx.canvas.hasAttribute('aria-busy')) return frame(callback);
        return frame(() => callback(panTime += 100));
      };
      ctx.restoreFrameClock = () => { window.requestAnimationFrame = frame; };
      let start, links;
      ctx.panPositions = [];
      ctx.beginPath = function () { links = []; return beginPath.call(this); };
      ctx.moveTo = function (x, y) { start = [x, y]; return moveTo.call(this, x, y); };
      ctx.lineTo = function (x, y) {
        if (start) links.push([x - start[0], y - start[1]]);
        return lineTo.call(this, x, y);
      };
      ctx.stroke = function (...args) {
        if (this.strokeStyle === '#5caab7') {
          this.selectedLinks = links;
          if (this.canvas.hasAttribute('aria-busy')) this.panPositions.push(start);
        }
        return stroke.apply(this, args);
      };
    })()`);
    const gateVectors = () => evaluate("document.querySelector('.combat-map canvas').getContext('2d').selectedLinks");
    const checkCameraAfterJump = async label => {
      await click('[data-zoom="in"]');
      await adjustView();
      const headingBefore = await compassState();
      const before = await gateVectors();
      assert.ok(before.length > 0);
      await evaluate("document.querySelector('.combat-map canvas').getContext('2d').panPositions = []");
      await jumpTo(30002187, 'Amarr');
      const frames = await evaluate("document.querySelector('.combat-map canvas').getContext('2d').panPositions");
      assert.ok(new Set(frames.map(point => JSON.stringify(point))).size > 1, label + ' renders intermediate positions, sampled frames: ' + frames.length);
      assert.deepEqual(await compassState(), headingBefore, label + ' preserves rotation and tilt');
      assert.ok(await evaluate("document.querySelector('[data-combat-leave-region]').hidden"));
      await jumpTo(30000142, 'Jita');
      const after = await gateVectors();
      assert.ok(before.every(([x, y]) => after.some(([u, v]) => Math.hypot(x - u, y - v) < 0.001)),
        label + ' preserves on-screen distances between systems');
    };
    await jumpTo(30000142, 'Jita');
    await click('[data-zoom="reset"]');
    await checkCameraAfterJump('Following at overview zoom');
    await click('[data-combat-system-actions]');
    await click('[data-combat-action="region"]');
    await visible('[data-combat-leave-region]');
    await checkCameraAfterJump('Following out of the region');
    await setMotion('reduce');
    await evaluate("document.querySelector('.combat-map canvas').getContext('2d').panPositions = []");
    await jumpTo(30002187, 'Amarr');
    assert.equal(await evaluate("document.querySelector('.combat-map canvas').getContext('2d').panPositions.length"), 0,
      'Reduced motion skips animated movement');
    await setMotion('no-preference');
    // Interrupt a jump while frames are still being drawn. The animation must
    // not pull the map back to its target after the user takes over.
    assert.ok(await evaluate(`(async () => {
      const canvas = document.querySelector('.combat-map canvas');
      window.testLocation = {systemId: 30000142};
      document.querySelector('[data-location-action]').click();
      const frame = () => new Promise(requestAnimationFrame);
      await frame();
      await frame();
      if (!canvas.hasAttribute('aria-busy')) return false;
      document.querySelector('[data-zoom="in"]').click();
      const manual = canvas.toDataURL();
      await frame();
      await frame();
      return !canvas.hasAttribute('aria-busy') && canvas.toDataURL() === manual;
    })()`), 'Manual zoom interrupts the pan and keeps the adjusted view');
    await evaluate("document.querySelector('.combat-map canvas').getContext('2d').restoreFrameClock()");
    await jumpTo(30002187, 'Amarr');
    await click(followToggle);
    await evaluate('window.testLocation = {systemId: 30000142}');
    await click('[data-location-action]');
    await ready("document.querySelector('[data-pilot-system] strong').textContent === 'Jita'", 'Pilot marker updates after turning off follow');
    assert.match(await selectedName(), /^Amarr/, 'Turning off follow preserves the selection');
    await openPilotMap();
    assert.match(await selectedName(), /^Jita/, 'Opening again centers on the latest location');
    await click('[data-zoom="reset"]');
    assert.equal(await evaluate("performance.getEntriesByType('resource').some(entry=>entry.name.includes('/data/solar-systems/'))"), false);
    await evaluate(`(() => {
      const form = document.querySelector('[data-combat-search]');
      form.querySelector('input').value = 'Tanoo';
      form.requestSubmit();
    })()`);
    await click('[data-combat-system-actions]');
    await click('[data-combat-action="solar"]');
    await waitForSolarScene('Tanoo planet models', 6);
    const loseSolarContext = () => evaluate("document.querySelector('.solar-system-scene').contentDocument.querySelector('#ship').dispatchEvent(new Event('webglcontextlost'))");
    await loseSolarContext();
    await visible('[data-solar-markers] [data-solar-kind="planet"]');
    assert.match(await evaluate("document.querySelector('.solar-scene-status').textContent"), /Showing 2D/);
    for (const kind of ['planet', 'moon', 'belt', 'stargate']) {
      const selector = `[data-solar-list] [data-solar-kind="${kind}"]`;
      await click(selector);
      assert.ok(await evaluate("document.querySelector('[data-solar-object] dl').textContent.includes('Distance from star')"));
    }
    await click('[data-solar-markers] [data-solar-kind="planet"]');
    assert.equal(await evaluate("document.querySelector('[data-solar-markers] [data-solar-kind=planet]').getAttribute('aria-pressed')"), 'true');
    await click('[data-solar-back]');
    await visible('.combat-map canvas');
    assert.match(await evaluate("document.querySelector('[data-combat-selection]').textContent"), /^Tanoo/);
    await evaluate(`(() => {
      const form = document.querySelector('[data-combat-search]');
      form.querySelector('input').value = 'Jita';
      form.requestSubmit();
    })()`);
    await click('[data-combat-system-actions]');
    await click('[data-combat-action="solar"]');
    const jitaIV = '[data-solar-list] [data-solar-id="40009082"]';
    const jitaMoon4 = '[data-solar-list] [data-solar-id="40009087"]';
    const jitaTradeHub = '[data-solar-list] [data-solar-id="60003760"]';
    // The object list can appear before the 3D scene can respond to focus requests.
    await waitForSolarScene('Jita scene for planet navigation', 8);
    await visible(jitaIV);
    assert.equal(await evaluate(`document.querySelector('${jitaTradeHub}')`), null);
    await click(jitaIV);
    await visible(jitaMoon4);
    assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-solar-list] button')).some(button => button.textContent === 'Jita II')"), false);
    await click(jitaMoon4);
    await visible(jitaTradeHub);
    await click(jitaTradeHub);
    assert.match(await evaluate("document.querySelector('[data-solar-object] h4').textContent"), /Jita IV.*Moon 4.*Assembly Plant/);
    await send('Page.navigate', { url: origin + entry + '?check=solar#solar-system=30000142' });
    await ready("document.querySelector('[data-solar-view]:not([hidden]) h2')?.textContent.startsWith('Jita')", 'Jita Solar System View link');
    await visible('[data-solar-object] dl');
    assert.equal(await evaluate("document.querySelector('[data-solar-mode]')"), null);
    assert.match(await evaluate("document.querySelector('[data-solar-object] dl').textContent"), /Spectral classF1 VTemperature7,305 K/);
    assert.equal(await evaluate("document.querySelector('[data-solar-object] iframe')"), null);
    await waitForSolarScene('eight Jita planet models', 8);
    await ready("document.querySelector('[data-solar-kill-status]')?.textContent.includes('120 reported · 3 with coordinates')", 'six-hour solar kill list');
    assert.ok(await evaluate("document.querySelector('[data-solar-kill-list]').textContent.includes('No coordinates')"));
    await evaluate("showDatabase('home',false)");
    const recentArtwork = `${recentCard} img:not([hidden])`;
    await visible(recentArtwork);
    assert.match(await evaluate(`document.querySelector('${recentArtwork}').getAttribute('src')`), /object-3796\.webp$/);
    assert.equal(await evaluate(`(() => {
      const image = document.querySelector('${recentArtwork}');
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const alpha = (x, y) => context.getImageData(x, y, 1, 1).data[3];
      const middleX = canvas.width >> 1, middleY = canvas.height >> 1;
      return alpha(middleX, middleY) > 200 &&
        [alpha(0, middleY), alpha(canvas.width - 1, middleY),
          alpha(middleX, 0), alpha(middleX, canvas.height - 1)].every(value => value === 0);
    })()`), true, 'Jita’s star has a visible core and transparent edges');
    await click(recentCard);
    await waitForSolarScene('reopened Jita models', 8);
    const solarGroup = "document.querySelector('.solar-system-scene')?.contentDocument.querySelector('[data-kills=\"901001,901002\"]:not([hidden])')";
    const solarKill = "document.querySelector('.solar-system-scene')?.contentDocument.querySelector('[data-kills=\"901003\"]:not([hidden])')";
    await ready(`${solarGroup}?.textContent === '2' && Boolean(${solarKill})`, 'counted group and single killmail dot');
    await evaluate(`${solarGroup}.click()`);
    const groupPopup = '[data-solar-kill-group]:popover-open';
    await visible(`${groupPopup} img:not([hidden])`);
    assert.equal(await evaluate(`document.querySelectorAll('${groupPopup} li').length`), 2);
    await click(`${groupPopup} li:nth-child(2) button`);
    await visible('.combat-killmail[open]');
    assert.equal(await evaluate("document.querySelector('#combat-killmail-title').textContent"), 'Killmail #901002');
    await evaluate("document.querySelector('.combat-killmail[open]').close()");
    const solarKillToggle = "document.querySelector('.solar-system-scene').contentDocument.querySelector('.solar-scene-controls label:nth-child(2) input')";
    await evaluate(`${solarKillToggle}.click()`);
    await ready("document.querySelector('.solar-system-scene').contentDocument.querySelector('.solar-scene-kill-layer').hidden", 'killmail overlay hidden');
    assert.equal(await evaluate("document.querySelectorAll('[data-solar-kill-list] button').length"), 120);
    await evaluate(`${solarKillToggle}.click()`);
    await ready(`Boolean(${solarKill}?.getClientRects().length)`, 'killmail dot visible again');
    await evaluate(`${solarKill}.click()`);
    await visible('.combat-killmail[open]');
    assert.equal(await evaluate("document.querySelector('#combat-killmail-title').textContent"), 'Killmail #901003');
    await evaluate("document.querySelector('.combat-killmail[open]').close()");
    await ready("document.querySelector('.combat-killmail [data-report-detail]').childElementCount === 0", 'solar killmail closed');
    await checkNavigation('.solar-system-scene');
    const markerBeforeRotate = await evaluate(`${solarKill}.style.transform`);
    await evaluate("document.querySelector('.solar-system-scene').contentDocument.querySelector('#ship').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))");
    await ready(`${solarKill}.style.transform !== ${JSON.stringify(markerBeforeRotate)}`, 'solar camera resumes after closing the killmail');
    const markerPosition = `(() => {
      const matrix = new DOMMatrix(getComputedStyle(${solarKill}).transform);
      return [matrix.e, matrix.f];
    })()`;
    const [markerX, markerY] = await evaluate(markerPosition);
    const [dragX, dragY] = await evaluate(`(() => {
      const bounds = document.querySelector('.solar-system-scene').getBoundingClientRect();
      return [bounds.left + 40, bounds.top + bounds.height / 2];
    })()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dragX, y: dragY, button: 'right', buttons: 2, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragX + 18, y: dragY + 12, button: 'right', buttons: 2 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragX + 18, y: dragY + 12, button: 'right', buttons: 0, clickCount: 1 });
    await ready(`${solarKill} && ${markerPosition}[0] > ${markerX} && ${markerPosition}[1] > ${markerY}`, 'solar map follows right-drag down and right');
    await evaluate("document.querySelector('.solar-system-scene').contentDocument.querySelector('#reset-view').click()");
    await ready(`${solarKill}?.style.transform === ${JSON.stringify(markerBeforeRotate)}`, 'solar reset clears pan and rotation');
    await click('[data-solar-list] [data-solar-kind="star"]');
    assert.match(await evaluate("document.querySelector('[data-solar-object] dl').textContent"), /Spectral classF1 VTemperature7,305 KRadius513,100 km/);
    await click('[data-solar-list] [data-solar-kind="planet"]');
    await ready("document.querySelector('[data-solar-view] h2').textContent.endsWith('Planet View')", 'planet selected in the main viewport');
    assert.equal(await evaluate("document.querySelector('[data-solar-object] iframe')"), null);
    assert.ok(await evaluate("!!document.querySelector('.solar-system-scene')"));
    assert.equal(await evaluate("document.querySelector('[data-solar-markers]').hidden"), true);
    await loseSolarContext();
    await visible('[data-solar-markers] [data-solar-kind="planet"]');
    assert.equal(await evaluate("document.querySelector('.solar-system-scene')"), null);
    const killMarker = '[data-solar-markers] [data-solar-kind="killmail"]:empty';
    await visible(killMarker);
    await click(killMarker);
    await visible('.combat-killmail[open]');
    assert.equal(await evaluate("document.querySelector('#combat-killmail-title').textContent"), 'Killmail #901003');
    await evaluate("document.querySelector('.combat-killmail[open]').close()");
    for (const kind of ['planet', 'moon', 'station']) {
      const selector = `[data-solar-list] [data-solar-kind="${kind}"]`;
      await visible(selector);
      await click(selector);
      assert.match(await evaluate("document.querySelector('[data-solar-object] h4').textContent"), /^Jita/);
      assert.equal(await evaluate("document.querySelector('[data-solar-object] iframe')"), null);
    }
    await click('[data-solar-list] [data-solar-kind="stargate"]');
    const destination = await evaluate("document.querySelector('[data-solar-object] h4').textContent.replace('Stargate to ', '')");
    await click('[data-solar-destination]');
    await ready(`document.querySelector('[data-solar-view] h2')?.textContent === ${JSON.stringify(destination + ' · Solar System View')} && !!document.querySelector('[data-solar-list] button')`, 'stargate destination');
    await waitForSolarScene('destination defaults to 3D');
    await evaluate("showDatabase('home',false)");
    assert.equal(await evaluate(`document.querySelector('${recentCard} strong').textContent`), destination);
    await click(recentCard);
    await ready(`document.querySelector('[data-solar-view] h2')?.textContent === ${JSON.stringify(destination + ' · Solar System View')}`, 'Last Viewed solar system');
    await send('Page.navigate', { url: origin + entry + '?check=amarr#solar-system=30002187' });
    await waitForSolarScene('Amarr planet models');
    await loseSolarContext();
    await visible('[data-solar-markers] [data-solar-kind="planet"]');
    assert.match(await evaluate("document.querySelector('.solar-scene-status').textContent"), /Showing 2D/);
    await send('Page.navigate', { url: origin + entry + '?check=zarzakh#solar-system=30100000' });
    await waitForSolarScene('Zarzakh star-only 3D scene', 0);
    await evaluate("showDatabase('combat-map',false,{systemId:30000142})");
    await ready("document.querySelector('[data-combat-selection]')?.textContent.startsWith('Jita')", 'Jita map pin');
    await evaluate("showDatabase('home',false)");
    assert.equal(await evaluate(`document.querySelector('${recentCard} strong').textContent`), 'Jita');
    await click(recentCard);
    await ready("document.querySelector('[data-combat-selection]')?.textContent.startsWith('Jita')", 'Last Viewed map pin');
    assert.ok(await evaluate("document.querySelector('[data-solar-view]').hidden"));
    for (const [view, id] of [['celestial-viewer', 11], ['structure-viewer', 35832]]) {
      await evaluate(`showDatabase('${view}',false)`);
      const object = `[data-object-results] [data-object-id="${id}"]`;
      await visible(object);
      const name = await evaluate(`document.querySelector('${object}').textContent`);
      await click(object);
      const objectFrame = '[data-object-detail] iframe:not([inert])';
      await waitForHull(objectFrame, view + ' model');
      await checkNavigation(objectFrame);
      await ready(`document.querySelector('[data-object-detail] h2')?.textContent === ${JSON.stringify(name)}`, 'selected object');
      await evaluate("showDatabase('home',false)");
      assert.equal(await evaluate(`document.querySelector('${recentCard} strong').textContent`), name);
      await visible(recentArtwork);
      assert.equal(await evaluate(`Number(document.querySelector('${recentArtwork}').dataset.objectSnapshot)`), id);
      await click(recentCard);
      await ready(`document.querySelector('[data-object-detail] h2')?.textContent === ${JSON.stringify(name)}`, 'Last Viewed object');
    }
    // Ships and Training use document scrolling.
    await evaluate("showDatabase('home',false)");
    const workspaces = await evaluate(`Array.from(document.querySelectorAll('.database-choices [data-database-view]'),
      button => button.dataset.databaseView).filter(view => view !== 'catalog' && view !== 'skill-training')`);
    assert.ok(workspaces.includes('ship-fitting') && workspaces.includes('skill-list'));
    for (const view of workspaces) {
      await evaluate(`showDatabase('${view}', false)`);
      await ready("!!document.querySelector('#database-content > :not(p)')", view + ' layout');
      for (const [width, height] of [[1536, 841], [768, 650], [1280, 600]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        const overflow = await evaluate(`(() => {
          const root = document.documentElement;
          const footer = document.querySelector('.app-footer').getBoundingClientRect();
          const hub = document.querySelector('#database-hub');
          const content = document.querySelector('#database-content');
          return [
            root.scrollHeight - innerHeight, root.scrollWidth - root.clientWidth,
            hub.scrollHeight - hub.clientHeight, content.scrollHeight - content.clientHeight,
            content.getBoundingClientRect().bottom - footer.top, footer.bottom - innerHeight
          ];
        })()`);
        assert.ok(overflow.every(value => value <= 1), `${view} fits at ${width} × ${height}: ${overflow}`);
      }
    }
    await send('Emulation.clearDeviceMetricsOverride');

    // Monitor's ECM row used to depend on a newer label list than the open page had.
    for (const id of ['perseverance', 'monitor', 'perseverance', 'monitor']) {
      await evaluate("openPage('" + id + "', false)");
      await click('#ship-tab-attributes');
      await visible('#ship-attributes .attribute-grid');
      const ecm = await evaluate(`(() => {
        const rows = document.querySelectorAll('#ship-attributes dl > div');
        const row = Array.from(rows).find(item => item.querySelector('dt')?.innerText.trim() === 'ECM Resistance');
        return row?.querySelector('dd')?.innerText.trim() ?? null;
      })()`);
      assert.equal(ecm, id === 'monitor' ? '99.999%' : null, id + ' shows its own attributes without a reload');
    }

    // Use the tab renderer so conditional sensor and fuel icons are checked too.
    const brokenIcons = await evaluate(`(async () => {
      await Promise.all(ships.map(ship => loadShipAttributeData(ship.typeId)));
      const panel = document.createElement('div');
      const sources = new Map();
      const failures = [];
      for (const ship of ships) {
        panel.innerHTML = renderShipAttributes(ship);
        if (!panel.querySelector('.attribute-grid')) failures.push(ship.name + ': missing attributes');
        if (panel.querySelectorAll('.fitting-attribute-group').length > 1) failures.push(ship.name + ': duplicate Fitting cards');
        const expected = window.readSdeShipAttributes(ship.typeId);
        if (!expected || JSON.stringify(ship.page.attributes) !== JSON.stringify(expected)) {
          failures.push(ship.name + ': missing or mismatched SDE attributes');
        }
        const stats = new Set();
        for (const group of ship.page.attributes) {
          const labels = group.values.map(([label]) => shipStatLabelKey(label));
          if (group.headerStat) labels.push(shipStatLabelKey(group.headerStat.label));
          for (const label of labels) {
            // Each defense layer has its own EHP and damage resistances.
            const perLayer = /^(ehp|(em|thermal|kinetic|explosive) resistance)$/.test(label);
            const key = perLayer ? group.group + ':' + label : label === 'drones' ? 'drone capacity' : label;
            if (stats.has(key)) failures.push(ship.name + ': repeated ' + label + ' in ' + group.group);
            stats.add(key);
          }
        }
        for (const header of panel.querySelectorAll('h4')) {
          if (/^Fittings?$/.test(header.textContent.trim()) && !header.querySelector('img')) {
            failures.push(ship.name + ': missing fitting icon');
          }
        }
        for (const term of panel.querySelectorAll('.attribute-group dt')) {
          const label = term.querySelector('button, span')?.textContent;
          const icon = term.querySelector('img') ?? term.nextElementSibling.querySelector('.sensor-strength-trigger img');
          const tip = term.querySelector('[role="tooltip"]');
          if (!icon || icon.src.includes('unknown_attribute')) failures.push(ship.name + ': missing icon for ' + label);
          if (!tip?.textContent.trim()) failures.push(ship.name + ': missing tooltip for ' + label);
        }
        for (const img of panel.querySelectorAll('img')) sources.set(img.src, img);
      }
      await Promise.all(Array.from(sources, async ([src, img]) => {
        try { await img.decode(); }
        catch { failures.push(src); }
      }));
      return failures;
    })()`);
    assert.deepEqual(brokenIcons, [], 'All ship attribute icons load');
    assert.deepEqual(exceptions, []);
    console.log(`Passed ${entry} — ticker, preview cleanup, catalogue Back, Training persistence, Fitting, Ships and Combat Map`);
  } finally {
    devtools?.close();
    child.kill();
    child.stderr.destroy();
    await exited.catch(() => {});
  }
}

async function main() {
  if (!chrome) throw new Error('Chrome was not found. Set CHROME_PATH to its executable.');
  const fixtures = process.argv.includes('--isolated-models')
    ? await require('./browser-models').prepareModels() : undefined;
  assert.equal(require('../data/station-names.json')[60003760], 'Jita IV - Moon 4 - Caldari Navy Assembly Plant');
  bundleStartupData();
  const sandbox = await createBrowserWorkspace('eve-browser-regression-');
  const { directory } = sandbox;
  let server;
  try {
    const pilot = id => ({
      id, name: `Test pilot ${id}`, updatedAt: new Date().toISOString(), totalSkillPoints: 0, skills: [], queue: [],
      attributes: { intelligence: 22, memory: 21, perception: 20, willpower: 20, charisma: 19 }
    });
    const profiles = [pilot(90000771), pilot(90000772)];
    profiles[1].name = 'Alexandria Valerius Thorne';
    profiles[1].corporation = 'Interstellar Trade and Exploration Alliance';
    profiles[1].alliance = 'United Nations Space Command';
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
    const missingResources = new Set();
    const preview = createShipPreviewHost(workspace, path.join(directory, 'preview'), async url => {
      missingResources.add(url);
      return new Response(null, { status: 404 });
    }, undefined, null, fixtures);
    server = await startBrowserHost(workspace, async (action, value) => action === 'send-route'
      ? { data: { sent: value.systemIds.length } }
      : { data: { profiles, clientId: 'browser-regression' } },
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
    await exerciseBrowser(origin, '/index.html', sandbox, calls, missingResources);
    await exerciseBrowser(origin, '/index.bundled.html', sandbox, calls, missingResources);
    assert.deepEqual([...missingResources], [], 'Preview fixtures must load offline');
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await sandbox.cleanup();
  }
}

module.exports = { openDevTools, waitFor, createBrowserWorkspace };

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
