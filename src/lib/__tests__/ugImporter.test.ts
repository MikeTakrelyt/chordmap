import { describe, expect, it } from 'vitest';
import { computeEffectiveKeys, transposeProgression } from '../musicTheory';
import { parseUgOrTextImport } from '../ugImporter';

describe('ugImporter', () => {
  it('parses Ultimate Guitar .js-store JSON including HTML entity encoding', () => {
    const payload = JSON.stringify({
      store: {
        page: {
          data: {
            tab: {
              song_name: 'Wonderwall',
              artist_name: 'Oasis',
              tonality_name: 'F#m',
            },
            tab_view: {
              meta: {
                capo: 2,
                tuning: { name: 'Standard' },
              },
              wiki_tab: {
                content:
                  '[Verse 1]\r\n[ch]Em7[/ch]  [ch]G[/ch]  [ch]Dsus4[/ch]  [ch]A7sus4[/ch]\r\nToday is gonna be the day\r\n[ch]Em7[/ch]  [ch]G[/ch]  [ch]Dsus4[/ch]  [ch]A7sus4[/ch]\r\nThat they throw it back to you\r\n\r\n[Chorus]\r\n[ch]Cadd9[/ch]  [ch]Em7[/ch]  [ch]G[/ch]  [ch]Em7[/ch]\r\nAnd maybe you gonna be the one',
              },
            },
          },
        },
      },
    });

    const encoded = payload.replace(/"/g, '&quot;');
    const result = parseUgOrTextImport(encoded);

    expect(result.detectedFormat).toBe('ug-json');
    expect(result.song.title).toBe('Wonderwall');
    expect(result.song.artist).toBe('Oasis');
    expect(result.song.defaultCapo).toBe(2);
    expect(result.song.key).toBe('F#m');
    expect(result.sections).toHaveLength(2);
    expect(result.sections[0].bars).toBe('2x');
    expect(result.sections[0].chords).toBe('F#m7 - A - Esus4 - B7sus4');
    expect(result.sections[1].chords).toBe('Dadd9 - F#m7 - A - F#m7');
  });

  it('transposes Capo 3 shapes (Am - C - F) up to concert pitch (Cm - Eb - Ab) and displays back as Am - C - F', () => {
    const rawText = `Capo: 3

[Verse 1]
Am        C        F
Some lyric line here`;

    const imported = parseUgOrTextImport(rawText);
    expect(imported.song.defaultCapo).toBe(3);
    expect(imported.song.key).toBe('Cm');
    expect(imported.sections).toHaveLength(1);
    expect(imported.sections[0].chords).toBe('Cm - Eb - Ab');

    // Verify ChordMap live display with Capo 3 recovers original UG shapes
    const { shapeKey, shapeSemitones } = computeEffectiveKeys(
      imported.song.key!,
      0,
      imported.song.defaultCapo!,
    );
    expect(shapeKey).toBe('Am');
    expect(transposeProgression(imported.sections[0].chords, shapeSemitones, shapeKey)).toBe(
      'Am - C - F',
    );

    // Also verify UG JSON payload with Capo 3 & shape-based key Am
    const ugJson = JSON.stringify({
      store: {
        page: {
          data: {
            tab: { song_name: 'Capo Demo', artist_name: 'Test', tonality_name: 'Am' },
            tab_view: {
              meta: { capo: 3 },
              wiki_tab: { content: '[Verse 1]\n[ch]Am[/ch]  [ch]C[/ch]  [ch]F[/ch]' },
            },
          },
        },
      },
    });
    const importedJson = parseUgOrTextImport(ugJson);
    expect(importedJson.song.defaultCapo).toBe(3);
    expect(importedJson.song.key).toBe('Cm');
    expect(importedJson.sections[0].chords).toBe('Cm - Eb - Ab');

    // Opt-out checkbox keeps chords untouched
    const rawKept = parseUgOrTextImport(rawText, { assumeCapoShapes: false });
    expect(rawKept.song.key).toBe('Am');
    expect(rawKept.sections[0].chords).toBe('Am - C - F');
    expect(rawKept.song.defaultCapo).toBe(3);
  });

  it('strips lyrics and deduplicates repeated chords-over-lyrics lines', () => {
    const raw = `{title: Test Song}
{artist: Demo Band}
{key: Em}
{capo: 1}

[Verse 1]
Em        C        G        D
Some random lyric line here
Em        C        G        D
A long time ago I knew this song
Em        C        G        D
Third repeated line goes here

[Chorus]
[C]Hey [G]ho [D]lets [Em]go`;

    const result = parseUgOrTextImport(raw);
    expect(result.detectedFormat).toBe('chordpro-text');
    expect(result.song.title).toBe('Test Song');
    expect(result.song.artist).toBe('Demo Band');
    expect(result.song.key).toBe('Fm');
    expect(result.song.defaultCapo).toBe(1);
    expect(result.sections).toHaveLength(2);
    expect(result.sections[0].bars).toBe('3x');
    expect(result.sections[0].chords).toBe('Fm - Db - Ab - Eb');
    expect(result.sections[1].type).toBe('chorus');
    expect(result.sections[1].chords).toBe('Db - Ab - Eb - Fm');
  });

  it('handles ChordPro / SongBook directives like {soc}, {eoc}, {define:}, {chorus}, and tuning', () => {
    const raw = `{t: Lagerfeuer Song}
{st: Akustik Duo}
{key: G}
{tuning: Drop D}
{define: Cadd9 base-fret 1 frets x 3 2 0 3 3}
{new_song}

{sov: Verse 1}
[G]Ein kurzer [Cadd9]Satz zum [D]Start
{eov}

{soc: Chorus}
[Em]Refrain [C]mit [G]Kraft [D]hier
{eoc}

{chorus}`;

    const result = parseUgOrTextImport(raw);
    expect(result.song.title).toBe('Lagerfeuer Song');
    expect(result.song.artist).toBe('Akustik Duo');
    expect(result.song.tuning).toBe('Drop D');
    expect(result.sections).toHaveLength(3);
    expect(result.sections[0].chords).toBe('G - Cadd9 - D');
    expect(result.sections[1].type).toBe('chorus');
    expect(result.sections[2].label).toContain('Chorus');
    expect(result.sections[2].chords).toBe('Em - C - G - D');
  });

  it('handles DOM-fallback ChordPro payload where Key is already concert pitch and chords are Capo shapes', () => {
    const raw = `{title: Wonderwall}
{artist: Oasis}
{key: F#m}
{capo: 2}

[Verse 1]
Em7   G   Dsus4   A7sus4
Today is gonna be the day`;

    const result = parseUgOrTextImport(raw);
    expect(result.song.title).toBe('Wonderwall');
    expect(result.song.artist).toBe('Oasis');
    expect(result.song.defaultCapo).toBe(2);
    expect(result.song.key).toBe('F#m');
    expect(result.sections[0].chords).toBe('F#m7 - A - Esus4 - B7sus4');
  });
});
