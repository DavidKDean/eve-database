const { existsSync, lstatSync, mkdirSync, renameSync } = require('node:fs');
const path = require('node:path');

function windowsProfilePaths(appData) {
  return {
    current: path.join(appData, 'EVE Database'),
    legacy: path.join(appData, 'eve-database-electron')
  };
}

function prepareWindowsProfile(appData) {
  const { current, legacy } = windowsProfilePaths(appData);
  if (!existsSync(current) && existsSync(legacy)) {
    const previous = lstatSync(legacy);
    if (previous.isDirectory() && !previous.isSymbolicLink()) {
      try {
        renameSync(legacy, current);
      } catch (error) {
        if (!existsSync(current) || existsSync(legacy)) throw error;
      }
    }
  }
  mkdirSync(current, { recursive: true });
  return current;
}

function prepareWindowsBrowserProfile(localAppData) {
  const profile = path.join(localAppData, 'EVE Database', 'browser');
  mkdirSync(profile, { recursive: true });
  return profile;
}

module.exports = { prepareWindowsProfile, prepareWindowsBrowserProfile, windowsProfilePaths };
