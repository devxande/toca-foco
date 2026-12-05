const fs = require('fs');
const path = require('path');

const SCHEMA_VERSION = 1;
const DAY_MS = 24 * 60 * 60 * 1000;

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
      restDays: [0, 6],
      focusMin: 25,
      shortBreakMin: 5,
      longBreakMin: 15,
      cyclesBeforeLongBreak: 4,
      notifyWindows: true,
      notifySound: true,
      windowPos: null,
      audio: {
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
    },
    companions: {
      cat: { stage: 1, xp: 0, mood: 'happy' },
      plant: { stage: 1, xp: 0, wilted: false },
      lastActiveDate: null,
    },
    sessions: [],
    currentTask: '',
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
      // Allow nullable object fields such as windowPos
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

  // Handle nullable settings.windowPos explicitly since default is null
  if (isPlainObject(saved.settings) && isPlainObject(saved.settings.windowPos)) {
    const { x, y } = saved.settings.windowPos;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      merged.settings.windowPos = { x: Math.round(x), y: Math.round(y) };
    } else {
      merged.settings.windowPos = null;
    }
  }

  // Clamp restDays to valid weekday ints 0..6
  merged.settings.restDays = Array.isArray(merged.settings.restDays)
    ? Array.from(new Set(merged.settings.restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
    : [0, 6];

  merged.sessions = Array.isArray(saved.sessions) ? saved.sessions.slice(-1000) : [];
  merged.currentTask = typeof saved.currentTask === 'string' ? saved.currentTask.slice(0, 120) : '';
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

  // Focusing always cheers up companions and waters the plant
  state.companions.cat.mood = 'happy';
  state.companions.plant.wilted = false;
  state.companions.lastActiveDate = dateStr;

  let xpGain = 0;
  let leveledUp = false;
  if (completed) {
    xpGain = creditedMinutes + 5;
    const prevCatStage = state.companions.cat.stage;
    const prevPlantStage = state.companions.plant.stage;

    state.companions.cat.xp += xpGain;
    state.companions.plant.xp += xpGain;
    state.companions.cat.stage = computeStage(state.companions.cat.xp);
    state.companions.plant.stage = computeStage(state.companions.plant.xp);

    leveledUp =
      state.companions.cat.stage > prevCatStage ||
      state.companions.plant.stage > prevPlantStage;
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
    entry,
  };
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

module.exports = {
  SCHEMA_VERSION,
  toLocalDateStr,
  createDefaultState,
  deepMergeDefaults,
  computeStage,
  evaluateCompanionCare,
  recordFocusSession,
  loadState,
  saveStateAtomic,
};
