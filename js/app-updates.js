const { app, dialog, shell } = require('electron');
const { existsSync } = require('node:fs');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');

function createAppSettings(modelPackDirectory) {
  let busy = false;
  let failure;
  let updater;
  let progressWindow;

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
      await mkdir(modelPackDirectory, { recursive: true });
      const error = await shell.openPath(modelPackDirectory);
      if (error) throw new Error(error);
    } catch (error) {
      dialog.showErrorBox('EVE Database model packs', error.message);
    }
  }

  return { checkForUpdates, openModelPacks };
}

module.exports = { createAppSettings };
