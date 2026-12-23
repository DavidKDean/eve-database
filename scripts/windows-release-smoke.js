const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const { openDevTools, waitFor } = require('./browser-regressions');
const { createModelPackLocation } = require('../js/model-pack-location');

const pilot = { id: 90000771, name: 'Release smoke pilot' };
const fit = { id: 'release-smoke', name: 'Release smoke fit', hull: 'Raven', slots: Array(7).fill('') };
const planKey = `eve-training-plan-v1:eve-${pilot.id}`;
const plan = { goals: [{ id: 3300, level: 4 }], rate: 'auto' };

async function runInstaller(executable, args) {
  const child = spawn(executable, args, { windowsHide: true, windowsVerbatimArguments: true, stdio: 'ignore' });
  const timeout = setTimeout(() => child.kill(), 240_000);
  try {
    const [code] = await once(child, 'exit');
    assert.equal(code, 0, `Installer step failed: ${executable}`);
  } finally {
    clearTimeout(timeout);
  }
}

async function launch(directory, profile, version, check) {
  const portFile = path.join(profile, 'DevToolsActivePort');
  await fs.rm(portFile, { force: true });
  const child = spawn(path.join(directory, 'EVE Database.exe'), [
    `--user-data-dir=${profile}`, '--remote-debugging-port=0',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking'
  ], { windowsHide: true, stdio: 'ignore' });
  const exited = once(child, 'exit');
  let devtools;
  let shutdownTimer;
  try {
    const target = await Promise.race([
      waitFor(async () => {
        const port = Number((await fs.readFile(portFile, 'utf8')).split('\n')[0]);
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        return targets.find(entry => entry.type === 'page' && entry.url.startsWith('file:'));
      }, 'installed desktop window'),
      exited.then(([code]) => { throw new Error(`Installed app exited before showing a window (${code})`); })
    ]);
    devtools = await openDevTools(target.webSocketDebuggerUrl);
    await waitFor(() => devtools.evaluate("!!window.eveDesktop && !!document.querySelector('#back-button')"), 'desktop renderer and preload');
    assert.equal(await devtools.evaluate('window.eveDesktop.getVersion()'), version);
    await check(devtools.evaluate);
  } finally {
    if (devtools) {
      void devtools.evaluate('window.close()').catch(() => {});
      shutdownTimer = setTimeout(() => child.kill(), 5000);
    } else {
      child.kill();
    }
    await exited.catch(() => {});
    clearTimeout(shutdownTimer);
    devtools?.close();
  }
}

async function main() {
  if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
    throw new Error('Run the installer smoke test on a disposable GitHub-hosted Windows runner.');
  }
  const installers = process.argv.slice(2).map(file => path.resolve(file));
  const versions = installers.map(file => /^EVE-Database-Setup-(\d+\.\d+\.\d+)\.exe$/.exec(path.basename(file))?.[1]);
  assert.ok(versions.length === 2 && versions.every(Boolean), 'Expected baseline and candidate installers');
  const root = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP, 'eve-release-smoke-'));
  const directory = path.join(root, 'app');
  const profile = path.join(root, 'pilot-profile');
  const key = path.join('aa', 'aa12345678901234_0123456789abcdef0123456789abcdef');
  const pack = path.join(profile, 'model-packs', key);
  await fs.mkdir(path.dirname(pack), { recursive: true });
  await fs.writeFile(pack, 'Existing model pack fixture');
  await fs.writeFile(path.join(profile, 'character-profiles.json'), JSON.stringify({ characters: [{ profile: pilot }] }));

  const selected = await createModelPackLocation(profile).move(root);
  await runInstaller(installers[0], ['/S', `/D=${directory}`]);
  await launch(directory, profile, versions[0], async evaluate => {
    assert.deepEqual((await evaluate('window.eveCharacters.load()')).data?.profiles, [pilot]);
    const request = JSON.stringify({ action: 'save', fit });
    assert.deepEqual((await evaluate(`window.eveLocalFits(${request})`)).data, [fit]);
    await evaluate(`localStorage.setItem(${JSON.stringify(planKey)}, ${JSON.stringify(JSON.stringify(plan))});`);
  });

  await runInstaller(installers[1], ['/S', `/D=${directory}`]);
  await launch(directory, path.join(root, 'first-run'), versions[1], async evaluate => {
    assert.deepEqual((await evaluate('window.eveCharacters.load()')).data?.profiles, []);
  });
  await launch(directory, profile, versions[1], async evaluate => {
    assert.deepEqual((await evaluate('window.eveCharacters.load()')).data?.profiles, [pilot]);
    assert.deepEqual((await evaluate("window.eveLocalFits({ action: 'load' })")).data, [fit]);
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(planKey)}))`), plan);
    assert.equal(await evaluate('window.eveDesktop.modelPacksLocation()'), selected);
  });
  assert.equal(await fs.readFile(path.join(selected, key), 'utf8'), 'Existing model pack fixture');
  console.log(`Verified ${versions[1]} first run and data retention after installing over ${versions[0]}.`);

  // The uninstall uses the default Windows profile. The runner is disposable.
  const uninstallProfile = path.join(process.env.APPDATA, 'EVE Database');
  const uninstallPack = path.join(uninstallProfile, 'model-packs', key);
  const customParent = path.join(root, 'uninstall-test');
  await fs.mkdir(customParent);
  await fs.mkdir(path.dirname(uninstallPack), { recursive: true });
  await fs.writeFile(uninstallPack, 'Model pack to remove');
  const custom = await createModelPackLocation(uninstallProfile).move(customParent);
  const notes = path.join(custom, 'notes.txt');
  await fs.writeFile(notes, 'Keep this file');
  await runInstaller(path.join(directory, 'Uninstall EVE Database.exe'), ['/S']);
  for (const file of [path.join(custom, key), uninstallProfile]) {
    await waitFor(() => fs.stat(file).then(() => false, error => {
      if (error.code === 'ENOENT') return true;
      throw error;
    }), `uninstaller to remove ${file}`);
  }
  assert.equal(await fs.readFile(notes, 'utf8'), 'Keep this file');
  console.log('Windows uninstall removed the managed packs and preserved unrelated files.');
}

module.exports = { launch };

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
