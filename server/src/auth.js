// WebCrypto authentication, JWT, code generation, and room snapshot sanitization

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PBKDF2_ITERATIONS = 100_000;

const VALID_MOODS = new Set(['auto', 'morning', 'sunset', 'night', 'rainy']);
const VALID_WEATHERS = new Set(['clear', 'cloudy', 'rain', 'snow']);
const VALID_SEASONS = new Set(['spring', 'summer', 'autumn', 'winter']);

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  const clean = String(hex || '').trim();
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const clean = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean + '==='.slice((clean.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function constantTimeEqual(a, b) {
  const strA = String(a ?? '');
  const strB = String(b ?? '');
  const len = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;
  for (let i = 0; i < len; i++) {
    const ca = i < strA.length ? strA.charCodeAt(i) : 0;
    const cb = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export async function hashPassword(password, saltHex = null) {
  const passStr = String(password ?? '');
  let saltBytes;
  if (saltHex) {
    saltBytes = fromHex(saltHex);
    if (!saltBytes || saltBytes.length < 8) {
      throw new Error('INVALID_SALT');
    }
  } else {
    saltBytes = crypto.getRandomValues(new Uint8Array(16));
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passStr),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256
  );

  return {
    saltHex: toHex(saltBytes),
    hashHex: toHex(new Uint8Array(bits)),
  };
}

export async function verifyPassword(password, saltHex, expectedHashHex) {
  try {
    const { hashHex } = await hashPassword(password, saltHex);
    return constantTimeEqual(hashHex, String(expectedHashHex || ''));
  } catch {
    return false;
  }
}

async function importHmacKey(secret) {
  const secretBytes = new TextEncoder().encode(String(secret || ''));
  return crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export async function signJwt(payload, secret, ttlSec = 60 * 60 * 24 * 30) {
  if (!secret || String(secret).length < 12) {
    throw new Error('MISSING_JWT_SECRET');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + Math.max(60, Number(ttlSec) || 60 * 60 * 24 * 30),
  };

  const headerPart = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = toBase64Url(JSON.stringify(fullPayload));
  const signingInput = `${headerPart}.${payloadPart}`;

  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  const sigPart = toBase64Url(sigBuf);
  return `${signingInput}.${sigPart}`;
}

export async function verifyJwt(token, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!token || !secret) return null;
  const parts = String(token).trim().split('.');
  if (parts.length !== 3) return null;

  const [headerPart, payloadPart, sigPart] = parts;
  if (!headerPart || !payloadPart || !sigPart) return null;

  try {
    const key = await importHmacKey(secret);
    const expectedSigBuf = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(`${headerPart}.${payloadPart}`)
    );
    const expectedSigPart = toBase64Url(expectedSigBuf);
    if (!constantTimeEqual(sigPart, expectedSigPart)) {
      return null;
    }

    const header = JSON.parse(new TextDecoder().decode(fromBase64Url(headerPart)));
    if (!header || header.alg !== 'HS256') return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadPart)));
    if (!payload || typeof payload !== 'object') return null;
    if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= nowSec) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function generateCode(prefix, length = 4) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let suffix = '';
  for (let i = 0; i < length; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${prefix}-${suffix}`;
}

export function generateFriendCode() {
  return generateCode('TOCA', 4);
}

export function generateRoomCode() {
  return generateCode('SALA', 8);
}

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str ?? '')));
  return toHex(new Uint8Array(buf));
}

export function generateResetCode() {
  const arr = crypto.getRandomValues(new Uint32Array(1));
  return String(arr[0] % 1_000_000).padStart(6, '0');
}

function cleanSlotId(val, fallback, maxLen = 40) {
  if (typeof val !== 'string') return fallback;
  const clean = val.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
  return clean || fallback;
}

export function sanitizeRoomSnapshot(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const eq = src.equipped && typeof src.equipped === 'object' ? src.equipped : {};
  const comp = src.companions && typeof src.companions === 'object' ? src.companions : {};
  const cat = comp.cat && typeof comp.cat === 'object' ? comp.cat : {};
  const plant = comp.plant && typeof comp.plant === 'object' ? comp.plant : {};
  const dog = comp.dog && typeof comp.dog === 'object' ? comp.dog : {};

  return {
    equipped: {
      rug: cleanSlotId(eq.rug, 'rug_classic'),
      poster: cleanSlotId(eq.poster, 'poster_coffee'),
      lamp: cleanSlotId(eq.lamp, 'lamp_classic'),
      lights: cleanSlotId(eq.lights, 'lights_warm'),
      shelf: cleanSlotId(eq.shelf, 'shelf_classic'),
      pillow: cleanSlotId(eq.pillow, 'pillow_classic'),
    },
    companions: {
      cat: {
        stage: Math.max(1, Math.min(4, Math.floor(Number(cat.stage) || 1))),
        mood: cat.mood === 'bored' ? 'bored' : 'happy',
      },
      plant: {
        stage: Math.max(1, Math.min(4, Math.floor(Number(plant.stage) || 1))),
        wilted: Boolean(plant.wilted),
      },
      dog: {
        unlocked: Boolean(dog.unlocked),
        stage: Math.max(1, Math.min(4, Math.floor(Number(dog.stage) || 1))),
        mood: dog.mood === 'bored' ? 'bored' : 'happy',
      },
    },
    mood: VALID_MOODS.has(src.mood) ? src.mood : 'auto',
    weather: VALID_WEATHERS.has(src.weather) ? src.weather : 'clear',
    season: VALID_SEASONS.has(src.season) ? src.season : 'summer',
    totalFocusMinutes: Math.max(0, Math.min(10_000_000, Math.floor(Number(src.totalFocusMinutes) || 0))),
  };
}
