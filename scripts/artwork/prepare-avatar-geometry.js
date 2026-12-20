const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gzipSync } = require('node:zlib');

const preview = path.join(__dirname, '../../assets/ships/ship_preview');
const [mode, argument, sourceOverride] = process.argv.slice(2);
const ship = mode === '--ship' ? argument : mode === '--prophecy' ? 'prophecy' : 'avatar';
const configurations = JSON.parse(readFileSync(path.join(preview, 'ships.json'), 'utf8'));
const geometryPath = Object.hasOwn(configurations, ship) && configurations[ship].geometry?.resource;
if (!geometryPath?.startsWith('res:/')) throw new Error(`No configured hull geometry for ${ship}.`);
const resource = geometryPath.slice(5);
const indexed = JSON.parse(readFileSync(path.join(preview, 'resources.json'), 'utf8'))[resource];
const digest = indexed.split('_').at(-1);
const sourcePath = mode === '--ship' ? sourceOverride : mode === '--prophecy' ? argument : mode;
const source = readFileSync(sourcePath || path.join(preview, 'resources', indexed));
if (createHash('md5').update(source).digest('hex') !== digest) {
  throw new Error(`${ship} geometry does not match the asset index.`);
}

// Invoke the exact worker used by CCPWGL2, with its normal geometry options.
let geometry;
const self = {
  postMessage(message) {
    if (message.error) throw new Error(message.error.message);
    if (message.result) geometry = message.result;
  }
};
const worker = path.join(preview, 'vendor/ccpwgl2_gr2.worker.js');
const context = vm.createContext({ self, TextDecoder, TextEncoder, console, source });
vm.runInContext(readFileSync(worker, 'utf8'), context, { filename: worker });
vm.runInContext('self.onmessage({ data: { id: 1, buffer: Uint8Array.from(source).buffer, options: { firstMeshOnly: true, unpackTangents: false } } });', context);
if (!geometry?.meshes?.[0]?._prepared) throw new Error(`The ${ship} geometry worker returned no mesh.`);

// Keep shared vertex and index buffers and the exact typed views over them.
const payload = [];
const offsets = new Map();
let offset = 0;
const align = size => Math.ceil(size / 8) * 8;
const metadata = Buffer.from(JSON.stringify(geometry, (_, value) => {
  if (!ArrayBuffer.isView(value)) return value;
  if (!offsets.has(value.buffer)) {
    const bytes = Buffer.from(value.buffer);
    offsets.set(value.buffer, offset);
    payload.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length));
    offset += align(bytes.length);
  }
  return { $view: value.constructor.name, offset: offsets.get(value.buffer) + value.byteOffset, length: value.length };
}));
const prefix = Buffer.alloc(align(4 + metadata.length));
prefix.writeUInt32LE(metadata.length);
metadata.copy(prefix, 4);
const packed = gzipSync(Buffer.concat([prefix, ...payload]), { level: 9 });
const directory = path.join(preview, 'geometry');
mkdirSync(directory, { recursive: true });
const filename = path.join(directory, `${ship}-${digest}.bin.gz`);
writeFileSync(filename, packed);
console.log(`${path.basename(filename)} ${packed.length} bytes`);
