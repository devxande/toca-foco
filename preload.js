const { contextBridge, ipcRenderer } = require('electron');

/**
 * Single-file Electron platform bridge.
 * Keeps all IPC calls isolated from UI/scene logic.
 */
contextBridge.exposeInMainWorld('platform', {
  setMode: (mode) => ipcRenderer.invoke('window:set-mode', mode),
  getBounds: () => ipcRenderer.invoke('window:get-bounds'),
  dragMove: (x, y) => ipcRenderer.send('window:drag-to', { x, y }),
  togglePin: () => ipcRenderer.invoke('window:toggle-pin'),
  hideToTray: () => ipcRenderer.send('window:hide'),
  quit: () => ipcRenderer.send('app:quit'),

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
  onPinChange: (cb) => {
    const listener = (_event, pinned) => cb(pinned);
    ipcRenderer.on('window:pin', listener);
    return () => ipcRenderer.removeListener('window:pin', listener);
  },
  onCaptureCommand: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('preview:command', listener);
    return () => ipcRenderer.removeListener('preview:command', listener);
  },
  notifyCaptureReady: () => ipcRenderer.send('preview:ready'),
});
