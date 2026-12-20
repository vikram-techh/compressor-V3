import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CompressionSettings, ThemeMode } from '../types/slimfile';

interface SettingsModalProps {
  open: boolean;
  theme: ThemeMode;
  settings: CompressionSettings;
  onClose: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onUpdate: (patch: Partial<CompressionSettings>) => void;
  onResetDefaults: () => void;
}

export function SettingsModal({
  open,
  theme,
  settings,
  onClose,
  onSetTheme,
  onUpdate,
  onResetDefaults,
}: SettingsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-panel-in w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 id="settings-title" className="font-display text-base font-semibold text-[var(--fg-primary)]">
            Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="rounded-lg p-1.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Theme */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--fg-secondary)]">Appearance</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSetTheme(mode)}
                  className={`rounded-md py-1.5 text-sm font-medium capitalize transition-colors ${
                    theme === mode
                      ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-xs'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  {mode} mode
                </button>
              ))}
            </div>
          </div>

          {/* Filename suffix */}
          <div className="space-y-2">
            <label
              htmlFor="filename-suffix"
              className="block text-xs font-medium text-[var(--fg-secondary)]"
            >
              Output filename suffix
            </label>
            <input
              id="filename-suffix"
              type="text"
              placeholder="-min"
              value={settings.filenameSuffix}
              onChange={(e) => onUpdate({ filenameSuffix: e.target.value })}
              className="font-mono-num h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
            />
            <p className="text-xs text-[var(--fg-muted)]">
              Example:{' '}
              <span className="font-mono-num text-[var(--fg-secondary)]">
                photo{settings.filenameSuffix.trim()}.webp
              </span>
            </p>
          </div>

          {/* Auto compress */}
          <label className="flex items-start justify-between gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <p className="text-sm font-medium text-[var(--fg-primary)]">
                Compress automatically on drop
              </p>
              <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                Start optimizing immediately as soon as files are added to the queue.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoCompress}
              onChange={(e) => onUpdate({ autoCompress: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
          </label>

          {/* Privacy note */}
          <div className="border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--fg-muted)]">
            All compression, PDF merging, splitting, and ZIP bundling run locally inside your browser. Files never leave your device, and only these preferences are stored in local storage.
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-5 py-3.5">
          <button
            type="button"
            onClick={onResetDefaults}
            className="text-xs font-medium text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-primary)]"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
