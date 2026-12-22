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
 * 4) Rendered DOM `<pre>` clone: strips non-tab noise (`div`, `button`, etc. like `<div class="d8c-l">X</div>`),
 *    converts `<span data-name="...">` chords to `[ch]...[/ch]`, and reads Key/Capo/Tuning cleanly
 *    from sibling DOM nodes (immune to concatenated inline spans like `Tuning: E A D G B EKey: CmCapo: 3rd fret`).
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
    'function extractCleanPreText(preEl){',
    'var clone=preEl.cloneNode(true);',
    'var noise=clone.querySelectorAll("div,button,svg,script,style");',
    'for(var n=0;n<noise.length;n++){if(noise[n].parentNode)noise[n].parentNode.removeChild(noise[n]);}',
    'var chs=clone.querySelectorAll("[data-name]");',
    'for(var c=0;c<chs.length;c++){var dn=chs[c].getAttribute("data-name");if(dn){chs[c].parentNode.replaceChild(document.createTextNode("[ch]"+dn+"[/ch]"),chs[c]);}}',
    'return (clone.textContent||"").trim();',
    '}',
    'function findMetaFromDom(label){',
    'var nodes=document.querySelectorAll("span,div,dt");',
    'for(var j=0;j<nodes.length;j++){',
    'if(nodes[j].children.length===0&&(nodes[j].textContent||"").trim().toLowerCase()===label.toLowerCase()){',
    'var sib=nodes[j].nextElementSibling;',
    'if(sib){var val=(sib.textContent||"").trim();if(val)return val;}',
    '}',
    '}',
    'return "";',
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
    'var targetPre=null;',
    'var codePre=document.querySelector("code pre");',
    'if(codePre&&(codePre.textContent||"").trim().length>20){targetPre=codePre;}',
    'if(!targetPre){',
    'var pres=document.querySelectorAll("pre");',
    'var bestLen=0;',
    'for(var p=0;p<pres.length;p++){',
    'var pt=(pres[p].textContent||"").trim();',
    'if(pres[p].querySelector("[data-name]")&&pt.length>20){targetPre=pres[p];break;}',
    'if(pt.length>bestLen){bestLen=pt.length;targetPre=pres[p];}',
    '}',
    '}',
    'var tabText="";',
    'if(targetPre){tabText=extractCleanPreText(targetPre);}',
    'else if(window.getSelection){var sel=String(window.getSelection()||"").trim();if(sel.length>15){tabText=sel;}}',
    'if(tabText){',
    'var headers=[];',
    'var docTitle=document.title||"";',
    'var tm=docTitle.match(/^(.+?)\\s+(?:CHORDS|TABS?|ACOUSTIC|UKULELE|BASS)\\b.*?\\bby\\s+(.+?)(?:\\s*[@|–-]|$)/i);',
    'var title=tm?tm[1].trim():"";',
    'var artist=tm?tm[2].trim():"";',
    'if(!title){var h1=document.querySelector("h1");if(h1){title=h1.innerText.replace(/\\s+(?:Chords|Tabs?)\\s*$/i,"").trim();}}',
    'var bodyText=document.body&&document.body.innerText||"";',
    'var keyVal=findMetaFromDom("Key:");',
    'var capoVal=findMetaFromDom("Capo:");',
    'var tuningVal=findMetaFromDom("Tuning:");',
    'if(!keyVal){var km=bodyText.match(/Key:\\s*([A-G][#b]?m?)(?=\\s|Capo:|Tuning:|$)/);if(km)keyVal=km[1];}',
    'if(!capoVal){var cm=bodyText.match(/Capo:\\s*(\\d+)/i)||bodyText.match(/Capo\\s+(?:on\\s+)?(\\d+)(?:st|nd|rd|th)?\\s*fret/i);if(cm)capoVal=cm[1];}',
    'else{var cnum=capoVal.match(/(\\d+)/);capoVal=cnum?cnum[1]:"";}',
    'if(!tuningVal){var tunm=bodyText.match(/Tuning:\\s*([^\\n]+?)(?=\\s*(?:Key:|Capo:|\\n|$))/i);if(tunm)tuningVal=tunm[1].trim();}',
    'if(title)headers.push("{title: "+title+"}");',
    'if(artist)headers.push("{artist: "+artist+"}");',
    'if(keyVal)headers.push("{key: "+keyVal+"}");',
    'if(capoVal)headers.push("{capo: "+capoVal+"}");',
    'if(tuningVal)headers.push("{tuning: "+tuningVal+"}");',
    'payload=(headers.length?headers.join("\\n")+"\\n\\n":"")+tabText;',
    '}',
    '}',
    'if(!payload){alert("Kein Ultimate-Guitar-Tab oder Akkord-Text auf dieser Seite gefunden. Tipp: Text/Akkorde markieren oder unter Text / UG Import einfuegen.");return;}',
    'send(payload);',
    '}catch(err){alert("Fehler beim Auslesen: "+(err&&err.message?err.message:err));}',
  ];

  return `javascript:(function(){${fnLines.join('')}})();`;
}
