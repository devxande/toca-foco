import { renderMiniCat } from './src/scene.js';
import { RoomScene3D } from './src/scene3d.js';
import { CozyAudioEngine, AMBIENT_CHANNELS } from './src/audio.js';
import { PomodoroTimer } from './src/pomodoro.js';
import { initI18n, setLang, t, applyTranslations } from './src/i18n.js';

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
  loadState: async () => null,
  updateSettings: async () => null,
  setCurrentTask: async () => null,
  recordSession: async () => ({ credited: false }),
  notify: () => {},
  onVisibilityChange: () => () => {},
  onModeChange: () => () => {},
  onPinChange: () => () => {},
  onPomoShortcut: () => () => {},
  onCaptureCommand: () => () => {},
  notifyCaptureReady: () => {},
};

const MODE_DIMS = {
  '1x': { w: 320, h: 180 },
  '2x': { w: 640, h: 360 },
  '3x': { w: 960, h: 540 },
  'mini': { w: 256, h: 48 },
};

const canvas = document.getElementById('scene-canvas');
const miniCatCanvas = document.getElementById('mini-cat-canvas');
const miniCatCtx = miniCatCanvas.getContext('2d');

const miniBar = document.getElementById('mini-bar');
const cornerTimerEl = document.getElementById('corner-timer');
const cornerTimerClock = document.getElementById('corner-timer-clock');
const cornerTimerTask = document.getElementById('corner-timer-task');
const toastEl = document.getElementById('toast');

const coinCountEl = document.getElementById('coin-count');
const phaseBadgeEl = document.getElementById('phase-badge');
const pomoDisplayEl = document.getElementById('pomo-display');
const miniTimerEl = document.getElementById('mini-timer');
const taskInputEl = document.getElementById('task-input');

const btnPomoToggle = document.getElementById('btn-pomo-toggle');
const miniPomoToggle = document.getElementById('mini-pomo-toggle');
const btnPomoReset = document.getElementById('btn-pomo-reset');
const btnPomoSkip = document.getElementById('btn-pomo-skip');

const btnAudio = document.getElementById('btn-audio');
const miniAudioToggle = document.getElementById('mini-audio-toggle');
const btnPixel = document.getElementById('btn-pixel');
const fpsBadge = document.getElementById('fps-badge');
const btnMixer = document.getElementById('btn-mixer');
const btnSettings = document.getElementById('btn-settings');
const btnPin = document.getElementById('btn-pin');
const btnHide = document.getElementById('btn-hide');
const btnClose = document.getElementById('btn-close');
const btnMiniExpand = document.getElementById('mini-expand');

// Drawers
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerMixer = document.getElementById('drawer-mixer');
const drawerSettings = document.getElementById('drawer-settings');
const trackTitleEl = document.getElementById('track-title');
const btnTrackPrev = document.getElementById('btn-track-prev');
const btnTrackNext = document.getElementById('btn-track-next');
const sliderMusic = document.getElementById('slider-music');
const sliderAmbientMaster = document.getElementById('slider-ambient-master');
const channelSliders = Array.from(document.querySelectorAll('[data-channel]'));
const presetButtons = Array.from(document.querySelectorAll('[data-preset]'));

// Settings controls
const statTodayEl = document.getElementById('stat-today');
const statCoinsEl = document.getElementById('stat-coins');
const statCatEl = document.getElementById('stat-cat');
const statPlantEl = document.getElementById('stat-plant');
const langButtons = Array.from(document.querySelectorAll('[data-lang]'));
const inputFocusMin = document.getElementById('input-focus-min');
const inputShortMin = document.getElementById('input-short-min');
const inputLongMin = document.getElementById('input-long-min');
const chkAutoStart = document.getElementById('chk-autostart');
const chkNotifyWin = document.getElementById('chk-notify-win');
const chkNotifySound = document.getElementById('chk-notify-sound');
const chkVacation = document.getElementById('chk-vacation');
const restDayButtons = Array.from(document.querySelectorAll('.rest-day'));

const moodButtons = Array.from(document.querySelectorAll('[data-mood]'));
const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));

const scene3d = new RoomScene3D(canvas);
const audio = new CozyAudioEngine();

let appState = null;
let currentMode = '2x';
let isPixelMode = true;
let isOrbiting = false;
let isWindowVisible = true;
let frameIndex = 0;
let lastFrameTime = 0;
let rafId = null;
let toastTimer = null;
const startTimeMs = performance.now();

function getFrameIntervalMs() {
  const fps = (scene3d.isWalking() || isOrbiting || !isPixelMode) ? 24 : 12;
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

function showToast(msg) {
  if (!msg) return;
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3200);
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function refreshStatsUI() {
  if (!appState) return;
  coinCountEl.textContent = String(appState.economy.coins || 0);
  statCoinsEl.textContent = t('statsCoins', { coins: appState.economy.coins || 0 });

  const today = getTodayDateStr();
  const todayMin = (appState.sessions || [])
    .filter((s) => s.date === today)
    .reduce((acc, s) => acc + (Number(s.minutes) || 0), 0);
  statTodayEl.textContent = t('statsToday', { min: todayMin });

  const cat = appState.companions.cat;
  const plant = appState.companions.plant;
  statCatEl.textContent = t('statsCat', {
    stage: cat.stage,
    status: t(cat.mood === 'bored' ? 'statusBored' : 'statusHappy'),
  });
  statPlantEl.textContent = t('statsPlant', {
    stage: plant.stage,
    status: t(plant.wilted ? 'statusWilted' : 'statusLush'),
  });

  scene3d.setCompanions({ cat, plant });
}

function updateAudioLabels() {
  const playing = audio.isPlaying();
  btnAudio.textContent = `♫ ${t(playing ? 'audioOn' : 'audioOff')}`;
  btnAudio.classList.toggle('active', playing);
  miniAudioToggle.classList.toggle('active', playing);
  trackTitleEl.textContent = audio.getCurrentTrack().title;
}

function updatePomodoroUI(pomoState, immediatePose = false) {
  const text = formatTime(pomoState.remainingSec);
  pomoDisplayEl.textContent = text;
  miniTimerEl.textContent = text;
  cornerTimerClock.textContent = text;

  const taskText = (taskInputEl.value || '').trim();
  cornerTimerTask.textContent = taskText;
  cornerTimerTask.classList.toggle('hidden', !taskText);

  const isBreak = pomoState.phase !== 'focus';
  const phaseLabel = pomoState.phase === 'shortBreak'
    ? t('phaseShortBreak')
    : (pomoState.phase === 'longBreak'
      ? t('phaseLongBreak')
      : `${t('phaseFocus')} ${pomoState.cycleIndex}/${pomoState.cyclesBeforeLongBreak}`);
  phaseBadgeEl.textContent = phaseLabel;
  phaseBadgeEl.classList.toggle('is-break', isBreak);

  const runningAndFull = pomoState.running && currentMode !== 'mini';
  cornerTimerEl.classList.toggle('hidden', !runningAndFull);

  btnPomoToggle.textContent = t(pomoState.running ? 'btnPause' : 'btnStart');
  btnPomoToggle.classList.toggle('active', pomoState.running);
  miniPomoToggle.textContent = pomoState.running ? '⏸' : '▶';
  miniPomoToggle.classList.toggle('active', pomoState.running);

  scene3d.setFocusActive(pomoState.isFocusing, immediatePose);
}

const pomodoro = new PomodoroTimer({
  callbacks: {
    onTick: (st) => updatePomodoroUI(st),
    onStateChange: (st) => updatePomodoroUI(st),
    onSessionComplete: async ({ minutes, startedAt, endedAt }) => {
      const task = (taskInputEl.value || '').trim();
      const res = await platform.recordSession({
        minutes,
        completed: true,
        task,
        startedAt,
        endedAt,
      });
      if (res?.state) {
        appState = res.state;
        refreshStatsUI();
      }
      if (appState?.settings?.notifySound !== false) {
        audio.playChime(false);
      }
      platform.notify(
        t('notifSessionTitle'),
        t('notifSessionBody', { min: minutes, coins: res?.coinsEarned ?? minutes })
      );
      if (res?.leveledUp) {
        const names = appState.settings.lang === 'en' ? 'Cat & Plant' : 'Gato e Planta';
        showToast(t('toastLevelUp', { companions: names }));
      } else {
        showToast(t('toastSessionDone', { coins: res?.coinsEarned ?? minutes, xp: res?.xpGain ?? (minutes + 5) }));
      }
    },
    onPartialSession: async ({ minutes, startedAt, endedAt }) => {
      if (minutes < 5) {
        if (minutes >= 1) {
          showToast(t('toastTooShort'));
        }
        return;
      }
      const task = (taskInputEl.value || '').trim();
      const res = await platform.recordSession({
        minutes,
        completed: false,
        task,
        startedAt,
        endedAt,
      });
      if (res?.state) {
        appState = res.state;
        refreshStatsUI();
      }
      if (res?.credited) {
        showToast(t('toastGentleCredit', { coins: res.coinsEarned, min: Math.floor(minutes) }));
      }
    },
    onBreakComplete: () => {
      if (appState?.settings?.notifySound !== false) {
        audio.playChime(true);
      }
      platform.notify(t('notifBreakTitle'), t('notifBreakBody'));
      showToast(t('toastBreakDone'));
    },
  },
});

async function toggleAudio() {
  const playing = await audio.toggle();
  scene3d.setAudioPlaying(playing);
  updateAudioLabels();
}

function applyModeClass(mode) {
  currentMode = mode;
  document.body.classList.remove('mode-1x', 'mode-2x', 'mode-3x', 'mode-mini');
  document.body.classList.add(`mode-${mode}`);
  miniBar.classList.toggle('hidden', mode !== 'mini');
  modeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  if (mode === 'mini') closeDrawers();
  const dims = MODE_DIMS[mode] || MODE_DIMS['2x'];
  if (mode !== 'mini') {
    scene3d.setSize(dims.w, dims.h);
  }
  updatePomodoroUI(pomodoro.getState());
  renderCurrentFrame();
}

function setMood(mood, persist = true) {
  scene3d.setMood(mood);
  moodButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === mood);
  });
  if (persist) {
    platform.updateSettings({ mood });
  }
  renderCurrentFrame();
}

function applyPixelMode(enabled, persist = true) {
  isPixelMode = Boolean(enabled);
  scene3d.setPixelMode(isPixelMode);
  btnPixel.classList.toggle('active', isPixelMode);
  btnPixel.textContent = t(isPixelMode ? 'renderPixel' : 'renderHd');
  updateFpsBadge();
  if (persist) {
    platform.updateSettings({ pixelMode: isPixelMode });
  }
  renderCurrentFrame();
}

function openDrawer(drawerEl) {
  const wasOpen = !drawerEl.classList.contains('hidden');
  closeDrawers();
  if (!wasOpen) {
    drawerEl.classList.remove('hidden');
    drawerBackdrop.classList.remove('hidden');
    document.body.classList.add('drawer-open');
    btnMixer.classList.toggle('active', drawerEl === drawerMixer);
    btnSettings.classList.toggle('active', drawerEl === drawerSettings);
  }
}

function closeDrawers() {
  drawerMixer.classList.add('hidden');
  drawerSettings.classList.add('hidden');
  drawerBackdrop.classList.add('hidden');
  document.body.classList.remove('drawer-open');
  btnMixer.classList.remove('active');
  btnSettings.classList.remove('active');
}

function applyLanguage(lang, persist = true) {
  const chosen = setLang(lang);
  applyTranslations(document);
  langButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === chosen);
  });
  const weekdays = t('weekdaysShort');
  if (Array.isArray(weekdays)) {
    restDayButtons.forEach((btn) => {
      const idx = Number(btn.dataset.day);
      if (weekdays[idx]) btn.textContent = weekdays[idx];
    });
  }
  btnPixel.textContent = t(isPixelMode ? 'renderPixel' : 'renderHd');
  updateAudioLabels();
  updatePomodoroUI(pomodoro.getState(), true);
  refreshStatsUI();
  if (persist) {
    platform.updateSettings({ lang: chosen });
  }
}

function hydrateFromState(state) {
  if (!state) return;
  appState = state;
  const s = state.settings;

  initI18n(s.lang || 'pt-BR');
  applyModeClass(s.mode || '2x');
  applyPixelMode(s.pixelMode !== false, false);
  setMood(s.mood || 'auto', false);
  btnPin.classList.toggle('active', Boolean(s.pinned));

  // Pomodoro config & task
  pomodoro.updateConfig({
    focusMin: s.focusMin,
    shortBreakMin: s.shortBreakMin,
    longBreakMin: s.longBreakMin,
    cyclesBeforeLongBreak: s.cyclesBeforeLongBreak,
  });
  taskInputEl.value = state.currentTask || '';

  // Settings form values
  inputFocusMin.value = s.focusMin;
  inputShortMin.value = s.shortBreakMin;
  inputLongMin.value = s.longBreakMin;
  chkAutoStart.checked = Boolean(s.autoStart);
  chkNotifyWin.checked = Boolean(s.notifyWindows);
  chkNotifySound.checked = Boolean(s.notifySound);
  chkVacation.checked = Boolean(s.vacationMode);

  const restSet = new Set(s.restDays || [0, 6]);
  restDayButtons.forEach((btn) => {
    btn.classList.toggle('active', restSet.has(Number(btn.dataset.day)));
  });

  // Audio config
  const a = s.audio || {};
  audio.setMusicVolume(a.musicVolume ?? 0.55);
  audio.setAmbientMaster(a.ambientMaster ?? 0.7);
  audio.setTrack(a.trackIndex ?? 0);
  sliderMusic.value = Math.round((a.musicVolume ?? 0.55) * 100);
  sliderAmbientMaster.value = Math.round((a.ambientMaster ?? 0.7) * 100);

  const chMap = a.channels || {};
  AMBIENT_CHANNELS.forEach((ch) => {
    audio.setChannelVolume(ch, chMap[ch] ?? 0);
  });
  channelSliders.forEach((sl) => {
    sl.value = Math.round((chMap[sl.dataset.channel] ?? 0) * 100);
  });
  presetButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === a.activePreset);
  });

  applyLanguage(s.lang || 'pt-BR', false);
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
    pomodoro.tick();
    renderCurrentFrame();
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
      platform.dragMove(startWinX + (e.screenX - startScreenX), startWinY + (e.screenY - startScreenY));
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
    if (!isOrbiting) scene3d.setParallax(0, 0);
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

// Top bar events
moodButtons.forEach((btn) => btn.addEventListener('click', () => setMood(btn.dataset.mood, true)));
modeButtons.forEach((btn) => btn.addEventListener('click', () => platform.setMode(btn.dataset.mode)));
btnPixel.addEventListener('click', () => applyPixelMode(!isPixelMode, true));

btnMixer.addEventListener('click', () => openDrawer(drawerMixer));
btnSettings.addEventListener('click', () => openDrawer(drawerSettings));
drawerBackdrop.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
  btn.addEventListener('click', closeDrawers);
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawers();
});

btnPin.addEventListener('click', async () => {
  const pinned = await platform.togglePin();
  btnPin.classList.toggle('active', pinned);
});
btnHide.addEventListener('click', () => platform.hideToTray());
btnClose.addEventListener('click', () => platform.hideToTray());
btnMiniExpand.addEventListener('click', () => platform.setMode('2x'));

// Pomodoro & task events
btnPomoToggle.addEventListener('click', () => pomodoro.toggle());
miniPomoToggle.addEventListener('click', () => pomodoro.toggle());
btnPomoReset.addEventListener('click', () => pomodoro.reset());
btnPomoSkip.addEventListener('click', () => pomodoro.skipPhase());

let taskDebounce = null;
taskInputEl.addEventListener('input', () => {
  updatePomodoroUI(pomodoro.getState());
  clearTimeout(taskDebounce);
  taskDebounce = setTimeout(() => {
    platform.setCurrentTask(taskInputEl.value);
  }, 250);
});

// Audio & Mixer events
btnAudio.addEventListener('click', toggleAudio);
miniAudioToggle.addEventListener('click', toggleAudio);

btnTrackPrev.addEventListener('click', () => {
  audio.prevTrack();
  updateAudioLabels();
  platform.updateSettings({ audio: { trackIndex: audio.trackIndex } });
});
btnTrackNext.addEventListener('click', () => {
  audio.nextTrack();
  updateAudioLabels();
  platform.updateSettings({ audio: { trackIndex: audio.trackIndex } });
});

sliderMusic.addEventListener('input', () => {
  const v = Number(sliderMusic.value) / 100;
  audio.setMusicVolume(v);
  platform.updateSettings({ audio: { musicVolume: v } });
});

sliderAmbientMaster.addEventListener('input', () => {
  const v = Number(sliderAmbientMaster.value) / 100;
  audio.setAmbientMaster(v);
  platform.updateSettings({ audio: { ambientMaster: v } });
});

channelSliders.forEach((sl) => {
  sl.addEventListener('input', () => {
    const ch = sl.dataset.channel;
    const v = Number(sl.value) / 100;
    audio.setChannelVolume(ch, v);
    presetButtons.forEach((b) => b.classList.remove('active'));
    platform.updateSettings({
      audio: {
        activePreset: 'custom',
        channels: { [ch]: v },
      },
    });
  });
});

presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const presetId = btn.dataset.preset;
    const nextChannels = audio.applyPreset(presetId);
    if (!nextChannels) return;
    channelSliders.forEach((sl) => {
      sl.value = Math.round((nextChannels[sl.dataset.channel] ?? 0) * 100);
    });
    presetButtons.forEach((b) => b.classList.toggle('active', b === btn));
    platform.updateSettings({
      audio: {
        activePreset: presetId,
        channels: nextChannels,
      },
    });
  });
});

// Settings events
langButtons.forEach((btn) => {
  btn.addEventListener('click', () => applyLanguage(btn.dataset.lang, true));
});

function syncTimersFromInputs() {
  const focusMin = Math.max(1, Math.min(120, Number(inputFocusMin.value) || 25));
  const shortBreakMin = Math.max(1, Math.min(60, Number(inputShortMin.value) || 5));
  const longBreakMin = Math.max(1, Math.min(90, Number(inputLongMin.value) || 15));
  pomodoro.updateConfig({ focusMin, shortBreakMin, longBreakMin });
  platform.updateSettings({ focusMin, shortBreakMin, longBreakMin });
}
inputFocusMin.addEventListener('change', syncTimersFromInputs);
inputShortMin.addEventListener('change', syncTimersFromInputs);
inputLongMin.addEventListener('change', syncTimersFromInputs);

chkAutoStart.addEventListener('change', () => {
  platform.updateSettings({ autoStart: chkAutoStart.checked });
});
chkNotifyWin.addEventListener('change', () => {
  platform.updateSettings({ notifyWindows: chkNotifyWin.checked });
});
chkNotifySound.addEventListener('change', () => {
  platform.updateSettings({ notifySound: chkNotifySound.checked });
});
chkVacation.addEventListener('change', async () => {
  const next = await platform.updateSettings({ vacationMode: chkVacation.checked });
  if (next) appState = next;
});

restDayButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    btn.classList.toggle('active');
    const restDays = restDayButtons
      .filter((b) => b.classList.contains('active'))
      .map((b) => Number(b.dataset.day));
    platform.updateSettings({ restDays });
  });
});

// Electron events
platform.onVisibilityChange((visible) => {
  isWindowVisible = visible;
  if (visible) startLoop();
  else stopLoop();
});
platform.onModeChange((mode) => applyModeClass(mode));
platform.onPinChange((pinned) => btnPin.classList.toggle('active', pinned));
platform.onPomoShortcut(() => pomodoro.toggle());

platform.onCaptureCommand(({ mood, forceHud }) => {
  document.body.classList.toggle('force-hud', Boolean(forceHud));
  if (mood) setMood(mood, false);
  frameIndex += 2;
  renderCurrentFrame();
  updatePomodoroUI(pomodoro.getState());
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

// Boot
async function boot() {
  audio.onTrackChange = () => updateAudioLabels();
  await audio.loadManifest();

  const loaded = await platform.loadState();
  if (loaded) {
    hydrateFromState(loaded);
  } else {
    initI18n('pt-BR');
    applyTranslations(document);
    updateAudioLabels();
    updatePomodoroUI(pomodoro.getState(), true);
  }
  updateFpsBadge();
  renderCurrentFrame();
  startLoop();
  platform.notifyCaptureReady();
}

boot();
