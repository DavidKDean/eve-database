const { randomUUID } = require('node:crypto');
const { COPYFILE_EXCL } = require('node:fs').constants;
const fs = require('node:fs/promises');
const path = require('node:path');

const folderName = 'EVE Database Model Packs';
const marker = '.eve-database-model-packs';
const downloadFolder = '.eve-database-pack-download';
const downloadMarker = '.eve-database-download';
const bucketName = /^[a-f0-9]{2}$/;
const resourceName = /^[a-f0-9]{16}_[a-f0-9]{32}$/;
const locationId = /^[a-f0-9-]{36}$/;

function samePath(left, right) {
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function within(directory, parent) {
  const relative = path.relative(parent, directory);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

async function optional(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  }
}

async function* resources(directory) {
  const buckets = await optional(() => fs.readdir(directory, { withFileTypes: true }));
  for (const bucket of buckets ?? []) {
    if (!bucket.isDirectory() || !bucketName.test(bucket.name)) continue;
    const subdirectory = path.join(directory, bucket.name);
    if (!samePath(await fs.realpath(subdirectory), subdirectory)) continue;
    for (const file of await fs.readdir(subdirectory, { withFileTypes: true })) {
      if (file.isFile() && resourceName.test(file.name) && file.name.startsWith(bucket.name)) {
        yield path.join(bucket.name, file.name);
      }
    }
  }
}

async function clearPackDownload(directory) {
  const work = path.join(directory, downloadFolder);
  const actual = await optional(() => fs.realpath(work));
  if (!actual) return;
  const metadata = await optional(() => fs.lstat(path.join(work, downloadMarker)));
  if (!samePath(actual, work) || !metadata?.isFile()) {
    throw new Error('The model packs download folder cannot be cleaned safely.');
  }
  await fs.rm(work, { recursive: true, force: true });
}

function createModelPackLocation(profile, installDirectory) {
  const defaultDirectory = path.join(profile, 'model-packs');
  const preferences = path.join(profile, 'model-pack-location.json');
  let busy = false;

  async function load() {
    const stored = await optional(() => fs.readFile(preferences, 'utf8'));
    return stored === undefined ? { retired: [] } : JSON.parse(stored);
  }

  async function save(state) {
    await fs.mkdir(profile, { recursive: true });
    const temporary = path.join(profile, `model-pack-location-${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, JSON.stringify(state), { flag: 'wx' });
      await fs.rename(temporary, preferences);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  async function ownedDirectory(location, allowMissingMarker = false) {
    if (!location || !path.isAbsolute(location.directory) ||
        path.basename(location.directory) !== folderName || !locationId.test(location.id)) {
      throw new Error('The saved model packs location is invalid.');
    }
    const directory = await optional(() => fs.realpath(location.directory));
    if (!directory) {
      await fs.access(path.parse(location.directory).root);
      return undefined;
    }
    if (!samePath(directory, location.directory)) {
      throw new Error('The model packs folder no longer belongs to this installation.');
    }
    const markerPath = path.join(directory, marker);
    const metadata = await optional(() => fs.lstat(markerPath));
    if (allowMissingMarker && !metadata) return undefined;
    const id = metadata?.isFile() ? await fs.readFile(markerPath, 'utf8') : undefined;
    if (id !== location.id) throw new Error('The model packs folder no longer belongs to this installation.');
    return directory;
  }

  async function removeCustom(location) {
    const directory = await ownedDirectory(location, true);
    if (!directory) return;
    await clearPackDownload(directory);
    const buckets = new Set();
    for await (const relative of resources(directory)) {
      await fs.unlink(path.join(directory, relative));
      buckets.add(path.dirname(relative));
    }
    for (const bucket of buckets) await removeEmptyDirectory(path.join(directory, bucket));
    await fs.unlink(path.join(directory, marker));
    await removeEmptyDirectory(directory);
  }

  async function removeEmptyDirectory(directory) {
    try {
      await fs.rmdir(directory);
    } catch (error) {
      if (error.code !== 'ENOTEMPTY' && error.code !== 'ENOENT') throw error;
    }
  }

  async function removeDefaultResources() {
    const actual = await optional(() => fs.realpath(defaultDirectory));
    if (!actual || !samePath(actual, defaultDirectory)) return;
    for await (const relative of resources(defaultDirectory)) {
      await fs.unlink(path.join(defaultDirectory, relative));
    }
  }

  async function finishMove(state) {
    if (state.pending) {
      await removeCustom(state.pending);
      delete state.pending;
      await save(state);
    }
    if (state.retired.length) {
      for (const previous of state.retired) {
        if (previous === null) await removeDefaultResources();
        else await removeCustom(previous);
      }
      state.retired = [];
      await save(state);
    }
  }

  let currentDirectory = defaultDirectory;
  const ready = load().then(state => {
    currentDirectory = state.active?.directory ?? defaultDirectory;
  }).catch(() => {});

  async function directory() {
    await ready;
    return currentDirectory;
  }

  async function hasResources() {
    const selected = await directory();
    const real = await optional(() => fs.realpath(selected));
    if (!real || !samePath(real, selected)) return false;
    for await (const key of resources(selected)) {
      if (key) return true;
    }
    return false;
  }

  async function openDirectory() {
    const state = await load();
    if (state.active) {
      const selected = await ownedDirectory(state.active);
      if (!selected) throw new Error('The selected model packs folder is unavailable.');
      return selected;
    }
    await fs.mkdir(defaultDirectory, { recursive: true });
    return defaultDirectory;
  }

  async function move(parent) {
    if (busy) throw new Error('A model pack operation is already in progress.');
    busy = true;
    try {
      await ready;
      const state = await load();
      await finishMove(state);
      const source = state.active ? await ownedDirectory(state.active) : defaultDirectory;
      if (!source) throw new Error('Reconnect the drive containing the current model packs.');
      const actualSource = await optional(() => fs.realpath(source));
      if (actualSource && !samePath(source, actualSource)) throw new Error('Choose a model packs folder without a directory link.');
      if (actualSource) await clearPackDownload(source);
      const destination = path.join(await fs.realpath(parent), folderName);
      if (samePath(source, destination)) return source;
      if (within(destination, source)) {
        throw new Error('Choose a folder outside the current model packs location.');
      }
      if (within(destination, profile) || (installDirectory && within(destination, installDirectory))) {
        throw new Error('Choose a folder outside the EVE Database installation and profile folders.');
      }
      const next = { directory: destination, id: randomUUID() };
      await fs.mkdir(destination);
      try {
        await fs.writeFile(path.join(destination, marker), next.id, { flag: 'wx' });
        await save({ ...state, pending: next });
      } catch (error) {
        await fs.rm(path.join(destination, marker), { force: true });
        await removeEmptyDirectory(destination);
        throw error;
      }
      try {
        const buckets = new Set();
        for await (const key of resources(source)) {
          const bucket = path.dirname(key);
          if (!buckets.has(bucket)) {
            await fs.mkdir(path.join(destination, bucket));
            buckets.add(bucket);
          }
          await fs.copyFile(path.join(source, key), path.join(destination, key), COPYFILE_EXCL);
        }
        await save({ active: next, retired: [state.active ?? null] });
      } catch (error) {
        await finishMove(await load()).catch(() => {});
        throw error;
      }
      currentDirectory = destination;
      // A locked original can be cleaned up on a later move or on uninstall.
      await finishMove(await load()).catch(() => {});
      return destination;
    } finally {
      busy = false;
    }
  }

  async function uninstall() {
    const state = await load();
    if (state.pending) await removeCustom(state.pending);
    for (const location of state.retired) {
      if (location) await removeCustom(location);
    }
    if (state.active) await removeCustom(state.active);
  }

  async function withDirectory(run) {
    if (busy) throw new Error('A model pack operation is already in progress.');
    busy = true;
    try {
      const selected = await openDirectory();
      if (!samePath(await fs.realpath(selected), selected)) {
        throw new Error('Choose a model packs folder without a directory link.');
      }
      return await run(selected);
    } finally {
      busy = false;
    }
  }

  function install(run) {
    return withDirectory(async selected => {
      await clearPackDownload(selected);
      const work = path.join(selected, downloadFolder);
      await fs.mkdir(work);
      try {
        await fs.writeFile(path.join(work, downloadMarker), '', { flag: 'wx' });
        return await run(selected, work);
      } finally {
        await clearPackDownload(selected);
      }
    });
  }

  return { directory, hasResources, openDirectory, move, withDirectory, install, uninstall };
}

module.exports = { createModelPackLocation, samePath };
