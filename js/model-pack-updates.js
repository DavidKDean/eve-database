const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { samePath } = require('./model-pack-location');
const bundled = require('./model-packs-v2.json');

const repository = 'DavidKDean/eve-database';
const release = version => 'https://github.com/' + repository + '/releases/download/models-v' + version + '/';
const isResourceKey = key => typeof key === 'string' && /^([a-f0-9]{2})\/\1[a-f0-9]{14}_[a-f0-9]{32}$/.test(key);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

async function metadata(fetchResource, url, limit) {
  const response = await fetchResource(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error('Could not read model pack metadata (HTTP ' + response.status + ').');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > limit) throw Error('Model pack metadata exceeds the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function readIndex(manifest, index) {
  if (index.length !== manifest.index.bytes || createHash('sha256').update(index).digest('hex') !== manifest.index.sha256) {
    throw Error('Model pack index verification failed.');
  }
  const groups = JSON.parse(gunzipSync(index, { maxOutputLength: 32 * 1024 ** 2 }));
  const seen = new Set();
  if (!Array.isArray(groups) || groups.length !== manifest.packs.length) throw Error('Invalid model pack index.');
  return manifest.packs.map((pack, i) => {
    const rows = groups[i];
    if (pack.name !== 'eve-preview-' + manifest.version + '-' + String(i + 1).padStart(2, '0') + '.tar' ||
        !Array.isArray(rows) || !rows.length || rows.length !== pack.files || !digest(pack.sha256) ||
        !Number.isSafeInteger(pack.bytes) || pack.bytes > 2 ** 31) throw Error('Invalid model pack archive.');
    let offset = 512, bytes = 0;
    const entries = rows.map(([key, size, sha256]) => {
      if (!isResourceKey(key) || seen.has(key) || !Number.isSafeInteger(size) || size <= 0 ||
          size > pack.bytes || !digest(sha256)) throw Error('Invalid model resource.');
      seen.add(key);
      const entry = { key, bytes: size, sha256, offset };
      offset += 512 + Math.ceil(size / 512) * 512;
      bytes += size;
      return entry;
    });
    if (offset + 512 > pack.bytes || bytes !== pack.inputBytes) throw Error('Invalid model pack sizes.');
    return { pack, entries };
  });
}

async function loadCatalogue(fetchResource) {
  let latest = 0;
  try {
    const releases = JSON.parse(await metadata(fetchResource,
      'https://api.github.com/repos/' + repository + '/releases?per_page=100', 8 * 1024 ** 2));
    for (const item of releases) {
      const match = /^models-v([1-9]\d{0,6})$/.exec(item.tag_name);
      if (match && !item.draft && !item.prerelease) latest = Math.max(latest, Number(match[1]));
    }
  } catch {
    // The bundled index still allows an offline integrity check.
  }
  if (latest <= Number(bundled.version)) {
    const index = await fs.readFile(path.join(__dirname, bundled.index.name));
    return { version: bundled.version, groups: readIndex(bundled, index), offline: !latest,
      unpublished: latest > 0 && latest < Number(bundled.version) };
  }
  const url = release(latest);
  const manifest = JSON.parse(await metadata(fetchResource, url + 'manifest.json', 65536));
  if (String(manifest.version) !== String(latest) || !Array.isArray(manifest.packs) ||
      !manifest.packs.length || manifest.packs.length > 24 ||
      manifest.index?.name !== 'model-pack-index-v' + latest + '.json.gz' ||
      !Number.isSafeInteger(manifest.index.bytes) || manifest.index.bytes <= 0 || manifest.index.bytes > 8388608) {
    throw Error('Invalid model pack release.');
  }
  const index = await metadata(fetchResource, url + manifest.index.name, manifest.index.bytes);
  return { version: String(latest), groups: readIndex(manifest, index) };
}

async function matches(directory, file) {
  const target = path.join(directory, file.key);
  const stat = await fs.lstat(target).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!stat) return false;
  if (!stat.isFile()) throw Error('A model resource is blocked by a folder or link.');
  if (stat.size !== file.bytes) return false;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(target)) hash.update(chunk);
  return hash.digest('hex') === file.sha256;
}

async function planUpdate(directory, catalogue, report) {
  const jobs = [];
  const buckets = new Set();
  let files = 0, totalBytes = 0, checked = 0;
  const count = catalogue.groups.reduce((n, group) => n + group.entries.length, 0);
  for (const { pack, entries } of catalogue.groups) {
    const missing = [];
    for (const file of entries) {
      const bucket = path.join(directory, file.key.slice(0, 2));
      if (!buckets.has(bucket)) {
        const real = await fs.realpath(bucket).catch(error => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (real && !samePath(real, bucket)) throw Error('The model packs folder contains a linked resource directory.');
        buckets.add(bucket);
      }
      if (!(await matches(directory, file))) missing.push(file);
      if (++checked % 100 === 0) report(checked, count);
    }
    if (!missing.length) continue;
    files += missing.length;
    // A whole archive is cheaper in requests only when every resource is needed.
    const whole = missing.length === entries.length;
    totalBytes += whole ? pack.bytes : missing.reduce((n, file) => n + file.bytes, 0);
    jobs.push({ pack, missing, whole });
  }
  return { directory, jobs, totalBytes, files, fresh: files === count, version: catalogue.version };
}

module.exports = { loadCatalogue, planUpdate, release, isResourceKey, readIndex, matches };
