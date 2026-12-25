// Record payload offsets in the actual uncompressed desktop release archives.
// Updating part of a pack then needs only the bytes of the changed resources.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');

async function indexDesktopPacks(directory, manifest) {
  const seen = new Set();
  const contents = [];
  for (const pack of manifest.packs) {
    const files = [];
    const archive = path.join(directory, pack.name);
    if (path.basename(pack.name) !== pack.name || fs.statSync(archive).size !== pack.bytes) throw Error('Invalid archive ' + pack.name);
    let offset = 0, bytes = 0;
    const fd = fs.openSync(archive, 'r');
    try {
      const buffer = Buffer.alloc(1024 * 1024);
      for (let i = 0; i < pack.files; i++) {
        if (fs.readSync(fd, buffer, 0, 512, offset) !== 512) throw Error('Truncated header');
        const key = buffer.toString('ascii', 0, 52);
        const size = Number.parseInt(buffer.toString('ascii', 124, 136), 8);
        if (!/^([a-f0-9]{2})\/\1[a-f0-9]{14}_[a-f0-9]{32}$/.test(key) || seen.has(key) ||
            ![0, 48].includes(buffer[156]) || !Number.isSafeInteger(size) || size <= 0) {
          throw Error('Expected unique regular files with standard tar headers in ' + pack.name);
        }
        seen.add(key);
        offset += 512;
        const hash = createHash('sha256');
        for (let read = 0; read < size;) {
          const length = fs.readSync(fd, buffer, 0, Math.min(buffer.length, size - read), offset + read);
          if (!length) throw Error('Truncated file ' + key);
          hash.update(buffer.subarray(0, length));
          read += length;
        }
        files.push([key, size, hash.digest('hex')]);
        bytes += size;
        offset += Math.ceil(size / 512) * 512;
      }
      if (bytes !== pack.inputBytes || offset + 1024 > pack.bytes || fs.readSync(fd, buffer, 0, 1024, offset) !== 1024 ||
          !buffer.subarray(0, 1024).equals(Buffer.alloc(1024))) throw Error('Unexpected tar layout: ' + pack.name);
    } finally {
      fs.closeSync(fd);
    }
    contents.push(files);
    console.log('Indexed', pack.name, files.length);
  }
  const index = gzipSync(JSON.stringify(contents), { level: 9 });
  const name = 'model-pack-index-v' + manifest.version + '.json.gz';
  fs.writeFileSync(path.join(directory, name), index);
  manifest.index = { name, bytes: index.length, sha256: createHash('sha256').update(index).digest('hex') };
}

if (require.main === module) {
  const dir = process.argv[2];
  const file = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  indexDesktopPacks(dir, manifest).then(() => fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n'));
}
module.exports = { indexDesktopPacks };
