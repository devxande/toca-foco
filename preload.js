const { contextBridge, ipcRenderer } = require('electron');

/**
 * Single-file Electron platform bridge.
 * Keeps all IPC calls isolated from UI/scene logic.
 */
contextBridge.exposeInMainWorld('platform', {
  // Window & mode controls
  setMode: (mode) => ipcRenderer.invoke('window:set-mode', mode),
  setDockOpen: (open) => ipcRenderer.invoke('window:set-dock', open),
  resizeDock: (height, persist = false) => ipcRenderer.send('window:resize-dock', { height, persist }),
  getBounds: () => ipcRenderer.invoke('window:get-bounds'),
  dragMove: (x, y) => ipcRenderer.send('window:drag-to', { x, y }),
  togglePin: () => ipcRenderer.invoke('window:toggle-pin'),
  hideToTray: () => ipcRenderer.send('window:hide'),
  quit: () => ipcRenderer.send('app:quit'),

  // Persistence, settings, tasks, sessions & shop
  loadState: () => ipcRenderer.invoke('state:load'),
  updateSettings: (partialSettings) => ipcRenderer.invoke('settings:update', partialSettings),
  setCurrentTask: (task) => ipcRenderer.invoke('task:set', task),
  setNotes: (notes) => ipcRenderer.invoke('notes:set', notes),
  flushNotesSync: (notes) => ipcRenderer.sendSync('notes:flush', notes),
  updateSocial: (partial) => ipcRenderer.invoke('social:update', partial),
  recordSession: (payload) => ipcRenderer.invoke('session:record', payload),
  getShopCatalog: () => ipcRenderer.invoke('shop:catalog'),
  buyItem: (itemId) => ipcRenderer.invoke('shop:buy', itemId),
  equipItem: (itemId) => ipcRenderer.invoke('shop:equip', itemId),
  devAction: (action) => ipcRenderer.invoke('dev:action', action),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  exportSave: () => ipcRenderer.invoke('state:export'),
  importSave: () => ipcRenderer.invoke('state:import'),
  getSpotifyStatus: () => ipcRenderer.invoke('spotify:status'),
  loginSpotify: () => ipcRenderer.invoke('spotify:login'),
  logoutSpotify: () => ipcRenderer.invoke('spotify:logout'),
  setEmbedVolume: (volume) => ipcRenderer.invoke('embed:set-volume', volume),
  getUpdateStatus: () => ipcRenderer.invoke('updater:status'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),

  // Native Windows notifications & background Pomodoro timer
  notify: (title, body) => ipcRenderer.send('app:notify', { title, body }),
  schedulePomoDue: (targetEndMs) => ipcRenderer.send('pomo:schedule', targetEndMs),
  onPomoDue: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('pomo:due', listener);
    return () => ipcRenderer.removeListener('pomo:due', listener);
  },

  // Main -> renderer events
  onVisibilityChange: (cb) => {
    const listener = (_event, visible) => cb(visible);
    ipcRenderer.on('window:visibility', listener);
    return () => ipcRenderer.removeListener('window:visibility', listener);
  },
  onModeChange: (cb) => {
    const listener = (_event, mode) => cb(mode);
    ipcRenderer.on('window:mode', listener);
    return () => ipcRenderer.removeListener('window:mode', listener);
  },
  onDockChange: (cb) => {
    const listener = (_event, open) => cb(open);
    ipcRenderer.on('window:dock', listener);
    return () => ipcRenderer.removeListener('window:dock', listener);
  },
  onPinChange: (cb) => {
    const listener = (_event, pinned) => cb(pinned);
    ipcRenderer.on('window:pin', listener);
    return () => ipcRenderer.removeListener('window:pin', listener);
  },
  onPomoShortcut: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('shortcut:pomo-toggle', listener);
    return () => ipcRenderer.removeListener('shortcut:pomo-toggle', listener);
  },
  onCaptureCommand: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('preview:command', listener);
    return () => ipcRenderer.removeListener('preview:command', listener);
  },
  onUpdateStatus: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
  notifyCaptureReady: () => ipcRenderer.send('preview:ready'),
});
