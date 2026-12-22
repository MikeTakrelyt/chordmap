import { X, Keyboard } from 'lucide-react';
import { ModalDialog } from '../ModalDialog';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: '1', desc: 'Modus: Lernen (Vollansicht)' },
  { keys: '2', desc: 'Modus: Anker (nur 1. Akkord sichtbar)' },
  { keys: '3', desc: 'Modus: Blindflug (alles maskiert)' },
  { keys: '4', desc: 'Modus: Walkthrough-Quiz starten' },
  { keys: 'T', desc: 'Ansicht wechseln: Akkorde / Stufen / Dual' },
  { keys: 'Space', desc: 'Blindflug/Anker: Alle aufdecken oder verdecken · Walkthrough: Lösung' },
  { keys: 'J / K', desc: 'Im Walkthrough: „Saß sofort“ / „Unsicher“ bewerten' },
  { keys: 'M', desc: 'Metronom Start / Stop' },
  { keys: '[ / ]', desc: 'Einen Halbton tiefer / höher transponieren' },
  { keys: 'Strg+K', desc: 'Song-Schnellsuche (Command Palette)' },
  { keys: '?', desc: 'Diese Tastenkürzel-Übersicht öffnen' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="shortcuts-title"
      panelClassName="w-[min(480px,calc(100vw-2rem))]"
    >
      <div className="rounded-2xl border border-studio-borderStrong bg-studio-surface p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-amber-400" />
            <h1 id="shortcuts-title" className="text-base font-semibold text-white">
              Tastenkürzel
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-studio-elevated hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="divide-y divide-studio-border/70">
          {SHORTCUTS.map((item) => (
            <li key={item.keys} className="flex items-center justify-between gap-4 py-2 text-xs">
              <span className="text-slate-300">{item.desc}</span>
              <kbd className="shrink-0 rounded border border-studio-borderStrong bg-studio-bg px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-200">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-[11px] text-slate-500">
          Tastenkürzel pausieren automatisch, solange ein Eingabefeld fokussiert ist.
        </p>
      </div>
    </ModalDialog>
  );
}
