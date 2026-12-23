const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const workspace = path.resolve(__dirname, '..');
const releaseVersion = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function releaseFiles(number) {
  const installer = `EVE-Database-Setup-${number}.exe`;
  return [installer, installer + '.blockmap', 'latest.yml'];
}

function isOlder(name, current) {
  const parts = releaseVersion.exec(name)?.slice(1).map(Number);
  if (!parts) return false;
  const differingIndex = parts.findIndex((part, index) => part !== current[index]);
  return differingIndex >= 0 && parts[differingIndex] < current[differingIndex];
}

function isReleaseFolder(directory, number) {
  const expected = releaseFiles(number);
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.length === expected.length &&
    expected.every(name => entries.some(entry => entry.name === name && entry.isFile()));
}

function removeRelease(directory, number) {
  if (!isReleaseFolder(directory, number)) throw new Error(`Unexpected files in ${directory}`);
  for (const name of releaseFiles(number)) fs.unlinkSync(path.join(directory, name));
  fs.rmdirSync(directory);
}

async function main() {
  const releaseName = `v${version}`;
  const current = releaseVersion.exec(releaseName)?.slice(1).map(Number);
  if (!current) throw new Error('Expected a stable Windows build version.');

  const options = process.argv.slice(2);
  if (options.some(option => !/^--config\.publish\.(provider|url|owner|repo)=.+$/.test(option))) {
    throw new Error('Windows builds accept only publish provider, URL, owner, and repository overrides.');
  }
  const dist = path.join(workspace, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  if (fs.realpathSync(dist) !== dist) throw new Error('Unexpected distribution path.');

  const temporary = fs.mkdtempSync(path.join(dist, '.windows-build-'));
  const output = path.join(temporary, 'build');
  const verified = path.join(temporary, 'verified');
  const backup = path.join(temporary, 'previous');
  const destination = path.join(dist, releaseName);
  try {
    const result = spawnSync(process.execPath, [
      require.resolve('electron-builder/cli.js'),
      '--config', 'scripts/electron-builder.config.js',
      '--win', 'nsis', '--x64', '--publish', 'never',
      `--config.directories.output=${output}`, ...options
    ], { cwd: workspace, stdio: 'inherit' });
    if (result.error || result.status !== 0) throw result.error ?? new Error('Windows packaging failed.');

    const [installer, blockMap, manifest] = releaseFiles(version);
    const packagePath = path.join(output, installer);
    const installerSize = fs.statSync(packagePath).size;
    const manifestText = fs.readFileSync(path.join(output, manifest), 'utf8');
    const digest = createHash('sha512');
    for await (const chunk of fs.createReadStream(packagePath)) digest.update(chunk);
    const lines = manifestText.split(/\r?\n/);
    if (installerSize === 0 || installerSize >= 2 * 1024 ** 3 ||
        fs.statSync(path.join(output, blockMap)).size === 0 ||
        !lines.includes(`version: ${version}`) || !lines.includes(`path: ${installer}`) ||
        !lines.includes(`sha512: ${digest.digest('base64')}`)) {
      throw new Error('Installer, block map, and update manifest failed verification.');
    }
    fs.mkdirSync(verified);
    for (const name of releaseFiles(version)) fs.renameSync(path.join(output, name), path.join(verified, name));

    const previous = fs.readdirSync(dist, { withFileTypes: true }).find(entry => entry.name === releaseName);
    if (previous) {
      if (!previous.isDirectory() || !isReleaseFolder(destination, version)) {
        throw new Error(`Refusing to replace an unrecognized folder: ${destination}`);
      }
      fs.renameSync(destination, backup);
    }
    try {
      fs.renameSync(verified, destination);
    } catch (error) {
      if (previous) fs.renameSync(backup, destination);
      throw error;
    }
    if (previous) removeRelease(backup, version);
    for (const entry of fs.readdirSync(dist, { withFileTypes: true })) {
      if (!entry.isDirectory() || !isOlder(entry.name, current)) continue;
      const older = path.join(dist, entry.name);
      if (!isReleaseFolder(older, entry.name.slice(1))) continue;
      removeRelease(older, entry.name.slice(1));
      console.log(`Removed older build ${entry.name}.`);
    }
    console.log(`Verified Windows distribution: ${destination}`);
  } finally {
    if (fs.existsSync(backup)) {
      console.error(`Previous distribution retained at ${backup}`);
    } else if (fs.realpathSync(temporary) === temporary && path.dirname(temporary) === dist) {
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
