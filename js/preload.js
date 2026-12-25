const { contextBridge, ipcRenderer } = require('electron');

if (process.isMainFrame && location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('eveDesktop', {
    getVersion: () => ipcRenderer.invoke('app-settings:version'),
    getVersionStatus: () => ipcRenderer.invoke('app-settings:version-status'),
    checkForUpdates: process.platform === 'win32' ? () => ipcRenderer.invoke('app-settings:check-updates') : undefined,
    openModelPacks: () => ipcRenderer.invoke('app-settings:open-model-packs'),
    modelPacksLocation: () => ipcRenderer.invoke('app-settings:model-packs-location'),
    moveModelPacks: () => ipcRenderer.invoke('app-settings:move-model-packs'),
    checkModelPacks: () => ipcRenderer.invoke('app-settings:check-model-packs'),
    installModelPacks: token => ipcRenderer.invoke('app-settings:install-model-packs', token),
    modelPacksProgress: () => ipcRenderer.invoke('app-settings:model-packs-progress'),
    startShipPreviewLoad: () => ipcRenderer.invoke('ship-preview:start'),
    saveShipSnapshot: request => ipcRenderer.invoke('ship-snapshot:save', request),
    finishShipPreviewLoad: id => ipcRenderer.send('ship-preview:loaded', id)
  });
  contextBridge.exposeInMainWorld('eveLocalFits', request => ipcRenderer.invoke('local-fits', request));
  contextBridge.exposeInMainWorld('eveCombatActivity', request => ipcRenderer.invoke('combat-map:activity', request));
  contextBridge.exposeInMainWorld('eveOpenKillmail', id => ipcRenderer.invoke('combat-map:open-killmail', id));
  contextBridge.exposeInMainWorld('eveCharacters', {
    load: () => ipcRenderer.invoke('character-profiles:load'),
    connect: options => ipcRenderer.invoke('character-profiles:connect', options),
    cancel: () => ipcRenderer.invoke('character-profiles:cancel'),
    refresh: id => ipcRenderer.invoke('character-profiles:refresh', id),
    disconnect: id => ipcRenderer.invoke('character-profiles:disconnect', id),
    pilotLocation: id => ipcRenderer.invoke('character-profiles:pilot-location', id),
    sendRoute: route => ipcRenderer.invoke('character-profiles:send-route', route),
    listFittings: id => ipcRenderer.invoke('character-profiles:list-fittings', id),
    saveFitting: fit => ipcRenderer.invoke('character-profiles:save-fitting', fit),
    deleteFitting: fit => ipcRenderer.invoke('character-profiles:delete-fitting', fit)
  });
}
