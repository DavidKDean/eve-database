const { randomUUID } = require('node:crypto');
const { link, mkdir, readFile, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');

const snapshotPrefix = 'data:image/webp;base64,';
const maxShipSnapshotLength = 400_000;

function createShipSnapshotStore(appRoot) {
  const snapshots = path.join(appRoot, 'assets', 'ships', 'ship_snapshots');
  const configurations = path.join(appRoot, 'assets', 'ships', 'ship_preview', 'ships.json');
  return async ({ id, faction, image } = {}) => {
    if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) ||
        typeof faction !== 'string' || faction.length > 64 || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(faction) ||
        typeof image !== 'string' || image.length > maxShipSnapshotLength ||
        !image.startsWith(snapshotPrefix)) return false;
    const encoded = image.slice(snapshotPrefix.length);
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length < 30 || bytes.toString('base64') !== encoded ||
        bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) !== bytes.length - 8 ||
        bytes.toString('ascii', 8, 16) !== 'WEBPVP8X' || bytes.readUInt32LE(16) !== 10 ||
        !(bytes[20] & 0x10) || (bytes[20] & 0x02) ||
        bytes.readUIntLE(24, 3) >= 496 || bytes.readUIntLE(27, 3) >= 496) return false;
    try {
      const ships = JSON.parse(await readFile(configurations, 'utf8'));
      if (!Object.hasOwn(ships, id)) return false;
      const directory = path.join(snapshots, faction);
      await mkdir(directory, { recursive: true });
      const temporary = path.join(directory, `.${randomUUID()}.tmp`);
      try {
        await writeFile(temporary, bytes, { flag: 'wx' });
        // Publish the complete file once, even if both apps capture the same ship.
        try {
          await link(temporary, path.join(directory, `${id}.webp`));
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
        }
      } finally {
        await rm(temporary, { force: true });
      }
      return true;
    } catch {
      return false;
    }
  };
}

module.exports = { createShipSnapshotStore, maxShipSnapshotLength };
