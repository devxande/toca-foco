import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  generateFriendCode,
  generateRoomCode,
  sanitizeRoomSnapshot,
} from './auth.js';

const MAX_BODY_BYTES = 16_384;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function logEvent(event, extra = {}) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...extra }));
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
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

function getBearerToken(request, url) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return (url.searchParams.get('token') || '').trim();
}

async function requireUser(request, url, env) {
  if (!env || !env.JWT_SECRET) {
    return { errorResp: jsonResponse({ error: 'server_misconfigured' }, 500) };
  }
  const token = getBearerToken(request, url);
  const claims = await verifyJwt(token, env.JWT_SECRET);
  if (!claims || !claims.sub) {
    return { errorResp: jsonResponse({ error: 'unauthorized' }, 401) };
  }
  const user = await env.DB.prepare(
    'SELECT id, email, nickname, friend_code, room_json, created_at, updated_at FROM users WHERE id = ?'
  ).bind(claims.sub).first();

  if (!user) {
    return { errorResp: jsonResponse({ error: 'unauthorized' }, 401) };
  }
  return { user };
}

function formatPublicProfile(row) {
  let room = sanitizeRoomSnapshot({});
  try {
    room = sanitizeRoomSnapshot(JSON.parse(row.room_json || '{}'));
  } catch {
    room = sanitizeRoomSnapshot({});
  }
  return {
    id: row.id,
    nickname: row.nickname,
    friendCode: row.friend_code,
    room,
    updatedAt: row.updated_at,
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

  if (!env || !env.DB || !env.JWT_SECRET) {
    logEvent('config_error', { hasDb: Boolean(env?.DB), hasJwtSecret: Boolean(env?.JWT_SECRET) });
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  // POST /api/auth/register
  if (request.method === 'POST' && path === '/api/auth/register') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    const nickname = String(data.nickname || '').trim().slice(0, 24);
    const room = sanitizeRoomSnapshot(data.room || {});

    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ error: 'invalid_email' }, 400);
    }
    if (password.length < 6 || password.length > 128) {
      return jsonResponse({ error: 'weak_password' }, 400);
    }
    if (nickname.length < 2) {
      return jsonResponse({ error: 'invalid_nickname' }, 400);
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      return jsonResponse({ error: 'email_in_use' }, 409);
    }

    const { saltHex, hashHex } = await hashPassword(password);
    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    let friendCode = generateFriendCode();

    for (let attempt = 0; attempt < 5; attempt++) {
      const conflict = await env.DB.prepare('SELECT id FROM users WHERE friend_code = ?').bind(friendCode).first();
      if (!conflict) break;
      friendCode = generateFriendCode();
    }

    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, password_salt, nickname, friend_code, room_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, email, hashHex, saltHex, nickname, friendCode, JSON.stringify(room), nowIso, nowIso).run();

    const token = await signJwt({ sub: id }, env.JWT_SECRET);
    logEvent('auth_register', { userId: id, friendCode });
    return jsonResponse({
      token,
      user: { id, email, nickname, friendCode, room },
    }, 201);
  }

  // POST /api/auth/login
  if (request.method === 'POST' && path === '/api/auth/login') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    if (!email || !password) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    const user = await env.DB.prepare(
      'SELECT id, email, password_hash, password_salt, nickname, friend_code, room_json, updated_at FROM users WHERE email = ?'
    ).bind(email).first();

    if (!user || !(await verifyPassword(password, user.password_salt, user.password_hash))) {
      return jsonResponse({ error: 'invalid_credentials' }, 401);
    }

    const token = await signJwt({ sub: user.id }, env.JWT_SECRET);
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
      },
    });
  }

  // Authenticated routes below
  const auth = await requireUser(request, url, env);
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
      },
    });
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

  // GET /api/friends
  if (request.method === 'GET' && path === '/api/friends') {
    const res = await env.DB.prepare(
      `SELECT u.id, u.nickname, u.friend_code, u.room_json, u.updated_at
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ?
       ORDER BY u.nickname ASC`
    ).bind(currentUser.id).all();

    const friends = (res.results || []).map(formatPublicProfile);
    return jsonResponse({ friends });
  }

  // POST /api/friends/add
  if (request.method === 'POST' && path === '/api/friends/add') {
    const { data, error } = await readJsonBody(request);
    if (error) return jsonResponse({ error }, 400);

    const code = String(data.friendCode || '').trim().toUpperCase();
    if (!code) return jsonResponse({ error: 'friend_not_found' }, 404);

    const target = await env.DB.prepare(
      'SELECT id, nickname, friend_code, room_json, updated_at FROM users WHERE friend_code = ?'
    ).bind(code).first();

    if (!target) {
      return jsonResponse({ error: 'friend_not_found' }, 404);
    }
    if (target.id === currentUser.id) {
      return jsonResponse({ error: 'cannot_add_self' }, 400);
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
    ).bind(currentUser.id, target.id, nowIso).run();
    await env.DB.prepare(
      'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
    ).bind(target.id, currentUser.id, nowIso).run();

    logEvent('friend_added', { userId: currentUser.id, friendId: target.id });
    return jsonResponse({ ok: true, friend: formatPublicProfile(target) });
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

  // GET /api/visit/:friendCode
  if (request.method === 'GET' && path.startsWith('/api/visit/')) {
    const code = decodeURIComponent(path.slice('/api/visit/'.length)).trim().toUpperCase();
    const target = await env.DB.prepare(
      'SELECT id, nickname, friend_code, room_json, updated_at FROM users WHERE friend_code = ?'
    ).bind(code).first();

    if (!target) {
      return jsonResponse({ error: 'friend_not_found' }, 404);
    }
    return jsonResponse({ profile: formatPublicProfile(target) });
  }

  // POST /api/rooms
  if (request.method === 'POST' && path === '/api/rooms') {
    const code = generateRoomCode();
    logEvent('room_created', { userId: currentUser.id, code });
    return jsonResponse({ code }, 201);
  }

  // GET /api/rooms/:code/ws
  const wsMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]{3,24})\/ws$/);
  if (request.method === 'GET' && wsMatch) {
    if (!env.STUDY_ROOM) {
      return jsonResponse({ error: 'rooms_unavailable' }, 503);
    }
    const roomCode = wsMatch[1].toUpperCase();
    const stub = env.STUDY_ROOM.getByName(roomCode);

    const headers = new Headers(request.headers);
    headers.set('X-User-Id', currentUser.id);
    headers.set('X-User-Nickname', currentUser.nickname);
    headers.set('X-User-FriendCode', currentUser.friend_code);

    const forwarded = new Request(request.url, {
      method: request.method,
      headers,
    });
    return stub.fetch(forwarded);
  }

  return jsonResponse({ error: 'not_found' }, 404);
}
