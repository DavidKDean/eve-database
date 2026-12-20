const { copyFileSync, existsSync, mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

async function createItemAttributeFormatter(readTable, { clientCache, groupNames, typeNames }) {
  const attributes = new Map();
  const units = new Map();
  const icons = new Map();
  const bundledIcons = new Map();
  const resourcePaths = new Map();
  const iconDirectory = join(__dirname, '../../assets/icons/modules/info');
  if (clientCache) {
    for (const line of readFileSync(join(clientCache, 'tq/resfileindex.txt'), 'utf8').split(/\r?\n/)) {
      const [resource, file] = line.split(',', 2);
      if (file) resourcePaths.set(resource.toLowerCase(), file);
    }
    mkdirSync(iconDirectory, { recursive: true });
  }
  for await (const icon of readTable('icons')) icons.set(icon.iconID, icon.iconFile);
  for await (const item of readTable('dogmaAttributes')) attributes.set(item.attributeID, item);
  for await (const unit of readTable('dogmaUnits')) units.set(unit.unitID, unit.displayName?.en);

  function bundleIcon(id) {
    if (!id) return undefined;
    if (!bundledIcons.has(id)) {
      const webp = `${id}.webp`;
      if (existsSync(join(iconDirectory, webp))) {
        bundledIcons.set(id, webp);
        return webp;
      }
      const resource = icons.get(id)?.toLowerCase();
      const file = resource?.startsWith('res:/ui/texture/') && resource.endsWith('.png') && resourcePaths.get(resource);
      const name = `${id}.png`;
      const destination = join(iconDirectory, name);
      if (file && existsSync(join(clientCache, 'ResFiles', file))) {
        copyFileSync(join(clientCache, 'ResFiles', file), destination);
      }
      bundledIcons.set(id, existsSync(destination) ? name : undefined);
    }
    return bundledIcons.get(id);
  }
  function stat(label, value, iconId) {
    const icon = bundleIcon(iconId);
    return icon ? [label, value, icon] : [label, value];
  }

  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
  function format(value, unit) {
    const suffix = units.get(unit);
    switch (unit) {
      case 101: return `${number.format(value / 1000)} s`;
      case 104: return `${number.format(value)}×`;
      case 108:
      case 111: return `${number.format((1 - value) * 100)}%`;
      case 109: return `${number.format((value - 1) * 100)}%`;
      case 127: return `${number.format(value * 100)}%`;
      case 115: return groupNames.get(value) ?? String(value);
      case 116: return typeNames.get(value) ?? String(value);
      case 117: return ['Small', 'Medium', 'Large', 'Capital'][value - 1] ?? String(value);
      case 119: return attributes.get(value)?.displayName?.en ?? String(value);
      case 129: return `${number.format(value)} h`;
      case 137: return value ? 'Yes' : 'No';
      case 139: return `${value > 0 ? '+' : ''}${number.format(value)}`;
      case 140: return number.format(value);
      default: return suffix === '%' ? `${number.format(value)}%` :
        [number.format(value), unit === 9 ? 'm³' : suffix].filter(Boolean).join(' ');
    }
  }

  function itemStats(type, values, { includeMass = false } = {}) {
    const stats = [];
    if (type.volume != null) stats.push(stat('Volume', format(type.volume, 9), attributes.get(161)?.iconID));
    if (type.capacity > 0) stats.push(stat('Capacity', format(type.capacity, 9), attributes.get(38)?.iconID));
    if (type.packagedVolume != null && type.packagedVolume !== type.volume) {
      stats.push(stat('Packaged volume', format(type.packagedVolume, 9), attributes.get(161)?.iconID));
    }
    if (includeMass && type.mass > 0 && !values.has(4)) {
      stats.push(stat('Mass', format(type.mass, 2), attributes.get(4)?.iconID));
    }
    for (const [id, value] of values) {
      const attribute = attributes.get(id);
      const label = attribute?.displayName?.en;
      if (!attribute?.published || !label || !Number.isFinite(value) ||
          /^requiredSkill\d/.test(attribute.name) || (!value && !attribute.displayWhenZero)) continue;
      stats.push(stat(label, format(value, attribute.unitID), attribute.iconID));
    }
    return stats;
  }
  return { bundleIcon, itemStats };
}

module.exports = { createItemAttributeFormatter };
