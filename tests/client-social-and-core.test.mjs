import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import {
  buildWsUrl,
  apiUpdatePresence,
  apiGetRoom,
  apiGetRoomTicket,
  apiGetFriendRequests,
  apiAcceptFriendRequest,
  apiDeleteMe,
  StudyRoomClient,
} from '../src/social.js';
import { PT_BR } from '../src/locales/pt-BR.js';
import { EN } from '../src/locales/en.js';
import { PomodoroTimer } from '../src/pomodoro.js';
import { computeStatsSummary, buildHeatmapGrid } from '../src/stats.js';
import { parseMediaEmbedUrl } from '../src/embed.js';
import { resolveSeason, mapWmoToCondition } from '../src/weather.js';
import { computeStudyRoomChoreography, GUEST_STATION_META, resolveVisibleGuests } from '../src/study-sync.js';

const require = createRequire(import.meta.url);
const storage = require('../src/storage.js');
const { createUpdaterController } = require('../src/updater.js');
const { isAllowedNavigationUrl, computeDockBounds, computeDockResizeBounds, buildContentSecurityPolicy } = require('../src/window-utils.js');

test('locales PT-BR and EN have identical keys', () => {
  const ptKeys = Object.keys(PT_BR).sort();
  const enKeys = Object.keys(EN).sort();
  assert.deepEqual(ptKeys, enKeys);
});

test('social client builds WS URL with ticket, updates presence, handles friend requests & deleteMe', async () => {
  const wsUrl = buildWsUrl('https://toca-foco-api.tocafoco.workers.dev/', 'sala-ab12', 'tick123');
  assert.equal(wsUrl, 'wss://toca-foco-api.tocafoco.workers.dev/api/rooms/SALA-AB12/ws?ticket=tick123');

  const calls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ ok: true, isOnline: true, isFocusing: true, ticket: 't1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const pres = await apiUpdatePresence('https://api.test', 'jwt', { isFocusing: true, online: true });
    assert.equal(pres.ok, true);
    assert.equal(calls[0].url, 'https://api.test/api/me/presence');
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].init.body), { isFocusing: true, online: true });

    const room = await apiGetRoom('https://api.test', 'jwt', 'sala-99zz');
    assert.equal(room.ok, true);
    assert.equal(calls[1].url, 'https://api.test/api/rooms/SALA-99ZZ');

    const ticket = await apiGetRoomTicket('https://api.test', 'jwt', 'sala-99zz');
    assert.equal(ticket.ok, true);
    assert.equal(calls[2].url, 'https://api.test/api/rooms/SALA-99ZZ/ticket');
    assert.equal(calls[2].init.method, 'POST');

    await apiGetFriendRequests('https://api.test', 'jwt');
    assert.equal(calls[3].url, 'https://api.test/api/friends/requests');

    await apiAcceptFriendRequest('https://api.test', 'jwt', 'u-1');
    assert.equal(calls[4].url, 'https://api.test/api/friends/requests/u-1/accept');
    assert.equal(calls[4].init.method, 'POST');

    await apiDeleteMe('https://api.test', 'jwt', 'password123');
    assert.equal(calls[5].url, 'https://api.test/api/me');
    assert.equal(calls[5].init.method, 'DELETE');
  } finally {
    globalThis.fetch = prevFetch;
  }

  let receivedPresence = null;
  const client = new StudyRoomClient({
    onPresence: (members, host) => {
      receivedPresence = { members, host };
    },
  });
  client.handleIncoming(JSON.stringify({
    type: 'presence',
    host: { userId: 'h1', nickname: 'Host' },
    members: [{ userId: 'h1', nickname: 'Host', isHost: true }],
  }));
  assert.equal(receivedPresence.host.userId, 'h1');
  assert.equal(receivedPresence.members[0].isHost, true);
});

test('storage, stats, pomodoro, embed, and weather core modules behave properly', () => {
  const def = storage.createDefaultState();
  assert.equal(def.schemaVersion, storage.SCHEMA_VERSION);
  const sessionRes = storage.recordFocusSession(def, { minutes: 25, completed: true, task: 'Estudo' });
  assert.equal(sessionRes.credited, true);
  assert.equal(sessionRes.coinsEarned, 25);

  const summary = computeStatsSummary(def.sessions);
  assert.equal(summary.totalMinutes, 25);
  assert.equal(buildHeatmapGrid(def.sessions).length, 84);

  const timer = new PomodoroTimer({ config: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15 } });
  assert.equal(timer.getState().targetEndMs, 0);
  timer.start(1000);
  assert.equal(timer.getState().isFocusing, true);
  assert.equal(timer.getState().targetEndMs, 1000 + 25 * 60 * 1000);
  timer.pause(6000);
  assert.equal(timer.getState().isFocusing, false);
  assert.equal(timer.getState().targetEndMs, 0);

  const yt = parseMediaEmbedUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk');
  assert.equal(yt.ok, true);
  assert.equal(yt.provider, 'youtube');

  assert.equal(mapWmoToCondition(63), 'rain');
  assert.equal(resolveSeason(new Date('2026-07-01T12:00:00Z'), -23.5), 'winter');
});

test('gentle streak skips configured restDays and historical vacationRanges without breaking', () => {
  // 2026-12-06 is Sunday (0). 2026-12-05 is Saturday (6).
  // Focused on Fri 2026-12-04, Mon..Wed 2026-11-30..2026-12-02, with Thu 2026-12-03 in vacationRanges.
  const sessions = [
    { date: '2026-11-28', minutes: 25, completed: true }, // older Saturday (before missed Friday 2026-11-27? Wait: gap on 2026-11-29 is Sun rest)
    { date: '2026-11-30', minutes: 25, completed: true }, // Mon
    { date: '2026-12-01', minutes: 25, completed: true }, // Tue
    { date: '2026-12-02', minutes: 25, completed: true }, // Wed
    { date: '2026-12-04', minutes: 25, completed: true }, // Fri
  ];
  // Without restDays/vacationRanges: Sun & Sat empty -> streak 0
  assert.equal(computeStatsSummary(sessions, '2026-12-06').currentStreak, 0);

  // With restDays=[0,6] and vacationRanges covering Thu 2026-12-03:
  // Fri (1) + Wed (2) + Tue (3) + Mon (4) + Sat(11-28) (5) = 5 focused days across rest + vacation!
  const gentle = computeStatsSummary(sessions, '2026-12-06', {
    restDays: [0, 6],
    vacationRanges: [{ from: '2026-12-03', to: '2026-12-03' }],
  });
  assert.equal(gentle.currentStreak, 5);

  // Missing a regular workday (2026-12-03 NOT on vacation) breaks streak after Fri 2026-12-04
  const broken = computeStatsSummary(sessions, '2026-12-06', {
    restDays: [0, 6],
    vacationRanges: [],
  });
  assert.equal(broken.currentStreak, 1);

  // Empty sessions always 0
  assert.equal(computeStatsSummary([], '2026-12-06', { restDays: [0, 6], vacationRanges: [{ from: '2026-12-01', to: null }] }).currentStreak, 0);

  // updateVacationRanges tracks toggle on/off and deepMergeDefaults preserves ranges
  let ranges = storage.updateVacationRanges([], false, true, '2026-12-03');
  assert.deepEqual(ranges, [{ from: '2026-12-03', to: null }]);
  ranges = storage.updateVacationRanges(ranges, true, false, '2026-12-05');
  assert.deepEqual(ranges, [{ from: '2026-12-03', to: '2026-12-05' }]);

  const merged = storage.deepMergeDefaults({
    settings: { vacationMode: true, vacationRanges: ranges },
  });
  assert.equal(merged.settings.vacationRanges.length, 2);
  assert.equal(merged.settings.vacationRanges[1].to, null);
});

test('computeStudyRoomChoreography is deterministic regardless of guest order and avoids collisions', () => {
  const c1 = computeStudyRoomChoreography({
    roomCode: 'SALA-TEST1234',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: ['user-b', 'user-a', 'user-c'],
    isFocusing: false,
  });
  const c2 = computeStudyRoomChoreography({
    roomCode: 'sala-test1234',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: ['user-c', 'user-a', 'user-b'],
    isFocusing: false,
  });
  assert.deepEqual(c1, c2);

  // Host and guests must not collide on groupKey
  const usedGroups = new Set([c1.host.stationKey]);
  for (const uid of ['user-a', 'user-b', 'user-c']) {
    const meta = GUEST_STATION_META.find((s) => s.id === c1.guests[uid].stationId);
    assert.ok(meta, 'valid guest station id');
    assert.equal(usedGroups.has(meta.groupKey), false, `collision on group ${meta.groupKey}`);
    usedGroups.add(meta.groupKey);
  }

  // Focusing places host at desk and guests at deterministic focus stations
  const focus = computeStudyRoomChoreography({
    roomCode: 'SALA-TEST1234',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: ['user-b', 'user-a'],
    isFocusing: true,
  });
  assert.equal(focus.host.stationKey, 'desk');
  assert.equal(focus.guests['user-a'].gesture, 'focus');
  assert.equal(focus.guests['user-b'].gesture, 'focus');
});

test('1h focus milestone grants +50 bonus coins once across 60 accumulated minutes', () => {
  const st = storage.createDefaultState();
  const r1 = storage.recordFocusSession(st, { minutes: 25, completed: true, task: 'One' });
  assert.equal(r1.firstHourUnlocked, false);
  assert.equal(st.economy.coins, 25);

  const r2 = storage.recordFocusSession(st, { minutes: 35, completed: true, task: 'Two' });
  assert.equal(r2.firstHourUnlocked, true);
  assert.equal(st.economy.milestones.firstHourClaimed, true);
  assert.equal(st.economy.coins, 25 + 35 + 50);

  const r3 = storage.recordFocusSession(st, { minutes: 25, completed: true, task: 'Three' });
  assert.equal(r3.firstHourUnlocked, false);
  assert.equal(st.economy.coins, 25 + 35 + 50 + 25);
});

test('Sprint 3 client checks: veteran save migration, dock/notes, mid-slot station stability, WS pomo delta, and portable updater', () => {
  // Veteran migration marks firstHourClaimed=true if totalFocusMinutes >= 60
  const vet = storage.deepMergeDefaults({
    economy: { coins: 120, totalFocusMinutes: 90, completedSessions: 3, partialSessions: 0 },
    settings: { dockOpen: true, dockTab: 'split' },
    notes: '- Estudar física',
  });
  assert.equal(vet.economy.milestones.firstHourClaimed, true);
  assert.equal(vet.settings.dockOpen, true);
  assert.equal(vet.settings.dockTab, 'split');
  assert.equal(vet.notes, '- Estudar física');

  // Mid-slot guest join preserves existing guest stations
  const midSlot = computeStudyRoomChoreography({
    roomCode: 'SALA-TEST1234',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: ['user-a', 'user-new'],
    isFocusing: false,
    prevGuestStations: { 'user-a': 'bed_edge' },
  });
  assert.equal(midSlot.guests['user-a'].stationId, 'bed_edge');
  assert.notEqual(midSlot.guests['user-new'].stationId, 'bed_edge');

  // StudyRoomClient handles 'pong' and 'pomo' delta
  let deltaSeen = null;
  const client = new StudyRoomClient({
    onPomoDelta: (msg) => {
      deltaSeen = msg;
    },
  });
  client.handleIncoming('pong');
  assert.equal(deltaSeen, null);
  client.handleIncoming(JSON.stringify({ type: 'pomo', pomo: { running: true, phase: 'focus' } }));
  assert.equal(deltaSeen.pomo.running, true);

  // Portable updater reports state:'portable' and onBeforeInstall fires on quitAndInstall
  const portableCtrl = createUpdaterController({
    app: { isPackaged: true, getVersion: () => '0.2.0' },
    pkg: { version: '0.2.0', build: { publish: [{ provider: 'github', owner: 'devxande', repo: 'toca-foco' }] } },
    isPortable: true,
  });
  assert.equal(portableCtrl.getStatus().state, 'portable');

  let beforeInstallCalled = false;
  let quitInstalled = false;
  const nsisCtrl = createUpdaterController({
    app: { isPackaged: true, getVersion: () => '0.2.0' },
    pkg: { version: '0.2.0', build: { publish: [{ provider: 'github', owner: 'devxande', repo: 'toca-foco' }] } },
    isPortable: false,
    onBeforeInstall: () => { beforeInstallCalled = true; },
    updaterImpl: {
      on: () => {},
      quitAndInstall: () => { quitInstalled = true; },
    },
  });
  assert.equal(nsisCtrl.quitAndInstall(), true);
  assert.equal(beforeInstallCalled, true);
  assert.equal(quitInstalled, true);
});

test('v0.3.0 client hardening: window-utils origin & dock anchor, reconnect generation race (C3), 4xxx close (A1), and site stats contract (C1)', async () => {
  // 1. isAllowedNavigationUrl rejects port-prefix spoofing (:50001 vs :5000)
  assert.equal(isAllowedNavigationUrl('http://127.0.0.1:5000/index.html', 'http://127.0.0.1:5000'), true);
  assert.equal(isAllowedNavigationUrl('http://127.0.0.1:50001/index.html', 'http://127.0.0.1:5000'), false);
  assert.equal(isAllowedNavigationUrl('https://evil.example/index.html', 'http://127.0.0.1:5000'), false);
  assert.equal(isAllowedNavigationUrl('not-a-url', 'http://127.0.0.1:5000'), false);

  // 2. computeDockBounds anchors bottom edge across open & close cycles (no upward drift)
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  const closedBounds = { x: 1252, y: 652, width: 640, height: 360 }; // bottom = 1012
  const opened = computeDockBounds(closedBounds, { width: 640, height: 500 }, workArea);
  assert.equal(opened.y + opened.height, 1012);
  const reclosed = computeDockBounds(opened, { width: 640, height: 360 }, workArea);
  assert.deepEqual(reclosed, closedBounds);

  // 3. Reconnect race with room switch during delayed fetchTicket (C3) + 4xxx fatal close (A1)
  const openedUrls = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.listeners = new Map();
      openedUrls.push(url);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    send() {}
    close() { this.readyState = 3; }
    emit(type, payload) {
      for (const fn of this.listeners.get(type) || []) fn(payload);
    }
  }

  let resolveDelayedTicket;
  const statuses = [];
  const errors = [];
  const raceClient = new StudyRoomClient({
    WebSocketImpl: FakeWebSocket,
    fetchTicket: () => new Promise((resolve) => { resolveDelayedTicket = resolve; }),
    onStatusChange: (s) => statuses.push(s),
    onError: (e) => errors.push(e),
  });

  raceClient.connect({ apiUrl: 'https://api.test', roomCode: 'SALA-OLD1', ticket: 't-old' });
  const sock1 = raceClient.ws;
  sock1.emit('open');
  // Simulate unexpected drop -> enters _scheduleReconnect (wait 1000ms)
  sock1.emit('close', { code: 1006 });
  assert.equal(statuses.at(-1).state, 'reconnecting');

  await new Promise((r) => setTimeout(r, 1100));
  // Delayed fetchTicket is now in flight; user switches to SALA-NEW2 right now!
  raceClient.connect({ apiUrl: 'https://api.test', roomCode: 'SALA-NEW2', ticket: 't-new' });
  const sock2 = raceClient.ws;
  sock2.emit('open');
  // Stale ticket resolves late -> MUST NOT replace sock2 or open stale socket
  resolveDelayedTicket('t-old-retry');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(raceClient.ws, sock2);
  assert.equal(raceClient.roomCode, 'SALA-NEW2');
  assert.equal(openedUrls.length, 2);

  // Room full (4001) emits error + closed and does NOT schedule reconnect
  sock2.emit('message', { data: JSON.stringify({ type: 'error', code: 'room_full' }) });
  sock2.emit('close', { code: 4001, reason: 'room_full' });
  assert.equal(errors[0].code, 'room_full');
  assert.equal(statuses.at(-1).state, 'closed');
  assert.equal(statuses.at(-1).code, 4001);
  assert.equal(raceClient.roomCode, '');
  raceClient.disconnect({ intentional: true });

  // 4. Real /api/stats/community payload parsed accurately by site/app.js contract (C1)
  const siteCode = fs.readFileSync(path.resolve('site/app.js'), 'utf8');
  const ctx = {
    window: { addEventListener() {}, location: { href: 'https://toca-foco.pages.dev/' }, matchMedia: () => ({ matches: false, addEventListener() {} }) },
    document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, documentElement: { lang: 'pt-BR' } },
    navigator: {},
    localStorage: { getItem: () => null, setItem() {} },
    globalThis: {},
    fetch: async () => new Response('{}', { status: 404 }),
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    console,
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(siteCode, ctx);
  const parsed = ctx.__tocaSite.parseCommunityStatsPayload({
    ok: true,
    totalFocusMinutes: 1446,
    totalFocusHours: 24,
    members: 3,
  });
  assert.equal(parsed.hours, 24);
  assert.equal(parsed.students, 3);
  assert.equal(ctx.__tocaSite.shouldAutoShowCommunity(parsed), false);
  assert.equal(ctx.__tocaSite.shouldAutoShowCommunity({ hours: 500, students: 10 }), true);
  assert.equal(ctx.__tocaSite.shouldAutoShowCommunity({ hours: 5, students: 100 }), true);
});

test('v0.3.1 client checks: dynamic CSP, dock restoreBounds near top, and >13 member choreography consistency', () => {
  // 1. Dynamic CSP adapts to custom apiUrl and only allows localhost in unpackaged dev mode
  const prodCsp = buildContentSecurityPolicy({ isPackaged: true, apiUrl: 'https://api.tocafoco.com' });
  assert.match(prodCsp, /https:\/\/api\.tocafoco\.com/);
  assert.match(prodCsp, /wss:\/\/api\.tocafoco\.com/);
  assert.equal(prodCsp.includes('http://localhost:*'), false);

  const devCsp = buildContentSecurityPolicy({ isPackaged: false, apiUrl: 'http://localhost:8787' });
  assert.match(devCsp, /http:\/\/localhost:8787/);
  assert.match(devCsp, /ws:\/\/localhost:8787/);
  assert.match(devCsp, /ws:\/\/127\.0\.0\.1:\*/);

  // 2. computeDockBounds restores pre-open top bounds when closing near top edge of screen
  const wa = { x: 0, y: 0, width: 1920, height: 1040 };
  const preOpenNearTop = { x: 400, y: 120, width: 640, height: 360 };
  const closedRestored = computeDockBounds(
    { x: 400, y: 120, width: 640, height: 570 },
    { width: 640, height: 360 },
    wa,
    { restoreBounds: preOpenNearTop }
  );
  assert.deepEqual(closedRestored, preOpenNearTop);

  // 3. resolveVisibleGuests keeps identical coreGuests <= 12 across users and places outside self as 13th extraSelf
  const allGuests = Array.from({ length: 15 }, (_, i) => ({
    userId: `user-${String(i).padStart(2, '0')}`,
    nickname: `User ${i}`,
  }));
  const viewUser0 = resolveVisibleGuests(
    allGuests.map((g, i) => ({ ...g, isSelf: i === 0 })),
    12
  );
  const viewUser14 = resolveVisibleGuests(
    allGuests.map((g, i) => ({ ...g, isSelf: i === 14 })),
    12
  );

  assert.equal(viewUser0.coreGuests.length, 12);
  assert.equal(viewUser0.visibleGuests.length, 12);
  assert.equal(viewUser0.extraSelf, null);
  assert.equal(viewUser0.hiddenGuestCount, 3);

  assert.equal(viewUser14.coreGuests.length, 12);
  assert.equal(viewUser14.visibleGuests.length, 13);
  assert.equal(viewUser14.extraSelf.userId, 'user-14');
  assert.equal(viewUser14.visibleGuests.at(-1).isExtraSelf, true);
  assert.equal(viewUser14.hiddenGuestCount, 2);

  // Core choreography matches identically on both clients despite different self positions
  const choreo0 = computeStudyRoomChoreography({
    roomCode: 'SALA-LARGE1',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: viewUser0.coreGuests.map((g) => g.userId),
    isFocusing: false,
  });
  const choreo14 = computeStudyRoomChoreography({
    roomCode: 'SALA-LARGE1',
    nowMs: 1_700_000_000_000,
    hostId: 'host-1',
    guestIds: viewUser14.coreGuests.map((g) => g.userId),
    isFocusing: false,
  });
  assert.deepEqual(choreo0, choreo14);
});

test('v0.3.2 checks: downward dock resize anchoring, workArea clamping, and persisted dockHeights including mini', () => {
  const wa = { x: 0, y: 0, width: 1280, height: 720 };

  // 1. Expanding downward keeps top y fixed and clamps height to [minDockHeight, maxDockHeight] & workArea bottom
  const grown = computeDockResizeBounds(
    { x: 300, y: 100, width: 256, height: 228 },
    48, // mini base height
    310,
    wa,
    { minDockHeight: 110, maxDockHeight: 560 }
  );
  assert.deepEqual(grown, { x: 300, y: 100, width: 256, height: 358, dockHeight: 310 });

  // Clamped below minDockHeight
  const shrunk = computeDockResizeBounds({ x: 300, y: 100, width: 256, height: 358 }, 48, 40, wa);
  assert.equal(shrunk.y, 100);
  assert.equal(shrunk.dockHeight, 110);
  assert.equal(shrunk.height, 158);

  // Expanding near bottom edge pushes y upward smoothly instead of getting trapped
  const nearBottom = computeDockResizeBounds({ x: 300, y: 500, width: 256, height: 158 }, 48, 400, wa);
  assert.equal(nearBottom.dockHeight, 400);
  assert.equal(nearBottom.height, 448);
  assert.equal(nearBottom.y, 720 - 448);
  assert.equal(nearBottom.y + nearBottom.height, 720);

  // 2. storage.deepMergeDefaults preserves & clamps per-mode dockHeights (including mini)
  const merged = storage.deepMergeDefaults({
    settings: {
      mode: 'mini',
      dockOpen: true,
      dockHeights: { '1x': 999, '2x': 275, mini: 245 },
    },
  });
  assert.equal(merged.settings.mode, 'mini');
  assert.equal(merged.settings.dockOpen, true);
  assert.equal(merged.settings.dockHeights['1x'], 560);
  assert.equal(merged.settings.dockHeights['2x'], 275);
  assert.equal(merged.settings.dockHeights['3x'], 240);
  assert.equal(merged.settings.dockHeights.mini, 245);
});

test('v0.3.3 checks: hybrid dock resize in bottom-right corner and 1366x768 3x short-screen cap', () => {
  // 1080p workArea (height 1040): default bottom-right 2x + 210px dock has y = 1040 - 28 - 570 = 442
  const wa1080 = { x: 0, y: 0, width: 1920, height: 1040 };
  const grownFromCorner = computeDockResizeBounds(
    { x: 1252, y: 442, width: 640, height: 570 },
    360,
    450,
    wa1080
  );
  assert.equal(grownFromCorner.dockHeight, 450);
  assert.equal(grownFromCorner.height, 810);
  assert.equal(grownFromCorner.y, 1040 - 810);
  assert.equal(grownFromCorner.y + grownFromCorner.height, 1040);

  // Short 1366x768 workArea (height 728): 3x base (540) caps dock height cleanly at 728 - 540 = 188px
  const wa768 = { x: 0, y: 0, width: 1366, height: 728 };
  const short3x = computeDockResizeBounds({ x: 200, y: 100, width: 960, height: 700 }, 540, 240, wa768);
  assert.equal(short3x.dockHeight, 188);
  assert.equal(short3x.height, 728);
  assert.equal(short3x.y, 0);
});
