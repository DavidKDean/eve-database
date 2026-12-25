const { app, BrowserWindow, Menu, dialog, shell, ipcMain, net, session } = require('electron');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { registerCharacterProfiles, resolveNames } = require('./character-service');
const { createLocalFitLibrary } = require('./local-fit-library');
const { createShipSnapshotStore } = require('./ship-snapshot-store');
const { browserUrl, startBrowserHost } = require('./browser-host');
const { createShipPreviewHost, startDesktopShipPreview } = require('./ship-preview-host');
const { createCombatMapService } = require('./combat-map-service');
const { createAppSettings } = require('./app-updates');
const { createModelPackLocation } = require('./model-pack-location');
const { createModelPackInstaller } = require('./model-pack-installer');
const { prepareWindowsProfile, prepareWindowsBrowserProfile, windowsProfilePaths } = require('./windows-profile');

const appRoot = path.resolve(__dirname, '..');
const indexPath = path.join(appRoot, 'index.html');
const saveShipSnapshot = createShipSnapshotStore(appRoot);
let characterAction;
let localFitAction;
let browserHost;
let serveShipPreview;
let desktopPreviewUrl;
let combatActivity;
let appSettings;
const shipPreviewLoads = new WeakMap();

function finishShipPreviewLoad(contents, id) {
  const load = shipPreviewLoads.get(contents);
  if (!load || load.id !== id) return;
  clearTimeout(load.timer);
  shipPreviewLoads.delete(contents);
  if (!contents.isDestroyed()) contents.setBackgroundThrottling(load.wasThrottled);
}

function isAppUrl(url) {
  try {
    return fileURLToPath(url) === indexPath;
  } catch {
    return false;
  }
}

function isAppFrame(event) {
  const frame = event.senderFrame;
  return Boolean(frame && frame === event.sender.mainFrame && isAppUrl(frame.url));
}

function allowAppPermission(contents, permission, details) {
  return (permission === 'clipboard-read' || permission === 'clipboard-sanitized-write') &&
    details?.isMainFrame !== false && isAppUrl(contents?.getURL()) &&
    (!details?.requestingUrl || isAppUrl(details.requestingUrl));
}

async function openBrowserApp(args) {
  try {
    browserHost ??= startBrowserHost(appRoot, characterAction, serveShipPreview, localFitAction, saveShipSnapshot, combatActivity, {
      version: app.getVersion(), getVersionStatus: appSettings.getVersionStatus, openModelPacks: appSettings.openModelPacks,
      modelPacksLocation: appSettings.modelPacksLocation, moveModelPacks: appSettings.moveModelPacks,
      modelPackInstaller: appSettings.modelPackInstaller
    });
    await browserHost;
    if (!args.includes('--no-open-browser')) await shell.openExternal(browserUrl);
  } catch {
    browserHost = undefined;
    dialog.showErrorBox('EVE Database', 'Could not open the browser app. Check whether port 47654 is already in use.');
    if (BrowserWindow.getAllWindows().length === 0) app.quit();
  }
}

function showWindow() {
  const existingWindow = BrowserWindow.getAllWindows()[0];
  if (existingWindow) {
    if (existingWindow.isMinimized()) existingWindow.restore();
    existingWindow.show();
    existingWindow.focus();
    return;
  }

  const window = new BrowserWindow({
    width: 1180,
    height: 900,
    minWidth: 760,
    minHeight: 650,
    title: 'EVE Database',
    icon: path.join(appRoot, 'assets', 'branding', process.platform === 'win32' ? 'app_icon_ed.ico' : 'app_icon_ed.png'),
    backgroundColor: '#101820',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  window.loadFile(indexPath);
}

const launchInBrowser = process.argv.includes('--browser');
const noOpenBrowser = process.argv.includes('--no-open-browser');
const defaultWindowsProfile = process.platform === 'win32' && !app.commandLine.hasSwitch('user-data-dir');
if (process.platform === 'win32' && app.isPackaged && process.argv.includes('--uninstall-model-packs')) {
  const profiles = defaultWindowsProfile ? Object.values(windowsProfilePaths(app.getPath('appData'))) : [app.getPath('userData')];
  void (async () => {
    for (const profile of profiles) await createModelPackLocation(profile).uninstall();
  })().then(() => app.exit(0), () => app.exit(1));
  return;
}
if (defaultWindowsProfile) {
  try {
    const appData = app.getPath('appData');
    const profile = launchInBrowser && !app.isPackaged
      ? prepareWindowsBrowserProfile(process.env.LOCALAPPDATA || path.resolve(appData, '..', 'Local'))
      : prepareWindowsProfile(appData);
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
  } catch (error) {
    dialog.showErrorBox('EVE Database', `Could not open the EVE Database profile. Close other copies of the app and try again.\n\n${error.message}`);
    app.exit(1);
    return;
  }
}
if (!app.requestSingleInstanceLock({ launchInBrowser, noOpenBrowser })) {
  app.quit();
  return;
}

app.on('second-instance', (_, args, _workingDirectory, launch) => {
  if (launch?.launchInBrowser ?? args.includes('--browser')) {
    void app.whenReady().then(() => openBrowserApp(launch?.noOpenBrowser ? ['--no-open-browser'] : args));
    return;
  }
  void app.whenReady().then(showWindow);
});

app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) =>
    allowAppPermission(contents, permission, details));
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) =>
    callback(allowAppPermission(contents, permission, details)));
  combatActivity = createCombatMapService(path.join(app.getPath('userData'), 'combat-map'), net.fetch, Date.now, resolveNames);
  ipcMain.handle('combat-map:activity', (event, request) =>
    isAppFrame(event) ? combatActivity(request) : { error: 'Request denied.' });
  ipcMain.handle('combat-map:open-killmail', (event, id) => {
    if (isAppFrame(event) && Number.isSafeInteger(id) && id > 0) {
      return shell.openExternal(`https://zkillboard.com/kill/${id}/`);
    }
  });
  const modelPacks = createModelPackLocation(app.getPath('userData'),
    app.isPackaged ? path.dirname(app.getPath('exe')) : undefined);
  serveShipPreview = createShipPreviewHost(appRoot, path.join(app.getPath('userData'), 'ship-preview-assets'), net.fetch, modelPacks.directory);
  ipcMain.handle('ship-snapshot:save', (event, request) =>
    isAppFrame(event) && saveShipSnapshot(request));
  ipcMain.handle('ship-preview:start', async event => {
    if (!isAppFrame(event)) throw new Error('Preview request denied');
    desktopPreviewUrl ??= startDesktopShipPreview(serveShipPreview).catch(error => {
      desktopPreviewUrl = undefined;
      throw error;
    });
    const url = await desktopPreviewUrl;
    const contents = event.sender;
    if (contents.isDestroyed()) throw new Error('The preview window closed');
    // The active preview prepares resources on animation frames, including while covered.
    // A canceled preview can report completion after its replacement starts.
    const previous = shipPreviewLoads.get(contents);
    const wasThrottled = previous?.wasThrottled ?? contents.getBackgroundThrottling();
    if (previous) clearTimeout(previous.timer);
    else contents.setBackgroundThrottling(false);
    const id = randomUUID();
    const timer = setTimeout(() => finishShipPreviewLoad(contents, id), 35_000);
    timer.unref();
    shipPreviewLoads.set(contents, { id, timer, wasThrottled });
    return { url, id };
  });
  ipcMain.on('ship-preview:loaded', (event, id) => {
    if (isAppFrame(event)) finishShipPreviewLoad(event.sender, id);
  });
  characterAction = registerCharacterProfiles(isAppFrame);
  localFitAction = createLocalFitLibrary(path.join(app.getPath('userData'), 'saved-fits.json'));
  ipcMain.handle('local-fits', (event, request) =>
    isAppFrame(event) ? localFitAction(request) : { error: 'Request denied.' });
  appSettings = createAppSettings(modelPacks);
  appSettings.modelPackInstaller = createModelPackInstaller(modelPacks, net.fetch);
  ipcMain.handle('app-settings:version', event => isAppFrame(event) ? app.getVersion() : undefined);
  ipcMain.handle('app-settings:version-status', event => isAppFrame(event) ? appSettings.getVersionStatus() : undefined);
  ipcMain.handle('app-settings:check-updates', event => {
    if (process.platform === 'win32' && isAppFrame(event)) {
      return appSettings.checkForUpdates(BrowserWindow.fromWebContents(event.sender));
    }
  });
  ipcMain.handle('app-settings:open-model-packs', event => {
    if (isAppFrame(event)) return appSettings.openModelPacks();
  });
  ipcMain.handle('app-settings:model-packs-location', event => {
    if (isAppFrame(event)) return appSettings.modelPacksLocation();
  });
  ipcMain.handle('app-settings:move-model-packs', event => isAppFrame(event)
    ? appSettings.moveModelPacks(BrowserWindow.fromWebContents(event.sender)) : { error: 'Request denied.' });
  ipcMain.handle('app-settings:check-model-packs', event => isAppFrame(event)
    ? appSettings.modelPackInstaller.check() : undefined);
  ipcMain.handle('app-settings:install-model-packs', (event, token) => isAppFrame(event)
    ? appSettings.modelPackInstaller.apply(token) : undefined);
  ipcMain.handle('app-settings:model-packs-progress', event => isAppFrame(event)
    ? appSettings.modelPackInstaller.settingsStatus() : undefined);
  Menu.setApplicationMenu(null);
  if (launchInBrowser) void openBrowserApp(process.argv);
  else showWindow();
  app.on('activate', showWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !browserHost) app.quit();
});
