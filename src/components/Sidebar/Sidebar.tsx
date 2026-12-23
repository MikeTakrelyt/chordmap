import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Keyboard,
  PanelLeftClose,
  Music,
  X,
  Cloud,
} from 'lucide-react';
import type { MasteryLevel, Song } from '../../types/song';
import type { SyncState } from '../../lib/gistSync';
import { analyzeSongPatterns } from '../../lib/patternAnalyzer';
import { extractSpotifyTrackId, extractYouTubeVideoId } from '../../lib/mediaLinks';

interface SidebarProps {
  songs: Song[];
  selectedSongId: string;
  open: boolean;
  audioSongIds: Set<string>;
  syncState: SyncState;
  onCloseMobile: () => void;
  onSelectSong: (id: string) => void;
  onCycleMastery: (id: string) => void;
  onNewSong: () => void;
  onOpenSync: () => void;
  onOpenJsonTransfer: () => void;
  onOpenShortcuts: () => void;
}

const MASTERY_META: Record<
  MasteryLevel,
  { label: string; short: string; className: string; dot: string }
> = {
  new: {
    label: 'Neu',
    short: 'Neu',
    className: 'bg-slate-500/15 text-slate-300 border-slate-500/30 hover:bg-slate-500/25',
    dot: 'bg-slate-400',
  },
  learning: {
    label: 'In Arbeit',
    short: 'Üben',
    className: 'bg-amber-500/15 text-amber-200 border-amber-400/35 hover:bg-amber-500/25',
    dot: 'bg-amber-400',
  },
  solid: {
    label: 'Sitzt',
    short: 'Sitzt',
    className: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35 hover:bg-emerald-500/25',
    dot: 'bg-emerald-400',
  },
};

export function Sidebar({
  songs,
  selectedSongId,
  open,
  audioSongIds,
  syncState,
  onCloseMobile,
  onSelectSong,
  onCycleMastery,
  onNewSong,
  onOpenSync,
  onOpenJsonTransfer,
  onOpenShortcuts,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [masteryFilter, setMasteryFilter] = useState<MasteryLevel | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => s.tags?.forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'de'));
  }, [songs]);

  const filteredByTagAndQuery = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter((song) => {
      if (tagFilter !== 'all' && !(song.tags ?? []).includes(tagFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        (song.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [songs, query, tagFilter]);

  const filteredSongs = useMemo(() => {
    if (masteryFilter === 'all') return filteredByTagAndQuery;
    return filteredByTagAndQuery.filter((s) => s.mastery === masteryFilter);
  }, [filteredByTagAndQuery, masteryFilter]);

  const solidCount = useMemo(
    () => filteredByTagAndQuery.filter((s) => s.mastery === 'solid').length,
    [filteredByTagAndQuery],
  );
  const progressPct =
    filteredByTagAndQuery.length > 0
      ? Math.round((solidCount / filteredByTagAndQuery.length) * 100)
      : 0;

  if (!open) {
    return null;
  }

  return (
    <>
      {/* Backdrop for small viewports */}
      <div
        aria-hidden="true"
        onClick={onCloseMobile}
        className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] lg:hidden"
      />

      <aside
        aria-label="Song-Bibliothek"
        className="fixed inset-y-0 left-0 z-40 flex w-[280px] shrink-0 flex-col border-r border-studio-border bg-studio-surface lg:static lg:z-auto lg:w-[272px]"
      >
        {/* Brand header */}
        <div className="flex items-center justify-between border-b border-studio-border px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-7 w-7 rounded-lg" />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-slate-100">
                ChordMap
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-300">
                  Studio
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Active-Recall Trainer</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Seitenleiste schließen"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-studio-elevated hover:text-slate-100"
          >
            <PanelLeftClose className="hidden h-4 w-4 lg:block" />
            <X className="h-4 w-4 lg:hidden" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2 border-b border-studio-border px-3 py-2.5">
          <div className="relative">
            <label htmlFor="sidebar-search" className="sr-only">
              Song oder Künstler suchen
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
            />
            <input
              id="sidebar-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Song / Artist filtern…"
              className="w-full rounded-lg border border-studio-border bg-studio-bg py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Mastery filter */}
          <div className="flex flex-wrap gap-1" role="group" aria-label="Lernstatus filtern">
            {(
              [
                ['all', 'Alle'],
                ['new', 'Neu'],
                ['learning', 'In Arbeit'],
                ['solid', 'Sitzt'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={masteryFilter === val}
                onClick={() => setMasteryFilter(val)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  masteryFilter === val
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                    : 'border-studio-border bg-studio-bg text-slate-400 hover:border-studio-borderStrong hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Setlist / Tag filter */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1" role="group" aria-label="Setlist filtern">
              <button
                type="button"
                aria-pressed={tagFilter === 'all'}
                onClick={() => setTagFilter('all')}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  tagFilter === 'all'
                    ? 'bg-slate-700 text-slate-100'
                    : 'text-slate-400 hover:bg-studio-elevated hover:text-slate-200'
                }`}
              >
                Alle Sets
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={tagFilter === tag}
                  onClick={() => setTagFilter(tag)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                    tagFilter === tag
                      ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/35'
                      : 'text-slate-400 hover:bg-studio-elevated hover:text-slate-200'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {/* Setlist progress */}
          <div className="pt-0.5">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {tagFilter === 'all' ? 'Fortschritt' : tagFilter}
              </span>
              <span className="font-mono font-medium tabular-nums text-emerald-300">
                {solidCount} / {filteredByTagAndQuery.length} sitzen
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Anteil der Songs mit Status Sitzt"
              className="h-1.5 w-full overflow-hidden rounded-full bg-studio-bg"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Song List */}
        <nav aria-label="Songs" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {filteredSongs.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <Music aria-hidden="true" className="mx-auto mb-2 h-6 w-6 text-slate-600" />
              <p className="text-xs text-slate-400">Keine passenden Songs gefunden.</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {filteredSongs.map((song) => {
                const isSelected = song.id === selectedSongId;
                const mastery = MASTERY_META[song.mastery];
                const patternCount = analyzeSongPatterns(song.sections).uniquePatternCount;
                const hasMedia =
                  Boolean(extractYouTubeVideoId(song.youtubeUrl)) ||
                  Boolean(extractSpotifyTrackId(song.spotifyUrl)) ||
                  audioSongIds.has(song.id);

                return (
                  <li key={song.id}>
                    <div
                      className={`group flex items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                        isSelected
                          ? 'border-sky-400/40 bg-sky-500/[0.09]'
                          : 'border-transparent hover:border-studio-border hover:bg-studio-elevated/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSong(song.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-[13px] font-medium ${
                              isSelected ? 'text-white' : 'text-slate-200 group-hover:text-white'
                            }`}
                          >
                            {song.title}
                          </span>
                          {hasMedia && (
                            <span
                              title="Audio verknüpft"
                              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400"
                            />
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-400">{song.artist}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums text-slate-400">
                          <span className="rounded bg-studio-bg px-1.5 py-0.5 text-slate-200">
                            {song.key}
                          </span>
                          {song.defaultCapo ? (
                            <span className="rounded bg-amber-500/10 px-1 py-0.5 text-amber-300">
                              C{song.defaultCapo}
                            </span>
                          ) : null}
                          <span>
                            {patternCount} {patternCount === 1 ? 'Muster' : 'Muster'}
                          </span>
                          {song.bpm ? <span>· {song.bpm} BPM</span> : null}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCycleMastery(song.id);
                        }}
                        aria-label={`Status für ${song.title} ändern (aktuell: ${mastery.label})`}
                        title="Klicken zum Wechseln: Neu → In Arbeit → Sitzt"
                        className={`mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${mastery.className}`}
                      >
                        {mastery.short}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        {/* Bottom actions */}
        <div className="space-y-1.5 border-t border-studio-border p-2.5">
          <button
            type="button"
            onClick={onNewSong}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Neuer Song / Import
          </button>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onOpenSync}
              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                syncState === 'synced'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                  : syncState === 'error'
                    ? 'border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20'
                    : 'border-studio-border bg-studio-bg text-slate-300 hover:border-studio-borderStrong hover:text-white'
              }`}
              title="Cloud Sync (GitHub Gist)"
            >
              <Cloud className="h-3 w-3 shrink-0" />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={onOpenJsonTransfer}
              className="flex items-center justify-center gap-1 rounded-md border border-studio-border bg-studio-bg px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-studio-borderStrong hover:text-white"
            >
              <Download className="h-3 w-3" />
              JSON
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="flex items-center justify-center gap-1 rounded-md border border-studio-border bg-studio-bg px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-studio-borderStrong hover:text-white"
            >
              <Keyboard className="h-3 w-3" />
              Keys
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
