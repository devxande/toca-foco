const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  nativeImage,
  screen,
  globalShortcut,
  Notification,
  dialog,
  shell,
  session,
} = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const {
  loadState,
  saveStateAtomic,
  deepMergeDefaults,
  recordFocusSession,
  getShopCatalog,
  buyShopItem,
  equipShopItem,
  applyDevAction,
} = require('./src/storage');

const MODES = {
  '1x': { width: 320, height: 180 },
  '2x': { width: 640, height: 360 },
  '3x': { width: 960, height: 540 },
  'mini': { width: 256, height: 48 },
};

let win = null;
let tray = null;
let currentMode = '2x';
let isPinned = true;
let isQuitting = false;
let savePath = '';
let appState = null;
let dragSaveTimer = null;

function getCapturePreviewDir() {
  const idx = process.argv.indexOf('--capture-preview');
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  return null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCatTrayIcon() {
  const sprite = [
    '................',
    '..OO........OO..',
    '.ObbO......ObbO.',
    '.ObPOOOOOOOOPbO.',
    '.ObbbbbbbbbbbbO.',
    '.ObbddbbbbddbbO.',
    '.ObbbbbbbbbbbbO.',
    '.ObEEbbbbbbEEbO.',
    '.ObEEbbbbbbEEbO.',
    '.ObbbbPbbPbbbbO.',
    '..ObbccccccbbO..',
    '..ObbccccccbbO..',
    '...ObbbbbbbbO...',
    '....OOOOOOOO....',
    '................',
    '................',
  ];
  const palette = {
    '.': [0, 0, 0, 0],
    'O': [44, 29, 36, 255],
    'b': [232, 152, 82, 255],
    'd': [184, 104, 46, 255],
    'c': [252, 228, 198, 255],
    'P': [242, 146, 156, 255],
    'E': [52, 42, 60, 255],
  };
  const rgba = Buffer.alloc(16 * 16 * 4);
  for (let y = 0; y < 16; y++) {
    const row = sprite[y];
    for (let x = 0; x < 16; x++) {
      const [r, g, b, a] = palette[row[x]] || [0, 0, 0, 0];
      const idx = (y * 16 + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }
  return nativeImage.createFromBuffer(encodeRgbaToPng(16, 16, rgba));
}

function clampBoundsToWorkArea(bounds) {
  const display = screen.getDisplayMatching(bounds);
  const wa = display.workArea;
  const maxX = Math.max(wa.x, wa.x + wa.width - bounds.width);
  const maxY = Math.max(wa.y, wa.y + wa.height - bounds.height);
  return {
    x: Math.min(Math.max(Math.round(bounds.x), wa.x), maxX),
    y: Math.min(Math.max(Math.round(bounds.y), wa.y), maxY),
    width: bounds.width,
    height: bounds.height,
  };
}

function persistState() {
  if (!savePath || !appState) return;
  try {
    saveStateAtomic(savePath, appState);
  } catch (err) {
    console.error('Failed to save state:', err);
  }
}

function applyAutoStartSetting(enabled) {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  } catch (err) {
    console.warn('setLoginItemSettings skipped:', err.message);
  }
}

function applyMode(mode, shouldSave = true) {
  if (!win || !MODES[mode]) return currentMode;
  currentMode = mode;
  const size = MODES[mode];
  const current = win.getBounds();
  const next = clampBoundsToWorkArea({
    x: current.x,
    y: current.y,
    width: size.width,
    height: size.height,
  });
  win.setBounds(next);
  win.webContents.send('window:mode', currentMode);
  if (shouldSave && appState) {
    appState.settings.mode = currentMode;
    appState.settings.windowPos = { x: next.x, y: next.y };
    persistState();
  }
  rebuildTrayMenu();
  return currentMode;
}

function setVisibilityState(visible) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('window:visibility', visible);
}

function toggleWindow() {
  if (!win) return;
  if (win.isVisible() && !win.isMinimized()) {
    win.hide();
  } else {
    if (win.isMinimized()) win.restore();
    const clamped = clampBoundsToWorkArea(win.getBounds());
    win.setBounds(clamped);
    win.show();
    win.focus();
  }
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const visible = win ? win.isVisible() && !win.isMinimized() : false;
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? 'Ocultar Rumm Foco' : 'Mostrar Rumm Foco',
      click: () => toggleWindow(),
    },
    {
      label: 'Iniciar/Pausar Pomodoro (Ctrl+Alt+P)',
      click: () => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('shortcut:pomo-toggle');
        }
      },
    },
    { type: 'separator' },
    {
      label: '1× (320×180)',
      type: 'radio',
      checked: currentMode === '1x',
      click: () => applyMode('1x'),
    },
    {
      label: '2× (640×360)',
      type: 'radio',
      checked: currentMode === '2x',
      click: () => applyMode('2x'),
    },
    {
      label: '3× (960×540)',
      type: 'radio',
      checked: currentMode === '3x',
      click: () => applyMode('3x'),
    },
    {
      label: 'Modo Mini (256×48)',
      type: 'radio',
      checked: currentMode === 'mini',
      click: () => applyMode('mini'),
    },
    { type: 'separator' },
    {
      label: 'Sempre no Topo',
      type: 'checkbox',
      checked: isPinned,
      click: () => {
        isPinned = !isPinned;
        if (win) {
          win.setAlwaysOnTop(isPinned, 'floating');
          win.webContents.send('window:pin', isPinned);
        }
        if (appState) {
          appState.settings.pinned = isPinned;
          persistState();
        }
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Sair',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createWindow(captureDir) {
  const savedMode = appState && MODES[appState.settings.mode] ? appState.settings.mode : '2x';
  currentMode = savedMode;
  isPinned = appState ? Boolean(appState.settings.pinned) : true;

  const initialSize = MODES[currentMode];
  const primaryWa = screen.getPrimaryDisplay().workArea;
  const fallbackX = Math.round(primaryWa.x + primaryWa.width - initialSize.width - 28);
  const fallbackY = Math.round(primaryWa.y + primaryWa.height - initialSize.height - 28);

  const savedPos = appState && appState.settings.windowPos;
  const initialBounds = clampBoundsToWorkArea({
    x: savedPos && Number.isFinite(savedPos.x) ? savedPos.x : fallbackX,
    y: savedPos && Number.isFinite(savedPos.y) ? savedPos.y : fallbackY,
    width: initialSize.width,
    height: initialSize.height,
  });

  const iconPath = path.join(__dirname, 'assets', 'icon.png');

  win = new BrowserWindow({
    x: captureDir ? -2000 : initialBounds.x,
    y: captureDir ? -2000 : initialBounds.y,
    width: initialSize.width,
    height: initialSize.height,
    frame: false,
    resizable: false,
    alwaysOnTop: isPinned,
    skipTaskbar: false,
    backgroundColor: '#171529',
    show: false,
    useContentSize: true,
    hasShadow: true,
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: true,
    },
  });

  if (isPinned) {
    win.setAlwaysOnTop(true, 'floating');
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  win.once('ready-to-show', () => {
    if (!captureDir) {
      win.show();
      setVisibilityState(true);
    }
  });

  win.on('show', () => setVisibilityState(true));
  win.on('restore', () => setVisibilityState(true));
  win.on('hide', () => setVisibilityState(false));
  win.on('minimize', () => setVisibilityState(false));

  win.on('close', (e) => {
    if (!isQuitting && !captureDir) {
      e.preventDefault();
      win.hide();
      rebuildTrayMenu();
    }
  });

  screen.on('display-removed', () => {
    if (!win || win.isDestroyed()) return;
    const clamped = clampBoundsToWorkArea(win.getBounds());
    win.setBounds(clamped);
    if (appState) {
      appState.settings.windowPos = { x: clamped.x, y: clamped.y };
      persistState();
    }
  });
}

function registerGlobalShortcuts() {
  try {
    globalShortcut.register('CommandOrControl+Alt+P', () => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('shortcut:pomo-toggle');
      }
    });
    globalShortcut.register('CommandOrControl+Alt+R', () => {
      toggleWindow();
    });
  } catch (err) {
    console.warn('Global shortcut registration failed:', err.message);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCapturePreview(captureDir) {
  fs.mkdirSync(captureDir, { recursive: true });
  await new Promise((resolve) => {
    const timeout = setTimeout(resolve, 4000);
    ipcMain.once('preview:ready', () => {
      clearTimeout(timeout);
      resolve();
    });
  });

  win.setAlwaysOnTop(false);
  win.setSkipTaskbar(true);
  win.showInactive();
  await sleep(350);

  const captures = [
    { name: 'morning.png', mode: '2x', mood: 'morning', hover: false },
    { name: 'sunset.png', mode: '2x', mood: 'sunset', hover: false },
    { name: 'night.png', mode: '2x', mood: 'night', hover: false },
    { name: 'rainy.png', mode: '2x', mood: 'rainy', hover: false },
    { name: 'night_hud.png', mode: '2x', mood: 'night', hover: true },
    { name: 'mini.png', mode: 'mini', mood: 'night', hover: false },
  ];

  for (const item of captures) {
    if (currentMode !== item.mode) {
      applyMode(item.mode, false);
      await sleep(220);
    }
    win.webContents.send('preview:command', {
      mood: item.mood,
      forceHud: item.hover,
    });
    await sleep(320);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(captureDir, item.name), image.toPNG());
  }

  isQuitting = true;
  app.quit();
}

app.whenReady().then(() => {
  const captureDir = getCapturePreviewDir();
  app.setAppUserModelId('com.rummfoco.app');

  savePath = path.join(app.getPath('userData'), 'rumm-foco-save.json');
  appState = loadState(savePath);

  if (session.defaultSession && session.defaultSession.webRequest) {
    session.defaultSession.webRequest.onBeforeSendHeaders(
      {
        urls: [
          'https://*.youtube.com/*',
          'https://*.youtube-nocookie.com/*',
          'https://*.googlevideo.com/*',
        ],
      },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        if (!headers.Referer && !headers.referer) {
          headers.Referer = 'https://www.youtube.com/';
        }
        callback({ requestHeaders: headers });
      }
    );
  }

  if (!captureDir) {
    applyAutoStartSetting(appState.settings.autoStart);
  }

  ipcMain.handle('window:set-mode', (_event, mode) => applyMode(mode, true));
  ipcMain.handle('window:get-bounds', () => (win ? win.getBounds() : { x: 0, y: 0, width: 640, height: 360 }));
  ipcMain.on('window:drag-to', (_event, pos) => {
    if (!win || win.isDestroyed()) return;
    const size = MODES[currentMode];
    const nextX = Math.round(pos.x);
    const nextY = Math.round(pos.y);
    win.setBounds({
      x: nextX,
      y: nextY,
      width: size.width,
      height: size.height,
    });
    if (appState) {
      appState.settings.windowPos = { x: nextX, y: nextY };
      clearTimeout(dragSaveTimer);
      dragSaveTimer = setTimeout(() => persistState(), 350);
    }
  });
  ipcMain.handle('window:toggle-pin', () => {
    isPinned = !isPinned;
    if (win) {
      win.setAlwaysOnTop(isPinned, 'floating');
      win.webContents.send('window:pin', isPinned);
    }
    if (appState) {
      appState.settings.pinned = isPinned;
      persistState();
    }
    rebuildTrayMenu();
    return isPinned;
  });
  ipcMain.on('window:hide', () => {
    if (win) {
      win.hide();
      rebuildTrayMenu();
    }
  });
  ipcMain.on('app:quit', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('state:load', () => appState);

  ipcMain.handle('settings:update', (_event, partial) => {
    if (!partial || typeof partial !== 'object') return appState;
    const prevAutoStart = appState.settings.autoStart;
    const nextAudio = partial.audio
      ? {
          ...appState.settings.audio,
          ...partial.audio,
          channels: {
            ...appState.settings.audio.channels,
            ...(partial.audio.channels || {}),
          },
        }
      : appState.settings.audio;

    const nextWeather = partial.weather
      ? {
          ...appState.settings.weather,
          ...partial.weather,
        }
      : appState.settings.weather;

    appState = deepMergeDefaults({
      ...appState,
      settings: {
        ...appState.settings,
        ...partial,
        audio: nextAudio,
        weather: nextWeather,
      },
    });

    if (appState.settings.autoStart !== prevAutoStart) {
      applyAutoStartSetting(appState.settings.autoStart);
    }
    persistState();
    return appState;
  });

  ipcMain.handle('task:set', (_event, task) => {
    appState.currentTask = typeof task === 'string' ? task.slice(0, 120) : '';
    persistState();
    return appState;
  });

  ipcMain.handle('session:record', (_event, payload) => {
    const result = recordFocusSession(appState, payload);
    if (result.credited) {
      persistState();
    }
    return {
      credited: result.credited,
      coinsEarned: result.coinsEarned,
      xpGain: result.xpGain,
      leveledUp: result.leveledUp,
      dogUnlocked: result.dogUnlocked,
      state: appState,
    };
  });

  ipcMain.handle('shop:catalog', () => getShopCatalog());

  ipcMain.handle('shop:buy', (_event, itemId) => {
    const res = buyShopItem(appState, itemId);
    if (res.ok) persistState();
    return res;
  });

  ipcMain.handle('shop:equip', (_event, itemId) => {
    const res = equipShopItem(appState, itemId);
    if (res.ok) persistState();
    return res;
  });

  const devBackupPath = path.join(app.getPath('userData'), 'state.dev-backup.json');
  ipcMain.handle('dev:action', (_event, action) => {
    if (action === 'status') {
      return { ok: true, hasBackup: fs.existsSync(devBackupPath), state: appState };
    }
    if (action === 'backup') {
      saveStateAtomic(devBackupPath, appState);
      return { ok: true, hasBackup: true, state: appState };
    }
    if (action === 'restore') {
      if (!fs.existsSync(devBackupPath)) {
        return { ok: false, restored: false, hasBackup: false, state: appState };
      }
      appState = loadState(devBackupPath);
      persistState();
      return { ok: true, restored: true, hasBackup: true, state: appState };
    }

    if (!fs.existsSync(devBackupPath)) {
      saveStateAtomic(devBackupPath, appState);
    }
    const res = applyDevAction(appState, action);
    appState = res.state;
    persistState();
    return { ok: true, ...res, hasBackup: true, state: appState };
  });

  ipcMain.handle('app:info', () => ({
    isPackaged: app.isPackaged,
    version: app.getVersion(),
  }));

  ipcMain.handle('state:export', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win || undefined, {
      defaultPath: `rumm-foco-backup-${today}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) {
      return { ok: false, canceled: true };
    }
    try {
      fs.writeFileSync(filePath, JSON.stringify(appState, null, 2), 'utf8');
      return { ok: true, canceled: false, filePath };
    } catch (err) {
      return { ok: false, canceled: false, error: err.message };
    }
  });

  ipcMain.handle('state:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win || undefined, {
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !Array.isArray(filePaths) || filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    try {
      const raw = fs.readFileSync(filePaths[0], 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, canceled: false, error: 'invalid_json' };
      }
      appState = deepMergeDefaults(parsed);
      persistState();
      return { ok: true, canceled: false, state: appState };
    } catch {
      return { ok: false, canceled: false, error: 'invalid_json' };
    }
  });

  ipcMain.on('app:notify', (_event, { title, body }) => {
    if (!appState?.settings?.notifyWindows) return;
    if (!Notification.isSupported()) return;
    try {
      const n = new Notification({
        title: String(title || 'Rumm Foco'),
        body: String(body || ''),
        silent: true,
      });
      n.on('click', () => {
        if (win && !win.isDestroyed()) {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        }
      });
      n.show();
    } catch (err) {
      console.warn('Notification error:', err.message);
    }
  });

  createWindow(captureDir);

  if (!captureDir) {
    tray = new Tray(createCatTrayIcon());
    tray.setToolTip('Rumm Foco');
    tray.on('click', () => toggleWindow());
    rebuildTrayMenu();
    registerGlobalShortcuts();
  } else {
    runCapturePreview(captureDir).catch((err) => {
      console.error('Preview capture failed:', err);
      process.exit(1);
    });
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  clearTimeout(dragSaveTimer);
  persistState();
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});
