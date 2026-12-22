import type { SongSection } from '../types/song';
import { parseChord } from './musicTheory';

export interface PatternGroup {
  id: string;           // 'A', 'B', 'C', ... 'AA'
  label: string;        // 'Pattern A'
  normalizedKey: string;
  sectionIds: string[];
  sectionLabels: string[];
  count: number;
  colorIndex: number;
}

export interface SongPatternAnalysis {
  patterns: PatternGroup[];
  sectionToPattern: Record<string, PatternGroup>;
  totalSections: number;
  uniquePatternCount: number;
  firstOccurrenceIds: Set<string>;
}

function indexToPatternId(index: number): string {
  let n = index;
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

function canonicalizeChordToken(token: string): string {
  const clean = token.trim();
  if (/^(N\.?C\.?)$/i.test(clean)) return 'N.C.';

  // Fix lowercase chord root input like "em" -> "Em", "f#m7" -> "F#m7", "d/f#" -> "D/F#"
  const maybeChord = clean.replace(
    /^([a-gA-G])([#b]?)(.*?)(?:\/([a-gA-G])([#b]?))?$/,
    (_all, rootL: string, rootA: string, suffix: string, bassL?: string, bassA?: string) => {
      const normalizedSuffix = suffix.replace(/^min/i, 'm');
      const bass = bassL ? `/${bassL.toUpperCase()}${bassA ?? ''}` : '';
      return `${rootL.toUpperCase()}${rootA}${normalizedSuffix}${bass}`;
    },
  );

  const parsed = parseChord(maybeChord);
  if (parsed) {
    return maybeChord;
  }
  return clean.toLowerCase();
}

/**
 * Normalizes chord progressions for pattern deduplication:
 * collapses whitespace and separator variations, canonicalizes root/bass capitalization
 * and "min" -> "m".
 */
export function normalizeChordProgression(chords: string): string {
  if (!chords.trim()) return '';
  const tokens = chords
    .replace(/\s*\/\s*/g, '/') // remove accidental spaces around slash chords
    .replace(/[\-–—|,→]+/g, ' ')
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(canonicalizeChordToken);

  return tokens.join(' ');
}

export function analyzeSongPatterns(sections: SongSection[]): SongPatternAnalysis {
  const byKey = new Map<string, PatternGroup>();
  const patterns: PatternGroup[] = [];
  const sectionToPattern: Record<string, PatternGroup> = {};
  const firstOccurrenceIds = new Set<string>();

  for (const section of sections) {
    const normalizedKey = normalizeChordProgression(section.chords);
    const groupKey = normalizedKey || `__empty__${section.id}`;

    let group = byKey.get(groupKey);
    if (!group) {
      const idx = patterns.length;
      const id = indexToPatternId(idx);
      group = {
        id,
        label: `Pattern ${id}`,
        normalizedKey,
        sectionIds: [],
        sectionLabels: [],
        count: 0,
        colorIndex: idx,
      };
      byKey.set(groupKey, group);
      patterns.push(group);
      firstOccurrenceIds.add(section.id);
    }

    group.sectionIds.push(section.id);
    group.sectionLabels.push(section.label);
    group.count += 1;
    sectionToPattern[section.id] = group;
  }

  return {
    patterns,
    sectionToPattern,
    totalSections: sections.length,
    uniquePatternCount: patterns.length,
    firstOccurrenceIds,
  };
}
