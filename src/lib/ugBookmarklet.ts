export const UG_IMPORT_HASH_PREFIX = '#ug-import=';

/**
 * Encodes a UTF-8 JSON string into URL-safe Base64URL (RFC 4648 §5)
 * so German umlauts and special characters survive hash transport cleanly.
 */
export function encodeUgPayload(jsonStr: string): string {
  const bytes = new TextEncoder().encode(jsonStr);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decodes a `#ug-import=<base64url>` hash fragment back into a UTF-8 JSON string.
 */
export function decodeUgHashPayload(hash: string): string | null {
  if (!hash || !hash.startsWith(UG_IMPORT_HASH_PREFIX)) return null;
  const raw = hash.slice(UG_IMPORT_HASH_PREFIX.length).trim();
  if (!raw) return null;

  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Generates a self-contained browser bookmarklet that reads Ultimate Guitar's
 * `.js-store` payload, strips it down to only title/artist/key/capo/tuning/content,
 * and opens ChordMap with `#ug-import=<base64url>` (falling back to clipboard
 * if the encoded URL exceeds safe browser hash length).
 */
export function buildUgBookmarkletCode(appOrigin: string): string {
  const origin = appOrigin.replace(/\/+$/, '');
  const fnBody = [
    'var el=document.querySelector(".js-store");',
    'if(!el){alert("Kein Ultimate-Guitar-Tab auf dieser Seite gefunden (.js-store fehlt).");return;}',
    'try{',
    'var raw=el.getAttribute("data-content")||"";',
    'var d=JSON.parse(raw);',
    'var pd=(d.store&&d.store.page&&d.store.page.data)||(d.page&&d.page.data)||{};',
    'var t=pd.tab||{};',
    'var tv=pd.tab_view||{};',
    'var m=tv.meta||{};',
    'var wt=tv.wiki_tab||{};',
    'if(!wt.content){alert("Dieser Tab enthaelt keinen Chord-/Text-Inhalt.");return;}',
    'var compact={store:{page:{data:{tab:{song_name:t.song_name,artist_name:t.artist_name,tonality_name:t.tonality_name},tab_view:{meta:{capo:m.capo,tonality:m.tonality,tuning:m.tuning?{name:m.tuning.name}:undefined},wiki_tab:{content:wt.content}}}}}};',
    'var json=JSON.stringify(compact);',
    'var bytes=new TextEncoder().encode(json);',
    'var bin="";for(var i=0;i<bytes.length;i++){bin+=String.fromCharCode(bytes[i]);}',
    'var b64=btoa(bin).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");',
    `if(b64.length<=28000){window.open(${JSON.stringify(`${origin}/#ug-import=`)}+b64,"chordmap");}`,
    'else if(navigator.clipboard){navigator.clipboard.writeText(json).then(function(){alert("Tab ist gross – kompaktes JSON wurde in die Zwischenablage kopiert. Bitte in ChordMap unter Text / UG Import einfuegen.");});}',
    'else{alert("Tab ist zu gross fuer URL-Transfer. Bitte manuell kopieren.");}',
    '}catch(err){alert("Fehler beim Auslesen: "+(err&&err.message?err.message:err));}',
  ].join('');

  return `javascript:(function(){${fnBody}})();`;
}
