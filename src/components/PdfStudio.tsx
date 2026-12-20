import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Download,
  Loader2,
  RotateCw,
  Scissors,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PdfPageItem, PdfSourceDoc } from '../types/slimfile';
import { formatBytes, parsePageRanges, stripFileExtension, triggerBlobDownload } from '../lib/format';
import { buildPdfFromPages, loadPdfForStudio, splitPdfByRanges } from '../lib/pdfEngine';
import { downloadPdfPartsAsZip } from '../lib/zipExport';
import { DropZone } from './DropZone';

interface PdfStudioProps {
  incomingFiles: File[];
  onConsumeIncoming: () => void;
  defaultStripMetadata: boolean;
  onSendToCompress: (file: File) => void;
  onToast: (title: string, description?: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

export function PdfStudio({
  incomingFiles,
  onConsumeIncoming,
  defaultStripMetadata,
  onSendToCompress,
  onToast,
}: PdfStudioProps) {
  const [docsMap, setDocsMap] = useState<Record<string, PdfSourceDoc>>({});
  const [pages, setPages] = useState<PdfPageItem[]>([]);
  const [loadingText, setLoadingText] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [stripMeta, setStripMeta] = useState(defaultStripMetadata);
  const [splitInput, setSplitInput] = useState('');
  const [splitError, setSplitError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const consumedRef = useRef(false);

  const loadFiles = async (files: File[]) => {
    const pdfs = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) {
      onToast('Unsupported file', 'PDF Studio accepts PDF documents only.', 'warning');
      return;
    }

    const skipped = files.length - pdfs.length;
    if (skipped > 0) {
      onToast(
        `Skipped ${skipped} non-PDF ${skipped === 1 ? 'file' : 'files'}`,
        'Drop images in the Compress tab instead.',
        'info'
      );
    }

    for (const file of pdfs) {
      try {
        setLoadingText(`Reading ${file.name}…`);
        const { doc, pages: newPages } = await loadPdfForStudio(file, (cur, total) => {
          setLoadingText(`Rendering ${file.name} (${cur}/${total})…`);
        });
        setDocsMap((prev) => ({ ...prev, [doc.id]: doc }));
        setPages((prev) => [...prev, ...newPages]);
      } catch (err) {
        onToast(
          'Could not open PDF',
          err instanceof Error ? err.message : 'Unexpected error reading PDF.',
          'error'
        );
      }
    }
    setLoadingText(null);
  };

  useEffect(() => {
    if (incomingFiles.length > 0 && !consumedRef.current) {
      consumedRef.current = true;
      loadFiles(incomingFiles).finally(() => {
        consumedRef.current = false;
        onConsumeIncoming();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingFiles]);

  const docList = Object.values(docsMap);
  const selectedPages = pages.filter((p) => p.selected);
  const hasAnyMeta = docList.some((d) => d.metadata.hasAny);

  const primaryBaseName =
    docList.length === 1
      ? stripFileExtension(docList[0].name)
      : docList.length > 1
        ? `${stripFileExtension(docList[0].name)}-merged`
        : 'document';

  const movePage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270 } : p
      )
    );
  };

  const deletePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleSelect = (id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const selectAll = (val: boolean) => {
    setPages((prev) => prev.map((p) => ({ ...p, selected: val })));
  };

  const rotateSelected = () => {
    setPages((prev) =>
      prev.map((p) =>
        p.selected ? { ...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270 } : p
      )
    );
  };

  const deleteSelected = () => {
    setPages((prev) => prev.filter((p) => !p.selected));
  };

  const handleClearAll = () => {
    setDocsMap({});
    setPages([]);
    setSplitInput('');
    setSplitError(null);
  };

  const handleExportMerged = async () => {
    if (pages.length === 0) return;
    try {
      setBusyAction('export');
      const blob = await buildPdfFromPages(docsMap, pages, stripMeta);
      const outName = `${primaryBaseName}.pdf`;
      triggerBlobDownload(blob, outName);
      onToast(
        'PDF exported',
        `${outName} · ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} · ${formatBytes(blob.size)}`,
        'success'
      );
    } catch (err) {
      onToast(
        'Export failed',
        err instanceof Error ? err.message : 'Could not build merged PDF.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendToCompress = async () => {
    if (pages.length === 0) return;
    try {
      setBusyAction('send');
      const blob = await buildPdfFromPages(docsMap, pages, stripMeta);
      const file = new File([blob], `${primaryBaseName}.pdf`, {
        type: 'application/pdf',
      });
      onSendToCompress(file);
    } catch (err) {
      onToast(
        'Could not prepare PDF',
        err instanceof Error ? err.message : 'Unexpected error.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSplit = async () => {
    const parsed = parsePageRanges(splitInput, pages.length);
    if (parsed.error) {
      setSplitError(parsed.error);
      return;
    }
    setSplitError(null);

    try {
      setBusyAction('split');
      const parts = await splitPdfByRanges(docsMap, pages, parsed.groups, stripMeta);
      if (parts.length === 1) {
        const single = parts[0];
        const outName = `${primaryBaseName}-${single.label}.pdf`;
        triggerBlobDownload(single.blob, outName);
        onToast(
          'Split PDF downloaded',
          `${outName} · ${single.pageCount} ${single.pageCount === 1 ? 'page' : 'pages'}`,
          'success'
        );
      } else {
        await downloadPdfPartsAsZip(parts, primaryBaseName);
        onToast(
          `Exported ${parts.length} split PDFs`,
          'Downloaded together as a ZIP archive.',
          'success'
        );
      }
    } catch (err) {
      onToast(
        'Split failed',
        err instanceof Error ? err.message : 'Could not split PDF pages.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio intro */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-balance text-2xl font-semibold tracking-tight text-[var(--fg-primary)] sm:text-3xl">
            PDF Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Merge multiple documents, reorder or rotate pages, split by range, and strip metadata locally.
          </p>
        </div>
        {pages.length > 0 && (
          <p className="font-mono-num text-xs text-[var(--fg-muted)]">
            {docList.length} {docList.length === 1 ? 'file' : 'files'} · {pages.length}{' '}
            {pages.length === 1 ? 'page' : 'pages'}
          </p>
        )}
      </div>

      <DropZone
        compact={pages.length > 0}
        accept="application/pdf,.pdf"
        title={
          pages.length > 0
            ? 'Drop more PDFs to merge into this workspace'
            : 'Drop one or more PDFs to merge, split, or reorder'
        }
        subtitle={
          pages.length > 0
            ? 'Pages append to the end and can be dragged into any order.'
            : 'All page previews and edits stay strictly inside your browser.'
        }
        buttonLabel={pages.length > 0 ? 'Add PDF' : 'Choose PDFs'}
        onFilesSelected={loadFiles}
      />

      {loadingText && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--fg-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
          <span>{loadingText}</span>
        </div>
      )}

      {pages.length > 0 && (
        <>
          {/* Studio Action Bar */}
          <section className="flex flex-col gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectAll(selectedPages.length < pages.length)}
                  className="inline-flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--fg-primary)] hover:bg-[var(--bg-hover)]"
                >
                  {selectedPages.length === pages.length && pages.length > 0
                    ? 'Deselect all'
                    : 'Select all'}
                </button>

                {selectedPages.length > 0 && (
                  <>
                    <span className="font-mono-num px-1 text-xs text-[var(--fg-muted)]">
                      {selectedPages.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={rotateSelected}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--fg-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Rotate
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setStripMeta((v) => !v)}
                  aria-pressed={stripMeta}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    stripMeta
                      ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--fg-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  Strip metadata{hasAnyMeta ? ' (detected)' : ''}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
                >
                  Clear workspace
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSendToCompress}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyAction === 'send' ? 'Preparing…' : 'Send to Compress'}
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleExportMerged}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyAction === 'export'
                    ? 'Exporting…'
                    : docList.length > 1
                      ? 'Download Merged PDF'
                      : 'Download PDF'}
                </button>
              </div>
            </div>

            {/* Split by Range bar */}
            <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3.5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-1 flex-col gap-1.5 sm:max-w-lg">
                <div className="flex items-center gap-2">
                  <Scissors className="h-3.5 w-3.5 shrink-0 text-[var(--fg-muted)]" aria-hidden="true" />
                  <label htmlFor="split-range-input" className="text-xs font-medium text-[var(--fg-secondary)]">
                    Split by page range
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="split-range-input"
                    type="text"
                    placeholder={`e.g. 1-${Math.min(2, pages.length)}, ${Math.min(3, pages.length)}-${pages.length}`}
                    value={splitInput}
                    onChange={(e) => {
                      setSplitInput(e.target.value);
                      if (splitError) setSplitError(null);
                    }}
                    className="font-mono-num h-9 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleSplit}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--fg-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    {busyAction === 'split' ? 'Splitting…' : 'Extract / Split'}
                  </button>
                </div>
                {splitError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{splitError}</p>
                )}
              </div>
              <p className="text-xs text-[var(--fg-muted)] sm:max-w-xs sm:pt-5 sm:text-right">
                Single ranges download as a PDF; multiple comma-separated ranges download bundled in a ZIP.
              </p>
            </div>
          </section>

          {/* Draggable Page Grid */}
          <section
            aria-label="PDF pages"
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
          >
            {pages.map((page, index) => {
              const isDropTarget = dragOverIndex === index && dragIndex !== null && dragIndex !== index;
              return (
                <article
                  key={page.id}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(index);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(index));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIndex !== index) setDragOverIndex(index);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === index) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = dragIndex !== null ? dragIndex : Number(e.dataTransfer.getData('text/plain'));
                    if (Number.isFinite(from)) movePage(from, index);
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group flex flex-col overflow-hidden rounded-xl border bg-[var(--bg-surface)] transition-transform ${
                    isDropTarget
                      ? 'scale-[1.02] border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                      : page.selected
                        ? 'border-[var(--accent)]'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  } ${dragIndex === index ? 'opacity-50' : 'opacity-100'}`}
                >
                  {/* Thumbnail canvas */}
                  <div
                    onClick={() => toggleSelect(page.id)}
                    className="relative flex aspect-[3/4] cursor-grab items-center justify-center overflow-hidden bg-[var(--bg-subtle)] p-2.5 active:cursor-grabbing"
                  >
                    <img
                      src={page.thumbnailUrl}
                      alt={`Page ${index + 1} from ${page.docName}`}
                      draggable={false}
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                      className="max-h-full max-w-full rounded-sm bg-white object-contain shadow-sm transition-transform duration-150"
                    />
                    <button
                      type="button"
                      aria-label={page.selected ? `Deselect page ${index + 1}` : `Select page ${index + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(page.id);
                      }}
                      className={`absolute top-2 left-2 flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                        page.selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-black/25 bg-white/90 text-transparent hover:border-[var(--accent)]'
                      }`}
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Page metadata + controls */}
                  <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-semibold text-[var(--fg-primary)]">
                        {index + 1}
                      </span>
                      <span
                        className="truncate text-[11px] text-[var(--fg-muted)]"
                        title={page.docName}
                      >
                        {docList.length > 1 ? page.docName : `Source p.${page.pageIndex + 1}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-0.5">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => movePage(index, index - 1)}
                          aria-label={`Move page ${index + 1} earlier`}
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)] disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={index === pages.length - 1}
                          onClick={() => movePage(index, index + 1)}
                          aria-label={`Move page ${index + 1} later`}
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)] disabled:opacity-30"
                        >
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => rotatePage(page.id)}
                          aria-label={`Rotate page ${index + 1}`}
                          title="Rotate 90°"
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg-primary)]"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePage(page.id)}
                          aria-label={`Remove page ${index + 1}`}
                          title="Remove page"
                          className="rounded p-1 text-[var(--fg-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
