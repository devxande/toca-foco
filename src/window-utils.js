// Pure window geometry & navigation security helpers (CommonJS)

function isAllowedNavigationUrl(targetUrl, localServerUrl) {
  if (!targetUrl || !localServerUrl) return false;
  try {
    const target = new URL(String(targetUrl));
    const local = new URL(String(localServerUrl));
    return Boolean(target.origin && target.origin !== 'null' && target.origin === local.origin);
  } catch {
    return false;
  }
}

function clampRectToWorkArea(x, y, width, height, workArea) {
  const wa = workArea || { x: 0, y: 0, width: 1920, height: 1080 };
  const maxX = Math.max(wa.x, wa.x + wa.width - width);
  const maxY = Math.max(wa.y, wa.y + wa.height - height);

  return {
    x: Math.min(Math.max(Math.round(Number(x || 0)), wa.x), maxX),
    y: Math.min(Math.max(Math.round(Number(y || 0)), wa.y), maxY),
    width,
    height,
  };
}

function computeDockBounds(currentBounds, nextSize, workArea, options = {}) {
  const cur = currentBounds || { x: 0, y: 0, width: 0, height: 0 };
  const size = nextSize || { width: cur.width || 0, height: cur.height || 0 };
  const wa = workArea || { x: 0, y: 0, width: 1920, height: 1080 };

  const restore = options && options.restoreBounds;
  if (restore && Number.isFinite(Number(restore.x)) && Number.isFinite(Number(restore.y))) {
    return clampRectToWorkArea(restore.x, restore.y, size.width, size.height, wa);
  }

  const bottom = Number(cur.y || 0) + Number(cur.height || 0);
  const rawY = bottom - Number(size.height || 0);

  return clampRectToWorkArea(cur.x, rawY, size.width, size.height, wa);
}

function computeDockResizeBounds(
  currentBounds,
  baseHeight,
  desiredDockHeight,
  workArea,
  { minDockHeight = 110, maxDockHeight = 560 } = {}
) {
  const cur = currentBounds || { x: 0, y: 0, width: 640, height: 360 };
  const wa = workArea || { x: 0, y: 0, width: 1920, height: 1080 };
  const baseH = Math.max(1, Math.round(Number(baseHeight || cur.height || 0)));
  const minH = Math.max(40, Math.round(Number(minDockHeight || 110)));
  const maxH = Math.max(minH, Math.round(Number(maxDockHeight || 560)));

  const maxScreenDock = Math.max(0, Math.round(wa.height - baseH));
  const effectiveMin = Math.min(minH, maxScreenDock);
  const effectiveMax = Math.max(effectiveMin, Math.min(maxH, maxScreenDock));

  const desired = Number.isFinite(Number(desiredDockHeight)) ? Number(desiredDockHeight) : effectiveMin;
  const dockHeight = Math.round(Math.min(Math.max(desired, effectiveMin), effectiveMax));
  const totalHeight = baseH + dockHeight;

  // Expand downward from current y when space exists; push y upward cleanly at bottom edge (e.g. default bottom-right corner)
  const rawY = Math.max(wa.y, Math.round(Number(cur.y || 0)));
  const maxY = Math.max(wa.y, wa.y + wa.height - totalHeight);
  const y = Math.min(rawY, maxY);

  const maxX = Math.max(wa.x, wa.x + wa.width - cur.width);
  const clampedX = Math.min(Math.max(Math.round(Number(cur.x || 0)), wa.x), maxX);

  return {
    x: clampedX,
    y,
    width: cur.width,
    height: totalHeight,
    dockHeight,
  };
}

function buildContentSecurityPolicy({
  isPackaged = true,
  apiUrl = 'https://toca-foco-api.tocafoco.workers.dev',
} = {}) {
  const connectSources = ["'self'", 'http://127.0.0.1:*'];
  if (!isPackaged) {
    connectSources.push('ws://127.0.0.1:*', 'http://localhost:*', 'ws://localhost:*');
  }

  try {
    const parsed = new URL(String(apiUrl || 'https://toca-foco-api.tocafoco.workers.dev').trim());
    if (parsed.origin && parsed.origin !== 'null' && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      const wsOrigin = parsed.protocol === 'https:' ? `wss://${parsed.host}` : `ws://${parsed.host}`;
      connectSources.push(parsed.origin, wsOrigin);
    }
  } catch {
    // Ignore malformed apiUrl and fall back to default origins
  }

  connectSources.push(
    'https://toca-foco-api.tocafoco.workers.dev',
    'wss://toca-foco-api.tocafoco.workers.dev',
    'https://api.tocafoco.com',
    'wss://api.tocafoco.com',
    'https://api.tocafoco.com.br',
    'wss://api.tocafoco.com.br',
    'https://api.open-meteo.com',
    'https://geocoding-api.open-meteo.com',
    'https://api.github.com'
  );

  const uniqueConnect = Array.from(new Set(connectSources)).join(' ');
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    `connect-src ${uniqueConnect}`,
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://open.spotify.com',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ') + ';';
}

module.exports = {
  isAllowedNavigationUrl,
  computeDockBounds,
  computeDockResizeBounds,
  buildContentSecurityPolicy,
};
