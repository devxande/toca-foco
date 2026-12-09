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
  powerMonitor,
} = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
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
  updateVacationRanges,
} = require('./src/storage');
const pkg = require('./package.json');
const { createUpdaterController } = require('./src/updater');
const {
  isAllowedNavigationUrl,
  computeDockBounds,
  computeDockResizeBounds,
  buildContentSecurityPolicy,
} = require('./src/window-utils');

const MODES = {
  '1x': { width: 320, height: 180 },
  '2x': { width: 640, height: 360 },
  '3x': { width: 960, height: 540 },
  'mini': { width: 256, height: 48 },
};

const DOCK_HEIGHTS = {
  '1x': 155,
  '2x': 210,
  '3x': 240,
  'mini': 180,
};
const MIN_DOCK_HEIGHT = 110;
const MAX_DOCK_HEIGHT = 560;

let win = null;
let tray = null;
let currentMode = '2x';
let isDockOpen = false;
let preDockBounds = null;
let isPinned = true;
let isQuitting = false;
let isInstallingUpdate = false;
let savePath = '';
let appState = null;
let dragSaveTimer = null;
let dockResizeSaveTimer = null;
let localServer = null;
let localServerUrl = '';
let spotifyLoginWin = null;
let pomoDueTimer = null;
let pomoTargetEndMs = 0;
let offlineSentOnQuit = false;

function clearPomoDueTimer() {
  if (pomoDueTimer) {
    clearTimeout(pomoDueTimer);
    pomoDueTimer = null;
  }
  pomoTargetEndMs = 0;
}

function notifyRendererPomoDue() {
  clearPomoDueTimer();
  if (win && !win.isDestroyed() && win.webContents) {
    win.webContents.send('pomo:due');
  }
}

function schedulePomoDue(targetEndMs) {
  clearPomoDueTimer();
  const ts = Number(targetEndMs);
  if (!Number.isFinite(ts) || ts <= 0) return;
  pomoTargetEndMs = ts;
  const delay = Math.max(0, ts - Date.now()) + 60;
  pomoDueTimer = setTimeout(notifyRendererPomoDue, delay);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

function startLocalStaticServer(rootDir, getCspHeader = null) {
  const safeRoot = path.resolve(rootDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsed = new URL(req.url || '/', 'http://127.0.0.1');
        let rel = decodeURIComponent(parsed.pathname || '/');
        if (rel === '/' || rel === '') rel = '/index.html';
        const cleaned = rel.replace(/^[/\\]+/, '');
        const resolved = path.resolve(safeRoot, cleaned);
        if (resolved !== safeRoot && !resolved.startsWith(safeRoot + path.sep)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        fs.stat(resolved, (err, stat) => {
          if (err || !stat.isFile()) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          const ext = path.extname(resolved).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          const rangeHeader = req.headers.range;
          if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
            const [startStr, endStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
            const start = startStr ? Math.min(Number(startStr), Math.max(0, stat.size - 1)) : 0;
            const end = endStr ? Math.min(Number(endStr), Math.max(0, stat.size - 1)) : Math.max(0, stat.size - 1);
            if (start <= end && stat.size > 0) {
              res.writeHead(206, {
                'Content-Type': mime,
                'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': end - start + 1,
              });
              fs.createReadStream(resolved, { start, end }).pipe(res);
              return;
            }
          }
          const headers = {
            'Content-Type': mime,
            'Content-Length': stat.size,
            'Accept-Ranges': 'bytes',
          };
          if (ext === '.html' && typeof getCspHeader === 'function') {
            const csp = getCspHeader();
            if (csp) headers['Content-Security-Policy'] = csp;
          }
          res.writeHead(200, headers);
          fs.createReadStream(resolved).pipe(res);
        });
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, port, url: `http://127.0.0.1:${port}` });
    });
  });
}

async function hasSpotifySessionCookies() {
  if (!session.defaultSession || !session.defaultSession.cookies) return false;
  try {
    const domainCookies = await session.defaultSession.cookies.get({ domain: 'spotify.com' });
    const openCookies = await session.defaultSession.cookies.get({ url: 'https://open.spotify.com/' });
    const all = [...domainCookies, ...openCookies];
    return all.some((c) => c.name === 'sp_dc' || c.name === 'sp_key');
  } catch {
    return false;
  }
}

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

function getWorkAreaForBounds(bounds) {
  return screen.getDisplayMatching(bounds).workArea;
}

function clampBoundsToWorkArea(bounds) {
  const wa = getWorkAreaForBounds(bounds);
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

function getDockHeightForMode(mode = currentMode) {
  const fallback = DOCK_HEIGHTS[mode] || DOCK_HEIGHTS['2x'] || 180;
  const raw = appState?.settings?.dockHeights?.[mode];
  if (!Number.isFinite(Number(raw))) return fallback;
  return Math.max(MIN_DOCK_HEIGHT, Math.min(MAX_DOCK_HEIGHT, Math.round(Number(raw))));
}

function getWindowSize(mode = currentMode, dockOpen = isDockOpen, workArea = null) {
  const base = MODES[mode] || MODES['2x'];
  let dockH = dockOpen ? getDockHeightForMode(mode) : 0;
  if (dockH > 0 && workArea && Number.isFinite(Number(workArea.height))) {
    dockH = Math.max(0, Math.min(dockH, Math.round(Number(workArea.height) - base.height)));
  }
  return { width: base.width, height: base.height + dockH };
}

function applyMode(mode, shouldSave = true) {
  if (!win || !MODES[mode]) return currentMode;
  preDockBounds = null;
  currentMode = mode;
  const current = win.getBounds();
  const wa = getWorkAreaForBounds(current);
  const size = getWindowSize(mode, isDockOpen, wa);
  const next = clampBoundsToWorkArea({
    x: current.x,
    y: current.y,
    width: size.width,
    height: size.height,
  });
  win.setBounds(next);
  win.webContents.send('window:mode', currentMode);
  win.webContents.send('window:dock', isDockOpen);
  if (shouldSave && appState) {
    appState.settings.mode = currentMode;
    appState.settings.windowPos = { x: next.x, y: next.y };
    persistState();
  }
  rebuildTrayMenu();
  return currentMode;
}

function applyDockOpen(open, shouldSave = true) {
  const nextOpen = Boolean(open);
  const wasOpen = isDockOpen;
  let next = null;
  if (win && !win.isDestroyed()) {
    const current = win.getBounds();
    const wa = getWorkAreaForBounds(current);
    if (nextOpen && !wasOpen) {
      preDockBounds = current;
    }
    const size = getWindowSize(currentMode, nextOpen, wa);
    const restoreBounds = !nextOpen && wasOpen ? preDockBounds : null;
    next = computeDockBounds(current, size, wa, { restoreBounds });
    if (!nextOpen && wasOpen) {
      preDockBounds = null;
    }
  }
  isDockOpen = nextOpen;
  if (win && !win.isDestroyed()) {
    if (next) {
      win.setBounds(next);
      if (shouldSave && appState) {
        appState.settings.windowPos = { x: next.x, y: next.y };
      }
    }
    win.webContents.send('window:dock', isDockOpen);
  }
  if (shouldSave && appState) {
    appState.settings.dockOpen = isDockOpen;
    persistState();
  }
  return isDockOpen;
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
      label: visible ? 'Ocultar Toca Foco' : 'Mostrar Toca Foco',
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
  isDockOpen = captureDir ? false : Boolean(appState && appState.settings.dockOpen);
  isPinned = appState ? Boolean(appState.settings.pinned) : true;

  const primaryWa = screen.getPrimaryDisplay().workArea;
  const initialSize = getWindowSize(currentMode, isDockOpen, primaryWa);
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
      sandbox: true,
      backgroundThrottling: true,
    },
  });

  if (isPinned) {
    win.setAlwaysOnTop(true, 'floating');
  }

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigationUrl(url, localServerUrl)) {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadURL(`${localServerUrl}/index.html`);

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

let gotLock = true;
if (!process.argv.includes('--capture-preview')) {
  gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        const clamped = clampBoundsToWorkArea(win.getBounds());
        win.setBounds(clamped);
        win.show();
        win.focus();
        rebuildTrayMenu();
      }
    });
  }
}

app.whenReady().then(async () => {
  const captureDir = getCapturePreviewDir();
  if (!gotLock && !captureDir) return;
  app.setAppUserModelId('com.tocafoco.app');

  savePath = path.join(app.getPath('userData'), 'toca-foco-save.json');
  if (!fs.existsSync(savePath)) {
    const legacyCandidates = [
      path.join(app.getPath('userData'), 'rumm-foco-save.json'),
      path.join(app.getPath('appData'), 'rumm-foco', 'rumm-foco-save.json'),
    ];
    for (const oldPath of legacyCandidates) {
      if (fs.existsSync(oldPath)) {
        try {
          fs.mkdirSync(path.dirname(savePath), { recursive: true });
          fs.copyFileSync(oldPath, savePath);
          break;
        } catch {
          // Ignore migration copy error and let loadState initialize defaults
        }
      }
    }
  }
  appState = loadState(savePath);

  const srv = await startLocalStaticServer(__dirname, () => buildContentSecurityPolicy({
    isPackaged: app.isPackaged,
    apiUrl: appState?.social?.apiUrl,
  }));
  localServer = srv.server;
  localServerUrl = srv.url;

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
        if (!headers.Referer && !headers.referer && localServerUrl) {
          headers.Referer = `${localServerUrl}/`;
        }
        callback({ requestHeaders: headers });
      }
    );
  }

  if (!captureDir) {
    applyAutoStartSetting(appState.settings.autoStart);
  }

  ipcMain.handle('window:set-mode', (_event, mode) => applyMode(mode, true));
  ipcMain.handle('window:set-dock', (_event, open) => applyDockOpen(open, true));
  ipcMain.on('window:resize-dock', (_event, payload) => {
    if (!win || win.isDestroyed() || !isDockOpen) return;
    preDockBounds = null;
    const base = MODES[currentMode] || MODES['2x'];
    const current = win.getBounds();
    const wa = getWorkAreaForBounds(current);
    const next = computeDockResizeBounds(current, base.height, payload?.height, wa, {
      minDockHeight: MIN_DOCK_HEIGHT,
      maxDockHeight: MAX_DOCK_HEIGHT,
    });
    win.setBounds({
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
    });
    if (appState) {
      if (!appState.settings.dockHeights || typeof appState.settings.dockHeights !== 'object') {
        appState.settings.dockHeights = { ...DOCK_HEIGHTS };
      }
      appState.settings.dockHeights[currentMode] = next.dockHeight;
      appState.settings.windowPos = { x: next.x, y: next.y };
      clearTimeout(dockResizeSaveTimer);
      if (payload?.persist) {
        persistState();
      } else {
        dockResizeSaveTimer = setTimeout(() => persistState(), 250);
      }
    }
  });
  ipcMain.handle('window:get-bounds', () => (win ? win.getBounds() : { x: 0, y: 0, width: 640, height: 360 }));
  ipcMain.on('window:drag-to', (_event, pos) => {
    if (!win || win.isDestroyed()) return;
    preDockBounds = null;
    const current = win.getBounds();
    const wa = getWorkAreaForBounds(current);
    const size = getWindowSize(currentMode, isDockOpen, wa);
    const next = clampBoundsToWorkArea({
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      width: size.width,
      height: size.height,
    });
    win.setBounds(next);
    if (appState) {
      appState.settings.windowPos = { x: next.x, y: next.y };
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
    const prevVacation = Boolean(appState.settings.vacationMode);
    const nextVacation = partial.vacationMode !== undefined ? Boolean(partial.vacationMode) : prevVacation;
    const nextVacationRanges = partial.vacationMode !== undefined
      ? updateVacationRanges(appState.settings.vacationRanges, prevVacation, nextVacation)
      : appState.settings.vacationRanges;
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
        vacationRanges: nextVacationRanges,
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

  ipcMain.handle('notes:set', (_event, notes) => {
    appState.notes = typeof notes === 'string' ? notes.slice(0, 20_000) : '';
    persistState();
    return appState;
  });

  ipcMain.on('notes:flush', (event, notes) => {
    if (appState) {
      appState.notes = typeof notes === 'string' ? notes.slice(0, 20_000) : '';
      persistState();
    }
    event.returnValue = true;
  });

  ipcMain.handle('social:update', (_event, partial) => {
    if (!partial || typeof partial !== 'object') return appState;
    const nextSocial = {
      ...(appState.social || {}),
      ...partial,
    };
    appState = deepMergeDefaults({
      ...appState,
      social: nextSocial,
    });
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
      firstHourUnlocked: Boolean(result.firstHourUnlocked),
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
    if (app.isPackaged) {
      return { ok: false, error: 'dev_disabled' };
    }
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

  ipcMain.handle('app:open-external', (_event, rawUrl) => {
    const clean = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(clean)) return { ok: false };
    shell.openExternal(clean).catch(() => {});
    return { ok: true };
  });

  const updater = createUpdaterController({
    app,
    getWindow: () => win,
    pkg,
    onBeforeInstall: () => {
      isInstallingUpdate = true;
      isQuitting = true;
    },
  });
  ipcMain.handle('updater:status', () => updater.getStatus());
  ipcMain.handle('updater:check', () => updater.checkForUpdates());
  ipcMain.handle('updater:download', () => updater.downloadUpdate());
  ipcMain.handle('updater:install', () => updater.quitAndInstall());

  ipcMain.handle('spotify:status', async () => ({
    loggedIn: await hasSpotifySessionCookies(),
  }));

  ipcMain.handle('spotify:login', async () => {
    if (spotifyLoginWin && !spotifyLoginWin.isDestroyed()) {
      spotifyLoginWin.focus();
      return { ok: false, alreadyOpen: true, loggedIn: await hasSpotifySessionCookies() };
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        resolve(payload);
      };

      const iconPath = path.join(__dirname, 'assets', 'icon.png');
      spotifyLoginWin = new BrowserWindow({
        width: 520,
        height: 680,
        parent: win && !win.isDestroyed() ? win : undefined,
        autoHideMenuBar: true,
        title: 'Spotify — Toca Foco',
        backgroundColor: '#121212',
        ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      const checkAuthCompletion = async () => {
        if (!spotifyLoginWin || spotifyLoginWin.isDestroyed()) return;
        const currentUrl = spotifyLoginWin.webContents.getURL() || '';
        if (currentUrl.startsWith('https://open.spotify.com/')) {
          const loggedIn = await hasSpotifySessionCookies();
          if (loggedIn) {
            if (spotifyLoginWin && !spotifyLoginWin.isDestroyed()) {
              spotifyLoginWin.close();
            }
            finish({ ok: true, loggedIn: true });
          }
        }
      };

      spotifyLoginWin.webContents.on('did-navigate', () => {
        checkAuthCompletion();
      });
      spotifyLoginWin.webContents.on('did-finish-load', () => {
        checkAuthCompletion();
      });

      spotifyLoginWin.on('closed', async () => {
        spotifyLoginWin = null;
        const loggedIn = await hasSpotifySessionCookies();
        finish({ ok: loggedIn, loggedIn, canceled: !loggedIn });
      });

      spotifyLoginWin.loadURL('https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F');
    });
  });

  ipcMain.handle('spotify:logout', async () => {
    if (session.defaultSession && session.defaultSession.cookies) {
      const domainCookies = await session.defaultSession.cookies.get({ domain: 'spotify.com' });
      for (const c of domainCookies) {
        const cleanHost = (c.domain || 'open.spotify.com').replace(/^\./, '');
        const cookieUrl = `https://${cleanHost}${c.path || '/'}`;
        try {
          await session.defaultSession.cookies.remove(cookieUrl, c.name);
        } catch {
          // Ignore individual cookie removal error
        }
      }
    }
    return { ok: true, loggedIn: false };
  });

  ipcMain.handle('embed:set-volume', async (_event, volume) => {
    if (!win || win.isDestroyed()) return { ok: false };
    const v = Math.max(0, Math.min(1, Number(volume) || 0));
    const script = `(() => {
      window.__tocaVol = ${v};
      const applyVol = (el) => {
        if (!el) return;
        try {
          el.volume = window.__tocaVol;
          el.muted = window.__tocaVol <= 0.001;
        } catch {}
      };
      document.querySelectorAll('audio, video').forEach(applyVol);
      if (!window.__tocaVolHooked) {
        window.__tocaVolHooked = true;
        document.addEventListener('play', (ev) => applyVol(ev.target), true);
      }
    })();`;
    try {
      const frames = win.webContents.mainFrame.framesInSubtree || [];
      for (const frame of frames) {
        if (!frame || frame.isDestroyed()) continue;
        const url = frame.url || '';
        if (url.startsWith('https://www.youtube.com/embed/') || url.startsWith('https://open.spotify.com/embed/')) {
          frame.executeJavaScript(script).catch(() => {});
        }
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('state:export', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(win || undefined, {
      defaultPath: `toca-foco-backup-${today}.json`,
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

  ipcMain.on('pomo:schedule', (_event, targetEndMs) => {
    schedulePomoDue(targetEndMs);
  });

  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('resume', () => {
      if (pomoTargetEndMs > 0) {
        schedulePomoDue(pomoTargetEndMs);
      }
    });
  }

  ipcMain.on('app:notify', (_event, { title, body }) => {
    if (!appState?.settings?.notifyWindows) return;
    if (!Notification.isSupported()) return;
    try {
      const n = new Notification({
        title: String(title || 'Toca Foco'),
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
    tray.setToolTip('Toca Foco');
    tray.on('click', () => toggleWindow());
    rebuildTrayMenu();
    registerGlobalShortcuts();
    updater.scheduleStartupCheck(15000);
  } else {
    runCapturePreview(captureDir).catch((err) => {
      console.error('Preview capture failed:', err);
      process.exit(1);
    });
  }
});

app.on('before-quit', async (event) => {
  if (offlineSentOnQuit || isInstallingUpdate) return;
  const sc = appState && appState.social;
  if (!sc || !sc.token || typeof fetch !== 'function') return;

  event.preventDefault();
  offlineSentOnQuit = true;
  const base = String(sc.apiUrl || 'https://toca-foco-api.tocafoco.workers.dev').trim().replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    await fetch(`${base}/api/me/presence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sc.token}`,
      },
      body: JSON.stringify({ online: false, isFocusing: false }),
      signal: controller.signal,
    });
  } catch {
    // Ignore network failures on shutdown
  } finally {
    clearTimeout(timer);
    isQuitting = true;
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  clearTimeout(dragSaveTimer);
  clearPomoDueTimer();
  persistState();
  if (localServer) {
    try {
      if (typeof localServer.closeAllConnections === 'function') {
        localServer.closeAllConnections();
      }
      localServer.close();
    } catch {
      // Ignore close error on exit
    }
    localServer = null;
  }
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});
