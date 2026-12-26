const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const preview = 'assets/ships/ship_preview';
const [version, ...args] = process.argv.slice(2);
const takeFlag = flag => {
  const index = args.indexOf(flag);
  if (index === -1) return false;
  args.splice(index, 1);
  return true;
};
const plan = takeFlag('--plan');
const desktop = takeFlag('--desktop');
const [clientOption, client] = args;
if (!/^[a-z\d][a-z\d.-]*$/i.test(version ?? '') ||
    (args.length && (args.length !== 2 || clientOption !== '--client' || !client))) {
  throw new Error('Usage: node scripts/artwork/pack-preview-assets.js <version> [--plan] [--desktop] [--client <ResFiles>]');
}

function* listFiles(directory) {
  const entries = fs.readdirSync(path.join(root, directory), { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) yield* listFiles(relative);
    else if (entry.isFile()) yield { relative, bytes: fs.statSync(path.join(root, relative)).size };
    else throw new Error(`Unsupported asset entry: ${relative}`);
  }
}

async function main() {
  const maxPackEstimate = 1500 * 1024 ** 2;
  const packs = [];
  const resourceFolder = `${preview}/resources/`;
  const resources = JSON.parse(fs.readFileSync(path.join(root, preview, 'resources.json'), 'utf8'));
  const indexed = new Set(Object.values(resources));
  const missing = [...indexed].sort().filter(key => {
    if (!/^([a-f0-9]{2})\/\1[a-f0-9]{14}_[a-f0-9]{32}$/.test(key)) throw new Error(`Invalid resource key: ${key}`);
    return !fs.existsSync(path.join(root, resourceFolder, key));
  });
  let pack;
  const add = (file, external) => {
    const estimatedBytes = Math.ceil(file.bytes / 512) * 512 + 2048;
    if (estimatedBytes > maxPackEstimate) throw new Error(`Asset exceeds pack budget: ${file.relative}`);
    if (!pack || pack.external !== external || pack.estimatedBytes + estimatedBytes > maxPackEstimate) {
      pack = { files: [], estimatedBytes: 0, inputBytes: 0, external };
      packs.push(pack);
    }
    pack.files.push(desktop && !external ? file.relative.slice(resourceFolder.length) : file.relative);
    pack.estimatedBytes += estimatedBytes;
    pack.inputBytes += file.bytes;
  };
  for (const file of listFiles(desktop ? resourceFolder.slice(0, -1) : preview)) {
    if (file.relative.startsWith(resourceFolder)) {
      // A client update can leave old versions in the workspace. Only distribute
      // the version the viewer will request, and check it before archiving it.
      const key = file.relative.slice(resourceFolder.length);
      if (!indexed.has(key)) continue;
      if (!plan && createHash('md5').update(fs.readFileSync(path.join(root, file.relative))).digest('hex') !== key.split('_').at(-1)) {
        throw new Error(`Bundled resource checksum differs: ${key}`);
      }
    }
    add(file, false);
  }
  if (client) {
    for (const key of missing) {
      const filename = path.join(client, key);
      const bytes = fs.statSync(filename).size;
      if (!plan && createHash('md5').update(fs.readFileSync(filename)).digest('hex') !== key.split('_').at(-1)) {
        throw new Error(`Installed resource checksum differs: ${key}`);
      }
      add({ relative: key, bytes }, true);
    }
  }

  const output = desktop ? path.join(root, 'assets', 'model-packs', version)
    : path.join(root, 'assets', 'model-packs', 'preview', version);
  if (!plan) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.mkdirSync(output);
  }
  const manifest = { version, missingIndexedResources: client ? 0 : missing.length, packs: [] };
  for (const [index, part] of packs.entries()) {
    const name = `eve-preview-${version}-${String(index + 1).padStart(2, '0')}.tar`;
    const entry = { name, extractInto: desktop ? '.' : part.external ? resourceFolder : '.', files: part.files.length, inputBytes: part.inputBytes };
    if (!plan) {
      const outputFile = path.join(output, name);
      const result = spawnSync('tar', ['-cf', outputFile, '-T', '-'], {
        cwd: part.external ? path.resolve(client) : desktop ? path.join(root, resourceFolder) : root,
        input: part.files.join('\n') + '\n',
        encoding: 'utf8',
        windowsHide: true
      });
      if (result.error || result.status !== 0) throw new Error(`Could not create ${name}: ${result.stderr?.trim() || result.error || result.status}`);
      entry.bytes = fs.statSync(outputFile).size;
      if (entry.bytes >= 2 * 1024 ** 3) throw new Error(`Release asset exceeds the size limit: ${name}`);
      const hash = createHash('sha256');
      for await (const chunk of fs.createReadStream(outputFile)) hash.update(chunk);
      entry.sha256 = hash.digest('hex');
      console.log(`Created ${name}`);
    }
    manifest.packs.push(entry);
  }
  if (desktop && !plan) await require('./index-desktop-packs').indexDesktopPacks(output, manifest);
  const report = JSON.stringify(manifest, null, 2) + '\n';
  if (plan) process.stdout.write(report);
  else fs.writeFileSync(path.join(output, 'manifest.json'), report);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
