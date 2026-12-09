import { StudyRoomCore } from './room-core.js';

const REVALIDATE_MSG_INTERVAL_MS = 60_000;

function decodeHeader(raw, fallback = '') {
  if (!raw) return fallback;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw || fallback;
  }
}

function getSocketAttachment(sock) {
  if (!sock) return null;
  try {
    return typeof sock.deserializeAttachment === 'function'
      ? sock.deserializeAttachment()
      : (sock.attachment || null);
  } catch {
    return null;
  }
}

function setSocketAttachment(sock, data) {
  if (!sock) return;
  try {
    if (typeof sock.serializeAttachment === 'function') {
      sock.serializeAttachment(data);
    } else {
      sock.attachment = data;
    }
  } catch {
    // Ignore attachment update error on closing socket
  }
}

function isOpenSocket(sock) {
  return Boolean(sock) && (typeof sock.readyState !== 'number' || sock.readyState === 1);
}

function createUpgradeResponse(client) {
  try {
    return new Response(null, { status: 101, webSocket: client });
  } catch {
    return { status: 101, webSocket: client };
  }
}

export class StudyRoomDOHandler {
  constructor({ ctx, env, WebSocketPairImpl = globalThis.WebSocketPair }) {
    this.ctx = ctx;
    this.env = env;
    this.WebSocketPairImpl = WebSocketPairImpl;
    this.purged = false;
    this.core = new StudyRoomCore({
      sql: ctx.storage.sql,
      getSockets: () => ctx.getWebSockets(),
      setAlarm: (ts) => ctx.storage.setAlarm(ts),
      deleteAlarm: () => ctx.storage.deleteAlarm(),
      deleteAll: () => ctx.storage.deleteAll(),
    });
  }

  async removeRoomPresence(userId, roomCode) {
    if (!this.env?.DB || !userId || !roomCode) return;
    try {
      await this.env.DB.prepare(
        'DELETE FROM room_presence WHERE user_id = ? AND room_code = ?'
      ).bind(userId, roomCode).run();
    } catch {
      // Best-effort presence cleanup
    }
  }

  async revalidateConnectedSockets(nowMs = Date.now()) {
    const sockets = this.ctx.getWebSockets() || [];
    const openEntries = [];
    const userIdSet = new Set();

    for (const sock of sockets) {
      if (!isOpenSocket(sock)) continue;
      const att = getSocketAttachment(sock);
      if (!att || !att.userId) continue;
      openEntries.push({ sock, att });
      userIdSet.add(att.userId);
    }

    const userIds = Array.from(userIdSet);
    if (!this.env?.DB || userIds.length === 0) {
      return 0;
    }

    let rows;
    try {
      const placeholders = userIds.map(() => '?').join(', ');
      const res = await this.env.DB.prepare(
        `SELECT id, token_version, suspended_at FROM users WHERE id IN (${placeholders})`
      ).bind(...userIds).all();
      rows = res?.results || [];
    } catch (err) {
      console.warn('revalidateConnectedSockets D1 query failed:', err);
      return 0;
    }

    const userMap = new Map();
    for (const row of rows) {
      if (row && row.id) {
        userMap.set(row.id, row);
      }
    }

    let kicked = 0;
    for (const { sock, att } of openEntries) {
      const row = userMap.get(att.userId);
      const revoked =
        !row ||
        Boolean(row.suspended_at) ||
        Number(row.token_version || 0) !== Number(att.tokenVersion || 0);

      if (revoked) {
        try {
          sock.send(JSON.stringify({ type: 'error', code: 'session_revoked' }));
        } catch {
          // Ignore send error on closing socket
        }
        try {
          sock.close(4002, 'session_revoked');
        } catch {
          // Ignore close error on stale socket
        }
        await this.removeRoomPresence(att.userId, att.roomCode);
        kicked += 1;
      } else {
        setSocketAttachment(sock, { ...att, validatedAt: nowMs });
      }
    }

    if (kicked > 0) {
      this.core.broadcastPresence();
    }
    return kicked;
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade') || '';
    if (upgradeHeader.toLowerCase() !== 'websocket') {
      const url = new URL(request.url);
      const msgMatch = url.pathname.match(/^\/internal\/message\/([^/]+)$/);
      if (request.method === 'GET' && msgMatch) {
        if (this.purged) return Response.json({ message: null });
        return Response.json({ message: this.core.getMessageById(decodeURIComponent(msgMatch[1])) });
      }

      const kickMatch = url.pathname.match(/^\/internal\/kick\/([^/]+)$/);
      if (request.method === 'POST' && kickMatch) {
        if (this.purged) return Response.json({ ok: true, kicked: 0 });
        const targetUserId = decodeURIComponent(kickMatch[1]);
        let kicked = 0;
        for (const sock of this.ctx.getWebSockets() || []) {
          const meta = getSocketAttachment(sock);
          if (meta && meta.userId === targetUserId) {
            try {
              sock.close(4002, 'session_revoked');
            } catch {
              // Ignore close error on stale socket
            }
            await this.removeRoomPresence(meta.userId, meta.roomCode);
            kicked += 1;
          }
        }
        this.core.broadcastPresence();
        await this.core.scheduleNextAlarm();
        return Response.json({ ok: true, kicked });
      }

      if (request.method === 'POST' && url.pathname === '/internal/purge') {
        const force = url.searchParams.get('force') === '1';
        const sockets = this.ctx.getWebSockets() || [];
        const hasActive = sockets.some((s) => isOpenSocket(s));
        if (!force && hasActive) {
          return Response.json({ ok: false, error: 'room_active' }, { status: 409 });
        }

        const roomCodesToClear = new Set();
        const paramRoomCode = url.searchParams.get('roomCode');
        if (paramRoomCode) roomCodesToClear.add(paramRoomCode);
        if (typeof this.ctx.id?.name === 'string' && this.ctx.id.name) {
          roomCodesToClear.add(this.ctx.id.name);
        }

        for (const sock of sockets) {
          const meta = getSocketAttachment(sock);
          if (meta?.roomCode) roomCodesToClear.add(meta.roomCode);
          try {
            sock.close(4003, 'room_deleted');
          } catch {
            // Ignore close error on stale socket
          }
        }

        try {
          await this.ctx.storage.deleteAlarm();
        } catch {
          // Ignore alarm deletion error
        }

        if (this.env?.DB) {
          for (const rc of roomCodesToClear) {
            try {
              await this.env.DB.prepare('DELETE FROM room_presence WHERE room_code = ?').bind(rc).run();
            } catch {
              // Best-effort presence cleanup
            }
          }
        }

        await this.ctx.storage.deleteAll();
        this.purged = true;
        return Response.json({ ok: true });
      }

      if (this.purged) {
        return Response.json({ host: null, pomo: null, members: [] });
      }

      return Response.json({
        host: this.core.getHost(),
        pomo: this.core.getPomoState(),
        members: this.core.getMembers(),
      });
    }

    if (this.purged) {
      this.purged = false;
      this.core.ensureSchema();
    }

    const roomCode = request.headers.get('X-Room-Code') || '';
    const member = {
      userId: request.headers.get('X-User-Id') || crypto.randomUUID(),
      nickname: decodeHeader(request.headers.get('X-User-Nickname'), 'Visitante'),
      friendCode: request.headers.get('X-User-FriendCode') || '',
      tokenVersion: Number(request.headers.get('X-User-Token-Version') || 0),
      roomCode,
      validatedAt: Date.now(),
    };

    const members = this.core.getMembers();
    if (members.length >= 50 && !members.some((m) => m.userId === member.userId)) {
      const pair = new this.WebSocketPairImpl();
      const [client, server] = Object.values(pair);
      server.accept();
      try {
        server.send(JSON.stringify({ type: 'error', code: 'room_full' }));
      } catch {
        // Ignore send error
      }
      server.close(4001, 'room_full');
      return createUpgradeResponse(client);
    }

    for (const sock of this.ctx.getWebSockets() || []) {
      if (!isOpenSocket(sock)) continue;
      const existing = getSocketAttachment(sock);
      if (existing && existing.userId === member.userId) {
        try {
          sock.close(4000, 'replaced');
        } catch {
          // Ignore close error on stale socket
        }
      }
    }

    this.core.ensureSchema();

    const pair = new this.WebSocketPairImpl();
    const [client, server] = Object.values(pair);

    const hostId = request.headers.get('X-Room-Host-Id');
    if (hostId) {
      this.core.setHost(
        {
          userId: hostId,
          nickname: decodeHeader(request.headers.get('X-Room-Host-Nickname'), 'Host'),
          friendCode: request.headers.get('X-Room-Host-FriendCode') || '',
        },
        { overwrite: true }
      );
    }

    this.ctx.acceptWebSocket(server);
    setSocketAttachment(server, member);

    this.core.sendSnapshotToSocket(server);
    this.core.broadcastPresence();
    await this.core.scheduleNextAlarm();

    return createUpgradeResponse(client);
  }

  async webSocketMessage(ws, message) {
    let member = getSocketAttachment(ws);
    if (
      this.env?.DB &&
      member?.userId &&
      (Date.now() - Number(member.validatedAt || 0) >= REVALIDATE_MSG_INTERVAL_MS)
    ) {
      try {
        const row = await this.env.DB.prepare(
          'SELECT token_version, suspended_at FROM users WHERE id = ?'
        ).bind(member.userId).first();
        if (!row || row.suspended_at || Number(row.token_version || 0) !== Number(member.tokenVersion || 0)) {
          try {
            ws.send(JSON.stringify({ type: 'error', code: 'session_revoked' }));
          } catch {
            // Ignore send error
          }
          try {
            ws.close(4002, 'session_revoked');
          } catch {
            // Ignore close error
          }
          await this.removeRoomPresence(member.userId, member.roomCode);
          this.core.broadcastPresence(ws);
          return;
        }
        member = { ...member, validatedAt: Date.now() };
        setSocketAttachment(ws, member);
      } catch (err) {
        console.warn('webSocketMessage D1 revalidation failed:', err);
      }
    }

    await this.core.handleMessage(member, message, Date.now(), ws);
  }

  async _handleDisconnect(ws) {
    try {
      try {
        ws.close();
      } catch {
        // Ignore already-closed socket
      }
      const member = getSocketAttachment(ws);
      const stillConnected = Boolean(
        member?.userId &&
        (this.ctx.getWebSockets() || []).some((sock) => {
          if (sock === ws || !isOpenSocket(sock)) return false;
          const att = getSocketAttachment(sock);
          return Boolean(att && att.userId === member.userId);
        })
      );
      if (!stillConnected) {
        await this.removeRoomPresence(member?.userId, member?.roomCode);
      }
      if (this.purged) {
        return;
      }
      this.core.ensureSchema();
      this.core.broadcastPresence(ws);
      await this.core.scheduleNextAlarm();
    } catch {
      // Defensive disconnect cleanup
    }
  }

  async webSocketClose(ws) {
    await this._handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this._handleDisconnect(ws);
  }

  async alarm(nowMs = Date.now()) {
    if (this.purged && (this.ctx.getWebSockets() || []).length === 0) {
      return;
    }
    await this.revalidateConnectedSockets(nowMs);
    const res = await this.core.onAlarm(nowMs);
    if (res && res.purged) {
      this.purged = true;
      return;
    }
    await this.core.scheduleNextAlarm(nowMs);
  }
}
