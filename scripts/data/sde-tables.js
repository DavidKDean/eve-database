const { createReadStream, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createInterface } = require('node:readline');

function readJsonl(file) {
  return readFileSync(file, 'utf8').split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
}

function createSdeTableReader(directory) {
  return async function* readTable(name) {
    const input = createReadStream(join(directory, `${name}.jsonl`), { encoding: 'utf8' });
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (line.trim()) yield JSON.parse(line);
    }
  };
}

module.exports = { readJsonl, createSdeTableReader };
