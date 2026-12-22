import React from 'react';
import { ChevronRight, Volume2 } from 'lucide-react';
import type { SongSection } from '../../types/song';
import type { SongPatternAnalysis } from '../../lib/patternAnalyzer';
import { SECTION_COLORS, getShortSectionLabel } from '../../lib/sectionColors';

interface SongDnaBarProps {
  sections: SongSection[];
  analysis: SongPatternAnalysis;
  hoveredPatternId: string | null;
  activeSectionId: string | null;
  hasAnyAudio: boolean;
  onHoverPattern: (patternId: string | null) => void;
  onSelectSection: (section: SongSection) => void;
}

export function SongDnaBar({
  sections,
  analysis,
  hoveredPatternId,
  activeSectionId,
  hasAnyAudio,
  onHoverPattern,
  onSelectSection,
}: SongDnaBarProps) {
  return (
    <div className="border-b border-studio-border bg-studio-surface/70 px-3 py-1.5 lg:px-4">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Song-DNA
        </span>
        <div
          className="cm-dna-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5"
          role="list"
          aria-label="Song-Struktur Timeline"
        >
          {sections.map((section, idx) => {
            const color = SECTION_COLORS[section.type];
            const pattern = analysis.sectionToPattern[section.id];
            const isPatternHovered = hoveredPatternId !== null && hoveredPatternId === pattern?.id;
            const isPatternDimmed = hoveredPatternId !== null && hoveredPatternId !== pattern?.id;
            const isActive = activeSectionId === section.id;
            const mod = section.modulationSemitones ?? 0;

            return (
              <React.Fragment key={section.id}>
                <div role="listitem" className="shrink-0">
                  <button
                    type="button"
                    onMouseEnter={() => onHoverPattern(pattern?.id ?? null)}
                    onMouseLeave={() => onHoverPattern(null)}
                    onFocus={() => onHoverPattern(pattern?.id ?? null)}
                    onBlur={() => onHoverPattern(null)}
                    onClick={() => onSelectSection(section)}
                    title={`${section.label} (${section.bars}) · ${pattern?.label ?? ''}${
                      section.note ? ` — ${section.note}` : ''
                    }`}
                    className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-all ${
                      isPatternHovered || isActive ? color.pillActive : color.pill
                    } ${isPatternDimmed ? 'opacity-40' : 'opacity-100'}`}
                  >
                    <span>{getShortSectionLabel(section)}</span>
                    {pattern && (
                      <span className="rounded bg-black/30 px-1 font-mono text-[9px] font-bold text-slate-200/90">
                        {pattern.id}
                      </span>
                    )}
                    {mod !== 0 && (
                      <span className="rounded bg-amber-400/25 px-1 font-mono text-[9px] font-bold text-amber-200">
                        {mod > 0 ? `↑+${mod}` : `↓${mod}`}
                      </span>
                    )}
                    {section.isDeviation && mod === 0 && (
                      <span
                        className="font-mono text-[10px] font-bold text-rose-300"
                        aria-label="Abweichung"
                      >
                        Δ
                      </span>
                    )}
                    {hasAnyAudio && section.audioLoop && (
                      <Volume2 className="h-2.5 w-2.5 text-sky-300" aria-label="Loop vorhanden" />
                    )}
                  </button>
                </div>
                {idx < sections.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 text-slate-600"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
