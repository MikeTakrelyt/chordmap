import { describe, expect, it } from 'vitest';
import {
  chordToRoman,
  computeEffectiveKeys,
  parseChord,
  progressionToRoman,
  splitAnchorProgression,
  transposeChord,
  transposeKey,
  transposeProgression,
} from '../musicTheory';

describe('musicTheory', () => {
  it('parses complex guitar chords and slash chords without losing suffixes', () => {
    expect(parseChord('Bm7b5')).toEqual({
      root: 'B',
      suffix: 'm7b5',
      bass: undefined,
      raw: 'Bm7b5',
    });
    expect(parseChord('D/F#')).toEqual({
      root: 'D',
      suffix: '',
      bass: 'F#',
      raw: 'D/F#',
    });
    expect(parseChord('Cadd9')).toEqual({
      root: 'C',
      suffix: 'add9',
      bass: undefined,
      raw: 'Cadd9',
    });
    expect(parseChord('A7sus4')).toEqual({
      root: 'A',
      suffix: '7sus4',
      bass: undefined,
      raw: 'A7sus4',
    });
    expect(parseChord('hello')).toBeNull();
    expect(parseChord('Always')).toBeNull();
  });

  it('transposes minor, extensions, and slash chord bass notes cleanly', () => {
    expect(transposeChord('Am', 2, false)).toBe('Bm');
    expect(transposeChord('Dsus4', 2, false)).toBe('Esus4');
    expect(transposeChord('Cadd9', 3, true)).toBe('Ebadd9');
    expect(transposeChord('D/F#', 2, false)).toBe('E/G#');
    expect(transposeChord('Dm/F', 3, true)).toBe('Fm/Ab');
    expect(transposeChord('Bm7b5', -2, false)).toBe('Am7b5');
  });

  it('avoids awkward enharmonics like E# or Cb', () => {
    expect(transposeChord('E', 1, false)).toBe('F');
    expect(transposeChord('B', 1, false)).toBe('C');
    expect(transposeChord('C', -1, true)).toBe('B');
    expect(transposeChord('F', -1, true)).toBe('E');
    expect(transposeChord('E#', 0, false)).toBe('F');
    expect(transposeChord('Cb', 0, true)).toBe('B');
    expect(transposeKey('F', 0)).toBe('F');
  });

  it('transposes full progressions preserving separators and target key spelling', () => {
    expect(transposeProgression('Em - C - G - D/F#', 3, 'Gm')).toBe('Gm - Eb - Bb - F/A');
    expect(transposeProgression('Bm - F#7/A# - A - E/G#', -2, 'Am')).toBe('Am - E7/G# - G - D/F#');
  });

  it('computes sounding and capo shape keys accurately (including modulation)', () => {
    const hc = computeEffectiveKeys('Bm', 0, 2, 0);
    expect(hc.soundingKey).toBe('Bm');
    expect(hc.shapeKey).toBe('Am');
    expect(hc.shapeSemitones).toBe(-2);

    const mod = computeEffectiveKeys('Em', 0, 0, 3);
    expect(mod.soundingKey).toBe('Gm');
    expect(mod.shapeKey).toBe('Gm');
    expect(mod.soundingSemitones).toBe(3);

    const combined = computeEffectiveKeys('Em', 2, 2, 3);
    expect(combined.soundingKey).toBe('Am');
    expect(combined.shapeKey).toBe('Gm');
  });

  it('derives Roman numerals relative to major and minor keys', () => {
    expect(chordToRoman('Em', 'Em')).toBe('i');
    expect(chordToRoman('C', 'Em')).toBe('bVI');
    expect(chordToRoman('G', 'Em')).toBe('bIII');
    expect(chordToRoman('D/F#', 'Em')).toBe('bVII/2');
    expect(progressionToRoman('E - G - D - A', 'A')).toBe('V - bVII - IV - I');
  });

  it('splits anchor chord for Anker active recall mode', () => {
    expect(splitAnchorProgression('Bm - F#7 - A - E')).toEqual({
      firstChord: 'Bm',
      rest: '- F#7 - A - E',
    });
  });
});
