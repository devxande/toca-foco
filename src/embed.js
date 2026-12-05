// Pure URL parser & sanitizer for YouTube and Spotify embed iframes

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
  'youtu.be',
]);

const SPOTIFY_HOSTS = new Set([
  'open.spotify.com',
  'play.spotify.com',
]);

const YOUTUBE_VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_LIST_RE = /^[A-Za-z0-9_-]{10,}$/;
const NON_EMBEDDABLE_LIST_PREFIXES = ['RD', 'WL', 'LL', 'LM'];
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_KINDS = new Set(['track', 'album', 'playlist', 'episode', 'show']);

function normalizeInputUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com\/|^youtu\.be\/|^open\.spotify\.com\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function isEmbeddableYoutubeList(listId) {
  if (!YOUTUBE_LIST_RE.test(listId)) return false;
  const upper = listId.toUpperCase();
  return !NON_EMBEDDABLE_LIST_PREFIXES.some((prefix) => upper.startsWith(prefix));
}

function normalizeOriginParam(pageOrigin) {
  const s = String(pageOrigin || '').trim();
  if (!s || s === 'null' || s.startsWith('file:')) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.origin;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Parse and validate a YouTube or Spotify URL into a safe iframe embed URL.
 * @param {string} rawUrl
 * @param {string} [pageOrigin='']
 * @returns {{ok:true,provider:'youtube'|'spotify',embedUrl:string,normalizedInput:string,label:string}|{ok:false,error:'empty'|'unsupported_url'|'non_embeddable_mix'}}
 */
export function parseMediaEmbedUrl(rawUrl, pageOrigin = '') {
  const normalized = normalizeInputUrl(rawUrl);
  if (!normalized) {
    return { ok: false, error: 'empty' };
  }

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'unsupported_url' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'unsupported_url' };
  }

  const host = parsed.hostname.toLowerCase();
  const safeOrigin = normalizeOriginParam(pageOrigin);
  const originQuery = safeOrigin ? `&origin=${encodeURIComponent(safeOrigin)}` : '';

  if (YOUTUBE_HOSTS.has(host)) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    const listParam = parsed.searchParams.get('list') || '';
    const embeddableList = isEmbeddableYoutubeList(listParam) ? listParam : '';
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = segments[0] || '';
    } else if (segments[0] === 'watch' || !segments.length) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (segments[0] === 'live' || segments[0] === 'embed' || segments[0] === 'shorts') {
      videoId = segments[1] || '';
    } else if (segments[0] === 'playlist') {
      if (embeddableList) {
        return {
          ok: true,
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(embeddableList)}&rel=0&modestbranding=1&enablejsapi=1${originQuery}`,
          normalizedInput: parsed.toString(),
          label: 'YouTube Playlist',
        };
      }
      if (YOUTUBE_LIST_RE.test(listParam)) {
        return { ok: false, error: 'non_embeddable_mix' };
      }
    }

    if (YOUTUBE_VIDEO_RE.test(videoId)) {
      const listQuery = embeddableList ? `&list=${encodeURIComponent(embeddableList)}` : '';
      return {
        ok: true,
        provider: 'youtube',
        embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&enablejsapi=1${listQuery}${originQuery}`,
        normalizedInput: parsed.toString(),
        label: embeddableList ? 'YouTube Playlist' : 'YouTube',
      };
    }

    if (embeddableList && segments[0] === 'embed' && segments[1] === 'videoseries') {
      return {
        ok: true,
        provider: 'youtube',
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(embeddableList)}&rel=0&modestbranding=1${originQuery}`,
        normalizedInput: parsed.toString(),
        label: 'YouTube Playlist',
      };
    }

    return { ok: false, error: 'unsupported_url' };
  }

  if (SPOTIFY_HOSTS.has(host)) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    let idx = 0;
    if (segments[idx] && /^intl-[a-z-]+$/i.test(segments[idx])) {
      idx += 1;
    }
    if (segments[idx] === 'embed') {
      idx += 1;
    }
    const kind = (segments[idx] || '').toLowerCase();
    const id = segments[idx + 1] || '';
    if (SPOTIFY_KINDS.has(kind) && SPOTIFY_ID_RE.test(id)) {
      return {
        ok: true,
        provider: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
        normalizedInput: parsed.toString(),
        label: `Spotify ${kind}`,
      };
    }
    return { ok: false, error: 'unsupported_url' };
  }

  return { ok: false, error: 'unsupported_url' };
}
