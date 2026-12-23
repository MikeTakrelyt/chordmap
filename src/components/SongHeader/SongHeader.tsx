import {
  PanelLeftOpen,
  Search,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Minus,
  Plus,
  LayoutGrid,
  Rows3,
  Layers,
  Headphones,
  RotateCcw,
  Cloud,
} from 'lucide-react';
import type {
  AudioSourceMode,
  CardDensity,
  ChordDisplayMode,
  PracticeMode,
  Song,
  AudioLoop,
} from '../../types/song';
import type { SyncState } from '../../lib/gistSync';
import type { SongPatternAnalysis } from '../../lib/patternAnalyzer';
import { computeEffectiveKeys } from '../../lib/musicTheory';
import { extractSpotifyTrackId, extractYouTubeVideoId } from '../../lib/mediaLinks';
import { MetronomeControl } from './MetronomeControl';
import { AudioLooperBar, type LoopRequest } from './AudioLooperBar';

interface SongHeaderProps {
  song: Song;
  analysis: SongPatternAnalysis;
  sidebarOpen: boolean;
  transpose: number;
  capo: number;
  practiceMode: PracticeMode;
  displayMode: ChordDisplayMode;
  density: CardDensity;
  uniqueOnly: boolean;
  allRevealed: boolean;
  audioBarOpen: boolean;
  audioSource: AudioSourceMode;
  hasMp3: boolean;
  syncState: SyncState;
  loopRequest: LoopRequest | null;
  spotifyAuthError: string | null;
  onClearSpotifyAuthError: () => void;
  metronomePlaying: boolean;
  metronomeBpm: number;
  metronomeMultiplier: 0.75 | 1;
  currentBeat: number;
  onOpenSidebar: () => void;
  onOpenSync: () => void;
  onOpenCommandPalette: () => void;
  onEditSong: () => void;
  onDeleteSong: () => void;
  onChangePracticeMode: (mode: PracticeMode) => void;
  onToggleRevealAll: () => void;
  onChangeDisplayMode: (mode: ChordDisplayMode) => void;
  onToggleUniqueOnly: () => void;
  onToggleDensity: () => void;
  onChangeTranspose: (delta: number) => void;
  onChangeCapo: (delta: number) => void;
  onResetKey: () => void;
  onToggleAudioBar: () => void;
  onChangeAudioSource: (source: AudioSourceMode) => void;
  onUpdateSongMedia: (patch: { youtubeUrl?: string; spotifyUrl?: string }) => void;
  onSaveSectionLoop: (sectionId: string, loop: AudioLoop) => void;
  onMp3StatusChange: (songId: string, hasMp3: boolean) => void;
  onToggleMetronome: () => void;
  onChangeBpm: (bpm: number) => void;
  onToggleMetronomeMultiplier: () => void;
  onTapTempo: () => void;
}

const PRACTICE_MODES: Array<{ id: PracticeMode; label: string; keyHint: string }> = [
  { id: 'learn', label: 'Lernen', keyHint: '1' },
  { id: 'anchor', label: 'Anker', keyHint: '2' },
  { id: 'blind', label: 'Blindflug', keyHint: '3' },
  { id: 'walkthrough', label: 'Walkthrough', keyHint: '4' },
];

const DISPLAY_MODES: Array<{ id: ChordDisplayMode; label: string }> = [
  { id: 'chords', label: 'Akkorde' },
  { id: 'roman', label: 'Stufen' },
  { id: 'dual', label: 'Dual' },
];

export function SongHeader({
  song,
  analysis,
  sidebarOpen,
  transpose,
  capo,
  practiceMode,
  displayMode,
  density,
  uniqueOnly,
  allRevealed,
  audioBarOpen,
  audioSource,
  hasMp3,
  syncState,
  loopRequest,
  spotifyAuthError,
  onClearSpotifyAuthError,
  metronomePlaying,
  metronomeBpm,
  metronomeMultiplier,
  currentBeat,
  onOpenSidebar,
  onOpenSync,
  onOpenCommandPalette,
  onEditSong,
  onDeleteSong,
  onChangePracticeMode,
  onToggleRevealAll,
  onChangeDisplayMode,
  onToggleUniqueOnly,
  onToggleDensity,
  onChangeTranspose,
  onChangeCapo,
  onResetKey,
  onToggleAudioBar,
  onChangeAudioSource,
  onUpdateSongMedia,
  onSaveSectionLoop,
  onMp3StatusChange,
  onToggleMetronome,
  onChangeBpm,
  onToggleMetronomeMultiplier,
  onTapTempo,
}: SongHeaderProps) {
  const { soundingKey, shapeKey } = computeEffectiveKeys(song.key, transpose, capo);
  const isMaskingMode = practiceMode === 'anchor' || practiceMode === 'blind';
  const hasAnyAudioLinked =
    Boolean(extractYouTubeVideoId(song.youtubeUrl)) ||
    Boolean(extractSpotifyTrackId(song.spotifyUrl)) ||
    hasMp3;

  return (
    <header className="border-b border-studio-border bg-studio-surface">
      {/* Row 1: Song Title, Pattern Stats & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 lg:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Seitenleiste öffnen"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h1 className="truncate text-base font-bold tracking-tight text-white sm:text-lg">
                {song.title}
              </h1>
              <span className="truncate text-xs text-slate-400 sm:text-sm">{song.artist}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="rounded bg-amber-500/15 px-1.5 py-[1px] font-medium text-amber-200 tabular-nums">
                {analysis.totalSections} Sektionen · {analysis.uniquePatternCount} eindeutige Muster
              </span>
              {song.tuning && <span className="hidden sm:inline">{song.tuning}</span>}
            </div>
          </div>
        </div>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSync}
            aria-label="Cloud Sync öffnen (GitHub Gist)"
            title={
              syncState === 'synced'
                ? 'Cloud Sync: aktuell'
                : syncState === 'syncing'
                  ? 'Synchronisiere…'
                  : syncState === 'error'
                    ? 'Cloud Sync: Fehler – klicken zum Prüfen'
                    : 'Cloud Sync einrichten'
            }
            className={`relative flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              syncState === 'synced'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : syncState === 'error'
                  ? 'border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                  : 'border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white'
            }`}
          >
            <Cloud className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-pulse text-amber-300' : ''}`} />
            {syncState === 'synced' && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
            {syncState === 'error' && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-red-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAudioBar}
            aria-pressed={audioBarOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              audioBarOpen
                ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                : 'border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white'
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Audio</span>
            {hasAnyAudioLinked && <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />}
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Song-Schnellsuche öffnen (Strg+K)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-2 py-1.5 text-xs text-slate-300 hover:border-studio-borderStrong hover:text-white"
          >
            <Search className="h-3.5 w-3.5" />
            <kbd className="hidden font-mono text-[10px] text-slate-400 md:inline">⌘K</kbd>
          </button>

          <button
            type="button"
            onClick={onEditSong}
            aria-label="Song bearbeiten"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onDeleteSong}
            aria-label="Song löschen"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-studio-border bg-studio-bg text-slate-400 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Active Recall Control Rack + Music Theory + Metronome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-studio-border/80 bg-studio-bg/50 px-3 py-1.5 lg:px-4">
        {/* Left: Practice Modes */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="flex items-center rounded-lg border border-studio-border bg-studio-bg p-0.5"
            role="group"
            aria-label="Lernmodus"
          >
            {PRACTICE_MODES.map((m) => {
              const active = practiceMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangePracticeMode(m.id)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? m.id === 'walkthrough'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-studio-elevated hover:text-white'
                  }`}
                >
                  <span className="hidden font-mono text-[9px] opacity-65 sm:inline">{m.keyHint}</span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {isMaskingMode && (
            <button
              type="button"
              onClick={onToggleRevealAll}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              {allRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{allRevealed ? 'Alle verdecken' : 'Alle aufdecken'}</span>
            </button>
          )}
        </div>

        {/* Center/Right: Display, Unique Toggle, Density */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="flex items-center rounded-lg border border-studio-border bg-studio-bg p-0.5"
            role="group"
            aria-label="Akkord-Darstellung"
          >
            {DISPLAY_MODES.map((dm) => (
              <button
                key={dm.id}
                type="button"
                aria-pressed={displayMode === dm.id}
                onClick={() => onChangeDisplayMode(dm.id)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  displayMode === dm.id
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {dm.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleUniqueOnly}
            aria-pressed={uniqueOnly}
            title="Zeigt jedes eindeutige Akkord-Muster nur einmal"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              uniqueOnly
                ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                : 'border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>Nur Muster</span>
          </button>

          <button
            type="button"
            onClick={onToggleDensity}
            aria-label={density === 'compact' ? 'Standard-Kartendichte' : 'Kompakte Kartendichte'}
            title={density === 'compact' ? 'Wechseln zu Standard-Dichte' : 'Wechseln zu Kompakt-Dichte'}
            className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-studio-borderStrong hover:text-white"
          >
            {density === 'compact' ? (
              <>
                <LayoutGrid className="h-3 w-3" />
                <span className="hidden xl:inline">Kompakt</span>
              </>
            ) : (
              <>
                <Rows3 className="h-3 w-3" />
                <span className="hidden xl:inline">Standard</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 3: Key / Transpose / Capo + Metronome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-studio-border/60 px-3 py-1.5 lg:px-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Transpose Stepper */}
          <div className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-1.5 py-0.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Transp
            </span>
            <button
              type="button"
              onClick={() => onChangeTranspose(-1)}
              disabled={transpose <= -6}
              aria-label="Einen Halbton tiefer"
              className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-studio-elevated hover:text-white disabled:opacity-35"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[28px] text-center font-mono text-[11px] font-semibold tabular-nums text-white">
              {transpose > 0 ? `+${transpose}` : transpose}
            </span>
            <button
              type="button"
              onClick={() => onChangeTranspose(1)}
              disabled={transpose >= 6}
              aria-label="Einen Halbton höher"
              className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-studio-elevated hover:text-white disabled:opacity-35"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {/* Capo Stepper */}
          <div className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-1.5 py-0.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Capo
            </span>
            <button
              type="button"
              onClick={() => onChangeCapo(-1)}
              disabled={capo <= 0}
              aria-label="Capo einen Bund tiefer"
              className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-studio-elevated hover:text-white disabled:opacity-35"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[18px] text-center font-mono text-[11px] font-semibold tabular-nums text-amber-300">
              {capo}
            </span>
            <button
              type="button"
              onClick={() => onChangeCapo(1)}
              disabled={capo >= 9}
              aria-label="Capo einen Bund höher"
              className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:bg-studio-elevated hover:text-white disabled:opacity-35"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {/* Key Readout */}
          <div className="flex items-center gap-1.5 rounded-lg border border-studio-border/80 bg-studio-elevated/60 px-2 py-0.5 font-mono text-[11px] tabular-nums">
            <span className="text-slate-400">Klingend:</span>
            <span className="font-bold text-white">{soundingKey}</span>
            {capo > 0 && (
              <>
                <span className="text-slate-500">·</span>
                <span className="text-amber-300">Capo {capo}</span>
                <span className="text-slate-500">→</span>
                <span className="text-slate-300">Greife</span>
                <span className="font-bold text-emerald-300">{shapeKey}</span>
              </>
            )}
          </div>

          {(transpose !== 0 || capo !== (song.defaultCapo ?? 0)) && (
            <button
              type="button"
              onClick={onResetKey}
              title="Transposition & Capo zurücksetzen"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-studio-elevated hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Metronome */}
        <MetronomeControl
          isPlaying={metronomePlaying}
          bpm={metronomeBpm}
          multiplier={metronomeMultiplier}
          currentBeat={currentBeat}
          onTogglePlay={onToggleMetronome}
          onChangeBpm={onChangeBpm}
          onToggleMultiplier={onToggleMetronomeMultiplier}
          onTapTempo={onTapTempo}
        />
      </div>

      {/* Optional collapsible Audio Looper Bar (YouTube / Spotify / MP3) */}
      {audioBarOpen && (
        <AudioLooperBar
          song={song}
          source={audioSource}
          loopRequest={loopRequest}
          spotifyAuthError={spotifyAuthError}
          onClearSpotifyAuthError={onClearSpotifyAuthError}
          onChangeSource={onChangeAudioSource}
          onUpdateSongMedia={onUpdateSongMedia}
          onSaveSectionLoop={onSaveSectionLoop}
          onMp3StatusChange={onMp3StatusChange}
          onClose={onToggleAudioBar}
        />
      )}
    </header>
  );
}
