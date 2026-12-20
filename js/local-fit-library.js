const { readFileSync, writeFileSync, renameSync, rmSync } = require('node:fs');
const { randomUUID } = require('node:crypto');

function validFit(fit) {
  return typeof fit?.id === 'string' && fit.id.length > 0 && typeof fit.name === 'string' &&
    typeof fit.hull === 'string' && Array.isArray(fit.slots) && fit.slots.length === 7 &&
    fit.slots.every(slot => typeof slot === 'string');
}

function createLocalFitLibrary(filename) {
  return ({ action, fit, id, legacy } = {}) => {
    try {
      let fits;
      try {
        fits = JSON.parse(readFileSync(filename, 'utf8'));
        if (!Array.isArray(fits) || !fits.every(validFit)) throw new Error('Invalid fit library');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        fits = [];
      }

      let next = fits;
      if (action === 'load') {
        if (Array.isArray(legacy) && legacy.length) {
          const byId = new Map(fits.map(entry => [entry.id, entry]));
          for (const entry of legacy.filter(validFit)) {
            if (!byId.has(entry.id)) byId.set(entry.id, entry);
          }
          if (byId.size !== fits.length) next = [...byId.values()];
        }
      } else if (action === 'save' && validFit(fit)) {
        next = [...fits.filter(entry => entry.id !== fit.id), fit];
      } else if (action === 'delete' && typeof id === 'string') {
        next = fits.filter(entry => entry.id !== id);
      } else {
        return { error: 'Invalid saved fit request.' };
      }

      if (next !== fits) {
        const temporary = `${filename}.${randomUUID()}.tmp`;
        try {
          writeFileSync(temporary, JSON.stringify(next), { flag: 'wx' });
          renameSync(temporary, filename);
        } finally {
          rmSync(temporary, { force: true });
        }
      }
      return { data: next };
    } catch {
      return { error: 'The shared saved fittings could not be accessed.' };
    }
  };
}

module.exports = { createLocalFitLibrary };
