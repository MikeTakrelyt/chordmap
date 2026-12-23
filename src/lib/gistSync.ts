import type { Song } from '../types/song';
import { validateImportedJson } from './storage';

export const GIST_FILENAME = 'chordmap-library.json';
export const GIST_DESCRIPTION = 'ChordMap – Song-Bibliothek Sync';
export const GIST_TOKEN_CREATE_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=ChordMap%20Sync';

const GIST_CONFIG_KEY = 'chordmap_gist_sync_v1';
const DELETED_SONGS_KEY = 'chordmap_deleted_songs_v1';

export type SyncState = 'disconnected' | 'idle' | 'syncing' | 'synced' | 'error';

export interface GistSyncConfig {
  token: string;
  gistId?: string;
  username?: string;
  gistUrl?: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface GistLibraryPayload {
  version: 1;
  updatedAt: string;
  songs: Song[];
  deletedIds: Record<string, string>;
}

export interface MergeResult {
  songs: Song[];
  deletedIds: Record<string, string>;
  changedLocally: boolean;
  changedRemotely: boolean;
}

export interface SyncOperationResult {
  config: GistSyncConfig;
  songs: Song[];
  deletedIds: Record<string, string>;
  summary: string;
}

const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/* -------------------------------------------------------------------------- */
/* Local storage helpers                                                      */
/* -------------------------------------------------------------------------- */

export function loadGistConfig(): GistSyncConfig | null {
  try {
    const raw = window.localStorage.getItem(GIST_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GistSyncConfig>;
    if (typeof parsed.token !== 'string' || !parsed.token.trim()) return null;
    return {
      token: parsed.token.trim(),
      gistId: typeof parsed.gistId === 'string' && parsed.gistId.trim() ? parsed.gistId.trim() : undefined,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      gistUrl: typeof parsed.gistUrl === 'string' ? parsed.gistUrl : undefined,
      autoSync: parsed.autoSync ?? true,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveGistConfig(config: GistSyncConfig): void {
  try {
    window.localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function clearGistConfig(): void {
  try {
    window.localStorage.removeItem(GIST_CONFIG_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadDeletedSongIds(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DELETED_SONGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') result[k] = v;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveDeletedSongIds(deletedIds: Record<string, string>): void {
  try {
    window.localStorage.setItem(DELETED_SONGS_KEY, JSON.stringify(deletedIds));
  } catch {
    // Ignore storage errors
  }
}

export function recordDeletedSongId(songId: string, timestamp = new Date().toISOString()): Record<string, string> {
  const next = { ...loadDeletedSongIds(), [songId]: timestamp };
  saveDeletedSongIds(next);
  return next;
}

export function unmarkDeletedSongId(songId: string): Record<string, string> {
  const current = loadDeletedSongIds();
  if (!(songId in current)) return current;
  const next = { ...current };
  delete next[songId];
  saveDeletedSongIds(next);
  return next;
}

/* -------------------------------------------------------------------------- */
/* Pure conflict-safe library merge                                           */
/* -------------------------------------------------------------------------- */

function canonicalSongSignature(song: Song): string {
  return JSON.stringify({
    ...song,
    updatedAt: song.updatedAt ?? EPOCH_ISO,
  });
}

export function mergeSongLibraries(
  localSongs: Song[],
  localDeleted: Record<string, string>,
  remoteSongs: Song[],
  remoteDeleted: Record<string, string>,
): MergeResult {
  const mergedDeleted: Record<string, string> = {};
  const allDeletedKeys = new Set([...Object.keys(localDeleted), ...Object.keys(remoteDeleted)]);
  for (const id of allDeletedKeys) {
    const lMs = parseIsoMs(localDeleted[id]);
    const rMs = parseIsoMs(remoteDeleted[id]);
    mergedDeleted[id] = rMs > lMs ? remoteDeleted[id] : localDeleted[id];
  }

  const localMap = new Map(localSongs.map((s) => [s.id, s]));
  const remoteMap = new Map(remoteSongs.map((s) => [s.id, s]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const mergedSongs: Song[] = [];
  let changedLocally = false;
  let changedRemotely = false;

  for (const id of allIds) {
    const localSong = localMap.get(id);
    const remoteSong = remoteMap.get(id);
    const deletedIso = mergedDeleted[id];
    const deletedMs = parseIsoMs(deletedIso);

    let winner: Song | undefined;
    if (localSong && remoteSong) {
      const lMs = parseIsoMs(localSong.updatedAt);
      const rMs = parseIsoMs(remoteSong.updatedAt);
      winner = rMs > lMs ? remoteSong : localSong;
    } else {
      winner = localSong ?? remoteSong;
    }

    if (!winner) continue;

    const winnerMs = parseIsoMs(winner.updatedAt);
    if (deletedMs > 0 && deletedMs > winnerMs) {
      // Deletion tombstone is strictly newer than the latest song edit
      if (localSong) changedLocally = true;
      if (remoteSong) changedRemotely = true;
      continue;
    }

    // Winning song is newer than any tombstone (or no tombstone exists)
    if (deletedIso) {
      delete mergedDeleted[id];
    }

    mergedSongs.push(winner);

    if (!localSong || canonicalSongSignature(localSong) !== canonicalSongSignature(winner)) {
      changedLocally = true;
    }
    if (!remoteSong || canonicalSongSignature(remoteSong) !== canonicalSongSignature(winner)) {
      changedRemotely = true;
    }
  }

  // Keep consistent check if tombstones themselves differed
  if (!changedLocally && Object.keys(localDeleted).length !== Object.keys(mergedDeleted).length) {
    changedLocally = true;
  }
  if (!changedRemotely && Object.keys(remoteDeleted).length !== Object.keys(mergedDeleted).length) {
    changedRemotely = true;
  }

  return {
    songs: mergedSongs,
    deletedIds: mergedDeleted,
    changedLocally,
    changedRemotely,
  };
}

/* -------------------------------------------------------------------------- */
/* GitHub Gist REST API                                                       */
/* -------------------------------------------------------------------------- */

function buildHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

async function handleApiError(response: Response, context: string): Promise<never> {
  if (response.status === 401) {
    throw new Error('GitHub-Token ungültig oder abgelaufen (HTTP 401).');
  }
  if (response.status === 403) {
    throw new Error('Zugriff verweigert (HTTP 403). Hat der Token den Scope „gist“?');
  }
  if (response.status === 404) {
    throw new Error(`${context} nicht gefunden (HTTP 404).`);
  }
  let detail = '';
  try {
    const json = (await response.json()) as { message?: string };
    if (json.message) detail = ` – ${json.message}`;
  } catch {
    // Ignore non-JSON body
  }
  throw new Error(`${context}: HTTP ${response.status}${detail}`);
}

interface GitHubGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistResponse {
  id: string;
  html_url: string;
  files: Record<string, GitHubGistFile | undefined>;
}

export async function fetchGitHubUsername(token: string): Promise<string> {
  const res = await fetch('https://api.github.com/user', {
    headers: buildHeaders(token),
  });
  if (!res.ok) await handleApiError(res, 'GitHub-Benutzerabfrage');
  const data = (await res.json()) as { login?: string };
  return data.login ?? 'GitHub';
}

export async function findExistingChordMapGist(
  token: string,
): Promise<{ id: string; htmlUrl: string } | null> {
  const res = await fetch('https://api.github.com/gists?per_page=100', {
    headers: buildHeaders(token),
  });
  if (!res.ok) await handleApiError(res, 'Gist-Suche');
  const list = (await res.json()) as GitHubGistResponse[];
  const found = list.find((g) => g.files && GIST_FILENAME in g.files);
  return found ? { id: found.id, htmlUrl: found.html_url } : null;
}

function serializePayload(songs: Song[], deletedIds: Record<string, string>): string {
  const payload: GistLibraryPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    songs,
    deletedIds,
  };
  return JSON.stringify(payload, null, 2);
}

export async function createChordMapGist(
  token: string,
  songs: Song[],
  deletedIds: Record<string, string>,
): Promise<{ id: string; htmlUrl: string }> {
  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: serializePayload(songs, deletedIds),
        },
      },
    }),
  });
  if (!res.ok) await handleApiError(res, 'Gist erstellen');
  const data = (await res.json()) as GitHubGistResponse;
  return { id: data.id, htmlUrl: data.html_url };
}

export async function readChordMapGist(
  token: string,
  gistId: string,
): Promise<{ htmlUrl: string; songs: Song[]; deletedIds: Record<string, string> }> {
  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) await handleApiError(res, 'Gist lesen');
  const data = (await res.json()) as GitHubGistResponse;
  const file = data.files?.[GIST_FILENAME];
  if (!file) {
    return { htmlUrl: data.html_url, songs: [], deletedIds: {} };
  }

  let rawContent = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    if (rawRes.ok) {
      rawContent = await rawRes.text();
    }
  }

  if (!rawContent.trim()) {
    return { htmlUrl: data.html_url, songs: [], deletedIds: {} };
  }

  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(rawContent);
  } catch {
    throw new Error('Inhalt des GitHub-Gists ist kein gültiges JSON.');
  }

  const deletedIds: Record<string, string> = {};
  if (
    parsedPayload &&
    typeof parsedPayload === 'object' &&
    'deletedIds' in parsedPayload &&
    parsedPayload.deletedIds &&
    typeof parsedPayload.deletedIds === 'object' &&
    !Array.isArray(parsedPayload.deletedIds)
  ) {
    for (const [k, v] of Object.entries(parsedPayload.deletedIds as Record<string, unknown>)) {
      if (typeof v === 'string') deletedIds[k] = v;
    }
  }

  // If the file is an empty payload `{ version: 1, songs: [] }`, don't treat as validation error
  if (
    parsedPayload &&
    typeof parsedPayload === 'object' &&
    Array.isArray((parsedPayload as { songs?: unknown[] }).songs) &&
    (parsedPayload as { songs: unknown[] }).songs.length === 0
  ) {
    return { htmlUrl: data.html_url, songs: [], deletedIds };
  }

  const validated = validateImportedJson(rawContent);
  // Preserve updatedAt on validated songs since validateImportedJson focuses on core Song fields
  const rawSongsArray = Array.isArray(parsedPayload)
    ? parsedPayload
    : parsedPayload &&
        typeof parsedPayload === 'object' &&
        Array.isArray((parsedPayload as { songs?: unknown[] }).songs)
      ? (parsedPayload as { songs: unknown[] }).songs
      : [];

  const updatedAtById = new Map<string, string>();
  for (const item of rawSongsArray) {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.id === 'string' && typeof obj.updatedAt === 'string') {
        updatedAtById.set(obj.id, obj.updatedAt);
      }
    }
  }

  const songsWithTimestamps = validated.songs.map((s) => {
    const ts = updatedAtById.get(s.id);
    return ts ? { ...s, updatedAt: ts } : s;
  });

  return {
    htmlUrl: data.html_url,
    songs: songsWithTimestamps,
    deletedIds,
  };
}

export async function updateChordMapGist(
  token: string,
  gistId: string,
  songs: Song[],
  deletedIds: Record<string, string>,
): Promise<void> {
  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: buildHeaders(token),
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: serializePayload(songs, deletedIds),
        },
      },
    }),
  });
  if (!res.ok) await handleApiError(res, 'Gist aktualisieren');
}

/* -------------------------------------------------------------------------- */
/* High-level sync workflows                                                  */
/* -------------------------------------------------------------------------- */

export async function connectAndSyncGist(
  rawToken: string,
  localSongs: Song[],
  localDeleted: Record<string, string>,
  explicitGistId?: string,
): Promise<SyncOperationResult> {
  const token = rawToken.trim();
  if (!token) {
    throw new Error('Bitte gib deinen GitHub Personal Access Token ein.');
  }

  const username = await fetchGitHubUsername(token);
  const existing = explicitGistId?.trim()
    ? { id: explicitGistId.trim(), htmlUrl: `https://gist.github.com/${explicitGistId.trim()}` }
    : await findExistingChordMapGist(token);

  const now = new Date().toISOString();

  if (!existing) {
    const created = await createChordMapGist(token, localSongs, localDeleted);
    const config: GistSyncConfig = {
      token,
      gistId: created.id,
      gistUrl: created.htmlUrl,
      username,
      autoSync: true,
      lastSyncedAt: now,
    };
    saveGistConfig(config);
    return {
      config,
      songs: localSongs,
      deletedIds: localDeleted,
      summary: `Neues privates Gist angelegt (${localSongs.length} Songs hochgeladen).`,
    };
  }

  const remote = await readChordMapGist(token, existing.id);
  const merged = mergeSongLibraries(localSongs, localDeleted, remote.songs, remote.deletedIds);

  if (merged.changedRemotely) {
    await updateChordMapGist(token, existing.id, merged.songs, merged.deletedIds);
  }

  const config: GistSyncConfig = {
    token,
    gistId: existing.id,
    gistUrl: remote.htmlUrl || existing.htmlUrl,
    username,
    autoSync: true,
    lastSyncedAt: now,
  };
  saveGistConfig(config);
  saveDeletedSongIds(merged.deletedIds);

  return {
    config,
    songs: merged.songs,
    deletedIds: merged.deletedIds,
    summary: `Verbunden als @${username} · ${merged.songs.length} Songs synchronisiert.`,
  };
}

export async function performSmartSync(
  config: GistSyncConfig,
  localSongs: Song[],
  localDeleted: Record<string, string>,
): Promise<SyncOperationResult> {
  const now = new Date().toISOString();
  let gistId = config.gistId;
  let gistUrl = config.gistUrl;

  if (!gistId) {
    const found = await findExistingChordMapGist(config.token);
    if (found) {
      gistId = found.id;
      gistUrl = found.htmlUrl;
    } else {
      const created = await createChordMapGist(config.token, localSongs, localDeleted);
      const nextConfig: GistSyncConfig = {
        ...config,
        gistId: created.id,
        gistUrl: created.htmlUrl,
        lastSyncedAt: now,
      };
      saveGistConfig(nextConfig);
      return {
        config: nextConfig,
        songs: localSongs,
        deletedIds: localDeleted,
        summary: `Neues Gist erstellt (${localSongs.length} Songs).`,
      };
    }
  }

  const remote = await readChordMapGist(config.token, gistId);
  const merged = mergeSongLibraries(localSongs, localDeleted, remote.songs, remote.deletedIds);

  if (merged.changedRemotely) {
    await updateChordMapGist(config.token, gistId, merged.songs, merged.deletedIds);
  }

  const nextConfig: GistSyncConfig = {
    ...config,
    gistId,
    gistUrl: remote.htmlUrl || gistUrl,
    lastSyncedAt: now,
  };
  saveGistConfig(nextConfig);
  saveDeletedSongIds(merged.deletedIds);

  const summary = !merged.changedLocally && !merged.changedRemotely
    ? `Alles aktuell (${merged.songs.length} Songs).`
    : `Synchronisiert (${merged.songs.length} Songs).`;

  return {
    config: nextConfig,
    songs: merged.songs,
    deletedIds: merged.deletedIds,
    summary,
  };
}

export async function pullOnlyFromGist(config: GistSyncConfig): Promise<SyncOperationResult> {
  if (!config.gistId) {
    throw new Error('Keine Gist-ID vorhanden.');
  }
  const remote = await readChordMapGist(config.token, config.gistId);
  const nextConfig: GistSyncConfig = {
    ...config,
    gistUrl: remote.htmlUrl || config.gistUrl,
    lastSyncedAt: new Date().toISOString(),
  };
  saveGistConfig(nextConfig);
  saveDeletedSongIds(remote.deletedIds);
  return {
    config: nextConfig,
    songs: remote.songs,
    deletedIds: remote.deletedIds,
    summary: `${remote.songs.length} Songs aus der Cloud geladen.`,
  };
}

export async function pushOnlyToGist(
  config: GistSyncConfig,
  localSongs: Song[],
  localDeleted: Record<string, string>,
): Promise<SyncOperationResult> {
  let gistId = config.gistId;
  let gistUrl = config.gistUrl;
  if (!gistId) {
    const created = await createChordMapGist(config.token, localSongs, localDeleted);
    gistId = created.id;
    gistUrl = created.htmlUrl;
  } else {
    await updateChordMapGist(config.token, gistId, localSongs, localDeleted);
  }
  const nextConfig: GistSyncConfig = {
    ...config,
    gistId,
    gistUrl,
    lastSyncedAt: new Date().toISOString(),
  };
  saveGistConfig(nextConfig);
  return {
    config: nextConfig,
    songs: localSongs,
    deletedIds: localDeleted,
    summary: `${localSongs.length} Songs in die Cloud hochgeladen.`,
  };
}
