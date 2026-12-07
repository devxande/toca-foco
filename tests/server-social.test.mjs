import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { handleApiRequest, runScheduledMaintenance } from '../server/src/router.js';
import { sha256Hex } from '../server/src/auth.js';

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
  const m5 = fs.readFileSync(path.resolve('server/migrations/0005_sprint3_security.sql'), 'utf8');
  const m6 = fs.readFileSync(path.resolve('server/migrations/0006_terms_and_stats.sql'), 'utf8');
  const m7 = fs.readFileSync(path.resolve('server/migrations/0007_presence_and_terms_version.sql'), 'utf8');
  db.exec(m1);
  db.exec(m2);
  db.exec(m3);
  db.exec(m4);
  db.exec(m5);
  db.exec(m6);
  db.exec(m7);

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

async function apiReq(env, method, pathname, { token = '', body = undefined, ip = '127.0.0.1', headers: extraHeaders = {} } = {}) {
  const headers = { 'CF-Connecting-IP': ip, ...extraHeaders };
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
      acceptedTerms: true,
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
      acceptedTerms: true,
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
      acceptedTerms: true,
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
      acceptedTerms: true,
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

  // /ws without Upgrade header returns 426 upgrade_required
  const wsNoUpgrade = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}/ws?ticket=${encodeURIComponent(wsTicket)}`);
  assert.equal(wsNoUpgrade.status, 426);
  assert.equal(wsNoUpgrade.data.error, 'upgrade_required');

  // REST route MUST reject WS ticket; WS route MUST reject 30d REST token & wrong-room ticket
  const restWithTicket = await apiReq(env, 'GET', '/api/me', { token: wsTicket });
  assert.equal(restWithTicket.status, 401);
  const wsWithRestToken = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}/ws?ticket=${encodeURIComponent(guestToken)}`, {
    headers: { Upgrade: 'websocket' },
  });
  assert.equal(wsWithRestToken.status, 401);
  assert.equal(wsWithRestToken.data.error, 'invalid_ws_ticket');
  const wsWrongRoom = await apiReq(env, 'GET', `/api/rooms/SALA-OTHER123/ws?ticket=${encodeURIComponent(wsTicket)}`, {
    headers: { Upgrade: 'websocket' },
  });
  assert.equal(wsWrongRoom.status, 401);

  // Unknown room ticket returns 404
  const ticketNotFound = await apiReq(env, 'POST', '/api/rooms/SALA-NOPE1234/ticket', { token: guestToken, body: {} });
  assert.equal(ticketNotFound.status, 404);
  assert.equal(forwardedRequests.length, 0);

  // Guest connects to WS endpoint with valid ticket and headers contain encoded host & user metadata
  const wsRes = await apiReq(env, 'GET', `/api/rooms/${createRes.data.code}/ws?ticket=${encodeURIComponent(wsTicket)}`, {
    headers: { Upgrade: 'websocket' },
  });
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
    body: { email: 'weak@example.com', password: '123456', nickname: 'Weak', acceptedTerms: true },
  });
  assert.equal(weakReg.status, 400);
  assert.equal(weakReg.data.error, 'weak_password');

  // Missing acceptedTerms rejected (A4)
  const noTermsReg = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.11',
    body: { email: 'noterms@example.com', password: 'password123', nickname: 'NoTerms' },
  });
  assert.equal(noTermsReg.status, 400);
  assert.equal(noTermsReg.data.error, 'terms_required');

  const u1 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.2',
    body: { email: 'u1@example.com', password: 'password123', nickname: 'UserOne', acceptedTerms: true },
  });
  const u2 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.0.0.3',
    body: { email: 'u2@example.com', password: 'password123', nickname: 'UserTwo', acceptedTerms: true },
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
    body: { email: 'reset@example.com', password: 'oldpassword1', nickname: 'ResetUser', acceptedTerms: true },
  });
  const u2 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.1.0.2',
    body: { email: 'other@example.com', password: 'password123', nickname: 'OtherUser', acceptedTerms: true },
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

  // Chat report saved, self-report rejected (using post-reset token since C4 revokes pre-reset JWT)
  const selfRep = await apiReq(env, 'POST', '/api/reports', {
    token: newLogin.data.token,
    body: { reportedUserId: u1.data.user.id, reason: 'spam', messageText: 'test' },
  });
  assert.equal(selfRep.status, 400);

  const validRep = await apiReq(env, 'POST', '/api/reports', {
    token: newLogin.data.token,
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

  // Public /privacy and /terms 301 redirects
  const privResp = await handleApiRequest(new Request('https://example.test/privacy'), env);
  assert.equal(privResp.status, 301);
  assert.equal(privResp.headers.get('location'), 'https://toca-foco.pages.dev/privacy.html');

  const privHtmlResp = await handleApiRequest(new Request('https://example.test/privacy.html'), env);
  assert.equal(privHtmlResp.status, 301);
  assert.equal(privHtmlResp.headers.get('location'), 'https://toca-foco.pages.dev/privacy.html');

  const termsResp = await handleApiRequest(new Request('https://example.test/terms'), env);
  assert.equal(termsResp.status, 301);
  assert.equal(termsResp.headers.get('location'), 'https://toca-foco.pages.dev/terms.html');

  const termsHtmlResp = await handleApiRequest(new Request('https://example.test/terms.html'), env);
  assert.equal(termsHtmlResp.status, 301);
  assert.equal(termsHtmlResp.headers.get('location'), 'https://toca-foco.pages.dev/terms.html');
});

test('Sprint 3 security: 6-char friend code, token_version revocation (C4), hashed rate limits + cleanup (C5/A4), reset lockout (A5)', async () => {
  const { db, env } = setupTestEnv();
  const capturedEmails = [];
  env.EMAIL = {
    async send(msg) {
      capturedEmails.push(msg);
    },
  };

  const u1 = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.2.0.1',
    body: { email: 'alice.sec@example.com', password: 'password123', nickname: 'AliceSec', acceptedTerms: true },
  });
  assert.equal(u1.status, 201);
  assert.match(u1.data.user.friendCode, /^TOCA-[A-Z0-9]{6}$/);
  const oldToken = u1.data.token;

  // Create a study room and mint a WS ticket BEFORE password reset
  const roomRes = await apiReq(env, 'POST', '/api/rooms', { token: oldToken, body: {} });
  assert.equal(roomRes.status, 201);
  const ticketRes = await apiReq(env, 'POST', `/api/rooms/${roomRes.data.code}/ticket`, { token: oldToken, body: {} });
  assert.equal(ticketRes.status, 200);
  const oldTicket = ticketRes.data.ticket;

  // Request reset in English locale
  const forgotEn = await apiReq(env, 'POST', '/api/auth/forgot-password', {
    ip: '10.2.0.2',
    body: { email: 'alice.sec@example.com', locale: 'en-US' },
  });
  assert.equal(forgotEn.status, 200);
  assert.equal(capturedEmails.length, 1);
  assert.match(capturedEmails[0].subject, /Password reset code/i);
  assert.match(capturedEmails[0].text, /Your Toca Foco password reset code/i);
  const code = capturedEmails[0].text.match(/\b(\d{6})\b/)[1];

  // Verify rate_limits stores hashed email keys, never plaintext email (C5)
  const buckets = db.prepare('SELECT bucket FROM rate_limits').all().map((r) => r.bucket);
  assert.equal(buckets.some((b) => b.includes('alice.sec@example.com')), false);
  const emailHash = await sha256Hex('alice.sec@example.com');
  assert.equal(buckets.includes(`forgot:email:${emailHash}`), true);

  // Reset password -> increments token_version and revokes old JWT + old WS ticket (C4)
  const resetOk = await apiReq(env, 'POST', '/api/auth/reset-password', {
    ip: '10.2.0.3',
    body: { email: 'alice.sec@example.com', code, newPassword: 'newpassword123' },
  });
  assert.equal(resetOk.status, 200);

  const meWithOld = await apiReq(env, 'GET', '/api/me', { token: oldToken });
  assert.equal(meWithOld.status, 401);
  const wsWithOldTicket = await apiReq(env, 'GET', `/api/rooms/${roomRes.data.code}/ws?ticket=${encodeURIComponent(oldTicket)}`, {
    headers: { Upgrade: 'websocket' },
  });
  assert.equal(wsWithOldTicket.status, 401);

  // New login gets updated token_version and works on /api/me and /ws
  const loginRes = await apiReq(env, 'POST', '/api/auth/login', {
    ip: '10.2.0.4',
    body: { email: 'alice.sec@example.com', password: 'newpassword123' },
  });
  assert.equal(loginRes.status, 200);
  const newToken = loginRes.data.token;
  assert.equal((await apiReq(env, 'GET', '/api/me', { token: newToken })).status, 200);
  const newTicket = (await apiReq(env, 'POST', `/api/rooms/${roomRes.data.code}/ticket`, { token: newToken, body: {} })).data.ticket;
  assert.equal((await apiReq(env, 'GET', `/api/rooms/${roomRes.data.code}/ws?ticket=${encodeURIComponent(newTicket)}`, {
    headers: { Upgrade: 'websocket' },
  })).status, 200);

  // A5: 5 failed reset code attempts invalidate the active reset token
  db.prepare('DELETE FROM rate_limits WHERE bucket = ?').run(`reset:email:${emailHash}`);
  await apiReq(env, 'POST', '/api/auth/forgot-password', {
    ip: '10.2.0.5',
    body: { email: 'alice.sec@example.com' },
  });
  const code2 = capturedEmails[1].text.match(/\b(\d{6})\b/)[1];
  const wrongCode = code2 === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) {
    const bad = await apiReq(env, 'POST', '/api/auth/reset-password', {
      ip: `10.2.1.${i + 1}`,
      body: { email: 'alice.sec@example.com', code: wrongCode, newPassword: 'anotherpass123' },
    });
    assert.equal(bad.status, 400);
  }
  const activeReset = db.prepare('SELECT attempts, used_at FROM password_resets WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(u1.data.user.id);
  assert.equal(activeReset.attempts, 5);
  assert.ok(activeReset.used_at);
  // Even after clearing rate_limits, the right code no longer works because used_at was set
  db.prepare('DELETE FROM rate_limits WHERE bucket = ?').run(`reset:email:${emailHash}`);
  const afterLockout = await apiReq(env, 'POST', '/api/auth/reset-password', {
    ip: '10.2.1.99',
    body: { email: 'alice.sec@example.com', code: code2, newPassword: 'anotherpass123' },
  });
  assert.equal(afterLockout.status, 400);

  // C5: DELETE /api/me cleans up user rate_limits buckets
  await apiReq(env, 'POST', '/api/friends/add', { token: newToken, body: { friendCode: 'TOCA-NONE99' } });
  const delRes = await apiReq(env, 'DELETE', '/api/me', { token: newToken, body: { password: 'newpassword123' } });
  assert.equal(delRes.status, 200);
  const remainingBuckets = db.prepare('SELECT bucket FROM rate_limits').all().map((r) => r.bucket);
  assert.equal(remainingBuckets.includes(`friend_add:user:${u1.data.user.id}`), false);
  assert.equal(remainingBuckets.includes(`room_create:user:${u1.data.user.id}`), false);
  assert.equal(remainingBuckets.includes(`login:email:${emailHash}`), false);
  assert.equal(remainingBuckets.includes(`forgot:email:${emailHash}`), false);
  assert.equal(remainingBuckets.includes(`reset:email:${emailHash}`), false);
});

test('Sprint 3 security: login pure-email rate limit (A6), report DO verification (A7), suspension (A8), and /api/stats/community', async () => {
  const { db, env } = setupTestEnv();

  // Custom STUDY_ROOM returning verified DO message for id 42
  const reporter = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.3.0.1',
    body: {
      email: 'rep@example.com',
      password: 'password123',
      nickname: 'Reporter',
      acceptedTerms: true,
      room: { totalFocusMinutes: 125 },
    },
  });
  const offender = await apiReq(env, 'POST', '/api/auth/register', {
    ip: '10.3.0.2',
    body: {
      email: 'off@example.com',
      password: 'password123',
      nickname: 'Offender',
      acceptedTerms: true,
      room: { totalFocusMinutes: 65 },
    },
  });

  // Age both accounts by 2 days so plausible-minutes cap (16h/day = 1920/user) lets 125 + 65 count honestly
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
  db.prepare('UPDATE users SET created_at = ?').run(twoDaysAgo);

  // Public community stats endpoint
  const statsRaw = await handleApiRequest(new Request('https://example.test/api/stats/community'), env);
  assert.equal(statsRaw.status, 200);
  assert.equal(statsRaw.headers.get('cache-control'), 'public, max-age=300');
  const statsJson = await statsRaw.json();
  assert.equal(statsJson.ok, true);
  assert.equal(statsJson.members, 2);
  assert.equal(statsJson.totalFocusMinutes, 190);
  assert.equal(statsJson.totalFocusHours, 3);

  const customEnv = {
    ...env,
    STUDY_ROOM: {
      getByName(name) {
        return {
          async fetch(req) {
            const url = new URL(req.url);
            if (url.pathname === '/internal/message/42') {
              return Response.json({
                message: {
                  id: 42,
                  kind: 'chat',
                  userId: offender.data.user.id,
                  nickname: 'OffenderReal',
                  text: 'actual offensive text',
                },
              });
            }
            if (url.pathname === '/internal/message/43') {
              return Response.json({
                message: {
                  id: 43,
                  kind: 'system',
                  userId: offender.data.user.id,
                  nickname: 'OffenderReal',
                  text: 'Offender iniciated Pomodoro',
                },
              });
            }
            if (url.pathname.startsWith('/internal/message/')) {
              return Response.json({ message: null });
            }
            return Response.json({ ok: true, roomCode: name });
          },
        };
      },
    },
  };

  // A7: verified report uses DO message metadata instead of spoofed client payload
  const verifiedRep = await apiReq(customEnv, 'POST', '/api/reports', {
    token: reporter.data.token,
    body: {
      reportedUserId: 'spoofed-user-id',
      reportedNickname: 'Spoofed',
      roomCode: 'SALA-TEST1234',
      messageId: 42,
      messageText: 'spoofed text',
      reason: 'harassment',
    },
  });
  assert.equal(verifiedRep.status, 201);
  assert.equal(verifiedRep.data.verified, true);
  const savedVerified = db.prepare('SELECT * FROM chat_reports WHERE id = ?').get(verifiedRep.data.id);
  assert.equal(savedVerified.reported_user_id, offender.data.user.id);
  assert.equal(savedVerified.reported_nickname, 'OffenderReal');
  assert.equal(savedVerified.message_text, 'actual offensive text');
  assert.equal(savedVerified.message_id, 42);
  assert.equal(savedVerified.verified, 1);

  // A5: kind:'system' message NEVER counts as verified report against host
  const sysRep = await apiReq(customEnv, 'POST', '/api/reports', {
    token: reporter.data.token,
    body: {
      reportedUserId: offender.data.user.id,
      reportedNickname: 'Offender',
      roomCode: 'SALA-TEST1234',
      messageId: 43,
      messageText: 'fake sys report',
      reason: 'spam',
    },
  });
  assert.equal(sysRep.status, 201);
  assert.equal(sysRep.data.verified, false);

  // A7: unverified report rejects nonexistent reportedUserId with 404 user_not_found
  const ghostRep = await apiReq(customEnv, 'POST', '/api/reports', {
    token: reporter.data.token,
    body: {
      reportedUserId: 'nonexistent-user',
      roomCode: 'SALA-TEST1234',
      messageId: 999,
      messageText: 'fake',
      reason: 'spam',
    },
  });
  assert.equal(ghostRep.status, 404);
  assert.equal(ghostRep.data.error, 'user_not_found');

  // A8 + v0.3.0 generic 401: suspended account returns generic 401 on login, 403 on requireUser & /ws
  const roomRes = await apiReq(customEnv, 'POST', '/api/rooms', { token: offender.data.token, body: {} });
  const wsTicket = (await apiReq(customEnv, 'POST', `/api/rooms/${roomRes.data.code}/ticket`, { token: offender.data.token, body: {} })).data.ticket;

  db.prepare('UPDATE users SET suspended_at = ? WHERE id = ?').run(new Date().toISOString(), offender.data.user.id);

  const suspWrongPass = await apiReq(customEnv, 'POST', '/api/auth/login', {
    ip: '10.3.1.1',
    body: { email: 'off@example.com', password: 'wrongpassword' },
  });
  assert.equal(suspWrongPass.status, 401);

  const suspLogin = await apiReq(customEnv, 'POST', '/api/auth/login', {
    ip: '10.3.1.2',
    body: { email: 'off@example.com', password: 'password123' },
  });
  assert.equal(suspLogin.status, 401);
  assert.equal(suspLogin.data.error, 'invalid_credentials');

  const suspMe = await apiReq(customEnv, 'GET', '/api/me', { token: offender.data.token });
  assert.equal(suspMe.status, 403);
  assert.equal(suspMe.data.error, 'account_suspended');

  const suspWs = await apiReq(customEnv, 'GET', `/api/rooms/${roomRes.data.code}/ws?ticket=${encodeURIComponent(wsTicket)}`, {
    headers: { Upgrade: 'websocket' },
  });
  assert.equal(suspWs.status, 403);
  assert.equal(suspWs.data.error, 'account_suspended');

  // A6: pure-email rate limit (30/15m) across multiple distinct IPs
  for (let i = 0; i < 30; i++) {
    const ip = `10.4.${Math.floor(i / 10)}.${(i % 10) + 1}`;
    const res = await apiReq(customEnv, 'POST', '/api/auth/login', {
      ip,
      body: { email: 'target.bruteforce@example.com', password: 'wrongpassword' },
    });
    assert.equal(res.status, 401);
  }
  const emailThrottled = await apiReq(customEnv, 'POST', '/api/auth/login', {
    ip: '10.4.99.99',
    body: { email: 'target.bruteforce@example.com', password: 'wrongpassword' },
  });
  assert.equal(emailThrottled.status, 429);
  assert.equal(emailThrottled.data.error, 'rate_limited');
});

test('v0.3.0 audit: C2 community spoofing cap, C4 scheduled maintenance purge, and A2 ticket rate limit', async () => {
  const { db, env } = setupTestEnv();
  const purgedRoomCalls = [];
  const customEnv = {
    ...env,
    STUDY_ROOM: {
      getByName(name) {
        return {
          async fetch(req) {
            const url = new URL(req.url);
            if (url.pathname === '/internal/purge' && req.method === 'POST') {
              purgedRoomCalls.push(name);
            }
            return Response.json({ ok: true });
          },
        };
      },
    },
  };

  // Fresh account trying to spoof 9,999,999 minutes gets capped by account age (~0 min)
  const spoofer = await apiReq(customEnv, 'POST', '/api/auth/register', {
    ip: '10.5.0.1',
    body: {
      email: 'spoofer@example.com',
      password: 'password123',
      nickname: 'Spoofer',
      acceptedTerms: true,
      room: { totalFocusMinutes: 9_999_999 },
    },
  });
  assert.equal(spoofer.status, 201);
  const accRow = db.prepare('SELECT terms_accepted_at FROM users WHERE id = ?').get(spoofer.data.user.id);
  assert.ok(accRow.terms_accepted_at, 'terms_accepted_at stored on register');

  const statsFresh = await (await handleApiRequest(new Request('https://example.test/api/stats/community'), customEnv)).json();
  assert.equal(statsFresh.members, 1);
  assert.equal(statsFresh.totalFocusMinutes, 0);

  // Even a 2-day-old account claiming 10M minutes is capped at 2 * 16 * 60 = 1920 minutes
  db.prepare('DELETE FROM community_stats_cache').run();
  db.prepare('UPDATE users SET created_at = ? WHERE id = ?').run(
    new Date(Date.now() - 2 * 86_400_000).toISOString(),
    spoofer.data.user.id
  );
  const statsCapped = await (await handleApiRequest(new Request('https://example.test/api/stats/community'), customEnv)).json();
  assert.equal(statsCapped.totalFocusMinutes, 1920);
  assert.equal(statsCapped.totalFocusHours, 32);

  // C4: insert old chat_reports (> 180d), expired password_resets, expired rate_limits, and > 30d idle room
  const nowMs = Date.now();
  const oldIso = new Date(nowMs - 181 * 86_400_000).toISOString();
  const recentIso = new Date(nowMs - 5 * 86_400_000).toISOString();
  db.prepare(
    `INSERT INTO chat_reports (id, reporter_id, reported_user_id, reported_nickname, room_code, message_text, reason, created_at)
     VALUES (?, ?, ?, 'Spoofer', 'SALA-OLD', 'old msg', 'spam', ?),
            (?, ?, ?, 'Spoofer', 'SALA-NEW', 'new msg', 'spam', ?)`
  ).run('rep-old', spoofer.data.user.id, spoofer.data.user.id, oldIso, 'rep-new', spoofer.data.user.id, spoofer.data.user.id, recentIso);

  db.prepare(
    `INSERT INTO study_rooms (code, host_user_id, created_at, last_active_at)
     VALUES ('SALA-IDLEOLD', ?, ?, ?), ('SALA-ACTIVES', ?, ?, ?)`
  ).run(
    spoofer.data.user.id, oldIso, new Date(nowMs - 31 * 86_400_000).toISOString(),
    spoofer.data.user.id, recentIso, recentIso
  );

  const maint = await runScheduledMaintenance(customEnv, nowMs);
  assert.equal(maint.purgedReports, 1);
  assert.equal(maint.purgedRooms, 1);
  assert.deepEqual(purgedRoomCalls, ['SALA-IDLEOLD']);
  assert.equal(db.prepare('SELECT id FROM chat_reports WHERE id = ?').get('rep-old'), undefined);
  assert.ok(db.prepare('SELECT id FROM chat_reports WHERE id = ?').get('rep-new'));
  assert.equal(db.prepare('SELECT code FROM study_rooms WHERE code = ?').get('SALA-IDLEOLD'), undefined);
  assert.ok(db.prepare('SELECT code FROM study_rooms WHERE code = ?').get('SALA-ACTIVES'));

  // A2: ticket rate limit (30/15m per user -> 31st returns 429)
  for (let i = 0; i < 30; i++) {
    const t = await apiReq(customEnv, 'POST', '/api/rooms/SALA-ACTIVES/ticket', { token: spoofer.data.token, body: {} });
    assert.equal(t.status, 200);
  }
  const t31 = await apiReq(customEnv, 'POST', '/api/rooms/SALA-ACTIVES/ticket', { token: spoofer.data.token, body: {} });
  assert.equal(t31.status, 429);
  assert.equal(t31.data.error, 'rate_limited');
});

test('v0.3.1 audit: C1 guest kick via room_presence, A2 bounded cron (200 limit & 409 skip), and legacy terms acceptance', async () => {
  const { db, env } = setupTestEnv();
  const kickedRooms = [];
  const purgedRooms = [];
  const emails = [];

  const customEnv = {
    ...env,
    EMAIL: { async send(m) { emails.push(m); } },
    STUDY_ROOM: {
      getByName(name) {
        return {
          async fetch(req) {
            const url = new URL(req.url);
            if (url.pathname.startsWith('/internal/kick/') && req.method === 'POST') {
              kickedRooms.push({ roomCode: name, userId: decodeURIComponent(url.pathname.split('/').pop()) });
              return Response.json({ ok: true, kicked: 1 });
            }
            if (url.pathname === '/internal/purge' && req.method === 'POST') {
              if (name === 'SALA-STAYACTIVE') {
                return Response.json({ ok: false, error: 'room_active' }, { status: 409 });
              }
              purgedRooms.push(name);
              return Response.json({ ok: true });
            }
            return Response.json({ ok: true });
          },
        };
      },
    },
  };

  // Host creates a room; Guest joins Host's room (recorded in room_presence)
  const host = await apiReq(customEnv, 'POST', '/api/auth/register', {
    ip: '10.6.0.1',
    body: { email: 'host.c1@example.com', password: 'password123', nickname: 'HostC1', acceptedTerms: true },
  });
  const guest = await apiReq(customEnv, 'POST', '/api/auth/register', {
    ip: '10.6.0.2',
    body: { email: 'guest.c1@example.com', password: 'password123', nickname: 'GuestC1', acceptedTerms: true },
  });
  const roomRes = await apiReq(customEnv, 'POST', '/api/rooms', { token: host.data.token, body: {} });
  const guestTicket = (await apiReq(customEnv, 'POST', `/api/rooms/${roomRes.data.code}/ticket`, { token: guest.data.token, body: {} })).data.ticket;
  const wsRes = await apiReq(customEnv, 'GET', `/api/rooms/${roomRes.data.code}/ws?ticket=${encodeURIComponent(guestTicket)}`, {
    headers: { Upgrade: 'websocket' },
  });
  assert.equal(wsRes.status, 200);
  const presRow = db.prepare('SELECT room_code FROM room_presence WHERE user_id = ?').get(guest.data.user.id);
  assert.equal(presRow.room_code, roomRes.data.code);

  // Guest resets password -> MUST kick Guest's socket inside Host's room (C1)
  await apiReq(customEnv, 'POST', '/api/auth/forgot-password', { ip: '10.6.0.3', body: { email: 'guest.c1@example.com' } });
  const resetCode = emails[0].text.match(/\b(\d{6})\b/)[1];
  const resetRes = await apiReq(customEnv, 'POST', '/api/auth/reset-password', {
    ip: '10.6.0.4',
    body: { email: 'guest.c1@example.com', code: resetCode, newPassword: 'newpassword123' },
  });
  assert.equal(resetRes.status, 200);
  assert.equal(kickedRooms.some((k) => k.roomCode === roomRes.data.code && k.userId === guest.data.user.id), true);
  assert.equal(db.prepare('SELECT room_code FROM room_presence WHERE user_id = ?').get(guest.data.user.id), undefined);

  // Legacy account (terms_accepted_at IS NULL) reports termsAccepted:false until POST /api/me/accept-terms
  db.prepare('UPDATE users SET terms_accepted_at = NULL, terms_version = NULL WHERE id = ?').run(host.data.user.id);
  const legacyMe = await apiReq(customEnv, 'GET', '/api/me', { token: host.data.token });
  assert.equal(legacyMe.data.user.termsAccepted, false);

  const acceptRes = await apiReq(customEnv, 'POST', '/api/me/accept-terms', {
    token: host.data.token,
    body: { acceptedTerms: true },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.data.termsAccepted, true);
  assert.equal(acceptRes.data.termsVersion, '2026-12');
  const afterMe = await apiReq(customEnv, 'GET', '/api/me', { token: host.data.token });
  assert.equal(afterMe.data.user.termsAccepted, true);

  // A2: Seed 205 stale rooms + 1 oldest stale room returning 409 room_active
  const nowMs = Date.now();
  const veryOldIso = new Date(nowMs - 45 * 86_400_000).toISOString();
  const staleIso = new Date(nowMs - 35 * 86_400_000).toISOString();
  db.prepare('INSERT INTO study_rooms (code, host_user_id, created_at, last_active_at) VALUES (?, ?, ?, ?)')
    .run('SALA-STAYACTIVE', host.data.user.id, veryOldIso, veryOldIso);
  for (let i = 0; i < 204; i++) {
    db.prepare('INSERT INTO study_rooms (code, host_user_id, created_at, last_active_at) VALUES (?, ?, ?, ?)')
      .run(`SALA-BULK${String(i).padStart(4, '0')}`, host.data.user.id, staleIso, staleIso);
  }
  const maint = await runScheduledMaintenance(customEnv, nowMs);
  assert.equal(maint.purgedRooms, 199); // 200 fetched -> SALA-STAYACTIVE skipped (409), 199 deleted
  assert.ok(db.prepare("SELECT code FROM study_rooms WHERE code = 'SALA-STAYACTIVE'").get());
  assert.equal(purgedRooms.length, 199);
});
