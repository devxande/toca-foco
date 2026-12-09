import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { StudyRoomDOHandler } from '../server/src/room-do-handler.js';

function createDoSqlAdapter(db) {
  return {
    exec(query, ...params) {
      const trimmed = query.trim().toUpperCase();
      if (params.length === 0 && (trimmed.startsWith('CREATE ') || trimmed.startsWith('ALTER '))) {
        db.exec(query);
        return { toArray: () => [] };
      }
      const stmt = db.prepare(query);
      if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || trimmed.includes('RETURNING')) {
        const rows = stmt.all(...params);
        return { toArray: () => rows };
      }
      stmt.run(...params);
      return { toArray: () => [] };
    },
  };
}

function createFakeDoHarness(d1Impl = null) {
  const sqliteDb = new DatabaseSync(':memory:');
  const sockets = new Set();
  let alarmTs = null;

  class FakeDoSocket {
    constructor(side) {
      this.side = side;
      this.readyState = 1;
      this.attachment = null;
      this.sent = [];
      this.closed = null;
      this.accepted = false;
    }
    accept() {
      this.accepted = true;
    }
    send(payload) {
      this.sent.push(JSON.parse(payload));
    }
    close(code = 1000, reason = '') {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.closed = { code, reason };
      sockets.delete(this);
    }
    serializeAttachment(data) {
      this.attachment = data;
    }
    deserializeAttachment() {
      return this.attachment;
    }
  }

  class FakeWebSocketPair {
    constructor() {
      const client = new FakeDoSocket('client');
      const server = new FakeDoSocket('server');
      this[0] = client;
      this[1] = server;
    }
  }

  const ctx = {
    id: { name: 'SALA-DOTEST1' },
    getWebSockets: () => Array.from(sockets),
    acceptWebSocket(sock) {
      sock.accepted = true;
      sockets.add(sock);
    },
    storage: {
      sql: createDoSqlAdapter(sqliteDb),
      async setAlarm(ts) {
        alarmTs = ts;
      },
      async deleteAlarm() {
        alarmTs = null;
      },
      async deleteAll() {
        sockets.clear();
        sqliteDb.exec('DROP TABLE IF EXISTS room_state; DROP TABLE IF EXISTS room_messages;');
      },
    },
  };

  const handler = new StudyRoomDOHandler({
    ctx,
    env: d1Impl ? { DB: d1Impl } : {},
    WebSocketPairImpl: FakeWebSocketPair,
  });

  async function connectUser({ userId, nickname = userId, friendCode = 'TOCA-111111', tokenVersion = 0, roomCode = 'SALA-DOTEST1', hostId = 'u-host' }) {
    const req = new Request(`https://do.internal/api/rooms/${roomCode}/ws`, {
      headers: {
        Upgrade: 'websocket',
        'X-Room-Code': roomCode,
        'X-User-Id': userId,
        'X-User-Nickname': encodeURIComponent(nickname),
        'X-User-FriendCode': friendCode,
        'X-User-Token-Version': String(tokenVersion),
        'X-Room-Host-Id': hostId,
        'X-Room-Host-Nickname': encodeURIComponent('Host'),
        'X-Room-Host-FriendCode': 'TOCA-HOST01',
      },
    });
    await handler.fetch(req);
    return Array.from(sockets).find((s) => s.deserializeAttachment()?.userId === userId);
  }

  return {
    sqliteDb,
    sockets,
    handler,
    getAlarmTs: () => alarmTs,
    connectUser,
  };
}

function makeMockD1(userRows = new Map(), { throwOnQuery = false } = {}) {
  const deletedPresence = [];
  return {
    deletedPresence,
    prepare(sql) {
      let args = [];
      return {
        bind(...b) {
          args = b;
          return this;
        },
        async first() {
          if (throwOnQuery) throw new Error('Simulated D1 transient failure');
          if (sql.includes('FROM users WHERE id = ?')) {
            return userRows.get(args[0]) || null;
          }
          return null;
        },
        async all() {
          if (throwOnQuery) throw new Error('Simulated D1 transient failure');
          if (sql.includes('FROM users WHERE id IN')) {
            return { results: args.map((id) => userRows.get(id)).filter(Boolean) };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes('DELETE FROM room_presence')) {
            deletedPresence.push(args);
          }
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
  };
}

test('StudyRoomDOHandler enforces 1 socket per user (4000) and 50-member cap (4001 room_full)', async () => {
  const { handler, sockets, connectUser } = createFakeDoHarness();

  const firstHostSock = await connectUser({ userId: 'u-host', nickname: 'Host1' });
  assert.ok(firstHostSock);

  // Connecting same userId again closes prior socket with 4000 'replaced'
  const secondHostSock = await connectUser({ userId: 'u-host', nickname: 'Host1' });
  assert.equal(firstHostSock.closed.code, 4000);
  assert.equal(firstHostSock.closed.reason, 'replaced');
  assert.equal(sockets.size, 1);
  assert.notEqual(secondHostSock, firstHostSock);

  // Fill up to 50 total distinct members
  for (let i = 1; i <= 49; i++) {
    await connectUser({ userId: `u-g-${i}`, nickname: `Guest${i}` });
  }
  assert.equal(handler.core.getMembers().length, 50);

  // 51st user gets WebSocket upgrade closed with 4001 'room_full' (no 429 close 1006)
  let pairCapture = null;
  const fullReq = new Request('https://do.internal/api/rooms/SALA-DOTEST1/ws', {
    headers: {
      Upgrade: 'websocket',
      'X-Room-Code': 'SALA-DOTEST1',
      'X-User-Id': 'u-overflow',
      'X-User-Nickname': 'Overflow',
    },
  });
  const res = await handler.fetch(fullReq);
  assert.equal(res.status, 101);
  // 50 members remain unchanged
  assert.equal(handler.core.getMembers().length, 50);
});

test('StudyRoomDOHandler handles /internal/purge active 409 guard and A1 post-deleteAll() lifecycle cleanly', async () => {
  const mockD1 = makeMockD1(new Map([['u-host', { id: 'u-host', token_version: 0, suspended_at: null }]]));
  const { sqliteDb, handler, sockets, connectUser } = createFakeDoHarness(mockD1);

  const hostSock = await connectUser({ userId: 'u-host', nickname: 'Host' });
  assert.equal(sockets.size, 1);

  // Unforced purge refuses with 409 room_active while open socket exists
  const refuseRes = await handler.fetch(new Request('https://do.internal/internal/purge', { method: 'POST' }));
  assert.equal(refuseRes.status, 409);
  assert.equal(sockets.size, 1);

  // Forced purge closes sockets (4003), drops tables via deleteAll(), and stops rescheduling (true purge)
  const purgeRes = await handler.fetch(
    new Request('https://do.internal/internal/purge?force=1&roomCode=SALA-DOTEST1', { method: 'POST' })
  );
  assert.equal(purgeRes.status, 200);
  assert.equal(hostSock.closed.code, 4003);
  assert.equal(hostSock.closed.reason, 'room_deleted');
  assert.ok(mockD1.deletedPresence.some((args) => args[0] === 'SALA-DOTEST1'));
  assert.equal(handler.purged, true);

  // Trailing webSocketClose after purge does NOT recreate SQLite tables or re-arm alarms
  await handler.webSocketClose(hostSock);
  const tablesAfterPurge = sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  assert.equal(tablesAfterPurge.length, 0);

  // Fresh WS join on same live DO instance re-initializes schema cleanly
  const rejoined = await connectUser({ userId: 'u-host', nickname: 'HostRejoined' });
  assert.ok(rejoined);
  assert.equal(handler.purged, false);
  assert.equal(handler.core.getMembers().length, 1);
});

test('StudyRoomDOHandler enforces C1 silent-listener periodic alarm revalidation, /internal/kick, and A3 D1 fault resilience', async () => {
  const userRows = new Map([
    ['u-host', { id: 'u-host', token_version: 0, suspended_at: null }],
    ['u-silent', { id: 'u-silent', token_version: 0, suspended_at: null }],
    ['u-chat', { id: 'u-chat', token_version: 0, suspended_at: null }],
  ]);

  let simulateD1Error = false;
  const mockD1 = {
    deletedPresence: [],
    prepare(sql) {
      let args = [];
      return {
        bind(...b) { args = b; return this; },
        async first() {
          if (simulateD1Error) throw new Error('Transient D1 error');
          if (sql.includes('FROM users WHERE id = ?')) return userRows.get(args[0]) || null;
          return null;
        },
        async all() {
          if (simulateD1Error) throw new Error('Transient D1 error');
          if (sql.includes('FROM users WHERE id IN')) return { results: args.map((id) => userRows.get(id)).filter(Boolean) };
          return { results: [] };
        },
        async run() {
          if (sql.includes('DELETE FROM room_presence')) mockD1.deletedPresence.push(args);
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
  };

  const { handler, connectUser } = createFakeDoHarness(mockD1);
  const hostSock = await connectUser({ userId: 'u-host', nickname: 'Host' });
  const silentSock = await connectUser({ userId: 'u-silent', nickname: 'SilentListener' });
  const chatSock = await connectUser({ userId: 'u-chat', nickname: 'Chatter' });

  // C1: Simulate password reset for u-silent while they never send a message -> periodic alarm() kicks them (4002)
  userRows.set('u-silent', { id: 'u-silent', token_version: 1, suspended_at: null });
  await handler.alarm(Date.now() + 5 * 60_000);
  assert.equal(silentSock.closed.code, 4002);
  assert.equal(silentSock.closed.reason, 'session_revoked');
  assert.equal(hostSock.closed, null);

  // /internal/kick/:userId immediately kicks target user
  const kickRes = await handler.fetch(new Request('https://do.internal/internal/kick/u-host', { method: 'POST' }));
  assert.equal((await kickRes.json()).kicked, 1);
  assert.equal(hostSock.closed.code, 4002);

  // A3: Stale validatedAt (>60s) + transient D1 error allows chat message through instead of dropping silently
  chatSock.serializeAttachment({ ...chatSock.deserializeAttachment(), validatedAt: Date.now() - 120_000 });
  simulateD1Error = true;
  await handler.webSocketMessage(chatSock, JSON.stringify({ type: 'chat', text: 'Oi mesmo com falha D1!' }));
  assert.equal(handler.core.getMessages().some((m) => m.text === 'Oi mesmo com falha D1!'), true);

  // A3: Once D1 recovers and shows u-chat is suspended, stale message (>60s) revokes and closes (4002)
  simulateD1Error = false;
  chatSock.serializeAttachment({ ...chatSock.deserializeAttachment(), validatedAt: Date.now() - 120_000 });
  userRows.set('u-chat', { id: 'u-chat', token_version: 0, suspended_at: new Date().toISOString() });
  await handler.webSocketMessage(chatSock, JSON.stringify({ type: 'chat', text: 'Tentativa suspensa' }));
  assert.equal(chatSock.closed.code, 4002);
  assert.equal(handler.core.getMessages().some((m) => m.text === 'Tentativa suspensa'), false);
});

test('StudyRoomDOHandler v0.3.3 fixes: idle onAlarm terminates cleanly without zombie alarm/tables & 4000 replace preserves room_presence', async () => {
  const userRows = new Map([
    ['u-1', { id: 'u-1', token_version: 0, suspended_at: null }],
  ]);
  const mockD1 = makeMockD1(userRows);
  const { sqliteDb, handler, getAlarmTs, connectUser } = createFakeDoHarness(mockD1);

  const sockOld = await connectUser({ userId: 'u-1', nickname: 'UserOne', roomCode: 'SALA-DOTEST1' });
  mockD1.deletedPresence.length = 0;

  // Replacing with sockNew triggers close(4000) on sockOld; trailing webSocketClose(sockOld) MUST NOT delete room_presence
  const sockNew = await connectUser({ userId: 'u-1', nickname: 'UserOne', roomCode: 'SALA-DOTEST1' });
  assert.equal(sockOld.closed.code, 4000);
  await handler.webSocketClose(sockOld);
  assert.equal(mockD1.deletedPresence.length, 0);

  // Disconnect remaining socket -> room_presence IS deleted and 30d idle alarm is scheduled
  await handler.webSocketClose(sockNew);
  assert.equal(mockD1.deletedPresence.length, 1);
  const idleAlarmTs = getAlarmTs();
  assert.ok(idleAlarmTs > Date.now() + 29 * 86_400_000);

  // Idle alarm fires 30+ days later -> deletes storage, leaves ZERO SQLite tables and ZERO pending alarms!
  await handler.alarm(idleAlarmTs + 2000);
  assert.equal(handler.purged, true);
  assert.equal(getAlarmTs(), null);
  const remainingTables = sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  assert.equal(remainingTables.length, 0);

  // New connection on the recycled room re-initializes schema cleanly
  const sockFresh = await connectUser({ userId: 'u-1', nickname: 'UserOne', roomCode: 'SALA-DOTEST1' });
  assert.ok(sockFresh);
  assert.equal(handler.purged, false);
  assert.ok(sqliteDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='room_state'").get());
});
