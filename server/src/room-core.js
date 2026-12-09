// Pure stateful engine for synchronized Pomodoro + WebSocket chat inside a StudyRoom Durable Object

const MAX_CHAT_HISTORY = 80;
const CHAT_RATE_LIMIT_MS = 1000;
const POMO_RATE_LIMIT_MS = 1000;
export const MESSAGE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const IDLE_ROOM_PURGE_MS = 30 * 24 * 60 * 60 * 1000;
export const REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

export class StudyRoomCore {
  constructor({ sql, getSockets, setAlarm, deleteAlarm, deleteAll = null }) {
    this.sql = sql;
    this.getSockets = getSockets;
    this.setAlarm = setAlarm;
    this.deleteAlarm = deleteAlarm;
    this.deleteAll = deleteAll;
    this.lastChatByUser = new Map();
    this.lastPomoByUser = new Map();

    this.ensureSchema();
  }

  ensureSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        phase TEXT NOT NULL,
        running INTEGER NOT NULL,
        remaining_sec INTEGER NOT NULL,
        target_end_ms INTEGER NOT NULL,
        focus_min INTEGER NOT NULL,
        break_min INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        host_user_id TEXT NOT NULL DEFAULT '',
        host_nickname TEXT NOT NULL DEFAULT '',
        host_friend_code TEXT NOT NULL DEFAULT ''
      )
    `);

    const cols = new Set(
      this.sql.exec('PRAGMA table_info(room_state)').toArray().map((c) => c.name)
    );
    if (!cols.has('host_user_id')) {
      this.sql.exec("ALTER TABLE room_state ADD COLUMN host_user_id TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.has('host_nickname')) {
      this.sql.exec("ALTER TABLE room_state ADD COLUMN host_nickname TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.has('host_friend_code')) {
      this.sql.exec("ALTER TABLE room_state ADD COLUMN host_friend_code TEXT NOT NULL DEFAULT ''");
    }

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        friend_code TEXT NOT NULL,
        text TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'chat',
        system_key TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      )
    `);

    const msgCols = new Set(
      this.sql.exec('PRAGMA table_info(room_messages)').toArray().map((c) => c.name)
    );
    if (!msgCols.has('system_key')) {
      this.sql.exec("ALTER TABLE room_messages ADD COLUMN system_key TEXT NOT NULL DEFAULT ''");
    }

    const existing = this.sql.exec('SELECT id FROM room_state WHERE id = 1').toArray();
    if (existing.length === 0) {
      const now = Date.now();
      this.sql.exec(
        `INSERT INTO room_state (id, phase, running, remaining_sec, target_end_ms, focus_min, break_min, updated_at)
         VALUES (1, 'focus', 0, 1500, 0, 25, 5, ?)`,
        now
      );
    }
  }

  readRow() {
    const rows = this.sql.exec('SELECT * FROM room_state WHERE id = 1').toArray();
    return rows[0] || {
      id: 1,
      phase: 'focus',
      running: 0,
      remaining_sec: 1500,
      target_end_ms: 0,
      focus_min: 25,
      break_min: 5,
      updated_at: Date.now(),
    };
  }

  getPomoState(nowMs = Date.now()) {
    const row = this.readRow();
    const running = Boolean(row.running);
    const remainingSec = running && row.target_end_ms > 0
      ? Math.max(0, Math.ceil((row.target_end_ms - nowMs) / 1000))
      : Math.max(0, Number(row.remaining_sec) || 0);

    return {
      phase: row.phase === 'shortBreak' ? 'shortBreak' : 'focus',
      running,
      remainingSec,
      targetEndMs: running ? Number(row.target_end_ms) : 0,
      focusMin: Number(row.focus_min) || 25,
      breakMin: Number(row.break_min) || 5,
      serverNowMs: nowMs,
    };
  }

  purgeExpiredMessages(nowMs = Date.now()) {
    const cutoff = nowMs - MESSAGE_RETENTION_MS;
    this.sql.exec('DELETE FROM room_messages WHERE created_at < ?', cutoff);
  }

  getMessages(nowMs = null) {
    if (Number.isFinite(nowMs)) {
      this.purgeExpiredMessages(nowMs);
    }
    const rows = this.sql.exec(
      `SELECT id, user_id, nickname, friend_code, text, kind, system_key, created_at
       FROM room_messages
       ORDER BY id DESC
       LIMIT ?`,
      MAX_CHAT_HISTORY
    ).toArray();
    return rows.reverse().map((r) => ({
      id: r.id,
      userId: r.user_id,
      nickname: r.nickname,
      friendCode: r.friend_code,
      text: r.text,
      kind: r.kind || 'chat',
      systemKey: r.system_key || '',
      createdAt: r.created_at,
    }));
  }

  getMessageById(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) return null;
    const rows = this.sql.exec(
      `SELECT id, user_id, nickname, friend_code, text, kind, system_key, created_at
       FROM room_messages
       WHERE id = ?
       LIMIT 1`,
      numId
    ).toArray();
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.user_id,
      nickname: r.nickname,
      friendCode: r.friend_code,
      text: r.text,
      kind: r.kind || 'chat',
      systemKey: r.system_key || '',
      createdAt: r.created_at,
    };
  }

  getHost() {
    const row = this.readRow();
    if (!row.host_user_id) return null;
    return {
      userId: row.host_user_id,
      nickname: row.host_nickname || 'Host',
      friendCode: row.host_friend_code || '',
    };
  }

  setHost({ userId, nickname, friendCode = '' } = {}, { overwrite = false } = {}) {
    if (!userId) return this.getHost();
    const row = this.readRow();
    if (overwrite || !row.host_user_id) {
      this.sql.exec(
        'UPDATE room_state SET host_user_id = ?, host_nickname = ?, host_friend_code = ? WHERE id = 1',
        String(userId),
        String(nickname || 'Host'),
        String(friendCode || '')
      );
    }
    return this.getHost();
  }

  getMembers(excludeSocket = null) {
    const sockets = this.getSockets() || [];
    const host = this.getHost();
    const byId = new Map();
    for (const sock of sockets) {
      if (sock === excludeSocket) continue;
      if (typeof sock.readyState === 'number' && sock.readyState !== 1) continue;
      const meta = typeof sock.deserializeAttachment === 'function'
        ? sock.deserializeAttachment()
        : sock.attachment;
      if (meta && meta.userId && !byId.has(meta.userId)) {
        byId.set(meta.userId, {
          userId: meta.userId,
          nickname: meta.nickname || 'Visitante',
          friendCode: meta.friendCode || '',
          isHost: Boolean(host && host.userId === meta.userId),
        });
      }
    }
    const members = Array.from(byId.values());
    members.sort((a, b) => (a.isHost === b.isHost ? 0 : (a.isHost ? -1 : 1)));
    return members;
  }

  insertMessage({ userId, nickname, friendCode = '', text, kind = 'chat', systemKey = '', createdAt = Date.now() }) {
    const inserted = this.sql.exec(
      `INSERT INTO room_messages (user_id, nickname, friend_code, text, kind, system_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       RETURNING id, user_id, nickname, friend_code, text, kind, system_key, created_at`,
      userId,
      nickname,
      friendCode,
      text,
      kind,
      systemKey,
      createdAt
    ).toArray();

    this.sql.exec(
      `DELETE FROM room_messages
       WHERE id NOT IN (
         SELECT id FROM room_messages ORDER BY id DESC LIMIT ?
       )`,
      MAX_CHAT_HISTORY
    );

    const r = inserted[0];
    return {
      id: r.id,
      userId: r.user_id,
      nickname: r.nickname,
      friendCode: r.friend_code,
      text: r.text,
      kind: r.kind,
      systemKey: r.system_key || '',
      createdAt: r.created_at,
    };
  }

  broadcast(payload, excludeSocket = null) {
    const encoded = JSON.stringify(payload);
    for (const sock of this.getSockets() || []) {
      if (sock === excludeSocket) continue;
      if (typeof sock.readyState === 'number' && sock.readyState !== 1) continue;
      try {
        sock.send(encoded);
      } catch {
        // Ignore stale socket during broadcast
      }
    }
  }

  buildSnapshot(nowMs = Date.now(), extra = {}) {
    return {
      type: 'room_state',
      host: this.getHost(),
      pomo: this.getPomoState(nowMs),
      members: this.getMembers(),
      messages: this.getMessages(nowMs),
      ...extra,
    };
  }

  async scheduleNextAlarm(nowMs = Date.now()) {
    const row = this.readRow();
    const hasMembers = this.getMembers().length > 0;
    const candidates = [];

    if (row.running && Number(row.target_end_ms) > nowMs) {
      candidates.push(Number(row.target_end_ms));
    }
    if (hasMembers) {
      candidates.push(nowMs + REVALIDATE_INTERVAL_MS);
    } else if (!row.running) {
      candidates.push(nowMs + IDLE_ROOM_PURGE_MS);
    }

    if (candidates.length > 0) {
      const minTs = Math.min(...candidates);
      if (this.setAlarm) {
        await this.setAlarm(minTs);
      }
      return minTs;
    }

    if (this.deleteAlarm) {
      await this.deleteAlarm();
    }
    return null;
  }

  async scheduleIdlePurgeIfEmpty(nowMs = Date.now()) {
    if (this.getMembers().length === 0 && !this.readRow().running) {
      this.sql.exec('UPDATE room_state SET updated_at = ? WHERE id = 1', nowMs);
      await this.scheduleNextAlarm(nowMs);
      return true;
    }
    return false;
  }

  sendSnapshotToSocket(ws, nowMs = Date.now()) {
    try {
      ws.send(JSON.stringify(this.buildSnapshot(nowMs)));
    } catch {
      // Ignore send error on closed socket
    }
  }

  broadcastPresence(excludeSocket = null, nowMs = Date.now()) {
    this.broadcast({
      type: 'presence',
      host: this.getHost(),
      members: this.getMembers(excludeSocket),
      serverNowMs: nowMs,
    }, excludeSocket);
  }

  canControlPomodoro(userId) {
    const host = this.getHost();
    if (!host || !host.userId) return true;
    const hostConnected = this.getMembers().some((m) => m.userId === host.userId);
    if (!hostConnected) return true;
    return host.userId === userId;
  }

  async handleMessage(member, rawData, nowMs = Date.now(), ws = null) {
    let msg;
    try {
      const str = typeof rawData === 'string' ? rawData : new TextDecoder().decode(rawData);
      msg = JSON.parse(str);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    const actor = member && member.userId
      ? member
      : { userId: 'anon', nickname: 'Visitante', friendCode: '' };
    const current = this.getPomoState(nowMs);
    const phaseDurSec = (current.phase === 'shortBreak' ? current.breakMin : current.focusMin) * 60;

    const isPomoCmd =
      msg.type === 'pomo:start' ||
      msg.type === 'pomo:pause' ||
      msg.type === 'pomo:reset' ||
      msg.type === 'pomo:skip' ||
      msg.type === 'pomo:config';
    if (isPomoCmd) {
      if (!this.canControlPomodoro(actor.userId)) return;
      const lastPomoAt = this.lastPomoByUser.get(actor.userId) || 0;
      if (lastPomoAt > 0 && (nowMs - lastPomoAt) < POMO_RATE_LIMIT_MS) {
        return;
      }
      this.lastPomoByUser.set(actor.userId, nowMs);
    }

    switch (msg.type) {
      case 'pomo:start': {
        if (current.running) return;
        const nextRemaining = current.remainingSec > 0 ? current.remainingSec : phaseDurSec;
        const targetEndMs = nowMs + nextRemaining * 1000;
        this.sql.exec(
          `UPDATE room_state
           SET running = 1, remaining_sec = ?, target_end_ms = ?, updated_at = ?
           WHERE id = 1`,
          nextRemaining,
          targetEndMs,
          nowMs
        );
        await this.scheduleNextAlarm(nowMs);
        const sysMsg = this.insertMessage({
          userId: actor.userId,
          nickname: actor.nickname,
          friendCode: actor.friendCode,
          text: `${actor.nickname} iniciou o Pomodoro`,
          kind: 'system',
          systemKey: 'roomSysStarted',
          createdAt: nowMs,
        });
        this.broadcast({ type: 'pomo', pomo: this.getPomoState(nowMs), message: sysMsg });
        break;
      }

      case 'pomo:pause': {
        if (!current.running) return;
        const pausedRemaining = Math.max(0, current.remainingSec);
        this.sql.exec(
          `UPDATE room_state
           SET running = 0, remaining_sec = ?, target_end_ms = 0, updated_at = ?
           WHERE id = 1`,
          pausedRemaining,
          nowMs
        );
        await this.scheduleNextAlarm(nowMs);
        this.broadcast({ type: 'pomo', pomo: this.getPomoState(nowMs) });
        break;
      }

      case 'pomo:reset': {
        this.sql.exec(
          `UPDATE room_state
           SET running = 0, remaining_sec = ?, target_end_ms = 0, updated_at = ?
           WHERE id = 1`,
          phaseDurSec,
          nowMs
        );
        await this.scheduleNextAlarm(nowMs);
        this.broadcast({ type: 'pomo', pomo: this.getPomoState(nowMs) });
        break;
      }

      case 'pomo:skip': {
        const nextPhase = current.phase === 'focus' ? 'shortBreak' : 'focus';
        const nextDur = (nextPhase === 'shortBreak' ? current.breakMin : current.focusMin) * 60;
        this.sql.exec(
          `UPDATE room_state
           SET phase = ?, running = 0, remaining_sec = ?, target_end_ms = 0, updated_at = ?
           WHERE id = 1`,
          nextPhase,
          nextDur,
          nowMs
        );
        await this.scheduleNextAlarm(nowMs);
        this.broadcast({ type: 'pomo', pomo: this.getPomoState(nowMs) });
        break;
      }

      case 'pomo:config': {
        const focusMin = Math.max(1, Math.min(120, Math.floor(Number(msg.focusMin) || current.focusMin)));
        const breakMin = Math.max(1, Math.min(60, Math.floor(Number(msg.breakMin) || current.breakMin)));
        const nextRem = current.running
          ? current.remainingSec
          : (current.phase === 'shortBreak' ? breakMin : focusMin) * 60;
        this.sql.exec(
          `UPDATE room_state
           SET focus_min = ?, break_min = ?, remaining_sec = ?, updated_at = ?
           WHERE id = 1`,
          focusMin,
          breakMin,
          nextRem,
          nowMs
        );
        this.broadcast({ type: 'pomo', pomo: this.getPomoState(nowMs) });
        break;
      }

      case 'chat': {
        const cleanText = String(msg.text || '').trim().slice(0, 240);
        if (!cleanText) return;
        const sockMeta = ws && typeof ws.deserializeAttachment === 'function'
          ? ws.deserializeAttachment()
          : (ws && ws.attachment ? ws.attachment : null);
        const lastChatAt = (sockMeta && Number(sockMeta.lastChatAt)) || this.lastChatByUser.get(actor.userId) || 0;
        if (lastChatAt > 0 && (nowMs - lastChatAt) < CHAT_RATE_LIMIT_MS) {
          return;
        }
        this.lastChatByUser.set(actor.userId, nowMs);
        if (ws && typeof ws.serializeAttachment === 'function') {
          try {
            ws.serializeAttachment({ ...(sockMeta || actor), lastChatAt: nowMs });
          } catch {
            // Ignore attachment update errors on closing sockets
          }
        }
        const saved = this.insertMessage({
          userId: actor.userId,
          nickname: actor.nickname,
          friendCode: actor.friendCode,
          text: cleanText,
          kind: 'chat',
          createdAt: nowMs,
        });
        this.broadcast({ type: 'chat', message: saved });
        break;
      }

      case 'ping': {
        for (const sock of this.getSockets() || []) {
          const meta = typeof sock.deserializeAttachment === 'function'
            ? sock.deserializeAttachment()
            : sock.attachment;
          if (meta && meta.userId === actor.userId) {
            try {
              sock.send(JSON.stringify({ type: 'pong', nowMs }));
            } catch {}
          }
        }
        break;
      }
    }
  }

  async onAlarm(nowMs = Date.now()) {
    this.ensureSchema();
    this.purgeExpiredMessages(nowMs);
    const row = this.readRow();
    if (row.running) {
      if (Number(row.target_end_ms) > nowMs + 1000) {
        await this.scheduleNextAlarm(nowMs);
        return { purged: false };
      }

      const completedPhase = row.phase === 'shortBreak' ? 'shortBreak' : 'focus';
      const nextPhase = completedPhase === 'focus' ? 'shortBreak' : 'focus';
      const nextDur = (nextPhase === 'shortBreak' ? Number(row.break_min) || 5 : Number(row.focus_min) || 25) * 60;

      this.sql.exec(
        `UPDATE room_state
         SET phase = ?, running = 0, remaining_sec = ?, target_end_ms = 0, updated_at = ?
         WHERE id = 1`,
        nextPhase,
        nextDur,
        nowMs
      );

      const sysMsg = this.insertMessage({
        userId: 'system',
        nickname: 'Toca Foco',
        friendCode: '',
        text: completedPhase === 'focus'
          ? 'Ciclo de foco concluído! Hora da pausa.'
          : 'Pausa concluída! Hora de voltar ao foco.',
        kind: 'system',
        systemKey: completedPhase === 'focus' ? 'roomSysFocusDone' : 'roomSysBreakDone',
        createdAt: nowMs,
      });

      this.broadcast({
        type: 'pomo',
        pomo: this.getPomoState(nowMs),
        phaseCompleted: completedPhase,
        message: sysMsg,
      });
      await this.scheduleNextAlarm(nowMs);
      return { purged: false };
    }

    if (this.getMembers().length === 0 && (nowMs - Number(row.updated_at || 0)) >= IDLE_ROOM_PURGE_MS - 1000) {
      if (typeof this.deleteAlarm === 'function') {
        await this.deleteAlarm();
      }
      if (typeof this.deleteAll === 'function') {
        await this.deleteAll();
      }
      return { purged: true };
    }

    await this.scheduleNextAlarm(nowMs);
    return { purged: false };
  }
}
