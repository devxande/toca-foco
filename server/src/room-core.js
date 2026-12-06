// Pure stateful engine for synchronized Pomodoro + WebSocket chat inside a StudyRoom Durable Object

const MAX_CHAT_HISTORY = 80;

export class StudyRoomCore {
  constructor({ sql, getSockets, setAlarm, deleteAlarm }) {
    this.sql = sql;
    this.getSockets = getSockets;
    this.setAlarm = setAlarm;
    this.deleteAlarm = deleteAlarm;

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        phase TEXT NOT NULL,
        running INTEGER NOT NULL,
        remaining_sec INTEGER NOT NULL,
        target_end_ms INTEGER NOT NULL,
        focus_min INTEGER NOT NULL,
        break_min INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        friend_code TEXT NOT NULL,
        text TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'chat',
        created_at INTEGER NOT NULL
      )
    `);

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

  getMessages() {
    const rows = this.sql.exec(
      `SELECT id, user_id, nickname, friend_code, text, kind, created_at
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
      createdAt: r.created_at,
    }));
  }

  getMembers() {
    const sockets = this.getSockets() || [];
    const byId = new Map();
    for (const sock of sockets) {
      const meta = typeof sock.deserializeAttachment === 'function'
        ? sock.deserializeAttachment()
        : sock.attachment;
      if (meta && meta.userId && !byId.has(meta.userId)) {
        byId.set(meta.userId, {
          userId: meta.userId,
          nickname: meta.nickname || 'Visitante',
          friendCode: meta.friendCode || '',
        });
      }
    }
    return Array.from(byId.values());
  }

  insertMessage({ userId, nickname, friendCode = '', text, kind = 'chat', createdAt = Date.now() }) {
    const inserted = this.sql.exec(
      `INSERT INTO room_messages (user_id, nickname, friend_code, text, kind, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id, user_id, nickname, friend_code, text, kind, created_at`,
      userId,
      nickname,
      friendCode,
      text,
      kind,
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
      createdAt: r.created_at,
    };
  }

  broadcast(payload) {
    const encoded = JSON.stringify(payload);
    for (const sock of this.getSockets() || []) {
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
      pomo: this.getPomoState(nowMs),
      members: this.getMembers(),
      messages: this.getMessages(),
      ...extra,
    };
  }

  sendSnapshotToSocket(ws, nowMs = Date.now()) {
    try {
      ws.send(JSON.stringify(this.buildSnapshot(nowMs)));
    } catch {
      // Ignore send error on closed socket
    }
  }

  broadcastPresence() {
    this.broadcast({
      type: 'presence',
      members: this.getMembers(),
    });
  }

  async handleMessage(member, rawData, nowMs = Date.now()) {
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
        await this.setAlarm(targetEndMs);
        this.insertMessage({
          userId: actor.userId,
          nickname: actor.nickname,
          friendCode: actor.friendCode,
          text: `${actor.nickname} iniciou o Pomodoro`,
          kind: 'system',
          createdAt: nowMs,
        });
        this.broadcast(this.buildSnapshot(nowMs));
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
        await this.deleteAlarm();
        this.broadcast(this.buildSnapshot(nowMs));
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
        await this.deleteAlarm();
        this.broadcast(this.buildSnapshot(nowMs));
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
        await this.deleteAlarm();
        this.broadcast(this.buildSnapshot(nowMs));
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
        this.broadcast(this.buildSnapshot(nowMs));
        break;
      }

      case 'chat': {
        const cleanText = String(msg.text || '').trim().slice(0, 240);
        if (!cleanText) return;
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
    const row = this.readRow();
    if (!row.running) return;
    if (Number(row.target_end_ms) > nowMs + 1000) {
      await this.setAlarm(Number(row.target_end_ms));
      return;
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

    this.insertMessage({
      userId: 'system',
      nickname: 'Toca Foco',
      friendCode: '',
      text: completedPhase === 'focus'
        ? 'Ciclo de foco concluído! Hora da pausa.'
        : 'Pausa concluída! Hora de voltar ao foco.',
      kind: 'system',
      createdAt: nowMs,
    });

    this.broadcast(this.buildSnapshot(nowMs, { phaseCompleted: completedPhase }));
  }
}
