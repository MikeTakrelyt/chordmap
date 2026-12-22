import { Play, Square, Minus, Plus } from 'lucide-react';

interface MetronomeControlProps {
  isPlaying: boolean;
  bpm: number;
  multiplier: 0.75 | 1;
  currentBeat: number;
  onTogglePlay: () => void;
  onChangeBpm: (bpm: number) => void;
  onToggleMultiplier: () => void;
  onTapTempo: () => void;
}

export function MetronomeControl({
  isPlaying,
  bpm,
  multiplier,
  currentBeat,
  onTogglePlay,
  onChangeBpm,
  onToggleMultiplier,
  onTapTempo,
}: MetronomeControlProps) {
  const effectiveBpm = Math.round(bpm * multiplier);

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-2 py-1"
      aria-label="Metronom"
    >
      <button
        type="button"
        onClick={onTogglePlay}
        aria-pressed={isPlaying}
        aria-label={isPlaying ? 'Metronom stoppen (Taste M)' : 'Metronom starten (Taste M)'}
        title="Metronom Start/Stop (M)"
        className={`flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors ${
          isPlaying
            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            : 'bg-studio-elevated text-slate-200 hover:bg-studio-hover'
        }`}
      >
        {isPlaying ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
        <span className="hidden sm:inline">Click</span>
      </button>

      {/* 4 Beat LEDs */}
      <div className="flex items-center gap-1 px-0.5" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => {
          const active = isPlaying && currentBeat === idx;
          const isAccent = idx === 0;
          return (
            <span
              key={idx}
              className={`h-2 w-2 rounded-full transition-transform duration-75 ${
                active
                  ? isAccent
                    ? 'scale-125 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                    : 'scale-110 bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]'
                  : isAccent
                    ? 'bg-amber-900/60'
                    : 'bg-slate-700/80'
              }`}
            />
          );
        })}
      </div>

      {/* BPM Stepper */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onChangeBpm(Math.max(30, bpm - 2))}
          aria-label="BPM verringern"
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-studio-elevated hover:text-white"
        >
          <Minus className="h-3 w-3" />
        </button>
        <span
          className="min-w-[54px] text-center font-mono text-[11px] font-semibold tabular-nums text-slate-100"
          title={multiplier < 1 ? `Basis: ${bpm} BPM (75% = ${effectiveBpm} BPM)` : `${bpm} BPM`}
        >
          {effectiveBpm} <span className="font-sans text-[10px] font-normal text-slate-400">BPM</span>
        </span>
        <button
          type="button"
          onClick={() => onChangeBpm(Math.min(240, bpm + 2))}
          aria-label="BPM erhöhen"
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-studio-elevated hover:text-white"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleMultiplier}
        aria-pressed={multiplier === 0.75}
        title="Übungstempo umschalten (75% / 100%)"
        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
          multiplier === 0.75
            ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
            : 'border-studio-border bg-studio-surface text-slate-400 hover:text-slate-200'
        }`}
      >
        {multiplier === 0.75 ? '75%' : '100%'}
      </button>

      <button
        type="button"
        onClick={onTapTempo}
        title="Mehrmals tippen für Tap-Tempo"
        className="rounded border border-studio-border bg-studio-surface px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-studio-borderStrong hover:text-white"
      >
        Tap
      </button>
    </div>
  );
}
