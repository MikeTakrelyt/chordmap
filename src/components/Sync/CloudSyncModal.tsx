import { useState } from 'react';
import {
  X,
  Cloud,
  RefreshCw,
  Download,
  Upload,
  ExternalLink,
  LogOut,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Smartphone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  GIST_TOKEN_CREATE_URL,
  type GistSyncConfig,
  type SyncState,
} from '../../lib/gistSync';
import { ModalDialog } from '../ModalDialog';

interface CloudSyncModalProps {
  open: boolean;
  config: GistSyncConfig | null;
  syncState: SyncState;
  lastError: string | null;
  lastSummary: string | null;
  onClose: () => void;
  onConnect: (token: string, explicitGistId?: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onPullOnly: () => Promise<void>;
  onPushOnly: () => Promise<void>;
  onToggleAutoSync: (enabled: boolean) => void;
  onDisconnect: () => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return 'Noch nie';
  try {
    return new Intl.DateTimeFormat('de-DE', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CloudSyncModal({
  open,
  config,
  syncState,
  lastError,
  lastSummary,
  onClose,
  onConnect,
  onSyncNow,
  onPullOnly,
  onPushOnly,
  onToggleAutoSync,
  onDisconnect,
}: CloudSyncModalProps) {
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [showGistOverride, setShowGistOverride] = useState(false);
  const [gistIdInput, setGistIdInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const busy = syncState === 'syncing';
  const displayedError = localError ?? lastError;

  const handleSubmitConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!tokenInput.trim()) {
      setLocalError('Bitte füge deinen GitHub-Token ein.');
      return;
    }
    try {
      await onConnect(tokenInput.trim(), gistIdInput.trim() || undefined);
      setTokenInput('');
      setGistIdInput('');
    } catch {
      // Error surfaced via lastError prop
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="cloud-sync-title"
      panelClassName="w-[min(560px,calc(100vw-2rem))]"
    >
      <div className="rounded-2xl border border-studio-borderStrong bg-studio-surface p-5 shadow-2xl">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-sky-400" />
            <h1 id="cloud-sync-title" className="text-base font-semibold text-white">
              Cloud Sync (GitHub Gist)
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

        {/* Not connected */}
        {!config ? (
          <form onSubmit={(e) => void handleSubmitConnect(e)} className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-300">
              Synchronisiere alle Songs, Setlists, Capo-Einstellungen und Lernstatus kostenlos über ein{' '}
              <strong className="text-white">privates (geheimes) GitHub Gist</strong> zwischen PC, iPad und Smartphone.
            </p>

            <ol className="space-y-2 rounded-xl border border-studio-border bg-studio-bg/80 p-3.5 text-xs text-slate-300">
              <li className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-white">1.</strong> GitHub-Token erstellen (nur <code className="rounded bg-studio-surface px-1 font-mono text-sky-300">gist</code>-Recht)
                </span>
                <a
                  href={GIST_TOKEN_CREATE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                >
                  Token erstellen
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <strong className="text-white">2.</strong> Kopierten Token (<code className="font-mono text-slate-200">ghp_…</code>) unten einfügen &amp; verbinden.
              </li>
            </ol>

            <div>
              <label htmlFor="gist-token-input" className="mb-1 block text-[11px] font-medium text-slate-400">
                GitHub Personal Access Token (wird nur lokal gespeichert)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="gist-token-input"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    setLocalError(null);
                  }}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  className="min-w-0 flex-1 rounded-lg border border-studio-border bg-studio-bg px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Token verbergen' : 'Token anzeigen'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-studio-border bg-studio-bg text-slate-400 hover:text-white"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowGistOverride((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
              >
                {showGistOverride ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                Optionale Gist-ID manuell angeben
              </button>
              {showGistOverride && (
                <div className="mt-2">
                  <label htmlFor="gist-id-input" className="sr-only">
                    Gist-ID
                  </label>
                  <input
                    id="gist-id-input"
                    type="text"
                    value={gistIdInput}
                    onChange={(e) => setGistIdInput(e.target.value)}
                    placeholder="Leer lassen – bestehendes ChordMap-Gist wird automatisch gefunden"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {displayedError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{displayedError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-studio-border pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-studio-border bg-studio-bg px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={busy || !tokenInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                Verbinden &amp; Synchronisieren
              </button>
            </div>
          </form>
        ) : (
          /* Connected view */
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      syncState === 'error'
                        ? 'bg-red-400'
                        : syncState === 'syncing'
                          ? 'animate-pulse bg-amber-400'
                          : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Verbunden als <span className="text-emerald-300">@{config.username ?? 'GitHub'}</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Zuletzt synchronisiert: {formatDateTime(config.lastSyncedAt)}
                    </p>
                  </div>
                </div>
                {config.gistUrl && (
                  <a
                    href={config.gistUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-studio-bg/70 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:text-white"
                  >
                    Gist öffnen
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-studio-border bg-studio-bg px-3 py-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={config.autoSync}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
              <span>
                <strong>Auto-Sync aktiv</strong> – Änderungen automatisch hochladen &amp; beim Öffnen abgleichen
              </span>
            </label>

            <div className="flex items-start gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2 text-[11px] text-sky-100">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <span>
                <strong>Smartphone / iPad verbinden:</strong> Öffne ChordMap dort, klicke auf <em>Cloud Sync</em> und füge <strong>denselben GitHub-Token</strong> ein – dein privates Gist und alle Songs werden automatisch gefunden und geladen.
              </span>
            </div>

            {lastSummary && !displayedError && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{lastSummary}</span>
              </div>
            )}

            {displayedError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{displayedError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSyncNow()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-45 sm:col-span-3"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                Jetzt synchronisieren (Smart-Merge)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPullOnly()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:border-studio-borderStrong hover:text-white disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                Aus Cloud laden
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPushOnly()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:border-studio-borderStrong hover:text-white disabled:opacity-45"
              >
                <Upload className="h-3.5 w-3.5" />
                In Cloud speichern
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onDisconnect}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-[11px] font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-45"
              >
                <LogOut className="h-3.5 w-3.5" />
                Trennen
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
