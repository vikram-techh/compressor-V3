import { Archive, Play, RefreshCw, Trash2 } from 'lucide-react';
import { FileJob } from '../types/slimfile';
import { formatBytes } from '../lib/format';

interface BatchSummaryBarProps {
  jobs: FileJob[];
  isProcessing: boolean;
  hasDirtyJobs: boolean;
  onCompressPending: () => void;
  onRecompressAll: () => void;
  onDownloadZip: () => void;
  onClearDone: () => void;
  onClearAll: () => void;
  isZipping: boolean;
}

export function BatchSummaryBar({
  jobs,
  isProcessing,
  hasDirtyJobs,
  onCompressPending,
  onRecompressAll,
  onDownloadZip,
  onClearDone,
  onClearAll,
  isZipping,
}: BatchSummaryBarProps) {
  const readyJobs = jobs.filter((j) => j.status === 'done' || j.status === 'optimal');
  const pendingJobs = jobs.filter((j) => j.status === 'idle' || j.status === 'error');
  const totalOriginal = readyJobs.reduce((acc, j) => acc + j.originalSize, 0);
  const totalCompressed = readyJobs.reduce((acc, j) => acc + (j.resultSize ?? j.originalSize), 0);
  const savedBytes = Math.max(0, totalOriginal - totalCompressed);
  const savedPct = totalOriginal > 0 ? (savedBytes / totalOriginal) * 100 : 0;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
      {/* Inline tabular summary metrics — no nested cards */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-8">
        <div>
          <p className="text-[11px] font-medium text-[var(--fg-muted)]">Files</p>
          <p className="font-mono-num text-sm font-semibold text-[var(--fg-primary)]">
            {readyJobs.length} / {jobs.length} done
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--fg-muted)]">Original</p>
          <p className="font-mono-num text-sm font-semibold text-[var(--fg-primary)]">
            {readyJobs.length > 0 ? formatBytes(totalOriginal) : formatBytes(jobs.reduce((a, b) => a + b.originalSize, 0))}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--fg-muted)]">Compressed</p>
          <p className="font-mono-num text-sm font-semibold text-[var(--fg-primary)]">
            {readyJobs.length > 0 ? formatBytes(totalCompressed) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--fg-muted)]">Total saved</p>
          <p className="font-mono-num text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            {readyJobs.length > 0
              ? `${formatBytes(savedBytes)} (${savedPct >= 10 ? savedPct.toFixed(0) : savedPct.toFixed(1)}%)`
              : '—'}
          </p>
        </div>
      </div>

      {/* Bulk actions */}
      <div className="flex flex-wrap items-center gap-2">
        {(pendingJobs.length > 0 || hasDirtyJobs) && (
          <button
            type="button"
            disabled={isProcessing}
            onClick={pendingJobs.length > 0 ? onCompressPending : onRecompressAll}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            {pendingJobs.length > 0 ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Compress {pendingJobs.length}
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Re-compress all
              </>
            )}
          </button>
        )}

        {pendingJobs.length === 0 && !hasDirtyJobs && jobs.length > 0 && (
          <button
            type="button"
            disabled={isProcessing}
            onClick={onRecompressAll}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--fg-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg-primary)] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-run
          </button>
        )}

        {readyJobs.length > 0 && (
          <button
            type="button"
            disabled={isProcessing || isZipping}
            onClick={onClearDone}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)] disabled:opacity-50"
          >
            Clear done
          </button>
        )}

        <button
          type="button"
          disabled={isProcessing}
          onClick={onClearAll}
          aria-label="Clear all files"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50 dark:hover:text-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Clear</span>
        </button>

        <button
          type="button"
          disabled={readyJobs.length === 0 || isZipping}
          onClick={onDownloadZip}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          {isZipping ? 'Packing ZIP…' : `Download ZIP (${readyJobs.length})`}
        </button>
      </div>
    </div>
  );
}
