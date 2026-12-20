import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { DropZone } from './components/DropZone';
import { PresetToolbar } from './components/PresetToolbar';
import { BatchSummaryBar } from './components/BatchSummaryBar';
import { FileQueue } from './components/FileQueue';
import { ComparisonModal } from './components/ComparisonModal';
import { PdfStudio } from './components/PdfStudio';
import { SettingsModal } from './components/SettingsModal';
import { ToastStack } from './components/ToastStack';
import {
  ActiveView,
  CompressionSettings,
  DEFAULT_SETTINGS,
  FileJob,
  JobOverrides,
  PRESET_CONFIGS,
  PresetId,
  ThemeMode,
  ToastItem,
} from './types/slimfile';
import {
  buildOutputFilename,
  detectFileKind,
  triggerBlobDownload,
  uid,
} from './lib/format';
import { compressImage, inspectImage } from './lib/imageEngine';
import { compressPdf, inspectPdf } from './lib/pdfEngine';
import { downloadJobsAsZip } from './lib/zipExport';

const THEME_STORAGE_KEY = 'slimfile-theme';
const SETTINGS_STORAGE_KEY = 'slimfile-settings-v1';
const MAX_CONCURRENCY = 3;

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function loadInitialSettings(): CompressionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CompressionSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function revokeJobUrls(job: FileJob, includeOriginal = true): void {
  if (job.resultUrl && job.resultUrl !== job.originalUrl) {
    URL.revokeObjectURL(job.resultUrl);
  }
  if (includeOriginal) {
    if (job.originalUrl) URL.revokeObjectURL(job.originalUrl);
    if (job.thumbnailUrl && job.thumbnailUrl.startsWith('blob:')) {
      URL.revokeObjectURL(job.thumbnailUrl);
    }
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [activeView, setActiveView] = useState<ActiveView>('compress');
  const [settings, setSettings] = useState<CompressionSettings>(loadInitialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [jobs, setJobs] = useState<FileJob[]>([]);
  const jobsRef = useRef<FileJob[]>([]);
  jobsRef.current = jobs;

  const settingsRef = useRef<CompressionSettings>(settings);
  settingsRef.current = settings;

  const [comparingJobId, setComparingJobId] = useState<string | null>(null);
  const [studioIncomingFiles, setStudioIncomingFiles] = useState<File[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Apply theme class & persist
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Prevent browser navigating away when dropping outside the zone
  useEffect(() => {
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  // Revoke any remaining blob URLs on unmount
  useEffect(() => {
    return () => {
      jobsRef.current.forEach((job) => revokeJobUrls(job, true));
    };
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastItem['tone'] = 'info') => {
      const id = uid('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateJob = useCallback((id: string, patch: Partial<FileJob>) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === id ? { ...j, ...patch } : j))
    );
  }, []);

  const runSingleJob = useCallback(
    async (jobId: string, overrideSettings?: CompressionSettings) => {
      const target = jobsRef.current.find((j) => j.id === jobId);
      if (!target) return;

      const activeSettings = overrideSettings || settingsRef.current;

      // Revoke old result URL before re-encoding
      if (target.resultUrl && target.resultUrl !== target.originalUrl) {
        URL.revokeObjectURL(target.resultUrl);
      }

      updateJob(jobId, {
        status: 'processing',
        progress: 6,
        stage: 'Starting',
        error: undefined,
        note: undefined,
        settingsDirty: false,
      });

      const onProgress = (progress: number, stage: string) => {
        updateJob(jobId, { progress, stage });
      };

      try {
        if (target.kind === 'image') {
          const res = await compressImage(target, activeSettings, onProgress);
          const resultUrl =
            res.blob === target.file ? target.originalUrl : URL.createObjectURL(res.blob);

          updateJob(jobId, {
            status: res.status,
            progress: 100,
            stage: 'Complete',
            resultBlob: res.blob,
            resultUrl,
            resultSize: res.blob.size,
            resultMimeType: res.mimeType,
            resultExtension: res.extension,
            resultFormatLabel: res.formatLabel,
            resultWidth: res.width,
            resultHeight: res.height,
            metadataStripped: res.metadataStripped,
            targetMissed: res.targetMissed,
            note: res.note,
            settingsDirty: false,
          });
        } else {
          const res = await compressPdf(target, activeSettings, onProgress);
          const resultUrl =
            res.blob === target.file ? target.originalUrl : URL.createObjectURL(res.blob);

          updateJob(jobId, {
            status: res.status,
            progress: 100,
            stage: 'Complete',
            resultBlob: res.blob,
            resultUrl,
            resultSize: res.blob.size,
            resultMimeType: 'application/pdf',
            resultExtension: 'pdf',
            resultFormatLabel: 'PDF',
            metadataStripped: res.metadataStripped,
            usedRasterPdf: res.usedRasterPdf,
            targetMissed: res.targetMissed,
            note: res.note,
            settingsDirty: false,
          });
        }
      } catch (err) {
        updateJob(jobId, {
          status: 'error',
          progress: 0,
          stage: 'Failed',
          error: err instanceof Error ? err.message : 'Compression failed unexpectedly.',
        });
      }
    },
    [updateJob]
  );

  const runBatch = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const queue = [...ids];
      const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, queue.length) }, async () => {
        while (queue.length > 0) {
          const nextId = queue.shift();
          if (!nextId) break;
          await runSingleJob(nextId);
        }
      });
      await Promise.all(workers);
    },
    [runSingleJob]
  );

  const handleFilesAdded = useCallback(
    async (incoming: File[]) => {
      const supported: Array<{ file: File; kind: 'image' | 'pdf' }> = [];
      let skipped = 0;

      for (const file of incoming) {
        const kind = detectFileKind(file);
        if (!kind) {
          skipped++;
          continue;
        }
        supported.push({ file, kind });
      }

      if (skipped > 0) {
        pushToast(
          `Skipped ${skipped} unsupported ${skipped === 1 ? 'file' : 'files'}`,
          'Supported formats: JPG, PNG, WebP, GIF, BMP, and PDF.',
          'warning'
        );
      }

      if (supported.length === 0) return;

      const baseTime = Date.now();
      const newJobs: FileJob[] = supported.map(({ file, kind }, idx) => {
        const originalUrl = URL.createObjectURL(file);
        return {
          id: uid('job'),
          file,
          kind,
          name: file.name,
          mimeType: file.type || (kind === 'pdf' ? 'application/pdf' : ''),
          originalSize: file.size,
          originalUrl,
          thumbnailUrl: kind === 'image' ? originalUrl : undefined,
          hasMetadata: false,
          addedAt: baseTime + idx,
          status: 'idle',
          progress: 0,
          stage: 'Inspecting',
        };
      });

      setJobs((prev) => [...prev, ...newJobs]);

      // Inspect metadata & dimensions/thumbnails in parallel
      const inspectIds: string[] = [];
      await Promise.all(
        newJobs.map(async (job) => {
          try {
            if (job.kind === 'image') {
              const info = await inspectImage(job.file);
              updateJob(job.id, {
                width: info.width,
                height: info.height,
                hasMetadata: info.hasMetadata,
                metadataNote: info.metadataNote,
                stage: 'Ready',
              });
              inspectIds.push(job.id);
            } else {
              const info = await inspectPdf(job.file);
              if (info.encrypted) {
                updateJob(job.id, {
                  status: 'error',
                  pageCount: info.pageCount,
                  error: 'Password-protected PDFs cannot be compressed locally.',
                  stage: 'Encrypted',
                });
              } else {
                updateJob(job.id, {
                  pageCount: info.pageCount,
                  thumbnailUrl: info.thumbnailUrl,
                  hasMetadata: info.hasMetadata,
                  metadataNote: info.metadataNote,
                  stage: 'Ready',
                });
                inspectIds.push(job.id);
              }
            }
          } catch (err) {
            updateJob(job.id, {
              status: 'error',
              error: err instanceof Error ? err.message : 'Could not inspect this file.',
              stage: 'Error',
            });
          }
        })
      );

      if (settingsRef.current.autoCompress && inspectIds.length > 0) {
        await runBatch(inspectIds);
      }
    },
    [pushToast, runBatch, updateJob]
  );

  const handleUpdateSettings = useCallback((patch: Partial<CompressionSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    const affectsOutput =
      'outputFormat' in patch ||
      'quality' in patch ||
      'resizeMode' in patch ||
      'maxWidth' in patch ||
      'maxHeight' in patch ||
      'scalePercent' in patch ||
      'targetSizeEnabled' in patch ||
      'targetSizeKB' in patch ||
      'allowDownscaleForTarget' in patch ||
      'stripMetadata' in patch ||
      'pdfMode' in patch ||
      'pdfDpi' in patch ||
      'pdfImageQuality' in patch;

    if (affectsOutput) {
      setJobs((prev) =>
        prev.map((j) =>
          j.status === 'done' || j.status === 'optimal'
            ? { ...j, settingsDirty: true }
            : j
        )
      );
    }
  }, []);

  const handleApplyPreset = useCallback((preset: Exclude<PresetId, 'custom'>) => {
    const cfg = PRESET_CONFIGS[preset];
    setSettings((prev) => ({
      ...prev,
      preset,
      ...cfg.values,
    }));
    setJobs((prev) =>
      prev.map((j) =>
        j.status === 'done' || j.status === 'optimal'
          ? { ...j, settingsDirty: true }
          : j
      )
    );
  }, []);

  const handleUpdateJobOverrides = useCallback(
    (id: string, overrides: JobOverrides | undefined) => {
      updateJob(id, { overrides, settingsDirty: true });
    },
    [updateJob]
  );

  const handleDownloadSingle = useCallback(
    (job: FileJob) => {
      if (!job.resultBlob) return;
      const filename = buildOutputFilename(
        job.name,
        settings.filenameSuffix,
        job.resultExtension
      );
      triggerBlobDownload(job.resultBlob, filename);
    },
    [settings.filenameSuffix]
  );

  const handleDownloadZip = useCallback(async () => {
    try {
      setIsZipping(true);
      const count = await downloadJobsAsZip(jobsRef.current, settings.filenameSuffix);
      pushToast(
        `Downloaded ${count} ${count === 1 ? 'file' : 'files'}`,
        'Packed locally into compressor-v3-files.zip.',
        'success'
      );
    } catch (err) {
      pushToast(
        'ZIP export failed',
        err instanceof Error ? err.message : 'Could not create archive.',
        'error'
      );
    } finally {
      setIsZipping(false);
    }
  }, [pushToast, settings.filenameSuffix]);

  const handleRemoveJob = useCallback((id: string) => {
    setJobs((prev) => {
      const target = prev.find((j) => j.id === id);
      if (target) revokeJobUrls(target, true);
      return prev.filter((j) => j.id !== id);
    });
    setComparingJobId((cur) => (cur === id ? null : cur));
  }, []);

  const handleClearDone = useCallback(() => {
    setJobs((prev) => {
      prev.forEach((j) => {
        if (j.status === 'done' || j.status === 'optimal') revokeJobUrls(j, true);
      });
      return prev.filter((j) => j.status !== 'done' && j.status !== 'optimal');
    });
  }, []);

  const handleClearAll = useCallback(() => {
    jobsRef.current.forEach((j) => revokeJobUrls(j, true));
    setJobs([]);
    setComparingJobId(null);
  }, []);

  const handleOpenPdfInStudio = useCallback((job: FileJob) => {
    setStudioIncomingFiles([job.file]);
    setActiveView('pdf-studio');
  }, []);

  const handleSendFromStudio = useCallback(
    (file: File) => {
      setActiveView('compress');
      pushToast('Added PDF to Compress queue', file.name, 'info');
      void handleFilesAdded([file]);
    },
    [handleFilesAdded, pushToast]
  );

  const isProcessing = jobs.some((j) => j.status === 'processing');
  const hasDirtyJobs = jobs.some((j) => j.settingsDirty);
  const comparingJob = comparingJobId ? jobs.find((j) => j.id === comparingJobId) || null : null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--fg-primary)]">
      <Header
        activeView={activeView}
        theme={theme}
        onSelectView={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeView === 'compress' ? (
          <div className="space-y-5">
            {/* Compact header band */}
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-display text-balance text-2xl font-semibold tracking-tight text-[var(--fg-primary)] sm:text-3xl">
                  Compress images & PDFs
                </h1>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Fast local processing in your browser · Zero uploads · Works offline across devices
                </p>
              </div>
              {jobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveView('pdf-studio')}
                  className="self-start text-xs font-medium text-[var(--accent)] hover:underline sm:self-auto"
                >
                  Need to merge or split PDFs?
                </button>
              )}
            </div>

            <PresetToolbar
              settings={settings}
              onUpdate={handleUpdateSettings}
              onApplyPreset={handleApplyPreset}
              disabled={isProcessing}
            />

            <DropZone
              compact={jobs.length > 0}
              accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,application/pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.pdf"
              title={
                jobs.length > 0
                  ? 'Drop more images or PDFs to add to this batch'
                  : 'Drag & drop images or PDFs to compress'
              }
              subtitle={
                jobs.length > 0
                  ? 'Files inherit the active preset and can be tuned individually.'
                  : 'Bulk process dozens of files privately without leaving your device.'
              }
              buttonLabel={jobs.length > 0 ? 'Add files' : 'Select files'}
              onFilesSelected={handleFilesAdded}
            />

            {jobs.length > 0 ? (
              <>
                <BatchSummaryBar
                  jobs={jobs}
                  isProcessing={isProcessing}
                  hasDirtyJobs={hasDirtyJobs}
                  isZipping={isZipping}
                  onCompressPending={() =>
                    void runBatch(
                      jobs.filter((j) => j.status === 'idle' || j.status === 'error').map((j) => j.id)
                    )
                  }
                  onRecompressAll={() => void runBatch(jobs.map((j) => j.id))}
                  onDownloadZip={() => void handleDownloadZip()}
                  onClearDone={handleClearDone}
                  onClearAll={handleClearAll}
                />

                <FileQueue
                  jobs={jobs}
                  globalSettings={settings}
                  onUpdateOverrides={handleUpdateJobOverrides}
                  onCompressSingle={(id) => void runSingleJob(id)}
                  onDownloadSingle={handleDownloadSingle}
                  onRemoveJob={handleRemoveJob}
                  onCompareJob={(job) => setComparingJobId(job.id)}
                  onOpenPdfInStudio={handleOpenPdfInStudio}
                />
              </>
            ) : (
              /* Clean unboxed capability strip below zero-state drop zone */
              <section
                aria-label="Key capabilities"
                className="grid gap-8 border-t border-[var(--border-hairline)] pt-8 sm:grid-cols-3"
              >
                <div className="space-y-1.5">
                  <h2 className="font-display text-sm font-semibold text-[var(--fg-primary)]">
                    01. Smart image control
                  </h2>
                  <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                    Convert between JPG, PNG, and WebP, resize dimensions, hit exact KB ceilings, strip EXIF tags, and inspect quality with a before/after slider.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-display text-sm font-semibold text-[var(--fg-primary)]">
                    02. Complete PDF toolkit
                  </h2>
                  <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                    Choose lossless optimization to keep text selectable or deep raster mode for scans. Open PDF Studio to merge, split by range, rotate, and reorder pages.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-display text-sm font-semibold text-[var(--fg-primary)]">
                    03. Bulk export, zero uploads
                  </h2>
                  <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                    Every byte is processed locally on your device for speed and privacy. Filter large batches, avoid size inflation automatically, and download everything as one ZIP.
                  </p>
                </div>
              </section>
            )}
          </div>
        ) : (
          <PdfStudio
            incomingFiles={studioIncomingFiles}
            onConsumeIncoming={() => setStudioIncomingFiles([])}
            defaultStripMetadata={settings.stripMetadata}
            onSendToCompress={handleSendFromStudio}
            onToast={pushToast}
          />
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)]">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-4 text-xs text-[var(--fg-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2">
            <img
              src="/assets/aistudio/Gemini_Generated_Image_a4a168b0c2dcc0de_42aeaee1.png"
              alt=""
              className="h-4 w-4 shrink-0 rounded object-cover"
            />
            <span>Compressor V3 · Local-first image & PDF compression</span>
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="font-medium text-[var(--fg-secondary)] hover:text-[var(--fg-primary)] sm:hidden"
            >
              Preferences
            </button>
            <span>Files remain on your device</span>
          </div>
        </div>
      </footer>

      <ComparisonModal
        job={comparingJob}
        onClose={() => setComparingJobId(null)}
        onDownload={handleDownloadSingle}
      />

      <SettingsModal
        open={settingsOpen}
        theme={theme}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSetTheme={setTheme}
        onUpdate={handleUpdateSettings}
        onResetDefaults={() => {
          setSettings(DEFAULT_SETTINGS);
          pushToast('Preferences reset', 'Restored default Balanced preset.', 'info');
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
