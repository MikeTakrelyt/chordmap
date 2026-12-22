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

  it('parses real pasted Ultimate Guitar HTML DOM (Second Chance, Key Cm, Capo 3, slash chord & trailing X noise)', () => {
    const html = `<div class="K_wg0"><div class="nD-ZP"><div class="CCUPL"><span class="NC05z"><span>Tuning: </span><a href="https://www.ultimate-guitar.com/tools/tuner">E A D G B E</a></span><span class="NC05z"><span>Key: </span><span>Cm</span></span><span class="NC05z"><span>Capo: </span><span>3rd fret</span></span></div></div><div><section><code class="QsmqP"><pre class="k_vI3">[Intro]
<span data-name="Am">Am</span> <span data-name="C">C</span> <span data-name="F">F</span>

[Verse 1]
<span data-name="Am">Am</span>             <span data-name="C">C</span>
  <span>My</span> <span>eyes</span> <span>are</span> <span>open</span> <span>wide</span>
<span data-name="F">F</span>
<span>By</span> <span>the</span> <span>way,</span> <span>I</span> <span>made</span> <span>it</span>
<span data-name="Am">Am</span>                   <span data-name="C">C</span>
  <span>I</span> <span>watched</span> <span>the</span> <span>world</span>
<span data-name="F">F</span>
<span>I'm</span> <span>leaving</span> <span>today</span>

[Pre-Chorus]
<span data-name="G">G</span>                   <span data-name="Am">Am</span>                    <span data-name="F">F</span>
 <span>Halley's</span> <span>comet</span>
      <span data-name="C">C</span>               <span data-name="Csus2/B">Csus2/B</span>           <span data-name="G">G</span>
<span>Why</span> <span>running</span> <span>in</span> <span>place?</span>
            <span data-name="Am">Am</span>                       <span data-name="D">D</span>
<span>Even</span> <span>the</span> <span>man</span> <span>in</span> <span>the</span> <span>moon</span>

[Chorus]
<span data-name="Am">Am</span>           <span data-name="C">C</span>               <span data-name="D">D</span>
  <span>Tell</span> <span>my</span> <span>mother</span>
                  <span data-name="F">F</span>
<span>I've</span> <span>done</span> <span>the</span> <span>best</span> <span>I</span> <span>can</span>
<span data-name="Am">Am</span>               <span data-name="C">C</span>                <span data-name="D">D</span>
  <span>This</span> <span>is</span> <span>my</span> <span>life</span>
              <span data-name="F">F</span>
<span>I</span> <span>hope</span> <span>they</span> <span>understand</span>
<span data-name="Am">Am</span>          <span data-name="C">C</span>                <span data-name="D">D</span>
  <span>I'm</span> <span>not</span> <span>angry</span>
<span data-name="F">F</span>
<span>Second</span> <span>chance</span>

[Chorus]
<span data-name="Am">Am</span>           <span data-name="C">C</span>               <span data-name="D">D</span>
  <span>Tell</span> <span>my</span> <span>mother</span>
                  <span data-name="F">F</span>
<span>I've</span> <span>done</span> <span>the</span> <span>best</span> <span>I</span> <span>can</span>
<span data-name="Am">Am</span>               <span data-name="C">C</span>                <span data-name="D">D</span>
  <span>This</span> <span>is</span> <span>my</span> <span>life</span>
              <span data-name="F">F</span>
<span>I</span> <span>hope</span> <span>they</span> <span>understand</span>
<span data-name="Am">Am</span>          <span data-name="C">C</span>                <span data-name="D">D</span>
  <span>I'm</span> <span>not</span> <span>angry</span>
<span data-name="F">F</span>                                   <span data-name="D">D</span> <span data-name="F">F</span>
<span>Second</span> <span>chance</span>

[Outro]
<span data-name="Am">Am</span>                       <span data-name="D">D</span>
<span>Second</span> <span>chance</span>
<span data-name="F">F</span>
<span>Second</span> <span>chance</span>
<div class="d8c-l">X</div></pre></code></section></div></div>`;

    const result = parseUgOrTextImport(html);
    expect(result.song.tuning).toBe('E A D G B E');
    expect(result.song.key).toBe('Cm');
    expect(result.song.defaultCapo).toBe(3);
    expect(result.sections).toHaveLength(6);

    // Intro: Am - C - F -> +3 HT concert pitch Cm - Eb - Ab
    expect(result.sections[0].chords).toBe('Cm - Eb - Ab');

    // Pre-Chorus: Csus2/B -> Ebsus2/D
    expect(result.sections[2].chords).toContain('Ebsus2/D');

    // Chorus 1: clean 3x alternating pair
    expect(result.sections[3].bars).toBe('3x');
    expect(result.sections[3].chords).toBe('Cm - Eb - F | Ab');

    // Chorus 2: preserves ending variation (Ab - F - Ab)
    expect(result.sections[4].chords).toContain('Ab - F - Ab');

    // No stray "X" from <div class="d8c-l">X</div>
    expect(result.sections[5].chords).toBe('Cm - F | Ab');
    expect(result.sections.every((s) => !/\bX\b/.test(s.chords))).toBe(true);

    // Live display with Capo 3 recovers original UG shapes
    const { shapeKey, shapeSemitones } = computeEffectiveKeys(result.song.key!, 0, 3);
    expect(shapeKey).toBe('Am');
    expect(transposeProgression(result.sections[0].chords, shapeSemitones, shapeKey)).toBe(
      'Am - C - F',
    );
  });
});
