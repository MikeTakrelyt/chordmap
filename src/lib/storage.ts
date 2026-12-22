import type { AppSettings, MasteryLevel, SectionType, Song, SongSection } from '../types/song';

const SONGS_KEY = 'chordmap_songs_v1';
const SETTINGS_KEY = 'chordmap_settings_v1';
const SELECTED_SONG_KEY = 'chordmap_selected_song_v1';
const SEED_CLEANUP_KEY = 'chordmap_seed_removed_v1';

const LEGACY_SEED_IDS = new Set([
  'hotel-california',
  'livin-on-a-prayer',
  'alive-pearl-jam',
]);

const AUDIO_DB_NAME = 'chordmap_audio_db';
const AUDIO_STORE_NAME = 'audio_files';
const AUDIO_DB_VERSION = 1;

const VALID_SECTION_TYPES = new Set<SectionType>([
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'solo',
  'outro',
  'break',
]);

const VALID_MASTERY = new Set<MasteryLevel>(['new', 'learning', 'solid']);

export const DEFAULT_SETTINGS: AppSettings = {
  displayMode: 'chords',
  density: 'compact',
  sidebarOpen: true,
  audioSource: 'youtube',
  audioBarOpen: false,
};

export function loadSongs(): Song[] {
  try {
    const raw = window.localStorage.getItem(SONGS_KEY);
    if (!raw) {
      window.localStorage.setItem(SEED_CLEANUP_KEY, '1');
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    let songs = parsed as Song[];
    if (!window.localStorage.getItem(SEED_CLEANUP_KEY)) {
      songs = songs.filter((s) => s && typeof s.id === 'string' && !LEGACY_SEED_IDS.has(s.id));
      saveSongs(songs);
      window.localStorage.setItem(SEED_CLEANUP_KEY, '1');
    }

    return songs;
  } catch {
    return [];
  }
}

export function saveSongs(songs: Song[]): void {
  try {
    window.localStorage.setItem(SONGS_KEY, JSON.stringify(songs));
  } catch {
    // Quota or private-browsing fallback silently ignored
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function loadSelectedSongId(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_SONG_KEY);
  } catch {
    return null;
  }
}

export function saveSelectedSongId(id: string): void {
  try {
    window.localStorage.setItem(SELECTED_SONG_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function clearSelectedSongId(): void {
  try {
    window.localStorage.removeItem(SELECTED_SONG_KEY);
  } catch {
    // Ignore storage errors
  }
}

function normalizeSection(raw: unknown, idx: number): { section?: SongSection; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: `Sektion #${idx + 1} ist kein gültiges Objekt.` };
  }
  const obj = raw as Record<string, unknown>;
  const typeRaw = typeof obj.type === 'string' ? obj.type.toLowerCase() : 'verse';
  const type: SectionType = VALID_SECTION_TYPES.has(typeRaw as SectionType)
    ? (typeRaw as SectionType)
    : 'verse';

  const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : `Sektion ${idx + 1}`;
  const bars = typeof obj.bars === 'string' && obj.bars.trim() ? obj.bars.trim() : '4x';
  const chords = typeof obj.chords === 'string' ? obj.chords.trim() : '';

  if (!chords) {
    return { error: `Sektion „${label}“ enthält keine Akkorde.` };
  }

  const section: SongSection = {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `sec-${Date.now().toString(36)}-${idx}`,
    type,
    label,
    bars,
    chords,
  };

  if (typeof obj.roman === 'string' && obj.roman.trim()) section.roman = obj.roman.trim();
  if (typeof obj.note === 'string' && obj.note.trim()) section.note = obj.note.trim();
  if (typeof obj.modulationSemitones === 'number' && Number.isFinite(obj.modulationSemitones)) {
    section.modulationSemitones = obj.modulationSemitones;
  }
  if (typeof obj.isDeviation === 'boolean') section.isDeviation = obj.isDeviation;
  if (obj.audioLoop && typeof obj.audioLoop === 'object') {
    const loop = obj.audioLoop as Record<string, unknown>;
    if (
      typeof loop.startSec === 'number' &&
      typeof loop.endSec === 'number' &&
      Number.isFinite(loop.startSec) &&
      Number.isFinite(loop.endSec) &&
      loop.endSec > loop.startSec
    ) {
      section.audioLoop = {
        startSec: Math.max(0, loop.startSec),
        endSec: loop.endSec,
      };
    }
  }

  return { section };
}

export function validateImportedJson(raw: string): { songs: Song[]; errors: string[] } {
  const errors: string[] = [];
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      songs: [],
      errors: [`Ungültiges JSON: ${err instanceof Error ? err.message : 'Syntaxfehler'}`],
    };
  }

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { songs?: unknown[] }).songs)) {
    rawList = (parsed as { songs: unknown[] }).songs;
  } else if (parsed && typeof parsed === 'object') {
    rawList = [parsed];
  } else {
    return {
      songs: [],
      errors: ['Erwartet ein Song-Objekt, ein Array von Songs oder { "songs": [...] }.'],
    };
  }

  const songs: Song[] = [];
  rawList.forEach((item, sIdx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Song #${sIdx + 1} ist kein gültiges Objekt.`);
      return;
    }
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : '';
    const artist = typeof obj.artist === 'string' && obj.artist.trim() ? obj.artist.trim() : 'Unbekannt';
    const key = typeof obj.key === 'string' && obj.key.trim() ? obj.key.trim() : 'C';

    if (!title) {
      errors.push(`Song #${sIdx + 1}: Pflichtfeld „title“ fehlt.`);
      return;
    }

    if (!Array.isArray(obj.sections) || obj.sections.length === 0) {
      errors.push(`Song „${title}“: Keine Sektionen („sections“) vorhanden.`);
      return;
    }

    const sections: SongSection[] = [];
    obj.sections.forEach((rawSec, secIdx) => {
      const { section, error } = normalizeSection(rawSec, secIdx);
      if (section) sections.push(section);
      else if (error) errors.push(`Song „${title}“ – ${error}`);
    });

    if (sections.length === 0) {
      errors.push(`Song „${title}“: Keine gültigen Sektionen gefunden.`);
      return;
    }

    const mastery: MasteryLevel =
      typeof obj.mastery === 'string' && VALID_MASTERY.has(obj.mastery as MasteryLevel)
        ? (obj.mastery as MasteryLevel)
        : 'new';

    const song: Song = {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `song-${Date.now().toString(36)}-${sIdx}`,
      title,
      artist,
      key,
      mastery,
      sections,
    };

    if (typeof obj.bpm === 'number' && Number.isFinite(obj.bpm)) {
      song.bpm = Math.max(30, Math.min(260, Math.round(obj.bpm)));
    }
    if (typeof obj.defaultCapo === 'number' && Number.isFinite(obj.defaultCapo)) {
      song.defaultCapo = Math.max(0, Math.min(9, Math.round(obj.defaultCapo)));
    }
    if (typeof obj.tuning === 'string' && obj.tuning.trim()) song.tuning = obj.tuning.trim();
    if (Array.isArray(obj.tags)) {
      song.tags = obj.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
    }
    if (typeof obj.lastPracticedAt === 'string') song.lastPracticedAt = obj.lastPracticedAt;
    if (typeof obj.youtubeUrl === 'string' && obj.youtubeUrl.trim()) {
      song.youtubeUrl = obj.youtubeUrl.trim();
    }
    if (typeof obj.spotifyUrl === 'string' && obj.spotifyUrl.trim()) {
      song.spotifyUrl = obj.spotifyUrl.trim();
    }

    songs.push(song);
  });

  return { songs, errors };
}

/* -------------------------------------------------------------------------- */
/* Lightweight IndexedDB wrapper for optional local MP3/audio files           */
/* -------------------------------------------------------------------------- */

export interface StoredAudioRecord {
  songId: string;
  name: string;
  type: string;
  blob: Blob;
  updatedAt: string;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB ist in diesem Browser nicht verfügbar.'));
      return;
    }

    const request = window.indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'songId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB konnte nicht geöffnet werden.'));
  });
}

export async function saveSongAudio(songId: string, file: File): Promise<StoredAudioRecord> {
  const db = await openAudioDb();
  const record: StoredAudioRecord = {
    songId,
    name: file.name,
    type: file.type || 'audio/mpeg',
    blob: file,
    updatedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
    tx.objectStore(AUDIO_STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Audiodatei konnte nicht gespeichert werden.'));
    };
  });
}

export async function getSongAudio(songId: string): Promise<StoredAudioRecord | null> {
  try {
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(songId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredAudioRecord | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Audiodatei konnte nicht gelesen werden.'));
      };
    });
  } catch {
    return null;
  }
}

export async function deleteSongAudio(songId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).delete(songId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Audiodatei konnte nicht gelöscht werden.'));
      };
    });
  } catch {
    // Ignore errors when DB unavailable
  }
}

export async function hasSongAudio(songId: string): Promise<boolean> {
  const rec = await getSongAudio(songId);
  return rec !== null;
}
