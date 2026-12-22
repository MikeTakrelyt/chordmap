import type { SectionType, SongSection } from '../types/song';

export interface SectionColorMeta {
  type: SectionType;
  label: string;
  shortLabel: string;
  accentBar: string;
  tintBg: string;
  badge: string;
  pill: string;
  pillActive: string;
  dot: string;
  borderHex: string;
}

export const SECTION_TYPES: SectionType[] = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'solo',
  'outro',
  'break',
];

export const SECTION_COLORS: Record<SectionType, SectionColorMeta> = {
  intro: {
    type: 'intro',
    label: 'Intro',
    shortLabel: 'Intro',
    accentBar: 'border-l-cyan-400',
    tintBg: 'bg-cyan-500/[0.055]',
    badge: 'text-cyan-200 bg-cyan-500/15 border-cyan-500/30',
    pill: 'bg-cyan-500/12 text-cyan-200 border-cyan-500/35 hover:bg-cyan-500/20',
    pillActive: 'bg-cyan-500/30 text-white border-cyan-300 ring-1 ring-cyan-400/60',
    dot: 'bg-cyan-400',
    borderHex: '#22d3ee',
  },
  outro: {
    type: 'outro',
    label: 'Outro',
    shortLabel: 'Outro',
    accentBar: 'border-l-cyan-300',
    tintBg: 'bg-cyan-400/[0.045]',
    badge: 'text-cyan-200 bg-cyan-500/15 border-cyan-500/30',
    pill: 'bg-cyan-500/12 text-cyan-200 border-cyan-500/35 hover:bg-cyan-500/20',
    pillActive: 'bg-cyan-500/30 text-white border-cyan-300 ring-1 ring-cyan-400/60',
    dot: 'bg-cyan-300',
    borderHex: '#67e8f9',
  },
  verse: {
    type: 'verse',
    label: 'Verse',
    shortLabel: 'V',
    accentBar: 'border-l-blue-400',
    tintBg: 'bg-blue-500/[0.06]',
    badge: 'text-blue-200 bg-blue-500/15 border-blue-500/30',
    pill: 'bg-blue-500/12 text-blue-200 border-blue-500/35 hover:bg-blue-500/20',
    pillActive: 'bg-blue-500/30 text-white border-blue-300 ring-1 ring-blue-400/60',
    dot: 'bg-blue-400',
    borderHex: '#60a5fa',
  },
  prechorus: {
    type: 'prechorus',
    label: 'Pre-Chorus',
    shortLabel: 'PC',
    accentBar: 'border-l-violet-400',
    tintBg: 'bg-violet-500/[0.065]',
    badge: 'text-violet-200 bg-violet-500/15 border-violet-500/30',
    pill: 'bg-violet-500/12 text-violet-200 border-violet-500/35 hover:bg-violet-500/20',
    pillActive: 'bg-violet-500/30 text-white border-violet-300 ring-1 ring-violet-400/60',
    dot: 'bg-violet-400',
    borderHex: '#a78bfa',
  },
  chorus: {
    type: 'chorus',
    label: 'Chorus',
    shortLabel: 'C',
    accentBar: 'border-l-amber-400',
    tintBg: 'bg-amber-500/[0.075]',
    badge: 'text-amber-200 bg-amber-500/20 border-amber-400/40',
    pill: 'bg-amber-500/15 text-amber-200 border-amber-400/45 hover:bg-amber-500/25',
    pillActive: 'bg-amber-500/35 text-white border-amber-300 ring-1 ring-amber-400/70',
    dot: 'bg-amber-400',
    borderHex: '#fbbf24',
  },
  bridge: {
    type: 'bridge',
    label: 'Bridge',
    shortLabel: 'Br',
    accentBar: 'border-l-rose-400',
    tintBg: 'bg-rose-500/[0.065]',
    badge: 'text-rose-200 bg-rose-500/15 border-rose-500/35',
    pill: 'bg-rose-500/12 text-rose-200 border-rose-500/40 hover:bg-rose-500/22',
    pillActive: 'bg-rose-500/30 text-white border-rose-300 ring-1 ring-rose-400/60',
    dot: 'bg-rose-400',
    borderHex: '#fb7185',
  },
  solo: {
    type: 'solo',
    label: 'Solo',
    shortLabel: 'Solo',
    accentBar: 'border-l-emerald-400',
    tintBg: 'bg-emerald-500/[0.065]',
    badge: 'text-emerald-200 bg-emerald-500/15 border-emerald-500/35',
    pill: 'bg-emerald-500/12 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/22',
    pillActive: 'bg-emerald-500/30 text-white border-emerald-300 ring-1 ring-emerald-400/60',
    dot: 'bg-emerald-400',
    borderHex: '#34d399',
  },
  break: {
    type: 'break',
    label: 'Break',
    shortLabel: 'Brk',
    accentBar: 'border-l-red-500',
    tintBg: 'bg-red-500/[0.08]',
    badge: 'text-red-200 bg-red-500/20 border-red-400/45',
    pill: 'bg-red-500/15 text-red-200 border-red-400/45 hover:bg-red-500/25',
    pillActive: 'bg-red-500/35 text-white border-red-300 ring-1 ring-red-400/70',
    dot: 'bg-red-500',
    borderHex: '#ef4444',
  },
};

const PATTERN_BADGE_STYLES = [
  'bg-amber-500/15 text-amber-200 border-amber-400/35',
  'bg-sky-500/15 text-sky-200 border-sky-400/35',
  'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
  'bg-violet-500/15 text-violet-200 border-violet-400/35',
  'bg-rose-500/15 text-rose-200 border-rose-400/35',
  'bg-cyan-500/15 text-cyan-200 border-cyan-400/35',
  'bg-orange-500/15 text-orange-200 border-orange-400/35',
  'bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/35',
];

export function getPatternBadgeClass(colorIndex: number): string {
  return PATTERN_BADGE_STYLES[colorIndex % PATTERN_BADGE_STYLES.length];
}

/**
 * Generates compact labels for the Song-DNA horizontal pill timeline:
 * e.g. "Verse 1" -> "V1", "Pre-Chorus 2" -> "PC2", "Final Chorus (+3 HT)" -> "Final C"
 */
export function getShortSectionLabel(section: SongSection): string {
  const clean = section.label
    .replace(/\(\s*[+-]?\d+\s*(HT|ST|semitones?)?\s*\)/gi, '')
    .trim();

  const lower = clean.toLowerCase();
  const numMatch = clean.match(/(\d+)\s*$/);
  const num = numMatch ? numMatch[1] : '';

  if (/final\s+chorus/i.test(clean)) return 'Final C';
  if (/last\s+chorus/i.test(clean)) return 'Last C';
  if (/outro\s+solo/i.test(clean)) return 'Outro Solo';
  if (/pre[\s-]*chorus/i.test(lower)) return `PC${num}`;
  if (/^(verse|strophe)/i.test(lower)) return `V${num}`;
  if (/^(chorus|refrain)/i.test(lower)) return `C${num}`;
  if (/^bridge/i.test(lower)) return num ? `Br${num}` : 'Bridge';
  if (/^intro/i.test(lower)) return num ? `Intro ${num}` : 'Intro';
  if (/^outro/i.test(lower)) return num ? `Outro ${num}` : 'Outro';
  if (/^solo/i.test(lower)) return num ? `Solo ${num}` : 'Solo';
  if (/^break/i.test(lower)) return num ? `Brk ${num}` : 'Break';

  if (clean.length <= 9) return clean;
  return `${SECTION_COLORS[section.type].shortLabel}${num}`;
}
