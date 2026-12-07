// Auto-updater controller wrapping electron-updater for GitHub Releases

function getPublishConfig(pkg) {
  const pub = pkg && pkg.build && pkg.build.publish;
  if (Array.isArray(pub)) return pub[0] || {};
  return pub || {};
}

function isPlaceholderPublish(pkg) {
  const cfg = getPublishConfig(pkg);
  return !cfg.owner || cfg.owner === 'SEU_USUARIO_GITHUB' || !cfg.repo;
}

function createUpdaterController({
  app,
  getWindow,
  pkg,
  updaterImpl = null,
  isPortable = null,
  onBeforeInstall = null,
} = {}) {
  const currentVersion = (pkg && pkg.version) || (app && typeof app.getVersion === 'function' ? app.getVersion() : '0.1.0');
  const packaged = Boolean(app && app.isPackaged);
  const portableMode = Boolean(isPortable ?? process.env.PORTABLE_EXECUTABLE_DIR);
  const configured = !isPlaceholderPublish(pkg);

  let status = {
    state: !packaged ? 'dev-mode' : (portableMode ? 'portable' : (!configured ? 'not-configured' : 'idle')),
    currentVersion,
    availableVersion: null,
    progress: 0,
    error: null,
  };

  let wired = false;
  let autoUpdater = updaterImpl;

  function emit(nextPatch = {}) {
    status = { ...status, ...nextPatch };
    const win = typeof getWindow === 'function' ? getWindow() : null;
    if (win && !win.isDestroyed() && win.webContents) {
      win.webContents.send('updater:status', { ...status });
    }
    return { ...status };
  }

  function ensureUpdater() {
    if (wired && autoUpdater) return autoUpdater;
    if (!autoUpdater) {
      ({ autoUpdater } = require('electron-updater'));
    }
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    if (typeof autoUpdater.on === 'function' && !wired) {
      autoUpdater.on('checking-for-update', () => {
        emit({ state: 'checking', error: null });
      });
      autoUpdater.on('update-available', (info) => {
        emit({
          state: 'available',
          availableVersion: (info && info.version) || null,
          progress: 0,
          error: null,
        });
      });
      autoUpdater.on('update-not-available', () => {
        emit({ state: 'up-to-date', availableVersion: null, progress: 0, error: null });
      });
      autoUpdater.on('download-progress', (prog) => {
        const pct = Math.max(0, Math.min(100, Math.round((prog && prog.percent) || 0)));
        emit({ state: 'downloading', progress: pct, error: null });
      });
      autoUpdater.on('update-downloaded', (info) => {
        emit({
          state: 'downloaded',
          availableVersion: (info && info.version) || status.availableVersion,
          progress: 100,
          error: null,
        });
      });
      autoUpdater.on('error', (err) => {
        emit({ state: 'error', error: err ? String(err.message || err) : 'Update error' });
      });
      wired = true;
    }
    return autoUpdater;
  }

  function getStatus() {
    return { ...status };
  }

  async function checkForUpdates() {
    if (!packaged) {
      return emit({ state: 'dev-mode', error: null });
    }
    if (portableMode) {
      return emit({ state: 'portable', error: null });
    }
    if (!configured) {
      return emit({ state: 'not-configured', error: null });
    }
    try {
      const updater = ensureUpdater();
      emit({ state: 'checking', error: null });
      await updater.checkForUpdates();
      return getStatus();
    } catch (err) {
      return emit({ state: 'error', error: err ? String(err.message || err) : 'Check failed' });
    }
  }

  async function downloadUpdate() {
    if (!packaged) return emit({ state: 'dev-mode' });
    if (portableMode) return emit({ state: 'portable', error: null });
    if (!configured) return emit({ state: 'not-configured' });
    try {
      const updater = ensureUpdater();
      emit({ state: 'downloading', progress: 0, error: null });
      await updater.downloadUpdate();
      return getStatus();
    } catch (err) {
      return emit({ state: 'error', error: err ? String(err.message || err) : 'Download failed' });
    }
  }

  function quitAndInstall() {
    if (!packaged || portableMode || !configured) return false;
    try {
      const updater = ensureUpdater();
      if (typeof onBeforeInstall === 'function') onBeforeInstall();
      updater.quitAndInstall(false, true);
      return true;
    } catch (err) {
      emit({ state: 'error', error: err ? String(err.message || err) : 'Install failed' });
      return false;
    }
  }

  function scheduleStartupCheck(delayMs = 15000) {
    if (!packaged || portableMode || !configured) return null;
    const timer = setTimeout(() => {
      checkForUpdates().catch(() => {});
    }, Math.max(1000, Number(delayMs) || 15000));
    if (typeof timer.unref === 'function') timer.unref();
    return timer;
  }

  return {
    getStatus,
    checkForUpdates,
    downloadUpdate,
    quitAndInstall,
    scheduleStartupCheck,
  };
}

module.exports = {
  createUpdaterController,
  isPlaceholderPublish,
};
