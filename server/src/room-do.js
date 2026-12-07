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
    this.core = null;
    ctx.blockConcurrencyWhile(async () => {
      this.core = new StudyRoomCore({
        sql: this.ctx.storage.sql,
        getSockets: () => this.ctx.getWebSockets(),
        setAlarm: (ts) => this.ctx.storage.setAlarm(ts),
        deleteAlarm: () => this.ctx.storage.deleteAlarm(),
      });
    });
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade') || '';
    if (upgradeHeader.toLowerCase() !== 'websocket') {
      return Response.json({
        host: this.core.getHost(),
        pomo: this.core.getPomoState(),
        members: this.core.getMembers(),
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const member = {
      userId: request.headers.get('X-User-Id') || crypto.randomUUID(),
      nickname: decodeHeader(request.headers.get('X-User-Nickname'), 'Visitante'),
      friendCode: request.headers.get('X-User-FriendCode') || '',
    };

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
    await this.core.handleMessage(member, message, Date.now(), ws);
  }

  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence(ws);
  }

  async webSocketError(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence(ws);
  }

  async alarm() {
    await this.core.onAlarm();
  }
}
