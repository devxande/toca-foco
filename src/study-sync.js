// Deterministic synchronized choreography for Shared Study Rooms (ESM, no DOM/Three.js dependencies)

export const STUDY_SLOT_MS = 12000;
export const GESTURE_SLOT_MS = 6000;

export const IDLE_HOST_STATIONS = ['sofa', 'window', 'plant', 'stretch', 'bed'];

export const GUEST_STATION_META = [
  { id: 'sofa_n', groupKey: 'sofa' },
  { id: 'bed_edge', groupKey: 'bed' },
  { id: 'sofa_s', groupKey: 'sofa' },
  { id: 'window', groupKey: 'window' },
  { id: 'desk_side', groupKey: 'desk_side' },
  { id: 'rug', groupKey: 'stretch' },
  { id: 'plant', groupKey: 'plant' },
];

export const GUEST_GESTURES = ['stretch', 'wave', 'read', 'relax'];

export function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeStudyRoomChoreography({
  roomCode = 'ROOM',
  nowMs = Date.now(),
  hostId = '',
  guestIds = [],
  isFocusing = false,
} = {}) {
  const cleanCode = String(roomCode || 'ROOM').trim().toUpperCase() || 'ROOM';
  const sortedGuests = [...(Array.isArray(guestIds) ? guestIds : [])]
    .map((id) => String(id || '').trim())
    .filter(Boolean)
    .sort();

  if (isFocusing) {
    const guests = {};
    sortedGuests.forEach((uid, idx) => {
      const station = GUEST_STATION_META[idx % GUEST_STATION_META.length];
      guests[uid] = { stationId: station.id, gesture: 'focus' };
    });
    return {
      slotIndex: -1,
      gestureSlot: -1,
      hostId: String(hostId || ''),
      host: { stationKey: 'desk', gesture: 'focus' },
      guests,
    };
  }

  const ts = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const slotIndex = Math.floor(ts / STUDY_SLOT_MS);
  const gestureSlot = Math.floor(ts / GESTURE_SLOT_MS);
  const rng = mulberry32(hashString(`${cleanCode}:slot:${slotIndex}`));

  const hostStation = IDLE_HOST_STATIONS[Math.floor(rng() * IDLE_HOST_STATIONS.length)] || 'sofa';
  const usedGroups = new Set([hostStation]);
  const usedIds = new Set();
  const guests = {};

  for (const uid of sortedGuests) {
    let pool = GUEST_STATION_META.filter((s) => !usedIds.has(s.id) && !usedGroups.has(s.groupKey));
    if (pool.length === 0) {
      pool = GUEST_STATION_META.filter((s) => !usedIds.has(s.id));
    }
    if (pool.length === 0) {
      pool = GUEST_STATION_META;
    }
    const chosen = pool[Math.floor(rng() * pool.length)] || GUEST_STATION_META[0];
    usedIds.add(chosen.id);
    usedGroups.add(chosen.groupKey);

    const gRng = mulberry32(hashString(`${cleanCode}:g:${gestureSlot}:${uid}`));
    const gesture = GUEST_GESTURES[Math.floor(gRng() * GUEST_GESTURES.length)] || 'relax';
    guests[uid] = { stationId: chosen.id, gesture };
  }

  return {
    slotIndex,
    gestureSlot,
    hostId: String(hostId || ''),
    host: { stationKey: hostStation, gesture: 'idle' },
    guests,
  };
}
