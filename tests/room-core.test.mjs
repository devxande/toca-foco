import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { StudyRoomCore } from '../server/src/room-core.js';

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
  assert.equal(alarmTs, now + 1500 * 1000);

  await core.onAlarm(now + 1500 * 1000);
  const afterAlarm = core.getPomoState(now + 1500 * 1000);
  assert.equal(afterAlarm.running, false);
  assert.equal(afterAlarm.phase, 'shortBreak');

  await core.handleMessage(
    { userId: 'u1', nickname: 'Host', friendCode: 'TOCA-1111' },
    JSON.stringify({ type: 'chat', text: 'Bora focar!' }),
    now + 1600
  );
  const msgs = core.getMessages();
  assert.equal(msgs.some((m) => m.kind === 'chat' && m.text === 'Bora focar!'), true);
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
