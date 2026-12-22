import { useEffect } from 'react';
import type { PracticeMode } from '../types/song';

interface UseKeyboardShortcutsOptions {
  disabled: boolean;
  onSetPracticeMode: (mode: PracticeMode) => void;
  onCycleDisplayMode: () => void;
  onSpaceAction: () => void;
  onToggleMetronome: () => void;
  onTransposeStep: (delta: number) => void;
  onOpenCommandPalette: () => void;
  onOpenShortcuts: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useKeyboardShortcuts({
  disabled,
  onSetPracticeMode,
  onCycleDisplayMode,
  onSpaceAction,
  onToggleMetronome,
  onTransposeStep,
  onOpenCommandPalette,
  onOpenShortcuts,
}: UseKeyboardShortcutsOptions) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K works even when focused inside inputs
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenCommandPalette();
        return;
      }

      if (disabled || isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.key) {
        case '1':
          e.preventDefault();
          onSetPracticeMode('learn');
          break;
        case '2':
          e.preventDefault();
          onSetPracticeMode('anchor');
          break;
        case '3':
          e.preventDefault();
          onSetPracticeMode('blind');
          break;
        case '4':
          e.preventDefault();
          onSetPracticeMode('walkthrough');
          break;
        case 't':
        case 'T':
          e.preventDefault();
          onCycleDisplayMode();
          break;
        case ' ':
          e.preventDefault();
          onSpaceAction();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          onToggleMetronome();
          break;
        case '[':
          e.preventDefault();
          onTransposeStep(-1);
          break;
        case ']':
          e.preventDefault();
          onTransposeStep(1);
          break;
        case '?':
          e.preventDefault();
          onOpenShortcuts();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    disabled,
    onSetPracticeMode,
    onCycleDisplayMode,
    onSpaceAction,
    onToggleMetronome,
    onTransposeStep,
    onOpenCommandPalette,
    onOpenShortcuts,
  ]);
}
