const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { openDevTools, waitFor } = require('./devtools.cjs');
const { launch } = require('./windows-release-smoke');
const { once } = require('node:events');

async function run() {
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
  const root = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'eve-updater-'));
  const directory = path.join(root, 'app');
  const executable = path.join(directory, 'EVE Database.exe');
  const installer = spawn(process.argv[2], ['/S', '/D=' + directory], { windowsVerbatimArguments: true, stdio: 'ignore' });
  console.log('Installing baseline on the disposable runner.');
  const installationTimeout = setTimeout(() => installer.kill(), 180_000);
  try { assert.equal((await once(installer, 'exit'))[0], 0); }
  finally { clearTimeout(installationTimeout); }
  console.log('Baseline installer exited successfully.');
  const installProfile = path.join(process.env.APPDATA, 'eve-database-electron');
  const pilot = { id: 90000771, name: 'Release smoke pilot' };
  const fit = { id: 'update-probe', name: 'Smoke fit', hull: 'Raven', slots: Array(7).fill('') };
  const planKey = 'eve-training-plan-v1:eve-' + pilot.id;
  const plan = { goals: [{ id: 3300, level: 4 }], rate: 'auto' };
  const pack = path.join(installProfile, 'model-packs', 'fixture.pack');
  await fs.mkdir(path.dirname(pack), { recursive: true });
  await fs.writeFile(pack, 'Existing model-pack fixture');
  await fs.writeFile(path.join(installProfile, 'character-profiles.json'), JSON.stringify({ characters: [{ profile: pilot }] }));
  const child = spawn(executable, ['--inspect=47664', '--remote-debugging-port=47665'], { stdio: 'ignore' });
  const exited = once(child, 'exit');
  child.unref();
  const findTarget = async (port, select) => {
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    return targets.find(select)?.webSocketDebuggerUrl;
  };
  const main = await openDevTools(await waitFor(() => findTarget(47664, entry => entry.type === 'node'), 'main inspector'));
  const renderer = await openDevTools(await waitFor(() => findTarget(47665, entry => entry.type === 'page' && entry.url.startsWith('file:')), 'desktop window'));
  const report = path.join(root, 'dialogs.log');
  try {
    console.log('Connected to both installed app inspectors.');
    assert.equal(await main.evaluate("process.mainModule.require('electron').app.getVersion()"), '1.0.3');
    assert.equal((await main.evaluate("process.mainModule.require('electron').app.getPath('userData')")).toLowerCase(), installProfile.toLowerCase());
    await waitFor(() => renderer.evaluate("!!window.eveDesktop && !!document.getElementById('check-app-updates')"), 'Settings action');
    assert.deepEqual((await renderer.evaluate('eveCharacters.load()')).data.profiles, [pilot]);
    assert.deepEqual((await renderer.evaluate('eveLocalFits(' + JSON.stringify({action:'save', fit}) + ')')).data, [fit]);
    await renderer.evaluate('localStorage.setItem(' + JSON.stringify(planKey) + ',' + JSON.stringify(JSON.stringify(plan)) + ')');
    await main.evaluate(`(() => {
      const {dialog,session} = process.mainModule.require('electron');
      const fs=process.mainModule.require('node:fs');
      session.defaultSession.flushStorageData();
      dialog.showMessageBox=async (...args) => {
        const {message,detail}=args.at(-1);
        fs.appendFileSync(${JSON.stringify(report)},JSON.stringify({message,detail})+'\\n');
        return {response:0};
      };
    })()`);
    await renderer.evaluate("document.getElementById('check-app-updates').click()");
    await waitFor(async () => {
      const text = await fs.readFile(report, 'utf8').catch(() => '');
      return /The update is ready|could not update|up to date/i.test(text) && text;
    }, 'updater download', 240_000);
    const dialogs = await fs.readFile(report, 'utf8');
    assert.match(dialogs, /1\.0\.4 is available/);
    assert.match(dialogs, /The update is ready/);
    console.log('Settings found 1.0.4 and downloaded it.');
    await waitFor(() => child.exitCode !== null || child.signalCode !== null, 'old desktop app to exit', 45_000);
    console.log('Baseline process exited after requesting restart', await exited);
  } finally {
    main.close();
    renderer.close();
  }
  const findRestart = () => {
    const rows = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      'ConvertTo-Json -Compress -InputObject @(Get-Process -Name "EVE Database" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object Id,Path)'
    ], {encoding:'utf8'});
    return JSON.parse(rows).find(proc => proc.Path?.toLowerCase() === executable.toLowerCase());
  };
  const restarted = await waitFor(findRestart, 'automatically restarted installed app', 120_000);
  console.log('Installer automatically relaunched the app as PID', restarted.Id);
  execFileSync('powershell.exe', ['-NoProfile', '-Command', '(Get-Process -Id ' + restarted.Id + ').CloseMainWindow() | Out-Null; Wait-Process -Id ' + restarted.Id + ' -Timeout 15']);
  await launch(directory, installProfile, '1.0.4', async evaluate => {
    assert.deepEqual((await evaluate('eveCharacters.load()')).data.profiles, [pilot]);
    assert.deepEqual((await evaluate("eveLocalFits({ action: 'load' })")).data, [fit]);
    assert.deepEqual(await evaluate('JSON.parse(localStorage.getItem(' + JSON.stringify(planKey) + '))'), plan);
  });
  assert.equal(await fs.readFile(pack, 'utf8'), 'Existing model-pack fixture');
  console.log('Automatic restart ran 1.0.4. Character, fit, training plan, and existing model-pack fixture all survived.');
}

run().catch(error => { console.error(error); process.exit(1); });




