const fs = require('node:fs');
const path = require('node:path');
const { readJsonl } = require('./sde-tables');

const [table] = process.argv.slice(2);
if (!table) throw new Error('Supply CCP typeBonus.jsonl.');

const rows = readJsonl(table);
const units = { 105: '%', 104: '×', 1: ' m', 3: ' s' };
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = text => text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => entities[name])
  .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
    const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
    return point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
const anchor = /<a\b[^>]*?href\s*=\s*["']?showinfo:(\d+)["']?\s*>(.*?)<\/a>/gis;
const ships = [];
const bonusTextIds = new Map();
const targetIds = new Map();
const targets = [];
let count = 0;
let conflicts = 0;

for (const row of rows) {
  const bonuses = [...(row.types ?? []).flatMap(group => group.bonuses ?? []),
    ...(row.roleBonuses ?? []), ...(row.miscBonuses ?? [])];
  const lines = new Map();
  for (const bonus of bonuses) {
    const raw = bonus.bonusText?.en ?? '';
    const description = plain(raw).trim();
    if (!description) continue;
    const key = Number.isFinite(bonus.bonus) ? `${bonus.bonus}${units[bonus.unitID] ?? ''} ${description}` : description;
    const links = [];
    for (const match of raw.matchAll(anchor)) {
      const start = plain(raw.slice(0, match.index)).trimStart().length;
      const label = plain(match[2]);
      if (label && description.startsWith(label, start)) {
        links.push([key.length - description.length + start, label.length, Number(match[1])]);
      }
    }
    const previous = lines.get(key);
    if (previous !== undefined && JSON.stringify(previous) !== JSON.stringify(links)) {
      if (previous !== null) conflicts++;
      lines.set(key, null);
    } else {
      lines.set(key, links);
    }
  }
  const entries = [...lines].filter(([, links]) => links?.length);
  if (entries.length) {
    count += entries.length;
    const indexed = entries.map(([text, links]) => {
      if (!bonusTextIds.has(text)) bonusTextIds.set(text, bonusTextIds.size);
      const key = JSON.stringify(links);
      if (!targetIds.has(key)) {
        targetIds.set(key, targets.length);
        targets.push(links);
      }
      return [bonusTextIds.get(text), targetIds.get(key)];
    });
    ships.push(`  ${JSON.stringify(row.typeID)}: ${JSON.stringify(Object.fromEntries(indexed))}`);
  }
}

const output = path.resolve(__dirname, '../../data/ship-bonus-links.js');
fs.writeFileSync(output, `// CCP typeBonus Show Info targets by ship type ID and bonus line.
window.eveShipBonusTextIds = ${JSON.stringify(Object.fromEntries(bonusTextIds))};
window.eveShipBonusTargets = ${JSON.stringify(targets)};
window.eveShipBonusLinks = {
${ships.join(',\n')}
};\n`);
console.log(`Exported ${count} linked bonus lines across ${ships.length} ship records. Conflicts within the same ship: ${conflicts}.`);
