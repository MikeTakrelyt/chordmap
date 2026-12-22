export const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const MINOR_KEYS = [
  'Cm',
  'C#m',
  'Dm',
  'Ebm',
  'Em',
  'Fm',
  'F#m',
  'Gm',
  'G#m',
  'Am',
  'Bbm',
  'Bm',
] as const;

export const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_KEY_SET = new Set([
  'F',
  'Bb',
  'Eb',
  'Ab',
  'Db',
  'Gb',
  'Dm',
  'Gm',
  'Cm',
  'Fm',
  'Bbm',
  'Ebm',
]);

// Validates standard guitar chord suffixes (prevents matching English lyric words like "Am" is allowed, "A" is allowed, "Always" is rejected)
const CHORD_SUFFIX_REGEX =
  /^(?:(?:maj|min|dim|aug|sus|add|M|m|°|ø|\+|Δ)?\d*(?:(?:b|#|\+|-)?\d+)*(?:(?:sus|add|maj|min|dim|aug|no)\d*)*(?:\/(?:6|9|11|13))*)?$/;

const CHORD_FULL_REGEX = /^([A-G])([#b]?)(.*?)(?:\/([A-G][#b]?))?$/;

export interface ParsedChord {
  root: string;
  suffix: string;
  bass?: string;
  raw: string;
}

export interface EffectiveKeys {
  soundingKey: string;
  shapeKey: string;
  soundingSemitones: number;
  shapeSemitones: number;
}

export function normalizeSemitones(n: number): number {
  return ((n % 12) + 12) % 12;
}

export function normalizeNoteInput(note: string): string | null {
  if (!note) return null;
  const trimmed = note.trim();
  const match = trimmed.match(/^([A-Ga-g])([#b]?)$/);
  if (!match) return null;
  const candidate = match[1].toUpperCase() + match[2];
  return candidate in NOTE_TO_SEMITONE ? candidate : null;
}

export function shouldUseFlats(key: string): boolean {
  const clean = key.trim();
  if (!clean) return false;
  if (clean.includes('b')) return true;
  if (clean.includes('#')) return false;
  return FLAT_KEY_SET.has(clean);
}

export function parseChord(token: string): ParsedChord | null {
  if (!token) return null;
  const clean = token.trim();
  if (!clean) return null;

  // Reject special non-chord words
  if (/^(N\.?C\.?)$/i.test(clean)) return null;

  const match = clean.match(CHORD_FULL_REGEX);
  if (!match) return null;

  const letter = match[1];
  const accidental = match[2] ?? '';
  const suffix = match[3] ?? '';
  const bassRaw = match[4];

  const root = letter + accidental;
  if (!(root in NOTE_TO_SEMITONE)) return null;

  if (suffix.length > 0) {
    // Reject suffixes that look like prose words (e.g. "Aline", "Begin", "Come", "Day")
    if (!CHORD_SUFFIX_REGEX.test(suffix)) return null;
    if (/^[a-zA-Z]+$/.test(suffix)) {
      const allowedAlpha = /^(m|min|maj|dim|aug|sus|add|M|mM)$/;
      if (!allowedAlpha.test(suffix)) return null;
    }
    // Check edge case like "Amaj", "Dmin", "Cadd" without numbers or valid modifiers
    const cleanAlphaRuns = suffix.match(/[A-Za-z]+/g) ?? [];
    const validAlphaParts = new Set(['m', 'min', 'maj', 'dim', 'aug', 'sus', 'add', 'no', 'M', 'b', 'mM']);
    for (const part of cleanAlphaRuns) {
      if (!validAlphaParts.has(part)) return null;
    }
  }

  let bass: string | undefined;
  if (bassRaw) {
    const normalizedBass = normalizeNoteInput(bassRaw);
    if (!normalizedBass) return null;
    bass = normalizedBass;
  }

  return {
    root,
    suffix,
    bass,
    raw: clean,
  };
}

export function isChordToken(token: string, allowNoChord = false): boolean {
  const clean = token.trim().replace(/^[([]+|[)\],.;:!]+$/g, '');
  if (!clean) return false;
  if (allowNoChord && /^(N\.?C\.?)$/i.test(clean)) return true;
  return parseChord(clean) !== null;
}

export function transposeNote(note: string, semitones: number, preferFlats: boolean): string {
  const normalized = normalizeNoteInput(note);
  if (!normalized) return note;
  const idx = NOTE_TO_SEMITONE[normalized];
  const targetIdx = normalizeSemitones(idx + semitones);
  return preferFlats ? FLAT_SCALE[targetIdx] : SHARP_SCALE[targetIdx];
}

export function transposeKey(key: string, semitones: number): string {
  const clean = key.trim();
  const match = clean.match(/^([A-Ga-g][#b]?)(m?)$/);
  if (!match) return key;

  const root = normalizeNoteInput(match[1]);
  if (!root) return key;

  const isMinor = match[2] === 'm';
  const targetIdx = normalizeSemitones(NOTE_TO_SEMITONE[root] + semitones);
  return isMinor ? MINOR_KEYS[targetIdx] : MAJOR_KEYS[targetIdx];
}

export function transposeChord(chord: string, semitones: number, preferFlats?: boolean): string {
  const parsed = parseChord(chord);
  if (!parsed) return chord;

  const useFlats =
    preferFlats !== undefined ? preferFlats : parsed.root.includes('b') || (parsed.bass?.includes('b') ?? false);

  if (semitones === 0) {
    // Still sanitize impossible enharmonics like E# -> F, Cb -> B
    const cleanRoot = transposeNote(parsed.root, 0, useFlats);
    const cleanBass = parsed.bass ? `/${transposeNote(parsed.bass, 0, useFlats)}` : '';
    return `${cleanRoot}${parsed.suffix}${cleanBass}`;
  }

  const newRoot = transposeNote(parsed.root, semitones, useFlats);
  const newBass = parsed.bass ? `/${transposeNote(parsed.bass, semitones, useFlats)}` : '';
  return `${newRoot}${parsed.suffix}${newBass}`;
}

/**
 * Transposes every valid chord inside a progression string while preserving
 * separators like " - ", " | ", arrows, parentheses, and "N.C.".
 */
export function transposeProgression(
  progression: string,
  semitones: number,
  targetKey?: string,
): string {
  if (!progression.trim()) return progression;
  const preferFlats = targetKey ? shouldUseFlats(targetKey) : undefined;

  return progression.replace(/[^\s\-–—|,()→]+/g, (segment) => {
    const parsed = parseChord(segment);
    if (!parsed) return segment;
    return transposeChord(segment, semitones, preferFlats);
  });
}

export function computeEffectiveKeys(
  originalKey: string,
  transposeSemitones: number,
  capo: number,
  modulationSemitones = 0,
): EffectiveKeys {
  const soundingSemitones = transposeSemitones + modulationSemitones;
  const soundingKey = transposeKey(originalKey, soundingSemitones);
  const shapeSemitones = soundingSemitones - capo;
  const shapeKey = transposeKey(originalKey, shapeSemitones);

  return {
    soundingKey,
    shapeKey,
    soundingSemitones,
    shapeSemitones,
  };
}

const MAJOR_DEGREE_ROMAN: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'bIII',
  4: 'III',
  5: 'IV',
  6: '#IV',
  7: 'V',
  8: 'bVI',
  9: 'VI',
  10: 'bVII',
  11: 'VII',
};

const MINOR_DEGREE_ROMAN: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'bIII',
  4: 'III',
  5: 'IV',
  6: 'bV',
  7: 'V',
  8: 'bVI',
  9: 'VI',
  10: 'bVII',
  11: 'VII',
};

const BASS_DEGREE_NUMBER: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: '#4',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7',
};

export function chordToRoman(chord: string, songKey: string): string {
  const parsed = parseChord(chord);
  if (!parsed) return chord;

  const keyMatch = songKey.trim().match(/^([A-Ga-g][#b]?)(m?)$/);
  if (!keyMatch) return chord;

  const keyRoot = normalizeNoteInput(keyMatch[1]);
  if (!keyRoot) return chord;

  const isMinorKey = keyMatch[2] === 'm';
  const interval = normalizeSemitones(NOTE_TO_SEMITONE[parsed.root] - NOTE_TO_SEMITONE[keyRoot]);
  const baseRoman = isMinorKey ? MINOR_DEGREE_ROMAN[interval] : MAJOR_DEGREE_ROMAN[interval];

  const isDim = /^(dim|°|ø|m7b5)/i.test(parsed.suffix) || parsed.suffix.includes('m7b5');
  const isMinorChord =
    (/^m(?!aj)/i.test(parsed.suffix) || /^min/i.test(parsed.suffix) || isDim) &&
    !/^maj/i.test(parsed.suffix);

  let numeral = isMinorChord ? baseRoman.toLowerCase() : baseRoman;
  let ext = parsed.suffix;

  if (isMinorChord) {
    if (ext.startsWith('min')) {
      ext = ext.slice(3);
    } else if (ext.startsWith('m') && !ext.startsWith('maj')) {
      ext = ext.slice(1);
    }
  }

  let bassSuffix = '';
  if (parsed.bass) {
    const bassInterval = normalizeSemitones(
      NOTE_TO_SEMITONE[parsed.bass] - NOTE_TO_SEMITONE[keyRoot],
    );
    bassSuffix = `/${BASS_DEGREE_NUMBER[bassInterval]}`;
  }

  return `${numeral}${ext}${bassSuffix}`;
}

export function progressionToRoman(progression: string, songKey: string): string {
  if (!progression.trim()) return '';
  return progression.replace(/[^\s\-–—|,()→]+/g, (segment) => {
    if (!parseChord(segment)) return segment;
    return chordToRoman(segment, songKey);
  });
}

export function extractChordTokens(progression: string): string[] {
  if (!progression.trim()) return [];
  const rawTokens = progression.split(/[\s\-–—|,()→]+/).filter(Boolean);
  return rawTokens.filter((token) => isChordToken(token, true));
}

export function splitAnchorProgression(progression: string): {
  firstChord: string;
  rest: string;
} {
  const trimmed = progression.trim();
  if (!trimmed) return { firstChord: '', rest: '' };

  const regex = /[^\s\-–—|,()→]+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(trimmed)) !== null) {
    const token = match[0];
    if (isChordToken(token, true)) {
      const endIdx = match.index + token.length;
      const prefix = trimmed.slice(0, match.index);
      const rest = trimmed.slice(endIdx).trim();
      return {
        firstChord: `${prefix}${token}`,
        rest,
      };
    }
  }

  const spaceIdx = trimmed.indexOf(' ');
  if (spaceIdx === -1) return { firstChord: trimmed, rest: '' };
  return {
    firstChord: trimmed.slice(0, spaceIdx),
    rest: trimmed.slice(spaceIdx + 1).trim(),
  };
}
