const { gzipSync, gunzipSync } = require('node:zlib');

function packCatalogueData(data, level = 9) {
  return gzipSync(JSON.stringify(data), { level }).toString('base64');
}

function unpackCatalogueData(payload) {
  return JSON.parse(gunzipSync(Buffer.from(payload, 'base64')));
}

module.exports = { packCatalogueData, unpackCatalogueData };
