import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Copy,
  Check,
  Upload,
} from 'lucide-react';
import { isTextChordFile, parseUgOrTextImport, type ImportResult } from '../../lib/ugImporter';
import { buildUgBookmarkletCode } from '../../lib/ugBookmarklet';
import { SECTION_COLORS } from '../../lib/sectionColors';

interface SmartImporterTabProps {
  onApplyImport: (result: ImportResult) => void;
  onForwardFileToAi: (file: File) => void;
}

export function SmartImporterTab({ onApplyImport, onForwardFileToAi }: SmartImporterTabProps) {
  const [raw, setRaw] = useState('');
  const [assumeCapoShapes, setAssumeCapoShapes] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [fileHint, setFileHint] = useState<string | null>(null);

  const bookmarkletLinkRef = useRef<HTMLAnchorElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const appOrigin =
    typeof window !== 'undefined'
      ? new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString()
      : 'http://127.0.0.1:5173/';
  const bookmarkletCode = useMemo(() => buildUgBookmarkletCode(appOrigin), [appOrigin]);

  // Attach javascript: URL via DOM API to avoid React's JSX security warning
  useEffect(() => {
    if (bookmarkletLinkRef.current) {
      bookmarkletLinkRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [bookmarkletCode]);

  const parsed = useMemo(() => {
    if (!raw.trim()) return null;
    return parseUgOrTextImport(raw, { assumeCapoShapes });
  }, [raw, assumeCapoShapes]);

  const handleCopyBookmarklet = () => {
    void navigator.clipboard.writeText(bookmarkletCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  const handleIncomingFile = (file: File | undefined) => {
    if (!file) return;
    setFileHint(null);
    const lower = file.name.toLowerCase();
    const isPdfOrImage =
      file.type === 'application/pdf' ||
      lower.endsWith('.pdf') ||
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp)$/.test(lower);

    if (isPdfOrImage) {
      onForwardFileToAi(file);
      return;
    }

    if (isTextChordFile(file.name) || file.type.startsWith('text/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setRaw(reader.result);
          setFileHint(`„${file.name}“ geladen und offline analysiert.`);
        }
      };
      reader.readAsText(file);
      return;
    }

    setFileHint(
      `Dateiformat „${file.name}“ nicht direkt erkannt. Unterstützt: .cho, .chopro, .crd, .pro, .cpm, .sng, .txt, .pdf, .png, .jpg, .webp.`,
    );
  };

  return (
    <div className="space-y-4">
      {/* Ultimate Guitar 1-Click Bookmarklet */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
              <Bookmark className="h-3.5 w-3.5" />
              <span>Ultimate Guitar 1-Klick-Bookmarklet</span>
            </div>
            <p className="text-[11px] text-slate-300">
              Button in deine Lesezeichenleiste ziehen → auf einer{' '}
              <code className="font-mono text-amber-100">ultimate-guitar.com</code>-Tab-Seite anklicken.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <a
              ref={bookmarkletLinkRef}
              onClick={(e) => {
                e.preventDefault();
                setFileHint('Ziehe diesen Button in die Lesezeichenleiste deines Browsers (oder nutze „Code kopieren“).');
              }}
              draggable
              className="inline-flex cursor-grab items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 active:cursor-grabbing"
              title="In die Lesezeichenleiste ziehen"
            >
              ⚡ An ChordMap senden
            </a>
            <button
              type="button"
              onClick={handleCopyBookmarklet}
              className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-studio-borderStrong hover:text-white"
            >
              {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedCode ? 'Kopiert' : 'Code kopieren'}
            </button>
          </div>
        </div>
      </div>

      {/* File Drop Zone (ChordPro / SongBook / TXT / PDF / Images) */}
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".cho,.chopro,.crd,.pro,.cpm,.sng,.txt,.pdf,.png,.jpg,.jpeg,.webp,text/plain,application/pdf,image/*"
          onChange={(e) => handleIncomingFile(e.target.files?.[0])}
          className="hidden"
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            handleIncomingFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-3.5 py-2.5 text-xs transition-colors ${
            isDragOver
              ? 'border-sky-400 bg-sky-500/10 text-sky-100'
              : 'border-studio-borderStrong bg-studio-bg/60 text-slate-300'
          }`}
        >
          <span className="flex items-center gap-2">
            <Upload className="h-4 w-4 shrink-0 text-sky-400" />
            <span>
              Datei ablegen: <strong>ChordPro / SongBook / TXT</strong> (offline) oder{' '}
              <strong>PDF / Screenshot</strong> (→ KI-Assistent)
            </span>
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            Datei wählen
          </button>
        </div>
        {fileHint && <p className="mt-1 text-[11px] text-sky-300">{fileHint}</p>}
      </div>

      {/* Paste Area */}
      <div>
        <label htmlFor="smart-import-textarea" className="mb-1 block text-[11px] font-medium text-slate-400">
          Oder Text / ChordPro / Ultimate-Guitar-.js-store-JSON direkt einfügen:
        </label>
        <textarea
          id="smart-import-textarea"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={7}
          placeholder="[Verse 1]&#10;Em        C        G        D&#10;Songtext wird automatisch entfernt…&#10;&#10;Oder {soc} / [Am]Inline-ChordPro / UG-.js-store-JSON."
          className="w-full rounded-xl border border-studio-border bg-studio-bg p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
        />
      </div>

      {parsed && (
        <div className="space-y-3 rounded-xl border border-studio-border bg-studio-bg/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-semibold text-white">
                {parsed.detectedFormat === 'ug-json'
                  ? 'UG .js-store JSON erkannt'
                  : 'Text / ChordPro erkannt'}
              </span>
              <span className="rounded bg-studio-elevated px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {parsed.sections.length} Sektionen
              </span>
              {parsed.song.key && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                  Key: {parsed.song.key}
                </span>
              )}
              {parsed.song.defaultCapo ? (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                  Capo {parsed.song.defaultCapo}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              disabled={parsed.sections.length === 0}
              onClick={() => onApplyImport(parsed)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-40"
            >
              In Editor übernehmen
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {(parsed.song.defaultCapo ?? 0) > 0 && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.08] px-2.5 py-1.5 text-[11px] text-emerald-100">
              <input
                type="checkbox"
                checked={assumeCapoShapes}
                onChange={(e) => setAssumeCapoShapes(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              <span>
                Importierte Akkorde sind bereits Capo-Griffbilder (automatisch auf klingende Tonart umrechnen)
              </span>
            </label>
          )}

          {parsed.warnings.length > 0 && (
            <ul className="space-y-1">
              {parsed.warnings.map((w, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          )}

          {parsed.sections.length > 0 && (
            <div className="max-h-[180px] space-y-1.5 overflow-y-auto pr-1">
              {parsed.sections.map((sec) => {
                const color = SECTION_COLORS[sec.type];
                return (
                  <div
                    key={sec.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-studio-border border-l-4 ${color.accentBar} bg-studio-surface px-2.5 py-1.5 text-xs`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{sec.label}</span>
                      <span className="font-mono text-[10px] text-slate-400">{sec.bars}</span>
                    </div>
                    <span className="chord-text font-mono text-amber-100">{sec.chords}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
