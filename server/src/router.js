import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  generateFriendCode,
  generateRoomCode,
  sha256Hex,
  generateResetCode,
  constantTimeEqual,
  sanitizeRoomSnapshot,
} from './auth.js';
import { sendPasswordResetEmail } from './email.js';

const MAX_BODY_BYTES = 16_384;
const ONLINE_TTL_MS = 150_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CURRENT_TERMS_VERSION = '2026-12';

function computeOnline(lastSeenAt, nowMs = Date.now()) {
  if (!lastSeenAt) return false;
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return false;
  return (nowMs - ts) <= ONLINE_TTL_MS;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function logEvent(event, extra = {}) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...extra }));
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request) {
  const lenHeader = Number(request.headers.get('content-length') || 0);
  if (lenHeader > MAX_BODY_BYTES) {
    return { error: 'payload_too_large' };
  }
  const reader = request.body ? request.body.getReader() : null;
  if (!reader) return { data: {} };

  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      return { error: 'payload_too_large' };
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }

  const text = new TextDecoder().decode(merged).trim();
  if (!text) return { data: {} };
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { error: 'invalid_json' };
    }
    return { data };
  } catch {
    return { error: 'invalid_json' };
  }
}

function getBearerToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get('X-Forwarded-For') || '';
  const first = xff.split(',')[0].trim();
  return first || 'unknown';
}

async function checkRateLimit(db, bucket, limit, windowMs, nowMs = Date.now()) {
  const nextReset = nowMs + windowMs;
  const row = await db.prepare(
    `INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(bucket) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= ? THEN excluded.reset_at ELSE rate_limits.reset_at END
     RETURNING count, reset_at`
  ).bind(bucket, nextReset, nowMs, nowMs).first();

  if (Math.random() < 0.01) {
    await db.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(nowMs).run().catch(() => {});
  }

  if (row && Number(row.count) > limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((Number(row.reset_at) - nowMs) / 1000)),
    };
  }
  return { allowed: true };
}

async function requireUser(request, env) {
  if (!env || !env.JWT_SECRET) {
    return { errorResp: jsonResponse({ error: 'server_misconfigured' }, 500) };
  }
  const token = getBearerToken(request);
  const claims = await verifyJwt(token, env.JWT_SECRET);
  if (!claims || !claims.sub || claims.aud) {
    return { errorResp: jsonResponse({ error: 'unauthorized' }, 401) };
  }
  const user = await env.DB.prepare(
    'SELECT id, email, nickname, friend_code, room_json, created_at, updated_at, last_seen_at, is_focusing, token_version, suspended_at, terms_accepted_at, terms_version FROM users WHERE id = ?'
  ).bind(claims.sub).first();

  if (!user) {
    return { errorResp: jsonResponse({ error: 'unauthorized' }, 401) };
  }
  if (Number(claims.tv ?? 0) !== Number(user.token_version || 0)) {
    return { errorResp: jsonResponse({ error: 'unauthorized' }, 401) };
  }
  if (user.suspended_at) {
    return { errorResp: jsonResponse({ error: 'account_suspended' }, 403) };
  }
  return { user };
}

function formatPublicProfile(row, nowMs = Date.now()) {
  let room = sanitizeRoomSnapshot({});
  try {
    room = sanitizeRoomSnapshot(JSON.parse(row.room_json || '{}'));
  } catch {
    room = sanitizeRoomSnapshot({});
  }
  const isOnline = computeOnline(row.last_seen_at, nowMs);
  return {
    id: row.id,
    nickname: row.nickname,
    friendCode: row.friend_code,
    room,
    updatedAt: row.updated_at,
    lastSeenAt: row.last_seen_at || null,
    isOnline,
    isFocusing: isOnline ? Boolean(row.is_focusing) : false,
  };
}

export async function computeCommunityStats(db, nowMs = Date.now()) {
  const updatedAt = new Date(nowMs).toISOString();
  const row = await db.prepare(
    `SELECT COUNT(*) AS members,
            COALESCE(SUM(
              MIN(
                MAX(0, CAST(COALESCE(json_extract(room_json, '$.totalFocusMinutes'), 0) AS INTEGER)),
                CAST(MAX(0, (julianday(?) - julianday(created_at)) * 16 * 60) AS INTEGER)
              )
            ), 0) AS total_focus_minutes
     FROM users
     WHERE suspended_at IS NULL`
  ).bind(updatedAt).first();
  const members = Math.max(0, Number(row?.members) || 0);
  const totalFocusMinutes = Math.max(0, Number(row?.total_focus_minutes) || 0);
  return {
    members,
    totalFocusMinutes,
    totalFocusHours: Math.floor(totalFocusMinutes / 60),
    updatedAt,
  };
}

async function writeCommunityStatsCache(db, stats) {
  try {
    await db.prepare(
      `INSERT INTO community_stats_cache (id, members, total_focus_minutes, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         members = excluded.members,
         total_focus_minutes = excluded.total_focus_minutes,
         updated_at = excluded.updated_at`
    ).bind(stats.members, stats.totalFocusMinutes, stats.updatedAt).run();
  } catch {
    // Ignore if cache table is unavailable in minimal mocks
  }
}

async function kickUserFromAllRooms(env, userId) {
  if (!env || !userId) return;
  const roomCodes = new Set();
  if (env.DB) {
    try {
      const hosted = await env.DB.prepare(
        'SELECT code FROM study_rooms WHERE host_user_id = ?'
      ).bind(userId).all();
      for (const r of hosted?.results || []) {
        if (r?.code) roomCodes.add(r.code);
      }
    } catch {
      // Best-effort hosted rooms lookup
    }
    try {
      const present = await env.DB.prepare(
        'SELECT room_code AS code FROM room_presence WHERE user_id = ?'
      ).bind(userId).all();
      for (const r of present?.results || []) {
        if (r?.code) roomCodes.add(r.code);
      }
    } catch {
      // Best-effort room_presence lookup
    }
  }

  if (env.STUDY_ROOM && typeof env.STUDY_ROOM.getByName === 'function') {
    for (const code of roomCodes) {
      try {
        await env.STUDY_ROOM.getByName(code).fetch(
          new Request(`https://do.internal/internal/kick/${encodeURIComponent(userId)}`, { method: 'POST' })
        );
      } catch {
        // Best-effort socket kick
      }
    }
  }

  if (env.DB) {
    try {
      await env.DB.prepare('DELETE FROM room_presence WHERE user_id = ?').bind(userId).run();
    } catch {
      // Best-effort presence cleanup
    }
  }
}

export async function suspendUser(env, userId, nowMs = Date.now()) {
  if (!env || !env.DB || !userId) return null;
  const suspendedAt = new Date(nowMs).toISOString();
  await env.DB.prepare(
    'UPDATE users SET suspended_at = ?, token_version = token_version + 1 WHERE id = ?'
  ).bind(suspendedAt, userId).run();
  await kickUserFromAllRooms(env, userId);
  return { ok: true, userId, suspendedAt };
}

export async function runScheduledMaintenance(env, nowMs = Date.now()) {
  if (!env || !env.DB) return null;

  const stats = await computeCommunityStats(env.DB, nowMs);
  await writeCommunityStatsCache(env.DB, stats);

  const cutoff180Iso = new Date(nowMs - 180 * 86_400_000).toISOString();
  const reportsRes = await env.DB.prepare(
    'DELETE FROM chat_reports WHERE created_at < ?'
  ).bind(cutoff180Iso).run();
  const purgedReports = Number(reportsRes?.meta?.changes || 0);

  const resetsRes = await env.DB.prepare(
    'DELETE FROM password_resets WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)'
  ).bind(nowMs, nowMs - 7 * 86_400_000).run();
  const purgedResets = Number(resetsRes?.meta?.changes || 0);

  const rateLimitsRes = await env.DB.prepare(
    'DELETE FROM rate_limits WHERE reset_at < ?'
  ).bind(nowMs).run();
  const purgedRateLimits = Number(rateLimitsRes?.meta?.changes || 0);

  const cutoff30Iso = new Date(nowMs - 30 * 86_400_000).toISOString();
  let purgedPresence = 0;
  try {
    const presenceRes = await env.DB.prepare(
      'DELETE FROM room_presence WHERE connected_at < ?'
    ).bind(cutoff30Iso).run();
    purgedPresence = Number(presenceRes?.meta?.changes || 0);
  } catch {
    // Ignore if room_presence table is absent in legacy mocks
  }

  const staleRoomsRes = await env.DB.prepare(
    'SELECT code FROM study_rooms WHERE COALESCE(last_active_at, created_at) < ? ORDER BY COALESCE(last_active_at, created_at) ASC LIMIT 200'
  ).bind(cutoff30Iso).all();
  const codesToDelete = [];
  const touchIso = new Date(nowMs).toISOString();
  for (const r of staleRoomsRes?.results || []) {
    let resp = null;
    if (env.STUDY_ROOM && typeof env.STUDY_ROOM.getByName === 'function') {
      try {
        resp = await env.STUDY_ROOM.getByName(r.code).fetch(
          new Request('https://do.internal/internal/purge', { method: 'POST' })
        );
      } catch {
        // Best-effort DO purge
      }
    }
    if (resp?.status === 409) {
      try {
        await env.DB.prepare('UPDATE study_rooms SET last_active_at = ? WHERE code = ?')
          .bind(touchIso, r.code).run();
      } catch {
        // Best-effort active room touch
      }
    } else {
      codesToDelete.push(r.code);
    }
  }

  let purgedRooms = 0;
  for (let i = 0; i < codesToDelete.length; i += 50) {
    const chunk = codesToDelete.slice(i, i + 50);
    const stmts = chunk.map((code) =>
      env.DB.prepare('DELETE FROM study_rooms WHERE code = ?').bind(code)
    );
    const batchRes = await env.DB.batch(stmts);
    for (const res of batchRes || []) {
      purgedRooms += res?.meta && 'changes' in res.meta ? Number(res.meta.changes || 0) : 1;
    }
  }

  logEvent('maintenance_completed', {
    purgedReports,
    purgedResets,
    purgedRateLimits,
    purgedPresence,
    purgedRooms,
    members: stats.members,
    totalFocusMinutes: stats.totalFocusMinutes,
  });

  return {
    purgedReports,
    purgedResets,
    purgedRateLimits,
    purgedPresence,
    purgedRooms,
    stats,
  };
}

export async function handleApiRequest(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (request.method === 'GET' && path === '/api/health') {
    return jsonResponse({ ok: true, service: 'toca-foco-api' });
  }
  if (request.method === 'GET' && (path === '/privacy' || path === '/privacy.html')) {
    return Response.redirect('https://toca-foco.pages.dev/privacy.html', 301);
  }
  if (request.method === 'GET' && (path === '/terms' || path === '/terms.html')) {
    return Response.redirect('https://toca-foco.pages.dev/terms.html', 301);
  }

  if (!env || !env.DB || !env.JWT_SECRET) {
    logEvent('config_error', { hasDb: Boolean(env?.DB), hasJwtSecret: Boolean(env?.JWT_SECRET) });
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  // GET /api/stats/community (public aggregate metrics)
  if (request.method === 'GET' && path === '/api/stats/community') {
    const nowMs = Date.now();
    let cached = null;
    try {
      cached = await env.DB.prepare(
        'SELECT members, total_focus_minutes, updated_at FROM community_stats_cache WHERE id = 1'
      ).first();
    } catch {
      cached = null;
    }

    const cachedTs = cached?.updated_at ? Date.parse(cached.updated_at) : NaN;
    let totalFocusMinutes;
    let totalFocusHours;
    let members;

    if (cached && Number.isFinite(cachedTs) && (nowMs - cachedTs) < 300_000) {
      members = Math.max(0, Number(cached.members) || 0);
      totalFocusMinutes = Math.max(0, Number(cached.total_focus_minutes) || 0);
      totalFocusHours = Math.floor(totalFocusMinutes / 60);
    } else {
      const stats = await computeCommunityStats(env.DB, nowMs);
      await writeCommunityStatsCache(env.DB, stats);
      members = stats.members;
      totalFocusMinutes = stats.totalFocusMinutes;
      totalFocusHours = stats.totalFocusHours;
    }

    return jsonResponse(
      { ok: true, totalFocusMinutes, totalFocusHours, members },
      200,
      { 'Cache-Control': 'public, max-age=300' }
    );
  }

  // GET /api/rooms/:code/ws (authenticated via short-lived aud:'ws' ticket)
  const wsMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{3,24})\/ws$/);
  if (request.method === 'GET' && wsMatch) {
    if (!env.STUDY_ROOM) {
      return jsonResponse({ error: 'rooms_unavailable' }, 503);
    }
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return jsonResponse({ error: 'upgrade_required' }, 426);
    }
    const roomCode = wsMatch[1].toUpperCase();
    const ticket = (url.searchParams.get('ticket') || '').trim();
    const claims = await verifyJwt(ticket, env.JWT_SECRET);
    if (!claims || !claims.sub || claims.aud !== 'ws' || String(claims.room || '').toUpperCase() !== roomCode) {
      return jsonResponse({ error: 'invalid_ws_ticket' }, 401);
    }

    const currentUser = await env.DB.prepare(
      'SELECT id, email, nickname, friend_code, room_json, created_at, updated_at, last_seen_at, is_focusing, token_version, suspended_at FROM users WHERE id = ?'
    ).bind(claims.sub).first();
    if (!currentUser) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }
    if (Number(claims.tv ?? 0) !== Number(currentUser.token_version || 0)) {
      return jsonResponse({ error: 'unauthorized' }, 401);
    }
    if (currentUser.suspended_at) {
      return jsonResponse({ error: 'account_suspended' }, 403);
    }

    const hostRow = await env.DB.prepare(
      `SELECT r.host_user_id, u.nickname AS host_nickname, u.friend_code AS host_friend_code
       FROM study_rooms r
       JOIN users u ON u.id = r.host_user_id
       WHERE r.code = ?`
    ).bind(roomCode).first();

    if (!hostRow || !hostRow.host_user_id) {
      return jsonResponse({ error: 'room_not_found' }, 404);
    }

    const nowIso = new Date().toISOString();
    try {
      await env.DB.prepare('UPDATE study_rooms SET last_active_at = ? WHERE code = ?')
        .bind(nowIso, roomCode).run();
    } catch {
      // Best-effort last_active_at touch
    }
    try {
      await env.DB.prepare(
        'INSERT OR REPLACE INTO room_presence (user_id, room_code, connected_at) VALUES (?, ?, ?)'
      ).bind(currentUser.id, roomCode, nowIso).run();
    } catch {
      // Best-effort room_presence upsert
    }

    const stub = env.STUDY_ROOM.getByName(roomCode);

    const headers = new Headers(request.headers);
    headers.set('X-Room-Code', roomCode);
    headers.set('X-User-Id', currentUser.id);
    headers.set('X-User-Nickname', encodeURIComponent(currentUser.nickname));
    headers.set('X-User-FriendCode', currentUser.friend_code);
    headers.set('X-User-Token-Version', String(Number(currentUser.token_version) || 0));
    headers.set('X-Room-Host-Id', hostRow.host_user_id);
    headers.set('X-Room-Host-Nickname', encodeURIComponent(hostRow.host_nickname || 'Host'));
    headers.set('X-Room-Host-FriendCode', hostRow.host_friend_code || '');

    const forwarded = new Request(request.url, {
      method: request.method,
      headers,
    });
    return stub.fetch(forwarded);
  }

  // POST /api/auth/register
  if (request.method === 'POST' && path === '/api/auth/register') {
    const ipLimit = await checkRateLimit(env.DB, `reg:ip:${getClientIp(request)}`, 5, 15 * 60_000);
    if (!ipLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: ipLimit.retryAfterSec }, 429);
    }

    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    const nickname = String(data.nickname || '').trim().slice(0, 24);
    const room = sanitizeRoomSnapshot(data.room || {});

    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ error: 'invalid_email' }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return jsonResponse({ error: 'weak_password' }, 400);
    }
    if (nickname.length < 2) {
      return jsonResponse({ error: 'invalid_nickname' }, 400);
    }
    if (data.acceptedTerms !== true) {
      return jsonResponse({ error: 'terms_required' }, 400);
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      return jsonResponse({ error: 'email_in_use' }, 409);
    }

    const pbkdf2Start = performance.now();
    const { saltHex, hashHex } = await hashPassword(password);
    const pbkdf2Ms = Math.round((performance.now() - pbkdf2Start) * 100) / 100;
    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    let friendCode = generateFriendCode();

    for (let attempt = 0; attempt < 5; attempt++) {
      const conflict = await env.DB.prepare('SELECT id FROM users WHERE friend_code = ?').bind(friendCode).first();
      if (!conflict) break;
      friendCode = generateFriendCode();
    }

    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, password_salt, nickname, friend_code, room_json, created_at, updated_at, last_seen_at, is_focusing, terms_accepted_at, terms_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).bind(id, email, hashHex, saltHex, nickname, friendCode, JSON.stringify(room), nowIso, nowIso, nowIso, nowIso, CURRENT_TERMS_VERSION).run();

    const token = await signJwt({ sub: id, tv: 0 }, env.JWT_SECRET);
    logEvent('auth_timing', { route: '/api/auth/register', pbkdf2Ms });
    logEvent('auth_register', { userId: id, friendCode });
    return jsonResponse({
      token,
      user: {
        id,
        email,
        nickname,
        friendCode,
        room,
        termsAccepted: true,
        termsVersion: CURRENT_TERMS_VERSION,
        requiredTermsVersion: CURRENT_TERMS_VERSION,
      },
    }, 201);
  }

  // POST /api/auth/login
  if (request.method === 'POST' && path === '/api/auth/login') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');

    const ip = getClientIp(request);
    const ipLimit = await checkRateLimit(env.DB, `login:ip:${ip}`, 10, 15 * 60_000);
    if (!ipLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: ipLimit.retryAfterSec }, 429);
    }
    if (email) {
      const emailHash = await sha256Hex(email);
      const ipEmailLimit = await checkRateLimit(env.DB, `login:ip_email:${ip}:${emailHash}`, 10, 15 * 60_000);
      if (!ipEmailLimit.allowed) {
        return jsonResponse({ error: 'rate_limited', retryAfterSec: ipEmailLimit.retryAfterSec }, 429);
      }
      const emailLimit = await checkRateLimit(env.DB, `login:email:${emailHash}`, 30, 15 * 60_000);
      if (!emailLimit.allowed) {
        return jsonResponse({ error: 'rate_limited', retryAfterSec: emailLimit.retryAfterSec }, 429);
      }
    }

    if (!email || !password) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    const user = await env.DB.prepare(
      'SELECT id, email, password_hash, password_salt, nickname, friend_code, room_json, updated_at, last_seen_at, is_focusing, token_version, suspended_at, terms_accepted_at, terms_version FROM users WHERE email = ?'
    ).bind(email).first();

    const pbkdf2Start = performance.now();
    const passwordOk = user ? await verifyPassword(password, user.password_salt, user.password_hash) : false;
    const pbkdf2Ms = Math.round((performance.now() - pbkdf2Start) * 100) / 100;
    if (user) {
      logEvent('auth_timing', { route: '/api/auth/login', pbkdf2Ms });
    }
    if (!user || !passwordOk || user.suspended_at) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(nowIso, user.id).run();
    user.last_seen_at = nowIso;

    const token = await signJwt({ sub: user.id, tv: Number(user.token_version) || 0 }, env.JWT_SECRET);
    logEvent('auth_login', { userId: user.id });
    const pub = formatPublicProfile(user);
    return jsonResponse({
      token,
      user: {
        id: user.id,
        email: user.email,
        nickname: pub.nickname,
        friendCode: pub.friendCode,
        room: pub.room,
        termsAccepted: Boolean(user.terms_accepted_at),
        termsVersion: user.terms_version || null,
        requiredTermsVersion: CURRENT_TERMS_VERSION,
      },
    });
  }

  // POST /api/auth/forgot-password
  if (request.method === 'POST' && path === '/api/auth/forgot-password') {
    const ipLimit = await checkRateLimit(env.DB, `forgot:ip:${getClientIp(request)}`, 5, 15 * 60_000);
    if (!ipLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: ipLimit.retryAfterSec }, 429);
    }

    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ error: 'invalid_email' }, 400);
    }

    const emailHash = await sha256Hex(email);
    const emailLimit = await checkRateLimit(env.DB, `forgot:email:${emailHash}`, 3, 15 * 60_000);
    if (!emailLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: emailLimit.retryAfterSec }, 429);
    }

    const locale = typeof data.locale === 'string' ? data.locale.trim().slice(0, 16) : 'pt-BR';
    const deliveryConfigured = Boolean(
      env.RESEND_API_KEY || (env.EMAIL && typeof env.EMAIL.send === 'function')
    );

    const user = await env.DB.prepare(
      'SELECT id, email, nickname FROM users WHERE email = ?'
    ).bind(email).first();

    if (user) {
      const code = generateResetCode();
      const codeHash = await sha256Hex(code);
      const nowMs = Date.now();
      const expiresAt = nowMs + 15 * 60 * 1000;
      const resetId = crypto.randomUUID();

      await env.DB.batch([
        env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(nowMs, user.id),
        env.DB.prepare(
          `INSERT INTO password_resets (id, user_id, code_hash, expires_at, used_at, created_at)
           VALUES (?, ?, ?, ?, NULL, ?)`
        ).bind(resetId, user.id, codeHash, expiresAt, nowMs),
      ]);

      const sendRes = await sendPasswordResetEmail(env, { to: user.email, nickname: user.nickname, code, locale });
      logEvent('password_reset_requested', { userId: user.id, provider: sendRes.provider, sent: sendRes.sent });
    }

    return jsonResponse({
      ok: true,
      delivery: deliveryConfigured ? 'configured' : 'not_configured',
    });
  }

  // POST /api/auth/reset-password
  if (request.method === 'POST' && path === '/api/auth/reset-password') {
    const ipLimit = await checkRateLimit(env.DB, `reset:ip:${getClientIp(request)}`, 10, 15 * 60_000);
    if (!ipLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: ipLimit.retryAfterSec }, 429);
    }

    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    const code = String(data.code || '').trim();
    const newPassword = String(data.newPassword || '');

    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ error: 'invalid_email' }, 400);
    }

    const emailHash = await sha256Hex(email);
    const emailLimit = await checkRateLimit(env.DB, `reset:email:${emailHash}`, 5, 15 * 60_000);
    if (!emailLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: emailLimit.retryAfterSec }, 429);
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return jsonResponse({ error: 'weak_password' }, 400);
    }
    if (!/^\d{6}$/.test(code)) {
      return jsonResponse({ error: 'invalid_reset_code' }, 400);
    }

    const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (!user) {
      return jsonResponse({ error: 'invalid_reset_code' }, 400);
    }

    const nowMs = Date.now();
    const resetRow = await env.DB.prepare(
      `SELECT id, code_hash, expires_at, attempts
       FROM password_resets
       WHERE user_id = ? AND used_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC
       LIMIT 1`
    ).bind(user.id, nowMs).first();

    const codeHash = await sha256Hex(code);
    if (!resetRow) {
      return jsonResponse({ error: 'invalid_reset_code' }, 400);
    }
    if (!constantTimeEqual(resetRow.code_hash, codeHash)) {
      await env.DB.prepare(
        `UPDATE password_resets
         SET attempts = attempts + 1,
             used_at = CASE WHEN attempts + 1 >= 5 THEN ? ELSE used_at END
         WHERE id = ?`
      ).bind(nowMs, resetRow.id).run();
      return jsonResponse({ error: 'invalid_reset_code' }, 400);
    }

    const { saltHex, hashHex } = await hashPassword(newPassword);
    const nowIso = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?')
        .bind(hashHex, saltHex, nowIso, user.id),
      env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').bind(nowMs, resetRow.id),
    ]);

    await kickUserFromAllRooms(env, user.id);

    logEvent('password_reset_completed', { userId: user.id });
    return jsonResponse({ ok: true });
  }

  // Authenticated REST routes below
  const auth = await requireUser(request, env);
  if (auth.errorResp) return auth.errorResp;
  const currentUser = auth.user;

  // GET /api/me
  if (request.method === 'GET' && path === '/api/me') {
    const pub = formatPublicProfile(currentUser);
    return jsonResponse({
      user: {
        id: currentUser.id,
        email: currentUser.email,
        nickname: pub.nickname,
        friendCode: pub.friendCode,
        room: pub.room,
        termsAccepted: Boolean(currentUser.terms_accepted_at),
        termsVersion: currentUser.terms_version || null,
        requiredTermsVersion: CURRENT_TERMS_VERSION,
      },
    });
  }

  // POST /api/me/accept-terms
  if (request.method === 'POST' && path === '/api/me/accept-terms') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);
    if (data.acceptedTerms !== true) {
      return jsonResponse({ error: 'terms_required' }, 400);
    }
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'UPDATE users SET terms_accepted_at = ?, terms_version = ?, updated_at = ? WHERE id = ?'
    ).bind(nowIso, CURRENT_TERMS_VERSION, nowIso, currentUser.id).run();
    return jsonResponse({
      ok: true,
      termsAccepted: true,
      termsAcceptedAt: nowIso,
      termsVersion: CURRENT_TERMS_VERSION,
    });
  }

  // DELETE /api/me (LGPD account deletion)
  if (request.method === 'DELETE' && path === '/api/me') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const password = String(data.password || '');
    if (!password) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }
    const creds = await env.DB.prepare(
      'SELECT password_hash, password_salt FROM users WHERE id = ?'
    ).bind(currentUser.id).first();
    if (!creds || !(await verifyPassword(password, creds.password_salt, creds.password_hash))) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    await kickUserFromAllRooms(env, currentUser.id);

    if (env.STUDY_ROOM && typeof env.STUDY_ROOM.getByName === 'function') {
      try {
        const hostedRooms = await env.DB.prepare(
          'SELECT code FROM study_rooms WHERE host_user_id = ?'
        ).bind(currentUser.id).all();
        for (const r of hostedRooms?.results || []) {
          try {
            await env.STUDY_ROOM.getByName(r.code).fetch(
              new Request('https://do.internal/internal/purge?force=1', { method: 'POST' })
            );
          } catch {
            // Best-effort DO purge on account deletion
          }
        }
      } catch {
        // Best-effort DO purge on account deletion
      }
    }

    const emailHash = await sha256Hex(String(currentUser.email || '').trim().toLowerCase());
    await env.DB.batch([
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(currentUser.id),
      env.DB.prepare('DELETE FROM rate_limits WHERE bucket IN (?, ?, ?, ?, ?, ?, ?)').bind(
        `friend_add:user:${currentUser.id}`,
        `room_create:user:${currentUser.id}`,
        `report:user:${currentUser.id}`,
        `ws_ticket:user:${currentUser.id}`,
        `login:email:${emailHash}`,
        `forgot:email:${emailHash}`,
        `reset:email:${emailHash}`
      ),
    ]);
    logEvent('account_deleted', { userId: currentUser.id });
    return jsonResponse({ ok: true });
  }

  // PUT /api/me/room
  if (request.method === 'PUT' && path === '/api/me/room') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const cleanRoom = sanitizeRoomSnapshot(data.room || data);
    const nextNickname = typeof data.nickname === 'string' && data.nickname.trim().length >= 2
      ? data.nickname.trim().slice(0, 24)
      : currentUser.nickname;
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'UPDATE users SET nickname = ?, room_json = ?, updated_at = ? WHERE id = ?'
    ).bind(nextNickname, JSON.stringify(cleanRoom), nowIso, currentUser.id).run();

    return jsonResponse({ ok: true, nickname: nextNickname, room: cleanRoom });
  }

  // POST /api/me/presence
  if (request.method === 'POST' && path === '/api/me/presence') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    if (data.online === false) {
      await env.DB.prepare(
        'UPDATE users SET last_seen_at = NULL, is_focusing = 0 WHERE id = ?'
      ).bind(currentUser.id).run();
      return jsonResponse({ ok: true, isOnline: false, isFocusing: false, lastSeenAt: null });
    }

    const focusingInt = data.isFocusing ? 1 : 0;
    const prevSeenMs = currentUser.last_seen_at ? Date.parse(currentUser.last_seen_at) : 0;
    const ageMs = Number.isFinite(prevSeenMs) && prevSeenMs > 0 ? (Date.now() - prevSeenMs) : Infinity;
    if (Boolean(currentUser.is_focusing) === Boolean(focusingInt) && ageMs >= 0 && ageMs < 45_000) {
      return jsonResponse({
        ok: true,
        skipped: true,
        isOnline: true,
        isFocusing: Boolean(focusingInt),
        lastSeenAt: currentUser.last_seen_at,
      });
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'UPDATE users SET last_seen_at = ?, is_focusing = ? WHERE id = ?'
    ).bind(nowIso, focusingInt, currentUser.id).run();

    return jsonResponse({
      ok: true,
      skipped: false,
      isOnline: true,
      isFocusing: Boolean(focusingInt),
      lastSeenAt: nowIso,
    });
  }

  // POST /api/reports (chat moderation)
  if (request.method === 'POST' && path === '/api/reports') {
    const repLimit = await checkRateLimit(env.DB, `report:user:${currentUser.id}`, 10, 15 * 60_000);
    if (!repLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: repLimit.retryAfterSec }, 429);
    }

    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const reportedUserId = String(data.reportedUserId || '').trim().slice(0, 64);
    const reportedNickname = String(data.reportedNickname || '').trim().slice(0, 24);
    const roomCode = String(data.roomCode || '').trim().toUpperCase().slice(0, 24);
    const messageText = String(data.messageText || '').trim().slice(0, 240);
    const rawMsgId = data.messageId;
    const parsedMsgId = rawMsgId !== undefined && rawMsgId !== null && rawMsgId !== '' ? Number(rawMsgId) : null;
    const messageId = Number.isInteger(parsedMsgId) && parsedMsgId > 0 ? parsedMsgId : null;
    const validReasons = new Set(['spam', 'harassment', 'inappropriate', 'other']);
    const reason = validReasons.has(data.reason) ? data.reason : 'other';

    let finalReportedUserId = reportedUserId;
    let finalReportedNickname = reportedNickname;
    let finalMessageText = messageText;
    let finalMessageId = null;
    let verified = 0;

    if (roomCode && messageId && env.STUDY_ROOM) {
      try {
        const stub = env.STUDY_ROOM.getByName(roomCode);
        const msgResp = await stub.fetch(
          new Request('https://do.internal/internal/message/' + encodeURIComponent(String(messageId)))
        );
        if (msgResp && msgResp.ok) {
          const payload = await msgResp.json();
          const msg = payload && payload.message;
          if (msg && msg.kind === 'chat' && msg.userId) {
            finalReportedUserId = String(msg.userId).trim().slice(0, 64);
            finalReportedNickname = String(msg.nickname || '').trim().slice(0, 24);
            finalMessageText = String(msg.text || '').trim().slice(0, 240);
            finalMessageId = Number.isInteger(Number(msg.id)) ? Number(msg.id) : messageId;
            verified = 1;
          }
        }
      } catch {
        // Fall through to unverified check
      }
    }

    if (!finalReportedUserId) {
      return jsonResponse({ error: 'invalid_report' }, 400);
    }
    if (finalReportedUserId === currentUser.id) {
      return jsonResponse({ error: 'cannot_report_self' }, 400);
    }

    if (!verified) {
      const targetExists = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
        .bind(finalReportedUserId).first();
      if (!targetExists) {
        return jsonResponse({ error: 'user_not_found' }, 404);
      }
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO chat_reports (id, reporter_id, reported_user_id, reported_nickname, room_code, message_text, message_id, verified, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      currentUser.id,
      finalReportedUserId,
      finalReportedNickname,
      roomCode,
      finalMessageText,
      finalMessageId,
      verified,
      reason,
      nowIso
    ).run();

    logEvent('chat_report_created', {
      id,
      reporterId: currentUser.id,
      reportedUserId: finalReportedUserId,
      verified: Boolean(verified),
      reason,
    });
    return jsonResponse({ ok: true, id, verified: Boolean(verified) }, 201);
  }

  // GET /api/friends
  if (request.method === 'GET' && path === '/api/friends') {
    const res = await env.DB.prepare(
      `SELECT u.id, u.nickname, u.friend_code, u.room_json, u.updated_at, u.last_seen_at, u.is_focusing
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ?
       ORDER BY u.nickname ASC`
    ).bind(currentUser.id).all();

    const friends = (res.results || []).map(formatPublicProfile);
    return jsonResponse({ friends });
  }

  // POST /api/friends/add (2-step friend request, auto-accepts reverse request)
  if (request.method === 'POST' && path === '/api/friends/add') {
    const reqLimit = await checkRateLimit(env.DB, `friend_add:user:${currentUser.id}`, 20, 15 * 60_000);
    if (!reqLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: reqLimit.retryAfterSec }, 429);
    }

    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const code = String(data.friendCode || '').trim().toUpperCase();
    if (!code) return jsonResponse({ error: 'friend_not_found' }, 404);

    const target = await env.DB.prepare(
      'SELECT id, nickname, friend_code, room_json, updated_at, last_seen_at, is_focusing FROM users WHERE friend_code = ?'
    ).bind(code).first();

    if (!target) {
      return jsonResponse({ error: 'friend_not_found' }, 404);
    }
    if (target.id === currentUser.id) {
      return jsonResponse({ error: 'cannot_add_self' }, 400);
    }

    const existingFriend = await env.DB.prepare(
      'SELECT 1 AS ok FROM friendships WHERE user_id = ? AND friend_id = ?'
    ).bind(currentUser.id, target.id).first();
    if (existingFriend) {
      return jsonResponse({ ok: true, status: 'already_friends', friend: formatPublicProfile(target) });
    }

    const nowIso = new Date().toISOString();
    const reverseReq = await env.DB.prepare(
      'SELECT from_id FROM friend_requests WHERE from_id = ? AND to_id = ?'
    ).bind(target.id, currentUser.id).first();

    if (reverseReq) {
      await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(currentUser.id, target.id, nowIso),
        env.DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(target.id, currentUser.id, nowIso),
        env.DB.prepare('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').bind(target.id, currentUser.id, currentUser.id, target.id),
      ]);
      logEvent('friend_added', { userId: currentUser.id, friendId: target.id });
      return jsonResponse({ ok: true, status: 'accepted', friend: formatPublicProfile(target) });
    }

    await env.DB.prepare(
      'INSERT OR IGNORE INTO friend_requests (from_id, to_id, created_at) VALUES (?, ?, ?)'
    ).bind(currentUser.id, target.id, nowIso).run();

    logEvent('friend_requested', { userId: currentUser.id, toId: target.id });
    return jsonResponse({
      ok: true,
      status: 'requested',
      target: {
        id: target.id,
        nickname: target.nickname,
        friendCode: target.friend_code,
      },
    });
  }

  // GET /api/friends/requests
  if (request.method === 'GET' && path === '/api/friends/requests') {
    const incRes = await env.DB.prepare(
      `SELECT u.id, u.nickname, u.friend_code, fr.created_at
       FROM friend_requests fr
       JOIN users u ON u.id = fr.from_id
       WHERE fr.to_id = ?
       ORDER BY fr.created_at DESC`
    ).bind(currentUser.id).all();
    const outRes = await env.DB.prepare(
      `SELECT u.id, u.nickname, u.friend_code, fr.created_at
       FROM friend_requests fr
       JOIN users u ON u.id = fr.to_id
       WHERE fr.from_id = ?
       ORDER BY fr.created_at DESC`
    ).bind(currentUser.id).all();

    return jsonResponse({
      incoming: (incRes.results || []).map((r) => ({
        id: r.id,
        nickname: r.nickname,
        friendCode: r.friend_code,
        createdAt: r.created_at,
      })),
      outgoing: (outRes.results || []).map((r) => ({
        id: r.id,
        nickname: r.nickname,
        friendCode: r.friend_code,
        createdAt: r.created_at,
      })),
    });
  }

  // POST /api/friends/requests/:fromId/accept
  const acceptMatch = path.match(/^\/api\/friends\/requests\/([^/]+)\/accept$/);
  if (request.method === 'POST' && acceptMatch) {
    const fromId = decodeURIComponent(acceptMatch[1]).trim();
    const reqRow = await env.DB.prepare(
      'SELECT from_id FROM friend_requests WHERE from_id = ? AND to_id = ?'
    ).bind(fromId, currentUser.id).first();
    if (!reqRow) {
      return jsonResponse({ error: 'request_not_found' }, 404);
    }

    const sender = await env.DB.prepare(
      'SELECT id, nickname, friend_code, room_json, updated_at, last_seen_at, is_focusing FROM users WHERE id = ?'
    ).bind(fromId).first();
    if (!sender) {
      return jsonResponse({ error: 'request_not_found' }, 404);
    }

    const nowIso = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(currentUser.id, fromId, nowIso),
      env.DB.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(fromId, currentUser.id, nowIso),
      env.DB.prepare('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)').bind(fromId, currentUser.id, currentUser.id, fromId),
    ]);

    logEvent('friend_added', { userId: currentUser.id, friendId: fromId });
    return jsonResponse({ ok: true, friend: formatPublicProfile(sender) });
  }

  // DELETE /api/friends/requests/:userId
  if (request.method === 'DELETE' && path.startsWith('/api/friends/requests/')) {
    const otherId = decodeURIComponent(path.slice('/api/friends/requests/'.length)).trim();
    if (!otherId) return jsonResponse({ error: 'not_found' }, 404);

    await env.DB.prepare(
      'DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)'
    ).bind(currentUser.id, otherId, otherId, currentUser.id).run();

    return jsonResponse({ ok: true });
  }

  // DELETE /api/friends/:id
  if (request.method === 'DELETE' && path.startsWith('/api/friends/')) {
    const friendId = decodeURIComponent(path.slice('/api/friends/'.length)).trim();
    if (!friendId) return jsonResponse({ error: 'not_found' }, 404);

    await env.DB.prepare(
      'DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)'
    ).bind(currentUser.id, friendId, friendId, currentUser.id).run();

    return jsonResponse({ ok: true });
  }

  // GET /api/visit/:friendCode (restricted to accepted friends or self)
  if (request.method === 'GET' && path.startsWith('/api/visit/')) {
    const code = decodeURIComponent(path.slice('/api/visit/'.length)).trim().toUpperCase();
    const target = await env.DB.prepare(
      'SELECT id, nickname, friend_code, room_json, updated_at, last_seen_at, is_focusing FROM users WHERE friend_code = ?'
    ).bind(code).first();

    if (!target) {
      return jsonResponse({ error: 'friend_not_found' }, 404);
    }
    if (target.id !== currentUser.id) {
      const friendship = await env.DB.prepare(
        'SELECT 1 AS ok FROM friendships WHERE user_id = ? AND friend_id = ?'
      ).bind(currentUser.id, target.id).first();
      if (!friendship) {
        return jsonResponse({ error: 'not_friends' }, 403);
      }
    }
    return jsonResponse({ profile: formatPublicProfile(target) });
  }

  // POST /api/rooms
  if (request.method === 'POST' && path === '/api/rooms') {
    const roomLimit = await checkRateLimit(env.DB, `room_create:user:${currentUser.id}`, 15, 15 * 60_000);
    if (!roomLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: roomLimit.retryAfterSec }, 429);
    }

    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const conflict = await env.DB.prepare('SELECT code FROM study_rooms WHERE code = ?').bind(code).first();
      if (!conflict) break;
      code = generateRoomCode();
    }
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'INSERT INTO study_rooms (code, host_user_id, created_at, last_active_at) VALUES (?, ?, ?, ?)'
    ).bind(code, currentUser.id, nowIso, nowIso).run();
    await env.DB.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(nowIso, currentUser.id).run();

    const host = formatPublicProfile({ ...currentUser, last_seen_at: nowIso });
    logEvent('room_created', { userId: currentUser.id, code });
    return jsonResponse({ code, host }, 201);
  }

  // POST /api/rooms/:code/ticket (60s stateless WS ticket)
  const ticketMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{3,24})\/ticket$/);
  if (request.method === 'POST' && ticketMatch) {
    const ticketLimit = await checkRateLimit(env.DB, `ws_ticket:user:${currentUser.id}`, 30, 15 * 60_000);
    if (!ticketLimit.allowed) {
      return jsonResponse({ error: 'rate_limited', retryAfterSec: ticketLimit.retryAfterSec }, 429);
    }

    const roomCode = ticketMatch[1].toUpperCase();
    const roomRow = await env.DB.prepare(
      'SELECT code FROM study_rooms WHERE code = ?'
    ).bind(roomCode).first();
    if (!roomRow) {
      return jsonResponse({ error: 'room_not_found' }, 404);
    }
    try {
      await env.DB.prepare('UPDATE study_rooms SET last_active_at = ? WHERE code = ?')
        .bind(new Date().toISOString(), roomCode).run();
    } catch {
      // Best-effort last_active_at touch
    }
    const ticket = await signJwt(
      { sub: currentUser.id, room: roomCode, aud: 'ws', tv: Number(currentUser.token_version) || 0 },
      env.JWT_SECRET,
      60
    );
    return jsonResponse({ ticket, expiresInSec: 60 });
  }

  // GET /api/rooms/:code
  const roomMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{3,24})$/);
  if (request.method === 'GET' && roomMatch) {
    const roomCode = roomMatch[1].toUpperCase();
    const row = await env.DB.prepare(
      `SELECT r.code, r.created_at AS room_created_at,
              u.id, u.nickname, u.friend_code, u.room_json, u.updated_at, u.last_seen_at, u.is_focusing
       FROM study_rooms r
       JOIN users u ON u.id = r.host_user_id
       WHERE r.code = ?`
    ).bind(roomCode).first();

    if (!row) {
      return jsonResponse({ error: 'room_not_found' }, 404);
    }
    return jsonResponse({ code: row.code, host: formatPublicProfile(row) });
  }

  return jsonResponse({ error: 'not_found' }, 404);
}
