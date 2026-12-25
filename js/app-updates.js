const { app, dialog, net, shell } = require('electron');
const { existsSync } = require('node:fs');
const path = require('node:path');

function createAppSettings(modelPacks) {
  let busy = false;
  let failure;
  let updater;
  let progressWindow;

  // Reading the public release is silent, even when the desktop updater has no feed.
  async function getVersionStatus() {
    try {
      const response = await net.fetch('https://api.github.com/repos/DavidKDean/eve-database/releases/latest', {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) {
        await response.body?.cancel();
        return null;
      }
      const release = await response.json();
      const latest = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1];
      const version = app.getVersion();
      if (!latest || release.draft || release.prerelease || !/^\d+\.\d+\.\d+$/.test(version)) return null;
      const outdated = version.localeCompare(latest, 'en', { numeric: true }) < 0;
      return { latest, outdated };
    } catch {
      return null;
    }
  }

  async function checkForUpdates(window) {
    if (busy) return;
    busy = true;
    progressWindow = window;
    const show = options => window && !window.isDestroyed()
      ? dialog.showMessageBox(window, options)
      : dialog.showMessageBox(options);
    try {
      if (!app.isPackaged || !existsSync(path.join(process.resourcesPath, 'app-update.yml'))) {
        await show({ message: 'This build has no update feed.' });
        return;
      }
      if (!updater) {
        updater = require('electron-updater').autoUpdater;
        updater.autoDownload = false;
        updater.autoInstallOnAppQuit = false;
        updater.on('error', error => { failure = error; });
        updater.on('download-progress', ({ percent }) => {
          if (progressWindow && !progressWindow.isDestroyed()) progressWindow.setProgressBar(percent / 100);
        });
      }
      failure = undefined;
      const result = await updater.checkForUpdates();
      if (failure) throw failure;
      if (!result?.isUpdateAvailable) {
        await show({ message: 'EVE Database is up to date.' });
        return;
      }
      const { response } = await show({
        message: `EVE Database ${result.updateInfo.version} is available.`,
        buttons: ['Download', 'Later'],
        cancelId: 1
      });
      if (response !== 0) return;
      if (window && !window.isDestroyed()) window.setProgressBar(2);
      await updater.downloadUpdate();
      const restart = await show({
        message: 'The update is ready. Restart EVE Database to install it.',
        buttons: ['Restart to update', 'Later'],
        cancelId: 1
      });
      if (restart.response === 0) updater.quitAndInstall(true, true);
    } catch (error) {
      await show({
        type: 'error',
        message: 'EVE Database could not update.',
        detail: error.message
      });
    } finally {
      if (window && !window.isDestroyed()) window.setProgressBar(-1);
      progressWindow = undefined;
      busy = false;
    }
  }

  async function openModelPacks() {
    try {
      const modelPackDirectory = await modelPacks.openDirectory();
      const error = await shell.openPath(modelPackDirectory);
      if (error) throw new Error(error);
    } catch (error) {
      dialog.showErrorBox('EVE Database model packs', error.message);
    }
  }

  async function moveModelPacks(window) {
    try {
      const options = {
        title: 'Choose a new location for model packs',
        buttonLabel: 'Move model packs',
        defaultPath: path.dirname(await modelPacks.directory()),
        properties: ['openDirectory', 'createDirectory']
      };
      const result = await (window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options));
      return { data: result.canceled ? null : await modelPacks.move(result.filePaths[0]) };
    } catch (error) {
      if (error.code === 'EEXIST') return { error: 'The destination already has an EVE Database Model Packs folder.' };
      if (error.code === 'ENOSPC') return { error: 'There is not enough space on the destination drive. Your existing packs are still in place.' };
      return { error: error.message };
    }
  }

  return { getVersionStatus, checkForUpdates, openModelPacks, moveModelPacks, modelPacksLocation: modelPacks.directory };
}

module.exports = { createAppSettings };
