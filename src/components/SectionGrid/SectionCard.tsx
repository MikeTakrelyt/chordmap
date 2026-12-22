import React from 'react';
import { Eye, EyeOff, Play, AlertTriangle, TrendingUp } from 'lucide-react';
import type {
  CardDensity,
  ChordDisplayMode,
  PracticeMode,
  SongSection,
} from '../../types/song';
import type { PatternGroup } from '../../lib/patternAnalyzer';
import {
  computeEffectiveKeys,
  progressionToRoman,
  splitAnchorProgression,
  transposeProgression,
} from '../../lib/musicTheory';
import { SECTION_COLORS, getPatternBadgeClass } from '../../lib/sectionColors';
import { formatSeconds } from '../../lib/mediaLinks';

interface SectionCardProps {
  section: SongSection;
  songKey: string;
  transpose: number;
  capo: number;
  pattern: PatternGroup;
  practiceMode: PracticeMode;
  displayMode: ChordDisplayMode;
  density: CardDensity;
  isRevealed: boolean;
  isPatternHighlighted: boolean;
  isPatternDimmed: boolean;
  isFocused: boolean;
  isUniqueView: boolean;
  hasAnyAudio: boolean;
  onToggleReveal: () => void;
  onHoverPattern: (patternId: string | null) => void;
  onPlaySectionLoop: (section: SongSection) => void;
}

export function SectionCard({
  section,
  songKey,
  transpose,
  capo,
  pattern,
  practiceMode,
  displayMode,
  density,
  isRevealed,
  isPatternHighlighted,
  isPatternDimmed,
  isFocused,
  isUniqueView,
  hasAnyAudio,
  onToggleReveal,
  onHoverPattern,
  onPlaySectionLoop,
}: SectionCardProps) {
  const color = SECTION_COLORS[section.type];
  const mod = section.modulationSemitones ?? 0;

  // Calculate sounding & gripped keys including section modulation
  const { soundingKey, shapeKey, shapeSemitones } = computeEffectiveKeys(
    songKey,
    transpose,
    capo,
    mod,
  );

  const displayedChords = transposeProgression(section.chords, shapeSemitones, shapeKey);
  const romanText = section.roman || progressionToRoman(section.chords, songKey);
  const { firstChord, rest } = splitAnchorProgression(displayedChords);
  const { firstChord: firstRoman, rest: restRoman } = splitAnchorProgression(romanText);

  const isMaskingMode = practiceMode === 'anchor' || practiceMode === 'blind';
  const showAll = !isMaskingMode || isRevealed;
  const isAnchorMasked = practiceMode === 'anchor' && !isRevealed;
  const isBlindMasked = practiceMode === 'blind' && !isRevealed;

  const isCompact = density === 'compact';

  const handleCardKeyDown = (e: React.KeyboardEvent) => {
    if (!isMaskingMode) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggleReveal();
    }
  };

  return (
    <article
      id={`section-card-${section.id}`}
      onMouseEnter={() => onHoverPattern(pattern.id)}
      onMouseLeave={() => onHoverPattern(null)}
      onClick={() => {
        if (isMaskingMode) onToggleReveal();
      }}
      onKeyDown={handleCardKeyDown}
      tabIndex={isMaskingMode ? 0 : undefined}
      role={isMaskingMode ? 'button' : undefined}
      aria-pressed={isMaskingMode ? isRevealed : undefined}
      aria-label={
        isMaskingMode
          ? `${section.label} – ${isRevealed ? 'aufgedeckt, klicken zum Verdecken' : 'verdeckt, klicken zum Aufdecken'}`
          : undefined
      }
      className={`group relative flex h-full flex-col rounded-xl border border-l-4 transition-all duration-150 ${
        color.accentBar
      } ${color.tintBg} ${
        isCompact ? 'p-2.5 lg:p-3' : 'p-3.5 lg:p-4'
      } ${
        isFocused
          ? 'border-sky-400/80 ring-2 ring-sky-400/50'
          : isPatternHighlighted
            ? 'border-studio-borderStrong ring-1 ring-amber-400/50 bg-studio-elevated/90'
            : 'border-studio-border'
      } ${
        isPatternDimmed ? 'opacity-45' : 'opacity-100'
      } ${
        isMaskingMode ? 'cursor-pointer hover:border-studio-borderStrong' : ''
      }`}
    >
      {/* Card Header */}
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2
              className={`truncate font-semibold tracking-tight text-slate-100 ${
                isCompact ? 'text-[13px]' : 'text-[15px]'
              }`}
            >
              {section.label}
            </h2>
            {mod !== 0 && (
              <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                <TrendingUp className="h-2.5 w-2.5" />
                {mod > 0 ? `+${mod} HT` : `${mod} HT`}
              </span>
            )}
            {section.isDeviation && (
              <span
                className="inline-flex items-center gap-0.5 rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200"
                title="Abweichung vom Standard-Muster"
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                Δ
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span className={`rounded border px-1.5 py-[1px] text-[10px] font-medium ${color.badge}`}>
              {color.label}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-300">{section.bars}</span>
            {mod !== 0 && (
              <span className="font-mono text-[10px] text-amber-300/90">
                → {capo > 0 ? `Greife ${shapeKey} (Klingt ${soundingKey})` : soundingKey}
              </span>
            )}
          </div>
        </div>

        {/* Right badges: Pattern + Reveal indicator + Loop */}
        <div className="flex shrink-0 items-center gap-1">
          {section.audioLoop && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlaySectionLoop(section);
              }}
              aria-label={`Loop für ${section.label} abspielen (${formatSeconds(section.audioLoop.startSec)} bis ${formatSeconds(section.audioLoop.endSec)})`}
              title={
                hasAnyAudio
                  ? `Loop: ${formatSeconds(section.audioLoop.startSec)}–${formatSeconds(section.audioLoop.endSec)}`
                  : `Gespeicherter Loop: ${formatSeconds(section.audioLoop.startSec)}–${formatSeconds(section.audioLoop.endSec)} (Audio-Leiste öffnen)`
              }
              className="flex items-center gap-0.5 rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-200 transition-colors hover:bg-sky-500/25"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span className={isCompact ? 'hidden sm:inline' : ''}>Loop</span>
            </button>
          )}
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${getPatternBadgeClass(
              pattern.colorIndex,
            )}`}
            title={`${pattern.label} · ${pattern.count}× im Song`}
          >
            {pattern.id}
            {pattern.count > 1 ? `×${pattern.count}` : ''}
          </span>
          {isMaskingMode && (
            <span
              className="flex h-5 w-5 items-center justify-center rounded text-slate-400"
              aria-hidden="true"
            >
              {isRevealed ? <Eye className="h-3.5 w-3.5 text-emerald-300" /> : <EyeOff className="h-3.5 w-3.5" />}
            </span>
          )}
        </div>
      </div>

      {/* Chord / Roman Content */}
      <div className={`flex flex-1 flex-col justify-center ${isCompact ? 'py-1' : 'py-2'}`}>
        {(displayMode === 'chords' || displayMode === 'dual') && (
          <div
            className={`chord-text font-semibold leading-snug text-white ${
              isCompact ? 'text-[16px] lg:text-[17px]' : 'text-[20px] lg:text-[22px]'
            }`}
          >
            {showAll && displayedChords}
            {isAnchorMasked && (
              <>
                <span className="text-amber-200">{firstChord}</span>
                {rest && <span className="cm-blur-mask ml-1 inline">{rest}</span>}
              </>
            )}
            {isBlindMasked && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-studio-borderStrong bg-studio-bg/60 px-2.5 py-1 text-xs font-medium text-slate-400">
                <Eye className="h-3.5 w-3.5" />
                Tippen zum Aufdecken
              </span>
            )}
          </div>
        )}

        {(displayMode === 'roman' || displayMode === 'dual') && !isBlindMasked && (
          <div
            className={`chord-text font-mono leading-snug ${
              displayMode === 'roman'
                ? isCompact
                  ? 'text-[15px] font-semibold text-sky-200'
                  : 'text-[19px] font-semibold text-sky-200'
                : isCompact
                  ? 'mt-1 text-[12px] text-sky-300/90'
                  : 'mt-1.5 text-[13px] text-sky-300/90'
            }`}
          >
            {showAll && romanText}
            {isAnchorMasked && (
              <>
                <span>{firstRoman}</span>
                {restRoman && <span className="cm-blur-mask ml-1 inline">{restRoman}</span>}
              </>
            )}
          </div>
        )}

        {displayMode === 'roman' && isBlindMasked && (
          <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-dashed border-studio-borderStrong bg-studio-bg/60 px-2.5 py-1 text-xs font-medium text-slate-400">
            <Eye className="h-3.5 w-3.5" />
            Stufen verdeckt
          </div>
        )}
      </div>

      {/* Note / Unique occurrences */}
      {section.note && (
        <div
          className={`mt-1 border-t border-white/[0.06] pt-1 text-[11px] leading-snug ${
            section.isDeviation ? 'text-rose-200/95' : 'text-slate-300/90'
          } ${!showAll ? 'cm-blur-mask' : ''}`}
        >
          {section.note}
        </div>
      )}

      {isUniqueView && pattern.count > 1 && (
        <div className="mt-1.5 border-t border-white/[0.06] pt-1 text-[10px] text-slate-400">
          Kommt <span className="font-mono font-semibold text-slate-200">{pattern.count}×</span> vor:{' '}
          {pattern.sectionLabels.join(', ')}
        </div>
      )}
    </article>
  );
}
