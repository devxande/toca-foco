import { renderMiniCat } from './src/scene.js';
import { RoomScene3D } from './src/scene3d.js';
import { CozyAudioEngine } from './src/audio.js';

const platform = window.platform || {
  setMode: async (m) => {
    applyModeClass(m);
    return m;
  },
  getBounds: async () => ({ x: 0, y: 0, width: 640, height: 360 }),
  dragMove: () => {},
  togglePin: async () => true,
  hideToTray: () => {},
  quit: () => {},
  onVisibilityChange: () => () => {},
  onModeChange: () => () => {},
  onPinChange: () => () => {},
  onCaptureCommand: () => () => {},
  notifyCaptureReady: () => {},
};

const MODE_DIMS = {
  '1x': { w: 320, h: 180 },
  '2x': { w: 640, h: 360 },
  '3x': { w: 960, h: 540 },
  'mini': { w: 256, h: 48 },
};

const POMODORO_DEFAULT_SEC = 25 * 60;

const canvas = document.getElementById('scene-canvas');
const miniCatCanvas = document.getElementById('mini-cat-canvas');
const miniCatCtx = miniCatCanvas.getContext('2d');

const miniBar = document.getElementById('mini-bar');
const cornerTimerEl = document.getElementById('corner-timer');
const pomoDisplayEl = document.getElementById('pomo-display');
const miniTimerEl = document.getElementById('mini-timer');
const btnPomoToggle = document.getElementById('btn-pomo-toggle');
const miniPomoToggle = document.getElementById('mini-pomo-toggle');
const btnPomoReset = document.getElementById('btn-pomo-reset');
const btnAudio = document.getElementById('btn-audio');
const miniAudioToggle = document.getElementById('mini-audio-toggle');
const btnPixel = document.getElementById('btn-pixel');
const fpsBadge = document.getElementById('fps-badge');
const btnPin = document.getElementById('btn-pin');
const btnHide = document.getElementById('btn-hide');
const btnClose = document.getElementById('btn-close');
const btnMiniExpand = document.getElementById('mini-expand');

const moodButtons = Array.from(document.querySelectorAll('[data-mood]'));
const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));

const scene3d = new RoomScene3D(canvas);
const audio = new CozyAudioEngine();

let currentMode = '2x';
let isPixelMode = true;
let isOrbiting = false;
let isWindowVisible = true;
let frameIndex = 0;
let lastFrameTime = 0;
let rafId = null;
const startTimeMs = performance.now();

// Real-timestamp Pomodoro timer (immune to PC sleep/hibernation drift)
let pomoRunning = false;
let pomoRemainingSec = POMODORO_DEFAULT_SEC;
let pomoTargetEndMs = 0;

function getFrameIntervalMs() {
  const fps = (isOrbiting || !isPixelMode) ? 24 : 12;
  return 1000 / fps;
}

function updateFpsBadge() {
  const fps = !isPixelMode ? 24 : 12;
  fpsBadge.textContent = `${isPixelMode ? 'Pixel 3D' : '3D HD'} · ${fps} fps`;
}

function formatTime(totalSec) {
  const clamped = Math.max(0, Math.ceil(totalSec));
  const m = String(Math.floor(clamped / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function updatePomodoroDisplay() {
  if (pomoRunning) {
    const msLeft = pomoTargetEndMs - Date.now();
    if (msLeft <= 0) {
      pomoRunning = false;
      pomoRemainingSec = 0;
    } else {
      pomoRemainingSec = msLeft / 1000;
    }
  }
  const text = formatTime(pomoRemainingSec);
  pomoDisplayEl.textContent = text;
  miniTimerEl.textContent = text;
  cornerTimerEl.textContent = text;

  const runningAndFull = pomoRunning && currentMode !== 'mini';
  cornerTimerEl.classList.toggle('hidden', !runningAndFull);
  btnPomoToggle.textContent = pomoRunning ? 'Pausar' : 'Focar';
  btnPomoToggle.classList.toggle('active', pomoRunning);
  miniPomoToggle.textContent = pomoRunning ? '⏸' : '▶';
  miniPomoToggle.classList.toggle('active', pomoRunning);
}

function togglePomodoro() {
  if (pomoRunning) {
    pomoRemainingSec = Math.max(0, (pomoTargetEndMs - Date.now()) / 1000);
    pomoRunning = false;
  } else {
    if (pomoRemainingSec <= 0) {
      pomoRemainingSec = POMODORO_DEFAULT_SEC;
    }
    pomoTargetEndMs = Date.now() + pomoRemainingSec * 1000;
    pomoRunning = true;
  }
  updatePomodoroDisplay();
}

function resetPomodoro() {
  pomoRunning = false;
  pomoRemainingSec = POMODORO_DEFAULT_SEC;
  updatePomodoroDisplay();
}

async function toggleAudio() {
  const playing = await audio.toggle();
  scene3d.setAudioPlaying(playing);
  btnAudio.textContent = playing ? '♫ Som: On' : '♫ Som: Off';
  btnAudio.classList.toggle('active', playing);
  miniAudioToggle.classList.toggle('active', playing);
}

function applyModeClass(mode) {
  currentMode = mode;
  document.body.classList.remove('mode-1x', 'mode-2x', 'mode-3x', 'mode-mini');
  document.body.classList.add(`mode-${mode}`);
  miniBar.classList.toggle('hidden', mode !== 'mini');
  modeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  const dims = MODE_DIMS[mode] || MODE_DIMS['2x'];
  if (mode !== 'mini') {
    scene3d.setSize(dims.w, dims.h);
  }
  updatePomodoroDisplay();
  renderCurrentFrame();
}

function setMood(mood) {
  scene3d.setMood(mood);
  moodButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === mood);
  });
  renderCurrentFrame();
}

function renderCurrentFrame() {
  if (currentMode === 'mini') {
    renderMiniCat(miniCatCtx, frameIndex, scene3d.getActiveMoodKey());
  } else {
    const elapsedSec = (performance.now() - startTimeMs) / 1000;
    scene3d.update(elapsedSec);
    scene3d.render();
  }
}

function tick(now) {
  if (!isWindowVisible || document.hidden) {
    rafId = null;
    return;
  }

  const interval = getFrameIntervalMs();
  if (now - lastFrameTime >= interval) {
    lastFrameTime = now - ((now - lastFrameTime) % interval);
    frameIndex += 1;
    renderCurrentFrame();
    updatePomodoroDisplay();
  }

  rafId = requestAnimationFrame(tick);
}

function startLoop() {
  if (rafId === null && isWindowVisible && !document.hidden) {
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

// Left-click drag moves window; right-click drag gently orbits the 3D room;
// mouse hover adds subtle parallax; double-click resets orbit.
function setupCanvasInteractions() {
  let draggingWindow = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let startWinX = 0;
  let startWinY = 0;
  let lastOrbitX = 0;
  let lastOrbitY = 0;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', async (e) => {
    if (e.target.closest('button')) return;
    if (e.button === 0) {
      draggingWindow = true;
      startScreenX = e.screenX;
      startScreenY = e.screenY;
      const bounds = await platform.getBounds();
      startWinX = bounds.x;
      startWinY = bounds.y;
      canvas.setPointerCapture(e.pointerId);
    } else if (e.button === 2) {
      isOrbiting = true;
      lastOrbitX = e.clientX;
      lastOrbitY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (draggingWindow) {
      const dx = e.screenX - startScreenX;
      const dy = e.screenY - startScreenY;
      platform.dragMove(startWinX + dx, startWinY + dy);
      return;
    }
    if (isOrbiting) {
      const dx = e.clientX - lastOrbitX;
      const dy = e.clientY - lastOrbitY;
      lastOrbitX = e.clientX;
      lastOrbitY = e.clientY;
      scene3d.addOrbit(dx, dy);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      scene3d.setParallax(nx, ny);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (!isOrbiting) {
      scene3d.setParallax(0, 0);
    }
  });

  const endInteraction = (e) => {
    draggingWindow = false;
    isOrbiting = false;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  canvas.addEventListener('pointerup', endInteraction);
  canvas.addEventListener('pointercancel', endInteraction);
  canvas.addEventListener('dblclick', () => scene3d.resetOrbit());
}

function setupMiniBarDrag() {
  let dragging = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let startWinX = 0;
  let startWinY = 0;

  miniBar.addEventListener('pointerdown', async (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    dragging = true;
    startScreenX = e.screenX;
    startScreenY = e.screenY;
    const bounds = await platform.getBounds();
    startWinX = bounds.x;
    startWinY = bounds.y;
    miniBar.setPointerCapture(e.pointerId);
  });

  miniBar.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    platform.dragMove(startWinX + (e.screenX - startScreenX), startWinY + (e.screenY - startScreenY));
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    if (miniBar.hasPointerCapture(e.pointerId)) {
      miniBar.releasePointerCapture(e.pointerId);
    }
  };

  miniBar.addEventListener('pointerup', endDrag);
  miniBar.addEventListener('pointercancel', endDrag);
}

setupCanvasInteractions();
setupMiniBarDrag();

// UI event bindings
moodButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMood(btn.dataset.mood));
});

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => platform.setMode(btn.dataset.mode));
});

btnPixel.addEventListener('click', () => {
  isPixelMode = !isPixelMode;
  scene3d.setPixelMode(isPixelMode);
  btnPixel.classList.toggle('active', isPixelMode);
  btnPixel.textContent = isPixelMode ? 'Pixel' : '3D HD';
  updateFpsBadge();
  renderCurrentFrame();
});

btnPomoToggle.addEventListener('click', togglePomodoro);
miniPomoToggle.addEventListener('click', togglePomodoro);
btnPomoReset.addEventListener('click', resetPomodoro);

btnAudio.addEventListener('click', toggleAudio);
miniAudioToggle.addEventListener('click', toggleAudio);

btnPin.addEventListener('click', async () => {
  const pinned = await platform.togglePin();
  btnPin.classList.toggle('active', pinned);
});

btnHide.addEventListener('click', () => platform.hideToTray());
btnClose.addEventListener('click', () => platform.hideToTray());
btnMiniExpand.addEventListener('click', () => platform.setMode('2x'));

// Electron events
platform.onVisibilityChange((visible) => {
  isWindowVisible = visible;
  if (visible) startLoop();
  else stopLoop();
});

platform.onModeChange((mode) => {
  applyModeClass(mode);
});

platform.onPinChange((pinned) => {
  btnPin.classList.toggle('active', pinned);
});

platform.onCaptureCommand(({ mood, forceHud }) => {
  document.body.classList.toggle('force-hud', Boolean(forceHud));
  if (mood) setMood(mood);
  frameIndex += 2;
  renderCurrentFrame();
  updatePomodoroDisplay();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

// Initial render & loop start
updateFpsBadge();
renderCurrentFrame();
updatePomodoroDisplay();
startLoop();
platform.notifyCaptureReady();
