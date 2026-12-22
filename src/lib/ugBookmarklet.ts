export const UG_IMPORT_HASH_PREFIX = '#ug-import=';

/**
 * Encodes a UTF-8 JSON/text string into URL-safe Base64URL (RFC 4648 §5)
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
 * Decodes a `#ug-import=<base64url>` hash fragment back into a UTF-8 string.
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
 * Generates a self-contained browser bookmarklet with 4-tier extraction:
 * 1) `window.UGAPP` live SPA store
 * 2) `.js-store` element `[data-content]`
 * 3) Any `[data-content]` element containing `"wiki_tab"`
 * 4) Rendered DOM `<pre>` / `<code>` / selection fallback with ChordPro metadata headers
 *
 * Encodes UTF-8-safely as Base64URL into `<origin>/#ug-import=...` (or copies to clipboard
 * if the payload exceeds safe browser hash length).
 */
export function buildUgBookmarkletCode(appOrigin: string): string {
  const origin = appOrigin.replace(/\/+$/, '');
  const fnLines = [
    'function send(payload){',
    'var bytes=new TextEncoder().encode(payload);',
    'var bin="";for(var i=0;i<bytes.length;i++){bin+=String.fromCharCode(bytes[i]);}',
    'var b64=btoa(bin).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");',
    `if(b64.length<=28000){window.open(${JSON.stringify(`${origin}/#ug-import=`)}+b64,"chordmap");}`,
    'else if(navigator.clipboard){navigator.clipboard.writeText(payload).then(function(){alert("Tab ist gross – Inhalt wurde in die Zwischenablage kopiert. Bitte in ChordMap unter Text / UG Import einfuegen.");});}',
    'else{alert("Tab ist zu gross fuer URL-Transfer. Bitte manuell kopieren.");}',
    '}',
    'function packStore(d){',
    'if(!d)return null;',
    'var pd=(d.store&&d.store.page&&d.store.page.data)||(d.page&&d.page.data)||d;',
    'var t=pd&&pd.tab||{};',
    'var tv=pd&&pd.tab_view||{};',
    'var m=tv.meta||{};',
    'var wt=tv.wiki_tab||{};',
    'if(!wt.content)return null;',
    'return JSON.stringify({store:{page:{data:{tab:{song_name:t.song_name,artist_name:t.artist_name,tonality_name:t.tonality_name},tab_view:{meta:{capo:m.capo,tonality:m.tonality,tuning:m.tuning?{name:m.tuning.name}:undefined},wiki_tab:{content:wt.content}}}}}});',
    '}',
    'try{',
    'var payload=null;',
    'if(window.UGAPP&&window.UGAPP.store){payload=packStore(window.UGAPP);}',
    'if(!payload){',
    'var jsEl=document.querySelector(".js-store");',
    'if(jsEl){var jsRaw=jsEl.getAttribute("data-content")||"";if(jsRaw){payload=packStore(JSON.parse(jsRaw));}}',
    '}',
    'if(!payload){',
    'var els=document.querySelectorAll("[data-content]");',
    'for(var k=0;k<els.length;k++){',
    'var attr=els[k].getAttribute("data-content")||"";',
    'if(attr.indexOf("wiki_tab")!==-1){try{payload=packStore(JSON.parse(attr));if(payload)break;}catch(_e){}}',
    '}',
    '}',
    'if(!payload){',
    'var tabText="";',
    'var codePre=document.querySelector("code pre");',
    'if(codePre&&codePre.innerText.trim().length>20){tabText=codePre.innerText;}',
    'if(!tabText){',
    'var pres=document.querySelectorAll("pre");',
    'var best="";',
    'for(var p=0;p<pres.length;p++){',
    'var pt=pres[p].innerText||"";',
    'if(pres[p].querySelector("[data-name]")&&pt.trim().length>20){best=pt;break;}',
    'if(pt.trim().length>best.length){best=pt;}',
    '}',
    'if(best.trim().length>30){tabText=best;}',
    '}',
    'if(!tabText&&window.getSelection){var sel=String(window.getSelection()||"").trim();if(sel.length>15){tabText=sel;}}',
    'if(tabText){',
    'var headers=[];',
    'var docTitle=document.title||"";',
    'var tm=docTitle.match(/^(.+?)\\s+(?:CHORDS|TABS?|ACOUSTIC|UKULELE|BASS)\\b.*?\\bby\\s+(.+?)(?:\\s*[@|–-]|$)/i);',
    'var title=tm?tm[1].trim():"";',
    'var artist=tm?tm[2].trim():"";',
    'if(!title){var h1=document.querySelector("h1");if(h1){title=h1.innerText.replace(/\\s+(?:Chords|Tabs?)\\s*$/i,"").trim();}}',
    'var bodyText=document.body&&document.body.innerText||"";',
    'var cm=bodyText.match(/(?:^|\\n|\\s)Capo:\\s*(\\d+)/i)||bodyText.match(/Capo\\s+(?:on\\s+)?(\\d+)(?:st|nd|rd|th)?\\s*fret/i);',
    'var km=bodyText.match(/(?:^|\\n|\\s)Key:\\s*([A-G][#b]?m?)\\b/);',
    'var tunm=bodyText.match(/(?:^|\\n|\\s)Tuning:\\s*([^\\n]{2,30})/i);',
    'if(title)headers.push("{title: "+title+"}");',
    'if(artist)headers.push("{artist: "+artist+"}");',
    'if(km)headers.push("{key: "+km[1]+"}");',
    'if(cm)headers.push("{capo: "+cm[1]+"}");',
    'if(tunm)headers.push("{tuning: "+tunm[1].trim()+"}");',
    'payload=(headers.length?headers.join("\\n")+"\\n\\n":"")+tabText;',
    '}',
    '}',
    'if(!payload){alert("Kein Ultimate-Guitar-Tab oder Akkord-Text auf dieser Seite gefunden. Tipp: Text/Akkorde markieren oder unter Text / UG Import einfuegen.");return;}',
    'send(payload);',
    '}catch(err){alert("Fehler beim Auslesen: "+(err&&err.message?err.message:err));}',
  ];

  return `javascript:(function(){${fnLines.join('')}})();`;
}
