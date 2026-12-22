import React, { useState } from 'react';
import { X, Download, Upload, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Song } from '../../types/song';
import { validateImportedJson } from '../../lib/storage';
import { ModalDialog } from '../ModalDialog';

interface JsonTransferModalProps {
  open: boolean;
  songs: Song[];
  selectedSong?: Song;
  onClose: () => void;
  onImportSongs: (songs: Song[], mode: 'merge' | 'replace') => void;
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function JsonTransferModal({
  open,
  songs,
  selectedSong,
  onClose,
  onImportSongs,
}: JsonTransferModalProps) {
  const [rawJson, setRawJson] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleImportText = () => {
    setErrors([]);
    setSuccessMsg(null);
    if (!rawJson.trim()) {
      setErrors(['Bitte füge JSON-Daten ein oder wähle eine .json-Datei.']);
      return;
    }

    const res = validateImportedJson(rawJson);
    if (res.songs.length === 0) {
      setErrors(res.errors.length > 0 ? res.errors : ['Keine gültigen Songs gefunden.']);
      return;
    }

    onImportSongs(res.songs, mode);
    setErrors(res.errors);
    setSuccessMsg(
      `${res.songs.length} Song${res.songs.length === 1 ? '' : 's'} erfolgreich ${
        mode === 'merge' ? 'zusammengeführt' : 'ersetzt'
      }.`,
    );
    if (res.errors.length === 0) {
      setRawJson('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
        setErrors([]);
        setSuccessMsg(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="json-modal-title"
      panelClassName="w-[min(600px,calc(100vw-2rem))]"
    >
      <div className="rounded-2xl border border-studio-borderStrong bg-studio-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h1 id="json-modal-title" className="text-base font-semibold text-white">
            JSON Import &amp; Export
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-studio-elevated hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Export Section */}
        {songs.length > 0 && (
          <div className="mb-5 space-y-2 rounded-xl border border-studio-border bg-studio-bg p-3.5">
            <p className="text-xs font-semibold text-slate-200">Exportieren</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadJson('chordmap-bibliothek.json', songs)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                Gesamte Bibliothek ({songs.length})
              </button>
              {selectedSong && (
                <button
                  type="button"
                  onClick={() =>
                    downloadJson(
                      `${selectedSong.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
                      selectedSong,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-surface px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-studio-borderStrong hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Nur „{selectedSong.title}“
                </button>
              )}
            </div>
          </div>
        )}

        {/* Import Section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-200">Importieren</p>
            <label className="cursor-pointer rounded-md border border-studio-border bg-studio-bg px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-400/40">
              .json-Datei wählen
              <input type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          <textarea
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            rows={6}
            placeholder='[ { "title": "...", "artist": "...", "key": "Em", "sections": [...] } ]'
            className="w-full rounded-xl border border-studio-border bg-studio-bg p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                />
                <span>Zusammenführen (Merge)</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />
                <span>Bibliothek ersetzen</span>
              </label>
            </div>

            <button
              type="button"
              onClick={handleImportText}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Upload className="h-3.5 w-3.5" />
              Importieren
            </button>
          </div>

          {successMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errors.length > 0 && (
            <ul className="space-y-1">
              {errors.map((err, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{err}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
