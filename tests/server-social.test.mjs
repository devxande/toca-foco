import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { handleApiRequest } from '../server/src/router.js';

function createD1Adapter(db) {
  return {
    prepare(sql) {
      let boundArgs = [];
      const stmtApi = {
        bind(...args) {
          boundArgs = args;
          return stmtApi;
        },
        async first() {
          const stmt = db.prepare(sql);
          const row = stmt.get(...boundArgs);
          return row === undefined ? null : row;
        },
        async all() {
          const stmt = db.prepare(sql);
          const results = stmt.all(...boundArgs);
          return { results };
        },
        async run() {
          const stmt = db.prepare(sql);
          const info = stmt.run(...boundArgs);
          return { success: true, meta: info };
        },
      };
      return stmtApi;
    },
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const results = [];
        for (const s of stmts) {
          results.push(await s.run());
        }
        db.exec('COMMIT');
        return results;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function setupTestEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  const m1 = fs.readFileSync(path.resolve('server/migrations/0001_init.sql'), 'utf8');
  const m2 = fs.readFileSync(path.resolve('server/migrations/0002_presence_and_rooms.sql'), 'utf8');
  const m3 = fs.readFileSync(path.resolve('server/migrations/0003_friend_requests_and_security.sql'), 'utf8');
  const m4 = fs.readFileSync(path.resolve('server/migrations/0004_password_resets_and_reports.sql'), 'utf8');
  db.exec(m1);
  db.exec(m2);
  db.exec(m3);
  db.exec(m4);

  const forwardedRequests = [];
  const env = {
    JWT_SECRET: 'test-super-secret-jwt-key-123456',
    DB: createD1Adapter(db),
    STUDY_ROOM: {
      getByName(name) {
        return {
          async fetch(req) {
            forwardedRequests.push({
              roomCode: name,
              headers: Object.fromEntries(req.headers.entries()),
            });
            return Response.json({ ok: true, roomCode: name });
          },
        };
      },
    },
  };

  return { db, env, forwardedRequests };
}

async function apiReq(env, method, pathname, { token = '', body = undefined, ip = '127.0.0.1' } = {}) {
  const headers = { 'CF-Connecting-IP': ip };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const req = new Request(`https://example.test${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const res = await handleApiRequest(req, env);
  const data = await res.json();
  return { status: res.status, data };
}

test('health endpoint returns ok', async () => {
  const { env } = setupTestEnv();
  const res = await apiReq(env, 'GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
});

test('presence heartbeat, TTL expiry, and friend visit online/offline states', async () => {
  const { db, env } = setupTestEnv();

  const aliceReg = await apiReq(env, 'POST', '/api/auth/register', {
    body: {
      email: 'alice@example.com',
      password: 'password123',
      nickname: 'Alice',
      room: { mood: 'night', equipped: { rug: 'rug_starlight' } },
    },
  });
  assert.equal(aliceReg.status, 201);
  const aliceToken = aliceReg.data.token;
  const aliceCode = aliceReg.data.user.friendCode;

  const bobReg = await apiReq(env, 'POST', '/api/auth/register', {
    body: {
      email: 'bob@example.com',
      password: 'password123',
      nickname: 'Bob',
      room: { mood: 'morning' },
    },
  });
  assert.equal(bobReg.status, 201);
  const bobToken = bobReg.data.token;

  // Bob sends friend request to Alice (not friends yet -> visit returns 403 not_friends)
  const addRes = await apiReq(env, 'POST', '/api/friends/add', {
    token: bobToken,
    body: { friendCode: aliceCode },
  });
  assert.equal(addRes.status, 200);
  assert.equal(addRes.data.status, 'requested');

  const blockedVisit = await apiReq(env, 'GET', `/api/visit/${aliceCode}`, { token: bobToken });
  assert.equal(blockedVisit.status, 403);
  assert.equal(blockedVisit.data.error, 'not_friends');

  // Alice sees incoming request and accepts atomically
  const reqsAlice = await apiReq(env, 'GET', '/api/friends/requests', { token: aliceToken });
  assert.equal(reqsAlice.status, 200);
  assert.equal(reqsAlice.data.incoming.length, 1);
  assert.equal(reqsAlice.data.incoming[0].id, bobReg.data.user.id);

  const acceptRes = await apiReq(env, 'POST', `/api/friends/requests/${bobReg.data.user.id}/accept`, {
    token: aliceToken,
    body: {},
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.data.ok, true);
  assert.equal(acceptRes.data.friend.isOnline, true);
  assert.equal(acceptRes.data.friend.isFocusing, false);

  // Alice starts focusing
  const presFocus = await apiReq(env, 'POST', '/api/me/presence', {
    token: aliceToken,
    body: { isFocusing: true, online: true },
  });
  assert.equal(presFocus.status, 200);
  assert.equal(presFocus.data.isOnline, true);
  assert.equal(presFocus.data.isFocusing, true);

  // Bob visits Alice while online + focusing
  const visitOnline = await apiReq(env, 'GET', `/api/visit/${aliceCode}`, { token: bobToken });
  assert.equal(visitOnline.status, 200);
  assert.equal(visitOnline.data.profile.isOnline, true);
  assert.equal(visitOnline.data.profile.isFocusing, true);
  assert.equal(visitOnline.data.profile.room.equipped.rug, 'rug_starlight');

  // Friends list shows Alice online & focusing
  const friendsRes = await apiReq(env, 'GET', '/api/friends', { token: bobToken });
  assert.equal(friendsRes.status, 200);
  assert.equal(friendsRes.data.friends.length, 1);
  assert.equal(friendsRes.data.friends[0].isOnline, true);
  assert.equal(friendsRes.data.friends[0].isFocusing, true);

  // Simulate 120s ago (still within 150s TTL -> online)
  const recentIso = new Date(Date.now() - 120_000).toISOString();
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(recentIso, aliceReg.data.user.id);

  const visitWithinTtl = await apiReq(env, 'GET', `/api/visit/${aliceCode}`, { token: bobToken });
  assert.equal(visitWithinTtl.status, 200);
  assert.equal(visitWithinTtl.data.profile.isOnline, true);
  assert.equal(visitWithinTtl.data.profile.isFocusing, true);

  // Simulate TTL expiry (> 150s ago -> offline)
  const expiredIso = new Date(Date.now() - 180_000).toISOString();
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(expiredIso, aliceReg.data.user.id);

  const visitStale = await apiReq(env, 'GET', `/api/visit/${aliceCode}`, { token: bobToken });
  assert.equal(visitStale.status, 200);
  assert.equal(visitStale.data.profile.isOnline, false);
  assert.equal(visitStale.data.profile.isFocusing, false);

  // Alice explicitly logs out / goes offline
  await apiReq(env, 'POST', '/api/me/presence', {
    token: aliceToken,
    body: { isFocusing: false, online: false },
  });
  const visitOff = await apiReq(env, 'GET', `/api/visit/${aliceCode}`, { token: bobToken });
  assert.equal(visitOff.data.profile.isOnline, false);
  assert.equal(visitOff.data.profile.lastSeenAt, null);
});

test('study room creation persists host, GET /api/rooms/:code returns host room, WS forwards encoded headers', async () => {
  const { env, forwardedRequests } = setupTestEnv();

  const hostReg = await apiReq(env, 'POST', '/api/auth/register', {
    body: {
      email: 'joao@example.com',
      password: 'password123',
      nickname: 'João Café',
      room: { mood: 'sunset', weather: 'rain', season: 'autumn', equipped: { lamp: 'lamp_mushroom' } },
    },
  });
  assert.equal(hostReg.status, 201);
  const hostToken = hostReg.data.token;

  const guestReg = await apiReq(env, 'POST', '/api/auth/register', {
    body: {
      email: 'maria@example.com',
      password: 'password123',
      nickname: 'Maria',
    },
  });
  const guestToken = guestReg.data.token;

  // Create study room (8-char code)
  const createRes = await apiReq(env, 'POST', '/api/rooms', { token: hostToken, body: {} });
  assert.equal(createRes.status, 201);
  assert.match(createRes.data.code, /^SALA-[A-Z0-9]{8}$/);
  assert.equal(createRes.data.host.id, hostReg.data.user.id);
  assert.equal(createRes.data.host.nickname, 'João Café');
  assert.equal(createRes.data.host.room.equipped.lamp, 'lamp_mushroom');

  // Unknown room returns 404
  const notFoundRes = await apiReq(env, 'GET', '/api/rooms/SALA-00000000', { token: guestToken });
  assert.equal(notFoundRes.status, 404);
  assert.equal(notFoundRes.data.error, 'room_not_found');

  // Guest fetches host room metadata
  const getRoomRes = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}`, { token: guestToken });
  assert.equal(getRoomRes.status, 200);
  assert.equal(getRoomRes.data.code, createRes.data.code);
  assert.equal(getRoomRes.data.host.id, hostReg.data.user.id);
  assert.equal(getRoomRes.data.host.room.mood, 'sunset');
  assert.equal(getRoomRes.data.host.room.equipped.lamp, 'lamp_mushroom');

  // Mint short-lived WS ticket
  const ticketRes = await apiReq(env, 'POST', `/api/rooms/${createRes.data.code}/ticket`, { token: guestToken, body: {} });
  assert.equal(ticketRes.status, 200);
  assert.equal(ticketRes.data.expiresInSec, 60);
  const wsTicket = ticketRes.data.ticket;

  // REST route MUST reject WS ticket; WS route MUST reject 30d REST token & wrong-room ticket
  const restWithTicket = await apiReq(env, 'GET', '/api/me', { token: wsTicket });
  assert.equal(restWithTicket.status, 401);
  const wsWithRestToken = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}/ws?ticket=${encodeURIComponent(guestToken)}`);
  assert.equal(wsWithRestToken.status, 401);
  assert.equal(wsWithRestToken.data.error, 'invalid_ws_ticket');
  const wsWrongRoom = await apiReq(env, 'GET', `/api/rooms/SALA-OTHER123/ws?ticket=${encodeURIComponent(wsTicket)}`);
  assert.equal(wsWrongRoom.status, 401);

  // Unknown room ticket returns 404
  const ticketNotFound = await apiReq(env, 'POST', '/api/rooms/SALA-NOPE1234/ticket', { token: guestToken, body: {} });
  assert.equal(ticketNotFound.status, 404);
  assert.equal(forwardedRequests.length, 0);

  // Guest connects to WS endpoint with valid ticket and headers contain encoded host & user metadata
  const wsRes = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}/ws?ticket=${encodeURIComponent(wsTicket)}`);
  assert.equal(wsRes.status, 200);
  assert.equal(forwardedRequests.length, 1);
  const fwd = forwardedRequests[0];
  assert.equal(fwd.roomCode, createRes.data.code);
  assert.equal(fwd.headers['x-user-id'], guestReg.data.user.id);
  assert.equal(decodeURIComponent(fwd.headers['x-user-nickname']), 'Maria');
  assert.equal(fwd.headers['x-room-host-id'], hostReg.data.user.id);
  assert.equal(decodeURIComponent(fwd.headers['x-room-host-nickname']), 'João Café');
  assert.equal(fwd.headers['x-room-host-friendcode'], hostReg.data.user.friendCode);
});

test('Sprint 2 security: 8-char password, rate limiting, reverse-request auto-accept, and DELETE /api/me', async () => {
  const { env } = setupTestEnv();

  // Weak password (< 8 chars) rejected
  const weakReg = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.1',
    body: { email: 'weak@example.com', password: '123456', nickname: 'Weak' },
  });
  assert.equal(weakReg.status, 400);
  assert.equal(weakReg.data.error, 'weak_password');

  const u1 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.2',
    body: { email: 'u1@example.com', password: 'password123', nickname: 'UserOne' },
  });
  const u2 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.3',
    body: { email: 'u2@example.com', password: 'password123', nickname: 'UserTwo' },
  });
  assert.equal(u1.status, 201);
  assert.equal(u2.status, 201);

  // Reverse request auto-accepts atomically
  const r1 = await apiReq(env, 'POST', '/api/friends/add', {
    token: u1.data.token,
    body: { friendCode: u2.data.user.friendCode },
  });
  assert.equal(r1.data.status, 'requested');
  const r2 = await apiReq(env, 'POST', '/api/friends/add', {
    token: u2.data.token,
    body: { friendCode: u1.data.user.friendCode },
  });
  assert.equal(r2.data.status, 'accepted');
  assert.equal(r2.data.friend.id, u1.data.user.id);

  // Login rate limit (10 attempts per IP -> 11th returns 429)
  for (let i = 0; i < 10; i++) {
    const attempt = await apiReq(env, 'POST', '/api/auth/login', {
      ip: '10.9.9.9',
      body: { email: `bad${i}@example.com`, password: 'wrongpassword' },
    });
    assert.equal(attempt.status, 401);
  }
  const limited = await apiReq(env, 'POST', '/api/auth/login', {
    ip: '10.9.9.9',
    body: { email: 'bad10@example.com', password: 'wrongpassword' },
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.data.error, 'rate_limited');

  // DELETE /api/me rejects wrong password, succeeds with right password, invalidates user
  const badDel = await apiReq(env, 'DELETE', '/api/me', {
    token: u1.data.token,
    body: { password: 'wrong' },
  });
  assert.equal(badDel.status, 401);

  const okDel = await apiReq(env, 'DELETE', '/api/me', {
    token: u1.data.token,
    body: { password: 'password123' },
  });
  assert.equal(okDel.status, 200);
  assert.equal(okDel.data.ok, true);

  const meAfter = await apiReq(env, 'GET', '/api/me', { token: u1.data.token });
  assert.equal(meAfter.status, 401);
});

test('password reset flow, chat moderation reports, presence write skip, and public privacy/terms HTML routes', async () => {
  const { db, env } = setupTestEnv();
  const capturedEmails = [];
  env.EMAIL = {
    async send(msg) {
      capturedEmails.push(msg);
    },
  };

  const u1 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.1.0.1',
    body: { email: 'reset@example.com', password: 'oldpassword1', nickname: 'ResetUser' },
  });
  const u2 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.1.0.2',
    body: { email: 'other@example.com', password: 'password123', nickname: 'OtherUser' },
  });
  assert.equal(u1.status, 201);
  assert.equal(u2.status, 201);

  // Presence unchanged within 45s skips redundant write
  const p1 = await apiReq(env, 'POST', '/api/me/presence', {
    token: u1.data.token,
    body: { online: true, isFocusing: false },
  });
  assert.equal(p1.data.skipped, true);

  // Non-existent email still returns 200 without revealing account existence
  const missingForgot = await apiReq(env, 'POST', '/api/auth/forgot-password', {
    ip: '10.1.0.3',
    body: { email: 'nobody@example.com' },
  });
  assert.equal(missingForgot.status, 200);
  assert.equal(missingForgot.data.ok, true);
  assert.equal(missingForgot.data.delivery, 'configured');
  assert.equal(capturedEmails.length, 0);

  // Valid email sends 6-digit code
  const forgotOk = await apiReq(env, 'POST', '/api/auth/forgot-password', {
    ip: '10.1.0.4',
    body: { email: 'reset@example.com' },
  });
  assert.equal(forgotOk.status, 200);
  assert.equal(capturedEmails.length, 1);
  const codeMatch = capturedEmails[0].text.match(/\b(\d{6})\b/);
  assert.ok(codeMatch, 'reset email contains 6-digit code');
  const code = codeMatch[1];

  // Wrong code rejected
  const badReset = await apiReq(env, 'POST', '/api/auth/reset-password', {
    ip: '10.1.0.5',
    body: { email: 'reset@example.com', code: '999999', newPassword: 'newpassword9' },
  });
  assert.equal(badReset.status, 400);
  assert.equal(badReset.data.error, 'invalid_reset_code');

  // Correct code resets password and prevents reuse
  const resetOk = await apiReq(env, 'POST', '/api/auth/reset-password', {
    ip: '10.1.0.6',
    body: { email: 'reset@example.com', code, newPassword: 'newpassword9' },
  });
  assert.equal(resetOk.status, 200);
  assert.equal(resetOk.data.ok, true);

  const reuseAttempt = await apiReq(env, 'POST', '/api/auth/reset-password', {
    ip: '10.1.0.7',
    body: { email: 'reset@example.com', code, newPassword: 'anotherpass1' },
  });
  assert.equal(reuseAttempt.status, 400);

  const oldLogin = await apiReq(env, 'POST', '/api/auth/login', {
    ip: '10.1.0.8',
    body: { email: 'reset@example.com', password: 'oldpassword1' },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await apiReq(env, 'POST', '/api/auth/login', {
    ip: '10.1.0.9',
    body: { email: 'reset@example.com', password: 'newpassword9' },
  });
  assert.equal(newLogin.status, 200);
  assert.ok(newLogin.data.token);

  // Chat report saved, self-report rejected
  const selfRep = await apiReq(env, 'POST', '/api/reports', {
    token: u1.data.token,
    body: { reportedUserId: u1.data.user.id, reason: 'spam', messageText: 'test' },
  });
  assert.equal(selfRep.status, 400);

  const validRep = await apiReq(env, 'POST', '/api/reports', {
    token: u1.data.token,
    body: {
      reportedUserId: u2.data.user.id,
      reportedNickname: 'OtherUser',
      roomCode: 'SALA-TEST1234',
      reason: 'harassment',
      messageText: 'bad msg',
    },
  });
  assert.equal(validRep.status, 201);
  assert.equal(validRep.data.ok, true);
  const repCount = db.prepare('SELECT count(*) AS c FROM chat_reports').get().c;
  assert.equal(repCount, 1);

  // Public /privacy and /terms HTML pages
  const privResp = await handleApiRequest(new Request('https://example.test/privacy'), env);
  assert.equal(privResp.status, 200);
  assert.match(privResp.headers.get('content-type') || '', /text\/html/);
  assert.match(await privResp.text(), /LGPD/);

  const termsResp = await handleApiRequest(new Request('https://example.test/terms'), env);
  assert.equal(termsResp.status, 200);
  assert.match(termsResp.headers.get('content-type') || '', /text\/html/);
});
