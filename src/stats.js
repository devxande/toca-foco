/**
 * Pure statistics & 84-day focus heatmap helper for Toca Foco Phase 2A.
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

function isDateInVacationRanges(dateStr, vacationRanges = []) {
  if (!Array.isArray(vacationRanges) || vacationRanges.length === 0) return false;
  for (const r of vacationRanges) {
    if (!r || typeof r.from !== 'string') continue;
    if (dateStr >= r.from && (r.to === null || r.to === undefined || dateStr <= r.to)) {
      return true;
    }
  }
  return false;
}

export function computeStatsSummary(sessions = [], todayDateStr = toLocalDateStr(new Date()), options = {}) {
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

  // Gentle consecutive focus days: skips configured restDays and recorded vacationRanges
  let currentStreak = 0;
  if (Number.isFinite(todayMs) && daily.size > 0) {
    const restSet = new Set(Array.isArray(options.restDays) ? options.restDays : []);
    const vacationRanges = Array.isArray(options.vacationRanges) ? options.vacationRanges : [];

    let earliestMs = Infinity;
    for (const dateKey of daily.keys()) {
      const ms = parseDateUtcMs(dateKey);
      if (Number.isFinite(ms) && ms < earliestMs) {
        earliestMs = ms;
      }
    }

    if (Number.isFinite(earliestMs)) {
      for (let cursorMs = todayMs; cursorMs >= earliestMs; cursorMs -= DAY_MS) {
        const dStr = utcMsToDateStr(cursorMs);
        if ((daily.get(dStr) || 0) > 0) {
          currentStreak += 1;
          continue;
        }
        if (dStr === todayDateStr) {
          continue;
        }
        const weekday = new Date(cursorMs).getUTCDay();
        if (restSet.has(weekday) || isDateInVacationRanges(dStr, vacationRanges)) {
          continue;
        }
        break;
      }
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
