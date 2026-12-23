import { describe, expect, it } from 'vitest';
import { mergeSongLibraries } from '../gistSync';
import type { Song } from '../../types/song';

function makeSong(id: string, title: string, updatedAt: string): Song {
  return {
    id,
    title,
    artist: 'Test Artist',
    key: 'Cm',
    mastery: 'new',
    updatedAt,
    sections: [{ id: `${id}-s1`, type: 'verse', label: 'Verse 1', bars: '4x', chords: 'Cm - Eb - Ab' }],
  };
}

describe('gistSync mergeSongLibraries', () => {
  it('merges disjoint songs from PC and Smartphone', () => {
    const pcSong = makeSong('s1', 'Song PC', '2026-12-23T10:00:00.000Z');
    const phoneSong = makeSong('s2', 'Song Phone', '2026-12-23T11:00:00.000Z');

    const result = mergeSongLibraries([pcSong], {}, [phoneSong], {});
    expect(result.songs.map((s) => s.id).sort()).toEqual(['s1', 's2']);
    expect(result.changedLocally).toBe(true);
    expect(result.changedRemotely).toBe(true);
  });

  it('keeps the newer updatedAt version when edited on both devices', () => {
    const older = makeSong('s1', 'Old Title', '2026-12-23T10:00:00.000Z');
    const newer = makeSong('s1', 'New Title', '2026-12-23T12:00:00.000Z');

    const res1 = mergeSongLibraries([older], {}, [newer], {});
    expect(res1.songs[0].title).toBe('New Title');
    expect(res1.changedLocally).toBe(true);
    expect(res1.changedRemotely).toBe(false);

    const res2 = mergeSongLibraries([newer], {}, [older], {});
    expect(res2.songs[0].title).toBe('New Title');
    expect(res2.changedLocally).toBe(false);
    expect(res2.changedRemotely).toBe(true);
  });

  it('respects a newer deletion tombstone across devices', () => {
    const localSong = makeSong('s1', 'Deleted Elsewhere', '2026-12-23T10:00:00.000Z');
    const result = mergeSongLibraries(
      [localSong],
      {},
      [],
      { s1: '2026-12-23T11:00:00.000Z' },
    );

    expect(result.songs).toHaveLength(0);
    expect(result.deletedIds.s1).toBe('2026-12-23T11:00:00.000Z');
    expect(result.changedLocally).toBe(true);
  });

  it('keeps a song if it was re-saved after an older deletion tombstone', () => {
    const revived = makeSong('s1', 'Revived Song', '2026-12-23T14:00:00.000Z');
    const result = mergeSongLibraries(
      [revived],
      {},
      [],
      { s1: '2026-12-23T11:00:00.000Z' },
    );

    expect(result.songs).toHaveLength(1);
    expect(result.songs[0].title).toBe('Revived Song');
    expect(result.deletedIds.s1).toBeUndefined();
    expect(result.changedRemotely).toBe(true);
  });
});
