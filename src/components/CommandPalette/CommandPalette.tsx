import React, { useEffect, useMemo, useState } from 'react';
import { Search, Music, CornerDownLeft } from 'lucide-react';
import type { Song } from '../../types/song';
import { ModalDialog } from '../ModalDialog';
import { analyzeSongPatterns } from '../../lib/patternAnalyzer';

interface CommandPaletteProps {
  open: boolean;
  songs: Song[];
  selectedSongId: string;
  onClose: () => void;
  onSelectSong: (songId: string) => void;
}

export function CommandPalette({
  open,
  songs,
  selectedSongId,
  onClose,
  onSelectSong,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q) ||
        (s.tags ?? []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [songs, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (matches.length ? (prev + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        matches.length ? (prev - 1 + matches.length) % matches.length : 0,
      );
    } else if (e.key === 'Enter' && matches[activeIndex]) {
      e.preventDefault();
      onSelectSong(matches[activeIndex].id);
      onClose();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabel="Song-Schnellsuche"
      panelClassName="w-[min(560px,calc(100vw-2rem))]"
    >
      <div
        className="overflow-hidden rounded-2xl border border-studio-borderStrong bg-studio-surface shadow-2xl"
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-studio-border px-4 py-3">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
          <label htmlFor="cmd-search" className="sr-only">
            Song wechseln
          </label>
          <input
            id="cmd-search"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Song, Künstler, Tonart oder Setlist suchen…"
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="rounded border border-studio-border bg-studio-bg px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ESC
          </kbd>
        </div>

        <ul className="max-h-[340px] overflow-y-auto p-2" role="listbox" aria-label="Suchergebnisse">
          {matches.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-slate-400">
              <Music aria-hidden="true" className="mx-auto mb-1.5 h-5 w-5 text-slate-600" />
              Kein Song gefunden.
            </li>
          ) : (
            matches.map((song, idx) => {
              const isSelected = idx === activeIndex;
              const isCurrent = song.id === selectedSongId;
              const patternCount = analyzeSongPatterns(song.sections).uniquePatternCount;
              return (
                <li key={song.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onSelectSong(song.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-sky-500/15 text-white' : 'text-slate-200 hover:bg-studio-elevated'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{song.title}</span>
                        {isCurrent && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            Aktiv
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-400">
                        {song.artist} · {patternCount} Muster · {song.sections.length} Sektionen
                      </p>
                    </div>
                    <div className="ml-3 flex shrink-0 items-center gap-2">
                      <span className="rounded bg-studio-bg px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                        {song.key}
                      </span>
                      {isSelected && <CornerDownLeft className="h-3.5 w-3.5 text-sky-300" />}
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </ModalDialog>
  );
}
