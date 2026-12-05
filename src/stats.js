/**
 * Pure statistics & 84-day focus heatmap helper for Rumm Foco Phase 2A.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function toLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateUtcMs(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function utcMsToDateStr(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDailyTotalsMap(sessions = []) {
  const totals = new Map();
  for (const s of sessions) {
    if (!s || !s.date) continue;
    const mins = Math.max(0, Number(s.minutes) || 0);
    if (mins <= 0) continue;
    totals.set(s.date, (totals.get(s.date) || 0) + mins);
  }
  return totals;
}

export function computeStatsSummary(sessions = [], todayDateStr = toLocalDateStr(new Date())) {
  const daily = buildDailyTotalsMap(sessions);
  const todayMs = parseDateUtcMs(todayDateStr);

  const todayMinutes = daily.get(todayDateStr) || 0;

  // Last 7 days inclusive (today and 6 preceding days)
  let weekMinutes = 0;
  if (Number.isFinite(todayMs)) {
    for (let i = 0; i < 7; i++) {
      weekMinutes += daily.get(utcMsToDateStr(todayMs - i * DAY_MS)) || 0;
    }
  }

  let totalMinutes = 0;
  let completedCount = 0;
  for (const s of sessions) {
    if (!s) continue;
    totalMinutes += Math.max(0, Number(s.minutes) || 0);
    if (s.completed) completedCount += 1;
  }

  // Consecutive focus days ending today (or yesterday if today not yet focused)
  let currentStreak = 0;
  if (Number.isFinite(todayMs)) {
    let cursorMs = daily.get(todayDateStr) > 0 ? todayMs : todayMs - DAY_MS;
    while (daily.get(utcMsToDateStr(cursorMs)) > 0) {
      currentStreak += 1;
      cursorMs -= DAY_MS;
    }
  }

  return {
    todayMinutes,
    weekMinutes,
    totalMinutes,
    completedCount,
    currentStreak,
  };
}

export function buildHeatmapGrid(sessions = [], todayDateStr = toLocalDateStr(new Date()), days = 84) {
  const daily = buildDailyTotalsMap(sessions);
  const todayMs = parseDateUtcMs(todayDateStr);
  if (!Number.isFinite(todayMs)) return [];

  const grid = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = utcMsToDateStr(todayMs - i * DAY_MS);
    const minutes = daily.get(date) || 0;
    let level = 0;
    if (minutes >= 120) level = 4;
    else if (minutes >= 60) level = 3;
    else if (minutes >= 25) level = 2;
    else if (minutes >= 1) level = 1;
    grid.push({ date, minutes, level });
  }
  return grid;
}

export function getRecentSessions(sessions = [], limit = 8) {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];
  return sessions.slice(-limit).reverse();
}
