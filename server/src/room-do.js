import { DurableObject } from 'cloudflare:workers';
import { StudyRoomCore } from './room-core.js';

function decodeHeader(raw, fallback = '') {
  if (!raw) return fallback;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw || fallback;
  }
}

export class StudyRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.core = null;
    ctx.blockConcurrencyWhile(async () => {
      this.core = new StudyRoomCore({
        sql: this.ctx.storage.sql,
        getSockets: () => this.ctx.getWebSockets(),
        setAlarm: (ts) => this.ctx.storage.setAlarm(ts),
        deleteAlarm: () => this.ctx.storage.deleteAlarm(),
        deleteAll: () => this.ctx.storage.deleteAll(),
      });
    });
    if (typeof ctx.setWebSocketAutoResponse === 'function' && typeof WebSocketRequestResponsePair !== 'undefined') {
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade') || '';
    if (upgradeHeader.toLowerCase() !== 'websocket') {
      const url = new URL(request.url);
      const msgMatch = url.pathname.match(/^\/internal\/message\/([^/]+)$/);
      if (request.method === 'GET' && msgMatch) {
        return Response.json({ message: this.core.getMessageById(decodeURIComponent(msgMatch[1])) });
      }
      const kickMatch = url.pathname.match(/^\/internal\/kick\/([^/]+)$/);
      if (request.method === 'POST' && kickMatch) {
        const targetUserId = decodeURIComponent(kickMatch[1]);
        let kicked = 0;
        for (const sock of this.ctx.getWebSockets()) {
          const meta = typeof sock.deserializeAttachment === 'function'
            ? sock.deserializeAttachment()
            : null;
          if (meta && meta.userId === targetUserId) {
            try {
              sock.close(4002, 'session_revoked');
            } catch {
              // Ignore close error on stale socket
            }
            kicked += 1;
          }
        }
        this.core.broadcastPresence();
        await this.core.scheduleIdlePurgeIfEmpty();
        return Response.json({ ok: true, kicked });
      }
      if (request.method === 'POST' && url.pathname === '/internal/purge') {
        for (const sock of this.ctx.getWebSockets()) {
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
        await this.ctx.storage.deleteAll();
        return Response.json({ ok: true });
      }
      return Response.json({
        host: this.core.getHost(),
        pomo: this.core.getPomoState(),
        members: this.core.getMembers(),
      });
    }

    const member = {
      userId: request.headers.get('X-User-Id') || crypto.randomUUID(),
      nickname: decodeHeader(request.headers.get('X-User-Nickname'), 'Visitante'),
      friendCode: request.headers.get('X-User-FriendCode') || '',
      tokenVersion: Number(request.headers.get('X-User-Token-Version') || 0),
    };

    const members = this.core.getMembers();
    if (members.length >= 50 && !members.some((m) => m.userId === member.userId)) {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      try {
        server.send(JSON.stringify({ type: 'error', code: 'room_full' }));
      } catch {
        // Ignore send error
      }
      server.close(4001, 'room_full');
      return new Response(null, { status: 101, webSocket: client });
    }

    for (const sock of this.ctx.getWebSockets()) {
      if (typeof sock.readyState === 'number' && sock.readyState !== 1) continue;
      const existing = typeof sock.deserializeAttachment === 'function'
        ? sock.deserializeAttachment()
        : null;
      if (existing && existing.userId === member.userId) {
        try {
          sock.close(4000, 'replaced');
        } catch {
          // Ignore close error on stale socket
        }
      }
    }

    const pair = new WebSocketPair();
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
    server.serializeAttachment(member);

    this.core.sendSnapshotToSocket(server);
    this.core.broadcastPresence();

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    const member = ws.deserializeAttachment();
    if (this.env && this.env.DB && member && member.userId) {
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
        this.core.broadcastPresence(ws);
        return;
      }
    }
    await this.core.handleMessage(member, message, Date.now(), ws);
  }

  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence(ws);
    await this.core.scheduleIdlePurgeIfEmpty();
  }

  async webSocketError(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence(ws);
    await this.core.scheduleIdlePurgeIfEmpty();
  }

  async alarm() {
    await this.core.onAlarm();
  }
}
