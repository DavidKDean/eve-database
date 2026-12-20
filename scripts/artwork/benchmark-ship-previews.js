const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');

const [mode, application, reportFile, ...ids] = process.argv.slice(2);
if (!['desktop', 'chrome'].includes(mode) || !reportFile || !ids.length) {
  throw new Error('Usage: node benchmark-ship-previews.js <desktop|chrome> <unpacked application directory> <report JSON> <ship IDs...>');
}
const appDirectory = path.resolve(application);
const work = path.dirname(path.resolve(reportFile));
const build = path.join(appDirectory, 'resources/app');
const shipConfiguration = path.join(build, 'assets/ships/ship_preview/ships.json');
const original = fs.readFileSync(shipConfiguration, 'utf8');
const configs = JSON.parse(original);
const executable = path.join(appDirectory, 'EVE Database.exe');
const chromeExecutable = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const runs = [];
const fittingOnly = process.env.EVE_BENCH_FITTING_ONLY === '1';
const verify = process.env.EVE_BENCH_VERIFY === '1';
const verifySkins = process.env.EVE_BENCH_SKINS === '1';
const safetyArgs = [
  '--no-first-run', '--disable-background-networking', '--enable-unsafe-swiftshader',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
];

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function connect(port) {
  for (let i = 0; i < 100; i++) {
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).catch(() => []);
    const target = pages.find(page => page.type === 'page');
    if (target?.webSocketDebuggerUrl) {
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', reject, { once: true });
      });
      let counter = 0;
      const pending = new Map();
      const warnings = [];
      socket.addEventListener('message', event => {
        const message = JSON.parse(event.data);
        if (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(message.params.type)) {
          warnings.push(message.params.args.map(argument => argument.value ?? argument.description).join(' '));
        }
        const callback = pending.get(message.id);
        if (callback) {
          pending.delete(message.id);
          callback(message);
        }
      });
      const send = (method, params) => new Promise(resolve => {
        pending.set(++counter, resolve);
        socket.send(JSON.stringify({ id: counter, method, params }));
      });
      return { socket, send, warnings };
    }
    await delay(200);
  }
  throw new Error('Could not connect to the dedicated renderer.');
}

async function navigate(send, mode, browserUrl) {
  if (mode === 'chrome') {
    await send('Page.navigate', { url: browserUrl });
  } else {
    await send('Page.reload', { ignoreCache: true });
  }
  for (let i = 0; i < 80; i++) {
    const result = await send('Runtime.evaluate', {
      expression: 'typeof openPage === "function" && document.readyState === "complete"',
      returnByValue: true
    });
    if (result.result?.result?.value) return;
    await delay(125);
  }
  throw new Error('The app page did not start.');
}

function readMeasurement(response) {
  return response.result?.result?.value ?? {
    error: response.result?.exceptionDetails?.exception?.description
      ?? response.result?.exceptionDetails?.text
      ?? response.error?.message
      ?? 'The renderer returned no measurement.'
  };
}

async function main() {
  const port = await freePort();
  const profile = path.join(work, `${mode}-bench-${process.pid}`);
  const args = [...safetyArgs, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`];
  let host;
  let browserUrl;
  const hostFile = path.join(build, 'js/browser-host.js');
  const originalHost = mode === 'chrome' ? fs.readFileSync(hostFile, 'utf8') : null;
  if (mode === 'chrome') {
    const hostPort = await freePort();
    browserUrl = `http://127.0.0.1:${hostPort}/index.html`;
    fs.writeFileSync(hostFile, originalHost.replace('http://127.0.0.1:47654', `http://127.0.0.1:${hostPort}`));
    host = spawn(executable, ['--browser', '--no-open-browser', `--user-data-dir=${profile}-host`, ...safetyArgs],
      { windowsHide: true, stdio: 'ignore' });
    await delay(1700);
  }
  const browser = spawn(mode === 'chrome' ? chromeExecutable : executable,
    mode === 'chrome' ? [...args, '--headless=new', 'about:blank'] : args,
    { windowsHide: true, stdio: 'ignore' });
  try {
    const { send, socket, warnings } = await connect(port);
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    for (const id of ids) {
      if (!fittingOnly && !verify && !configs[id]?.geometry?.prepared) throw new Error(`No prepared geometry for ${id}`);
      for (const prepared of fittingOnly ? [] : verify ? [Boolean(configs[id]?.geometry?.prepared)] : [true, false, false, true, true, false]) {
        if (!verify) {
          const geometry = { ...configs[id].geometry };
          if (!prepared) delete geometry.prepared;
          fs.writeFileSync(shipConfiguration, JSON.stringify({ ...configs, [id]: { ...configs[id], geometry } }));
        }
        warnings.length = 0;
        await navigate(send, mode, browserUrl);
        const result = await send('Runtime.evaluate', {
          expression: `(async id => {
            performance.clearMeasures(id + '-page-to-hull');
            openPage(id);
            for (let attempt = 0; attempt < 300; attempt++) {
              const frame = document.querySelector('#ship-page iframe:not([inert])');
              const ms = performance.getEntriesByName(id + '-page-to-hull').at(-1)?.duration;
              if (ms) {
                const result = {
                  ms, frame: Boolean(frame), page: document.querySelector('#ship-page h2')?.textContent,
                  snapshot: await getShipSnapshot(id)
                };
                const skin = ${verifySkins} && document.querySelector('#ship-page button[data-ship-skin]:not([data-ship-skin=""]):not([disabled])');
                if (skin) {
                  skin.click();
                  for (let tick = 0; tick < 150; tick++) {
                    const status = document.querySelector('.ship-model-status')?.textContent;
                    if (status !== 'Applying SKIN…') {
                      result.skin = { name: skin.getAttribute('aria-label'), applied: skin.getAttribute('aria-pressed') === 'true' && frame.isConnected };
                      break;
                    }
                    await new Promise(resolve => setTimeout(resolve, 100));
                  }
                }
                return result;
              }
              if (document.querySelector('.ship-model-status')?.textContent === '3D view unavailable') break;
              await new Promise(resolve => setTimeout(resolve, 100));
            }
            return { error: document.querySelector('.ship-model-status')?.textContent };
          })(${JSON.stringify(id)})`,
          awaitPromise: true, returnByValue: true
        });
        const measurement = readMeasurement(result);
        runs.push({ id, prepared, ...measurement, ...(measurement?.ms ? {} : { warnings: [...warnings] }) });
        fs.writeFileSync(reportFile, JSON.stringify(runs, null, 2));
        console.log(mode, id, prepared ? 'prepared' : 'raw', measurement?.ms?.toFixed(0) ?? measurement?.error);
      }
      if (!fittingOnly && !verify) fs.writeFileSync(shipConfiguration, original);
      warnings.length = 0;
      await navigate(send, mode, browserUrl);
      const fitting = await send('Runtime.evaluate', {
        expression: `(async id => {
          openFittingForShip(ships.find(ship => ship.id === id));
          for (let attempt = 0; attempt < 300; attempt++) {
            const frame = document.querySelector('.fit-hull-art iframe:not([inert])');
            const ms = performance.getEntriesByName(id + '-page-to-hull').at(-1)?.duration;
            if (ms && frame) return { ms, frame: true, snapshot: await getShipSnapshot(id) };
            if (document.querySelector('.fit-hull-art .ship-model-status')?.textContent === '3D view unavailable') break;
            await new Promise(resolve => setTimeout(resolve, 100));
          }
          return { error: 'No fitting hull frame' };
        })(${JSON.stringify(id)})`,
        awaitPromise: true, returnByValue: true
      });
      const measurement = readMeasurement(fitting);
      runs.push({ id, fitting: true, ...measurement, ...(measurement?.ms ? {} : { warnings: [...warnings] }) });
      fs.writeFileSync(reportFile, JSON.stringify(runs, null, 2));
      console.log(mode, id, 'fitting', runs.at(-1).ms?.toFixed(0) ?? runs.at(-1).error);
    }
    socket.close();
  } finally {
    if (!fittingOnly && !verify) fs.writeFileSync(shipConfiguration, original);
    if (originalHost) fs.writeFileSync(hostFile, originalHost);
    browser.kill();
    host?.kill();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
