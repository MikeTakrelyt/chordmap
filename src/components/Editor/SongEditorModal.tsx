import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Sparkles,
  Wrench,
  Wand2,
} from 'lucide-react';
import type { MasteryLevel, SectionType, Song, SongSection } from '../../types/song';
import { SECTION_COLORS, SECTION_TYPES } from '../../lib/sectionColors';
import { extractChordTokens, transposeProgression } from '../../lib/musicTheory';
import { ModalDialog } from '../ModalDialog';
import { SmartImporterTab } from './SmartImporterTab';
import { AiExtractorTab } from './AiExtractorTab';
import type { ImportResult } from '../../lib/ugImporter';

export type EditorTab = 'builder' | 'import' | 'ai';

interface SongEditorModalProps {
  open: boolean;
  initialSong: Song | null;
  initialTab?: EditorTab;
  prefilledImport?: ImportResult | null;
  onClose: () => void;
  onSave: (song: Song) => void;
}

function makeEmptySection(type: SectionType, count: number): SongSection {
  return {
    id: `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: `${SECTION_COLORS[type].label} ${count + 1}`,
    bars: '4x',
    chords: '',
  };
}

export function SongEditorModal({
  open,
  initialSong,
  initialTab = 'builder',
  prefilledImport = null,
  onClose,
  onSave,
}: SongEditorModalProps) {
  const [tab, setTab] = useState<EditorTab>(initialTab);
  const [pendingAiFile, setPendingAiFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [key, setKey] = useState('Em');
  const [bpm, setBpm] = useState<string>('');
  const [defaultCapo, setDefaultCapo] = useState<number>(0);
  const [tuning, setTuning] = useState('Standard (E)');
  const [tagsInput, setTagsInput] = useState('');
  const [mastery, setMastery] = useState<MasteryLevel>('new');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [sections, setSections] = useState<SongSection[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPendingAiFile(null);
    setTab(prefilledImport ? 'builder' : initialTab);

    if (initialSong) {
      setTitle(initialSong.title);
      setArtist(initialSong.artist);
      setKey(initialSong.key);
      setBpm(initialSong.bpm ? String(initialSong.bpm) : '');
      setDefaultCapo(initialSong.defaultCapo ?? 0);
      setTuning(initialSong.tuning ?? 'Standard (E)');
      setTagsInput((initialSong.tags ?? []).join(', '));
      setMastery(initialSong.mastery);
      setYoutubeUrl(initialSong.youtubeUrl ?? '');
      setSpotifyUrl(initialSong.spotifyUrl ?? '');
      setSections(initialSong.sections.map((s) => ({ ...s })));
    } else if (prefilledImport) {
      setTitle(prefilledImport.song.title ?? '');
      setArtist(prefilledImport.song.artist ?? '');
      setKey(prefilledImport.song.key ?? '');
      setBpm(prefilledImport.song.bpm ? String(prefilledImport.song.bpm) : '');
      setDefaultCapo(prefilledImport.song.defaultCapo ?? 0);
      setTuning(prefilledImport.song.tuning ?? 'Standard (E)');
      setTagsInput((prefilledImport.song.tags ?? []).join(', '));
      setMastery('new');
      setYoutubeUrl(prefilledImport.song.youtubeUrl ?? '');
      setSpotifyUrl(prefilledImport.song.spotifyUrl ?? '');
      setSections(
        prefilledImport.sections.length > 0
          ? prefilledImport.sections.map((s) => ({ ...s }))
          : [makeEmptySection('verse', 0)],
      );
    } else {
      setTitle('');
      setArtist('');
      setKey('');
      setBpm('');
      setDefaultCapo(0);
      setTuning('Standard (E)');
      setTagsInput('');
      setMastery('new');
      setYoutubeUrl('');
      setSpotifyUrl('');
      setSections([{ ...makeEmptySection('verse', 0), label: 'Verse 1', chords: '' }]);
    }
  }, [open, initialSong, initialTab, prefilledImport]);

  const updateSection = (idx: number, patch: Partial<SongSection>) => {
    setSections((prev) => prev.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec)));
  };

  const addSection = (type: SectionType) => {
    const typeCount = sections.filter((s) => s.type === type).length;
    setSections((prev) => [...prev, makeEmptySection(type, typeCount)]);
  };

  const duplicateSection = (idx: number) => {
    const src = sections[idx];
    const copy: SongSection = {
      ...src,
      id: `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      label: `${src.label} (Kopie)`,
    };
    setSections((prev) => [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]);
  };

  const removeSection = (idx: number) => {
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveSection = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return;
    setSections((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const handleApplyImport = (result: ImportResult) => {
    if (result.song.title) setTitle(result.song.title);
    if (result.song.artist) setArtist(result.song.artist);
    if (result.song.key) setKey(result.song.key);
    if (result.song.bpm) setBpm(String(result.song.bpm));
    if (result.song.defaultCapo !== undefined) setDefaultCapo(result.song.defaultCapo);
    if (result.song.tuning) setTuning(result.song.tuning);
    if (result.song.tags?.length) setTagsInput(result.song.tags.join(', '));
    if (result.sections.length > 0) setSections(result.sections);
    setTab('builder');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Songtitel ein.');
      return;
    }
    const validSections = sections.filter((s) => s.chords.trim().length > 0);
    if (validSections.length === 0) {
      setError('Mindestens eine Sektion mit Akkorden ist erforderlich.');
      return;
    }

    const parsedBpm = Number.parseInt(bpm, 10);
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const song: Song = {
      id: initialSong?.id ?? `song-${Date.now().toString(36)}`,
      title: cleanTitle,
      artist: artist.trim() || 'Unbekannt',
      key: key.trim() || 'C',
      mastery,
      defaultCapo,
      tuning: tuning.trim() || 'Standard (E)',
      tags: tags.length > 0 ? tags : undefined,
      bpm: Number.isFinite(parsedBpm) ? Math.max(30, Math.min(260, parsedBpm)) : undefined,
      lastPracticedAt: initialSong?.lastPracticedAt,
      youtubeUrl: youtubeUrl.trim() || undefined,
      spotifyUrl: spotifyUrl.trim() || undefined,
      sections: validSections,
    };

    onSave(song);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="editor-title"
      panelClassName="w-[min(920px,calc(100vw-1.5rem))] max-h-[92dvh]"
    >
      <div className="flex max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-studio-borderStrong bg-studio-surface shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-studio-border px-5 py-3">
          <div className="flex items-center gap-3">
            <h1 id="editor-title" className="text-base font-semibold text-white">
              {initialSong ? `Song bearbeiten` : 'Neuen Song anlegen'}
            </h1>
            <div className="flex flex-wrap rounded-lg border border-studio-border bg-studio-bg p-0.5">
              <button
                type="button"
                onClick={() => setTab('builder')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  tab === 'builder' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Wrench className="h-3 w-3" />
                Visueller Builder
              </button>
              <button
                type="button"
                onClick={() => setTab('import')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  tab === 'import' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                Text / UG / Datei
              </button>
              <button
                type="button"
                onClick={() => setTab('ai')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  tab === 'ai' ? 'bg-violet-500 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Wand2 className="h-3 w-3" />
                KI-Assistent
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Editor schließen"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-studio-elevated hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'import' ? (
            <SmartImporterTab
              onApplyImport={handleApplyImport}
              onForwardFileToAi={(file) => {
                setPendingAiFile(file);
                setTab('ai');
              }}
            />
          ) : tab === 'ai' ? (
            <AiExtractorTab
              pendingFile={pendingAiFile}
              onPendingFileConsumed={() => setPendingAiFile(null)}
              onApplyImport={handleApplyImport}
            />
          ) : (
            <form id="song-editor-form" onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label htmlFor="ed-title" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Titel *
                  </label>
                  <input
                    id="ed-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="z. B. Wish You Were Here"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ed-artist" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Artist
                  </label>
                  <input
                    id="ed-artist"
                    type="text"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    placeholder="Pink Floyd"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ed-key" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Originaltonart
                  </label>
                  <input
                    id="ed-key"
                    type="text"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="Em"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 font-mono text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ed-bpm" className="mb-1 block text-[11px] font-medium text-slate-400">
                    BPM
                  </label>
                  <input
                    id="ed-bpm"
                    type="number"
                    min={30}
                    max={260}
                    value={bpm}
                    onChange={(e) => setBpm(e.target.value)}
                    placeholder="120"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 font-mono text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ed-capo" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Standard-Capo (0–9)
                  </label>
                  <input
                    id="ed-capo"
                    type="number"
                    min={0}
                    max={9}
                    value={defaultCapo}
                    onChange={(e) => setDefaultCapo(Math.max(0, Math.min(9, Number(e.target.value) || 0)))}
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 font-mono text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ed-tuning" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Stimmung
                  </label>
                  <input
                    id="ed-tuning"
                    type="text"
                    value={tuning}
                    onChange={(e) => setTuning(e.target.value)}
                    placeholder="Standard (E)"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ed-tags" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Setlists / Tags (Komma)
                  </label>
                  <input
                    id="ed-tags"
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="Coverband, Gigs 2026"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="ed-yt" className="mb-1 block text-[11px] font-medium text-slate-400">
                    YouTube-Link / ID (optional für A/B-Loop)
                  </label>
                  <input
                    id="ed-yt"
                    type="text"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-xs text-white focus:border-rose-400 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ed-sp" className="mb-1 block text-[11px] font-medium text-slate-400">
                    Spotify-Track-Link (optional für Premium-Embed)
                  </label>
                  <input
                    id="ed-sp"
                    type="text"
                    value={spotifyUrl}
                    onChange={(e) => setSpotifyUrl(e.target.value)}
                    placeholder="https://open.spotify.com/track/..."
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Section Quick-Add Bar */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Sektionen ({sections.length})
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SECTION_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => addSection(type)}
                        className={`inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors hover:brightness-125 ${SECTION_COLORS[type].badge}`}
                      >
                        <Plus className="h-3 w-3" />
                        {SECTION_COLORS[type].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Section Cards List */}
                <div className="space-y-2.5">
                  {sections.map((sec, idx) => {
                    const color = SECTION_COLORS[sec.type];
                    const tokens = extractChordTokens(sec.chords);
                    const mod = sec.modulationSemitones ?? 0;

                    return (
                      <div
                        key={sec.id}
                        draggable
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx !== null && dragIdx !== idx) {
                            moveSection(dragIdx, idx);
                          }
                          setDragIdx(null);
                        }}
                        className={`rounded-xl border border-studio-border border-l-4 ${color.accentBar} bg-studio-bg/85 p-3`}
                      >
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
                          <div className="flex items-center gap-1.5 md:col-span-3">
                            <span
                              className="cursor-grab text-slate-500 active:cursor-grabbing"
                              title="Per Drag & Drop sortieren"
                            >
                              <GripVertical className="h-4 w-4" />
                            </span>
                            <select
                              aria-label="Sektionstyp"
                              value={sec.type}
                              onChange={(e) => updateSection(idx, { type: e.target.value as SectionType })}
                              className="rounded border border-studio-border bg-studio-surface px-1.5 py-1 text-xs text-slate-200"
                            >
                              {SECTION_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {SECTION_COLORS[t].label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={sec.label}
                              onChange={(e) => updateSection(idx, { label: e.target.value })}
                              placeholder="Label"
                              className="min-w-0 flex-1 rounded border border-studio-border bg-studio-surface px-2 py-1 text-xs font-medium text-white"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <input
                              type="text"
                              value={sec.bars}
                              onChange={(e) => updateSection(idx, { bars: e.target.value })}
                              placeholder="z. B. 4x · 8 Takte"
                              className="w-full rounded border border-studio-border bg-studio-surface px-2 py-1 font-mono text-xs text-slate-200"
                            />
                          </div>

                          <div className="md:col-span-5">
                            <input
                              type="text"
                              value={sec.chords}
                              onChange={(e) => updateSection(idx, { chords: e.target.value })}
                              placeholder="Em - C - G - D/F#"
                              className="w-full rounded border border-studio-border bg-studio-surface px-2 py-1 font-mono text-xs font-semibold text-white"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-1 md:col-span-2">
                            <button
                              type="button"
                              onClick={() => moveSection(idx, idx - 1)}
                              disabled={idx === 0}
                              aria-label="Nach oben"
                              className="rounded p-1 text-slate-400 hover:bg-studio-elevated hover:text-white disabled:opacity-30"
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSection(idx, idx + 1)}
                              disabled={idx === sections.length - 1}
                              aria-label="Nach unten"
                              className="rounded p-1 text-slate-400 hover:bg-studio-elevated hover:text-white disabled:opacity-30"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateSection(idx)}
                              aria-label="Sektion duplizieren"
                              className="rounded p-1 text-slate-400 hover:bg-studio-elevated hover:text-sky-300"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSection(idx)}
                              aria-label="Sektion löschen"
                              className="rounded p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Live Chord Preview Chips */}
                        {tokens.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {tokens.map((tok, tIdx) => (
                              <span
                                key={`${tok}-${tIdx}`}
                                className="rounded bg-studio-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200"
                              >
                                {tok}
                              </span>
                            ))}
                            {mod !== 0 && (
                              <span className="ml-1 font-mono text-[10px] text-emerald-300">
                                → {transposeProgression(sec.chords, mod)}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Optional Note / Roman / Deviation / Modulation */}
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={sec.note ?? ''}
                            onChange={(e) =>
                              updateSection(idx, { note: e.target.value || undefined })
                            }
                            placeholder="Merkhilfe / Abweichung (optional)"
                            className="rounded border border-studio-border bg-studio-surface px-2 py-1 text-[11px] text-slate-200 sm:col-span-6"
                          />
                          <input
                            type="text"
                            value={sec.roman ?? ''}
                            onChange={(e) =>
                              updateSection(idx, { roman: e.target.value || undefined })
                            }
                            placeholder="Stufen (auto)"
                            className="rounded border border-studio-border bg-studio-surface px-2 py-1 font-mono text-[11px] text-sky-200 sm:col-span-3"
                          />
                          <div className="flex items-center gap-2 sm:col-span-3">
                            <label className="flex items-center gap-1 text-[11px] text-slate-300">
                              <input
                                type="checkbox"
                                checked={Boolean(sec.isDeviation)}
                                onChange={(e) =>
                                  updateSection(idx, { isDeviation: e.target.checked || undefined })
                                }
                              />
                              <span>Δ Abw.</span>
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-slate-300">
                              <span>HT</span>
                              <input
                                type="number"
                                min={-6}
                                max={6}
                                value={sec.modulationSemitones ?? 0}
                                onChange={(e) => {
                                  const v = Number(e.target.value) || 0;
                                  updateSection(idx, {
                                    modulationSemitones: v !== 0 ? v : undefined,
                                  });
                                }}
                                className="w-12 rounded border border-studio-border bg-studio-surface px-1 py-0.5 font-mono text-[11px] text-amber-200"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-studio-border px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-studio-border bg-studio-bg px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
          >
            Abbrechen
          </button>
          {tab === 'builder' && (
            <button
              type="submit"
              form="song-editor-form"
              className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              {initialSong ? 'Änderungen speichern' : 'Song speichern'}
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
