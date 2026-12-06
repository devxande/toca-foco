import { DurableObject } from 'cloudflare:workers';
import { StudyRoomCore } from './room-core.js';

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
        pomo: this.core.getPomoState(),
        members: this.core.getMembers(),
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const member = {
      userId: request.headers.get('X-User-Id') || crypto.randomUUID(),
      nickname: request.headers.get('X-User-Nickname') || 'Visitante',
      friendCode: request.headers.get('X-User-FriendCode') || '',
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(member);

    this.core.sendSnapshotToSocket(server);
    this.core.broadcastPresence();

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    const member = ws.deserializeAttachment();
    await this.core.handleMessage(member, message);
  }

  async webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence();
  }

  async webSocketError(ws) {
    try {
      ws.close();
    } catch {
      // Ignore already-closed socket
    }
    this.core.broadcastPresence();
  }

  async alarm() {
    await this.core.onAlarm();
  }
}
