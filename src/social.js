// Social REST + WebSocket client for Toca Foco Phase 4B (Cloudflare Workers + D1 + Durable Objects)

export const DEFAULT_SOCIAL_API_URL = 'https://toca-foco-api.tocafoco.workers.dev';

export function buildWsUrl(apiUrl, roomCode, ticket) {
  const base = String(apiUrl || DEFAULT_SOCIAL_API_URL).trim().replace(/\/+$/, '');
  const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  const cleanCode = encodeURIComponent(String(roomCode || '').trim().toUpperCase());
  const cleanTicket = encodeURIComponent(String(ticket || '').trim());
  return `${wsBase}/api/rooms/${cleanCode}/ws?ticket=${cleanTicket}`;
}

async function apiJson(apiUrl, path, { method = 'GET', token = '', body = undefined } = {}) {
  const base = String(apiUrl || DEFAULT_SOCIAL_API_URL).trim().replace(/\/+$/, '');
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, error: 'offline', data: null };
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: (data && data.error) || `http_${res.status}`,
      data,
    };
  }
  return { ok: true, status: res.status, error: null, data };
}

export function apiRegister(apiUrl, { email, password, nickname, room, acceptedTerms = false }) {
  return apiJson(apiUrl, '/api/auth/register', {
    method: 'POST',
    body: { email, password, nickname, room, acceptedTerms: Boolean(acceptedTerms) },
  });
}

export function apiLogin(apiUrl, { email, password }) {
  return apiJson(apiUrl, '/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function apiGetMe(apiUrl, token) {
  return apiJson(apiUrl, '/api/me', { token });
}

export function apiSyncRoom(apiUrl, token, { nickname, room }) {
  return apiJson(apiUrl, '/api/me/room', {
    method: 'PUT',
    token,
    body: { nickname, room },
  });
}

export function apiGetFriends(apiUrl, token) {
  return apiJson(apiUrl, '/api/friends', { token });
}

export function apiGetFriendRequests(apiUrl, token) {
  return apiJson(apiUrl, '/api/friends/requests', { token });
}

export function apiAcceptFriendRequest(apiUrl, token, fromId) {
  return apiJson(apiUrl, `/api/friends/requests/${encodeURIComponent(fromId)}/accept`, {
    method: 'POST',
    token,
    body: {},
  });
}

export function apiDeleteFriendRequest(apiUrl, token, userId) {
  return apiJson(apiUrl, `/api/friends/requests/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    token,
  });
}

export function apiAddFriend(apiUrl, token, friendCode) {
  return apiJson(apiUrl, '/api/friends/add', {
    method: 'POST',
    token,
    body: { friendCode },
  });
}

export function apiRemoveFriend(apiUrl, token, friendId) {
  return apiJson(apiUrl, `/api/friends/${encodeURIComponent(friendId)}`, {
    method: 'DELETE',
    token,
  });
}

export function apiVisitFriend(apiUrl, token, friendCode) {
  return apiJson(apiUrl, `/api/visit/${encodeURIComponent(String(friendCode || '').trim().toUpperCase())}`, {
    token,
  });
}

export function apiCreateRoom(apiUrl, token) {
  return apiJson(apiUrl, '/api/rooms', {
    method: 'POST',
    token,
    body: {},
  });
}

export function apiGetRoom(apiUrl, token, roomCode) {
  return apiJson(apiUrl, `/api/rooms/${encodeURIComponent(String(roomCode || '').trim().toUpperCase())}`, {
    token,
  });
}

export function apiGetRoomTicket(apiUrl, token, roomCode) {
  return apiJson(apiUrl, `/api/rooms/${encodeURIComponent(String(roomCode || '').trim().toUpperCase())}/ticket`, {
    method: 'POST',
    token,
    body: {},
  });
}

export function apiDeleteMe(apiUrl, token, password) {
  return apiJson(apiUrl, '/api/me', {
    method: 'DELETE',
    token,
    body: { password },
  });
}

export function apiForgotPassword(apiUrl, email, locale = 'pt-BR') {
  return apiJson(apiUrl, '/api/auth/forgot-password', {
    method: 'POST',
    body: { email, locale },
  });
}

export function apiResetPassword(apiUrl, { email, code, newPassword }) {
  return apiJson(apiUrl, '/api/auth/reset-password', {
    method: 'POST',
    body: { email, code, newPassword },
  });
}

export function apiReportChat(apiUrl, token, { reportedUserId, reportedNickname, roomCode, messageId = null, messageText, reason }) {
  return apiJson(apiUrl, '/api/reports', {
    method: 'POST',
    token,
    body: { reportedUserId, reportedNickname, roomCode, messageId, messageText, reason },
  });
}

export function apiUpdatePresence(apiUrl, token, { isFocusing = false, online = true } = {}) {
  return apiJson(apiUrl, '/api/me/presence', {
    method: 'POST',
    token,
    body: { isFocusing: Boolean(isFocusing), online: Boolean(online) },
  });
}

export function apiAcceptTerms(apiUrl, token) {
  return apiJson(apiUrl, '/api/me/accept-terms', {
    method: 'POST',
    token,
    body: { acceptedTerms: true },
  });
}

const RECONNECT_BACKOFF_MS = [1000, 2000, 5000, 10000];

export class StudyRoomClient {
  constructor({
    WebSocketImpl = null,
    onRoomState = null,
    onPomoDelta = null,
    onChat = null,
    onPresence = null,
    onStatusChange = null,
    onError = null,
    fetchTicket = null,
  } = {}) {
    this.WebSocketImpl = WebSocketImpl || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    this.onRoomState = onRoomState;
    this.onPomoDelta = onPomoDelta;
    this.onChat = onChat;
    this.onPresence = onPresence;
    this.onStatusChange = onStatusChange;
    this.onError = onError;
    this.fetchTicket = fetchTicket;

    this.ws = null;
    this.roomCode = '';
    this.apiUrl = DEFAULT_SOCIAL_API_URL;
    this.connected = false;
    this.intentionalDisconnect = false;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.generation = 0;
  }

  connect({ apiUrl = DEFAULT_SOCIAL_API_URL, roomCode, ticket = '', token = '' }) {
    this.disconnect({ intentional: true });
    if (!this.WebSocketImpl) {
      throw new Error('WebSocket unavailable');
    }

    const cleanCode = String(roomCode || '').trim().toUpperCase();
    this.apiUrl = apiUrl;
    this.roomCode = cleanCode;
    this.intentionalDisconnect = false;
    this.reconnectAttempt = 0;
    this.generation += 1;
    this._openSocket(cleanCode, ticket || token, this.generation);
  }

  _openSocket(cleanCode, ticket, gen = this.generation) {
    if (!this.WebSocketImpl || gen !== this.generation || this.intentionalDisconnect || this.roomCode !== cleanCode) {
      return;
    }
    const url = buildWsUrl(this.apiUrl, cleanCode, ticket);
    const sock = new this.WebSocketImpl(url);
    this.ws = sock;
    this.emitStatus('connecting');

    sock.addEventListener('open', () => {
      if (this.ws !== sock || gen !== this.generation) return;
      this.connected = true;
      this.reconnectAttempt = 0;
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      this.emitStatus('connected');
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === 1) {
          try {
            this.ws.send('ping');
          } catch {
            // Ignore send error on closing socket
          }
        }
      }, 25_000);
    });

    sock.addEventListener('message', (event) => {
      if (this.ws !== sock || gen !== this.generation) return;
      this.handleIncoming(event.data);
    });

    sock.addEventListener('close', (ev) => {
      if (this.ws !== sock || gen !== this.generation) return;
      this.connected = false;
      this.ws = null;
      clearInterval(this.pingTimer);
      this.pingTimer = null;
      const code = ev && typeof ev.code === 'number' ? ev.code : 1006;
      const isFatalClose = code === 1000 || (code >= 4000 && code < 5000);
      if (!this.intentionalDisconnect && !isFatalClose && this.fetchTicket && this.roomCode) {
        this._scheduleReconnect();
      } else {
        if (isFatalClose) {
          const closedRoom = this.roomCode;
          this.roomCode = '';
          if (code >= 4000 && code < 5000) {
            this.emitStatus('closed', { code, reason: (ev && ev.reason) || '', roomCode: closedRoom });
            return;
          }
        }
        this.emitStatus('disconnected');
      }
    });

    sock.addEventListener('error', () => {
      if (this.ws !== sock || gen !== this.generation) return;
      this.emitStatus('error');
    });
  }

  _scheduleReconnect() {
    if (this.reconnectAttempt >= RECONNECT_BACKOFF_MS.length) {
      const code = this.roomCode;
      this.roomCode = '';
      this.emitStatus('reconnect_failed', { roomCode: code });
      return;
    }
    const delay = RECONNECT_BACKOFF_MS[this.reconnectAttempt];
    this.reconnectAttempt += 1;
    const attempt = this.reconnectAttempt;
    const gen = this.generation;
    const targetRoom = this.roomCode;
    this.emitStatus('reconnecting', { attempt });
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(async () => {
      if (gen !== this.generation || this.intentionalDisconnect || !targetRoom || this.roomCode !== targetRoom || !this.fetchTicket) {
        return;
      }
      try {
        const ticket = await this.fetchTicket(targetRoom);
        if (gen !== this.generation || this.intentionalDisconnect || !targetRoom || this.roomCode !== targetRoom) {
          return;
        }
        if (!ticket) {
          this._scheduleReconnect();
          return;
        }
        this._openSocket(targetRoom, ticket, gen);
      } catch {
        if (gen !== this.generation || this.intentionalDisconnect || !targetRoom || this.roomCode !== targetRoom) {
          return;
        }
        this._scheduleReconnect();
      }
    }, delay);
  }

  handleIncoming(rawData) {
    if (rawData === 'pong') return;
    let msg;
    try {
      msg = typeof rawData === 'string' ? JSON.parse(rawData) : JSON.parse(new TextDecoder().decode(rawData));
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'room_state' && this.onRoomState) {
      this.onRoomState(msg);
    } else if (msg.type === 'pomo' && this.onPomoDelta) {
      this.onPomoDelta(msg);
    } else if (msg.type === 'chat' && this.onChat) {
      this.onChat(msg.message);
    } else if (msg.type === 'presence' && this.onPresence) {
      this.onPresence(msg.members || [], msg.host || null, msg.serverNowMs);
    } else if (msg.type === 'error' && this.onError) {
      this.onError(msg);
    }
  }

  emitStatus(state, extra = {}) {
    if (this.onStatusChange) {
      this.onStatusChange({ state, roomCode: this.roomCode, ...extra });
    }
  }

  send(payload) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  sendStart() {
    return this.send({ type: 'pomo:start' });
  }

  sendPause() {
    return this.send({ type: 'pomo:pause' });
  }

  sendReset() {
    return this.send({ type: 'pomo:reset' });
  }

  sendSkip() {
    return this.send({ type: 'pomo:skip' });
  }

  sendConfig(focusMin, breakMin) {
    return this.send({ type: 'pomo:config', focusMin, breakMin });
  }

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 240);
    if (!clean) return false;
    return this.send({ type: 'chat', text: clean });
  }

  disconnect({ intentional = true } = {}) {
    this.generation += 1;
    this.intentionalDisconnect = intentional;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.connected = false;
    const prev = this.ws;
    this.ws = null;
    this.roomCode = '';
    if (prev) {
      try {
        prev.close(1000, 'leave');
      } catch {
        // Ignore close error
      }
    }
  }
}
