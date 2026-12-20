import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  CompressionSettings,
  FileJob,
  PdfMetadataSummary,
  PdfPageItem,
  PdfSourceDoc,
} from '../types/slimfile';
import { ParsedRangeGroup, uid } from './format';
import { mergeEffectiveSettings } from './imageEngine';

let workerConfigured = false;
function ensurePdfWorker(): void {
  if (!workerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

export interface PdfInspection {
  pageCount: number;
  thumbnailUrl?: string;
  metadata: PdfMetadataSummary;
  hasMetadata: boolean;
  metadataNote?: string;
  encrypted?: boolean;
}

export interface PdfCompressionResult {
  blob: Blob;
  status: 'done' | 'optimal';
  note?: string;
  metadataStripped: boolean;
  usedRasterPdf: boolean;
  targetMissed?: boolean;
}

function readMetadataSummary(doc: PDFDocument): PdfMetadataSummary {
  const title = doc.getTitle() || undefined;
  const author = doc.getAuthor() || undefined;
  const subject = doc.getSubject() || undefined;
  const keywords = doc.getKeywords() || undefined;
  const creator = doc.getCreator() || undefined;
  const producer = doc.getProducer() || undefined;
  const hasAny = Boolean(title || author || subject || keywords || creator || producer);
  return { title, author, subject, keywords, creator, producer, hasAny };
}

function formatMetadataNote(meta: PdfMetadataSummary): string | undefined {
  const keys: string[] = [];
  if (meta.title) keys.push('Title');
  if (meta.author) keys.push('Author');
  if (meta.subject) keys.push('Subject');
  if (meta.keywords) keys.push('Keywords');
  if (meta.creator) keys.push('Creator');
  if (meta.producer) keys.push('Producer');
  if (keys.length === 0) return undefined;
  return keys.slice(0, 3).join(', ') + (keys.length > 3 ? ` +${keys.length - 3}` : '');
}

function stripPdfMetadata(doc: PDFDocument): void {
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
}

async function renderPdfPageDataUrl(
  pdfProxy: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  targetWidthPx: number,
  quality = 0.8
): Promise<{ dataUrl: string; aspectRatio: number }> {
  const page = await pdfProxy.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = targetWidthPx / Math.max(1, baseViewport.width);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable for PDF preview.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const aspectRatio = baseViewport.width / Math.max(1, baseViewport.height);
  page.cleanup();
  return { dataUrl, aspectRatio };
}

export async function inspectPdf(file: File): Promise<PdfInspection> {
  const rawBuffer = await file.arrayBuffer();
  const bytesForLib = new Uint8Array(rawBuffer.slice(0));

  let pageCount = 0;
  let metadata: PdfMetadataSummary = { hasAny: false };
  let encrypted = false;

  try {
    const doc = await PDFDocument.load(bytesForLib, { updateMetadata: false });
    pageCount = doc.getPageCount();
    metadata = readMetadataSummary(doc);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.toLowerCase().includes('encrypt')) {
      encrypted = true;
    } else {
      throw new Error('Could not read this PDF file. It may be corrupted.');
    }
  }

  let thumbnailUrl: string | undefined;
  if (!encrypted) {
    try {
      ensurePdfWorker();
      const task = pdfjsLib.getDocument({ data: new Uint8Array(rawBuffer.slice(0)) });
      const pdfProxy = await task.promise;
      pageCount = pageCount || pdfProxy.numPages;
      const thumb = await renderPdfPageDataUrl(pdfProxy, 1, 180, 0.72);
      thumbnailUrl = thumb.dataUrl;
      await task.destroy();
    } catch {
      // Non-fatal: PDF row still works without thumbnail
    }
  }

  return {
    pageCount,
    thumbnailUrl,
    metadata,
    hasMetadata: metadata.hasAny,
    metadataNote: formatMetadataNote(metadata),
    encrypted,
  };
}

async function optimizePdfSmart(
  rawBuffer: ArrayBuffer,
  stripMeta: boolean
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(new Uint8Array(rawBuffer.slice(0)), {
    updateMetadata: false,
  });
  if (stripMeta) {
    stripPdfMetadata(doc);
  }
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

async function compressPdfRaster(
  rawBuffer: ArrayBuffer,
  dpi: number,
  imageQuality: number,
  stripMeta: boolean,
  onProgress: (p: number, stage: string) => void
): Promise<Uint8Array> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(rawBuffer.slice(0)) });
  const pdfProxy = await loadingTask.promise;

  try {
    const outDoc = await PDFDocument.create();
    const total = pdfProxy.numPages;
    const scale = Math.max(0.75, Math.min(3, dpi / 72));
    const q = Math.max(0.2, Math.min(0.95, imageQuality / 100));

    for (let i = 1; i <= total; i++) {
      onProgress(
        18 + Math.round((i / total) * 68),
        `Compressing page ${i} of ${total}`
      );
      const page = await pdfProxy.getPage(i);
      const ptViewport = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderViewport.width));
      canvas.height = Math.max(1, Math.round(renderViewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable for PDF raster compression.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport: renderViewport,
      }).promise;

      const jpegBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode PDF page image.'))),
          'image/jpeg',
          q
        );
      });

      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpegBytes);
      const outPage = outDoc.addPage([ptViewport.width, ptViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: ptViewport.width,
        height: ptViewport.height,
      });

      page.cleanup();
    }

    if (stripMeta) {
      stripPdfMetadata(outDoc);
    }

    return await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  } finally {
    await loadingTask.destroy();
  }
}

export async function compressPdf(
  job: FileJob,
  globalSettings: CompressionSettings,
  onProgress: (progress: number, stage: string) => void
): Promise<PdfCompressionResult> {
  const settings = mergeEffectiveSettings(globalSettings, job.overrides);
  onProgress(10, 'Reading PDF');

  const rawBuffer = await job.file.arrayBuffer();
  let bestBytes: Uint8Array;
  let usedRasterPdf = false;
  let targetMissed = false;

  if (settings.pdfMode === 'raster') {
    usedRasterPdf = true;
    bestBytes = await compressPdfRaster(
      rawBuffer,
      settings.pdfDpi,
      settings.pdfImageQuality,
      settings.stripMetadata,
      onProgress
    );

    if (settings.targetSizeEnabled && settings.targetSizeKB > 0) {
      const maxBytes = settings.targetSizeKB * 1024;
      let curDpi = settings.pdfDpi;
      let curQ = settings.pdfImageQuality;
      let tries = 0;

      while (bestBytes.byteLength > maxBytes && tries < 3) {
        tries++;
        curQ = Math.max(32, curQ - 16);
        if (settings.allowDownscaleForTarget) {
          curDpi = Math.max(72, Math.round(curDpi * 0.78));
        }
        onProgress(76 + tries * 5, `Fitting under ${settings.targetSizeKB} KB`);
        const nextBytes = await compressPdfRaster(
          rawBuffer,
          curDpi,
          curQ,
          settings.stripMetadata,
          () => {}
        );
        if (nextBytes.byteLength < bestBytes.byteLength) {
          bestBytes = nextBytes;
        }
      }
      targetMissed = bestBytes.byteLength > maxBytes;
    }
  } else {
    onProgress(38, 'Optimizing object streams');
    try {
      bestBytes = await optimizePdfSmart(rawBuffer, settings.stripMetadata);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('encrypt')) {
        throw new Error('This PDF is password-protected and cannot be modified locally.');
      }
      throw new Error('Failed to optimize PDF structure.');
    }

    // If user enabled a hard target size and smart lossless didn't reach it, try raster fallback
    if (
      settings.targetSizeEnabled &&
      settings.targetSizeKB > 0 &&
      bestBytes.byteLength > settings.targetSizeKB * 1024
    ) {
      onProgress(52, `Target ${settings.targetSizeKB} KB requires page compression`);
      const rasterBytes = await compressPdfRaster(
        rawBuffer,
        Math.min(settings.pdfDpi, 120),
        Math.min(settings.pdfImageQuality, 65),
        settings.stripMetadata,
        onProgress
      );
      if (rasterBytes.byteLength < bestBytes.byteLength) {
        bestBytes = rasterBytes;
        usedRasterPdf = true;
      }
      targetMissed = bestBytes.byteLength > settings.targetSizeKB * 1024;
    }
  }

  onProgress(94, 'Finalizing PDF');
  const outBlob = new Blob([new Uint8Array(bestBytes)], { type: 'application/pdf' });

  const mustKeep = settings.stripMetadata && job.hasMetadata;
  if (!mustKeep && outBlob.size >= job.originalSize) {
    return {
      blob: job.file,
      status: 'optimal',
      note:
        settings.pdfMode === 'smart'
          ? 'Already optimal losslessly. Switch to Deep Raster mode in settings for heavier reduction.'
          : 'Already well compressed — kept original PDF.',
      metadataStripped: false,
      usedRasterPdf: false,
      targetMissed,
    };
  }

  const notes: string[] = [];
  if (usedRasterPdf) {
    notes.push('Pages re-encoded for maximum savings.');
  }
  if (targetMissed && settings.targetSizeEnabled) {
    notes.push(`Best achievable was larger than ${settings.targetSizeKB} KB.`);
  }

  return {
    blob: outBlob,
    status: outBlob.size < job.originalSize ? 'done' : 'optimal',
    note: notes.length > 0 ? notes.join(' ') : undefined,
    metadataStripped: settings.stripMetadata && job.hasMetadata,
    usedRasterPdf,
    targetMissed,
  };
}

export async function loadPdfForStudio(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<{ doc: PdfSourceDoc; pages: PdfPageItem[] }> {
  const rawBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer.slice(0));

  let metadata: PdfMetadataSummary = { hasAny: false };
  let pageCount = 0;

  try {
    const libDoc = await PDFDocument.load(bytes.slice(0), { updateMetadata: false });
    pageCount = libDoc.getPageCount();
    metadata = readMetadataSummary(libDoc);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('encrypt')) {
      throw new Error(`"${file.name}" is password-protected and cannot be opened.`);
    }
    throw new Error(`Could not read "${file.name}". Please ensure it is a valid PDF.`);
  }

  ensurePdfWorker();
  const task = pdfjsLib.getDocument({ data: bytes.slice(0) });
  const pdfProxy = await task.promise;
  const docId = uid('pdfdoc');

  const pages: PdfPageItem[] = [];
  try {
    const total = pdfProxy.numPages;
    pageCount = total;
    for (let i = 1; i <= total; i++) {
      onProgress?.(i, total);
      const { dataUrl, aspectRatio } = await renderPdfPageDataUrl(pdfProxy, i, 260, 0.72);
      pages.push({
        id: uid('pg'),
        docId,
        docName: file.name,
        pageIndex: i - 1,
        thumbnailUrl: dataUrl,
        rotation: 0,
        selected: false,
        aspectRatio,
      });
    }
  } finally {
    await task.destroy();
  }

  return {
    doc: {
      id: docId,
      name: file.name,
      fileSize: file.size,
      bytes,
      pageCount,
      metadata,
    },
    pages,
  };
}

export async function buildPdfFromPages(
  docsMap: Record<string, PdfSourceDoc>,
  pages: PdfPageItem[],
  stripMeta: boolean
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('There are no pages to export.');
  }

  const outDoc = await PDFDocument.create();
  const loadedDocs = new Map<string, PDFDocument>();

  for (const pageItem of pages) {
    const source = docsMap[pageItem.docId];
    if (!source) continue;

    let srcLibDoc = loadedDocs.get(pageItem.docId);
    if (!srcLibDoc) {
      srcLibDoc = await PDFDocument.load(source.bytes.slice(0), { updateMetadata: false });
      loadedDocs.set(pageItem.docId, srcLibDoc);
    }

    const [copiedPage] = await outDoc.copyPages(srcLibDoc, [pageItem.pageIndex]);
    if (pageItem.rotation !== 0) {
      const existingAngle = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((existingAngle + pageItem.rotation) % 360));
    }
    outDoc.addPage(copiedPage);
  }

  if (stripMeta) {
    stripPdfMetadata(outDoc);
  }

  const saved = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
}

export async function splitPdfByRanges(
  docsMap: Record<string, PdfSourceDoc>,
  pages: PdfPageItem[],
  groups: ParsedRangeGroup[],
  stripMeta: boolean
): Promise<Array<{ label: string; blob: Blob; pageCount: number }>> {
  const results: Array<{ label: string; blob: Blob; pageCount: number }> = [];

  for (const group of groups) {
    const subset = group.indices
      .map((idx) => pages[idx])
      .filter((p): p is PdfPageItem => Boolean(p));
    if (subset.length === 0) continue;
    const blob = await buildPdfFromPages(docsMap, subset, stripMeta);
    results.push({ label: group.label, blob, pageCount: subset.length });
  }

  return results;
}
