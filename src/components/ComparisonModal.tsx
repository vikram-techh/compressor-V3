import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, MoveHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react';
import { FileJob } from '../types/slimfile';
import { formatBytes, formatPercent, getMimeLabel, getSavingsPercent } from '../lib/format';

interface ComparisonModalProps {
  job: FileJob | null;
  onClose: () => void;
  onDownload: (job: FileJob) => void;
}

export function ComparisonModal({ job, onClose, onDownload }: ComparisonModalProps) {
  const [split, setSplit] = useState(50);
  const [zoomActual, setZoomActual] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!job) return;
    setSplit(50);
    setZoomActual(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(0, Math.min(100, pct)));
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: PointerEvent) => updateFromClientX(e.clientX);
    const handleUp = () => setDragging(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragging, updateFromClientX]);

  if (!job || !job.resultUrl) return null;

  const savingsPct = getSavingsPercent(job.originalSize, job.resultSize);
  const origLabel = getMimeLabel(job.mimeType || job.name);
  const outLabel = job.resultFormatLabel || origLabel;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-panel-in flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2
              id="compare-title"
              className="font-display truncate text-sm font-semibold text-[var(--fg-primary)] sm:text-base"
            >
              {job.name}
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Drag the divider to compare original (left) and compressed (right)
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomActual((z) => !z)}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              {zoomActual ? (
                <>
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Fit
                </>
              ) : (
                <>
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  100%
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Comparison Viewport */}
        <div className="checker-bg flex min-h-[300px] flex-1 items-center justify-center overflow-auto p-4 sm:min-h-[420px]">
          <div
            ref={stageRef}
            onPointerDown={(e) => {
              e.preventDefault();
              updateFromClientX(e.clientX);
              setDragging(true);
            }}
            className={`relative select-none overflow-hidden rounded-lg border border-[var(--border-hairline)] shadow-sm ${
              dragging ? 'cursor-ew-resize' : 'cursor-ew-resize'
            }`}
            style={{
              width: zoomActual && job.width ? `${job.width}px` : '100%',
              maxWidth: zoomActual ? 'none' : '820px',
              aspectRatio:
                job.width && job.height ? `${job.width} / ${job.height}` : '16 / 10',
              maxHeight: zoomActual ? 'none' : '62vh',
            }}
          >
            {/* Right / After (Compressed) */}
            <img
              src={job.resultUrl}
              alt="Compressed preview"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            {/* Left / Before (Original) clipped */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            >
              <img
                src={job.originalUrl}
                alt="Original preview"
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>

            {/* Quiet corner labels */}
            <span className="pointer-events-none absolute top-3 left-3 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
              Original · {formatBytes(job.originalSize)}
            </span>
            <span className="pointer-events-none absolute top-3 right-3 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
              Compressed · {formatBytes(job.resultSize)}
            </span>

            {/* Split handle */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Before and after comparison position"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setSplit((s) => Math.max(0, s - 3));
                if (e.key === 'ArrowRight') setSplit((s) => Math.min(100, s + 3));
              }}
              className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)] focus-visible:outline-none"
              style={{ left: `${split}%` }}
            >
              <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-black/20 bg-white text-neutral-900 shadow-lg">
                <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>

        {/* Footer Specs + Download */}
        <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--fg-muted)]">
            <span>
              Format:{' '}
              <span className="font-mono-num text-[var(--fg-primary)]">
                {origLabel} → {outLabel}
              </span>
            </span>
            {job.width && job.height && (
              <span>
                Dimensions:{' '}
                <span className="font-mono-num text-[var(--fg-primary)]">
                  {job.width}×{job.height}
                  {job.resultWidth &&
                  job.resultHeight &&
                  (job.resultWidth !== job.width || job.resultHeight !== job.height)
                    ? ` → ${job.resultWidth}×${job.resultHeight}`
                    : ''}
                </span>
              </span>
            )}
            <span>
              Saved:{' '}
              <span
                className={`font-mono-num font-semibold ${
                  savingsPct > 0.5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[var(--fg-primary)]'
                }`}
              >
                {savingsPct > 0.05 ? formatPercent(savingsPct) : '0%'}
              </span>
            </span>
            {job.metadataStripped && (
              <span className="text-[var(--fg-secondary)]">Metadata removed</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDownload(job)}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download output
          </button>
        </div>
      </div>
    </div>
  );
}
