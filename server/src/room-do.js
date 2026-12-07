import { DurableObject } from 'cloudflare:workers';
import { StudyRoomDOHandler } from './room-do-handler.js';

export class StudyRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.handler = null;
    ctx.blockConcurrencyWhile(() => {
      this.handler = new StudyRoomDOHandler({ ctx: this.ctx, env: this.env });
    });
    if (typeof ctx.setWebSocketAutoResponse === 'function' && typeof WebSocketRequestResponsePair !== 'undefined') {
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
  }

  fetch(request) {
    return this.handler.fetch(request);
  }

  webSocketMessage(ws, message) {
    return this.handler.webSocketMessage(ws, message);
  }

  webSocketClose(ws) {
    return this.handler.webSocketClose(ws);
  }

  webSocketError(ws) {
    return this.handler.webSocketError(ws);
  }

  alarm() {
    return this.handler.alarm();
  }
}
