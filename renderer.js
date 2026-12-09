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
  apiUpdatePresence,
  apiAcceptTerms,
  apiGetFriends,
  apiGetFriendRequests,
  apiAcceptFriendRequest,
  apiDeleteFriendRequest,
  apiAddFriend,
  apiRemoveFriend,
  apiVisitFriend,
  apiCreateRoom,
  apiGetRoom,
  apiGetRoomTicket,
  apiDeleteMe,
  apiForgotPassword,
  apiResetPassword,
  apiReportChat,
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
  setDockOpen: async (open) => {
    applyDockOpenUI(open);
    return Boolean(open);
  },
  resizeDock: () => {},
  getBounds: async () => ({ x: 0, y: 0, width: 640, height: 360 }),
  dragMove: () => {},
  togglePin: async () => true,
  hideToTray: () => {},
  quit: () => {},
  loadState: async () => null,
  updateSettings: async () => null,
  setCurrentTask: async () => null,
  setNotes: async () => null,
  flushNotesSync: () => true,
  updateSocial: async () => null,
  recordSession: async () => ({ credited: false }),
  getShopCatalog: async () => [],
  buyItem: async () => ({ ok: false }),
  equipItem: async () => ({ ok: false }),
  devAction: async () => ({ ok: false }),
  getAppInfo: async () => ({ isPackaged: false, version: '0.1.0' }),
  openExternal: async (url) => {
    if (typeof window !== 'undefined' && url) window.open(url, '_blank', 'noopener');
    return { ok: true };
  },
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
  schedulePomoDue: () => {},
  onPomoDue: () => () => {},
  onVisibilityChange: () => () => {},
  onModeChange: () => () => {},
  onDockChange: () => () => {},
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
const sceneLabelsEl = document.getElementById('scene-labels');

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
const btnMiniDockToggle = document.getElementById('mini-dock-toggle');

// Drawers
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerMixer = document.getElementById('drawer-mixer');
const drawerSettings = document.getElementById('drawer-settings');
const drawerShop = document.getElementById('drawer-shop');
const drawerStats = document.getElementById('drawer-stats');
const drawerSocial = document.getElementById('drawer-social');
const drawerTutorial = document.getElementById('drawer-tutorial');
const drawerDev = document.getElementById('drawer-dev');
const socialAuthView = document.getElementById('social-auth-view');
const socialMainView = document.getElementById('social-main-view');
const socialAuthTabButtons = Array.from(document.querySelectorAll('[data-social-auth-tab]'));
const socialNickField = document.getElementById('social-nick-field');
const inputSocialNickname = document.getElementById('input-social-nickname');
const inputSocialEmail = document.getElementById('input-social-email');
const inputSocialPassword = document.getElementById('input-social-password');
const socialTermsField = document.getElementById('social-terms-field');
const chkSocialTerms = document.getElementById('chk-social-terms');
const btnSocialSubmit = document.getElementById('btn-social-submit');
const btnSocialForgot = document.getElementById('btn-social-forgot');
const socialAuthError = document.getElementById('social-auth-error');
const linkPrivacy = document.getElementById('link-privacy');
const linkTerms = document.getElementById('link-terms');
const socialResetView = document.getElementById('social-reset-view');
const inputResetEmail = document.getElementById('input-reset-email');
const btnResetSendCode = document.getElementById('btn-reset-send-code');
const inputResetCode = document.getElementById('input-reset-code');
const inputResetPassword = document.getElementById('input-reset-password');
const btnResetConfirm = document.getElementById('btn-reset-confirm');
const btnResetBack = document.getElementById('btn-reset-back');
const socialResetStatus = document.getElementById('social-reset-status');
const socialUserNameEl = document.getElementById('social-user-name');
const btnCopyFriendCode = document.getElementById('btn-copy-friend-code');
const btnSocialLogout = document.getElementById('btn-social-logout');
const socialLegacyTermsBanner = document.getElementById('social-legacy-terms-banner');
const chkLegacyTerms = document.getElementById('chk-legacy-terms');
const btnLegacyTermsAccept = document.getElementById('btn-legacy-terms-accept');
const socialTabButtons = Array.from(document.querySelectorAll('[data-social-tab]'));
const socialFriendsPanel = document.getElementById('social-friends-panel');
const socialRoomPanel = document.getElementById('social-room-panel');
const inputFriendCode = document.getElementById('input-friend-code');
const btnAddFriend = document.getElementById('btn-add-friend');
const btnSyncRoom = document.getElementById('btn-sync-room');
const socialRequestsBoxEl = document.getElementById('social-requests-box');
const socialFriendsListEl = document.getElementById('social-friends-list');
const socialBlockedBoxEl = document.getElementById('social-blocked-box');
const socialRoomLobby = document.getElementById('social-room-lobby');
const socialRoomActive = document.getElementById('social-room-active');
const btnCreateRoom = document.getElementById('btn-create-room');
const inputRoomCode = document.getElementById('input-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
const socialRoomMembersEl = document.getElementById('social-room-members');
const socialRoomMemberChipsEl = document.getElementById('social-room-member-chips');
const btnLeaveRoom = document.getElementById('btn-leave-room');
const roomPomoPhaseEl = document.getElementById('room-pomo-phase');
const roomPomoClockEl = document.getElementById('room-pomo-clock');
const btnRoomStart = document.getElementById('btn-room-start');
const btnRoomPause = document.getElementById('btn-room-pause');
const btnRoomReset = document.getElementById('btn-room-reset');
const btnRoomSkip = document.getElementById('btn-room-skip');
const chkRoomQuietFocus = document.getElementById('chk-room-quiet-focus');
const socialChatLogEl = document.getElementById('social-chat-log');
const socialReportBar = document.getElementById('social-report-bar');
const socialReportTargetEl = document.getElementById('social-report-target');
const selectReportReason = document.getElementById('select-report-reason');
const btnReportSend = document.getElementById('btn-report-send');
const btnReportCancel = document.getElementById('btn-report-cancel');
const socialChatInputRow = document.getElementById('social-chat-input-row');
const inputSocialChat = document.getElementById('input-social-chat');
const btnSocialChatSend = document.getElementById('btn-social-chat-send');
const btnSocialDeleteToggle = document.getElementById('btn-social-delete-toggle');
const socialDeleteBox = document.getElementById('social-delete-box');
const inputSocialDeletePass = document.getElementById('input-social-delete-pass');
const btnSocialDeleteConfirm = document.getElementById('btn-social-delete-confirm');
const btnSocialDeleteCancel = document.getElementById('btn-social-delete-cancel');
const btnCopyDiag = document.getElementById('btn-copy-diag');
const btnOpenTutorial = document.getElementById('btn-open-tutorial');
const btnReplayOnboarding = document.getElementById('btn-replay-onboarding');
const btnToggleDock = document.getElementById('btn-toggle-dock');
const dockUnreadDot = document.getElementById('dock-unread-dot');
const bottomDock = document.getElementById('bottom-dock');
const dockTabButtons = Array.from(document.querySelectorAll('[data-dock-tab]'));
const btnDockTabChat = document.getElementById('btn-dock-tab-chat');
const btnDockTabSplit = document.getElementById('btn-dock-tab-split');
const dockChatCountEl = document.getElementById('dock-chat-count');
const btnDockAddTodo = document.getElementById('btn-dock-add-todo');
const btnDockCopy = document.getElementById('btn-dock-copy');
const dockSavedBadge = document.getElementById('dock-saved-badge');
const btnDockCollapse = document.getElementById('btn-dock-collapse');
const dockBodyEl = document.getElementById('dock-body');
const dockNotesPane = document.getElementById('dock-notes-pane');
const dockChatPane = document.getElementById('dock-chat-pane');
const dockNotesInput = document.getElementById('dock-notes-input');
const dockChatEmpty = document.getElementById('dock-chat-empty');
const dockChatLive = document.getElementById('dock-chat-live');
const dockChatLogEl = document.getElementById('dock-chat-log');
const inputDockChat = document.getElementById('input-dock-chat');
const btnDockChatSend = document.getElementById('btn-dock-chat-send');
const btnDockOpenSocial = document.getElementById('btn-dock-open-social');
const dockResizeHandle = document.getElementById('dock-resize-handle');
const moodPickerEl = document.getElementById('mood-picker');
const btnMoodToggle = document.getElementById('btn-mood-toggle');
const moodToggleEmoji = document.getElementById('mood-toggle-emoji');
const moodToggleLabel = document.getElementById('mood-toggle-label');
const moodPopover = document.getElementById('mood-popover');
const btnOpenDev = document.getElementById('btn-open-dev');
const onboardingOverlay = document.getElementById('onboarding-overlay');
const btnOnboardSkip = document.getElementById('btn-onboard-skip');
const onboardSteps = [1, 2, 3].map((n) => document.getElementById(`onboard-step-${n}`));
const onboardDots = Array.from(document.querySelectorAll('[data-onboard-dot]'));
const btnOnboardNext1 = document.getElementById('btn-onboard-next-1');
const btnOnboardBack2 = document.getElementById('btn-onboard-back-2');
const btnOnboardNext2 = document.getElementById('btn-onboard-next-2');
const btnOnboardBack3 = document.getElementById('btn-onboard-back-3');
const btnOnboardFinish = document.getElementById('btn-onboard-finish');
const onboardPresetButtons = Array.from(document.querySelectorAll('[data-onboard-preset]'));
const chkOnboardAutostart = document.getElementById('chk-onboard-autostart');
const onboardMilestoneTextEl = document.getElementById('onboard-milestone-text');
const onboardMilestoneBarEl = document.getElementById('onboard-milestone-bar');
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
let cachedRequests = { incoming: [], outgoing: [] };
let roomPomoSnapshot = null;
let roomClockOffsetMs = 0;
let roomTickTimer = null;
let roomMembers = [];
let roomMessages = [];
let roomHostMeta = null;
let roomHostProfile = null;
let presenceHeartbeatTimer = null;
let lastSentFocusState = null;
let pendingReportMsg = null;
let resetViewOpen = false;
let onboardingStep = 1;
let isDockOpen = false;
let activeDockTab = 'notes';
let dockUnreadCount = 0;
let visitRefreshTimer = null;
const sceneLabelNodes = new Map();
let isOrbiting = false;
let isWindowVisible = true;
let frameIndex = 0;
let lastFrameTime = 0;
let rafId = null;
let toastTimer = null;
let weatherRefreshTimer = null;
let devHasBackup = false;
let isPackagedApp = false;
let currentAppVersion = '0.1.0';
const diagnosticErrors = [];
const WEATHER_REFRESH_MS = 30 * 60 * 1000;

function recordDiagnosticError(kind, detail) {
  diagnosticErrors.push({
    ts: new Date().toISOString(),
    kind,
    detail: String(detail || '').slice(0, 300),
  });
  if (diagnosticErrors.length > 20) {
    diagnosticErrors.shift();
  }
}

window.addEventListener('error', (ev) => {
  recordDiagnosticError('error', ev?.message || ev?.error?.message || 'Unknown error');
});
window.addEventListener('unhandledrejection', (ev) => {
  recordDiagnosticError('unhandledrejection', ev?.reason?.message || ev?.reason || 'Unhandled rejection');
});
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

  if (!isViewingOtherUserRoom()) {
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
  const summary = computeStatsSummary(appState.sessions || [], today, {
    restDays: appState.settings?.restDays || [],
    vacationRanges: appState.settings?.vacationRanges || [],
  });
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
  if (!isViewingOtherUserRoom()) {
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
          if (!isViewingOtherUserRoom()) scene3d.applyDecor(appState.inventory.equipped);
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
          if (!isViewingOtherUserRoom()) scene3d.applyDecor(appState.inventory.equipped);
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
  if (roomClient.roomCode) {
    scene3d.setFocusActive(groupFocusing, immediatePose);
  } else if (!visitingProfile) {
    scene3d.setFocusActive(pomoState.isFocusing, immediatePose);
  }

  const sc = getSocialState();
  if (sc.token) {
    const focusingNow = isUserCurrentlyFocusing();
    if (lastSentFocusState !== null && focusingNow !== lastSentFocusState) {
      sendPresenceHeartbeat(true);
    }
  }
}

const pomodoro = new PomodoroTimer({
  callbacks: {
    onTick: (st) => updatePomodoroUI(st),
    onStateChange: (st) => {
      updatePomodoroUI(st);
      platform.schedulePomoDue(st.running ? st.targetEndMs : 0);
    },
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
      if (res?.firstHourUnlocked) {
        showToast(t('milestoneFirstHourToast'));
      } else if (res?.dogUnlocked) {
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
      if (res?.firstHourUnlocked) {
        if (appState?.settings?.notifySound !== false) audio.playChime(false);
        showToast(t('milestoneFirstHourToast'));
      } else if (res?.credited) {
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

const MOOD_META = {
  auto: { emoji: '🕒', key: 'moodAuto' },
  morning: { emoji: '☀️', key: 'moodMorning' },
  sunset: { emoji: '🌅', key: 'moodSunset' },
  night: { emoji: '🌙', key: 'moodNight' },
  rainy: { emoji: '🌧️', key: 'moodRainy' },
};

function updatePinUI(pinned) {
  const on = Boolean(pinned);
  if (!btnPin) return;
  btnPin.classList.toggle('active', on);
  btnPin.setAttribute('aria-pressed', on ? 'true' : 'false');
  btnPin.title = t(on ? 'pinTitleActive' : 'pinTitleInactive');
}

function setMood(mood, persist = true) {
  const cleanMood = MOOD_META[mood] ? mood : 'auto';
  if (!isViewingOtherUserRoom()) {
    scene3d.setMood(cleanMood);
  }
  moodButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === cleanMood);
  });
  const meta = MOOD_META[cleanMood];
  if (moodToggleEmoji) moodToggleEmoji.textContent = meta.emoji;
  if (moodToggleLabel) moodToggleLabel.textContent = t(meta.key);
  if (moodPopover) moodPopover.classList.add('hidden');
  if (btnMoodToggle) btnMoodToggle.setAttribute('aria-expanded', 'false');
  if (persist) {
    platform.updateSettings({ mood: cleanMood });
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
  if (drawerTutorial) drawerTutorial.classList.add('hidden');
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
  } else if (p.state === 'portable') {
    text = t('updatePortableHint', { version: ver });
  } else if (p.state === 'dev-mode') {
    text = t('updateStatusDevMode');
  } else if (p.state === 'not-configured') {
    text = t('updateStatusNotConfigured');
  } else if (p.state === 'error') {
    text = `${t('updateStatusError')}${p.error ? ` (${p.error})` : ''}`;
  }

  if (updateStatusText) updateStatusText.textContent = text;
  if (btnUpdateCheck) btnUpdateCheck.disabled = p.state === 'checking' || p.state === 'downloading' || p.state === 'portable';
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
  updateSocialBannerUI();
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
  updatePinUI(Boolean(s.pinned));
  if (dockNotesInput) dockNotesInput.value = state.notes || '';
  activeDockTab = ['notes', 'chat', 'split'].includes(s.dockTab) ? s.dockTab : 'notes';
  applyDockOpenUI(Boolean(s.dockOpen));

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
  if (state.inventory?.equipped && !isViewingOtherUserRoom()) {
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
        startPresenceHeartbeat();
      } else {
        const revokeKey = getRevokedSessionReasonKey(res);
        if (revokeKey) {
          handleRevokedSession(revokeKey);
        }
      }
    });
  } else {
    stopPresenceHeartbeat();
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

function isViewingOtherUserRoom() {
  if (visitingProfile) return true;
  if (roomClient.roomCode) {
    const myId = getSocialState().user?.id || '';
    if (!roomHostProfile) return true;
    if (roomHostProfile.id !== myId) return true;
  }
  return false;
}

function isUserCurrentlyFocusing() {
  const localFocusing = Boolean(pomodoro?.getState?.().isFocusing);
  const groupFocusing = Boolean(roomClient.roomCode && roomPomoSnapshot && roomPomoSnapshot.running && roomPomoSnapshot.phase === 'focus');
  return localFocusing || groupFocusing;
}

async function sendPresenceHeartbeat(online = true) {
  const sc = getSocialState();
  if (!sc.token) return;
  const focusing = online ? isUserCurrentlyFocusing() : false;
  lastSentFocusState = online ? focusing : null;
  await apiUpdatePresence(sc.apiUrl, sc.token, { isFocusing: focusing, online });
}

function startPresenceHeartbeat() {
  stopPresenceHeartbeat();
  const sc = getSocialState();
  if (!sc.token) return;
  sendPresenceHeartbeat(true);
  presenceHeartbeatTimer = setInterval(() => {
    sendPresenceHeartbeat(true);
  }, 60_000);
}

function stopPresenceHeartbeat() {
  clearInterval(presenceHeartbeatTimer);
  presenceHeartbeatTimer = null;
  lastSentFocusState = null;
}

function mapSocialError(errCode) {
  const table = {
    invalid_credentials: 'socialErrInvalidCreds',
    email_in_use: 'socialErrEmailInUse',
    weak_password: 'socialErrWeakPass',
    invalid_email: 'socialErrInvalidEmail',
    invalid_nickname: 'socialErrInvalidNick',
    friend_not_found: 'socialErrFriendNotFound',
    room_not_found: 'socialErrRoomNotFound',
    not_friends: 'socialErrNotFriends',
    rate_limited: 'socialErrRateLimited',
    cannot_add_self: 'socialErrSelfFriend',
    invalid_reset_code: 'socialErrInvalidResetCode',
    terms_required: 'socialErrTermsRequired',
    room_full: 'socialRoomFull',
    account_suspended: 'socialAccountSuspended',
    offline: 'socialErrOffline',
  };
  return t(table[errCode] || 'socialErrOffline');
}

function getRevokedSessionReasonKey(res) {
  if (!res || res.ok) return null;
  if (res.error === 'account_suspended') return 'socialAccountSuspended';
  if (res.status === 401 || res.error === 'unauthorized') return 'socialSessionRevoked';
  return null;
}

let isHandlingRevokedSession = false;

async function handleRevokedSession(reasonKey = 'socialSessionRevoked') {
  if (isHandlingRevokedSession) return;
  isHandlingRevokedSession = true;
  try {
    if (roomClient.roomCode) {
      leaveStudyRoom({ silent: true });
    }
    if (visitingProfile) {
      exitFriendVisit();
    }
    stopPresenceHeartbeat();
    cachedFriends = [];
    cachedRequests = { incoming: [], outgoing: [] };
    resetViewOpen = false;
    if (inputSocialPassword) inputSocialPassword.value = '';
    await updateSocialState({ token: '', user: null });
    if (socialAuthError) {
      socialAuthError.textContent = t(reasonKey);
      socialAuthError.classList.remove('hidden');
    }
    renderSocialUI();
    if (drawerSocial && drawerSocial.classList.contains('hidden')) {
      openDrawer(drawerSocial);
    }
    showToast(t(reasonKey));
  } finally {
    isHandlingRevokedSession = false;
  }
}

function renderSocialUI() {
  if (!socialAuthView || !socialMainView) return;
  const sc = getSocialState();
  const loggedIn = Boolean(sc.token && sc.user);

  socialAuthView.classList.toggle('hidden', loggedIn || resetViewOpen);
  if (socialResetView) {
    socialResetView.classList.toggle('hidden', loggedIn || !resetViewOpen);
  }
  socialMainView.classList.toggle('hidden', !loggedIn);

  socialAuthTabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.socialAuthTab === socialAuthMode);
  });
  if (socialNickField) socialNickField.classList.toggle('hidden', socialAuthMode !== 'register');
  if (socialTermsField) socialTermsField.classList.toggle('hidden', socialAuthMode !== 'register');
  if (btnSocialForgot) btnSocialForgot.classList.toggle('hidden', socialAuthMode !== 'login');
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
  if (socialLegacyTermsBanner) {
    const needsLegacyTerms = Boolean(
      loggedIn &&
      sc.user &&
      (
        sc.user.termsAccepted === false ||
        (sc.user.requiredTermsVersion && sc.user.termsVersion !== sc.user.requiredTermsVersion)
      )
    );
    socialLegacyTermsBanner.classList.toggle('hidden', !needsLegacyTerms);
  }

  const inRoom = Boolean(roomClient.roomCode);
  if (socialRoomLobby) socialRoomLobby.classList.toggle('hidden', inRoom);
  if (socialRoomActive) socialRoomActive.classList.toggle('hidden', !inRoom);
  if (inRoom && btnCopyRoomCode) {
    btnCopyRoomCode.textContent = roomClient.roomCode;
  }
  renderFriendRequests();
  renderFriendsList();
  renderBlockedUsers();
  renderRoomMembersAndChat();
}

function getBlockedUserIds() {
  const list = Array.isArray(appState?.settings?.blockedUsers) ? appState.settings.blockedUsers : [];
  return new Set(list.map((b) => b.userId));
}

function renderBlockedUsers() {
  if (!socialBlockedBoxEl) return;
  const list = Array.isArray(appState?.settings?.blockedUsers) ? appState.settings.blockedUsers : [];
  socialBlockedBoxEl.innerHTML = '';
  if (!list.length) {
    socialBlockedBoxEl.classList.add('hidden');
    return;
  }
  socialBlockedBoxEl.classList.remove('hidden');

  const title = document.createElement('div');
  title.className = 'section-label';
  title.textContent = t('socialBlockedTitle');
  socialBlockedBoxEl.appendChild(title);

  for (const item of list) {
    const row = document.createElement('div');
    row.className = 'social-friend-row';
    const meta = document.createElement('span');
    meta.className = 'social-friend-name';
    meta.textContent = item.nickname || item.userId;
    const unblockBtn = document.createElement('button');
    unblockBtn.className = 'seg-btn';
    unblockBtn.textContent = t('socialUnblockBtn');
    unblockBtn.addEventListener('click', async () => {
      const next = (appState?.settings?.blockedUsers || []).filter((b) => b.userId !== item.userId);
      const updated = await platform.updateSettings({ blockedUsers: next });
      if (updated) appState = updated;
      renderBlockedUsers();
      renderRoomMembersAndChat();
      showToast(t('socialUnblockToast', { name: item.nickname || item.userId }));
    });
    row.append(meta, unblockBtn);
    socialBlockedBoxEl.appendChild(row);
  }
}

function renderFriendRequests() {
  if (!socialRequestsBoxEl) return;
  const incoming = Array.isArray(cachedRequests?.incoming) ? cachedRequests.incoming : [];
  const outgoing = Array.isArray(cachedRequests?.outgoing) ? cachedRequests.outgoing : [];
  socialRequestsBoxEl.innerHTML = '';

  if (!incoming.length && !outgoing.length) {
    socialRequestsBoxEl.classList.add('hidden');
    return;
  }
  socialRequestsBoxEl.classList.remove('hidden');

  const title = document.createElement('div');
  title.className = 'section-label';
  title.textContent = t('socialPendingRequestsTitle');
  socialRequestsBoxEl.appendChild(title);

  for (const req of incoming) {
    const row = document.createElement('div');
    row.className = 'social-friend-row';
    const meta = document.createElement('div');
    meta.className = 'social-friend-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'social-friend-name';
    nameEl.textContent = req.nickname;
    const tagEl = document.createElement('span');
    tagEl.className = 'social-request-tag';
    tagEl.textContent = `${req.friendCode} · ${t('socialIncomingTag')}`;
    meta.append(nameEl, tagEl);

    const actions = document.createElement('div');
    actions.className = 'social-friend-actions';
    const acceptBtn = document.createElement('button');
    acceptBtn.className = 'seg-btn active';
    acceptBtn.textContent = t('socialAcceptBtn');
    acceptBtn.addEventListener('click', async () => {
      const sc = getSocialState();
      const res = await apiAcceptFriendRequest(sc.apiUrl, sc.token, req.id);
      if (res.ok) {
        showToast(t('socialFriendRequestAccepted', { name: req.nickname }));
        await refreshFriendsList();
      } else {
        showToast(mapSocialError(res.error));
      }
    });

    const declineBtn = document.createElement('button');
    declineBtn.className = 'icon-btn danger';
    declineBtn.title = t('socialDeclineBtn');
    declineBtn.textContent = '×';
    declineBtn.addEventListener('click', async () => {
      const sc = getSocialState();
      const res = await apiDeleteFriendRequest(sc.apiUrl, sc.token, req.id);
      if (res.ok) await refreshFriendsList();
    });

    actions.append(acceptBtn, declineBtn);
    row.append(meta, actions);
    socialRequestsBoxEl.appendChild(row);
  }

  for (const req of outgoing) {
    const row = document.createElement('div');
    row.className = 'social-friend-row';
    const meta = document.createElement('div');
    meta.className = 'social-friend-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'social-friend-name';
    nameEl.textContent = req.nickname;
    const tagEl = document.createElement('span');
    tagEl.className = 'social-request-tag';
    tagEl.textContent = `${req.friendCode} · ${t('socialOutgoingTag')}`;
    meta.append(nameEl, tagEl);

    const actions = document.createElement('div');
    actions.className = 'social-friend-actions';
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'seg-btn';
    cancelBtn.textContent = t('socialCancelBtn');
    cancelBtn.addEventListener('click', async () => {
      const sc = getSocialState();
      const res = await apiDeleteFriendRequest(sc.apiUrl, sc.token, req.id);
      if (res.ok) await refreshFriendsList();
    });
    actions.append(cancelBtn);
    row.append(meta, actions);
    socialRequestsBoxEl.appendChild(row);
  }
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
    const dot = document.createElement('span');
    dot.className = `social-online-dot${friend.isOnline ? ' is-online' : ''}`;
    nameEl.append(dot, document.createTextNode(friend.nickname));
    const codeEl = document.createElement('span');
    codeEl.className = 'social-friend-code';
    const statusSuffix = friend.isOnline
      ? ` · ${t(friend.isFocusing ? 'socialFocusing' : 'socialOnline')}`
      : '';
    codeEl.textContent = `${friend.friendCode} · ${friend.room?.totalFocusMinutes || 0}m${statusSuffix}`;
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
  const [friendsRes, reqsRes] = await Promise.all([
    apiGetFriends(sc.apiUrl, sc.token),
    apiGetFriendRequests(sc.apiUrl, sc.token),
  ]);
  const revokeKey = getRevokedSessionReasonKey(friendsRes) || getRevokedSessionReasonKey(reqsRes);
  if (revokeKey) {
    await handleRevokedSession(revokeKey);
    return;
  }
  if (friendsRes.ok && Array.isArray(friendsRes.data?.friends)) {
    cachedFriends = friendsRes.data.friends;
  }
  if (reqsRes.ok && reqsRes.data) {
    cachedRequests = {
      incoming: Array.isArray(reqsRes.data.incoming) ? reqsRes.data.incoming : [],
      outgoing: Array.isArray(reqsRes.data.outgoing) ? reqsRes.data.outgoing : [],
    };
  }
  renderFriendRequests();
  renderFriendsList();
}

async function syncCloudRoom(showFeedback = false) {
  const sc = getSocialState();
  if (!sc.token || !sc.user) return;
  const res = await apiSyncRoom(sc.apiUrl, sc.token, {
    nickname: sc.user.nickname,
    room: buildLocalRoomSnapshot(),
  });
  const revokeKey = getRevokedSessionReasonKey(res);
  if (revokeKey) {
    await handleRevokedSession(revokeKey);
    return;
  }
  if (res.ok && showFeedback) {
    showToast(t('socialSyncedToast'));
  } else if (!res.ok && showFeedback) {
    showToast(mapSocialError(res.error));
  }
}

function applyRoomSnapshotVisuals(room = {}) {
  if (room.equipped) scene3d.applyDecor(room.equipped);
  if (room.companions) scene3d.setCompanions(room.companions);
  if (room.mood) scene3d.setMood(room.mood);
  if (room.weather) scene3d.setWeather(room.weather);
  if (room.season) scene3d.setSeason(room.season);
}

function restoreLocalRoomVisuals() {
  scene3d.setStudyRoomMode(false);
  scene3d.setGuestAvatars([]);
  scene3d.setPrimaryAvatarVisible(true);
  scene3d.setPrimaryAvatarLabel(null);
  if (appState?.inventory?.equipped) {
    scene3d.applyDecor(appState.inventory.equipped);
  }
  refreshStatsUI();
  setMood(appState?.settings?.mood || 'auto', false);
  applyWeatherVisualsAndUI();
  updatePomodoroUI(pomodoro.getState(), true);
  renderCurrentFrame();
}

function updateSocialBannerUI() {
  if (!visitBanner || !visitBannerText) return;
  if (roomClient.roomCode) {
    const hostName = roomHostProfile?.nickname || roomHostMeta?.nickname || '...';
    let bannerText = t('socialStudyRoomBanner', {
      code: roomClient.roomCode,
      host: hostName,
    });
    const hiddenCount = scene3d.getHiddenGuestCount();
    if (hiddenCount > 0) {
      bannerText += ` · ${t('socialHiddenGuestsBadge', { count: hiddenCount })}`;
    }
    visitBannerText.textContent = bannerText;
    if (btnReturnHome) btnReturnHome.textContent = t('socialLeaveRoomBtn');
    visitBanner.classList.remove('hidden');
    return;
  }
  if (visitingProfile) {
    const key = visitingProfile.isOnline ? 'socialVisitingBannerOnline' : 'socialVisitingBannerOffline';
    visitBannerText.textContent = t(key, { name: visitingProfile.nickname });
    if (btnReturnHome) btnReturnHome.textContent = t('socialReturnHomeBtn');
    visitBanner.classList.remove('hidden');
    return;
  }
  visitBanner.classList.add('hidden');
  if (btnReturnHome) btnReturnHome.textContent = t('socialReturnHomeBtn');
}

function applyFriendVisitVisuals(profile) {
  if (!profile || !profile.room) return;
  visitingProfile = profile;
  scene3d.setStudyRoomMode(false);
  scene3d.setGuestAvatars([]);
  applyRoomSnapshotVisuals(profile.room);

  if (profile.isOnline) {
    scene3d.setPrimaryAvatarVisible(true);
    scene3d.setPrimaryAvatarLabel({
      id: profile.id,
      nickname: profile.nickname,
      isHost: false,
      isSelf: false,
    });
    scene3d.setFocusActive(Boolean(profile.isFocusing), true);
  } else {
    scene3d.setPrimaryAvatarVisible(false);
    scene3d.setPrimaryAvatarLabel(null);
  }
  updateSocialBannerUI();
}

function enterFriendVisit(profile) {
  if (!profile || !profile.room) return;
  if (roomClient.roomCode) {
    leaveStudyRoom({ silent: true });
  }
  applyFriendVisitVisuals(profile);
  clearInterval(visitRefreshTimer);
  visitRefreshTimer = setInterval(async () => {
    if (!visitingProfile) return;
    const sc = getSocialState();
    if (!sc.token) return;
    const res = await apiVisitFriend(sc.apiUrl, sc.token, visitingProfile.friendCode);
    if (res.ok && res.data?.profile && visitingProfile?.friendCode === res.data.profile.friendCode) {
      applyFriendVisitVisuals(res.data.profile);
      renderCurrentFrame();
    }
  }, 20_000);
  closeDrawers();
  renderCurrentFrame();
}

function exitFriendVisit() {
  clearInterval(visitRefreshTimer);
  visitRefreshTimer = null;
  if (!visitingProfile) return;
  visitingProfile = null;
  updateSocialBannerUI();
  restoreLocalRoomVisuals();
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

function canCurrentUserControlRoomPomo() {
  const hostId = roomHostMeta?.userId || roomHostProfile?.id || '';
  if (!hostId) return true;
  const hostConnected = roomMembers.some((m) => m.isHost || m.userId === hostId);
  if (!hostConnected) return true;
  const myId = getSocialState().user?.id || '';
  return Boolean(myId && myId === hostId);
}

function updateRoomControlsPermission() {
  const allowed = canCurrentUserControlRoomPomo();
  const hint = allowed ? '' : t('socialRoomHostOnlyHint');
  [btnRoomStart, btnRoomPause, btnRoomReset, btnRoomSkip].forEach((btn) => {
    if (!btn) return;
    btn.disabled = !allowed;
    if (hint) btn.title = hint;
  });
}

function applyQuietFocusChat() {
  const isQuiet = Boolean(
    chkRoomQuietFocus?.checked &&
    roomPomoSnapshot &&
    roomPomoSnapshot.running &&
    roomPomoSnapshot.phase === 'focus'
  );
  if (socialChatLogEl) socialChatLogEl.classList.toggle('hidden', isQuiet);
  if (socialChatInputRow) socialChatInputRow.classList.toggle('hidden', isQuiet);
}

function renderRoomPomoDisplay() {
  if (!roomPomoClockEl || !roomPomoPhaseEl) return;
  if (!roomPomoSnapshot) {
    roomPomoClockEl.textContent = '25:00';
    updateRoomControlsPermission();
    applyQuietFocusChat();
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
  updateRoomControlsPermission();
  applyQuietFocusChat();
}

function renderChatMessagesInto(containerEl) {
  if (!containerEl) return;
  const nearBottom = containerEl.scrollHeight <= containerEl.clientHeight
    || (containerEl.scrollHeight - containerEl.scrollTop - containerEl.clientHeight) < 40;
  containerEl.innerHTML = '';
  const blockedIds = getBlockedUserIds();
  const myUserId = getSocialState().user?.id || '';
  for (const m of roomMessages) {
    if (m.kind !== 'system' && m.userId && blockedIds.has(m.userId)) {
      continue;
    }
    const line = document.createElement('div');
    line.className = `social-chat-msg${m.kind === 'system' ? ' is-system' : ''}`;
    if (m.kind === 'system') {
      line.textContent = m.systemKey ? t(m.systemKey, { name: m.nickname || 'Toca Foco' }) : m.text;
    } else {
      const contentWrap = document.createElement('span');
      contentWrap.className = 'social-chat-text';
      const strong = document.createElement('strong');
      strong.textContent = `${m.nickname}: `;
      const span = document.createElement('span');
      span.textContent = m.text;
      contentWrap.append(strong, span);
      line.append(contentWrap);

      if (m.userId && m.userId !== myUserId) {
        const actions = document.createElement('span');
        actions.className = 'social-chat-actions';

        const repBtn = document.createElement('button');
        repBtn.className = 'social-chat-act-btn';
        repBtn.title = t('socialReportTooltip');
        repBtn.textContent = '🚩';
        repBtn.addEventListener('click', () => {
          pendingReportMsg = m;
          if (socialReportTargetEl) {
            socialReportTargetEl.textContent = t('socialReportTitle', { name: m.nickname || 'Visitante' });
          }
          if (socialReportBar) socialReportBar.classList.remove('hidden');
          openDrawer(drawerSocial);
          socialActiveTab = 'room';
          renderSocialUI();
        });

        const blkBtn = document.createElement('button');
        blkBtn.className = 'social-chat-act-btn';
        blkBtn.title = t('socialBlockTooltip');
        blkBtn.textContent = '🚫';
        blkBtn.addEventListener('click', async () => {
          const prev = Array.isArray(appState?.settings?.blockedUsers) ? appState.settings.blockedUsers : [];
          if (prev.some((b) => b.userId === m.userId)) return;
          const next = [...prev, {
            userId: m.userId,
            nickname: m.nickname || 'Visitante',
            blockedAt: new Date().toISOString(),
          }];
          const updated = await platform.updateSettings({ blockedUsers: next });
          if (updated) appState = updated;
          renderBlockedUsers();
          renderRoomMembersAndChat();
          showToast(t('socialBlockToast', { name: m.nickname || 'Visitante' }));
        });

        actions.append(repBtn, blkBtn);
        line.append(actions);
      }
    }
    containerEl.appendChild(line);
  }
  if (nearBottom) {
    containerEl.scrollTop = containerEl.scrollHeight;
  }
}

function applyDockOpenUI(open) {
  isDockOpen = Boolean(open);
  document.body.classList.toggle('dock-open', isDockOpen);
  if (bottomDock) bottomDock.classList.toggle('hidden', !isDockOpen);
  if (btnToggleDock) btnToggleDock.classList.toggle('active', isDockOpen);
  if (btnMiniDockToggle) btnMiniDockToggle.classList.toggle('active', isDockOpen);
  renderDockUI();
}

function renderDockUI() {
  const inRoom = Boolean(roomClient.roomCode);
  const canSplit = inRoom && currentMode !== '1x' && currentMode !== 'mini';
  if (!canSplit && activeDockTab === 'split') {
    activeDockTab = 'notes';
  }
  if (btnDockTabSplit) {
    btnDockTabSplit.classList.toggle('hidden', !canSplit);
  }
  dockTabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dockTab === activeDockTab);
  });

  const showNotes = activeDockTab === 'notes' || activeDockTab === 'split';
  const showChat = activeDockTab === 'chat' || activeDockTab === 'split';
  if (dockNotesPane) dockNotesPane.classList.toggle('hidden', !showNotes);
  if (dockChatPane) dockChatPane.classList.toggle('hidden', !showChat);
  if (dockChatEmpty) dockChatEmpty.classList.toggle('hidden', inRoom);
  if (dockChatLive) dockChatLive.classList.toggle('hidden', !inRoom);

  if (isDockOpen && showChat) {
    dockUnreadCount = 0;
  }
  if (dockUnreadDot) {
    dockUnreadDot.classList.toggle('hidden', dockUnreadCount === 0);
  }
  if (btnMiniDockToggle) {
    btnMiniDockToggle.classList.toggle('has-unread', dockUnreadCount > 0);
  }
  if (dockChatCountEl) {
    dockChatCountEl.textContent = String(dockUnreadCount);
    dockChatCountEl.classList.toggle('hidden', dockUnreadCount === 0);
  }
}

function renderRoomMembersAndChat() {
  if (socialRoomMembersEl) {
    const baseMembers = t('socialRoomMembers', { count: Math.max(1, roomMembers.length) });
    const hiddenCount = scene3d.getHiddenGuestCount();
    socialRoomMembersEl.textContent = hiddenCount > 0
      ? `${baseMembers} (${t('socialHiddenGuestsBadge', { count: hiddenCount })})`
      : baseMembers;
  }
  updateRoomControlsPermission();
  if (socialRoomMemberChipsEl) {
    socialRoomMemberChipsEl.innerHTML = '';
    const myId = getSocialState().user?.id || '';
    const hostId = roomHostMeta?.userId || roomHostProfile?.id || '';
    for (const m of roomMembers) {
      const isHost = Boolean(m.isHost || (hostId && m.userId === hostId));
      const isSelf = Boolean(myId && m.userId === myId);
      const chip = document.createElement('span');
      chip.className = `social-member-chip${isHost ? ' is-host' : ''}${isSelf ? ' is-self' : ''}`;
      const dot = document.createElement('span');
      dot.className = 'social-online-dot is-online';
      const labelParts = [];
      if (isHost) labelParts.push('👑');
      labelParts.push(m.nickname || 'Visitante');
      if (isHost) labelParts.push(`[${t('socialStudyRoomHostBadge')}]`);
      if (isSelf) labelParts.push(`(${t('socialStudyRoomYouBadge')})`);
      chip.append(dot, document.createTextNode(labelParts.join(' ')));
      socialRoomMemberChipsEl.appendChild(chip);
    }
  }
  renderChatMessagesInto(socialChatLogEl);
  renderChatMessagesInto(dockChatLogEl);
  applyQuietFocusChat();
  renderDockUI();
}

function applyStudyRoomHostProfile(hostProfile) {
  if (!hostProfile || !roomClient.roomCode) return;
  roomHostProfile = hostProfile;
  if (hostProfile.room) {
    applyRoomSnapshotVisuals(hostProfile.room);
  }
  updateSocialBannerUI();
  syncStudyRoomAvatars3D();
}

function syncStudyRoomAvatars3D() {
  if (!roomClient.roomCode) return;
  const hostUserId = roomHostMeta?.userId || roomHostProfile?.id || '';
  const myId = getSocialState().user?.id || '';
  scene3d.setStudyRoomMode(true, {
    roomCode: roomClient.roomCode,
    clockOffsetMs: roomClockOffsetMs,
    hostId: hostUserId,
  });

  const hostMember = roomMembers.find((m) => m.isHost || (hostUserId && m.userId === hostUserId));
  if (hostMember) {
    scene3d.setPrimaryAvatarVisible(true);
    scene3d.setPrimaryAvatarLabel({
      id: hostMember.userId,
      nickname: hostMember.nickname,
      isHost: true,
      isSelf: Boolean(myId && hostMember.userId === myId),
    });
  } else {
    scene3d.setPrimaryAvatarVisible(false);
    scene3d.setPrimaryAvatarLabel(null);
  }

  const guests = roomMembers
    .filter((m) => !hostMember || m.userId !== hostMember.userId)
    .map((m) => ({
      userId: m.userId,
      nickname: m.nickname,
      isHost: false,
      isSelf: Boolean(myId && m.userId === myId),
    }));
  scene3d.setGuestAvatars(guests);
  updateSocialBannerUI();
  renderCurrentFrame();
}

function ensureStudyRoomHostLoaded() {
  if (roomHostProfile || !roomClient.roomCode) return;
  const sc = getSocialState();
  if (!sc.token) return;
  const targetRoom = roomClient.roomCode;
  if (roomHostMeta?.friendCode) {
    apiVisitFriend(sc.apiUrl, sc.token, roomHostMeta.friendCode).then((res) => {
      if (res.ok && res.data?.profile && roomClient.roomCode === targetRoom) {
        applyStudyRoomHostProfile(res.data.profile);
      }
    });
  }
}

let roomFatalToastShown = false;

function mapRoomErrorOrCloseToKey({ errorCode = '', closeCode = 0 } = {}) {
  if (errorCode === 'room_full' || closeCode === 4001) return 'socialRoomFull';
  if (closeCode === 4000) return 'socialRoomReplaced';
  if (errorCode === 'session_revoked' || closeCode === 4002) return 'socialSessionRevoked';
  if (closeCode === 4003) return 'socialRoomDeleted';
  if (errorCode === 'account_suspended') return 'socialAccountSuspended';
  return null;
}

const roomClient = new StudyRoomClient({
  fetchTicket: async (roomCode) => {
    const sc = getSocialState();
    if (!sc.token || !roomCode) return '';
    const res = await apiGetRoomTicket(sc.apiUrl, sc.token, roomCode);
    return res.ok && res.data?.ticket ? res.data.ticket : '';
  },
  onRoomState: (msg) => {
    if (msg.host) roomHostMeta = msg.host;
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
    ensureStudyRoomHostLoaded();
    syncStudyRoomAvatars3D();
    renderRoomMembersAndChat();
    if (msg.phaseCompleted) {
      if (appState?.settings?.notifySound !== false) {
        audio.playChime(msg.phaseCompleted !== 'focus');
      }
      showToast(t(msg.phaseCompleted === 'focus' ? 'notifSessionTitle' : 'notifBreakTitle'));
    }
  },
  onPomoDelta: (msg) => {
    if (msg.pomo) {
      if (Number.isFinite(msg.pomo.serverNowMs)) {
        roomClockOffsetMs = msg.pomo.serverNowMs - Date.now();
      }
      roomPomoSnapshot = msg.pomo;
      renderRoomPomoDisplay();
      updatePomodoroUI(pomodoro.getState());
    }
    if (msg.message) {
      roomMessages.push(msg.message);
      if (roomMessages.length > 80) roomMessages = roomMessages.slice(-80);
    }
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
    const blockedIds = getBlockedUserIds();
    const myId = getSocialState().user?.id || '';
    const viewingDockChat = isDockOpen && (activeDockTab === 'chat' || activeDockTab === 'split');
    if (
      chatMsg.kind !== 'system'
      && chatMsg.userId !== myId
      && !blockedIds.has(chatMsg.userId)
      && !viewingDockChat
    ) {
      dockUnreadCount += 1;
    }
    renderRoomMembersAndChat();
  },
  onPresence: (members, host, serverNowMs) => {
    if (Number.isFinite(serverNowMs)) {
      roomClockOffsetMs = serverNowMs - Date.now();
    }
    if (host) roomHostMeta = host;
    roomMembers = Array.isArray(members) ? members : [];
    ensureStudyRoomHostLoaded();
    syncStudyRoomAvatars3D();
    renderRoomMembersAndChat();
  },
  onError: (msg) => {
    const errCode = msg?.code || msg?.error || '';
    const key = mapRoomErrorOrCloseToKey({ errorCode: errCode });
    const text = key ? t(key) : (errCode ? mapSocialError(errCode) : '');
    if (key === 'socialSessionRevoked' || key === 'socialAccountSuspended') {
      roomFatalToastShown = true;
      handleRevokedSession(key);
    } else if (key === 'socialRoomFull') {
      roomFatalToastShown = true;
      leaveStudyRoom({ silent: true });
      if (text) showToast(text);
    } else if (text) {
      showToast(text);
    }
  },
  onStatusChange: ({ state, roomCode, attempt, code, reason }) => {
    renderSocialUI();
    renderDockUI();
    if (state === 'connected') {
      showToast(t('socialRoomConnected', { code: roomCode }));
    } else if (state === 'reconnecting') {
      showToast(t('socialRoomReconnecting', { attempt: attempt || 1 }));
    } else if (state === 'reconnect_failed') {
      leaveStudyRoom({ silent: true });
      showToast(t('socialRoomReconnectFailed'));
    } else if (state === 'closed') {
      const key = mapRoomErrorOrCloseToKey({ errorCode: reason, closeCode: code });
      const shouldToast = !roomFatalToastShown;
      roomFatalToastShown = false;
      if (key === 'socialSessionRevoked' || key === 'socialAccountSuspended') {
        if (shouldToast) {
          handleRevokedSession(key);
        } else {
          leaveStudyRoom({ silent: true });
        }
      } else {
        leaveStudyRoom({ silent: true });
        if (shouldToast) {
          showToast(t(key || 'socialRoomDisconnected'));
        }
      }
    } else if (state === 'disconnected') {
      clearInterval(roomTickTimer);
      roomTickTimer = null;
      roomPomoSnapshot = null;
      updatePomodoroUI(pomodoro.getState());
    }
  },
});

async function joinStudyRoom(code, preloadedHost = null) {
  const sc = getSocialState();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!sc.token || !cleanCode) return;

  let resolvedHost = preloadedHost;
  if (!resolvedHost) {
    const res = await apiGetRoom(sc.apiUrl, sc.token, cleanCode);
    if (!res.ok) {
      const revokeKey = getRevokedSessionReasonKey(res);
      if (revokeKey) {
        await handleRevokedSession(revokeKey);
      } else {
        showToast(mapSocialError(res.error));
      }
      return;
    }
    resolvedHost = res.data?.host || null;
  }

  const ticketRes = await apiGetRoomTicket(sc.apiUrl, sc.token, cleanCode);
  if (!ticketRes.ok || !ticketRes.data?.ticket) {
    const revokeKey = getRevokedSessionReasonKey(ticketRes);
    if (revokeKey) {
      await handleRevokedSession(revokeKey);
    } else {
      showToast(mapSocialError(ticketRes.error));
    }
    return;
  }

  clearInterval(visitRefreshTimer);
  visitRefreshTimer = null;
  visitingProfile = null;

  socialActiveTab = 'room';
  roomMessages = [];
  roomMembers = [];
  roomPomoSnapshot = null;
  roomHostMeta = null;
  roomHostProfile = null;
  roomFatalToastShown = false;

  roomClient.connect({ apiUrl: sc.apiUrl, roomCode: cleanCode, ticket: ticketRes.data.ticket });
  clearInterval(roomTickTimer);
  roomTickTimer = setInterval(renderRoomPomoDisplay, 500);
  scene3d.setStudyRoomMode(true, {
    roomCode: cleanCode,
    clockOffsetMs: roomClockOffsetMs,
    hostId: resolvedHost?.id || '',
  });
  updateSocialBannerUI();
  renderSocialUI();

  if (resolvedHost) {
    applyStudyRoomHostProfile(resolvedHost);
  }
}

function leaveStudyRoom({ silent = false } = {}) {
  clearInterval(roomTickTimer);
  roomTickTimer = null;
  roomPomoSnapshot = null;
  roomMembers = [];
  roomMessages = [];
  roomHostMeta = null;
  roomHostProfile = null;
  roomClient.disconnect();
  updateSocialBannerUI();
  restoreLocalRoomVisuals();
  renderSocialUI();
  if (!silent) {
    showToast(t('socialRoomDisconnected'));
  }
}

function updateSceneLabels() {
  if (!sceneLabelsEl) return;
  if (currentMode === 'mini') {
    if (sceneLabelNodes.size > 0) {
      sceneLabelsEl.innerHTML = '';
      sceneLabelNodes.clear();
    }
    return;
  }

  const anchors = scene3d.getAvatarLabelAnchors();
  const activeIds = new Set();

  for (const a of anchors) {
    activeIds.add(a.id);
    let el = sceneLabelNodes.get(a.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'avatar-nametag';
      sceneLabelNodes.set(a.id, el);
      sceneLabelsEl.appendChild(el);
    }
    el.classList.toggle('is-host', Boolean(a.isHost));
    el.classList.toggle('is-self', Boolean(a.isSelf));
    el.textContent = a.isHost ? `👑 ${a.nickname}` : a.nickname;
    el.style.left = `${a.xPct.toFixed(2)}%`;
    el.style.top = `${a.yPct.toFixed(2)}%`;
  }

  for (const [id, el] of sceneLabelNodes.entries()) {
    if (!activeIds.has(id)) {
      el.remove();
      sceneLabelNodes.delete(id);
    }
  }
}

function renderCurrentFrame() {
  if (currentMode === 'mini') {
    renderMiniCat(miniCatCtx, frameIndex, scene3d.getActiveMoodKey());
    updateSceneLabels();
  } else {
    const elapsedSec = (performance.now() - startTimeMs) / 1000;
    scene3d.update(elapsedSec);
    scene3d.render();
    updateSceneLabels();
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
if (btnMoodToggle && moodPopover) {
  btnMoodToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = moodPopover.classList.toggle('hidden');
    btnMoodToggle.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
  });
  document.addEventListener('click', (e) => {
    if (moodPickerEl && !moodPickerEl.contains(e.target)) {
      moodPopover.classList.add('hidden');
      btnMoodToggle.setAttribute('aria-expanded', 'false');
    }
  });
}
moodButtons.forEach((btn) => btn.addEventListener('click', () => setMood(btn.dataset.mood, true)));
modeButtons.forEach((btn) => btn.addEventListener('click', () => platform.setMode(btn.dataset.mode)));
btnPixel.addEventListener('click', () => applyPixelMode(!isPixelMode, true));

btnMixer.addEventListener('click', () => openDrawer(drawerMixer));
btnSettings.addEventListener('click', () => openDrawer(drawerSettings));
btnSocial.addEventListener('click', () => openDrawer(drawerSocial));
btnShop.addEventListener('click', () => openDrawer(drawerShop));
btnStats.addEventListener('click', () => openDrawer(drawerStats));
btnReturnHome.addEventListener('click', () => {
  if (roomClient.roomCode) leaveStudyRoom();
  else exitFriendVisit();
});

socialAuthTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    socialAuthMode = btn.dataset.socialAuthTab === 'register' ? 'register' : 'login';
    if (chkSocialTerms && socialAuthMode !== 'register') {
      chkSocialTerms.checked = false;
    }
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

  if (socialAuthMode === 'register' && chkSocialTerms && !chkSocialTerms.checked) {
    if (socialAuthError) {
      socialAuthError.textContent = t('socialErrTermsRequired');
      socialAuthError.classList.remove('hidden');
    }
    return;
  }

  const res = socialAuthMode === 'register'
    ? await apiRegister(sc.apiUrl, { email, password, nickname, room: buildLocalRoomSnapshot(), acceptedTerms: true })
    : await apiLogin(sc.apiUrl, { email, password });

  if (!res.ok || !res.data?.token) {
    if (socialAuthError) {
      socialAuthError.textContent = mapSocialError(res.error);
      socialAuthError.classList.remove('hidden');
    }
    return;
  }
  inputSocialPassword.value = '';
  if (chkSocialTerms) chkSocialTerms.checked = false;
  resetViewOpen = false;
  await updateSocialState({ token: res.data.token, user: res.data.user });
  startPresenceHeartbeat();
  await refreshFriendsList();
});

if (btnSocialForgot) {
  btnSocialForgot.addEventListener('click', () => {
    resetViewOpen = true;
    if (inputResetEmail && inputSocialEmail?.value && !inputResetEmail.value) {
      inputResetEmail.value = inputSocialEmail.value.trim();
    }
    if (socialResetStatus) socialResetStatus.classList.add('hidden');
    renderSocialUI();
  });
}

if (btnResetBack) {
  btnResetBack.addEventListener('click', () => {
    resetViewOpen = false;
    if (socialResetStatus) socialResetStatus.classList.add('hidden');
    renderSocialUI();
  });
}

if (btnResetSendCode) {
  btnResetSendCode.addEventListener('click', async () => {
    const email = (inputResetEmail?.value || '').trim();
    const sc = getSocialState();
    const res = await apiForgotPassword(sc.apiUrl, email, appState?.settings?.lang || 'pt-BR');
    if (socialResetStatus) {
      socialResetStatus.classList.remove('hidden');
      if (!res.ok) {
        socialResetStatus.textContent = mapSocialError(res.error);
      } else if (res.data?.delivery === 'not_configured') {
        socialResetStatus.textContent = t('socialResetEmailNotReady');
      } else {
        socialResetStatus.textContent = t('socialResetSentMsg');
      }
    }
  });
}

if (btnResetConfirm) {
  btnResetConfirm.addEventListener('click', async () => {
    const email = (inputResetEmail?.value || '').trim();
    const code = (inputResetCode?.value || '').trim();
    const newPassword = inputResetPassword?.value || '';
    const sc = getSocialState();
    const res = await apiResetPassword(sc.apiUrl, { email, code, newPassword });
    if (!res.ok) {
      if (socialResetStatus) {
        socialResetStatus.classList.remove('hidden');
        socialResetStatus.textContent = mapSocialError(res.error);
      }
      return;
    }
    if (inputResetCode) inputResetCode.value = '';
    if (inputResetPassword) inputResetPassword.value = '';
    if (inputSocialEmail && email) inputSocialEmail.value = email;
    resetViewOpen = false;
    renderSocialUI();
    showToast(t('socialResetDoneToast'));
  });
}

if (linkPrivacy) {
  linkPrivacy.addEventListener('click', () => {
    const base = String(getSocialState().apiUrl || DEFAULT_SOCIAL_API_URL).trim().replace(/\/+$/, '');
    platform.openExternal(`${base}/privacy`);
  });
}

if (linkTerms) {
  linkTerms.addEventListener('click', () => {
    const base = String(getSocialState().apiUrl || DEFAULT_SOCIAL_API_URL).trim().replace(/\/+$/, '');
    platform.openExternal(`${base}/terms`);
  });
}

document.querySelectorAll('[data-legal-doc]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const doc = btn.dataset.legalDoc === 'privacy' ? 'privacy.html' : 'terms.html';
    platform.openExternal(`https://toca-foco.pages.dev/${doc}`);
  });
});

if (btnLegacyTermsAccept) {
  btnLegacyTermsAccept.addEventListener('click', async () => {
    if (chkLegacyTerms && !chkLegacyTerms.checked) {
      showToast(t('socialErrTermsRequired'));
      return;
    }
    const sc = getSocialState();
    if (!sc.token) return;
    btnLegacyTermsAccept.disabled = true;
    const res = await apiAcceptTerms(sc.apiUrl, sc.token);
    btnLegacyTermsAccept.disabled = false;
    const revokeKey = getRevokedSessionReasonKey(res);
    if (revokeKey) {
      await handleRevokedSession(revokeKey);
      return;
    }
    if (!res.ok) {
      showToast(mapSocialError(res.error));
      return;
    }
    const nextUser = res.data?.user || {
      ...(sc.user || {}),
      termsAccepted: true,
      termsVersion: res.data?.termsVersion || sc.user?.requiredTermsVersion || '2026-12',
    };
    if (chkLegacyTerms) chkLegacyTerms.checked = false;
    await updateSocialState({ user: nextUser });
    showToast(t('socialLegacyTermsSaved'));
  });
}

if (btnReportCancel && socialReportBar) {
  btnReportCancel.addEventListener('click', () => {
    pendingReportMsg = null;
    socialReportBar.classList.add('hidden');
  });
}

if (btnReportSend) {
  btnReportSend.addEventListener('click', async () => {
    if (!pendingReportMsg) return;
    const sc = getSocialState();
    if (!sc.token) return;
    const res = await apiReportChat(sc.apiUrl, sc.token, {
      reportedUserId: pendingReportMsg.userId,
      reportedNickname: pendingReportMsg.nickname || 'Visitante',
      roomCode: roomClient.roomCode || '',
      messageId: pendingReportMsg.id ?? null,
      messageText: pendingReportMsg.text || '',
      reason: selectReportReason?.value || 'other',
    });
    pendingReportMsg = null;
    if (socialReportBar) socialReportBar.classList.add('hidden');
    if (res.ok) {
      showToast(t('socialReportSentToast'));
    } else {
      showToast(mapSocialError(res.error));
    }
  });
}

btnSocialLogout.addEventListener('click', async () => {
  if (roomClient.roomCode) leaveStudyRoom({ silent: true });
  exitFriendVisit();
  await sendPresenceHeartbeat(false);
  stopPresenceHeartbeat();
  cachedFriends = [];
  cachedRequests = { incoming: [], outgoing: [] };
  if (socialDeleteBox) socialDeleteBox.classList.add('hidden');
  if (inputSocialDeletePass) inputSocialDeletePass.value = '';
  await updateSocialState({ token: '', user: null });
});

if (btnSocialDeleteToggle && socialDeleteBox) {
  btnSocialDeleteToggle.addEventListener('click', () => {
    socialDeleteBox.classList.toggle('hidden');
  });
}

if (btnSocialDeleteCancel && socialDeleteBox) {
  btnSocialDeleteCancel.addEventListener('click', () => {
    socialDeleteBox.classList.add('hidden');
    if (inputSocialDeletePass) inputSocialDeletePass.value = '';
  });
}

if (btnSocialDeleteConfirm) {
  btnSocialDeleteConfirm.addEventListener('click', async () => {
    const sc = getSocialState();
    const pass = inputSocialDeletePass ? inputSocialDeletePass.value : '';
    if (!sc.token || !pass) {
      showToast(mapSocialError('invalid_credentials'));
      return;
    }
    const res = await apiDeleteMe(sc.apiUrl, sc.token, pass);
    if (!res.ok) {
      showToast(mapSocialError(res.error));
      return;
    }
    if (roomClient.roomCode) leaveStudyRoom({ silent: true });
    exitFriendVisit();
    stopPresenceHeartbeat();
    cachedFriends = [];
    cachedRequests = { incoming: [], outgoing: [] };
    if (socialDeleteBox) socialDeleteBox.classList.add('hidden');
    if (inputSocialDeletePass) inputSocialDeletePass.value = '';
    await updateSocialState({ token: '', user: null });
    showToast(t('socialAccountDeletedToast'));
  });
}

if (chkRoomQuietFocus) {
  chkRoomQuietFocus.addEventListener('change', applyQuietFocusChat);
}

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
    if (res.data?.status === 'requested') {
      showToast(t('socialFriendRequestSent', { name: res.data?.target?.nickname || code }));
    } else if (res.data?.status === 'accepted') {
      showToast(t('socialFriendRequestAccepted', { name: res.data?.friend?.nickname || code }));
    }
    await refreshFriendsList();
  } else {
    showToast(mapSocialError(res.error));
  }
});

btnSyncRoom.addEventListener('click', () => syncCloudRoom(true));

btnCreateRoom.addEventListener('click', async () => {
  const sc = getSocialState();
  if (!sc.token) return;
  await syncCloudRoom(false);
  const res = await apiCreateRoom(sc.apiUrl, sc.token);
  if (res.ok && res.data?.code) {
    joinStudyRoom(res.data.code, res.data.host || null);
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

btnLeaveRoom.addEventListener('click', () => leaveStudyRoom());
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
if (btnCopyDiag) {
  btnCopyDiag.addEventListener('click', () => {
    const sc = getSocialState();
    const diag = {
      app: 'Toca Foco',
      version: currentAppVersion,
      isPackaged: isPackagedApp,
      mode: currentMode,
      pixelMode: isPixelMode,
      reducedMotion: isReducedMotion,
      socialLoggedIn: Boolean(sc.token && sc.user),
      activeRoomCode: roomClient.roomCode || null,
      recentErrors: diagnosticErrors.slice(-10),
    };
    if (navigator.clipboard) {
      navigator.clipboard.writeText(JSON.stringify(diag, null, 2)).catch(() => {});
    }
    showToast(t('copyDiagToast'));
  });
}
function updateOnboardingStepUI(step = onboardingStep) {
  onboardingStep = Math.max(1, Math.min(3, step));
  onboardSteps.forEach((el, idx) => {
    if (el) el.classList.toggle('hidden', idx + 1 !== onboardingStep);
  });
  onboardDots.forEach((dot) => {
    dot.classList.toggle('active', Number(dot.dataset.onboardDot) === onboardingStep);
  });
  if (chkOnboardAutostart) {
    chkOnboardAutostart.checked = Boolean(appState?.settings?.autoStart ?? true);
  }
  const totalMin = Math.max(0, Number(appState?.economy?.totalFocusMinutes) || 0);
  if (onboardMilestoneTextEl) {
    onboardMilestoneTextEl.textContent = `${Math.min(60, totalMin)} / 60 min · +50 🪙`;
  }
  if (onboardMilestoneBarEl) {
    onboardMilestoneBarEl.style.width = `${Math.min(100, Math.round((totalMin / 60) * 100))}%`;
  }
}

function openOnboarding(step = 1) {
  if (!onboardingOverlay) return;
  closeDrawers();
  updateOnboardingStepUI(step);
  onboardingOverlay.classList.remove('hidden');
}

async function finishOnboarding() {
  if (onboardingOverlay) onboardingOverlay.classList.add('hidden');
  const next = await platform.updateSettings({ onboardingDone: true });
  if (next) appState = next;
}

if (btnOnboardSkip) btnOnboardSkip.addEventListener('click', finishOnboarding);
if (btnOnboardNext1) btnOnboardNext1.addEventListener('click', () => updateOnboardingStepUI(2));
if (btnOnboardBack2) btnOnboardBack2.addEventListener('click', () => updateOnboardingStepUI(1));
if (btnOnboardNext2) btnOnboardNext2.addEventListener('click', () => updateOnboardingStepUI(3));
if (btnOnboardBack3) btnOnboardBack3.addEventListener('click', () => updateOnboardingStepUI(2));
if (btnOnboardFinish) btnOnboardFinish.addEventListener('click', finishOnboarding);

onboardPresetButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    onboardPresetButtons.forEach((b) => b.classList.toggle('active', b === btn));
    const isLong = btn.dataset.onboardPreset === '50-10';
    const focusMin = isLong ? 50 : 25;
    const shortBreakMin = isLong ? 10 : 5;
    if (inputFocusMin) inputFocusMin.value = focusMin;
    if (inputShortMin) inputShortMin.value = shortBreakMin;
    pomodoro.updateConfig({ focusMin, shortBreakMin });
    const next = await platform.updateSettings({ focusMin, shortBreakMin });
    if (next) appState = next;
  });
});

if (chkOnboardAutostart) {
  chkOnboardAutostart.addEventListener('change', async () => {
    const enabled = Boolean(chkOnboardAutostart.checked);
    if (chkAutoStart) chkAutoStart.checked = enabled;
    const next = await platform.updateSettings({ autoStart: enabled });
    if (next) appState = next;
  });
}

if (btnOpenTutorial && drawerTutorial) {
  btnOpenTutorial.addEventListener('click', () => openDrawer(drawerTutorial));
}

if (btnToggleDock) {
  btnToggleDock.addEventListener('click', () => {
    platform.setDockOpen(!isDockOpen);
  });
}

if (btnMiniDockToggle) {
  btnMiniDockToggle.addEventListener('click', () => {
    platform.setDockOpen(!isDockOpen);
  });
}

if (dockResizeHandle && bottomDock) {
  const BASE_HEIGHT_BY_MODE = { '1x': 180, '2x': 360, '3x': 540, mini: 48 };
  let resizingDock = false;
  let resizeStartY = 0;
  let resizeStartH = 0;
  let lastDesiredDockH = 210;
  let pendingResizeRaf = null;

  const getCurrentDockHeight = async () => {
    const baseH = BASE_HEIGHT_BY_MODE[currentMode] || 360;
    try {
      const bounds = await platform.getBounds();
      if (bounds && Number.isFinite(Number(bounds.height))) {
        const diff = Math.round(Number(bounds.height) - baseH);
        if (diff > 40) return diff;
      }
    } catch {
      // Fallback to DOM height below
    }
    return Math.round(bottomDock.getBoundingClientRect().height) || 210;
  };

  const clampDockUiHeight = (val) => Math.max(110, Math.min(560, Math.round(Number(val) || 210)));

  dockResizeHandle.addEventListener('pointerdown', async (e) => {
    if (e.button !== 0 || !isDockOpen) return;
    resizingDock = true;
    resizeStartY = e.screenY;
    dockResizeHandle.classList.add('resizing');
    dockResizeHandle.setPointerCapture(e.pointerId);
    e.preventDefault();
    resizeStartH = await getCurrentDockHeight();
    lastDesiredDockH = clampDockUiHeight(resizeStartH + (e.screenY - resizeStartY));
    dockResizeHandle.setAttribute('aria-valuenow', String(lastDesiredDockH));
  });

  dockResizeHandle.addEventListener('pointermove', (e) => {
    if (!resizingDock) return;
    lastDesiredDockH = clampDockUiHeight(resizeStartH + (e.screenY - resizeStartY));
    dockResizeHandle.setAttribute('aria-valuenow', String(lastDesiredDockH));
    if (pendingResizeRaf === null) {
      pendingResizeRaf = requestAnimationFrame(() => {
        pendingResizeRaf = null;
        if (resizingDock) {
          platform.resizeDock(lastDesiredDockH, false);
        }
      });
    }
  });

  const endDockResize = (e) => {
    if (!resizingDock) return;
    resizingDock = false;
    if (pendingResizeRaf !== null) {
      cancelAnimationFrame(pendingResizeRaf);
      pendingResizeRaf = null;
    }
    dockResizeHandle.classList.remove('resizing');
    if (dockResizeHandle.hasPointerCapture(e.pointerId)) {
      dockResizeHandle.releasePointerCapture(e.pointerId);
    }
    platform.resizeDock(lastDesiredDockH, true);
  };

  dockResizeHandle.addEventListener('pointerup', endDockResize);
  dockResizeHandle.addEventListener('pointercancel', endDockResize);
  dockResizeHandle.addEventListener('keydown', async (e) => {
    if (!isDockOpen) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const cur = await getCurrentDockHeight();
    const next = clampDockUiHeight(cur + (e.key === 'ArrowDown' ? 20 : -20));
    lastDesiredDockH = next;
    dockResizeHandle.setAttribute('aria-valuenow', String(next));
    platform.resizeDock(next, true);
  });
}

if (btnDockCollapse) {
  btnDockCollapse.addEventListener('click', () => {
    platform.setDockOpen(false);
  });
}

dockTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeDockTab = btn.dataset.dockTab || 'notes';
    renderDockUI();
    platform.updateSettings({ dockTab: activeDockTab });
  });
});

if (btnDockOpenSocial) {
  btnDockOpenSocial.addEventListener('click', () => {
    socialActiveTab = 'room';
    openDrawer(drawerSocial);
  });
}

function sendDockChatMessage() {
  const text = (inputDockChat?.value || '').trim();
  if (!text) return;
  if (roomClient.sendChat(text) && inputDockChat) {
    inputDockChat.value = '';
  }
}

if (btnDockChatSend) btnDockChatSend.addEventListener('click', sendDockChatMessage);
if (inputDockChat) {
  inputDockChat.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendDockChatMessage();
  });
}

let notesDebounce = null;
let notesDirty = false;

async function flushPendingNotes() {
  if (!dockNotesInput || !notesDirty) return;
  clearTimeout(notesDebounce);
  notesDebounce = null;
  notesDirty = false;
  try {
    await platform.setNotes(dockNotesInput.value);
    if (dockSavedBadge) dockSavedBadge.textContent = t('dockSavedLabel');
  } catch {
    // Ignore save error during unload
  }
}

if (dockNotesInput) {
  dockNotesInput.addEventListener('input', () => {
    notesDirty = true;
    if (dockSavedBadge) dockSavedBadge.textContent = '...';
    clearTimeout(notesDebounce);
    notesDebounce = setTimeout(() => {
      flushPendingNotes();
    }, 300);
  });
}

if (btnDockAddTodo && dockNotesInput) {
  btnDockAddTodo.addEventListener('click', () => {
    const val = dockNotesInput.value;
    const prefix = val && !val.endsWith('\n') ? '\n- [ ] ' : '- [ ] ';
    dockNotesInput.value = val + prefix;
    dockNotesInput.focus();
    dockNotesInput.dispatchEvent(new Event('input'));
  });
}

if (btnDockCopy && dockNotesInput) {
  btnDockCopy.addEventListener('click', () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(dockNotesInput.value || '').catch(() => {});
    }
    showToast(t('dockCopiedToast'));
  });
}

if (btnReplayOnboarding) {
  btnReplayOnboarding.addEventListener('click', () => openOnboarding(1));
}

btnOpenDev.addEventListener('click', () => {
  if (!isPackagedApp) openDrawer(drawerDev);
});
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
  if (!isPackagedApp && e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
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
  updatePinUI(pinned);
  showToast(t(pinned ? 'pinToastOn' : 'pinToastOff'));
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
  if (next) {
    appState = next;
    refreshStatsUI();
  }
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
  btn.addEventListener('click', async () => {
    btn.classList.toggle('active');
    const restDays = restDayButtons
      .filter((b) => b.classList.contains('active'))
      .map((b) => Number(b.dataset.day));
    const next = await platform.updateSettings({ restDays });
    if (next) {
      appState = next;
      refreshStatsUI();
    }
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
platform.onDockChange((open) => applyDockOpenUI(open));
platform.onPinChange((pinned) => updatePinUI(pinned));
platform.onPomoShortcut(() => pomodoro.toggle());
platform.onPomoDue(() => pomodoro.tick());
platform.onUpdateStatus((payload) => renderUpdateStatus(payload, true));

platform.onCaptureCommand(({ mood, forceHud }) => {
  if (onboardingOverlay) onboardingOverlay.classList.add('hidden');
  document.body.classList.toggle('force-hud', Boolean(forceHud));
  if (mood) setMood(mood, false);
  frameIndex += 2;
  renderCurrentFrame();
  updatePomodoroUI(pomodoro.getState());
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    flushPendingNotes();
    stopLoop();
  } else {
    startLoop();
  }
});

window.addEventListener('beforeunload', () => {
  if (dockNotesInput && notesDirty) {
    clearTimeout(notesDebounce);
    notesDebounce = null;
    notesDirty = false;
    try {
      platform.flushNotesSync(dockNotesInput.value);
    } catch {
      // Ignore sync flush error during unload
    }
  }
  const sc = getSocialState();
  if (!sc.token) return;
  const base = String(sc.apiUrl || DEFAULT_SOCIAL_API_URL).trim().replace(/\/+$/, '');
  try {
    fetch(`${base}/api/me/presence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sc.token}`,
      },
      body: JSON.stringify({ online: false, isFocusing: false }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore shutdown network error
  }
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
  isPackagedApp = Boolean(appInfo?.isPackaged);
  currentAppVersion = appInfo?.version || '0.1.0';
  if (isPackagedApp && btnOpenDev) {
    btnOpenDev.classList.add('hidden');
  }

  if (loaded) {
    hydrateFromState(loaded);
    if (!loaded.settings?.onboardingDone && currentMode !== 'mini') {
      openOnboarding(1);
    }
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
