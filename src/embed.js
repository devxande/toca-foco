// Pure URL parser & sanitizer for YouTube and Spotify embed iframes (no login required)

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

/**
 * Parse and validate a YouTube or Spotify URL into a safe iframe embed URL.
 * @param {string} rawUrl
 * @returns {{ok:true,provider:'youtube'|'spotify',embedUrl:string,normalizedInput:string,label:string}|{ok:false,error:'empty'|'unsupported_url'}}
 */
export function parseMediaEmbedUrl(rawUrl) {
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

  if (YOUTUBE_HOSTS.has(host)) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    const listParam = parsed.searchParams.get('list') || '';
    const validList = YOUTUBE_LIST_RE.test(listParam) ? listParam : '';
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = segments[0] || '';
    } else if (segments[0] === 'watch' || !segments.length) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (segments[0] === 'live' || segments[0] === 'embed' || segments[0] === 'shorts') {
      videoId = segments[1] || '';
    } else if (segments[0] === 'playlist' && validList) {
      return {
        ok: true,
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(validList)}&rel=0&modestbranding=1`,
        normalizedInput: parsed.toString(),
        label: 'YouTube Playlist',
      };
    }

    if (YOUTUBE_VIDEO_RE.test(videoId)) {
      const listQuery = validList ? `&list=${encodeURIComponent(validList)}` : '';
      return {
        ok: true,
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1${listQuery}`,
        normalizedInput: parsed.toString(),
        label: validList ? 'YouTube Playlist' : 'YouTube',
      };
    }

    if (validList && segments[0] === 'embed' && segments[1] === 'videoseries') {
      return {
        ok: true,
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(validList)}&rel=0&modestbranding=1`,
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
