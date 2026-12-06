import { renderMiniCat } from './src/scene.js';
import { RoomScene3D } from './src/scene3d.js';
import { CozyAudioEngine, AMBIENT_CHANNELS } from './src/audio.js';
import { PomodoroTimer } from './src/pomodoro.js';
import { initI18n, setLang, t, applyTranslations } from './src/i18n.js';
import { resolveSeason, searchCities, fetchCurrentWeather } from './src/weather.js';
import { parseMediaEmbedUrl } from './src/embed.js';
import {
  DEFAULT_SOCIAL_API_URL,
  StudyRoomClient,
  apiRegister,
  apiLogin,
  apiGetMe,
  apiSyncRoom,
  apiGetFriends,
  apiAddFriend,
  apiRemoveFriend,
  apiVisitFriend,
  apiCreateRoom,
} from './src/social.js';
import {
  toLocalDateStr,
  computeStatsSummary,
  buildHeatmapGrid,
  getRecentSessions,
} from './src/stats.js';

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
  updateSocial: async () => null,
  recordSession: async () => ({ credited: false }),
  getShopCatalog: async () => [],
  buyItem: async () => ({ ok: false }),
  equipItem: async () => ({ ok: false }),
  devAction: async () => ({ ok: false }),
  getAppInfo: async () => ({ isPackaged: false, version: '0.1.0' }),
  exportSave: async () => ({ ok: false, canceled: true }),
  importSave: async () => ({ ok: false, canceled: true }),
  getSpotifyStatus: async () => ({ loggedIn: false }),
  loginSpotify: async () => ({ ok: false, loggedIn: false }),
  logoutSpotify: async () => ({ ok: true, loggedIn: false }),
  setEmbedVolume: async () => ({ ok: false }),
  getUpdateStatus: async () => ({ state: 'dev-mode', currentVersion: '0.1.0', progress: 0 }),
  checkForUpdates: async () => ({ state: 'dev-mode', currentVersion: '0.1.0', progress: 0 }),
  downloadUpdate: async () => ({ state: 'dev-mode', currentVersion: '0.1.0', progress: 0 }),
  installUpdate: async () => false,
  notify: () => {},
  onVisibilityChange: () => () => {},
  onModeChange: () => () => {},
  onPinChange: () => () => {},
  onPomoShortcut: () => () => {},
  onCaptureCommand: () => () => {},
  onUpdateStatus: () => () => {},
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
const visitBanner = document.getElementById('visit-banner');
const visitBannerText = document.getElementById('visit-banner-text');
const btnReturnHome = document.getElementById('btn-return-home');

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
const btnWeatherBadge = document.getElementById('btn-weather-badge');
const btnMixer = document.getElementById('btn-mixer');
const btnSettings = document.getElementById('btn-settings');
const btnSocial = document.getElementById('btn-social');
const btnShop = document.getElementById('btn-shop');
const btnStats = document.getElementById('btn-stats');
const btnPin = document.getElementById('btn-pin');
const btnHide = document.getElementById('btn-hide');
const btnClose = document.getElementById('btn-close');
const btnMiniExpand = document.getElementById('mini-expand');

// Drawers
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerMixer = document.getElementById('drawer-mixer');
const drawerSettings = document.getElementById('drawer-settings');
const drawerShop = document.getElementById('drawer-shop');
const drawerStats = document.getElementById('drawer-stats');
const drawerSocial = document.getElementById('drawer-social');
const drawerDev = document.getElementById('drawer-dev');
const socialAuthView = document.getElementById('social-auth-view');
const socialMainView = document.getElementById('social-main-view');
const socialAuthTabButtons = Array.from(document.querySelectorAll('[data-social-auth-tab]'));
const socialNickField = document.getElementById('social-nick-field');
const inputSocialNickname = document.getElementById('input-social-nickname');
const inputSocialEmail = document.getElementById('input-social-email');
const inputSocialPassword = document.getElementById('input-social-password');
const btnSocialSubmit = document.getElementById('btn-social-submit');
const socialAuthError = document.getElementById('social-auth-error');
const socialUserNameEl = document.getElementById('social-user-name');
const btnCopyFriendCode = document.getElementById('btn-copy-friend-code');
const btnSocialLogout = document.getElementById('btn-social-logout');
const socialTabButtons = Array.from(document.querySelectorAll('[data-social-tab]'));
const socialFriendsPanel = document.getElementById('social-friends-panel');
const socialRoomPanel = document.getElementById('social-room-panel');
const inputFriendCode = document.getElementById('input-friend-code');
const btnAddFriend = document.getElementById('btn-add-friend');
const btnSyncRoom = document.getElementById('btn-sync-room');
const socialFriendsListEl = document.getElementById('social-friends-list');
const socialRoomLobby = document.getElementById('social-room-lobby');
const socialRoomActive = document.getElementById('social-room-active');
const btnCreateRoom = document.getElementById('btn-create-room');
const inputRoomCode = document.getElementById('input-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
const socialRoomMembersEl = document.getElementById('social-room-members');
const btnLeaveRoom = document.getElementById('btn-leave-room');
const roomPomoPhaseEl = document.getElementById('room-pomo-phase');
const roomPomoClockEl = document.getElementById('room-pomo-clock');
const btnRoomStart = document.getElementById('btn-room-start');
const btnRoomPause = document.getElementById('btn-room-pause');
const btnRoomReset = document.getElementById('btn-room-reset');
const btnRoomSkip = document.getElementById('btn-room-skip');
const socialChatLogEl = document.getElementById('social-chat-log');
const inputSocialChat = document.getElementById('input-social-chat');
const btnSocialChatSend = document.getElementById('btn-social-chat-send');
const btnOpenDev = document.getElementById('btn-open-dev');
const devBackupStatusEl = document.getElementById('dev-backup-status');
const btnDevFastPomo = document.getElementById('btn-dev-fast-pomo');
const btnDevIdleWalk = document.getElementById('btn-dev-idle-walk');
const devActionButtons = Array.from(document.querySelectorAll('[data-dev-action]'));
const shopCoinCountEl = document.getElementById('shop-coin-count');
const shopSlotButtons = Array.from(document.querySelectorAll('[data-slot]'));
const shopGridEl = document.getElementById('shop-grid');
const kpiTodayEl = document.getElementById('kpi-today');
const kpiWeekEl = document.getElementById('kpi-week');
const kpiTotalEl = document.getElementById('kpi-total');
const kpiStreakEl = document.getElementById('kpi-streak');
const dogProgressChipEl = document.getElementById('dog-progress-chip');
const heatmapGridEl = document.getElementById('heatmap-grid');
const recentSessionsListEl = document.getElementById('recent-sessions-list');
const musicSourceButtons = Array.from(document.querySelectorAll('[data-music-source]'));
const musicLocalBox = document.getElementById('music-local-box');
const musicEmbedBox = document.getElementById('music-embed-box');
const inputEmbedUrl = document.getElementById('input-embed-url');
const btnEmbedLoad = document.getElementById('btn-embed-load');
const btnEmbedClear = document.getElementById('btn-embed-clear');
const embedStatusEl = document.getElementById('embed-status');
const embedFrameWrap = document.getElementById('embed-frame-wrap');
const embedIframe = document.getElementById('embed-iframe');
const spotifyAuthStatusEl = document.getElementById('spotify-auth-status');
const btnSpotifyAuth = document.getElementById('btn-spotify-auth');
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
const chkReducedMotion = document.getElementById('chk-reduced-motion');
const chkHighContrast = document.getElementById('chk-high-contrast');
const fontScaleButtons = Array.from(document.querySelectorAll('[data-font-scale]'));
const btnExportSave = document.getElementById('btn-export-save');
const btnImportSave = document.getElementById('btn-import-save');
const updateVersionBadge = document.getElementById('update-version-badge');
const updateStatusText = document.getElementById('update-status-text');
const btnUpdateCheck = document.getElementById('btn-update-check');
const btnUpdateDownload = document.getElementById('btn-update-download');
const btnUpdateInstall = document.getElementById('btn-update-install');
const restDayButtons = Array.from(document.querySelectorAll('.rest-day'));
const weatherModeButtons = Array.from(document.querySelectorAll('[data-weather-mode]'));
const weatherAutoBox = document.getElementById('weather-auto-box');
const weatherManualBox = document.getElementById('weather-manual-box');
const inputCityQuery = document.getElementById('input-city-query');
const btnCitySearch = document.getElementById('btn-city-search');
const weatherCityResults = document.getElementById('weather-city-results');
const weatherLiveStatus = document.getElementById('weather-live-status');
const weatherCondButtons = Array.from(document.querySelectorAll('[data-weather-cond]'));
const seasonModeButtons = Array.from(document.querySelectorAll('[data-season-mode]'));

const moodButtons = Array.from(document.querySelectorAll('[data-mood]'));
const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));

const scene3d = new RoomScene3D(canvas);
const audio = new CozyAudioEngine();

let appState = null;
let shopCatalog = [];
let activeShopSlot = 'all';
let currentMode = '2x';
let isPixelMode = true;
let isReducedMotion = false;
let currentMusicSource = 'local';
let spotifyLoggedIn = false;
let currentFontScale = 'normal';
let isHighContrast = false;
let lastUpdaterPayload = { state: 'idle', currentVersion: '0.1.0', availableVersion: null, progress: 0, error: null };
let socialAuthMode = 'login';
let socialActiveTab = 'friends';
let visitingProfile = null;
let cachedFriends = [];
let roomPomoSnapshot = null;
let roomClockOffsetMs = 0;
let roomTickTimer = null;
let roomMembers = [];
let roomMessages = [];
let isOrbiting = false;
let isWindowVisible = true;
let frameIndex = 0;
let lastFrameTime = 0;
let rafId = null;
let toastTimer = null;
let weatherRefreshTimer = null;
let devHasBackup = false;
const WEATHER_REFRESH_MS = 30 * 60 * 1000;
const startTimeMs = performance.now();

const WEATHER_EMOJI = {
  clear: '☀️',
  cloudy: '☁️',
  rain: '🌧️',
  snow: '❄️',
};

function getWeatherState() {
  return appState?.settings?.weather || {
    mode: 'manual',
    condition: 'clear',
    seasonMode: 'auto',
    city: null,
    cached: null,
  };
}

function applyWeatherVisualsAndUI(statusMessage = null) {
  const w = getWeatherState();
  const mode = w.mode === 'auto' ? 'auto' : 'manual';
  const effectiveCond = mode === 'auto'
    ? (w.cached?.condition || w.condition || 'clear')
    : (w.condition || 'clear');
  const seasonMode = w.seasonMode || 'auto';
  const lat = w.city?.latitude ?? -23.5;
  const effectiveSeason = seasonMode === 'auto' ? resolveSeason(new Date(), lat) : seasonMode;

  if (!visitingProfile) {
    scene3d.setWeather(effectiveCond);
    scene3d.setSeason(effectiveSeason);
  }

  weatherModeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weatherMode === mode);
  });
  weatherCondButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weatherCond === (w.condition || 'clear'));
  });
  seasonModeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.seasonMode === seasonMode);
  });

  weatherAutoBox.classList.toggle('hidden', mode !== 'auto');
  weatherManualBox.classList.toggle('hidden', mode === 'auto');

  const emoji = WEATHER_EMOJI[effectiveCond] || '☀️';
  if (mode === 'auto' && w.city) {
    const tempText = w.cached && Number.isFinite(w.cached.temperatureC)
      ? `${w.cached.temperatureC}°C`
      : w.city.name;
    btnWeatherBadge.textContent = `${emoji} ${tempText}`;
  } else {
    btnWeatherBadge.textContent = `${emoji} ${t('weatherBadgeManual')}`;
  }

  if (statusMessage !== null) {
    weatherLiveStatus.textContent = statusMessage;
  } else if (mode === 'auto' && w.city) {
    const tempSuffix = w.cached && Number.isFinite(w.cached.temperatureC)
      ? ` · ${w.cached.temperatureC}°C`
      : '';
    weatherLiveStatus.textContent = `📍 ${w.city.label || w.city.name}${tempSuffix}`;
  } else {
    weatherLiveStatus.textContent = '';
  }

  renderCurrentFrame();
}

async function updateWeatherSettings(partialWeather) {
  if (appState?.settings) {
    appState.settings.weather = {
      ...getWeatherState(),
      ...partialWeather,
    };
  }
  const updated = await platform.updateSettings({ weather: partialWeather });
  if (updated) {
    appState = updated;
  }
}

async function refreshLiveWeather(showSuccessToast = false) {
  const w = getWeatherState();
  if (w.mode !== 'auto' || !w.city) return;
  try {
    const data = await fetchCurrentWeather(w.city.latitude, w.city.longitude);
    await updateWeatherSettings({ cached: data });
    applyWeatherVisualsAndUI();
    if (showSuccessToast) {
      showToast(t('weatherUpdatedToast', {
        city: w.city.name,
        temp: data.temperatureC ?? '--',
      }));
    }
  } catch {
    applyWeatherVisualsAndUI(t('cityOffline'));
  }
}

function scheduleWeatherRefresh() {
  clearInterval(weatherRefreshTimer);
  weatherRefreshTimer = null;
  if (getWeatherState().mode === 'auto') {
    weatherRefreshTimer = setInterval(() => {
      refreshLiveWeather(false);
    }, WEATHER_REFRESH_MS);
  }
}

async function runCitySearch() {
  const query = (inputCityQuery.value || '').trim();
  if (query.length < 2) {
    weatherCityResults.innerHTML = '';
    weatherCityResults.classList.add('hidden');
    return;
  }
  try {
    const results = await searchCities(query, appState?.settings?.lang || 'pt');
    weatherCityResults.innerHTML = '';
    if (!results.length) {
      weatherCityResults.classList.add('hidden');
      weatherLiveStatus.textContent = t('cityNotFound');
      return;
    }
    weatherLiveStatus.textContent = '';
    results.forEach((city) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weather-city-option';
      btn.textContent = city.label;
      btn.addEventListener('click', async () => {
        weatherCityResults.classList.add('hidden');
        weatherCityResults.innerHTML = '';
        inputCityQuery.value = city.name;
        await updateWeatherSettings({ mode: 'auto', city, cached: null });
        applyWeatherVisualsAndUI();
        scheduleWeatherRefresh();
        await refreshLiveWeather(true);
      });
      weatherCityResults.appendChild(btn);
    });
    weatherCityResults.classList.remove('hidden');
  } catch {
    weatherCityResults.classList.add('hidden');
    weatherLiveStatus.textContent = t('cityOffline');
  }
}

function getFrameIntervalMs() {
  if (isReducedMotion && !isOrbiting && !scene3d.isWalking()) {
    return 1000 / 6;
  }
  const fps = (scene3d.isWalking() || isOrbiting || !isPixelMode) ? 24 : 12;
  return 1000 / fps;
}

function updateFpsBadge() {
  const fps = isReducedMotion ? 6 : (!isPixelMode ? 24 : 12);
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

function refreshStatsUI() {
  if (!appState) return;
  const coins = appState.economy.coins || 0;
  coinCountEl.textContent = String(coins);
  shopCoinCountEl.textContent = String(coins);
  statCoinsEl.textContent = t('statsCoins', { coins });

  const today = toLocalDateStr(new Date());
  const summary = computeStatsSummary(appState.sessions || [], today);
  statTodayEl.textContent = t('statsToday', { min: summary.todayMinutes });

  const cat = appState.companions.cat;
  const plant = appState.companions.plant;
  const dog = appState.companions.dog || { unlocked: false, stage: 1, mood: 'happy' };

  statCatEl.textContent = t('statsCat', {
    stage: cat.stage,
    status: t(cat.mood === 'bored' ? 'statusBored' : 'statusHappy'),
  });
  statPlantEl.textContent = t('statsPlant', {
    stage: plant.stage,
    status: t(plant.wilted ? 'statusWilted' : 'statusLush'),
  });

  // Stats drawer KPIs, Heatmap & recent sessions
  kpiTodayEl.textContent = t('statsToday', { min: summary.todayMinutes });
  kpiWeekEl.textContent = t('statsWeek', { min: summary.weekMinutes });
  kpiTotalEl.textContent = t('statsTotal', { min: summary.totalMinutes });
  kpiStreakEl.textContent = t('statsStreak', { days: summary.currentStreak });

  if (dog.unlocked) {
    dogProgressChipEl.textContent = t('dogUnlockedLabel', {
      stage: dog.stage,
      status: t(dog.mood === 'bored' ? 'statusBored' : 'statusHappy'),
    });
  } else {
    const cur = Math.min(600, appState.economy.totalFocusMinutes || 0);
    dogProgressChipEl.textContent = t('dogProgress', { cur, target: 600 });
  }

  renderHeatmap(today);
  renderRecentSessions();
  renderShopGrid();
  if (!visitingProfile) {
    scene3d.setCompanions({ cat, plant, dog });
  }
}

function renderHeatmap(todayStr) {
  if (!heatmapGridEl || !appState) return;
  const cells = buildHeatmapGrid(appState.sessions || [], todayStr, 84);
  heatmapGridEl.innerHTML = '';
  for (const c of cells) {
    const el = document.createElement('div');
    el.className = 'heat-cell';
    el.dataset.level = String(c.level);
    el.title = `${c.date}: ${c.minutes} min`;
    heatmapGridEl.appendChild(el);
  }
}

function renderRecentSessions() {
  if (!recentSessionsListEl || !appState) return;
  const recent = getRecentSessions(appState.sessions || [], 8);
  recentSessionsListEl.innerHTML = '';
  if (recent.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'session-row';
    empty.textContent = t('noSessionsYet');
    recentSessionsListEl.appendChild(empty);
    return;
  }
  for (const s of recent) {
    const row = document.createElement('div');
    row.className = 'session-row';
    const taskSpan = document.createElement('span');
    taskSpan.className = 'session-task';
    taskSpan.textContent = s.task || (s.completed ? t('phaseFocus') : 'Pomodoro');
    const metaSpan = document.createElement('span');
    metaSpan.className = 'session-meta';
    metaSpan.textContent = `${s.date} · ${s.minutes}m · +${s.coins}🪙`;
    row.append(taskSpan, metaSpan);
    recentSessionsListEl.appendChild(row);
  }
}

function renderShopGrid() {
  if (!shopGridEl || !appState || shopCatalog.length === 0) return;
  const owned = new Set(appState.inventory?.owned || []);
  const equipped = appState.inventory?.equipped || {};
  const items = activeShopSlot === 'all'
    ? shopCatalog
    : shopCatalog.filter((it) => it.slot === activeShopSlot);

  shopGridEl.innerHTML = '';
  for (const item of items) {
    const isOwned = owned.has(item.id);
    const isEquipped = equipped[item.slot] === item.id;

    const card = document.createElement('div');
    card.className = `shop-card${isEquipped ? ' is-equipped' : ''}`;

    const top = document.createElement('div');
    top.className = 'shop-card-top';
    const icon = document.createElement('span');
    icon.className = 'shop-icon';
    icon.textContent = item.icon;
    const name = document.createElement('span');
    name.className = 'shop-name';
    name.textContent = t(item.nameKey);
    top.append(icon, name);

    const bottom = document.createElement('div');
    bottom.className = 'shop-card-bottom';
    const price = document.createElement('span');
    price.className = 'shop-price';
    price.textContent = item.price === 0 ? t('shopFree') : `${item.price} 🪙`;

    const btn = document.createElement('button');
    if (isEquipped) {
      btn.className = 'shop-btn equipped';
      btn.textContent = t('shopEquipped');
      btn.disabled = true;
    } else if (isOwned) {
      btn.className = 'shop-btn equip';
      btn.textContent = t('shopEquip');
      btn.addEventListener('click', async () => {
        const res = await platform.equipItem(item.id);
        if (res?.ok && res.state) {
          appState = res.state;
          if (!visitingProfile) scene3d.applyDecor(appState.inventory.equipped);
          refreshStatsUI();
          syncCloudRoom(false);
        }
      });
    } else {
      btn.className = 'shop-btn';
      btn.textContent = t('shopBuy');
      btn.addEventListener('click', async () => {
        const res = await platform.buyItem(item.id);
        if (res?.ok && res.state) {
          appState = res.state;
          if (!visitingProfile) scene3d.applyDecor(appState.inventory.equipped);
          refreshStatsUI();
          syncCloudRoom(false);
          showToast(t('shopBoughtToast', { name: t(item.nameKey) }));
        } else if (res?.error === 'insufficient_coins') {
          showToast(t('shopNoCoinsToast', { coins: item.price }));
        }
      });
    }

    bottom.append(price, btn);
    card.append(top, bottom);
    shopGridEl.appendChild(card);
  }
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

  const groupFocusing = Boolean(roomPomoSnapshot && roomPomoSnapshot.running && roomPomoSnapshot.phase === 'focus');
  scene3d.setFocusActive(pomoState.isFocusing || groupFocusing, immediatePose);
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
        syncCloudRoom(false);
      }
      if (appState?.settings?.notifySound !== false) {
        audio.playChime(false);
      }
      platform.notify(
        t('notifSessionTitle'),
        t('notifSessionBody', { min: minutes, coins: res?.coinsEarned ?? minutes })
      );
      if (res?.dogUnlocked) {
        showToast(t('dogUnlockedToast'));
      } else if (res?.leveledUp) {
        const names = appState.settings.lang === 'en' ? 'Companions' : 'Companheiros';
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
        syncCloudRoom(false);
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
  if (!visitingProfile) {
    scene3d.setMood(mood);
  }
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
  const wasOpen = !drawerEl.classList.contains('hidden') && !drawerEl.classList.contains('keep-alive-hidden');
  closeDrawers();
  if (!wasOpen) {
    drawerEl.classList.remove('hidden', 'keep-alive-hidden');
    drawerBackdrop.classList.remove('hidden');
    document.body.classList.add('drawer-open');
    btnMixer.classList.toggle('active', drawerEl === drawerMixer);
    btnSettings.classList.toggle('active', drawerEl === drawerSettings);
    btnSocial.classList.toggle('active', drawerEl === drawerSocial);
    btnShop.classList.toggle('active', drawerEl === drawerShop);
    btnStats.classList.toggle('active', drawerEl === drawerStats);
    if (drawerEl === drawerShop || drawerEl === drawerStats) {
      refreshStatsUI();
    }
    if (drawerEl === drawerSocial) {
      renderSocialUI();
      if (getSocialState().token) {
        refreshFriendsList();
      }
    }
    if (drawerEl === drawerMixer) {
      platform.getSpotifyStatus().then((st) => {
        if (st) updateSpotifyAuthUI(Boolean(st.loggedIn));
      });
    }
    if (drawerEl === drawerDev) {
      updateDevBackupStatus();
      platform.devAction('status').then((res) => {
        if (res && typeof res.hasBackup === 'boolean') {
          updateDevBackupStatus(res.hasBackup);
        }
      });
    }
  }
}

function closeDrawers() {
  const keepMixerAlive = currentMusicSource === 'embed' && Boolean(embedIframe.getAttribute('src'));
  drawerMixer.classList.toggle('hidden', !keepMixerAlive);
  drawerMixer.classList.toggle('keep-alive-hidden', keepMixerAlive);
  drawerSettings.classList.add('hidden');
  drawerShop.classList.add('hidden');
  drawerStats.classList.add('hidden');
  drawerSocial.classList.add('hidden');
  drawerDev.classList.add('hidden');
  drawerBackdrop.classList.add('hidden');
  document.body.classList.remove('drawer-open');
  btnMixer.classList.remove('active');
  btnSettings.classList.remove('active');
  btnSocial.classList.remove('active');
  btnShop.classList.remove('active');
  btnStats.classList.remove('active');
}

function applyReducedMotion(enabled, persist = true) {
  isReducedMotion = Boolean(enabled);
  scene3d.setReducedMotion(isReducedMotion);
  updateFpsBadge();
  if (persist) {
    platform.updateSettings({ reducedMotion: isReducedMotion });
  }
  renderCurrentFrame();
}

function applyAccessibility({ fontScale, highContrast } = {}, persist = false) {
  if (fontScale !== undefined) {
    currentFontScale = ['normal', 'large', 'xlarge'].includes(fontScale) ? fontScale : 'normal';
  }
  if (highContrast !== undefined) {
    isHighContrast = Boolean(highContrast);
  }
  document.body.classList.remove('font-large', 'font-xlarge');
  if (currentFontScale === 'large') document.body.classList.add('font-large');
  if (currentFontScale === 'xlarge') document.body.classList.add('font-xlarge');
  document.body.classList.toggle('high-contrast', isHighContrast);

  if (chkHighContrast) chkHighContrast.checked = isHighContrast;
  fontScaleButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fontScale === currentFontScale);
  });

  if (appState?.settings) {
    appState.settings.fontScale = currentFontScale;
    appState.settings.highContrast = isHighContrast;
  }
  if (persist) {
    platform.updateSettings({ fontScale: currentFontScale, highContrast: isHighContrast });
  }
}

function renderUpdateStatus(payload = lastUpdaterPayload, showPopup = false) {
  lastUpdaterPayload = { ...lastUpdaterPayload, ...(payload || {}) };
  const p = lastUpdaterPayload;
  const ver = p.currentVersion || '0.1.0';
  if (updateVersionBadge) updateVersionBadge.textContent = `v${ver}`;

  let text = t('updateStatusIdle', { version: ver });
  if (p.state === 'checking') {
    text = t('updateStatusChecking');
  } else if (p.state === 'up-to-date') {
    text = t('updateStatusUpToDate', { version: ver });
  } else if (p.state === 'available') {
    text = t('updateStatusAvailable', { version: p.availableVersion || ver });
    if (showPopup) showToast(text);
  } else if (p.state === 'downloading') {
    text = t('updateStatusDownloading', { progress: p.progress || 0 });
  } else if (p.state === 'downloaded') {
    text = t('updateStatusDownloaded', { version: p.availableVersion || ver });
    if (showPopup) showToast(text);
  } else if (p.state === 'dev-mode') {
    text = t('updateStatusDevMode');
  } else if (p.state === 'not-configured') {
    text = t('updateStatusNotConfigured');
  } else if (p.state === 'error') {
    text = `${t('updateStatusError')}${p.error ? ` (${p.error})` : ''}`;
  }

  if (updateStatusText) updateStatusText.textContent = text;
  if (btnUpdateCheck) btnUpdateCheck.disabled = p.state === 'checking' || p.state === 'downloading';
  if (btnUpdateDownload) btnUpdateDownload.classList.toggle('hidden', p.state !== 'available');
  if (btnUpdateInstall) btnUpdateInstall.classList.toggle('hidden', p.state !== 'downloaded');
}

function applyMusicSource(source, persist = true) {
  currentMusicSource = source === 'embed' ? 'embed' : 'local';
  musicSourceButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.musicSource === currentMusicSource);
  });
  musicLocalBox.classList.toggle('hidden', currentMusicSource === 'embed');
  musicEmbedBox.classList.toggle('hidden', currentMusicSource !== 'embed');
  const hasEmbed = Boolean(embedIframe.getAttribute('src'));
  audio.setLocalMusicMuted(currentMusicSource === 'embed' && hasEmbed);
  if (persist) {
    platform.updateSettings({ audio: { musicSource: currentMusicSource } });
  }
}

function loadEmbedUrl(rawUrl, persist = true, showFeedback = true) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    embedIframe.removeAttribute('src');
    embedFrameWrap.classList.add('hidden');
    embedStatusEl.textContent = t('embedHint');
    audio.setLocalMusicMuted(false);
    return false;
  }
  const parsed = parseMediaEmbedUrl(trimmed, window.location.origin);
  if (!parsed.ok) {
    const msg = parsed.error === 'non_embeddable_mix' ? t('embedMixError') : t('embedInvalidUrl');
    embedStatusEl.textContent = msg;
    if (showFeedback) showToast(msg);
    return false;
  }
  inputEmbedUrl.value = parsed.normalizedInput;
  embedIframe.src = parsed.embedUrl;
  embedFrameWrap.classList.remove('hidden');
  embedStatusEl.textContent = t('embedActiveLabel', { label: parsed.label });
  audio.setLocalMusicMuted(currentMusicSource === 'embed');
  if (persist) {
    platform.updateSettings({
      audio: {
        musicSource: 'embed',
        embedUrl: parsed.normalizedInput,
      },
    });
  }
  if (showFeedback) {
    showToast(t('embedLoadedToast', { label: parsed.label }));
  }
  return true;
}

function clearEmbedUrl(persist = true) {
  inputEmbedUrl.value = '';
  embedIframe.removeAttribute('src');
  embedFrameWrap.classList.add('hidden');
  embedStatusEl.textContent = t('embedHint');
  audio.setLocalMusicMuted(false);
  if (persist) {
    platform.updateSettings({ audio: { embedUrl: '' } });
  }
}

function syncEmbedVolume(vol = audio.musicVolume) {
  const v = Math.max(0, Math.min(1, Number(vol) || 0));
  const src = embedIframe?.getAttribute('src') || '';
  if (!src) return;
  if (src.startsWith('https://www.youtube.com/embed/') && embedIframe.contentWindow) {
    try {
      const pct = Math.round(v * 100);
      embedIframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), 'https://www.youtube.com');
      embedIframe.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: v <= 0.001 ? 'mute' : 'unMute', args: [] }),
        'https://www.youtube.com'
      );
      embedIframe.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: 'setVolume', args: [pct] }),
        'https://www.youtube.com'
      );
    } catch {
      // Fallback via Electron mainFrame executeJavaScript below
    }
  }
  platform.setEmbedVolume(v);
}

function updateSpotifyAuthUI(loggedIn = spotifyLoggedIn) {
  spotifyLoggedIn = Boolean(loggedIn);
  if (spotifyAuthStatusEl) {
    spotifyAuthStatusEl.textContent = t(spotifyLoggedIn ? 'spotifyStatusLoggedIn' : 'spotifyStatusLoggedOut');
  }
  if (btnSpotifyAuth) {
    btnSpotifyAuth.textContent = t(spotifyLoggedIn ? 'spotifyLogoutBtn' : 'spotifyLoginBtn');
    btnSpotifyAuth.classList.toggle('active', spotifyLoggedIn);
  }
}

function updateDevBackupStatus(hasBackup = devHasBackup) {
  devHasBackup = Boolean(hasBackup);
  if (!devBackupStatusEl) return;
  devBackupStatusEl.textContent = t('devBackupHint', {
    status: t(devHasBackup ? 'devBackupSaved' : 'devBackupNone'),
  });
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
  applyWeatherVisualsAndUI();
  updateDevBackupStatus();
  updateSpotifyAuthUI();
  renderUpdateStatus(lastUpdaterPayload, false);
  renderSocialUI();
  if (visitingProfile && visitBannerText) {
    visitBannerText.textContent = t('socialVisitingBanner', { name: visitingProfile.nickname });
  }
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
  chkReducedMotion.checked = Boolean(s.reducedMotion);
  applyReducedMotion(Boolean(s.reducedMotion), false);
  applyAccessibility({
    fontScale: s.fontScale || 'normal',
    highContrast: Boolean(s.highContrast),
  }, false);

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

  currentMusicSource = a.musicSource === 'embed' ? 'embed' : 'local';
  if (a.embedUrl) {
    loadEmbedUrl(a.embedUrl, false, false);
  } else {
    clearEmbedUrl(false);
  }
  applyMusicSource(currentMusicSource, false);

  applyLanguage(s.lang || 'pt-BR', false);
  if (state.inventory?.equipped && !visitingProfile) {
    scene3d.applyDecor(state.inventory.equipped);
  }
  inputCityQuery.value = s.weather?.city?.name || '';
  applyWeatherVisualsAndUI();
  scheduleWeatherRefresh();
  if (s.weather?.mode === 'auto' && s.weather?.city) {
    const stale = !s.weather.cached || (Date.now() - (s.weather.cached.fetchedAt || 0) > 15 * 60 * 1000);
    if (stale) refreshLiveWeather(false);
  }
  renderSocialUI();
  if (state.social?.token) {
    apiGetMe(state.social.apiUrl || DEFAULT_SOCIAL_API_URL, state.social.token).then((res) => {
      if (res.ok && res.data?.user) {
        updateSocialState({ user: res.data.user });
      } else if (res.status === 401) {
        updateSocialState({ token: '', user: null });
      }
    });
  }
}

function getSocialState() {
  return appState?.social || { apiUrl: DEFAULT_SOCIAL_API_URL, token: '', user: null };
}

async function updateSocialState(partial) {
  if (appState) {
    appState.social = { ...getSocialState(), ...partial };
  }
  const updated = await platform.updateSocial(partial);
  if (updated) {
    appState = updated;
  }
  renderSocialUI();
}

function buildLocalRoomSnapshot() {
  const s = appState?.settings || {};
  const w = getWeatherState();
  const cond = w.mode === 'auto' ? (w.cached?.condition || w.condition || 'clear') : (w.condition || 'clear');
  const season = w.seasonMode && w.seasonMode !== 'auto'
    ? w.seasonMode
    : resolveSeason(new Date(), w.city?.latitude ?? -23.5);
  return {
    equipped: appState?.inventory?.equipped || {},
    companions: appState?.companions || {},
    mood: s.mood || 'auto',
    weather: cond,
    season,
    totalFocusMinutes: appState?.economy?.totalFocusMinutes || 0,
  };
}

function mapSocialError(errCode) {
  const table = {
    invalid_credentials: 'socialErrInvalidCreds',
    email_in_use: 'socialErrEmailInUse',
    weak_password: 'socialErrWeakPass',
    invalid_email: 'socialErrInvalidEmail',
    invalid_nickname: 'socialErrInvalidNick',
    friend_not_found: 'socialErrFriendNotFound',
    cannot_add_self: 'socialErrSelfFriend',
    offline: 'socialErrOffline',
  };
  return t(table[errCode] || 'socialErrOffline');
}

function renderSocialUI() {
  if (!socialAuthView || !socialMainView) return;
  const sc = getSocialState();
  const loggedIn = Boolean(sc.token && sc.user);

  socialAuthView.classList.toggle('hidden', loggedIn);
  socialMainView.classList.toggle('hidden', !loggedIn);

  socialAuthTabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.socialAuthTab === socialAuthMode);
  });
  if (socialNickField) socialNickField.classList.toggle('hidden', socialAuthMode !== 'register');
  if (btnSocialSubmit) {
    btnSocialSubmit.textContent = t(socialAuthMode === 'register' ? 'socialRegisterBtn' : 'socialLoginBtn');
  }

  socialTabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.socialTab === socialActiveTab);
  });
  if (socialFriendsPanel) socialFriendsPanel.classList.toggle('hidden', socialActiveTab !== 'friends');
  if (socialRoomPanel) socialRoomPanel.classList.toggle('hidden', socialActiveTab !== 'room');

  if (loggedIn) {
    socialUserNameEl.textContent = sc.user.nickname || 'Toca';
    btnCopyFriendCode.textContent = sc.user.friendCode || 'TOCA-0000';
  }

  const inRoom = Boolean(roomClient.roomCode);
  if (socialRoomLobby) socialRoomLobby.classList.toggle('hidden', inRoom);
  if (socialRoomActive) socialRoomActive.classList.toggle('hidden', !inRoom);
  if (inRoom && btnCopyRoomCode) {
    btnCopyRoomCode.textContent = roomClient.roomCode;
  }
  renderFriendsList();
  renderRoomMembersAndChat();
}

function renderFriendsList() {
  if (!socialFriendsListEl) return;
  socialFriendsListEl.innerHTML = '';
  if (!cachedFriends.length) {
    const empty = document.createElement('div');
    empty.className = 'weather-status';
    empty.textContent = t('socialNoFriends');
    socialFriendsListEl.appendChild(empty);
    return;
  }
  for (const friend of cachedFriends) {
    const row = document.createElement('div');
    row.className = 'social-friend-row';
    const meta = document.createElement('div');
    meta.className = 'social-friend-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'social-friend-name';
    nameEl.textContent = friend.nickname;
    const codeEl = document.createElement('span');
    codeEl.className = 'social-friend-code';
    codeEl.textContent = `${friend.friendCode} · ${friend.room?.totalFocusMinutes || 0}m`;
    meta.append(nameEl, codeEl);

    const actions = document.createElement('div');
    actions.className = 'social-friend-actions';
    const visitBtn = document.createElement('button');
    visitBtn.className = 'seg-btn';
    visitBtn.textContent = t('socialVisitBtn');
    visitBtn.addEventListener('click', () => visitFriendByCode(friend.friendCode));

    const delBtn = document.createElement('button');
    delBtn.className = 'icon-btn danger';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', async () => {
      const sc = getSocialState();
      const res = await apiRemoveFriend(sc.apiUrl, sc.token, friend.id);
      if (res.ok) refreshFriendsList();
    });

    actions.append(visitBtn, delBtn);
    row.append(meta, actions);
    socialFriendsListEl.appendChild(row);
  }
}

async function refreshFriendsList() {
  const sc = getSocialState();
  if (!sc.token) return;
  const res = await apiGetFriends(sc.apiUrl, sc.token);
  if (res.ok && Array.isArray(res.data?.friends)) {
    cachedFriends = res.data.friends;
    renderFriendsList();
  }
}

async function syncCloudRoom(showFeedback = false) {
  const sc = getSocialState();
  if (!sc.token || !sc.user) return;
  const res = await apiSyncRoom(sc.apiUrl, sc.token, {
    nickname: sc.user.nickname,
    room: buildLocalRoomSnapshot(),
  });
  if (res.ok && showFeedback) {
    showToast(t('socialSyncedToast'));
  } else if (!res.ok && showFeedback) {
    showToast(mapSocialError(res.error));
  }
}

function enterFriendVisit(profile) {
  if (!profile || !profile.room) return;
  visitingProfile = profile;
  const r = profile.room;
  if (r.equipped) scene3d.applyDecor(r.equipped);
  if (r.companions) scene3d.setCompanions(r.companions);
  if (r.mood) scene3d.setMood(r.mood);
  if (r.weather) scene3d.setWeather(r.weather);
  if (r.season) scene3d.setSeason(r.season);
  if (visitBannerText) visitBannerText.textContent = t('socialVisitingBanner', { name: profile.nickname });
  if (visitBanner) visitBanner.classList.remove('hidden');
  closeDrawers();
  renderCurrentFrame();
}

function exitFriendVisit() {
  if (!visitingProfile) return;
  visitingProfile = null;
  if (visitBanner) visitBanner.classList.add('hidden');
  if (appState?.inventory?.equipped) {
    scene3d.applyDecor(appState.inventory.equipped);
  }
  refreshStatsUI();
  setMood(appState?.settings?.mood || 'auto', false);
  applyWeatherVisualsAndUI();
  renderCurrentFrame();
}

async function visitFriendByCode(code) {
  const sc = getSocialState();
  if (!sc.token) return;
  const res = await apiVisitFriend(sc.apiUrl, sc.token, code);
  if (res.ok && res.data?.profile) {
    enterFriendVisit(res.data.profile);
  } else {
    showToast(mapSocialError(res.error));
  }
}

function renderRoomPomoDisplay() {
  if (!roomPomoClockEl || !roomPomoPhaseEl) return;
  if (!roomPomoSnapshot) {
    roomPomoClockEl.textContent = '25:00';
    return;
  }
  const p = roomPomoSnapshot;
  const rem = p.running && p.targetEndMs > 0
    ? Math.max(0, Math.ceil((p.targetEndMs - (Date.now() + roomClockOffsetMs)) / 1000))
    : Math.max(0, Number(p.remainingSec) || 0);
  roomPomoClockEl.textContent = formatTime(rem);
  const isBreak = p.phase === 'shortBreak';
  roomPomoPhaseEl.textContent = t(isBreak ? 'phaseShortBreak' : 'phaseFocus');
  roomPomoPhaseEl.classList.toggle('is-break', isBreak);
  if (btnRoomStart) btnRoomStart.classList.toggle('hidden', Boolean(p.running));
  if (btnRoomPause) btnRoomPause.classList.toggle('hidden', !p.running);
}

function renderRoomMembersAndChat() {
  if (socialRoomMembersEl) {
    socialRoomMembersEl.textContent = t('socialRoomMembers', { count: Math.max(1, roomMembers.length) });
  }
  if (!socialChatLogEl) return;
  socialChatLogEl.innerHTML = '';
  for (const m of roomMessages) {
    const line = document.createElement('div');
    line.className = `social-chat-msg${m.kind === 'system' ? ' is-system' : ''}`;
    if (m.kind === 'system') {
      line.textContent = m.text;
    } else {
      const strong = document.createElement('strong');
      strong.textContent = `${m.nickname}: `;
      const span = document.createElement('span');
      span.textContent = m.text;
      line.append(strong, span);
    }
    socialChatLogEl.appendChild(line);
  }
  socialChatLogEl.scrollTop = socialChatLogEl.scrollHeight;
}

const roomClient = new StudyRoomClient({
  onRoomState: (msg) => {
    if (msg.pomo) {
      if (Number.isFinite(msg.pomo.serverNowMs)) {
        roomClockOffsetMs = msg.pomo.serverNowMs - Date.now();
      }
      roomPomoSnapshot = msg.pomo;
      renderRoomPomoDisplay();
      updatePomodoroUI(pomodoro.getState());
    }
    if (Array.isArray(msg.members)) roomMembers = msg.members;
    if (Array.isArray(msg.messages)) roomMessages = msg.messages;
    renderRoomMembersAndChat();
    if (msg.phaseCompleted) {
      if (appState?.settings?.notifySound !== false) {
        audio.playChime(msg.phaseCompleted !== 'focus');
      }
      showToast(t(msg.phaseCompleted === 'focus' ? 'notifSessionTitle' : 'notifBreakTitle'));
    }
  },
  onChat: (chatMsg) => {
    if (!chatMsg) return;
    roomMessages.push(chatMsg);
    if (roomMessages.length > 80) roomMessages = roomMessages.slice(-80);
    renderRoomMembersAndChat();
  },
  onPresence: (members) => {
    roomMembers = Array.isArray(members) ? members : [];
    renderRoomMembersAndChat();
  },
  onStatusChange: ({ state, roomCode }) => {
    renderSocialUI();
    if (state === 'connected') {
      showToast(t('socialRoomConnected', { code: roomCode }));
    } else if (state === 'disconnected') {
      clearInterval(roomTickTimer);
      roomTickTimer = null;
      roomPomoSnapshot = null;
      updatePomodoroUI(pomodoro.getState());
    }
  },
});

function joinStudyRoom(code) {
  const sc = getSocialState();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!sc.token || !cleanCode) return;
  socialActiveTab = 'room';
  roomMessages = [];
  roomMembers = [];
  roomPomoSnapshot = null;
  roomClient.connect({ apiUrl: sc.apiUrl, roomCode: cleanCode, token: sc.token });
  clearInterval(roomTickTimer);
  roomTickTimer = setInterval(renderRoomPomoDisplay, 500);
  renderSocialUI();
}

function leaveStudyRoom() {
  clearInterval(roomTickTimer);
  roomTickTimer = null;
  roomPomoSnapshot = null;
  roomMembers = [];
  roomMessages = [];
  roomClient.disconnect();
  updatePomodoroUI(pomodoro.getState());
  renderSocialUI();
  showToast(t('socialRoomDisconnected'));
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
btnSocial.addEventListener('click', () => openDrawer(drawerSocial));
btnShop.addEventListener('click', () => openDrawer(drawerShop));
btnStats.addEventListener('click', () => openDrawer(drawerStats));
btnReturnHome.addEventListener('click', exitFriendVisit);

socialAuthTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    socialAuthMode = btn.dataset.socialAuthTab === 'register' ? 'register' : 'login';
    if (socialAuthError) socialAuthError.classList.add('hidden');
    renderSocialUI();
  });
});

socialTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    socialActiveTab = btn.dataset.socialTab === 'room' ? 'room' : 'friends';
    renderSocialUI();
  });
});

btnSocialSubmit.addEventListener('click', async () => {
  const email = (inputSocialEmail.value || '').trim();
  const password = inputSocialPassword.value || '';
  const nickname = (inputSocialNickname.value || '').trim();
  const sc = getSocialState();
  if (socialAuthError) socialAuthError.classList.add('hidden');

  const res = socialAuthMode === 'register'
    ? await apiRegister(sc.apiUrl, { email, password, nickname, room: buildLocalRoomSnapshot() })
    : await apiLogin(sc.apiUrl, { email, password });

  if (!res.ok || !res.data?.token) {
    if (socialAuthError) {
      socialAuthError.textContent = mapSocialError(res.error);
      socialAuthError.classList.remove('hidden');
    }
    return;
  }
  inputSocialPassword.value = '';
  await updateSocialState({ token: res.data.token, user: res.data.user });
  await refreshFriendsList();
});

btnSocialLogout.addEventListener('click', async () => {
  if (roomClient.roomCode) leaveStudyRoom();
  exitFriendVisit();
  cachedFriends = [];
  await updateSocialState({ token: '', user: null });
});

btnCopyFriendCode.addEventListener('click', () => {
  const code = btnCopyFriendCode.textContent || '';
  if (code && navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
  showToast(t('socialCopyCodeToast', { code }));
});

btnCopyRoomCode.addEventListener('click', () => {
  const code = btnCopyRoomCode.textContent || '';
  if (code && navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
  showToast(t('socialCopyCodeToast', { code }));
});

btnAddFriend.addEventListener('click', async () => {
  const code = (inputFriendCode.value || '').trim().toUpperCase();
  if (!code) return;
  const sc = getSocialState();
  const res = await apiAddFriend(sc.apiUrl, sc.token, code);
  if (res.ok) {
    inputFriendCode.value = '';
    await refreshFriendsList();
  } else {
    showToast(mapSocialError(res.error));
  }
});

btnSyncRoom.addEventListener('click', () => syncCloudRoom(true));

btnCreateRoom.addEventListener('click', async () => {
  const sc = getSocialState();
  if (!sc.token) return;
  const res = await apiCreateRoom(sc.apiUrl, sc.token);
  if (res.ok && res.data?.code) {
    joinStudyRoom(res.data.code);
  } else {
    showToast(mapSocialError(res.error));
  }
});

btnJoinRoom.addEventListener('click', () => {
  const code = (inputRoomCode.value || '').trim().toUpperCase();
  if (code) {
    inputRoomCode.value = '';
    joinStudyRoom(code);
  }
});

btnLeaveRoom.addEventListener('click', leaveStudyRoom);
btnRoomStart.addEventListener('click', () => roomClient.sendStart());
btnRoomPause.addEventListener('click', () => roomClient.sendPause());
btnRoomReset.addEventListener('click', () => roomClient.sendReset());
btnRoomSkip.addEventListener('click', () => roomClient.sendSkip());

function sendRoomChatMessage() {
  const text = (inputSocialChat.value || '').trim();
  if (!text) return;
  if (roomClient.sendChat(text)) {
    inputSocialChat.value = '';
  }
}
btnSocialChatSend.addEventListener('click', sendRoomChatMessage);
inputSocialChat.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendRoomChatMessage();
});
btnWeatherBadge.addEventListener('click', () => openDrawer(drawerSettings));
btnOpenDev.addEventListener('click', () => openDrawer(drawerDev));
shopSlotButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeShopSlot = btn.dataset.slot || 'all';
    shopSlotButtons.forEach((b) => b.classList.toggle('active', b === btn));
    renderShopGrid();
  });
});
drawerBackdrop.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close-drawer]').forEach((btn) => {
  btn.addEventListener('click', closeDrawers);
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawers();
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    openDrawer(drawerDev);
  }
});

btnDevFastPomo.addEventListener('click', () => {
  closeDrawers();
  pomodoro.startQuickTest(5);
  showToast(t('devToastFastPomo'));
});

btnDevIdleWalk.addEventListener('click', () => {
  if (!scene3d.triggerIdleWalk()) {
    showToast(t('devToastFocusBlock'));
    return;
  }
  closeDrawers();
});

devActionButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const action = btn.dataset.devAction;
    const res = await platform.devAction(action);
    if (!res) return;
    if (typeof res.hasBackup === 'boolean') {
      updateDevBackupStatus(res.hasBackup);
    }
    if (action === 'backup') {
      showToast(t('devToastBackup'));
      return;
    }
    if (action === 'restore') {
      if (res.restored && res.state) {
        hydrateFromState(res.state);
        showToast(t('devToastRestored'));
      } else {
        showToast(t('devToastNoBackup'));
      }
      return;
    }
    if (!res.state) return;
    if (action === 'reset_state') {
      hydrateFromState(res.state);
      showToast(t('devToastReset'));
      return;
    }
    appState = res.state;
    refreshStatsUI();
    if (appState.inventory?.equipped) {
      scene3d.applyDecor(appState.inventory.equipped);
    }
    renderCurrentFrame();
    if (res.dogUnlocked) {
      showToast(t('dogUnlockedToast'));
    } else if (res.leveledUp) {
      const names = appState.settings.lang === 'en' ? 'Companions' : 'Companheiros';
      showToast(t('toastLevelUp', { companions: names }));
    } else {
      showToast(t('devToastDone'));
    }
  });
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

musicSourceButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyMusicSource(btn.dataset.musicSource, true);
  });
});

btnEmbedLoad.addEventListener('click', () => {
  applyMusicSource('embed', false);
  loadEmbedUrl(inputEmbedUrl.value, true, true);
});
inputEmbedUrl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    applyMusicSource('embed', false);
    loadEmbedUrl(inputEmbedUrl.value, true, true);
  }
});
btnEmbedClear.addEventListener('click', () => {
  clearEmbedUrl(true);
  showToast(t('embedClearedToast'));
});

btnSpotifyAuth.addEventListener('click', async () => {
  if (spotifyLoggedIn) {
    const res = await platform.logoutSpotify();
    updateSpotifyAuthUI(Boolean(res?.loggedIn));
    showToast(t('spotifyLogoutToast'));
    if (embedIframe.src && embedIframe.src.includes('open.spotify.com')) {
      embedIframe.src = embedIframe.src;
    }
    return;
  }
  const res = await platform.loginSpotify();
  updateSpotifyAuthUI(Boolean(res?.loggedIn));
  if (res?.loggedIn) {
    showToast(t('spotifyLoginSuccessToast'));
    if (embedIframe.src && embedIframe.src.includes('open.spotify.com')) {
      embedIframe.src = embedIframe.src;
    }
  }
});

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

embedIframe.addEventListener('load', () => {
  syncEmbedVolume(audio.musicVolume);
  setTimeout(() => syncEmbedVolume(audio.musicVolume), 900);
});

sliderMusic.addEventListener('input', () => {
  const v = Number(sliderMusic.value) / 100;
  audio.setMusicVolume(v);
  syncEmbedVolume(v);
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
chkReducedMotion.addEventListener('change', () => {
  applyReducedMotion(chkReducedMotion.checked, true);
});
chkHighContrast.addEventListener('change', () => {
  applyAccessibility({ highContrast: chkHighContrast.checked }, true);
});
fontScaleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyAccessibility({ fontScale: btn.dataset.fontScale || 'normal' }, true);
  });
});

btnUpdateCheck.addEventListener('click', async () => {
  const st = await platform.checkForUpdates();
  if (st) renderUpdateStatus(st, true);
});
btnUpdateDownload.addEventListener('click', async () => {
  const st = await platform.downloadUpdate();
  if (st) renderUpdateStatus(st, true);
});
btnUpdateInstall.addEventListener('click', () => {
  platform.installUpdate();
});

btnExportSave.addEventListener('click', async () => {
  const res = await platform.exportSave();
  if (res?.ok) {
    showToast(t('exportSuccessToast'));
  }
});

btnImportSave.addEventListener('click', async () => {
  const res = await platform.importSave();
  if (res?.ok && res.state) {
    hydrateFromState(res.state);
    showToast(t('importSuccessToast'));
  } else if (res && !res.canceled) {
    showToast(t('importErrorToast'));
  }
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

weatherModeButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mode = btn.dataset.weatherMode === 'auto' ? 'auto' : 'manual';
    await updateWeatherSettings({ mode });
    applyWeatherVisualsAndUI();
    scheduleWeatherRefresh();
    if (mode === 'auto' && getWeatherState().city) {
      refreshLiveWeather(true);
    }
  });
});

weatherCondButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const condition = btn.dataset.weatherCond || 'clear';
    await updateWeatherSettings({ condition });
    applyWeatherVisualsAndUI();
  });
});

seasonModeButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const seasonMode = btn.dataset.seasonMode || 'auto';
    await updateWeatherSettings({ seasonMode });
    applyWeatherVisualsAndUI();
  });
});

btnCitySearch.addEventListener('click', runCitySearch);
inputCityQuery.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runCitySearch();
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
platform.onUpdateStatus((payload) => renderUpdateStatus(payload, true));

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

  const [loaded, catalog, appInfo, spotifyStatus, updaterStatus] = await Promise.all([
    platform.loadState(),
    platform.getShopCatalog(),
    platform.getAppInfo(),
    platform.getSpotifyStatus(),
    platform.getUpdateStatus(),
  ]);
  shopCatalog = Array.isArray(catalog) ? catalog : [];
  if (appInfo?.isPackaged && btnOpenDev) {
    btnOpenDev.classList.add('hidden');
  }

  if (loaded) {
    hydrateFromState(loaded);
  } else {
    initI18n('pt-BR');
    applyTranslations(document);
    updateAudioLabels();
    updatePomodoroUI(pomodoro.getState(), true);
    applyWeatherVisualsAndUI();
  }
  updateSpotifyAuthUI(Boolean(spotifyStatus?.loggedIn));
  if (updaterStatus) renderUpdateStatus(updaterStatus, false);
  updateFpsBadge();
  renderCurrentFrame();
  startLoop();
  platform.notifyCaptureReady();
}

boot();
