import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import {
  CompressionSettings,
  ImageOutputFormat,
  PRESET_CONFIGS,
  PdfCompressMode,
  PresetId,
  ResizeMode,
} from '../types/slimfile';

interface PresetToolbarProps {
  settings: CompressionSettings;
  onUpdate: (patch: Partial<CompressionSettings>) => void;
  onApplyPreset: (preset: Exclude<PresetId, 'custom'>) => void;
  disabled?: boolean;
}

const PRESET_ORDER: Array<Exclude<PresetId, 'custom'>> = ['quality', 'balanced', 'max'];

export function PresetToolbar({
  settings,
  onUpdate,
  onApplyPreset,
  disabled = false,
}: PresetToolbarProps) {
  const [expanded, setExpanded] = useState(false);

  const summaryBits: string[] = [];
  if (settings.outputFormat !== 'keep') {
    summaryBits.push(`Convert to ${settings.outputFormat.toUpperCase()}`);
  }
  if (settings.resizeMode === 'max-dimensions') {
    summaryBits.push(`Max ${settings.maxWidth}×${settings.maxHeight}px`);
  } else if (settings.resizeMode === 'percentage') {
    summaryBits.push(`${settings.scalePercent}% scale`);
  }
  if (settings.targetSizeEnabled) {
    summaryBits.push(`Cap ${settings.targetSizeKB} KB`);
  }
  if (settings.stripMetadata) {
    summaryBits.push('Strip metadata');
  }
  if (settings.pdfMode === 'raster') {
    summaryBits.push(`PDF ${settings.pdfDpi} DPI`);
  }

  return (
    <section
      aria-label="Compression controls"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Preset segmented bar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <span className="shrink-0 text-xs font-medium text-[var(--fg-muted)]">
            Preset
          </span>
          <div
            role="group"
            aria-label="Compression preset"
            className="inline-flex w-full items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 sm:w-auto"
          >
            {PRESET_ORDER.map((id) => {
              const active = settings.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onApplyPreset(id)}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:flex-none ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--fg-primary)] shadow-xs'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  {PRESET_CONFIGS[id].label}
                </button>
              );
            })}
            {settings.preset === 'custom' && (
              <span className="whitespace-nowrap rounded-md bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] shadow-xs">
                Custom
              </span>
            )}
          </div>
        </div>

        {/* Inline quick controls + expand */}
        <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
          <div className="flex items-center gap-3">
            <label
              htmlFor="global-quality"
              className="whitespace-nowrap text-xs text-[var(--fg-muted)]"
            >
              Quality
            </label>
            <input
              id="global-quality"
              type="range"
              min={15}
              max={100}
              step={1}
              disabled={disabled}
              value={settings.quality}
              onChange={(e) =>
                onUpdate({ quality: Number(e.target.value), preset: 'custom' })
              }
              className="slim-range w-24 sm:w-28"
            />
            <span className="font-mono-num w-9 text-right text-xs font-medium text-[var(--fg-primary)]">
              {settings.quality}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => onUpdate({ stripMetadata: !settings.stripMetadata })}
            aria-pressed={settings.stripMetadata}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              settings.stripMetadata
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--fg-primary)]'
                : 'border-[var(--border-hairline)] bg-transparent text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            Strip metadata
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Fine-tune
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {!expanded && summaryBits.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[var(--border-hairline)] px-4 py-2 text-xs text-[var(--fg-muted)]">
          {summaryBits.map((bit, idx) => (
            <span key={bit} className="inline-flex items-center gap-2.5">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{bit}</span>
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <div className="animate-panel-in grid gap-6 border-t border-[var(--border-hairline)] p-4 md:grid-cols-2 lg:grid-cols-4">
          {/* Format conversion */}
          <div className="space-y-2.5">
            <label
              htmlFor="global-format"
              className="block text-xs font-medium text-[var(--fg-secondary)]"
            >
              Image output format
            </label>
            <select
              id="global-format"
              value={settings.outputFormat}
              onChange={(e) =>
                onUpdate({
                  outputFormat: e.target.value as ImageOutputFormat,
                  preset: 'custom',
                })
              }
              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
            >
              <option value="keep">Keep original format</option>
              <option value="webp">Convert to WebP (smallest)</option>
              <option value="jpeg">Convert to JPG (universal)</option>
              <option value="png">Convert to PNG (alpha safe)</option>
            </select>
            <p className="text-xs text-[var(--fg-muted)]">
              Transparent areas flatten to white when converting to JPG.
            </p>
          </div>

          {/* Resize controls */}
          <div className="space-y-2.5">
            <label
              htmlFor="global-resize-mode"
              className="block text-xs font-medium text-[var(--fg-secondary)]"
            >
              Image dimensions
            </label>
            <select
              id="global-resize-mode"
              value={settings.resizeMode}
              onChange={(e) =>
                onUpdate({
                  resizeMode: e.target.value as ResizeMode,
                  preset: 'custom',
                })
              }
              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
            >
              <option value="original">Original size</option>
              <option value="max-dimensions">Fit within max width / height</option>
              <option value="percentage">Scale by percentage</option>
            </select>

            {settings.resizeMode === 'max-dimensions' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="max-w" className="mb-1 block text-[11px] text-[var(--fg-muted)]">
                    Max W (px)
                  </label>
                  <input
                    id="max-w"
                    type="number"
                    min={16}
                    max={12000}
                    value={settings.maxWidth}
                    onChange={(e) =>
                      onUpdate({ maxWidth: Math.max(16, Number(e.target.value) || 1920), preset: 'custom' })
                    }
                    className="font-mono-num h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="max-h" className="mb-1 block text-[11px] text-[var(--fg-muted)]">
                    Max H (px)
                  </label>
                  <input
                    id="max-h"
                    type="number"
                    min={16}
                    max={12000}
                    value={settings.maxHeight}
                    onChange={(e) =>
                      onUpdate({ maxHeight: Math.max(16, Number(e.target.value) || 1920), preset: 'custom' })
                    }
                    className="font-mono-num h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
                  />
                </div>
              </div>
            )}

            {settings.resizeMode === 'percentage' && (
              <div className="flex items-center gap-2.5 pt-1">
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={settings.scalePercent}
                  onChange={(e) =>
                    onUpdate({ scalePercent: Number(e.target.value), preset: 'custom' })
                  }
                  className="slim-range flex-1"
                />
                <span className="font-mono-num w-10 text-right text-xs text-[var(--fg-primary)]">
                  {settings.scalePercent}%
                </span>
              </div>
            )}
          </div>

          {/* Target file size limiter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="target-enabled"
                className="text-xs font-medium text-[var(--fg-secondary)]"
              >
                Target file size limit
              </label>
              <input
                id="target-enabled"
                type="checkbox"
                checked={settings.targetSizeEnabled}
                onChange={(e) =>
                  onUpdate({ targetSizeEnabled: e.target.checked, preset: 'custom' })
                }
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={20}
                max={50000}
                step={10}
                disabled={!settings.targetSizeEnabled}
                value={settings.targetSizeKB}
                onChange={(e) =>
                  onUpdate({
                    targetSizeKB: Math.max(20, Number(e.target.value) || 500),
                    preset: 'custom',
                  })
                }
                className="font-mono-num h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--fg-primary)] disabled:opacity-45 focus-visible:border-[var(--accent)] focus-visible:outline-none"
              />
              <span className="shrink-0 text-xs text-[var(--fg-muted)]">KB</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[100, 250, 500, 1024].map((kb) => (
                <button
                  key={kb}
                  type="button"
                  disabled={!settings.targetSizeEnabled}
                  onClick={() => onUpdate({ targetSizeKB: kb, preset: 'custom' })}
                  className={`font-mono-num rounded-md border px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 ${
                    settings.targetSizeKB === kb && settings.targetSizeEnabled
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  {kb === 1024 ? '1 MB' : `${kb} KB`}
                </button>
              ))}
            </div>

            {settings.targetSizeEnabled && (
              <label className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                <input
                  type="checkbox"
                  checked={settings.allowDownscaleForTarget}
                  onChange={(e) =>
                    onUpdate({ allowDownscaleForTarget: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Allow gentle downscaling if needed
              </label>
            )}
          </div>

          {/* PDF Compression Strategy */}
          <div className="space-y-2.5">
            <label
              htmlFor="global-pdf-mode"
              className="block text-xs font-medium text-[var(--fg-secondary)]"
            >
              PDF compression mode
            </label>
            <select
              id="global-pdf-mode"
              value={settings.pdfMode}
              onChange={(e) =>
                onUpdate({
                  pdfMode: e.target.value as PdfCompressMode,
                  preset: 'custom',
                })
              }
              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--fg-primary)] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
            >
              <option value="smart">Smart lossless (keeps text selectable)</option>
              <option value="raster">Deep raster (best for scanned PDFs)</option>
            </select>

            {settings.pdfMode === 'raster' ? (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                  <span>Resolution</span>
                  <span className="font-mono-num text-[var(--fg-primary)]">{settings.pdfDpi} DPI</span>
                </div>
                <input
                  type="range"
                  min={72}
                  max={200}
                  step={12}
                  value={settings.pdfDpi}
                  onChange={(e) =>
                    onUpdate({ pdfDpi: Number(e.target.value), preset: 'custom' })
                  }
                  className="slim-range"
                />
                <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                  <span>Page image quality</span>
                  <span className="font-mono-num text-[var(--fg-primary)]">{settings.pdfImageQuality}%</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={92}
                  step={2}
                  value={settings.pdfImageQuality}
                  onChange={(e) =>
                    onUpdate({ pdfImageQuality: Number(e.target.value), preset: 'custom' })
                  }
                  className="slim-range"
                />
                <p className="text-[11px] text-[var(--fg-muted)]">
                  Re-renders pages as compressed JPEGs; text becomes non-selectable.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--fg-muted)]">
                Compresses object streams and removes metadata without rasterizing text.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
