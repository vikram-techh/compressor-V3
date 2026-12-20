import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CompressionSettings,
  FileJob,
  ImageOutputFormat,
  JobOverrides,
  PdfCompressMode,
  QueueFilter,
  QueueSort,
  ResizeMode,
} from '../types/slimfile';
import {
  formatBytes,
  formatPercent,
  getMimeLabel,
  getSavingsPercent,
} from '../lib/format';
import { mergeEffectiveSettings } from '../lib/imageEngine';

interface FileQueueProps {
  jobs: FileJob[];
  globalSettings: CompressionSettings;
  onUpdateOverrides: (id: string, overrides: JobOverrides | undefined) => void;
  onCompressSingle: (id: string) => void;
  onDownloadSingle: (job: FileJob) => void;
  onRemoveJob: (id: string) => void;
  onCompareJob: (job: FileJob) => void;
  onOpenPdfInStudio: (job: FileJob) => void;
}

export function FileQueue({
  jobs,
  globalSettings,
  onUpdateOverrides,
  onCompressSingle,
  onDownloadSingle,
  onRemoveJob,
  onCompareJob,
  onOpenPdfInStudio,
}: FileQueueProps) {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [sort, setSort] = useState<QueueSort>('added');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: jobs.length,
      image: jobs.filter((j) => j.kind === 'image').length,
      pdf: jobs.filter((j) => j.kind === 'pdf').length,
      done: jobs.filter((j) => j.status === 'done' || j.status === 'optimal').length,
      attention: jobs.filter((j) => j.status === 'error' || j.targetMissed).length,
    };
  }, [jobs]);

  const visibleJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = jobs.filter((job) => {
      if (q && !job.name.toLowerCase().includes(q)) return false;
      if (filter === 'image') return job.kind === 'image';
      if (filter === 'pdf') return job.kind === 'pdf';
      if (filter === 'done') return job.status === 'done' || job.status === 'optimal';
      if (filter === 'attention') return job.status === 'error' || Boolean(job.targetMissed);
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sort) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'original-desc':
          return b.originalSize - a.originalSize;
        case 'compressed-desc':
          return (b.resultSize ?? b.originalSize) - (a.resultSize ?? a.originalSize);
        case 'savings-desc': {
          const sa = getSavingsPercent(a.originalSize, a.resultSize);
          const sb = getSavingsPercent(b.originalSize, b.resultSize);
          return sb - sa;
        }
        case 'added':
        default:
          return a.addedAt - b.addedAt;
      }
    });
    return sorted;
  }, [jobs, query, filter, sort]);

  const filterTabs: Array<{ id: QueueFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'image', label: 'Images', count: counts.image },
    { id: 'pdf', label: 'PDFs', count: counts.pdf },
    { id: 'done', label: 'Done', count: counts.done },
    ...(counts.attention > 0
      ? [{ id: 'attention' as QueueFilter, label: 'Needs review', count: counts.attention }]
      : []),
  ];

  return (
    <section
      aria-label="File compression queue"
      className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      {/* Toolbar: Filter tabs + Search + Sort */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div
          role="tablist"
          aria-label="Filter queue"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[var(--bg-subtle)] p-1"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-xs'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono-num text-[11px] opacity-70">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-52 md:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Search filename…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pr-2.5 pl-8 text-xs text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
            />
          </div>

          <select
            aria-label="Sort files"
            value={sort}
            onChange={(e) => setSort(e.target.value as QueueSort)}
            className="h-8 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
          >
            <option value="added">Order added</option>
            <option value="name">Name (A–Z)</option>
            <option value="original-desc">Original size</option>
            <option value="compressed-desc">Output size</option>
            <option value="savings-desc">Biggest savings</option>
          </select>
        </div>
      </div>

      {/* Desktop Table Header */}
      <div className="hidden grid-cols-[minmax(0,1.9fr)_100px_110px_96px_130px_190px] items-center gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-4 py-2 text-[11px] font-medium text-[var(--fg-muted)] lg:grid">
        <span>File</span>
        <span className="text-right">Original</span>
        <span className="text-right">Output</span>
        <span className="text-right">Saved</span>
        <span>Status</span>
        <span className="text-right">Actions</span>
      </div>

      {/* Rows */}
      {visibleJobs.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-[var(--fg-secondary)]">
            No files match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-3 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            Clear search & filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {visibleJobs.map((job) => {
            const expanded = expandedId === job.id;
            const hasOverrides = Boolean(job.overrides && Object.keys(job.overrides).length > 0);
            const eff = mergeEffectiveSettings(globalSettings, job.overrides);
            const savingsPct = getSavingsPercent(job.originalSize, job.resultSize);

            const metaItems: string[] = [];
            metaItems.push(
              job.kind === 'pdf'
                ? `PDF${job.pageCount ? ` · ${job.pageCount} ${job.pageCount === 1 ? 'page' : 'pages'}` : ''}`
                : getMimeLabel(job.mimeType || job.name)
            );
            if (job.kind === 'image' && job.width && job.height) {
              if (job.resultWidth && job.resultHeight && (job.resultWidth !== job.width || job.resultHeight !== job.height)) {
                metaItems.push(`${job.width}×${job.height} → ${job.resultWidth}×${job.resultHeight}`);
              } else {
                metaItems.push(`${job.width}×${job.height}`);
              }
            }
            if (job.resultFormatLabel && job.kind === 'image' && job.resultFormatLabel !== getMimeLabel(job.mimeType || job.name)) {
              metaItems.push(`→ ${job.resultFormatLabel}`);
            }
            if (job.metadataStripped) {
              metaItems.push('Metadata removed');
            } else if (job.hasMetadata) {
              metaItems.push(job.metadataNote ? `Meta: ${job.metadataNote}` : 'Has metadata');
            }
            if (hasOverrides) {
              metaItems.push('Custom rules');
            }

            return (
              <li key={job.id} className="transition-colors hover:bg-[var(--bg-subtle)]/35">
                <div className="grid grid-cols-1 gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1.9fr)_100px_110px_96px_130px_190px] lg:items-center">
                  {/* File cell */}
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="checker-bg flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-hairline)]">
                      {job.thumbnailUrl ? (
                        <img
                          src={job.thumbnailUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : job.kind === 'pdf' ? (
                        <FileText className="h-5 w-5 text-[var(--fg-muted)]" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-[var(--fg-muted)]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--fg-primary)]" title={job.name}>
                        {job.name}
                      </p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        {metaItems.join(' · ')}
                      </p>
                      {job.status === 'processing' && (
                        <div className="mt-1.5 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full bg-[var(--accent)] transition-[width] duration-150"
                            style={{ width: `${Math.max(5, job.progress)}%` }}
                          />
                        </div>
                      )}
                      {job.error && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          {job.error}
                        </p>
                      )}
                      {!job.error && job.note && (
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{job.note}</p>
                      )}
                    </div>
                  </div>

                  {/* Sizes on mobile grouped nicely; aligned columns on desktop */}
                  <div className="flex items-center justify-between gap-4 text-xs lg:contents">
                    <div className="lg:text-right">
                      <span className="mr-1 text-[var(--fg-muted)] lg:hidden">Original:</span>
                      <span className="font-mono-num text-sm text-[var(--fg-secondary)]">
                        {formatBytes(job.originalSize)}
                      </span>
                    </div>

                    <div className="lg:text-right">
                      <span className="mr-1 text-[var(--fg-muted)] lg:hidden">Output:</span>
                      <span className="font-mono-num text-sm font-medium text-[var(--fg-primary)]">
                        {job.resultSize !== undefined ? formatBytes(job.resultSize) : '—'}
                      </span>
                    </div>

                    <div className="lg:text-right">
                      {job.resultSize !== undefined && (job.status === 'done' || job.status === 'optimal') ? (
                        <span
                          className={`font-mono-num text-sm font-semibold ${
                            savingsPct > 0.5
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--fg-muted)]'
                          }`}
                        >
                          {savingsPct > 0.05 ? formatPercent(savingsPct) : '0%'}
                        </span>
                      ) : (
                        <span className="font-mono-num text-sm text-[var(--fg-muted)]">—</span>
                      )}
                    </div>
                  </div>

                  {/* Status (always icon + text) */}
                  <div className="flex items-center gap-1.5 text-xs">
                    {job.status === 'processing' && (
                      <span className="inline-flex items-center gap-1.5 text-[var(--accent)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span className="truncate">{job.stage || 'Working…'}</span>
                      </span>
                    )}
                    {job.status === 'done' && !job.targetMissed && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{job.settingsDirty ? 'Outdated' : 'Saved'}</span>
                      </span>
                    )}
                    {job.status === 'done' && job.targetMissed && (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Over target</span>
                      </span>
                    )}
                    {job.status === 'optimal' && (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Optimal</span>
                      </span>
                    )}
                    {job.status === 'error' && (
                      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Error</span>
                      </span>
                    )}
                    {job.status === 'idle' && (
                      <span className="text-[var(--fg-muted)]">Ready</span>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {job.kind === 'image' && job.resultUrl && (job.status === 'done' || job.status === 'optimal') && (
                      <button
                        type="button"
                        onClick={() => onCompareJob(job)}
                        title="Compare before and after"
                        aria-label={`Compare ${job.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--fg-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
                      >
                        <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="lg:sr-only">Compare</span>
                      </button>
                    )}

                    {job.kind === 'pdf' && (
                      <button
                        type="button"
                        onClick={() => onOpenPdfInStudio(job)}
                        title="Open in PDF Studio"
                        aria-label={`Open ${job.name} in PDF Studio`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--fg-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="lg:sr-only">Pages</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : job.id)}
                      aria-expanded={expanded}
                      aria-label={`Fine-tune ${job.name}`}
                      title="Per-file settings"
                      className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                        expanded || hasOverrides
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--fg-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="lg:sr-only">Tune</span>
                    </button>

                    {(job.status === 'error' || job.status === 'idle') && (
                      <button
                        type="button"
                        onClick={() => onCompressSingle(job.id)}
                        title={job.status === 'error' ? 'Retry' : 'Compress'}
                        aria-label={`${job.status === 'error' ? 'Retry' : 'Compress'} ${job.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {job.resultBlob && (job.status === 'done' || job.status === 'optimal') && (
                      <button
                        type="button"
                        onClick={() => onDownloadSingle(job)}
                        title="Download compressed file"
                        aria-label={`Download ${job.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (expanded) setExpandedId(null);
                        onRemoveJob(job.id);
                      }}
                      title="Remove from queue"
                      aria-label={`Remove ${job.name}`}
                      className="inline-flex h-8 items-center rounded-md px-2 text-xs text-[var(--fg-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Expandable Per-File Fine-Tuning Panel */}
                {expanded && (
                  <div className="animate-panel-in border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-4 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                      <p className="text-xs font-medium text-[var(--fg-secondary)]">
                        Custom overrides for <span className="text-[var(--fg-primary)]">{job.name}</span>
                      </p>
                      <div className="flex items-center gap-2">
                        {hasOverrides && (
                          <button
                            type="button"
                            onClick={() => onUpdateOverrides(job.id, undefined)}
                            className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                          >
                            Reset to global
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={job.status === 'processing'}
                          onClick={() => onCompressSingle(job.id)}
                          className="inline-flex h-8 items-center rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                        >
                          Apply & compress
                        </button>
                      </div>
                    </div>

                    {job.kind === 'image' ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                            Output format
                          </label>
                          <select
                            value={eff.outputFormat}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                outputFormat: e.target.value as ImageOutputFormat,
                              })
                            }
                            className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)]"
                          >
                            <option value="keep">Keep original</option>
                            <option value="webp">WebP</option>
                            <option value="jpeg">JPG</option>
                            <option value="png">PNG</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                            <span>Quality</span>
                            <span className="font-mono-num text-[var(--fg-primary)]">{eff.quality}%</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={100}
                            value={eff.quality}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                quality: Number(e.target.value),
                              })
                            }
                            className="slim-range mt-2"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                            Resize
                          </label>
                          <select
                            value={eff.resizeMode}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                resizeMode: e.target.value as ResizeMode,
                              })
                            }
                            className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)]"
                          >
                            <option value="original">Original size</option>
                            <option value="max-dimensions">Max width / height</option>
                            <option value="percentage">Scale percentage</option>
                          </select>
                          {eff.resizeMode === 'max-dimensions' && (
                            <div className="grid grid-cols-2 gap-1.5 pt-1">
                              <input
                                type="number"
                                min={16}
                                aria-label="Max width"
                                value={eff.maxWidth}
                                onChange={(e) =>
                                  onUpdateOverrides(job.id, {
                                    ...job.overrides,
                                    maxWidth: Math.max(16, Number(e.target.value) || 1920),
                                  })
                                }
                                className="font-mono-num h-7 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)]"
                              />
                              <input
                                type="number"
                                min={16}
                                aria-label="Max height"
                                value={eff.maxHeight}
                                onChange={(e) =>
                                  onUpdateOverrides(job.id, {
                                    ...job.overrides,
                                    maxHeight: Math.max(16, Number(e.target.value) || 1920),
                                  })
                                }
                                className="font-mono-num h-7 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)]"
                              />
                            </div>
                          )}
                          {eff.resizeMode === 'percentage' && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="range"
                                min={10}
                                max={100}
                                step={5}
                                value={eff.scalePercent}
                                onChange={(e) =>
                                  onUpdateOverrides(job.id, {
                                    ...job.overrides,
                                    scalePercent: Number(e.target.value),
                                  })
                                }
                                className="slim-range flex-1"
                              />
                              <span className="font-mono-num text-[11px] text-[var(--fg-primary)]">
                                {eff.scalePercent}%
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <label className="flex items-center justify-between text-[11px] font-medium text-[var(--fg-muted)]">
                            <span>Target max size (KB)</span>
                            <input
                              type="checkbox"
                              checked={eff.targetSizeEnabled}
                              onChange={(e) =>
                                onUpdateOverrides(job.id, {
                                  ...job.overrides,
                                  targetSizeEnabled: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                          </label>
                          <input
                            type="number"
                            min={20}
                            disabled={!eff.targetSizeEnabled}
                            value={eff.targetSizeKB}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                targetSizeKB: Math.max(20, Number(e.target.value) || 500),
                              })
                            }
                            className="font-mono-num h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)] disabled:opacity-40"
                          />
                          <label className="flex items-center gap-2 pt-0.5 text-[11px] text-[var(--fg-muted)]">
                            <input
                              type="checkbox"
                              checked={eff.stripMetadata}
                              onChange={(e) =>
                                onUpdateOverrides(job.id, {
                                  ...job.overrides,
                                  stripMetadata: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                            Strip EXIF / metadata
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-[var(--fg-muted)]">
                            PDF compression mode
                          </label>
                          <select
                            value={eff.pdfMode}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                pdfMode: e.target.value as PdfCompressMode,
                              })
                            }
                            className="h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)]"
                          >
                            <option value="smart">Smart lossless (text preserved)</option>
                            <option value="raster">Deep raster (max savings)</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                            <span>Raster DPI</span>
                            <span className="font-mono-num text-[var(--fg-primary)]">{eff.pdfDpi}</span>
                          </div>
                          <input
                            type="range"
                            min={72}
                            max={200}
                            step={12}
                            disabled={eff.pdfMode !== 'raster'}
                            value={eff.pdfDpi}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                pdfDpi: Number(e.target.value),
                              })
                            }
                            className="slim-range mt-2 disabled:opacity-40"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                            <span>Page image quality</span>
                            <span className="font-mono-num text-[var(--fg-primary)]">{eff.pdfImageQuality}%</span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={92}
                            step={2}
                            disabled={eff.pdfMode !== 'raster'}
                            value={eff.pdfImageQuality}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                pdfImageQuality: Number(e.target.value),
                              })
                            }
                            className="slim-range mt-2 disabled:opacity-40"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="flex items-center justify-between text-[11px] font-medium text-[var(--fg-muted)]">
                            <span>Target max size (KB)</span>
                            <input
                              type="checkbox"
                              checked={eff.targetSizeEnabled}
                              onChange={(e) =>
                                onUpdateOverrides(job.id, {
                                  ...job.overrides,
                                  targetSizeEnabled: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                          </label>
                          <input
                            type="number"
                            min={50}
                            disabled={!eff.targetSizeEnabled}
                            value={eff.targetSizeKB}
                            onChange={(e) =>
                              onUpdateOverrides(job.id, {
                                ...job.overrides,
                                targetSizeKB: Math.max(50, Number(e.target.value) || 500),
                              })
                            }
                            className="font-mono-num h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--fg-primary)] disabled:opacity-40"
                          />
                          <label className="flex items-center gap-2 pt-0.5 text-[11px] text-[var(--fg-muted)]">
                            <input
                              type="checkbox"
                              checked={eff.stripMetadata}
                              onChange={(e) =>
                                onUpdateOverrides(job.id, {
                                  ...job.overrides,
                                  stripMetadata: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                            Strip PDF metadata
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
