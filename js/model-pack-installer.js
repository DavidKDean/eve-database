const { createHash, randomUUID } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const tar = require('tar');
const { samePath } = require('./model-pack-location');

const { loadCatalogue, planUpdate, release, isResourceKey } = require('./model-pack-updates');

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
    const response = await fetchResource(release(pack.version) + pack.name, {
      signal: abort.signal,
      headers: pack.range ? { Range: 'bytes=' + pack.range.interval, 'Accept-Encoding': 'identity' } : {}
    });
    if (pack.range && (response.status !== 206 ||
        response.headers.get('content-range') !== 'bytes ' + pack.range.interval + '/' + pack.range.total)) {
      await response.body?.cancel();
      throw Error('The server could not provide just the requested model file. Check for updates again.');
    }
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

function createModelPackInstaller(modelPacks, fetchResource, catalogueLoader = loadCatalogue) {
  let progress = { phase: 'idle' };
  let lastDownloadByteAt = 0;
  let pending;

  function run(operation, action) {
    if (progress.running) return progress;
    progress = { phase: 'checking', running: true };
    void operation(action).then(result => {
      progress = result;
    }, error => {
      progress = { phase: 'failed', error: error.message };
    });
    return progress;
  }

  function scan(directory, catalogue) {
    return planUpdate(directory, catalogue, (checked, count) => {
      progress = { phase: 'checking', running: true, checked, count };
    });
  }

  function preview(plan, catalogue) {
    const { version, totalBytes, files, fresh } = plan;
    const warning = catalogue.offline ? 'Could not check GitHub. Checked the bundled file list only.'
      : catalogue.unpublished ? 'This model pack release is awaiting publication.' : '';
    if (!files) return { phase: 'current', version, totalBytes, warning };
    if (catalogue.offline || catalogue.unpublished) return { phase: 'unavailable', version, files, totalBytes, warning };
    const token = randomUUID();
    pending = { plan, catalogue, token };
    return { phase: 'available', token, version, files, totalBytes, fresh };
  }

  function check() {
    return run(modelPacks.withDirectory, async directory => {
      pending = undefined;
      const catalogue = await catalogueLoader(fetchResource);
      return preview(await scan(directory, catalogue), catalogue);
    });
  }

  function apply(token) {
    if (progress.running) return progress;
    if (!pending || pending.token !== token) return { phase: 'failed', error: 'Check for model pack updates again.' };
    const { plan, catalogue } = pending;
    pending = undefined;
    return run(modelPacks.install, async (directory, work) => {
      if (!samePath(directory, plan.directory)) throw Error('The model packs location changed. Check again.');
      const current = await scan(directory, catalogue);
      // Reconfirm if files were added, removed or repaired after the size was shown.
      if (current.totalBytes !== plan.totalBytes || current.files !== plan.files ||
          current.jobs.some((job, i) => job.missing.some((file, j) => file !== plan.jobs[i]?.missing[j]))) {
        return preview(current, catalogue);
      }
      return install(directory, work, current);
    });
  }

  async function install(directory, work, plan) {
    const { jobs, totalBytes } = plan;
    let completedBytes = 0;
    let sampledAt = performance.now(), sampledBytes = 0, bytesPerSecond = 0;
    async function download(spec, target) {
      const disk = await fs.statfs(directory);
      if (disk.bavail * disk.bsize < spec.bytes + (spec.inputBytes ?? 0)) {
        throw new Error('There is not enough space on the selected drive to install the next model pack.');
      }
      progress = { ...progress, phase: 'downloading' };
      await downloadPack(fetchResource, { ...spec, version: plan.version }, target, bytes => {
        const now = performance.now();
        lastDownloadByteAt = now;
        const elapsed = now - sampledAt;
        const transferred = completedBytes + bytes;
        if (elapsed >= 1000) {
          const rate = (transferred - sampledBytes) * 1000 / elapsed;
          bytesPerSecond = bytesPerSecond ? bytesPerSecond * 0.6 + rate * 0.4 : rate;
          sampledBytes = transferred;
          sampledAt = now;
        }
        progress = { ...progress, bytes: transferred, bytesPerSecond };
      });
      completedBytes += spec.bytes;
    }

    for (const [index, { pack, missing, whole }] of jobs.entries()) {
      progress = { phase: 'checking', running: true, bytes: completedBytes, totalBytes, pack: index + 1, packs: jobs.length };
      const staging = path.join(work, 'extracted');
      if (!whole) {
        for (const file of missing) {
          const target = path.join(staging, file.key);
          await fs.mkdir(path.dirname(target), { recursive: true });
          const interval = file.offset + '-' + (file.offset + file.bytes - 1);
          await download({ ...file, name: pack.name, range: { interval, total: pack.bytes } }, target);
          await commitPack(directory, staging, [[file.key, file.bytes]]);
        }
        await fs.rm(staging, { recursive: true, force: true });
        continue;
      }
      const archive = path.join(work, 'pack.tar');
      await download(pack, archive);
      progress = { ...progress, phase: 'extracting', bytesPerSecond: 0 };
      const files = await extractPack(pack, archive, staging);
      await fs.unlink(archive);
      if (files.some(([key, size], i) => key !== missing[i].key || size !== missing[i].bytes)) {
        throw Error('The downloaded archive does not match the checked resources.');
      }
      await commitPack(directory, staging, files);
      await fs.rm(staging, { recursive: true, force: true });
    }
    return { phase: 'installed', bytes: totalBytes, totalBytes };
  }

  function status() {
    return progress.phase === 'downloading' && performance.now() - lastDownloadByteAt > 4000
      ? { ...progress, bytesPerSecond: 0 } : progress;
  }

  async function settingsStatus() {
    if (progress.phase !== 'idle') return status();
    const installed = await modelPacks.hasResources();
    return { ...status(), fresh: !installed };
  }

  return { check, apply, status, settingsStatus };
}

module.exports = { createModelPackInstaller, downloadPack };
