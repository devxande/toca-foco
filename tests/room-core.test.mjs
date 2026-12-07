import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { StudyRoomCore, MESSAGE_RETENTION_MS, IDLE_ROOM_PURGE_MS, REVALIDATE_INTERVAL_MS } from '../server/src/room-core.js';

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

function makeFakeSocket(attachment) {
  const sent = [];
  return {
    attachment,
    sent,
    deserializeAttachment() {
      return this.attachment;
    },
    serializeAttachment(next) {
      this.attachment = next;
    },
    send(payload) {
      sent.push(JSON.parse(payload));
    },
  };
}

test('StudyRoomCore migrates legacy room_state table and tracks host + sorted members', async () => {
  const db = new DatabaseSync(':memory:');
  // Simulate pre-existing Durable Object SQLite table without host_* columns
  db.exec(`
    CREATE TABLE room_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      phase TEXT NOT NULL,
      running INTEGER NOT NULL,
      remaining_sec INTEGER NOT NULL,
      target_end_ms INTEGER NOT NULL,
      focus_min INTEGER NOT NULL,
      break_min INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    INSERT INTO room_state (id, phase, running, remaining_sec, target_end_ms, focus_min, break_min, updated_at)
    VALUES (1, 'focus', 0, 1500, 0, 25, 5, 1000);
  `);

  const sockets = [];
  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  });

  assert.equal(core.getHost(), null);
  core.setHost({ userId: 'u-host', nickname: 'Ana Host', friendCode: 'TOCA-HOST' }, { overwrite: true });

  const guestSock = makeFakeSocket({ userId: 'u-guest', nickname: 'Bia', friendCode: 'TOCA-GUST' });
  const hostSock = makeFakeSocket({ userId: 'u-host', nickname: 'Ana Host', friendCode: 'TOCA-HOST' });
  // Push guest first, host second to verify host is sorted first
  sockets.push(guestSock, hostSock);

  const members = core.getMembers();
  assert.equal(members.length, 2);
  assert.equal(members[0].userId, 'u-host');
  assert.equal(members[0].isHost, true);
  assert.equal(members[1].userId, 'u-guest');
  assert.equal(members[1].isHost, false);

  const snap = core.buildSnapshot(2000);
  assert.equal(snap.type, 'room_state');
  assert.equal(snap.host.userId, 'u-host');
  assert.equal(snap.host.nickname, 'Ana Host');
  assert.equal(snap.members[0].isHost, true);

  core.broadcastPresence();
  assert.equal(guestSock.sent.length, 1);
  assert.equal(guestSock.sent[0].type, 'presence');
  assert.equal(guestSock.sent[0].host.userId, 'u-host');
  assert.equal(guestSock.sent[0].members[0].isHost, true);
});

test('StudyRoomCore Pomodoro start/pause/skip/alarm and chat work cleanly', async () => {
  const db = new DatabaseSync(':memory:');
  const sockets = [makeFakeSocket({ userId: 'u1', nickname: 'Host', friendCode: 'TOCA-1111' })];
  let alarmTs = null;

  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async (ts) => { alarmTs = ts; },
    deleteAlarm: async () => { alarmTs = null; },
  });
  core.setHost({ userId: 'u1', nickname: 'Host', friendCode: 'TOCA-1111' });

  const now = 1_000_000;
  await core.handleMessage({ userId: 'u1', nickname: 'Host', friendCode: 'TOCA-1111' }, JSON.stringify({ type: 'pomo:start' }), now);
  assert.equal(core.getPomoState(now).running, true);
  // When a member is connected, earliest alarm is the 5-min revalidation tick (coexisting with 25-min Pomodoro end)
  assert.equal(alarmTs, now + REVALIDATE_INTERVAL_MS);
  assert.equal(core.getPomoState(now).targetEndMs, now + 1500 * 1000);
  assert.equal(sockets[0].sent.length, 1);
  assert.equal(sockets[0].sent[0].type, 'pomo');
  assert.equal(sockets[0].sent[0].pomo.running, true);
  assert.equal(sockets[0].sent[0].message.systemKey, 'roomSysStarted');
  assert.equal(sockets[0].sent[0].messages, undefined);

  await core.onAlarm(now + 1500 * 1000);
  const afterAlarm = core.getPomoState(now + 1500 * 1000);
  assert.equal(afterAlarm.running, false);
  assert.equal(afterAlarm.phase, 'shortBreak');
  assert.equal(sockets[0].sent.length, 2);
  assert.equal(sockets[0].sent[1].type, 'pomo');
  assert.equal(sockets[0].sent[1].phaseCompleted, 'focus');
  assert.equal(sockets[0].sent[1].message.systemKey, 'roomSysFocusDone');

  await core.handleMessage(
    { userId: 'u1', nickname: 'Host', friendCode: 'TOCA-1111' },
    JSON.stringify({ type: 'chat', text: 'Bora focar!' }),
    now + 1600
  );
  const msgs = core.getMessages();
  const chatMsg = msgs.find((m) => m.kind === 'chat' && m.text === 'Bora focar!');
  assert.ok(chatMsg);
  assert.deepEqual(core.getMessageById(chatMsg.id), chatMsg);
  assert.equal(core.getMessageById(999999), null);
  assert.equal(core.getMessageById('abc'), null);
  assert.equal(core.getMessageById(-1), null);
});

test('StudyRoomCore enforces host-only Pomodoro with absent-host fallback and 1s chat rate limit', async () => {
  const db = new DatabaseSync(':memory:');
  const hostSock = makeFakeSocket({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST' });
  const guestSock = makeFakeSocket({ userId: 'u-guest', nickname: 'Guest', friendCode: 'TOCA-GUST' });
  const sockets = [hostSock, guestSock];

  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  });
  core.setHost({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST' });

  const t0 = 5_000_000;
  // Guest cannot start/skip/config while host is connected
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'pomo:start' }), t0, guestSock);
  assert.equal(core.getPomoState(t0).running, false);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'pomo:skip' }), t0 + 10, guestSock);
  assert.equal(core.getPomoState(t0 + 10).phase, 'focus');

  // Host can start and pause
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:start' }), t0 + 20, hostSock);
  assert.equal(core.getPomoState(t0 + 20).running, true);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'pomo:pause' }), t0 + 30, guestSock);
  assert.equal(core.getPomoState(t0 + 30).running, true);

  // Host disconnects -> guest can now control Pomodoro so room never stalls
  sockets.shift();
  assert.equal(core.canControlPomodoro('u-guest'), true);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'pomo:pause' }), t0 + 40, guestSock);
  assert.equal(core.getPomoState(t0 + 40).running, false);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'pomo:reset' }), t0 + 50, guestSock);
  assert.equal(core.getPomoState(t0 + 50).remainingSec, 1500);

  // Chat rate limit: 2 messages 200ms apart -> only 1 saved; 3rd message after 1200ms -> saved
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'chat', text: 'Oi 1' }), t0 + 1000, guestSock);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'chat', text: 'Spam 2' }), t0 + 1200, guestSock);
  await core.handleMessage(guestSock.attachment, JSON.stringify({ type: 'chat', text: 'Oi 3' }), t0 + 2200, guestSock);
  const chatTexts = core.getMessages().filter((m) => m.kind === 'chat').map((m) => m.text);
  assert.deepEqual(chatTexts, ['Oi 1', 'Oi 3']);

  // Verify systemKey is populated on system messages
  const sysKeys = core.getMessages().filter((m) => m.kind === 'system').map((m) => m.systemKey);
  assert.equal(sysKeys.includes('roomSysStarted'), true);
});

test('StudyRoomCore migrates legacy room_messages table without system_key', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE room_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      phase TEXT NOT NULL,
      running INTEGER NOT NULL,
      remaining_sec INTEGER NOT NULL,
      target_end_ms INTEGER NOT NULL,
      focus_min INTEGER NOT NULL,
      break_min INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE room_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      nickname TEXT NOT NULL,
      friend_code TEXT NOT NULL,
      text TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'chat',
      created_at INTEGER NOT NULL
    );
  `);
  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => [],
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  });
  const saved = core.insertMessage({
    userId: 'system',
    nickname: 'Toca Foco',
    text: 'done',
    kind: 'system',
    systemKey: 'roomSysFocusDone',
  });
  assert.equal(saved.systemKey, 'roomSysFocusDone');
});

test('StudyRoomCore broadcastPresence excludes closing socket and stamps serverNowMs', () => {
  const db = new DatabaseSync(':memory:');
  const hostSock = makeFakeSocket({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST' });
  const closingSock = makeFakeSocket({ userId: 'u-bye', nickname: 'Saindo', friendCode: 'TOCA-BYE' });
  const sockets = [hostSock, closingSock];

  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  });
  core.setHost({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST' });

  core.broadcastPresence(closingSock, 123456789);
  assert.equal(closingSock.sent.length, 0);
  assert.equal(hostSock.sent.length, 1);
  assert.equal(hostSock.sent[0].type, 'presence');
  assert.equal(hostSock.sent[0].serverNowMs, 123456789);
  assert.deepEqual(hostSock.sent[0].members.map((m) => m.userId), ['u-host']);
});

test('StudyRoomCore enforces 1s rate limit across pomo:* commands and broadcasts lightweight pomo deltas', async () => {
  const db = new DatabaseSync(':memory:');
  const hostSock = makeFakeSocket({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST01' });
  const sockets = [hostSock];

  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async () => {},
    deleteAlarm: async () => {},
  });
  core.setHost({ userId: 'u-host', nickname: 'Host', friendCode: 'TOCA-HOST01' });

  const t0 = 9_000_000;
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:start' }), t0, hostSock);
  assert.equal(core.getPomoState(t0).running, true);
  assert.equal(hostSock.sent.length, 1);
  assert.equal(hostSock.sent[0].type, 'pomo');

  // Commands within 1s across different pomo:* types are dropped
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:pause' }), t0 + 200, hostSock);
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:config', focusMin: 40, breakMin: 10 }), t0 + 500, hostSock);
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:skip' }), t0 + 999, hostSock);
  assert.equal(core.getPomoState(t0 + 999).running, true);
  assert.equal(core.getPomoState(t0 + 999).focusMin, 25);
  assert.equal(core.getPomoState(t0 + 999).phase, 'focus');
  assert.equal(hostSock.sent.length, 1);

  // Command at >= 1000ms succeeds and broadcasts delta without messages array
  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:pause' }), t0 + 1000, hostSock);
  assert.equal(core.getPomoState(t0 + 1000).running, false);
  assert.equal(hostSock.sent.length, 2);
  assert.equal(hostSock.sent[1].type, 'pomo');
  assert.equal(hostSock.sent[1].pomo.running, false);
  assert.equal(hostSock.sent[1].messages, undefined);

  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:config', focusMin: 40, breakMin: 10 }), t0 + 2000, hostSock);
  assert.equal(core.getPomoState(t0 + 2000).focusMin, 40);

  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:skip' }), t0 + 3000, hostSock);
  assert.equal(core.getPomoState(t0 + 3000).phase, 'shortBreak');

  await core.handleMessage(hostSock.attachment, JSON.stringify({ type: 'pomo:reset' }), t0 + 4000, hostSock);
  assert.equal(core.getPomoState(t0 + 4000).remainingSec, 600);
});

test('StudyRoomCore purges messages older than 30d and runs idle deleteAll alarm (C4)', async () => {
  const db = new DatabaseSync(':memory:');
  const sockets = [];
  let alarmTs = null;
  let deleteAllCount = 0;

  const core = new StudyRoomCore({
    sql: createDoSqlAdapter(db),
    getSockets: () => sockets,
    setAlarm: async (ts) => { alarmTs = ts; },
    deleteAlarm: async () => { alarmTs = null; },
    deleteAll: async () => { deleteAllCount += 1; },
  });

  const baseNow = 10_000_000_000;
  core.insertMessage({
    userId: 'u1',
    nickname: 'Old',
    text: 'mensagem antiga',
    kind: 'chat',
    createdAt: baseNow - MESSAGE_RETENTION_MS - 5000,
  });
  core.insertMessage({
    userId: 'u1',
    nickname: 'Fresh',
    text: 'mensagem recente',
    kind: 'chat',
    createdAt: baseNow - 1000,
  });

  // getMessages purges messages older than 30 days
  const visible = core.getMessages(baseNow);
  assert.deepEqual(visible.map((m) => m.text), ['mensagem recente']);

  // Empty room schedules 30-day idle purge alarm and fires deleteAll on expiry
  const scheduled = await core.scheduleIdlePurgeIfEmpty(baseNow);
  assert.equal(scheduled, true);
  assert.equal(alarmTs, baseNow + IDLE_ROOM_PURGE_MS);

  await core.onAlarm(baseNow + 10_000);
  assert.equal(deleteAllCount, 0);

  await core.onAlarm(baseNow + IDLE_ROOM_PURGE_MS);
  assert.equal(deleteAllCount, 1);
});
