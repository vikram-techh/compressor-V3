import { Moon, Sun } from 'lucide-react';
import { ActiveView, ThemeMode } from '../types/slimfile';

interface HeaderProps {
  activeView: ActiveView;
  theme: ThemeMode;
  onSelectView: (view: ActiveView) => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

export function Header({
  activeView,
  theme,
  onSelectView,
  onOpenSettings,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-2 px-3 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Brand mark and wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('compress')}
          className="font-display inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-bold tracking-tight text-[var(--fg-primary)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] sm:gap-2.5 sm:text-lg"
        >
          <img
            src="/assets/aistudio/Gemini_Generated_Image_a4a168b0c2dcc0de_42aeaee1.png"
            alt="Compressor V3 logo"
            className="h-7 w-7 shrink-0 rounded-lg border border-[var(--border-hairline)] object-cover sm:h-8 sm:w-8"
          />
          <span>Compressor V3</span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-7">
          <button
            type="button"
            onClick={() => onSelectView('compress')}
            className={`relative shrink-0 whitespace-nowrap py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:text-sm ${
              activeView === 'compress'
                ? 'text-[var(--fg-primary)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
            }`}
          >
            Compress
            {activeView === 'compress' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[var(--accent)]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectView('pdf-studio')}
            className={`relative shrink-0 whitespace-nowrap py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:text-sm ${
              activeView === 'pdf-studio'
                ? 'text-[var(--fg-primary)]'
                : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
            }`}
          >
            PDF Studio
            {activeView === 'pdf-studio' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[var(--accent)]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden shrink-0 whitespace-nowrap py-1.5 text-sm font-medium text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:inline-block"
          >
            Preferences
          </button>
        </nav>

        {/* Zone 3: Single primary theme toggle action */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:h-9 sm:px-3"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
