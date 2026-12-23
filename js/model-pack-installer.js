const { createHash, randomUUID } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const tar = require('tar');
const { samePath } = require('./model-pack-location');
const { packs } = require('./model-packs-v1.json');

const release = 'https://github.com/DavidKDean/eve-database/releases/download/models-v1/';
const isResourceKey = key => /^([a-f0-9]{2})\/\1[a-f0-9]{14}_[a-f0-9]{32}$/.test(key);

async function downloadPack(fetchResource, pack, archive, report) {
  const hash = createHash('sha256');
  let bytes = 0;
  const measure = new Transform({
    transform(chunk, encoding, callback) {
      bytes += chunk.length;
      if (bytes > pack.bytes) return callback(new Error('The model pack is larger than expected.'));
      hash.update(chunk);
      report(bytes);
      callback(null, chunk);
    }
  });
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 60_000);
  measure.on('data', () => timeout.refresh());
  try {
    const response = await fetchResource(release + pack.name, { signal: abort.signal });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`GitHub returned HTTP ${response.status} for ${pack.name}.`);
    }
    await pipeline(Readable.fromWeb(response.body), measure, createWriteStream(archive, { flags: 'wx' }));
  } finally {
    clearTimeout(timeout);
  }
  if (bytes !== pack.bytes || hash.digest('hex') !== pack.sha256) {
    throw new Error(`Verification failed for ${pack.name}. Try installing again.`);
  }
}

async function extractPack(pack, archive, staging) {
  const files = new Map();
  let bytes = 0;
  let invalid = false;
  await fs.mkdir(staging);
  await tar.x({
    file: archive, cwd: staging, strict: true,
    filter(key, entry) {
      if (entry.type !== 'File' || !isResourceKey(key) || files.has(key) ||
          files.size >= pack.files || bytes + entry.size > pack.inputBytes) {
        invalid = true;
        return false;
      }
      files.set(key, entry.size);
      bytes += entry.size;
      return true;
    }
  });
  if (invalid || files.size !== pack.files || bytes !== pack.inputBytes) {
    throw new Error(`The contents of ${pack.name} do not match the model pack manifest.`);
  }
  return [...files];
}

async function packIsPresent(directory, receipt, expected) {
  const files = await fs.readFile(receipt, 'utf8').then(JSON.parse).catch(() => null);
  if (!Array.isArray(files) || files.length !== expected) return false;
  for (const file of files) {
    if (!Array.isArray(file)) return false;
    const [key, size] = file;
    if (typeof key !== 'string' || !isResourceKey(key)) return false;
    const stat = await fs.lstat(path.join(directory, key)).catch(() => null);
    if (!stat?.isFile() || stat.size !== size) return false;
  }
  return true;
}

async function commitPack(directory, staging, files) {
  const buckets = new Set();
  for (const [key] of files) {
    const bucket = path.join(directory, key.slice(0, 2));
    if (!buckets.has(bucket)) {
      await fs.mkdir(bucket, { recursive: true });
      if (!samePath(await fs.realpath(bucket), bucket)) {
        throw new Error('The model packs folder contains a linked resource directory.');
      }
      buckets.add(bucket);
    }
    const target = path.join(directory, key);
    const existing = await fs.lstat(target).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing && !existing.isFile()) throw new Error('A model pack resource is blocked by an existing folder or link.');
    await fs.rename(path.join(staging, key), target);
  }
}

function createModelPackInstaller(modelPacks, fetchResource, archives = packs) {
  const totalBytes = archives.reduce((sum, pack) => sum + pack.bytes, 0);
  let progress = { phase: 'idle', totalBytes };
  let lastDownloadByteAt = 0;

  async function install(directory, work, profile) {
    const receipts = path.join(profile, 'model-pack-receipts');
    await fs.mkdir(receipts, { recursive: true });
    let completedBytes = 0;
    for (const [index, pack] of archives.entries()) {
      const receipt = path.join(receipts, pack.sha256 + '.json');
      progress = { phase: 'checking', running: true, bytes: completedBytes, totalBytes, pack: index + 1, packs: archives.length };
      if (!(await packIsPresent(directory, receipt, pack.files))) {
        const disk = await fs.statfs(directory);
        if (disk.bavail * disk.bsize < pack.bytes + pack.inputBytes) {
          throw new Error('There is not enough space on the selected drive to install the next model pack.');
        }
        const archive = path.join(work, 'pack.tar');
        const staging = path.join(work, 'extracted');
        progress = { ...progress, phase: 'downloading' };
        let sampledAt = performance.now();
        let sampledBytes = 0;
        let bytesPerSecond = 0;
        await downloadPack(fetchResource, pack, archive, bytes => {
          const now = performance.now();
          lastDownloadByteAt = now;
          const elapsed = now - sampledAt;
          if (elapsed >= 1000) {
            const rate = (bytes - sampledBytes) * 1000 / elapsed;
            bytesPerSecond = bytesPerSecond ? bytesPerSecond * 0.6 + rate * 0.4 : rate;
            sampledBytes = bytes;
            sampledAt = now;
          }
          progress = { ...progress, bytes: completedBytes + bytes, bytesPerSecond };
        });
        progress = { ...progress, phase: 'extracting', bytesPerSecond: 0 };
        const files = await extractPack(pack, archive, staging);
        await fs.unlink(archive);
        await commitPack(directory, staging, files);
        await fs.rm(staging, { recursive: true, force: true });
        const temporary = path.join(receipts, randomUUID() + '.tmp');
        try {
          await fs.writeFile(temporary, JSON.stringify(files), { flag: 'wx' });
          await fs.rename(temporary, receipt);
        } finally {
          await fs.rm(temporary, { force: true });
        }
      }
      completedBytes += pack.bytes;
    }
  }

  function start() {
    if (progress.running) return progress;
    progress = { phase: 'checking', running: true, bytes: 0, totalBytes };
    void modelPacks.install(install).then(() => {
      progress = { phase: 'installed', bytes: totalBytes, totalBytes };
    }, error => {
      progress = { phase: 'failed', totalBytes, error: error.message };
    });
    return progress;
  }

  function status() {
    return progress.phase === 'downloading' && performance.now() - lastDownloadByteAt > 4000
      ? { ...progress, bytesPerSecond: 0 } : progress;
  }

  return { start, status };
}

module.exports = { createModelPackInstaller };
