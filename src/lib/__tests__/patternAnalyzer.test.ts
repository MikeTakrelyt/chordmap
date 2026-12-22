import { describe, expect, it } from 'vitest';
import { analyzeSongPatterns, normalizeChordProgression } from '../patternAnalyzer';
import type { SongSection } from '../../types/song';

describe('patternAnalyzer', () => {
  it('normalizes whitespace, separators, and chord capitalization', () => {
    const a = normalizeChordProgression('Em - C - G - D/F#');
    const b = normalizeChordProgression('  em  |  c,  g   d / f# ');
    expect(a).toBe('Em C G D/F#');
    expect(b).toBe('Em C G D/F#');
  });

  it('deduplicates identical sections and tracks occurrence counts', () => {
    const sections: SongSection[] = [
      { id: 's1', type: 'intro', label: 'Intro', bars: '2x', chords: 'Em - C - G - D' },
      { id: 's2', type: 'verse', label: 'Verse 1', bars: '4x', chords: 'em | c | g | d' },
      { id: 's3', type: 'chorus', label: 'Chorus 1', bars: '2x', chords: 'C - G - D - Em' },
      { id: 's4', type: 'verse', label: 'Verse 2', bars: '4x', chords: 'Em - C - G - D' },
      { id: 's5', type: 'bridge', label: 'Bridge', bars: '2x', chords: 'Am - C - D' },
    ];

    const result = analyzeSongPatterns(sections);
    expect(result.totalSections).toBe(5);
    expect(result.uniquePatternCount).toBe(3);
    expect(result.sectionToPattern['s1'].id).toBe('A');
    expect(result.sectionToPattern['s2'].id).toBe('A');
    expect(result.sectionToPattern['s4'].id).toBe('A');
    expect(result.sectionToPattern['s1'].count).toBe(3);
    expect(result.sectionToPattern['s3'].id).toBe('B');
    expect(result.sectionToPattern['s5'].id).toBe('C');
    expect(Array.from(result.firstOccurrenceIds)).toEqual(['s1', 's3', 's5']);
  });
});
