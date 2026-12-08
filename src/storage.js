const fs = require('fs');
const path = require('path');

const SCHEMA_VERSION = 6;
const DAY_MS = 24 * 60 * 60 * 1000;
const DOG_UNLOCK_MINUTES = 600; // 10 hours of accumulated focus

const SHOP_CATALOG = [
  // Rug slot
  { id: 'rug_classic', slot: 'rug', price: 0, nameKey: 'itemRugClassic', icon: '🧶' },
  { id: 'rug_botanical', slot: 'rug', price: 30, nameKey: 'itemRugBotanical', icon: '🌿' },
  { id: 'rug_starlight', slot: 'rug', price: 75, nameKey: 'itemRugStarlight', icon: '✨' },

  // Poster slot
  { id: 'poster_coffee', slot: 'poster', price: 0, nameKey: 'itemPosterCoffee', icon: '☕' },
  { id: 'poster_fuji', slot: 'poster', price: 25, nameKey: 'itemPosterFuji', icon: '🗻' },
  { id: 'poster_cat', slot: 'poster', price: 60, nameKey: 'itemPosterCat', icon: '🌙' },

  // Desk lamp slot
  { id: 'lamp_classic', slot: 'lamp', price: 0, nameKey: 'itemLampClassic', icon: '💡' },
  { id: 'lamp_mushroom', slot: 'lamp', price: 45, nameKey: 'itemLampMushroom', icon: '🍄' },
  { id: 'lamp_brass', slot: 'lamp', price: 90, nameKey: 'itemLampBrass', icon: '🏮' },

  // Fairy lights slot
  { id: 'lights_warm', slot: 'lights', price: 0, nameKey: 'itemLightsWarm', icon: '✨' },
  { id: 'lights_pastel', slot: 'lights', price: 40, nameKey: 'itemLightsPastel', icon: '🌈' },

  // Shelf accent slot
  { id: 'shelf_classic', slot: 'shelf', price: 0, nameKey: 'itemShelfClassic', icon: '📚' },
  { id: 'shelf_plush', slot: 'shelf', price: 50, nameKey: 'itemShelfPlush', icon: '🧸' },
  { id: 'shelf_globe', slot: 'shelf', price: 85, nameKey: 'itemShelfGlobe', icon: '🌍' },

  // Sofa pillows slot
  { id: 'pillow_classic', slot: 'pillow', price: 0, nameKey: 'itemPillowClassic', icon: '🛋️' },
  { id: 'pillow_sunset', slot: 'pillow', price: 35, nameKey: 'itemPillowSunset', icon: '🌅' },
];

const DEFAULT_OWNED = SHOP_CATALOG.filter((item) => item.price === 0).map((item) => item.id);
const DEFAULT_EQUIPPED = {
  rug: 'rug_classic',
  poster: 'poster_coffee',
  lamp: 'lamp_classic',
  lights: 'lights_warm',
  shelf: 'shelf_classic',
  pillow: 'pillow_classic',
};

function toLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateUtcMs(dateStr) {
  if (typeof dateStr !== 'string') return NaN;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return NaN;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return Date.UTC(y, m - 1, d);
}

function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      lang: 'pt-BR',
      mode: '2x',
      pixelMode: true,
      mood: 'auto',
      pinned: true,
      autoStart: true,
      vacationMode: false,
      vacationRanges: [],
      restDays: [0, 6],
      focusMin: 25,
      shortBreakMin: 5,
      longBreakMin: 15,
      cyclesBeforeLongBreak: 4,
      notifyWindows: true,
      notifySound: true,
      reducedMotion: false,
      fontScale: 'normal',
      highContrast: false,
      onboardingDone: false,
      dockOpen: false,
      dockTab: 'notes',
      dockHeights: {
        '1x': 155,
        '2x': 210,
        '3x': 240,
        mini: 180,
      },
      blockedUsers: [],
      windowPos: null,
      weather: {
        mode: 'manual',
        condition: 'clear',
        seasonMode: 'auto',
        city: null,
        cached: null,
      },
      audio: {
        musicSource: 'local',
        embedUrl: '',
        musicVolume: 0.55,
        ambientMaster: 0.7,
        trackIndex: 0,
        channels: {
          rain: 0.35,
          fireplace: 0,
          cafe: 0,
          keyboard: 0,
          birds: 0,
        },
        activePreset: 'rainy_night',
      },
    },
    economy: {
      coins: 0,
      totalFocusMinutes: 0,
      completedSessions: 0,
      partialSessions: 0,
      milestones: {
        firstHourClaimed: false,
      },
    },
    companions: {
      cat: { stage: 1, xp: 0, mood: 'happy' },
      plant: { stage: 1, xp: 0, wilted: false },
      dog: { unlocked: false, stage: 1, xp: 0, mood: 'happy' },
      lastActiveDate: null,
    },
    inventory: {
      owned: [...DEFAULT_OWNED],
      equipped: { ...DEFAULT_EQUIPPED },
    },
    sessions: [],
    currentTask: '',
    notes: '',
    social: {
      apiUrl: 'https://toca-foco-api.tocafoco.workers.dev',
      token: '',
      user: null,
    },
  };
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function mergeObjects(defaults, source) {
  const out = {};
  for (const key of Object.keys(defaults)) {
    const defVal = defaults[key];
    const srcVal = source ? source[key] : undefined;
    if (srcVal === undefined) {
      out[key] = Array.isArray(defVal) ? [...defVal] : (isPlainObject(defVal) ? mergeObjects(defVal, {}) : defVal);
    } else if (Array.isArray(defVal)) {
      out[key] = Array.isArray(srcVal) ? [...srcVal] : [...defVal];
    } else if (isPlainObject(defVal)) {
      if (srcVal === null) {
        out[key] = null;
      } else if (isPlainObject(srcVal)) {
        out[key] = mergeObjects(defVal, srcVal);
      } else {
        out[key] = mergeObjects(defVal, {});
      }
    } else {
      out[key] = srcVal;
    }
  }
  return out;
}

function deepMergeDefaults(saved) {
  const defaults = createDefaultState();
  if (!isPlainObject(saved)) return defaults;

  const merged = mergeObjects(defaults, saved);
  merged.schemaVersion = SCHEMA_VERSION;

  if (isPlainObject(saved.settings) && isPlainObject(saved.settings.windowPos)) {
    const { x, y } = saved.settings.windowPos;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      merged.settings.windowPos = { x: Math.round(x), y: Math.round(y) };
    } else {
      merged.settings.windowPos = null;
    }
  }

  merged.settings.restDays = Array.isArray(merged.settings.restDays)
    ? Array.from(new Set(merged.settings.restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
    : [0, 6];

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const rawRanges = Array.isArray(merged.settings.vacationRanges) ? merged.settings.vacationRanges : [];
  merged.settings.vacationRanges = rawRanges
    .filter((r) => r && typeof r.from === 'string' && dateRe.test(r.from) && (r.to === null || (typeof r.to === 'string' && dateRe.test(r.to))))
    .map((r) => ({ from: r.from, to: r.to === null ? null : r.to }))
    .slice(-100);
  if (merged.settings.vacationMode && !merged.settings.vacationRanges.some((r) => r.to === null)) {
    merged.settings.vacationRanges.push({ from: toLocalDateStr(new Date()), to: null });
  }

  merged.settings.reducedMotion = Boolean(merged.settings.reducedMotion);
  merged.settings.fontScale = ['normal', 'large', 'xlarge'].includes(merged.settings.fontScale)
    ? merged.settings.fontScale
    : 'normal';
  merged.settings.highContrast = Boolean(merged.settings.highContrast);
  if (saved.settings && saved.settings.onboardingDone !== undefined) {
    merged.settings.onboardingDone = Boolean(saved.settings.onboardingDone);
  } else {
    const hasPriorActivity =
      Number(merged.economy?.totalFocusMinutes || 0) > 0 ||
      (Array.isArray(saved.sessions) && saved.sessions.length > 0);
    merged.settings.onboardingDone = hasPriorActivity;
  }
  const rawBlocked = Array.isArray(saved.settings?.blockedUsers) ? saved.settings.blockedUsers : [];
  const seenBlocked = new Set();
  merged.settings.blockedUsers = rawBlocked
    .filter((b) => b && typeof b.userId === 'string' && b.userId.trim())
    .map((b) => ({
      userId: b.userId.trim().slice(0, 64),
      nickname: typeof b.nickname === 'string' && b.nickname.trim() ? b.nickname.trim().slice(0, 24) : 'Usuário',
      blockedAt: typeof b.blockedAt === 'string' ? b.blockedAt.slice(0, 40) : '',
    }))
    .filter((b) => {
      if (seenBlocked.has(b.userId)) return false;
      seenBlocked.add(b.userId);
      return true;
    })
    .slice(0, 100);
  if (!isPlainObject(merged.economy.milestones)) {
    merged.economy.milestones = { firstHourClaimed: false };
  }
  if (saved.economy?.milestones?.firstHourClaimed === undefined && Number(merged.economy.totalFocusMinutes || 0) >= 60) {
    merged.economy.milestones.firstHourClaimed = true;
  } else {
    merged.economy.milestones.firstHourClaimed = Boolean(merged.economy.milestones.firstHourClaimed);
  }
  merged.settings.dockOpen = Boolean(saved.settings?.dockOpen);
  merged.settings.dockTab = ['notes', 'chat', 'split'].includes(saved.settings?.dockTab)
    ? saved.settings.dockTab
    : 'notes';
  const defaultDockHeights = { '1x': 155, '2x': 210, '3x': 240, mini: 180 };
  const rawDockHeights = isPlainObject(saved.settings?.dockHeights) ? saved.settings.dockHeights : {};
  merged.settings.dockHeights = {
    '1x': Math.max(110, Math.min(560, Math.round(Number(rawDockHeights['1x'] ?? defaultDockHeights['1x']) || defaultDockHeights['1x']))),
    '2x': Math.max(110, Math.min(560, Math.round(Number(rawDockHeights['2x'] ?? defaultDockHeights['2x']) || defaultDockHeights['2x']))),
    '3x': Math.max(110, Math.min(560, Math.round(Number(rawDockHeights['3x'] ?? defaultDockHeights['3x']) || defaultDockHeights['3x']))),
    mini: Math.max(110, Math.min(560, Math.round(Number(rawDockHeights.mini ?? defaultDockHeights.mini) || defaultDockHeights.mini))),
  };
  merged.settings.audio.musicSource = merged.settings.audio.musicSource === 'embed' ? 'embed' : 'local';
  merged.settings.audio.embedUrl = typeof merged.settings.audio.embedUrl === 'string'
    ? merged.settings.audio.embedUrl.slice(0, 300)
    : '';

  const validConditions = new Set(['clear', 'cloudy', 'rain', 'snow']);
  const validSeasons = new Set(['auto', 'spring', 'summer', 'autumn', 'winter']);
  const rawWeather = isPlainObject(saved.settings && saved.settings.weather) ? saved.settings.weather : {};
  let cleanCity = null;
  if (
    isPlainObject(rawWeather.city)
    && Number.isFinite(Number(rawWeather.city.latitude))
    && Number.isFinite(Number(rawWeather.city.longitude))
    && typeof rawWeather.city.name === 'string'
    && rawWeather.city.name.trim()
  ) {
    cleanCity = {
      id: Number(rawWeather.city.id) || 0,
      name: rawWeather.city.name.trim().slice(0, 80),
      admin1: typeof rawWeather.city.admin1 === 'string' ? rawWeather.city.admin1.slice(0, 80) : '',
      country: typeof rawWeather.city.country === 'string' ? rawWeather.city.country.slice(0, 80) : '',
      countryCode: typeof rawWeather.city.countryCode === 'string' ? rawWeather.city.countryCode.slice(0, 8) : '',
      latitude: Number(rawWeather.city.latitude),
      longitude: Number(rawWeather.city.longitude),
      label: typeof rawWeather.city.label === 'string' && rawWeather.city.label.trim()
        ? rawWeather.city.label.trim().slice(0, 120)
        : rawWeather.city.name.trim().slice(0, 120),
    };
  }
  let cleanCached = null;
  if (isPlainObject(rawWeather.cached) && validConditions.has(rawWeather.cached.condition)) {
    cleanCached = {
      condition: rawWeather.cached.condition,
      wmoCode: Number.isFinite(Number(rawWeather.cached.wmoCode)) ? Number(rawWeather.cached.wmoCode) : 0,
      temperatureC: Number.isFinite(Number(rawWeather.cached.temperatureC))
        ? Math.round(Number(rawWeather.cached.temperatureC))
        : null,
      isDay: rawWeather.cached.isDay === undefined ? true : Boolean(rawWeather.cached.isDay),
      fetchedAt: Number.isFinite(Number(rawWeather.cached.fetchedAt)) ? Number(rawWeather.cached.fetchedAt) : 0,
    };
  }
  merged.settings.weather = {
    mode: rawWeather.mode === 'auto' ? 'auto' : 'manual',
    condition: validConditions.has(rawWeather.condition) ? rawWeather.condition : 'clear',
    seasonMode: validSeasons.has(rawWeather.seasonMode) ? rawWeather.seasonMode : 'auto',
    city: cleanCity,
    cached: cleanCached,
  };

  const validIds = new Set(SHOP_CATALOG.map((item) => item.id));
  const savedOwned = Array.isArray(merged.inventory.owned)
    ? merged.inventory.owned.filter((id) => validIds.has(id))
    : [];
  merged.inventory.owned = Array.from(new Set([...DEFAULT_OWNED, ...savedOwned]));

  const ownedSet = new Set(merged.inventory.owned);
  for (const slot of Object.keys(DEFAULT_EQUIPPED)) {
    const eqId = merged.inventory.equipped[slot];
    const catalogItem = SHOP_CATALOG.find((item) => item.id === eqId && item.slot === slot);
    if (!catalogItem || !ownedSet.has(eqId)) {
      merged.inventory.equipped[slot] = DEFAULT_EQUIPPED[slot];
    }
  }

  if (merged.economy.totalFocusMinutes >= DOG_UNLOCK_MINUTES) {
    merged.companions.dog.unlocked = true;
  }

  merged.sessions = Array.isArray(saved.sessions) ? saved.sessions.slice(-1000) : [];
  merged.currentTask = typeof saved.currentTask === 'string' ? saved.currentTask.slice(0, 120) : '';
  merged.notes = typeof saved.notes === 'string' ? saved.notes.slice(0, 20_000) : '';

  const rawSocial = isPlainObject(saved.social) ? saved.social : {};
  const rawApiUrl = typeof rawSocial.apiUrl === 'string' ? rawSocial.apiUrl.trim() : '';
  const cleanApiUrl = /^https?:\/\//i.test(rawApiUrl)
    ? rawApiUrl.replace(/\/+$/, '').slice(0, 200)
    : 'https://toca-foco-api.tocafoco.workers.dev';
  let cleanUser = null;
  if (isPlainObject(rawSocial.user) && typeof rawSocial.user.id === 'string' && rawSocial.user.id) {
    cleanUser = {
      id: rawSocial.user.id.slice(0, 64),
      email: typeof rawSocial.user.email === 'string' ? rawSocial.user.email.slice(0, 120) : '',
      nickname: typeof rawSocial.user.nickname === 'string' ? rawSocial.user.nickname.slice(0, 24) : 'Visitante',
      friendCode: typeof rawSocial.user.friendCode === 'string' ? rawSocial.user.friendCode.slice(0, 16) : '',
    };
  }
  merged.social = {
    apiUrl: cleanApiUrl,
    token: typeof rawSocial.token === 'string' ? rawSocial.token.slice(0, 1024) : '',
    user: cleanUser,
  };

  return merged;
}

function computeStage(xp) {
  const val = Math.max(0, Number(xp) || 0);
  if (val >= 600) return 4;
  if (val >= 240) return 3;
  if (val >= 60) return 2;
  return 1;
}

function evaluateCompanionCare(state, todayDateStr = toLocalDateStr(new Date())) {
  if (!state || !state.companions || !state.settings) return state;
  if (state.settings.vacationMode) return state;
  const lastDate = state.companions.lastActiveDate;
  if (!lastDate) return state;

  const lastMs = parseDateUtcMs(lastDate);
  const todayMs = parseDateUtcMs(todayDateStr);
  if (!Number.isFinite(lastMs) || !Number.isFinite(todayMs) || todayMs <= lastMs) {
    return state;
  }

  const restSet = new Set(Array.isArray(state.settings.restDays) ? state.settings.restDays : [0, 6]);
  let missedWorkDays = 0;
  for (let ms = lastMs + DAY_MS; ms < todayMs; ms += DAY_MS) {
    const weekday = new Date(ms).getUTCDay();
    if (!restSet.has(weekday)) {
      missedWorkDays += 1;
    }
  }

  if (missedWorkDays >= 3) {
    state.companions.cat.mood = 'bored';
    state.companions.plant.wilted = true;
    if (state.companions.dog && state.companions.dog.unlocked) {
      state.companions.dog.mood = 'bored';
    }
  }
  return state;
}

function recordFocusSession(state, payload = {}) {
  const minutesRaw = Number(payload.minutes) || 0;
  const completed = Boolean(payload.completed);
  const minutesInt = Math.floor(minutesRaw);

  // Gentle rule: sessions interrupted before 5 minutes award nothing
  if (!completed && minutesRaw < 5) {
    return {
      state,
      credited: false,
      coinsEarned: 0,
      xpGain: 0,
      leveledUp: false,
      dogUnlocked: false,
    };
  }

  const creditedMinutes = Math.max(1, minutesInt);
  const coinsEarned = creditedMinutes;
  const endedDate = payload.endedAt ? new Date(payload.endedAt) : new Date();
  const dateStr = toLocalDateStr(endedDate);

  state.economy.coins += coinsEarned;
  state.economy.totalFocusMinutes += creditedMinutes;
  if (completed) {
    state.economy.completedSessions += 1;
  } else {
    state.economy.partialSessions += 1;
  }

  let dogUnlocked = false;
  if (!state.companions.dog.unlocked && state.economy.totalFocusMinutes >= DOG_UNLOCK_MINUTES) {
    state.companions.dog.unlocked = true;
    dogUnlocked = true;
  }

  let firstHourUnlocked = false;
  if (!isPlainObject(state.economy.milestones)) {
    state.economy.milestones = { firstHourClaimed: false };
  }
  if (!state.economy.milestones.firstHourClaimed && state.economy.totalFocusMinutes >= 60) {
    state.economy.milestones.firstHourClaimed = true;
    state.economy.coins += 50;
    firstHourUnlocked = true;
  }

  // Focusing always cheers up companions and waters the plant
  state.companions.cat.mood = 'happy';
  state.companions.plant.wilted = false;
  if (state.companions.dog.unlocked) {
    state.companions.dog.mood = 'happy';
  }
  state.companions.lastActiveDate = dateStr;

  let xpGain = 0;
  let leveledUp = false;
  if (completed) {
    xpGain = creditedMinutes + 5;
    const prevCatStage = state.companions.cat.stage;
    const prevPlantStage = state.companions.plant.stage;
    const prevDogStage = state.companions.dog.stage;

    state.companions.cat.xp += xpGain;
    state.companions.plant.xp += xpGain;
    state.companions.cat.stage = computeStage(state.companions.cat.xp);
    state.companions.plant.stage = computeStage(state.companions.plant.xp);

    let dogLeveled = false;
    if (state.companions.dog.unlocked && !dogUnlocked) {
      state.companions.dog.xp += xpGain;
      state.companions.dog.stage = computeStage(state.companions.dog.xp);
      dogLeveled = state.companions.dog.stage > prevDogStage;
    }

    leveledUp =
      state.companions.cat.stage > prevCatStage ||
      state.companions.plant.stage > prevPlantStage ||
      dogLeveled;
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: dateStr,
    startedAt: payload.startedAt || endedDate.toISOString(),
    endedAt: endedDate.toISOString(),
    minutes: creditedMinutes,
    completed,
    coins: coinsEarned,
    task: typeof payload.task === 'string' ? payload.task.trim().slice(0, 120) : '',
  };
  state.sessions.push(entry);
  if (state.sessions.length > 1000) {
    state.sessions = state.sessions.slice(-1000);
  }

  return {
    state,
    credited: true,
    coinsEarned,
    xpGain,
    leveledUp,
    dogUnlocked,
    firstHourUnlocked,
    entry,
  };
}

function getShopCatalog() {
  return SHOP_CATALOG.map((item) => ({ ...item }));
}

function buyShopItem(state, itemId) {
  const item = SHOP_CATALOG.find((x) => x.id === itemId);
  if (!item) {
    return { ok: false, error: 'not_found', state };
  }
  if (state.inventory.owned.includes(item.id)) {
    return { ok: false, error: 'already_owned', state };
  }
  if (state.economy.coins < item.price) {
    return { ok: false, error: 'insufficient_coins', state };
  }
  state.economy.coins -= item.price;
  state.inventory.owned.push(item.id);
  state.inventory.equipped[item.slot] = item.id;
  return { ok: true, item, state };
}

function applyDevAction(state, action, now = new Date()) {
  if (!state) return { state: createDefaultState() };

  switch (action) {
    case 'add_coins': {
      state.economy.coins += 500;
      return { state, credited: false, coinsEarned: 500, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'simulate_session_25': {
      return recordFocusSession(state, {
        minutes: 25,
        completed: true,
        task: 'Teste 25m',
        endedAt: now.toISOString(),
      });
    }
    case 'simulate_session_120': {
      return recordFocusSession(state, {
        minutes: 120,
        completed: true,
        task: 'Teste 2h',
        endedAt: now.toISOString(),
      });
    }
    case 'unlock_dog': {
      const missing = Math.max(0, DOG_UNLOCK_MINUTES - (state.economy.totalFocusMinutes || 0));
      if (missing > 0) {
        return recordFocusSession(state, {
          minutes: missing,
          completed: true,
          task: 'Desbloqueio 10h',
          endedAt: now.toISOString(),
        });
      }
      const wasUnlocked = Boolean(state.companions.dog.unlocked);
      state.companions.dog.unlocked = true;
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: !wasUnlocked };
    }
    case 'cycle_stage': {
      const stageXp = [0, 60, 240, 600];
      const nextStage = (state.companions.cat.stage % 4) + 1;
      const targetXp = stageXp[nextStage - 1];
      state.companions.cat.stage = nextStage;
      state.companions.cat.xp = targetXp;
      state.companions.plant.stage = nextStage;
      state.companions.plant.xp = targetXp;
      if (state.companions.dog.unlocked) {
        state.companions.dog.stage = nextStage;
        state.companions.dog.xp = targetXp;
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: true, dogUnlocked: false, stage: nextStage };
    }
    case 'simulate_absence': {
      state.companions.lastActiveDate = toLocalDateStr(new Date(now.getTime() - 6 * DAY_MS));
      state.companions.cat.mood = 'bored';
      state.companions.plant.wilted = true;
      if (state.companions.dog.unlocked) {
        state.companions.dog.mood = 'bored';
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'heal_companions': {
      state.companions.lastActiveDate = toLocalDateStr(now);
      state.companions.cat.mood = 'happy';
      state.companions.plant.wilted = false;
      if (state.companions.dog.unlocked) {
        state.companions.dog.mood = 'happy';
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'seed_heatmap': {
      const offsets = [
        [0, 50], [1, 25], [2, 95], [3, 60], [5, 110], [6, 30], [8, 75],
        [10, 45], [12, 120], [15, 25], [18, 65], [21, 90], [24, 40], [27, 80],
      ];
      let coinsEarned = 0;
      let xpGain = 0;
      let leveledUp = false;
      let dogUnlocked = false;
      for (const [daysAgo, mins] of offsets) {
        const d = new Date(now.getTime() - daysAgo * DAY_MS);
        const res = recordFocusSession(state, {
          minutes: mins,
          completed: true,
          task: `Seed -${daysAgo}d`,
          endedAt: d.toISOString(),
        });
        coinsEarned += res.coinsEarned || 0;
        xpGain += res.xpGain || 0;
        if (res.leveledUp) leveledUp = true;
        if (res.dogUnlocked) dogUnlocked = true;
      }
      return { state, credited: true, coinsEarned, xpGain, leveledUp, dogUnlocked };
    }
    case 'reset_state': {
      const fresh = createDefaultState();
      if (state.settings) {
        fresh.settings.lang = state.settings.lang || 'pt-BR';
        fresh.settings.mode = state.settings.mode || '2x';
        fresh.settings.pixelMode = state.settings.pixelMode !== false;
      }
      return { state: fresh, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false, reset: true };
    }
    default:
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
  }
}

function equipShopItem(state, itemId) {
  const item = SHOP_CATALOG.find((x) => x.id === itemId);
  if (!item) {
    return { ok: false, error: 'not_found', state };
  }
  if (!state.inventory.owned.includes(item.id)) {
    return { ok: false, error: 'not_owned', state };
  }
  state.inventory.equipped[item.slot] = item.id;
  return { ok: true, item, state };
}

function applyDevAction(state, action, now = new Date()) {
  if (!state) return { state: createDefaultState() };

  switch (action) {
    case 'add_coins': {
      state.economy.coins += 500;
      return { state, credited: false, coinsEarned: 500, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'simulate_session_25': {
      return recordFocusSession(state, {
        minutes: 25,
        completed: true,
        task: 'Teste 25m',
        endedAt: now.toISOString(),
      });
    }
    case 'simulate_session_120': {
      return recordFocusSession(state, {
        minutes: 120,
        completed: true,
        task: 'Teste 2h',
        endedAt: now.toISOString(),
      });
    }
    case 'unlock_dog': {
      const missing = Math.max(0, DOG_UNLOCK_MINUTES - (state.economy.totalFocusMinutes || 0));
      if (missing > 0) {
        return recordFocusSession(state, {
          minutes: missing,
          completed: true,
          task: 'Desbloqueio 10h',
          endedAt: now.toISOString(),
        });
      }
      const wasUnlocked = Boolean(state.companions.dog.unlocked);
      state.companions.dog.unlocked = true;
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: !wasUnlocked };
    }
    case 'cycle_stage': {
      const stageXp = [0, 60, 240, 600];
      const nextStage = (state.companions.cat.stage % 4) + 1;
      const targetXp = stageXp[nextStage - 1];
      state.companions.cat.stage = nextStage;
      state.companions.cat.xp = targetXp;
      state.companions.plant.stage = nextStage;
      state.companions.plant.xp = targetXp;
      if (state.companions.dog.unlocked) {
        state.companions.dog.stage = nextStage;
        state.companions.dog.xp = targetXp;
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: true, dogUnlocked: false, stage: nextStage };
    }
    case 'simulate_absence': {
      state.companions.lastActiveDate = toLocalDateStr(new Date(now.getTime() - 6 * DAY_MS));
      state.companions.cat.mood = 'bored';
      state.companions.plant.wilted = true;
      if (state.companions.dog.unlocked) {
        state.companions.dog.mood = 'bored';
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'heal_companions': {
      state.companions.lastActiveDate = toLocalDateStr(now);
      state.companions.cat.mood = 'happy';
      state.companions.plant.wilted = false;
      if (state.companions.dog.unlocked) {
        state.companions.dog.mood = 'happy';
      }
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
    }
    case 'seed_heatmap': {
      const offsets = [
        [0, 50], [1, 25], [2, 95], [3, 60], [5, 110], [6, 30], [8, 75],
        [10, 45], [12, 120], [15, 25], [18, 65], [21, 90], [24, 40], [27, 80],
      ];
      let coinsEarned = 0;
      let xpGain = 0;
      let leveledUp = false;
      let dogUnlocked = false;
      for (const [daysAgo, mins] of offsets) {
        const d = new Date(now.getTime() - daysAgo * DAY_MS);
        const res = recordFocusSession(state, {
          minutes: mins,
          completed: true,
          task: `Seed -${daysAgo}d`,
          endedAt: d.toISOString(),
        });
        coinsEarned += res.coinsEarned || 0;
        xpGain += res.xpGain || 0;
        if (res.leveledUp) leveledUp = true;
        if (res.dogUnlocked) dogUnlocked = true;
      }
      return { state, credited: true, coinsEarned, xpGain, leveledUp, dogUnlocked };
    }
    case 'reset_state': {
      const fresh = createDefaultState();
      if (state.settings) {
        fresh.settings.lang = state.settings.lang || 'pt-BR';
        fresh.settings.mode = state.settings.mode || '2x';
        fresh.settings.pixelMode = state.settings.pixelMode !== false;
      }
      return { state: fresh, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false, reset: true };
    }
    default:
      return { state, credited: false, coinsEarned: 0, xpGain: 0, leveledUp: false, dogUnlocked: false };
  }
}

function tryReadJson(targetPath) {
  if (!fs.existsSync(targetPath)) return null;
  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function loadState(filePath, todayDateStr = toLocalDateStr(new Date())) {
  const primary = tryReadJson(filePath);
  const parsed = primary || tryReadJson(`${filePath}.bak`);
  const merged = deepMergeDefaults(parsed);
  return evaluateCompanionCare(merged, todayDateStr);
}

function saveStateAtomic(filePath, state) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  const tmpPath = `${filePath}.tmp`;
  const bakPath = `${filePath}.bak`;
  const payload = JSON.stringify(state, null, 2);

  fs.writeFileSync(tmpPath, payload, 'utf8');
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, bakPath);
  }
  fs.renameSync(tmpPath, filePath);
}

function updateVacationRanges(ranges = [], prevEnabled = false, nextEnabled = false, todayDateStr = toLocalDateStr(new Date())) {
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const list = Array.isArray(ranges)
    ? ranges
        .filter((r) => r && typeof r.from === 'string' && dateRe.test(r.from))
        .map((r) => ({ from: r.from, to: r.to && typeof r.to === 'string' && dateRe.test(r.to) ? r.to : null }))
    : [];

  if (!prevEnabled && nextEnabled) {
    if (!list.some((r) => r.to === null)) {
      list.push({ from: todayDateStr, to: null });
    }
  } else if (prevEnabled && !nextEnabled) {
    for (const r of list) {
      if (r.to === null) {
        r.to = todayDateStr;
      }
    }
  }
  return list.slice(-100);
}

module.exports = {
  SCHEMA_VERSION,
  DOG_UNLOCK_MINUTES,
  SHOP_CATALOG,
  toLocalDateStr,
  createDefaultState,
  deepMergeDefaults,
  computeStage,
  evaluateCompanionCare,
  recordFocusSession,
  getShopCatalog,
  buyShopItem,
  equipShopItem,
  applyDevAction,
  updateVacationRanges,
  loadState,
  saveStateAtomic,
};
