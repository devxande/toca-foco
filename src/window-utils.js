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

function computeDockBounds(currentBounds, nextSize, workArea) {
  const cur = currentBounds || { x: 0, y: 0, width: 0, height: 0 };
  const size = nextSize || { width: cur.width || 0, height: cur.height || 0 };
  const wa = workArea || { x: 0, y: 0, width: 1920, height: 1080 };

  const bottom = Number(cur.y || 0) + Number(cur.height || 0);
  const rawY = bottom - Number(size.height || 0);

  const maxX = Math.max(wa.x, wa.x + wa.width - size.width);
  const maxY = Math.max(wa.y, wa.y + wa.height - size.height);

  return {
    x: Math.min(Math.max(Math.round(Number(cur.x || 0)), wa.x), maxX),
    y: Math.min(Math.max(Math.round(rawY), wa.y), maxY),
    width: size.width,
    height: size.height,
  };
}

module.exports = {
  isAllowedNavigationUrl,
  computeDockBounds,
};
