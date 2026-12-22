import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X,
  Eye,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  ArrowRight,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { ChordDisplayMode, MasteryLevel, Song, SongSection } from '../../types/song';
import {
  computeEffectiveKeys,
  progressionToRoman,
  transposeProgression,
} from '../../lib/musicTheory';
import { SECTION_COLORS } from '../../lib/sectionColors';
import { ModalDialog } from '../ModalDialog';

interface WalkthroughQuizProps {
  open: boolean;
  song: Song;
  transpose: number;
  capo: number;
  displayMode: ChordDisplayMode;
  onClose: () => void;
  onUpdateMastery: (level: MasteryLevel) => void;
}

export function WalkthroughQuiz({
  open,
  song,
  transpose,
  capo,
  displayMode,
  onClose,
  onUpdateMastery,
}: WalkthroughQuizProps) {
  const [queue, setQueue] = useState<SongSection[]>(song.sections);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<Array<{ section: SongSection; knew: boolean }>>([]);

  useEffect(() => {
    if (open) {
      setQueue(song.sections);
      setIndex(0);
      setRevealed(false);
      setResults([]);
    }
  }, [open, song]);

  const finished = index >= queue.length && queue.length > 0;
  const current = !finished ? queue[index] : undefined;
  const nextSection = !finished ? queue[index + 1] : undefined;

  const shakySections = useMemo(
    () => results.filter((r) => !r.knew).map((r) => r.section),
    [results],
  );

  const solidCount = useMemo(
    () => results.filter((r) => r.knew).length,
    [results],
  );

  const handleGrade = useCallback(
    (knew: boolean) => {
      if (!current || !revealed) return;
      setResults((prev) => [...prev, { section: current, knew }]);
      setIndex((prev) => prev + 1);
      setRevealed(false);
    },
    [current, revealed],
  );

  useEffect(() => {
    if (!open) return;

    const handleKey = (e: KeyboardEvent) => {
      if (finished) return;
      if (e.key === ' ') {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        handleGrade(true);
      } else if (revealed && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        handleGrade(false);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, finished, revealed, handleGrade]);

  const handleRetryShaky = () => {
    setQueue(shakySections);
    setIndex(0);
    setRevealed(false);
    setResults([]);
  };

  const handleRestartAll = () => {
    setQueue(song.sections);
    setIndex(0);
    setRevealed(false);
    setResults([]);
  };

  const suggestedMastery: MasteryLevel =
    results.length > 0 && shakySections.length === 0
      ? 'solid'
      : shakySections.length <= Math.ceil(results.length * 0.4)
        ? 'learning'
        : 'new';

  const suggestedLabel =
    suggestedMastery === 'solid'
      ? 'Sitzt'
      : suggestedMastery === 'learning'
        ? 'In Arbeit'
        : 'Neu';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="walkthrough-title"
      panelClassName="w-[min(700px,calc(100vw-2rem))]"
    >
      <div className="overflow-hidden rounded-2xl border border-studio-borderStrong bg-studio-surface shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-studio-border px-5 py-3">
          <div>
            <h1 id="walkthrough-title" className="text-sm font-semibold text-white">
              Walkthrough-Quiz · {song.title}
            </h1>
            <p className="text-xs text-slate-400">
              {finished
                ? 'Auswertung abgeschlossen'
                : `Sektion ${index + 1} von ${queue.length}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Walkthrough schließen"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-studio-elevated hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress strip */}
        <div className="h-1 w-full bg-studio-bg">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-300"
            style={{
              width: `${queue.length > 0 ? Math.round((index / queue.length) * 100) : 0}%`,
            }}
          />
        </div>

        {!finished && current && (
          <WalkthroughActiveCard
            section={current}
            nextSection={nextSection}
            songKey={song.key}
            transpose={transpose}
            capo={capo}
            displayMode={displayMode}
            revealed={revealed}
            onReveal={() => setRevealed(true)}
            onGrade={handleGrade}
          />
        )}

        {finished && (
          <div className="space-y-5 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">
                  {solidCount} / {results.length} Sektionen saßen sofort
                </h2>
                <p className="text-xs text-slate-400">
                  {shakySections.length === 0
                    ? 'Stark! Der ganze Song ist sicher abrufbar.'
                    : `${shakySections.length} Sektion${shakySections.length === 1 ? '' : 'en'} solltest du noch einmal durchgehen.`}
                </p>
              </div>
            </div>

            {shakySections.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Wackelige Sektionen
                </p>
                <ul className="space-y-1.5">
                  {shakySections.map((sec) => {
                    const { shapeKey, shapeSemitones } = computeEffectiveKeys(
                      song.key,
                      transpose,
                      capo,
                      sec.modulationSemitones ?? 0,
                    );
                    return (
                      <li
                        key={sec.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-rose-100">{sec.label}</span>
                        <span className="chord-text font-mono text-slate-200">
                          {transposeProgression(sec.chords, shapeSemitones, shapeKey)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-studio-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {shakySections.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRetryShaky}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Nur wackelige wiederholen
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestartAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs font-medium text-slate-200 hover:border-studio-borderStrong hover:text-white"
                >
                  Komplett neu
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onUpdateMastery(suggestedMastery);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Status auf „{suggestedLabel}“ setzen
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}

interface ActiveCardProps {
  section: SongSection;
  nextSection?: SongSection;
  songKey: string;
  transpose: number;
  capo: number;
  displayMode: ChordDisplayMode;
  revealed: boolean;
  onReveal: () => void;
  onGrade: (knew: boolean) => void;
}

function WalkthroughActiveCard({
  section,
  nextSection,
  songKey,
  transpose,
  capo,
  displayMode,
  revealed,
  onReveal,
  onGrade,
}: ActiveCardProps) {
  const color = SECTION_COLORS[section.type];
  const mod = section.modulationSemitones ?? 0;
  const { shapeKey, shapeSemitones } = computeEffectiveKeys(songKey, transpose, capo, mod);
  const chords = transposeProgression(section.chords, shapeSemitones, shapeKey);
  const roman = section.roman || progressionToRoman(section.chords, songKey);

  return (
    <div className="space-y-5 p-6">
      <div className={`rounded-xl border border-studio-border border-l-4 ${color.accentBar} ${color.tintBg} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${color.badge}`}>
              {color.label}
            </span>
            <span className="font-mono text-xs text-slate-300">{section.bars}</span>
            {mod !== 0 && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
                <TrendingUp className="h-3 w-3" />
                {mod > 0 ? `+${mod} HT` : `${mod} HT`}
              </span>
            )}
            {section.isDeviation && (
              <span className="inline-flex items-center gap-1 rounded border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-200">
                Δ Abweichung
              </span>
            )}
          </div>

          {nextSection ? (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              Danach: <strong className="text-slate-200">{nextSection.label}</strong>
              <ArrowRight className="h-3 w-3" />
            </span>
          ) : (
            <span className="text-xs text-slate-500">Letzte Sektion</span>
          )}
        </div>

        <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">{section.label}</h2>

        <div className="mt-5 min-h-[84px] flex flex-col justify-center">
          {!revealed ? (
            <button
              type="button"
              onClick={onReveal}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-studio-borderStrong bg-studio-bg/60 py-6 text-sm font-semibold text-slate-200 transition-colors hover:border-amber-400/50 hover:text-white"
            >
              <Eye className="h-4 w-4 text-amber-300" />
              Lösung aufdecken (Leertaste)
            </button>
          ) : (
            <div className="space-y-2">
              {(displayMode === 'chords' || displayMode === 'dual') && (
                <p className="chord-text text-2xl font-bold text-white sm:text-3xl">{chords}</p>
              )}
              {(displayMode === 'roman' || displayMode === 'dual') && (
                <p className="chord-text font-mono text-base text-sky-300">{roman}</p>
              )}
              {section.note && (
                <p className="mt-2 rounded-lg border border-white/10 bg-studio-bg/60 px-3 py-2 text-xs text-slate-200">
                  {section.note}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Grading Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {revealed ? 'Wie sicher saß die Akkordfolge?' : 'Erst im Kopf abrufen oder spielen, dann prüfen.'}
        </p>

        {!revealed ? (
          <button
            type="button"
            onClick={onReveal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Aufdecken <kbd className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">Space</kbd>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onGrade(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              Unsicher <kbd className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">K</kbd>
            </button>
            <button
              type="button"
              onClick={() => onGrade(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saß sofort <kbd className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">J</kbd>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
