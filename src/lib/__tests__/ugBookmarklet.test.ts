import { describe, expect, it } from 'vitest';
import {
  buildUgBookmarkletCode,
  decodeUgHashPayload,
  encodeUgPayload,
  UG_IMPORT_HASH_PREFIX,
} from '../ugBookmarklet';

describe('ugBookmarklet', () => {
  it('round-trips UTF-8 JSON payloads including German umlauts cleanly', () => {
    const json = JSON.stringify({
      store: {
        page: {
          data: {
            tab: { song_name: 'Für Elise & Ärzte – Stück', artist_name: 'Müller' },
            tab_view: { wiki_tab: { content: '[Verse]\n[ch]Am[/ch] [ch]E7[/ch]' } },
          },
        },
      },
    });

    const encoded = encodeUgPayload(json);
    expect(encoded).not.toMatch(/[+/=]/);

    const decoded = decodeUgHashPayload(`${UG_IMPORT_HASH_PREFIX}${encoded}`);
    expect(decoded).toBe(json);
  });

  it('returns null for missing or invalid hash prefixes', () => {
    expect(decodeUgHashPayload('')).toBeNull();
    expect(decodeUgHashPayload('#other=abc')).toBeNull();
    expect(decodeUgHashPayload(`${UG_IMPORT_HASH_PREFIX}`)).toBeNull();
  });

  it('builds a syntactically valid javascript: bookmarklet with 4-tier UG/DOM extraction', () => {
    const code = buildUgBookmarkletCode('http://127.0.0.1:5173/');
    expect(code.startsWith('javascript:(function(){')).toBe(true);
    expect(code).toContain('http://127.0.0.1:5173/#ug-import=');
    expect(code).toContain('window.UGAPP');
    expect(code).toContain('.js-store');
    expect(code).toContain('[data-content]');
    expect(code).toContain('code pre');
    expect(code).toContain('nextElementSibling');
    expect(code).toContain('[ch]');
    expect(code).toContain('getSelection');

    // Strip leading "javascript:" and ensure the generated JS compiles cleanly
    const jsBody = code.slice('javascript:'.length);
    expect(() => new Function(jsBody)).not.toThrow();
  });
});
