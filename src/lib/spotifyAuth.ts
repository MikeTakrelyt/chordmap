const CLIENT_ID_KEY = 'chordmap_spotify_client_id';
const TOKENS_KEY = 'chordmap_spotify_tokens';
const PKCE_KEY = 'chordmap_spotify_pkce';

const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-modify-playback-state',
  'user-read-playback-state',
].join(' ');

export interface SpotifyTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // Unix timestamp in ms
}

interface StoredPkce {
  verifier: string;
  state: string;
  redirectUri: string;
  clientId: string;
}

export interface SpotifyCallbackResult {
  handled: boolean;
  error?: string;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateCodeVerifier(length = 64): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  // Map random bytes to URL-safe base64 characters (RFC 7636)
  return base64UrlEncode(bytes).slice(0, Math.min(128, Math.max(43, length)));
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function getSpotifyRedirectUri(): string {
  const base = import.meta.env.BASE_URL || '/';
  return new URL(base, window.location.origin).toString();
}

export function isLocalhostOrigin(hostname?: string): boolean {
  const host = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  return host.toLowerCase() === 'localhost';
}

export function getLoopbackSwitchUrl(href?: string): string {
  const raw = href ?? (typeof window !== 'undefined' ? window.location.href : '');
  try {
    const url = new URL(raw);
    if (url.hostname.toLowerCase() === 'localhost') {
      url.hostname = '127.0.0.1';
    }
    return url.toString();
  } catch {
    return raw.replace('://localhost', '://127.0.0.1');
  }
}

export function loadSpotifyClientId(): string {
  try {
    return window.localStorage.getItem(CLIENT_ID_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveSpotifyClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      window.localStorage.setItem(CLIENT_ID_KEY, trimmed);
    } else {
      window.localStorage.removeItem(CLIENT_ID_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadSpotifyTokens(): SpotifyTokens | null {
  try {
    const raw = window.localStorage.getItem(TOKENS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpotifyTokens>;
    if (typeof parsed.accessToken !== 'string' || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : undefined,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function saveSpotifyTokens(tokens: SpotifyTokens): void {
  try {
    window.localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    // Ignore storage errors
  }
}

export function isTokenExpired(tokens: SpotifyTokens, nowMs = Date.now(), bufferMs = 60_000): boolean {
  return tokens.expiresAt - bufferMs <= nowMs;
}

export function clearSpotifySession(): void {
  try {
    window.localStorage.removeItem(TOKENS_KEY);
    window.sessionStorage.removeItem(PKCE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function startSpotifyLogin(rawClientId: string): Promise<void> {
  const clientId = rawClientId.trim();
  if (!clientId) {
    throw new Error('Bitte gib deine Spotify Client ID ein.');
  }
  saveSpotifyClientId(clientId);

  const verifier = generateCodeVerifier(64);
  const challenge = await generateCodeChallenge(verifier);
  const state = generateCodeVerifier(43).slice(0, 24);
  const redirectUri = getSpotifyRedirectUri();

  const pkce: StoredPkce = { verifier, state, redirectUri, clientId };
  window.sessionStorage.setItem(PKCE_KEY, JSON.stringify(pkce));

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
    scope: SPOTIFY_SCOPES,
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

function cleanAuthQueryParams(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
}

export async function handleSpotifyCallbackIfPresent(): Promise<SpotifyCallbackResult> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const oauthError = params.get('error');

  if (!code && !oauthError) {
    return { handled: false };
  }

  cleanAuthQueryParams();

  if (oauthError) {
    return {
      handled: true,
      error: `Spotify-Anmeldung abgebrochen: ${oauthError}`,
    };
  }

  let pkce: StoredPkce | null = null;
  try {
    const raw = window.sessionStorage.getItem(PKCE_KEY);
    if (raw) pkce = JSON.parse(raw) as StoredPkce;
    window.sessionStorage.removeItem(PKCE_KEY);
  } catch {
    pkce = null;
  }

  if (!pkce || !code || state !== pkce.state) {
    return {
      handled: true,
      error: 'Spotify-PKCE-Status ungültig oder abgelaufen. Bitte erneut verbinden.',
    };
  }

  try {
    const body = new URLSearchParams({
      client_id: pkce.clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: pkce.redirectUri,
      code_verifier: pkce.verifier,
    });

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const data = (await response.json()) as SpotifyTokenResponse;
    if (!response.ok || !data.access_token) {
      return {
        handled: true,
        error:
          data.error_description ||
          data.error ||
          `Token-Austausch fehlgeschlagen (HTTP ${response.status}).`,
      };
    }

    saveSpotifyTokens({
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    });

    return { handled: true };
  } catch (err) {
    return {
      handled: true,
      error:
        err instanceof Error
          ? `Netzwerkfehler beim Spotify-Login: ${err.message}`
          : 'Netzwerkfehler beim Spotify-Login.',
    };
  }
}

export async function getValidSpotifyAccessToken(): Promise<string | null> {
  const tokens = loadSpotifyTokens();
  if (!tokens) return null;

  if (!isTokenExpired(tokens)) {
    return tokens.accessToken;
  }

  const clientId = loadSpotifyClientId();
  if (!tokens.refreshToken || !clientId) {
    clearSpotifySession();
    return null;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    });

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const data = (await response.json()) as SpotifyTokenResponse;
    if (!response.ok || !data.access_token) {
      clearSpotifySession();
      return null;
    }

    const updated: SpotifyTokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? tokens.refreshToken,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
    saveSpotifyTokens(updated);
    return updated.accessToken;
  } catch {
    return null;
  }
}

export async function playSpotifyTrackOnDevice(
  accessToken: string,
  deviceId: string,
  trackId: string,
  positionMs = 0,
): Promise<{ ok: boolean; error?: string }> {
  const url = `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`;
  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uris: [`spotify:track:${trackId}`],
        position_ms: Math.max(0, Math.floor(positionMs)),
      }),
    });

    if (response.ok || response.status === 204) {
      return { ok: true };
    }

    let message = `Spotify-Wiedergabe fehlgeschlagen (HTTP ${response.status}).`;
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json.error?.message) message = json.error.message;
    } catch {
      // Ignore non-JSON error bodies
    }

    if (response.status === 403) {
      message = 'Spotify Premium erforderlich oder fehlende Wiedergabe-Berechtigung (403).';
    } else if (response.status === 401) {
      message = 'Spotify-Sitzung abgelaufen. Bitte erneut verbinden.';
    }
    return { ok: false, error: message };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Verbindung zur Spotify API fehlgeschlagen: ${err.message}`
          : 'Verbindung zur Spotify API fehlgeschlagen.',
    };
  }
}
