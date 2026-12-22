import type { SectionType, Song, SongSection } from '../types/song';
import { isChordToken, parseChord, transposeKey, transposeProgression } from './musicTheory';

export interface ParseImportOptions {
  /**
   * When true (default), chords imported with capo > 0 are treated as capo shapes
   * (e.g. Ultimate Guitar tabs) and transposed up by +capo semitones to concert pitch.
   */
  assumeCapoShapes?: boolean;
}

export interface ImportResult {
  song: Partial<Song>;
  sections: SongSection[];
  detectedFormat: 'ug-json' | 'chordpro-text';
  warnings: string[];
}

const TEXT_CHORD_EXTENSIONS = ['.cho', '.chopro', '.crd', '.pro', '.cpm', '.sng', '.txt'];

export function isTextChordFile(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return TEXT_CHORD_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function createSectionId(index: number): string {
  return `imp-${Date.now().toString(36)}-${index}`;
}

function inferSectionType(header: string): SectionType {
  const lower = header.toLowerCase();
  if (/pre[\s-]*chorus|pre[\s-]*refrain/.test(lower)) return 'prechorus';
  if (/intro/.test(lower)) return 'intro';
  if (/outro|ending|coda|tag/.test(lower)) return 'outro';
  if (/chorus|refrain|hook/.test(lower)) return 'chorus';
  if (/bridge|interlude|middle/.test(lower)) return 'bridge';
  if (/solo|instrumental/.test(lower)) return 'solo';
  if (/break|stop|breakdown|riff/.test(lower)) return 'break';
  return 'verse';
}

function isSectionHeaderLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // [Verse 1], [Chorus], [Pre-Chorus]
  const bracketMatch = trimmed.match(/^\[([^\]]{2,40})\]$/);
  if (bracketMatch) {
    const inner = bracketMatch[1].trim();
    // Make sure it's not a standalone chord like [Am]
    if (!parseChord(inner) && !/^N\.?C\.?$/i.test(inner)) {
      return inner;
    }
  }

  // ChordPro comment / section directive {c: Chorus}, {soc}, {sov}, {sob}, {start_of_chorus: Chorus 1}
  const directiveMatch = trimmed.match(
    /^\{(?:c|comment|comment_italic|ci|soc|sov|sob|start_of_[a-z]+)\s*:?\s*([^}]*)\}$/i,
  );
  if (directiveMatch) {
    const inner = directiveMatch[1].trim();
    if (/^\{(soc|start_of_chorus)/i.test(trimmed)) return inner || 'Chorus';
    if (/^\{(sov|start_of_verse)/i.test(trimmed)) return inner || 'Verse';
    if (/^\{(sob|start_of_bridge)/i.test(trimmed)) return inner || 'Bridge';
    if (/^\{start_of_tab/i.test(trimmed)) return null;
    if (inner) return inner;
  }

  // Plain header: "Verse 1:", "CHORUS", "Bridge - quiet"
  const plainMatch = trimmed.match(
    /^(intro|outro|verse|strophe|pre[\s-]*chorus|chorus|refrain|bridge|solo|interlude|break|breakdown|ending)(?:\s+\d+|\s+[A-Za-z0-9()+\-\s]{1,20})?:?$/i,
  );
  if (plainMatch) {
    return trimmed.replace(/:$/, '').trim();
  }

  return null;
}

function extractChordsFromLine(line: string): string[] | null {
  // Ignore UG tab lines (guitar tablature strings like e|---0---)
  if (/^[eBGDAE]\|[\d\-hbp/\\~x]+/i.test(line.trim())) return null;

  // Case A: [ch]...[/ch] tags from UG store
  if (line.includes('[ch]')) {
    const matches = [...line.matchAll(/\[ch\](.*?)\[\/ch\]/gi)];
    const chords = matches
      .map((m) => m[1].trim())
      .filter((t) => isChordToken(t, true));
    return chords.length > 0 ? chords : null;
  }

  // Case B: Inline ChordPro brackets like "[Am]Hello [F]world [C]today"
  if (/\[[^\]]+\]/.test(line)) {
    const bracketMatches = [...line.matchAll(/\[([^\]]+)\]/g)];
    const chords = bracketMatches
      .map((m) => m[1].trim())
      .filter((t) => isChordToken(t, true));
    if (chords.length > 0) return chords;
  }

  // Case C: Chords-over-lyrics line
  const cleaned = line
    .replace(/\|/g, ' ')
    .replace(/\t+/g, ' ')
    .replace(/[-–—]{2,}/g, ' ')
    .replace(/[()]/g, ' ');

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t && !/^[-–—x\d]+$/i.test(t));

  if (tokens.length === 0) return null;

  // Reject lyric sentences that merely contain "A" or "Am"
  const chordMatches = tokens.filter((t) => isChordToken(t, true));
  const ratio = chordMatches.length / tokens.length;

  // Single token must be a real chord (not just English word "A" or "Am" lowercase)
  if (tokens.length === 1) {
    const single = tokens[0];
    if (single === 'a' || single === 'am') return null;
    if (!isChordToken(single, true)) return null;
    return [single];
  }

  if (ratio >= 0.75 && chordMatches.length >= 1) {
    return chordMatches;
  }

  return null;
}

function summarizeChordLines(lines: string[][]): { chords: string; bars: string } {
  if (lines.length === 0) {
    return { chords: '', bars: '4x' };
  }

  const lineStrings = lines.map((tokens) => tokens.join(' - '));

  // If every single line is identical (e.g. 4x same 4-chord line)
  if (lineStrings.length > 1 && lineStrings.every((s) => s === lineStrings[0])) {
    return {
      chords: lineStrings[0],
      bars: `${lineStrings.length}x`,
    };
  }

  // Check if alternating 2-line pair repeats (e.g. A B A B -> "A - B" 2x)
  if (lineStrings.length >= 4 && lineStrings.length % 2 === 0) {
    const pairA = `${lineStrings[0]} | ${lineStrings[1]}`;
    let allPairsMatch = true;
    for (let i = 2; i < lineStrings.length; i += 2) {
      if (`${lineStrings[i]} | ${lineStrings[i + 1]}` !== pairA) {
        allPairsMatch = false;
        break;
      }
    }
    if (allPairsMatch) {
      return {
        chords: pairA,
        bars: `${lineStrings.length / 2}x`,
      };
    }
  }

  // Collapse consecutive repeated 2-line pairs and single lines inside a section
  // (e.g. Chorus with identical first two pairs and a varied ending line)
  const collapsed: string[] = [];
  let i = 0;
  while (i < lineStrings.length) {
    if (i + 3 < lineStrings.length) {
      const pair = `${lineStrings[i]} | ${lineStrings[i + 1]}`;
      let pairRun = 1;
      while (
        i + (pairRun + 1) * 2 <= lineStrings.length &&
        `${lineStrings[i + pairRun * 2]} | ${lineStrings[i + pairRun * 2 + 1]}` === pair
      ) {
        pairRun += 1;
      }
      if (pairRun > 1) {
        collapsed.push(`${pair} (${pairRun}x)`);
        i += pairRun * 2;
        continue;
      }
    }

    let run = 1;
    while (i + run < lineStrings.length && lineStrings[i + run] === lineStrings[i]) {
      run += 1;
    }
    collapsed.push(run > 1 ? `${lineStrings[i]} (${run}x)` : lineStrings[i]);
    i += run;
  }

  const uniqueCount = new Set(lineStrings).size;
  if (collapsed.length <= 2) {
    return {
      chords: collapsed.join(' | '),
      bars: lineStrings.length === 1 ? '1x' : `${lineStrings.length} Zeilen`,
    };
  }

  // Keep it compact and readable on ChordMap cards
  return {
    chords: collapsed.slice(0, 4).join(' | '),
    bars: uniqueCount < lineStrings.length ? `${lineStrings.length} Zeilen` : `${collapsed.length}x`,
  };
}

function parseRawTextContent(
  text: string,
  initialSong: Partial<Song>,
  warnings: string[],
): { song: Partial<Song>; sections: SongSection[] } {
  const song: Partial<Song> = { ...initialSong };
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  const rawSections: Array<{ label: string; type: SectionType; chordLines: string[][] }> = [];
  let current: { label: string; type: SectionType; chordLines: string[][] } | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // ChordPro metadata directives
    const metaMatch = trimmed.match(
      /^\{(title|t|artist|subtitle|st|key|capo|tempo|bpm|tuning)\s*:\s*([^}]+)\}$/i,
    );
    if (metaMatch) {
      const directive = metaMatch[1].toLowerCase();
      const value = metaMatch[2].trim();
      if (directive === 'title' || directive === 't') song.title = value;
      else if (directive === 'artist' || directive === 'subtitle' || directive === 'st') song.artist = value;
      else if (directive === 'key') song.key = value;
      else if (directive === 'tuning') song.tuning = value;
      else if (directive === 'capo') {
        const num = Number.parseInt(value, 10);
        if (Number.isFinite(num) && num >= 0 && num <= 9) song.defaultCapo = num;
      } else if (directive === 'tempo' || directive === 'bpm') {
        const num = Number.parseInt(value, 10);
        if (Number.isFinite(num) && num >= 30 && num <= 240) song.bpm = num;
      }
      continue;
    }

    // Ignore non-chord ChordPro/SongBook/OnSong formatting directives
    if (
      /^\{(define|chord|grid|no_grid|new_song|ns|columns|col|textfont|chordfont|textsize|chordsize|meta|eoc|eov|eob|eot|end_of_[a-z]+|start_of_tab|sot)(?:\s*:[^}]*)?\}$/i.test(
        trimmed,
      )
    ) {
      continue;
    }

    // Handle standalone {chorus} repeat directive in ChordPro/SongBook
    if (/^\{chorus\}$/i.test(trimmed)) {
      const prevChorus = rawSections.find((s) => s.type === 'chorus' && s.chordLines.length > 0);
      if (prevChorus) {
        rawSections.push({
          label: `Chorus (Wdh.)`,
          type: 'chorus',
          chordLines: prevChorus.chordLines.map((l) => [...l]),
        });
      }
      continue;
    }

    // Inline key/capo/tuning header lines (e.g. "Capo: 2", "Capo 3rd fret", "Key: Em", "Tuning: Drop D")
    const plainMeta = trimmed.match(/^(key|tonart|capo|kapo|bpm|tempo|tuning|stimmung)\s*:\s*(.+)$/i);
    if (plainMeta) {
      const k = plainMeta[1].toLowerCase();
      const val = plainMeta[2].trim();
      if ((k === 'key' || k === 'tonart') && !song.key) song.key = val;
      if ((k === 'tuning' || k === 'stimmung') && !song.tuning) song.tuning = val;
      if (k === 'capo' || k === 'kapo') {
        const n = Number.parseInt(val, 10);
        if (Number.isFinite(n) && n >= 0 && n <= 9) song.defaultCapo = n;
      }
      if (k === 'bpm' || k === 'tempo') {
        const n = Number.parseInt(val, 10);
        if (Number.isFinite(n) && n >= 30 && n <= 240) song.bpm = n;
      }
      continue;
    }

    // Colon-less Capo lines (e.g. "Capo 3", "Capo 3rd fret", "Capo on 3rd fret", "Kapo 3. Bund")
    const bareCapo = trimmed.match(/^(?:capo|kapo)(?:\s+(?:on|am|auf))?\s+(\d)(?:st|nd|rd|th|\.)?(?:\s*(?:fret|bund))?$/i);
    if (bareCapo) {
      const n = Number.parseInt(bareCapo[1], 10);
      if (Number.isFinite(n) && n >= 0 && n <= 9) song.defaultCapo = n;
      continue;
    }

    // Ignore [tab] / [/tab] wrappers
    if (/^\[\/?tab\]$/i.test(trimmed)) continue;

    const headerLabel = isSectionHeaderLine(trimmed);
    if (headerLabel) {
      current = {
        label: headerLabel,
        type: inferSectionType(headerLabel),
        chordLines: [],
      };
      rawSections.push(current);
      continue;
    }

    const chords = extractChordsFromLine(rawLine);
    if (chords && chords.length > 0) {
      if (!current) {
        current = {
          label: 'Verse 1',
          type: 'verse',
          chordLines: [],
        };
        rawSections.push(current);
      }
      current.chordLines.push(chords);
    }
  }

  const sections: SongSection[] = rawSections
    .filter((sec) => sec.chordLines.length > 0)
    .map((sec, idx) => {
      const { chords, bars } = summarizeChordLines(sec.chordLines);
      return {
        id: createSectionId(idx),
        type: sec.type,
        label: sec.label,
        bars,
        chords,
      };
    });

  if (sections.length === 0) {
    warnings.push('Keine Akkord-Sektionen erkannt. Prüfe, ob Sektions-Header wie [Verse] oder gültige Akkorde vorhanden sind.');
  }

  if (!song.key && sections.length > 0) {
    const firstChord = sections[0].chords.split(/[\s\-–—|,()]+/).find((t) => parseChord(t));
    if (firstChord) {
      const parsed = parseChord(firstChord);
      if (parsed) {
        const minor = /^m(?!aj)/i.test(parsed.suffix) ? 'm' : '';
        song.key = `${parsed.root}${minor}`;
        warnings.push(`Tonart nicht angegeben – automatisch aus erstem Akkord geschätzt: ${song.key}`);
      }
    }
  }

  return { song, sections };
}

interface UgStoreShape {
  store?: {
    page?: {
      data?: {
        tab?: {
          song_name?: string;
          artist_name?: string;
          tonality_name?: string;
        };
        tab_view?: {
          meta?: {
            capo?: number;
            tonality?: string;
            tuning?: { name?: string };
          };
          wiki_tab?: {
            content?: string;
          };
        };
      };
    };
  };
  page?: {
    data?: {
      tab?: {
        song_name?: string;
        artist_name?: string;
        tonality_name?: string;
      };
      tab_view?: {
        meta?: {
          capo?: number;
          tonality?: string;
          tuning?: { name?: string };
        };
        wiki_tab?: {
          content?: string;
        };
      };
    };
  };
}

/**
 * Infers a major/minor key string from the first parseable chord in a section list.
 */
function inferFirstChordKey(sections: SongSection[]): string | undefined {
  if (sections.length === 0) return undefined;
  const firstChord = sections[0].chords.split(/[\s\-–—|,()]+/).find((t) => parseChord(t));
  if (!firstChord) return undefined;
  const parsed = parseChord(firstChord);
  if (!parsed) return undefined;
  const minor = /^m(?!aj)/i.test(parsed.suffix) ? 'm' : '';
  return `${parsed.root}${minor}`;
}

/**
 * Converts imported capo-shape chords into concert pitch (+capo semitones)
 * while keeping `defaultCapo` set to the detected capo fret.
 */
function applyCapoShapesToConcertPitch(
  song: Partial<Song>,
  sections: SongSection[],
  warnings: string[],
): { song: Partial<Song>; sections: SongSection[] } {
  const capo = song.defaultCapo ?? 0;
  if (capo <= 0 || sections.length === 0) {
    return { song, sections };
  }

  const firstChordKey = inferFirstChordKey(sections);
  const nextSong: Partial<Song> = { ...song };

  if (nextSong.key) {
    // UG metadata / live page header sometimes reports the concert key already (e.g. Wonderwall: F#m with capo 2 & Em7 shapes).
    const alreadyConcertKey =
      firstChordKey !== undefined && transposeKey(firstChordKey, capo) === nextSong.key;
    if (!alreadyConcertKey) {
      nextSong.key = transposeKey(nextSong.key, capo);
    }
  } else if (firstChordKey) {
    nextSong.key = transposeKey(firstChordKey, capo);
  }

  const transposedSections = sections.map((sec) => ({
    ...sec,
    chords: transposeProgression(sec.chords, capo, nextSong.key),
  }));

  warnings.push(
    `Capo ${capo} erkannt: Akkorde um +${capo} HT auf klingende Tonart${
      nextSong.key ? ` (${nextSong.key})` : ''
    } umgerechnet.`,
  );

  return { song: nextSong, sections: transposedSections };
}

/**
 * Converts pasted Ultimate Guitar HTML (e.g. from DevTools "Copy element") into
 * clean ChordPro headers + [ch]...[/ch] text lines using pure JS (works in Node & Browser).
 */
function convertUgHtmlToText(html: string): string {
  const headers: string[] = [];

  const tuningMatch = html.match(/>Tuning:\s*<\/[^>]+>\s*<[^>]+>([^<]+)</i);
  if (tuningMatch?.[1]) {
    headers.push(`{tuning: ${decodeHtmlEntities(tuningMatch[1]).trim()}}`);
  }

  const keyMatch = html.match(/>Key:\s*<\/[^>]+>\s*<[^>]+>([^<]+)</i);
  if (keyMatch?.[1]) {
    headers.push(`{key: ${decodeHtmlEntities(keyMatch[1]).trim()}}`);
  }

  const capoMatch = html.match(/>Capo:\s*<\/[^>]+>\s*<[^>]+>([^<]+)</i);
  if (capoMatch?.[1]) {
    const capoNum = capoMatch[1].match(/(\d+)/);
    if (capoNum?.[1]) {
      headers.push(`{capo: ${capoNum[1]}}`);
    }
  }

  const preMatch = html.match(/<pre\b[^>]*>([\s\S]*?)<\/pre>/i);
  const bodyHtml = preMatch ? preMatch[1] : html;

  const cleaned = bodyHtml
    // Strip embedded noise elements such as `<div class="d8c-l">X</div>` or buttons
    .replace(/<(?:div|button|svg|script|style)\b[^>]*>[\s\S]*?<\/(?:div|button|svg|script|style)>/gi, '')
    // Preserve chords unambiguously with [ch]...[/ch]
    .replace(/<span\b[^>]*data-name="([^"]+)"[^>]*>[\s\S]*?<\/span>/gi, '[ch]$1[/ch]')
    // Convert block/line break tags to newlines if present
    .replace(/<br\s*\/?>/gi, '\n')
    // Strip remaining tags (e.g. lyric syllable spans)
    .replace(/<[^>]+>/g, '');

  const textBody = decodeHtmlEntities(cleaned).trim();
  return headers.length > 0 ? `${headers.join('\n')}\n\n${textBody}` : textBody;
}

/**
 * Parses either an Ultimate Guitar .js-store JSON payload (including HTML-entity-encoded
 * data-content), pasted Ultimate Guitar HTML DOM, or raw ChordPro / chords-over-lyrics text.
 */
export function parseUgOrTextImport(
  rawInput: string,
  options: ParseImportOptions = {},
): ImportResult {
  const assumeCapoShapes = options.assumeCapoShapes ?? true;
  const warnings: string[] = [];
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      song: {},
      sections: [],
      detectedFormat: 'chordpro-text',
      warnings: ['Bitte füge einen Text, ChordPro-Code oder ein UG-.js-store-JSON ein.'],
    };
  }

  // Try detecting pasted Ultimate Guitar HTML DOM
  if (
    (trimmed.includes('<pre') && trimmed.includes('data-name=')) ||
    (trimmed.includes('Capo:') && trimmed.includes('<span') && trimmed.includes('<pre'))
  ) {
    const converted = convertUgHtmlToText(trimmed);
    const htmlResult = parseRawTextContent(converted, {}, warnings);
    const finalHtmlResult = assumeCapoShapes
      ? applyCapoShapesToConcertPitch(htmlResult.song, htmlResult.sections, warnings)
      : htmlResult;

    return {
      ...finalHtmlResult,
      detectedFormat: 'chordpro-text',
      warnings,
    };
  }

  // Try detecting UG JSON (either raw or HTML-entity encoded)
  const decoded = trimmed.includes('&quot;') ? decodeHtmlEntities(trimmed) : trimmed;
  if (decoded.startsWith('{') && decoded.includes('wiki_tab')) {
    try {
      const parsed = JSON.parse(decoded) as UgStoreShape;
      const data = parsed.store?.page?.data ?? parsed.page?.data;
      const content = data?.tab_view?.wiki_tab?.content;

      if (typeof content === 'string' && content.trim().length > 0) {
        const ugKey =
          data?.tab_view?.meta?.tonality?.trim() ||
          data?.tab?.tonality_name?.trim() ||
          undefined;
        const meta: Partial<Song> = {
          title: data?.tab?.song_name?.trim() || undefined,
          artist: data?.tab?.artist_name?.trim() || undefined,
          key: ugKey,
          defaultCapo:
            typeof data?.tab_view?.meta?.capo === 'number'
              ? Math.max(0, Math.min(9, data.tab_view.meta.capo))
              : undefined,
          tuning: data?.tab_view?.meta?.tuning?.name?.trim() || undefined,
        };

        const rawResult = parseRawTextContent(content, meta, warnings);
        const finalResult = assumeCapoShapes
          ? applyCapoShapesToConcertPitch(rawResult.song, rawResult.sections, warnings)
          : rawResult;

        return {
          ...finalResult,
          detectedFormat: 'ug-json',
          warnings,
        };
      }
      warnings.push('UG-JSON erkannt, aber `tab_view.wiki_tab.content` ist leer.');
    } catch {
      warnings.push('JSON-Struktur konnte nicht geparst werden – Fallback auf Text-Importer.');
    }
  }

  const rawTextResult = parseRawTextContent(rawInput, {}, warnings);
  const finalTextResult = assumeCapoShapes
    ? applyCapoShapesToConcertPitch(rawTextResult.song, rawTextResult.sections, warnings)
    : rawTextResult;

  return {
    ...finalTextResult,
    detectedFormat: 'chordpro-text',
    warnings,
  };
}
