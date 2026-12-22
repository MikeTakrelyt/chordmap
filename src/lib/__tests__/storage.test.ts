import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadSongs, saveSongs } from '../storage';
import type { Song } from '../../types/song';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

const originalWindow = (globalThis as { window?: unknown }).window;

describe('storage (no seed songs)', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    (globalThis as { window: { localStorage: Storage } }).window = {
      localStorage: memoryStorage,
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('returns empty array when localStorage is empty (no demo songs seeded)', () => {
    expect(loadSongs()).toEqual([]);
  });

  it('stays empty after saving an empty array (no re-seeding bug)', () => {
    saveSongs([]);
    expect(loadSongs()).toEqual([]);
    expect(loadSongs()).toEqual([]);
  });

  it('migrates legacy seed IDs out once while keeping user-created songs', () => {
    const customSong: Song = {
      id: 'my-own-song',
      title: 'Mein eigener Song',
      artist: 'Ich',
      key: 'Em',
      mastery: 'new',
      sections: [{ id: 's1', type: 'verse', label: 'Verse 1', bars: '4x', chords: 'Em - C' }],
    };

    const legacyHotel: Song = {
      ...customSong,
      id: 'hotel-california',
      title: 'Hotel California',
    };
    const legacyPrayer: Song = {
      ...customSong,
      id: 'livin-on-a-prayer',
      title: "Livin' on a Prayer",
    };
    const legacyAlive: Song = {
      ...customSong,
      id: 'alive-pearl-jam',
      title: 'Alive',
    };

    memoryStorage.setItem(
      'chordmap_songs_v1',
      JSON.stringify([legacyHotel, customSong, legacyPrayer, legacyAlive]),
    );

    const migrated = loadSongs();
    expect(migrated).toHaveLength(1);
    expect(migrated[0].id).toBe('my-own-song');

    // Subsequent calls remain clean
    expect(loadSongs()).toHaveLength(1);
  });
});
