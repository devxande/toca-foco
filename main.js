const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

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

/**
 * Parse --capture-preview <outputDir> CLI flag for automated visual verification.
 */
function getCapturePreviewDir() {
  const idx = process.argv.indexOf('--capture-preview');
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  return null;
}

/**
 * CRC32 table for pure-Node PNG encoding (zero external icon assets needed).
 */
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type 0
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

/**
 * Programmatic 16x16 cozy tabby cat pixel-art tray icon.
 */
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

function applyMode(mode) {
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
  const initialSize = MODES[currentMode];
  const primaryWa = screen.getPrimaryDisplay().workArea;
  const startX = Math.round(primaryWa.x + primaryWa.width - initialSize.width - 28);
  const startY = Math.round(primaryWa.y + primaryWa.height - initialSize.height - 28);

  win = new BrowserWindow({
    x: captureDir ? -2000 : startX,
    y: captureDir ? -2000 : startY,
    width: initialSize.width,
    height: initialSize.height,
    frame: false,
    resizable: false,
    alwaysOnTop: isPinned,
    skipTaskbar: false,
    backgroundColor: '#12101c',
    show: false,
    useContentSize: true,
    hasShadow: true,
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
    win.setBounds(clampBoundsToWorkArea(win.getBounds()));
  });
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

  // Show silently off-screen or briefly on-screen so Electron composites frames reliably
  win.setAlwaysOnTop(false);
  win.setSkipTaskbar(true);
  win.showInactive();
  await sleep(300);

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
      applyMode(item.mode);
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

  ipcMain.handle('window:set-mode', (_event, mode) => applyMode(mode));
  ipcMain.handle('window:get-bounds', () => (win ? win.getBounds() : { x: 0, y: 0, width: 640, height: 360 }));
  ipcMain.on('window:drag-to', (_event, pos) => {
    if (!win || win.isDestroyed()) return;
    const size = MODES[currentMode];
    // Explicitly preserve width/height to prevent Windows DPI 125%/150% size drift
    win.setBounds({
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      width: size.width,
      height: size.height,
    });
  });
  ipcMain.handle('window:toggle-pin', () => {
    isPinned = !isPinned;
    if (win) {
      win.setAlwaysOnTop(isPinned, 'floating');
      win.webContents.send('window:pin', isPinned);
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

  createWindow(captureDir);

  if (!captureDir) {
    tray = new Tray(createCatTrayIcon());
    tray.setToolTip('Rumm Foco — Fase 0');
    tray.on('click', () => toggleWindow());
    rebuildTrayMenu();
  } else {
    runCapturePreview(captureDir).catch((err) => {
      console.error('Preview capture failed:', err);
      process.exit(1);
    });
  }
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});
