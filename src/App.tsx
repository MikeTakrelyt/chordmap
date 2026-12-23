import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Sparkles, Wand2, FileJson, Cloud } from 'lucide-react';
import type {
  AppSettings,
  AudioLoop,
  AudioSourceMode,
  ChordDisplayMode,
  MasteryLevel,
  PracticeMode,
  Song,
  SongSection,
} from './types/song';
import {
  clearSelectedSongId,
  deleteSongAudio,
  hasSongAudio,
  loadSelectedSongId,
  loadSettings,
  loadSongs,
  saveSelectedSongId,
  saveSettings,
  saveSongs,
} from './lib/storage';
import { analyzeSongPatterns } from './lib/patternAnalyzer';
import { MetronomeEngine, TapTempoTracker } from './lib/metronome';
import { extractSpotifyTrackId, extractYouTubeVideoId } from './lib/mediaLinks';
import { handleSpotifyCallbackIfPresent } from './lib/spotifyAuth';
import { decodeUgHashPayload } from './lib/ugBookmarklet';
import { parseUgOrTextImport, type ImportResult } from './lib/ugImporter';
import {
  clearGistConfig,
  connectAndSyncGist,
  loadDeletedSongIds,
  loadGistConfig,
  performSmartSync,
  pullOnlyFromGist,
  pushOnlyToGist,
  recordDeletedSongId,
  saveGistConfig,
  unmarkDeletedSongId,
  type GistSyncConfig,
  type SyncState,
} from './lib/gistSync';
import { Sidebar } from './components/Sidebar/Sidebar';
import { SongHeader } from './components/SongHeader/SongHeader';
import { SongDnaBar } from './components/SongDnaBar/SongDnaBar';
import { SectionGrid } from './components/SectionGrid/SectionGrid';
import { WalkthroughQuiz } from './components/PracticeMode/WalkthroughQuiz';
import { SongEditorModal, type EditorTab } from './components/Editor/SongEditorModal';
import { JsonTransferModal } from './components/Editor/JsonTransferModal';
import { CloudSyncModal } from './components/Sync/CloudSyncModal';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { ShortcutsModal } from './components/CommandPalette/ShortcutsModal';
import { ModalDialog } from './components/ModalDialog';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import type { LoopRequest } from './components/SongHeader/AudioLooperBar';

const DISPLAY_ORDER: ChordDisplayMode[] = ['chords', 'roman', 'dual'];
const MASTERY_CYCLE: Record<MasteryLevel, MasteryLevel> = {
  new: 'learning',
  learning: 'solid',
  solid: 'new',
};

export function App() {
  const [songs, setSongs] = useState<Song[]>(() => loadSongs());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [selectedSongId, setSelectedSongId] = useState<string>(() => {
    const loaded = loadSongs();
    const savedId = loadSelectedSongId();
    if (savedId && loaded.some((s) => s.id === savedId)) return savedId;
    return loaded[0]?.id ?? '';
  });

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) ?? songs[0],
    [songs, selectedSongId],
  );

  // Per-song practice state
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState<number>(() => selectedSong?.defaultCapo ?? 0);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('learn');
  const [uniqueOnly, setUniqueOnly] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [hoveredPatternId, setHoveredPatternId] = useState<string | null>(null);
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [editorInitialTab, setEditorInitialTab] = useState<EditorTab>('builder');
  const [prefilledImport, setPrefilledImport] = useState<ImportResult | null>(null);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // GitHub Gist Cloud Sync state
  const [gistConfig, setGistConfig] = useState<GistSyncConfig | null>(() => loadGistConfig());
  const [syncState, setSyncState] = useState<SyncState>(() =>
    loadGistConfig() ? 'idle' : 'disconnected',
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);
  const songsRef = useRef<Song[]>(songs);
  songsRef.current = songs;
  const isApplyingRemoteSyncRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const hasMountedSongsRef = useRef(false);

  // Audio / MP3 tracking
  const [audioSongIds, setAudioSongIds] = useState<Set<string>>(() => new Set());
  const [loopRequest, setLoopRequest] = useState<LoopRequest | null>(null);
  const [spotifyAuthError, setSpotifyAuthError] = useState<string | null>(null);

  // Handle Spotify OAuth PKCE redirect callback once on mount
  useEffect(() => {
    void handleSpotifyCallbackIfPresent().then((result) => {
      if (!result.handled) return;
      setSettings((prev) => ({
        ...prev,
        audioBarOpen: true,
        audioSource: 'spotify',
      }));
      if (result.error) {
        setSpotifyAuthError(result.error);
      }
    });
  }, []);

  // Metronome state
  const [metronomePlaying, setMetronomePlaying] = useState(false);
  const [metronomeBpm, setMetronomeBpm] = useState<number>(selectedSong?.bpm ?? 100);
  const [metronomeMultiplier, setMetronomeMultiplier] = useState<0.75 | 1>(1);
  const [currentBeat, setCurrentBeat] = useState(-1);
  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const tapTrackerRef = useRef(new TapTempoTracker());

  // Initialize Web Audio metronome engine once
  useEffect(() => {
    const engine = new MetronomeEngine((beat) => {
      setCurrentBeat(beat);
    });
    metronomeRef.current = engine;
    return () => {
      engine.dispose();
      metronomeRef.current = null;
    };
  }, []);

  // Sync metronome parameters when BPM / multiplier changes
  useEffect(() => {
    metronomeRef.current?.setBpm(metronomeBpm);
  }, [metronomeBpm]);

  useEffect(() => {
    metronomeRef.current?.setMultiplier(metronomeMultiplier);
  }, [metronomeMultiplier]);

  // Persist songs & settings
  useEffect(() => {
    saveSongs(songs);
  }, [songs]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (selectedSong) {
      saveSelectedSongId(selectedSong.id);
      document.title = `${selectedSong.title} | ChordMap`;
    } else {
      document.title = 'ChordMap';
    }
  }, [selectedSong]);

  // Reset transpose, capo, BPM, and reveal state when switching songs
  useEffect(() => {
    if (!selectedSong) return;
    setTranspose(0);
    setCapo(selectedSong.defaultCapo ?? 0);
    setMetronomeBpm(selectedSong.bpm ?? 100);
    setRevealedIds(new Set());
    setHoveredPatternId(null);
    setFocusedSectionId(null);
    setLoopRequest(null);
  }, [selectedSong?.id]);

  // Listen for Ultimate Guitar bookmarklet imports via #ug-import=<base64url>
  useEffect(() => {
    const consumeUgHash = () => {
      const jsonStr = decodeUgHashPayload(window.location.hash);
      if (!jsonStr) return;

      const url = new URL(window.location.href);
      url.hash = '';
      window.history.replaceState({}, document.title, url.pathname + url.search);

      const imported = parseUgOrTextImport(jsonStr);
      if (imported.sections.length > 0) {
        setEditingSong(null);
        setPrefilledImport(imported);
        setEditorInitialTab('builder');
        setEditorOpen(true);
      }
    };

    consumeUgHash();
    window.addEventListener('hashchange', consumeUgHash);
    return () => window.removeEventListener('hashchange', consumeUgHash);
  }, []);

  // Check IndexedDB presence for MP3 badge indicators
  useEffect(() => {
    let active = true;
    void Promise.all(
      songs.map(async (s) => ((await hasSongAudio(s.id)) ? s.id : null)),
    ).then((ids) => {
      if (!active) return;
      setAudioSongIds(new Set(ids.filter((id): id is string => id !== null)));
    });
    return () => {
      active = false;
    };
  }, [songs.length]);

  const analysis = useMemo(
    () => analyzeSongPatterns(selectedSong?.sections ?? []),
    [selectedSong?.sections],
  );

  const allRevealed = useMemo(() => {
    if (!selectedSong || selectedSong.sections.length === 0) return false;
    return selectedSong.sections.every((s) => revealedIds.has(s.id));
  }, [selectedSong, revealedIds]);

  const hasMp3ForActive = selectedSong ? audioSongIds.has(selectedSong.id) : false;
  const hasAnyAudioForActive = Boolean(
    selectedSong &&
      (extractYouTubeVideoId(selectedSong.youtubeUrl) ||
        extractSpotifyTrackId(selectedSong.spotifyUrl) ||
        hasMp3ForActive),
  );

  const handleSelectSong = useCallback((id: string) => {
    setSelectedSongId(id);
    if (window.innerWidth < 1024) {
      setSettings((prev) => ({ ...prev, sidebarOpen: false }));
    }
  }, []);

  const handleToggleRevealSection = useCallback((sectionId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);

  const handleToggleRevealAll = useCallback(() => {
    if (!selectedSong) return;
    setRevealedIds((prev) => {
      const everyoneRevealed = selectedSong.sections.every((s) => prev.has(s.id));
      if (everyoneRevealed) return new Set();
      return new Set(selectedSong.sections.map((s) => s.id));
    });
  }, [selectedSong]);

  const handleSetPracticeMode = useCallback((mode: PracticeMode) => {
    setPracticeMode(mode);
    if (mode === 'anchor' || mode === 'blind') {
      setRevealedIds(new Set());
    }
  }, []);

  const handleCycleDisplayMode = useCallback(() => {
    setSettings((prev) => {
      const idx = DISPLAY_ORDER.indexOf(prev.displayMode);
      const next = DISPLAY_ORDER[(idx + 1) % DISPLAY_ORDER.length];
      return { ...prev, displayMode: next };
    });
  }, []);

  const handleToggleMetronome = useCallback(() => {
    const engine = metronomeRef.current;
    if (!engine) return;
    setMetronomePlaying((prev) => {
      if (prev) {
        engine.stop();
        return false;
      }
      engine.setBpm(metronomeBpm);
      engine.setMultiplier(metronomeMultiplier);
      engine.start();
      return true;
    });
  }, [metronomeBpm, metronomeMultiplier]);

  const handleTapTempo = useCallback(() => {
    const detected = tapTrackerRef.current.tap();
    if (detected !== null) {
      setMetronomeBpm(detected);
    }
  }, []);

  const applyRemoteSyncResult = useCallback((nextSongs: Song[]) => {
    isApplyingRemoteSyncRef.current = true;
    setSongs(nextSongs);
    setSelectedSongId((curr) => {
      if (curr && nextSongs.some((s) => s.id === curr)) return curr;
      return nextSongs[0]?.id ?? '';
    });
    window.setTimeout(() => {
      isApplyingRemoteSyncRef.current = false;
    }, 0);
  }, []);

  const runSmartSyncInternal = useCallback(
    async (cfg: GistSyncConfig) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncState('syncing');
      setSyncError(null);
      try {
        const res = await performSmartSync(cfg, songsRef.current, loadDeletedSongIds());
        setGistConfig(res.config);
        applyRemoteSyncResult(res.songs);
        setSyncSummary(res.summary);
        setSyncState('synced');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Synchronisation fehlgeschlagen.';
        setSyncError(msg);
        setSyncState('error');
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [applyRemoteSyncResult],
  );

  // Auto-sync once on startup when connected & autoSync enabled
  useEffect(() => {
    const initialCfg = loadGistConfig();
    if (initialCfg?.token && initialCfg.autoSync) {
      void runSmartSyncInternal(initialCfg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-sync after local song changes
  useEffect(() => {
    if (!hasMountedSongsRef.current) {
      hasMountedSongsRef.current = true;
      return;
    }
    if (isApplyingRemoteSyncRef.current) return;
    if (!gistConfig?.token || !gistConfig.autoSync) return;

    const timer = window.setTimeout(() => {
      void runSmartSyncInternal(gistConfig);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [songs, gistConfig, runSmartSyncInternal]);

  const handleConnectGist = useCallback(
    async (token: string, explicitGistId?: string) => {
      setSyncState('syncing');
      setSyncError(null);
      setSyncSummary(null);
      try {
        const res = await connectAndSyncGist(
          token,
          songsRef.current,
          loadDeletedSongIds(),
          explicitGistId,
        );
        setGistConfig(res.config);
        applyRemoteSyncResult(res.songs);
        setSyncSummary(res.summary);
        setSyncState('synced');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verbindung fehlgeschlagen.';
        setSyncError(msg);
        setSyncState('error');
        throw err;
      }
    },
    [applyRemoteSyncResult],
  );

  const handlePullFromGist = useCallback(async () => {
    if (!gistConfig) return;
    setSyncState('syncing');
    setSyncError(null);
    try {
      const res = await pullOnlyFromGist(gistConfig);
      setGistConfig(res.config);
      applyRemoteSyncResult(res.songs);
      setSyncSummary(res.summary);
      setSyncState('synced');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Laden fehlgeschlagen.');
      setSyncState('error');
    }
  }, [gistConfig, applyRemoteSyncResult]);

  const handlePushToGist = useCallback(async () => {
    if (!gistConfig) return;
    setSyncState('syncing');
    setSyncError(null);
    try {
      const res = await pushOnlyToGist(gistConfig, songsRef.current, loadDeletedSongIds());
      setGistConfig(res.config);
      setSyncSummary(res.summary);
      setSyncState('synced');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Hochladen fehlgeschlagen.');
      setSyncState('error');
    }
  }, [gistConfig]);

  const handleToggleAutoSync = useCallback((enabled: boolean) => {
    setGistConfig((prev) => {
      if (!prev) return prev;
      const next = { ...prev, autoSync: enabled };
      saveGistConfig(next);
      return next;
    });
  }, []);

  const handleDisconnectGist = useCallback(() => {
    clearGistConfig();
    setGistConfig(null);
    setSyncState('disconnected');
    setSyncError(null);
    setSyncSummary(null);
  }, []);

  const handleCycleMastery = useCallback((songId: string) => {
    const now = new Date().toISOString();
    setSongs((prev) =>
      prev.map((s) =>
        s.id === songId
          ? {
              ...s,
              mastery: MASTERY_CYCLE[s.mastery],
              lastPracticedAt: now,
              updatedAt: now,
            }
          : s,
      ),
    );
  }, []);

  const handleUpdateMastery = useCallback(
    (level: MasteryLevel) => {
      if (!selectedSong) return;
      const now = new Date().toISOString();
      setSongs((prev) =>
        prev.map((s) =>
          s.id === selectedSong.id
            ? { ...s, mastery: level, lastPracticedAt: now, updatedAt: now }
            : s,
        ),
      );
    },
    [selectedSong],
  );

  const handleSaveSong = useCallback((saved: Song) => {
    const stamped: Song = { ...saved, updatedAt: new Date().toISOString() };
    unmarkDeletedSongId(stamped.id);
    setSongs((prev) => {
      const exists = prev.some((s) => s.id === stamped.id);
      if (exists) {
        return prev.map((s) => (s.id === stamped.id ? stamped : s));
      }
      return [stamped, ...prev];
    });
    setSelectedSongId(stamped.id);
  }, []);

  const handleDeleteConfirmed = useCallback(() => {
    if (!selectedSong) return;
    const removedId = selectedSong.id;
    recordDeletedSongId(removedId);
    void deleteSongAudio(removedId);
    setSongs((prev) => {
      const next = prev.filter((s) => s.id !== removedId);
      if (next.length > 0 && selectedSongId === removedId) {
        setSelectedSongId(next[0].id);
      } else if (next.length === 0) {
        setSelectedSongId('');
        clearSelectedSongId();
      }
      return next;
    });
    setDeleteConfirmOpen(false);
  }, [selectedSong, selectedSongId]);

  const handleImportSongs = useCallback((imported: Song[], mode: 'merge' | 'replace') => {
    const now = new Date().toISOString();
    const stampedList = imported.map((s) => {
      unmarkDeletedSongId(s.id);
      return { ...s, updatedAt: s.updatedAt ?? now };
    });

    if (mode === 'replace') {
      setSongs(stampedList);
      if (stampedList[0]) setSelectedSongId(stampedList[0].id);
      return;
    }

    setSongs((prev) => {
      const byId = new Map(prev.map((s) => [s.id, s]));
      for (const s of stampedList) {
        byId.set(s.id, s);
      }
      return Array.from(byId.values());
    });
    if (stampedList[0]) setSelectedSongId(stampedList[0].id);
  }, []);

  const handleUpdateSongMedia = useCallback(
    (patch: { youtubeUrl?: string; spotifyUrl?: string }) => {
      if (!selectedSong) return;
      const now = new Date().toISOString();
      setSongs((prev) =>
        prev.map((s) => (s.id === selectedSong.id ? { ...s, ...patch, updatedAt: now } : s)),
      );
    },
    [selectedSong],
  );

  const handleSaveSectionLoop = useCallback(
    (sectionId: string, loop: AudioLoop) => {
      if (!selectedSong) return;
      const now = new Date().toISOString();
      setSongs((prev) =>
        prev.map((s) =>
          s.id === selectedSong.id
            ? {
                ...s,
                updatedAt: now,
                sections: s.sections.map((sec) =>
                  sec.id === sectionId ? { ...sec, audioLoop: loop } : sec,
                ),
              }
            : s,
        ),
      );
    },
    [selectedSong],
  );

  const handleMp3StatusChange = useCallback((songId: string, present: boolean) => {
    setAudioSongIds((prev) => {
      const next = new Set(prev);
      if (present) next.add(songId);
      else next.delete(songId);
      return next;
    });
  }, []);

  const handlePlaySectionLoop = useCallback((section: SongSection) => {
    if (!section.audioLoop) return;
    setSettings((prev) => ({ ...prev, audioBarOpen: true }));
    setLoopRequest({
      sectionId: section.id,
      startSec: section.audioLoop.startSec,
      endSec: section.audioLoop.endSec,
      nonce: Date.now(),
    });
  }, []);

  const handleFocusSectionFromDna = useCallback(
    (section: SongSection) => {
      setFocusedSectionId(section.id);
      const targetId = uniqueOnly
        ? analysis.sectionToPattern[section.id]?.sectionIds[0] ?? section.id
        : section.id;
      const el = document.getElementById(`section-card-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      window.setTimeout(() => {
        setFocusedSectionId((curr) => (curr === section.id ? null : curr));
      }, 1500);
    },
    [uniqueOnly, analysis.sectionToPattern],
  );

  const anyModalOpen =
    editorOpen ||
    jsonModalOpen ||
    syncModalOpen ||
    commandOpen ||
    shortcutsOpen ||
    deleteConfirmOpen ||
    practiceMode === 'walkthrough';

  useKeyboardShortcuts({
    disabled: anyModalOpen,
    onSetPracticeMode: handleSetPracticeMode,
    onCycleDisplayMode: handleCycleDisplayMode,
    onSpaceAction: () => {
      if (practiceMode === 'anchor' || practiceMode === 'blind') {
        handleToggleRevealAll();
      }
    },
    onToggleMetronome: handleToggleMetronome,
    onTransposeStep: (delta) =>
      setTranspose((prev) => Math.max(-6, Math.min(6, prev + delta))),
    onOpenCommandPalette: () => setCommandOpen(true),
    onOpenShortcuts: () => setShortcutsOpen(true),
  });

  const openNewSongModal = useCallback((tab: EditorTab) => {
    setEditingSong(null);
    setPrefilledImport(null);
    setEditorInitialTab(tab);
    setEditorOpen(true);
  }, []);

  if (!selectedSong) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-studio-bg p-6 text-center">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mb-4 h-14 w-14 rounded-2xl shadow-lg" />
        <h1 className="text-2xl font-bold tracking-tight text-white">Willkommen bei ChordMap</h1>
        <p className="mt-1.5 max-w-md text-sm text-slate-400">
          Deine Bibliothek ist leer. Starte direkt mit deinem ersten eigenen Song — manuell, per Ultimate-Guitar-Bookmarklet, Datei oder KI.
        </p>

        <div className="mt-6 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => openNewSongModal('builder')}
            className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-left transition-colors hover:border-amber-400/60 hover:bg-amber-500/15"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Neuen Song anlegen</div>
              <p className="mt-0.5 text-xs text-slate-300">
                Akkorde &amp; Sektionen im visuellen Builder erfassen.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openNewSongModal('import')}
            className="flex items-start gap-3 rounded-xl border border-sky-500/35 bg-sky-500/10 p-4 text-left transition-colors hover:border-sky-400/60 hover:bg-sky-500/15"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Text / ChordPro / UG</div>
              <p className="mt-0.5 text-xs text-slate-300">
                Tabs einfügen, Datei ablegen oder UG-Bookmarklet einrichten.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openNewSongModal('ai')}
            className="flex items-start gap-3 rounded-xl border border-violet-500/35 bg-violet-500/10 p-4 text-left transition-colors hover:border-violet-400/60 hover:bg-violet-500/15"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">KI-Assistent (Gemini)</div>
              <p className="mt-0.5 text-xs text-slate-300">
                Aus Tabs, PDF/Screenshot oder Songname strukturieren.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setJsonModalOpen(true)}
            className="flex items-start gap-3 rounded-xl border border-studio-borderStrong bg-studio-surface p-4 text-left transition-colors hover:border-slate-500 hover:bg-studio-elevated"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-studio-bg text-slate-300">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">JSON importieren</div>
              <p className="mt-0.5 text-xs text-slate-400">
                Gesicherte ChordMap-Datei oder Song-Sammlung laden.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSyncError(null);
              setSyncModalOpen(true);
            }}
            className="flex items-start gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-left transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/15 sm:col-span-2"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">
                Songs vom PC laden (Cloud Sync · GitHub Gist)
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Verbinde dein privates GitHub Gist einmalig per Token – danach sind alle Songs auf PC, iPad und Smartphone synchron.
              </p>
            </div>
          </button>
        </div>

        <SongEditorModal
          open={editorOpen}
          initialSong={editingSong}
          initialTab={editorInitialTab}
          prefilledImport={prefilledImport}
          onClose={() => {
            setEditorOpen(false);
            setPrefilledImport(null);
          }}
          onSave={handleSaveSong}
        />

        <JsonTransferModal
          open={jsonModalOpen}
          songs={songs}
          onClose={() => setJsonModalOpen(false)}
          onImportSongs={handleImportSongs}
        />

        <CloudSyncModal
          open={syncModalOpen}
          config={gistConfig}
          syncState={syncState}
          lastError={syncError}
          lastSummary={syncSummary}
          onClose={() => setSyncModalOpen(false)}
          onConnect={handleConnectGist}
          onSyncNow={() => (gistConfig ? runSmartSyncInternal(gistConfig) : Promise.resolve())}
          onPullOnly={handlePullFromGist}
          onPushOnly={handlePushToGist}
          onToggleAutoSync={handleToggleAutoSync}
          onDisconnect={handleDisconnectGist}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-studio-bg text-slate-100">
      <Sidebar
        songs={songs}
        selectedSongId={selectedSong.id}
        open={settings.sidebarOpen}
        audioSongIds={audioSongIds}
        syncState={syncState}
        onCloseMobile={() => setSettings((prev) => ({ ...prev, sidebarOpen: false }))}
        onSelectSong={handleSelectSong}
        onCycleMastery={handleCycleMastery}
        onNewSong={() => openNewSongModal('builder')}
        onOpenSync={() => {
          setSyncError(null);
          setSyncModalOpen(true);
        }}
        onOpenJsonTransfer={() => setJsonModalOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <SongHeader
          song={selectedSong}
          analysis={analysis}
          sidebarOpen={settings.sidebarOpen}
          transpose={transpose}
          capo={capo}
          practiceMode={practiceMode}
          displayMode={settings.displayMode}
          density={settings.density}
          uniqueOnly={uniqueOnly}
          allRevealed={allRevealed}
          audioBarOpen={settings.audioBarOpen}
          audioSource={settings.audioSource}
          hasMp3={hasMp3ForActive}
          syncState={syncState}
          loopRequest={loopRequest}
          spotifyAuthError={spotifyAuthError}
          onClearSpotifyAuthError={() => setSpotifyAuthError(null)}
          metronomePlaying={metronomePlaying}
          metronomeBpm={metronomeBpm}
          metronomeMultiplier={metronomeMultiplier}
          currentBeat={currentBeat}
          onOpenSidebar={() => setSettings((prev) => ({ ...prev, sidebarOpen: true }))}
          onOpenSync={() => {
            setSyncError(null);
            setSyncModalOpen(true);
          }}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onEditSong={() => {
            setEditingSong(selectedSong);
            setPrefilledImport(null);
            setEditorInitialTab('builder');
            setEditorOpen(true);
          }}
          onDeleteSong={() => setDeleteConfirmOpen(true)}
          onChangePracticeMode={handleSetPracticeMode}
          onToggleRevealAll={handleToggleRevealAll}
          onChangeDisplayMode={(mode) =>
            setSettings((prev) => ({ ...prev, displayMode: mode }))
          }
          onToggleUniqueOnly={() => setUniqueOnly((v) => !v)}
          onToggleDensity={() =>
            setSettings((prev) => ({
              ...prev,
              density: prev.density === 'compact' ? 'standard' : 'compact',
            }))
          }
          onChangeTranspose={(delta) =>
            setTranspose((prev) => Math.max(-6, Math.min(6, prev + delta)))
          }
          onChangeCapo={(delta) =>
            setCapo((prev) => Math.max(0, Math.min(9, prev + delta)))
          }
          onResetKey={() => {
            setTranspose(0);
            setCapo(selectedSong.defaultCapo ?? 0);
          }}
          onToggleAudioBar={() =>
            setSettings((prev) => ({ ...prev, audioBarOpen: !prev.audioBarOpen }))
          }
          onChangeAudioSource={(audioSource: AudioSourceMode) =>
            setSettings((prev) => ({ ...prev, audioSource }))
          }
          onUpdateSongMedia={handleUpdateSongMedia}
          onSaveSectionLoop={handleSaveSectionLoop}
          onMp3StatusChange={handleMp3StatusChange}
          onToggleMetronome={handleToggleMetronome}
          onChangeBpm={setMetronomeBpm}
          onToggleMetronomeMultiplier={() =>
            setMetronomeMultiplier((prev) => (prev === 1 ? 0.75 : 1))
          }
          onTapTempo={handleTapTempo}
        />

        <SongDnaBar
          sections={selectedSong.sections}
          analysis={analysis}
          hoveredPatternId={hoveredPatternId}
          activeSectionId={focusedSectionId}
          hasAnyAudio={hasAnyAudioForActive}
          onHoverPattern={setHoveredPatternId}
          onSelectSection={handleFocusSectionFromDna}
        />

        <main
          className={`flex-1 ${
            settings.density === 'compact' ? 'p-2.5 lg:p-3' : 'p-3.5 lg:p-5'
          }`}
        >
          <SectionGrid
            sections={selectedSong.sections}
            songKey={selectedSong.key}
            transpose={transpose}
            capo={capo}
            analysis={analysis}
            practiceMode={practiceMode}
            displayMode={settings.displayMode}
            density={settings.density}
            uniqueOnly={uniqueOnly}
            revealedIds={revealedIds}
            hoveredPatternId={hoveredPatternId}
            focusedSectionId={focusedSectionId}
            hasAnyAudio={hasAnyAudioForActive}
            onToggleReveal={handleToggleRevealSection}
            onHoverPattern={setHoveredPatternId}
            onPlaySectionLoop={handlePlaySectionLoop}
          />
        </main>
      </div>

      {/* Walkthrough Quiz Overlay */}
      <WalkthroughQuiz
        open={practiceMode === 'walkthrough'}
        song={selectedSong}
        transpose={transpose}
        capo={capo}
        displayMode={settings.displayMode}
        onClose={() => setPracticeMode('learn')}
        onUpdateMastery={handleUpdateMastery}
      />

      {/* Song Editor & Smart-Importer */}
      <SongEditorModal
        open={editorOpen}
        initialSong={editingSong}
        initialTab={editorInitialTab}
        prefilledImport={prefilledImport}
        onClose={() => {
          setEditorOpen(false);
          setPrefilledImport(null);
        }}
        onSave={handleSaveSong}
      />

      {/* JSON Import/Export */}
      <JsonTransferModal
        open={jsonModalOpen}
        songs={songs}
        selectedSong={selectedSong}
        onClose={() => setJsonModalOpen(false)}
        onImportSongs={handleImportSongs}
      />

      {/* GitHub Gist Cloud Sync */}
      <CloudSyncModal
        open={syncModalOpen}
        config={gistConfig}
        syncState={syncState}
        lastError={syncError}
        lastSummary={syncSummary}
        onClose={() => setSyncModalOpen(false)}
        onConnect={handleConnectGist}
        onSyncNow={() => (gistConfig ? runSmartSyncInternal(gistConfig) : Promise.resolve())}
        onPullOnly={handlePullFromGist}
        onPushOnly={handlePushToGist}
        onToggleAutoSync={handleToggleAutoSync}
        onDisconnect={handleDisconnectGist}
      />

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        songs={songs}
        selectedSongId={selectedSong.id}
        onClose={() => setCommandOpen(false)}
        onSelectSong={handleSelectSong}
      />

      {/* Keyboard Shortcuts (?) */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Delete Confirmation Dialog */}
      <ModalDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        ariaLabelledBy="delete-song-title"
        panelClassName="w-[min(420px,calc(100vw-2rem))]"
      >
        <div className="rounded-2xl border border-studio-borderStrong bg-studio-surface p-5 shadow-2xl">
          <h1 id="delete-song-title" className="text-base font-semibold text-white">
            Song löschen?
          </h1>
          <p className="mt-2 text-xs text-slate-400">
            Möchtest du <strong className="text-slate-200">{selectedSong.title}</strong> wirklich dauerhaft aus deiner lokalen Bibliothek entfernen?
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setDeleteConfirmOpen(false)}
              className="rounded-lg border border-studio-border bg-studio-bg px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={handleDeleteConfirmed}
              className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
            >
              Endgültig löschen
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
export default App;
