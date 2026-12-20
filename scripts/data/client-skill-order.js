const fs = require('node:fs');
const path = require('node:path');

function readClientSkillOrder(cache) {
  const index = fs.readFileSync(path.join(cache, 'tq', 'resfileindex.txt'), 'utf8');
  const resource = /^res:\/staticdata\/requiredskillsfortypes\.fsdbinary,([^,]+)/mi.exec(index)?.[1];
  if (!resource) throw new Error('Client skill requirements are missing from the resource index.');
  const data = fs.readFileSync(path.join(cache, 'ResFiles', resource));
  const orders = new Map();
  const word = offset => data.readUInt32LE(offset);
  const isWord = offset => offset >= 0 && offset + 8 <= data.length && word(offset + 4) === 0;

  // The index points to lists of blocks. Block offsets are relative to the
  // file payload, which starts after the 24-byte header.
  for (let offset = 24; offset + 24 <= data.length; offset += 8) {
    const typeId = word(offset);
    const blockIndex = word(offset + 8) + 24;
    const count = word(offset + 16);
    if (!typeId || !count || count > 6 || blockIndex % 8 || !isWord(offset)
      || !isWord(offset + 8) || !isWord(offset + 16) || !isWord(blockIndex)) continue;
    const blockCount = word(blockIndex);
    if (!blockCount || blockCount > 8 || !isWord(blockIndex + 8 * blockCount)) continue;
    const rows = [];
    for (let block = 1; block <= blockCount; block++) {
      const entry = blockIndex + block * 8;
      const start = word(entry) + 24;
      if (!isWord(entry) || start < blockIndex + 8 * (blockCount + 1) || !isWord(start)) break;
      const size = word(start);
      if (size > count - rows.length || start + 8 * (size + 1) > data.length) break;
      for (let row = 1; row <= size; row++) {
        const position = start + row * 8;
        rows.push([word(position), word(position + 4)]);
      }
    }
    if (rows.length !== count || rows.some(([id, rank]) => !id || rank < 1 || rank > 5)
      || new Set(rows.map(([id]) => id)).size !== count) continue;
    const candidates = orders.get(typeId) ?? [];
    candidates.push(rows);
    orders.set(typeId, candidates);
  }
  return orders;
}

function orderSkillRequirements(orders, typeId, rows) {
  const expected = new Map(rows);
  return orders?.get(typeId)?.find(order =>
    order.length === rows.length && order.every(([id, rank]) => expected.get(id) === rank)) ?? rows;
}

module.exports = { readClientSkillOrder, orderSkillRequirements };
