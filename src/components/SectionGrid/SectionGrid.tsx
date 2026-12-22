import type {
  CardDensity,
  ChordDisplayMode,
  PracticeMode,
  SongSection,
} from '../../types/song';
import type { SongPatternAnalysis } from '../../lib/patternAnalyzer';
import { SectionCard } from './SectionCard';

interface SectionGridProps {
  sections: SongSection[];
  songKey: string;
  transpose: number;
  capo: number;
  analysis: SongPatternAnalysis;
  practiceMode: PracticeMode;
  displayMode: ChordDisplayMode;
  density: CardDensity;
  uniqueOnly: boolean;
  revealedIds: Set<string>;
  hoveredPatternId: string | null;
  focusedSectionId: string | null;
  hasAnyAudio: boolean;
  onToggleReveal: (sectionId: string) => void;
  onHoverPattern: (patternId: string | null) => void;
  onPlaySectionLoop: (section: SongSection) => void;
}

export function SectionGrid({
  sections,
  songKey,
  transpose,
  capo,
  analysis,
  practiceMode,
  displayMode,
  density,
  uniqueOnly,
  revealedIds,
  hoveredPatternId,
  focusedSectionId,
  hasAnyAudio,
  onToggleReveal,
  onHoverPattern,
  onPlaySectionLoop,
}: SectionGridProps) {
  const visibleSections = uniqueOnly
    ? sections.filter((s) => analysis.firstOccurrenceIds.has(s.id))
    : sections;

  const isCompact = density === 'compact';

  return (
    <div
      className={`grid auto-rows-fr ${
        isCompact
          ? 'grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3'
          : 'grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'
      }`}
    >
      {visibleSections.map((section) => {
        const pattern = analysis.sectionToPattern[section.id];
        if (!pattern) return null;

        const isHighlighted = hoveredPatternId !== null && hoveredPatternId === pattern.id;
        const isDimmed = hoveredPatternId !== null && hoveredPatternId !== pattern.id;

        return (
          <SectionCard
            key={section.id}
            section={section}
            songKey={songKey}
            transpose={transpose}
            capo={capo}
            pattern={pattern}
            practiceMode={practiceMode}
            displayMode={displayMode}
            density={density}
            isRevealed={revealedIds.has(section.id)}
            isPatternHighlighted={isHighlighted}
            isPatternDimmed={isDimmed}
            isFocused={focusedSectionId === section.id}
            isUniqueView={uniqueOnly}
            hasAnyAudio={hasAnyAudio}
            onToggleReveal={() => onToggleReveal(section.id)}
            onHoverPattern={onHoverPattern}
            onPlaySectionLoop={onPlaySectionLoop}
          />
        );
      })}
    </div>
  );
}
