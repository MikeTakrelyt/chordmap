const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const SPOTIFY_ID_REGEX = /^[A-Za-z0-9]{22}$/;

/**
 * Extracts a YouTube 11-character video ID from standard watch URLs,
 * youtu.be short links, music.youtube.com, embed, shorts, or raw IDs.
 */
export function extractYouTubeVideoId(input: string | undefined | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YT_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized) && /(youtube\.com|youtu\.be)/i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');

    if (host === 'youtu.be') {
      const candidate = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return YT_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && YT_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0].toLowerCase())) {
        const candidate = parts[1];
        return YT_ID_REGEX.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Extracts a Spotify track ID from open.spotify.com URLs (including localized
 * routes like /intl-de/track/... or /embed/track/...) or spotify:track: URI.
 */
export function extractSpotifyTrackId(input: string | undefined | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:track:([A-Za-z0-9]{22})$/i);
  if (uriMatch) {
    return uriMatch[1];
  }

  if (SPOTIFY_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized) && /open\.spotify\.com/i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'open.spotify.com') return null;

    const parts = url.pathname.split('/').filter(Boolean);
    const trackIdx = parts.findIndex((p) => p.toLowerCase() === 'track');
    if (trackIdx >= 0 && parts[trackIdx + 1]) {
      const candidate = parts[trackIdx + 1];
      return SPOTIFY_ID_REGEX.test(candidate) ? candidate : null;
    }
  } catch {
    return null;
  }

  return null;
}

export function buildYouTubeSearchUrl(
  title: string,
  artist: string,
  backingTrack = false,
): string {
  const parts = [artist.trim(), title.trim()];
  if (backingTrack) parts.push('guitar backing track');
  const query = parts.filter(Boolean).join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function buildYouTubeWatchUrl(videoId: string, startSec?: number): string {
  const base = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  if (startSec && startSec > 0) {
    return `${base}&t=${Math.floor(startSec)}s`;
  }
  return base;
}

export function buildSpotifySearchUrl(title: string, artist: string): string {
  const query = [artist.trim(), title.trim()].filter(Boolean).join(' ');
  return `https://open.spotify.com/search/${encodeURIComponent(query)}`;
}

export function buildSpotifyTrackUrl(trackId: string): string {
  return `https://open.spotify.com/track/${encodeURIComponent(trackId)}`;
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
