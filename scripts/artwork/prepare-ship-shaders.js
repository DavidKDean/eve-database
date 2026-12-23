const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const preview = path.join(__dirname, '../../assets/ships/ship_preview');
const manifest = JSON.parse(readFileSync(path.join(preview, 'resources.json'), 'utf8'));
const ships = JSON.parse(readFileSync(path.join(preview, 'ships.json'), 'utf8'));
const particleShader = 'graphics/effect.dx11/managed/space/specialfx/particles/motionvector.sm_hi';
const particleOnly = process.argv[3] === '--motionvector-only';
const shaderNames = new Set(particleOnly ? [particleShader] : [
  ...Object.values(ships).flatMap(ship => ship.shaders),
  particleShader
]);

// Only the translator runs in Node. These globals let the browser bundle load
// without creating a canvas or executing its rendering engine.
globalThis.window = globalThis;
globalThis.location = new URL('http://127.0.0.1/');
for (const type of ['WebGLShader', 'WebGLProgram', 'WebGLBuffer', 'WebGLFramebuffer',
  'WebGLRenderbuffer', 'WebGLTexture', 'WebGLUniformLocation', 'WebGLRenderingContext',
  'WebGL2RenderingContext', 'HTMLCanvasElement', 'HTMLImageElement', 'HTMLVideoElement',
  'Image', 'ImageBitmap', 'Worker', 'Audio']) globalThis[type] = class {};
const bundle = path.join(preview, 'vendor/ccpwgl2_int.min.js');
const exportAnchor = 'e.EveSOFDataHandler=DUi';
const javascript = readFileSync(bundle, 'utf8');
if (javascript.split(exportAnchor).length !== 2) throw new Error('CCPWGL2 compiler export anchor changed.');
const compiler = new Module(bundle);
compiler._compile(javascript.replace(exportAnchor, 'e.precompile=Yfe.buildEffect.bind(Yfe),' + exportAnchor), bundle);

const output = path.join(preview, 'shaders');
mkdirSync(output, { recursive: true });
const packageManifest = path.join(preview, 'shader-packages.json');
const packages = particleOnly ? JSON.parse(readFileSync(packageManifest, 'utf8')) : {};
for (const name of shaderNames) {
  const file = name.endsWith('.sm_depth') ? name : `${name}.sm_hi`;
  const shader = name === particleShader ? particleShader : `graphics/effect.dx11/managed/space/spaceobject/v5/quad/${file}`;
  const indexedFile = manifest[shader];
  const digest = indexedFile.split('_').at(-1);
  const source = readFileSync(path.join(process.argv[2] || 'C:/CCP/EVE/ResFiles', indexedFile));
  if (createHash('md5').update(source).digest('hex') !== digest) {
    throw new Error(`${name} source does not match the asset index.`);
  }
  packages[name] = {};
  for (const depthRange of ['forward', 'none']) {
    const variants = [16, 32].map(textureUnitBudget => {
      const compiled = compiler.exports.precompile(source, {
        source: `res:/${shader}`,
        localLights: 'packed-texture',
        textureUnitBudget,
        emitterOptions: { depthRange, clipYFlip: true, packedLightProfiles: true }
      });
      const graph = Buffer.from(JSON.stringify(compiled.permutationGraph));
      const graphLength = Buffer.alloc(4);
      graphLength.writeUInt32LE(graph.length);
      return Buffer.concat([graphLength, graph, compiled.bytes]);
    });
    const shared = variants[0].equals(variants[1]);
    packages[name][depthRange] = {};
    for (const [index, budget] of [16, 32].entries()) {
      const suffix = shared ? '' : `-${budget}`;
      const filename = `shaders/${path.basename(name)}-${digest}-${depthRange}${suffix}.bin.gz`;
      packages[name][depthRange][budget] = filename;
      if (shared && index === 1) continue;
      const compressed = gzipSync(variants[index], { level: 9 });
      writeFileSync(path.join(preview, filename), compressed);
      console.log(`${filename} ${compressed.length} bytes`);
    }
  }
}
writeFileSync(packageManifest, JSON.stringify(packages, null, 2) + '\n');
