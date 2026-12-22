import { useEffect, useRef, useState } from 'react';
import {
  Wand2,
  KeyRound,
  Upload,
  FileText,
  Image as ImageIcon,
  Music,
  Loader2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Trash2,
  Check,
} from 'lucide-react';
import {
  clearGeminiApiKey,
  extractSongWithGemini,
  fileToBase64,
  GEMINI_MODEL,
  loadGeminiApiKey,
  saveGeminiApiKey,
  type GeminiExtractResult,
} from '../../lib/geminiSongExtractor';
import { SECTION_COLORS } from '../../lib/sectionColors';
import type { ImportResult } from '../../lib/ugImporter';

interface AiExtractorTabProps {
  pendingFile?: File | null;
  onPendingFileConsumed?: () => void;
  onApplyImport: (result: ImportResult) => void;
}

type AiInputMode = 'text' | 'file' | 'song';

export function AiExtractorTab({
  pendingFile,
  onPendingFileConsumed,
  onApplyImport,
}: AiExtractorTabProps) {
  const [apiKey, setApiKey] = useState<string>(() => loadGeminiApiKey());
  const [apiKeySaved, setApiKeySaved] = useState<boolean>(false);
  const [mode, setMode] = useState<AiInputMode>('text');
  const [rawText, setRawText] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [songArtist, setSongArtist] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeminiExtractResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingFile) {
      setMode('file');
      setAttachedFile(pendingFile);
      setResult(null);
      setError(null);
      onPendingFileConsumed?.();
    }
  }, [pendingFile, onPendingFileConsumed]);

  const handleSaveKey = () => {
    saveGeminiApiKey(apiKey);
    setApiKeySaved(true);
    window.setTimeout(() => setApiKeySaved(false), 1800);
  };

  const handleRemoveKey = () => {
    clearGeminiApiKey();
    setApiKey('');
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setAttachedFile(file);
    setResult(null);
    setError(null);
  };

  const handleGenerate = async () => {
    setError(null);
    setResult(null);

    const effectiveKey = apiKey.trim();
    if (!effectiveKey) {
      setError('Bitte füge oben deinen Gemini API-Key ein (kostenlos in Google AI Studio).');
      return;
    }
    saveGeminiApiKey(effectiveKey);

    setLoading(true);
    try {
      if (mode === 'file') {
        if (!attachedFile) {
          throw new Error('Bitte wähle zuerst ein PDF oder Bild/Screenshot eines Songsheets aus.');
        }
        const base64 = await fileToBase64(attachedFile);
        const res = await extractSongWithGemini({
          apiKey: effectiveKey,
          file: {
            base64,
            mimeType: attachedFile.type || (attachedFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
            name: attachedFile.name,
          },
        });
        setResult(res);
      } else if (mode === 'song') {
        if (!songTitle.trim()) {
          throw new Error('Bitte gib mindestens einen Songtitel ein.');
        }
        const res = await extractSongWithGemini({
          apiKey: effectiveKey,
          songQuery: { title: songTitle.trim(), artist: songArtist.trim() || undefined },
        });
        setResult(res);
      } else {
        if (!rawText.trim()) {
          throw new Error('Bitte füge Tabs, ChordPro, Lyrics oder eigene Notizen ein.');
        }
        const res = await extractSongWithGemini({
          apiKey: effectiveKey,
          rawText,
        });
        setResult(res);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler bei der Anfrage an die Gemini API.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!result) return;
    onApplyImport({
      song: result.song,
      sections: result.song.sections,
      detectedFormat: 'chordpro-text',
      warnings: result.warnings,
    });
  };

  return (
    <div className="space-y-4">
      {/* Gemini API Key Bar */}
      <div className="rounded-xl border border-studio-border bg-studio-bg/90 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-200">
            <KeyRound className="h-3.5 w-3.5 text-sky-400" />
            <span>Gemini API-Key (lokal im Browser · Modell: {GEMINI_MODEL})</span>
          </div>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
          >
            Key in Google AI Studio holen
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label htmlFor="gemini-api-key-input" className="sr-only">
            Gemini API-Key
          </label>
          <input
            id="gemini-api-key-input"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="AIza… (wird nur lokal in localStorage gespeichert, Anfragen nutzen store: false)"
            className="min-w-[240px] flex-1 rounded-lg border border-studio-border bg-studio-surface px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={!apiKey.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
          >
            {apiKeySaved ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : null}
            {apiKeySaved ? 'Gespeichert' : 'Speichern'}
          </button>
          {apiKey && (
            <button
              type="button"
              onClick={handleRemoveKey}
              aria-label="API-Key entfernen"
              className="rounded-lg border border-studio-border bg-studio-surface p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="KI-Eingabemodus">
        {(
          [
            ['text', 'Tabs / Notizen', FileText],
            ['file', 'PDF / Foto-Sheet', ImageIcon],
            ['song', 'Aus Songname', Music],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === id
                ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                : 'border-studio-border bg-studio-bg text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Input Area */}
      {mode === 'text' && (
        <div>
          <label htmlFor="ai-raw-text" className="mb-1 block text-[11px] font-medium text-slate-400">
            Beliebige Tabs, ChordPro, Lyrics mit Akkorden oder eigene Proben-Notizen
          </label>
          <textarea
            id="ai-raw-text"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={7}
            placeholder="Einfach reinkopieren — Gemini entfernt Lyrics, fasst Wiederholungen zusammen, erkennt Modulationen/Abweichungen und ergänzt kurze Merkhilfen…"
            className="w-full rounded-xl border border-studio-border bg-studio-bg p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
          />
        </div>
      )}

      {mode === 'file' && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => handleFilePick(e.target.files?.[0])}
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
              handleFilePick(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
              isDragOver
                ? 'border-violet-400 bg-violet-500/10'
                : 'border-studio-borderStrong bg-studio-bg/70'
            }`}
          >
            <Upload className="mb-2 h-6 w-6 text-violet-300" />
            {attachedFile ? (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">{attachedFile.name}</p>
                <p className="text-[11px] text-slate-400">
                  {Math.round(attachedFile.size / 1024)} KB · bereit für Gemini-Analyse
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 rounded border border-studio-border bg-studio-surface px-2.5 py-1 text-[11px] text-sky-300 hover:border-sky-400/50"
                >
                  Andere Datei wählen
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-300">
                  Ziehe ein <strong>PDF-Songsheet</strong> oder ein <strong>Foto/Screenshot</strong> (PNG, JPG, WebP) hierher
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                >
                  Datei auswählen
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'song' && (
        <div className="space-y-2 rounded-xl border border-studio-border bg-studio-bg/70 p-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ai-song-title" className="mb-1 block text-[11px] font-medium text-slate-400">
                Songtitel *
              </label>
              <input
                id="ai-song-title"
                type="text"
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
                placeholder="z. B. Wonderwall"
                className="w-full rounded-lg border border-studio-border bg-studio-surface px-3 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ai-song-artist" className="mb-1 block text-[11px] font-medium text-slate-400">
                Artist / Band
              </label>
              <input
                id="ai-song-artist"
                type="text"
                value={songArtist}
                onChange={(e) => setSongArtist(e.target.value)}
                placeholder="z. B. Oasis"
                className="w-full rounded-lg border border-studio-border bg-studio-surface px-3 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Hinweis: Ein KI-Entwurf rein aus dem Songnamen ist ein schneller Startpunkt – prüfe Akkorde, Tonart und Capo danach kurz im Builder.
          </p>
        </div>
      )}

      {/* Action Button */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">
          Ergebnis wird erst als Vorschau gezeigt und vor dem Speichern in den Editor übernommen.
        </span>
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGenerate()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-400 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analysiere…
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              Mit Gemini aufbereiten
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Result Preview */}
      {result && (
        <div className="space-y-3 rounded-xl border border-violet-500/35 bg-studio-bg/85 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-white">{result.song.title}</span>
              <span className="text-slate-400">{result.song.artist}</span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                Key: {result.song.key}
              </span>
              {result.song.defaultCapo ? (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                  Capo {result.song.defaultCapo}
                </span>
              ) : null}
              <span className="rounded bg-studio-elevated px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {result.song.sections.length} Sektionen
              </span>
            </div>

            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              In Editor übernehmen
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {result.warnings.length > 0 && (
            <ul className="space-y-1">
              {result.warnings.map((w, i) => (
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

          <div className="max-h-[200px] space-y-1.5 overflow-y-auto pr-1">
            {result.song.sections.map((sec) => {
              const color = SECTION_COLORS[sec.type];
              return (
                <div
                  key={sec.id}
                  className={`rounded-lg border border-studio-border border-l-4 ${color.accentBar} bg-studio-surface px-2.5 py-1.5 text-xs`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{sec.label}</span>
                      <span className="font-mono text-[10px] text-slate-400">{sec.bars}</span>
                      {sec.modulationSemitones ? (
                        <span className="rounded bg-amber-500/20 px-1 font-mono text-[10px] text-amber-200">
                          {sec.modulationSemitones > 0
                            ? `+${sec.modulationSemitones} HT`
                            : `${sec.modulationSemitones} HT`}
                        </span>
                      ) : null}
                      {sec.isDeviation ? (
                        <span className="rounded bg-rose-500/15 px-1 font-mono text-[10px] text-rose-200">
                          Δ
                        </span>
                      ) : null}
                    </div>
                    <span className="chord-text font-mono text-amber-100">{sec.chords}</span>
                  </div>
                  {sec.note && <p className="mt-0.5 text-[11px] text-slate-400">{sec.note}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
