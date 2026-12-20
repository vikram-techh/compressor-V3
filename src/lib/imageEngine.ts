import UPNG from 'upng-js';
import { CompressionSettings, FileJob, JobOverrides } from '../types/slimfile';
import { getExtensionForMime, getMimeLabel, resolveOutputImageMime } from './format';

export interface ImageInspection {
  width: number;
  height: number;
  hasMetadata: boolean;
  metadataNote?: string;
}

export interface ImageCompressionResult {
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
  formatLabel: string;
  status: 'done' | 'optimal';
  note?: string;
  metadataStripped: boolean;
  targetMissed?: boolean;
}

function readUint16BE(view: DataView, offset: number): number {
  return view.getUint16(offset, false);
}

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

/**
 * Inspect binary headers for real EXIF / XMP / IPTC / text metadata chunks.
 */
export async function detectImageMetadata(
  file: File
): Promise<{ hasMetadata: boolean; note?: string }> {
  try {
    const slice = file.slice(0, Math.min(file.size, 256 * 1024));
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);
    const len = view.byteLength;

    if (len < 12) return { hasMetadata: false };

    // JPEG: SOI = 0xFFD8
    if (view.getUint8(0) === 0xff && view.getUint8(1) === 0xd8) {
      let offset = 2;
      const found: string[] = [];
      while (offset + 4 < len) {
        if (view.getUint8(offset) !== 0xff) break;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
        if (marker >= 0xd0 && marker <= 0xd7) {
          offset += 2;
          continue;
        }
        const segLen = readUint16BE(view, offset + 2);
        if (segLen < 2 || offset + 2 + segLen > len) break;

        if (marker === 0xe1) {
          const sig = readAscii(view, offset + 4, 6);
          if (sig.startsWith('Exif')) {
            if (!found.includes('EXIF')) found.push('EXIF');
          } else {
            const xmpSig = readAscii(view, offset + 4, 28);
            if (xmpSig.includes('adobe.com/xap')) {
              if (!found.includes('XMP')) found.push('XMP');
            }
          }
        } else if (marker === 0xed) {
          if (!found.includes('IPTC')) found.push('IPTC');
        }
        offset += 2 + segLen;
      }
      if (found.length > 0) {
        return { hasMetadata: true, note: found.join(', ') };
      }
      return { hasMetadata: false };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      view.getUint8(0) === 0x89 &&
      view.getUint8(1) === 0x50 &&
      view.getUint8(2) === 0x4e &&
      view.getUint8(3) === 0x47
    ) {
      let offset = 8;
      const found: string[] = [];
      while (offset + 8 <= len) {
        const chunkLen = readUint32BE(view, offset);
        const type = readAscii(view, offset + 4, 4);
        if (type === 'eXIf' && !found.includes('EXIF')) found.push('EXIF');
        if ((type === 'tEXt' || type === 'iTXt' || type === 'zTXt') && !found.includes('Text meta')) {
          found.push('Text meta');
        }
        if (type === 'IDAT' || type === 'IEND') break;
        const next = offset + 12 + chunkLen;
        if (next <= offset || next > len) break;
        offset = next;
      }
      if (found.length > 0) {
        return { hasMetadata: true, note: found.join(', ') };
      }
      return { hasMetadata: false };
    }

    // WebP: RIFF....WEBP
    if (readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WEBP') {
      let offset = 12;
      const found: string[] = [];
      while (offset + 8 <= len) {
        const chunkType = readAscii(view, offset, 4);
        const chunkSize = view.getUint32(offset + 4, true);
        if (chunkType === 'EXIF' && !found.includes('EXIF')) found.push('EXIF');
        if (chunkType === 'XMP ' && !found.includes('XMP')) found.push('XMP');
        const padded = chunkSize + (chunkSize % 2);
        const next = offset + 8 + padded;
        if (next <= offset) break;
        offset = next;
      }
      if (found.length > 0) {
        return { hasMetadata: true, note: found.join(', ') };
      }
      return { hasMetadata: false };
    }

    return { hasMetadata: false };
  } catch {
    return { hasMetadata: false };
  }
}

async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => {
          ctx.drawImage(bitmap, 0, 0, w, h);
        },
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // noop
          }
        },
      };
    } catch {
      // Fallback below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        draw: (ctx, w, h) => {
          ctx.drawImage(img, 0, 0, w, h);
        },
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode this image file. It may be corrupted or unsupported.'));
    };
    img.src = url;
  });
}

export async function inspectImage(file: File): Promise<ImageInspection> {
  const [source, meta] = await Promise.all([
    decodeImageSource(file),
    detectImageMetadata(file),
  ]);
  const width = source.width;
  const height = source.height;
  source.cleanup();
  return {
    width,
    height,
    hasMetadata: meta.hasMetadata,
    metadataNote: meta.note,
  };
}

function computeTargetDimensions(
  srcW: number,
  srcH: number,
  effective: CompressionSettings
): { width: number; height: number; resized: boolean } {
  if (effective.resizeMode === 'percentage') {
    const factor = Math.max(0.05, Math.min(1, effective.scalePercent / 100));
    const width = Math.max(1, Math.round(srcW * factor));
    const height = Math.max(1, Math.round(srcH * factor));
    return { width, height, resized: width !== srcW || height !== srcH };
  }

  if (effective.resizeMode === 'max-dimensions') {
    const maxW = Math.max(16, effective.maxWidth || srcW);
    const maxH = Math.max(16, effective.maxHeight || srcH);
    if (srcW <= maxW && srcH <= maxH) {
      return { width: srcW, height: srcH, resized: false };
    }
    if (effective.keepAspectRatio) {
      const ratio = Math.min(maxW / srcW, maxH / srcH);
      const width = Math.max(1, Math.round(srcW * ratio));
      const height = Math.max(1, Math.round(srcH * ratio));
      return { width, height, resized: width !== srcW || height !== srcH };
    }
    const width = Math.min(srcW, maxW);
    const height = Math.min(srcH, maxH);
    return { width, height, resized: width !== srcW || height !== srcH };
  }

  return { width: srcW, height: srcH, resized: false };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Browser could not encode image as ${getMimeLabel(mime)}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

function encodePngQuantized(
  canvas: HTMLCanvasElement,
  quality: number
): Blob {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not acquire 2D canvas context.');
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height);

  // Copy RGBA bytes to a fresh ArrayBuffer for UPNG
  const rgba = new Uint8Array(imgData.data.length);
  rgba.set(imgData.data);

  // Map quality 1..100 -> palette size: >=96 lossless (0), else 16..256 colors
  let cnum = 0;
  if (quality < 96) {
    cnum = Math.round(16 + ((quality / 95) * 240));
    cnum = Math.max(16, Math.min(256, cnum));
  }

  const encoded = UPNG.encode([rgba.buffer], width, height, cnum);
  return new Blob([encoded], { type: 'image/png' });
}

function renderToCanvas(
  source: { draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void },
  width: number,
  height: number,
  outputMime: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D rendering is unavailable in this browser.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Composite transparent regions onto white for JPEG so they never turn black
  if (outputMime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  source.draw(ctx, width, height);
  return canvas;
}

export function mergeEffectiveSettings(
  global: CompressionSettings,
  overrides?: JobOverrides
): CompressionSettings {
  if (!overrides) return global;
  return { ...global, ...overrides };
}

export async function compressImage(
  job: FileJob,
  globalSettings: CompressionSettings,
  onProgress: (progress: number, stage: string) => void
): Promise<ImageCompressionResult> {
  const settings = mergeEffectiveSettings(globalSettings, job.overrides);
  const targetMime = resolveOutputImageMime(job.mimeType, job.name, settings.outputFormat);
  const inputCanonicalMime = resolveOutputImageMime(job.mimeType, job.name, 'keep');
  const formatChanged = targetMime !== inputCanonicalMime;

  onProgress(12, 'Decoding image');
  const source = await decodeImageSource(job.file);

  try {
    const initialDims = computeTargetDimensions(source.width, source.height, settings);
    let curW = initialDims.width;
    let curH = initialDims.height;

    const encodeAt = async (w: number, h: number, q: number): Promise<Blob> => {
      const canvas = renderToCanvas(source, w, h, targetMime);
      if (targetMime === 'image/png') {
        try {
          return encodePngQuantized(canvas, q);
        } catch {
          return canvasToBlob(canvas, 'image/png');
        }
      }
      const normQ = Math.max(0.08, Math.min(1, q / 100));
      return canvasToBlob(canvas, targetMime, normQ);
    };

    onProgress(40, settings.targetSizeEnabled ? 'Fitting target size' : 'Optimizing pixels');

    let bestBlob: Blob;
    let targetMissed = false;

    if (settings.targetSizeEnabled && settings.targetSizeKB > 0) {
      const maxBytes = settings.targetSizeKB * 1024;
      let attempts = 0;
      let found: Blob | null = null;
      let smallestBlob: Blob | null = null;
      let smallestDims = { width: curW, height: curH };

      const maxScaleRounds = settings.allowDownscaleForTarget ? 5 : 1;

      for (let scaleRound = 0; scaleRound < maxScaleRounds; scaleRound++) {
        // Quick check at user's chosen quality first
        const highQ = Math.min(95, settings.quality);
        const topTry = await encodeAt(curW, curH, highQ);
        if (!smallestBlob || topTry.size < smallestBlob.size) {
          smallestBlob = topTry;
          smallestDims = { width: curW, height: curH };
        }
        if (topTry.size <= maxBytes) {
          found = topTry;
          break;
        }

        // Binary search quality between floor and highQ
        let lo = targetMime === 'image/png' ? 12 : 16;
        let hi = highQ - 1;
        let bestUnder: Blob | null = null;

        while (lo <= hi && attempts < 7) {
          attempts++;
          const mid = Math.round((lo + hi) / 2);
          onProgress(
            Math.min(84, 38 + Math.round((scaleRound * 12) + attempts * 4)),
            `Fitting under ${settings.targetSizeKB} KB`
          );
          const candidate = await encodeAt(curW, curH, mid);
          if (!smallestBlob || candidate.size < smallestBlob.size) {
            smallestBlob = candidate;
            smallestDims = { width: curW, height: curH };
          }
          if (candidate.size <= maxBytes) {
            bestUnder = candidate;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }

        if (bestUnder) {
          found = bestUnder;
          break;
        }

        if (!settings.allowDownscaleForTarget || curW <= 320 || curH <= 320) {
          break;
        }

        curW = Math.max(160, Math.round(curW * 0.82));
        curH = Math.max(160, Math.round(curH * 0.82));
        attempts = 0;
      }

      if (found) {
        bestBlob = found;
      } else {
        bestBlob = smallestBlob!;
        curW = smallestDims.width;
        curH = smallestDims.height;
        targetMissed = bestBlob.size > maxBytes;
      }
    } else {
      bestBlob = await encodeAt(curW, curH, settings.quality);
      // If PNG quantization produced something larger, also try native canvas PNG
      if (targetMime === 'image/png' && bestBlob.size >= job.originalSize) {
        const canvas = renderToCanvas(source, curW, curH, 'image/png');
        const fallbackPng = await canvasToBlob(canvas, 'image/png');
        if (fallbackPng.size < bestBlob.size) {
          bestBlob = fallbackPng;
        }
      }
    }

    onProgress(92, 'Comparing size');

    const forceKeepResult =
      formatChanged ||
      initialDims.resized ||
      (settings.stripMetadata && job.hasMetadata) ||
      (settings.targetSizeEnabled && bestBlob.size < job.originalSize);

    // No-inflation guarantee when user didn't force conversion, resize, or metadata strip
    if (!forceKeepResult && bestBlob.size >= job.originalSize) {
      return {
        blob: job.file,
        width: source.width,
        height: source.height,
        mimeType: job.mimeType || inputCanonicalMime,
        extension: getExtensionForMime(job.mimeType || inputCanonicalMime),
        formatLabel: getMimeLabel(job.mimeType || inputCanonicalMime),
        status: 'optimal',
        note: 'Already well compressed — kept original bytes to avoid inflating size.',
        metadataStripped: false,
        targetMissed,
      };
    }

    const noteParts: string[] = [];
    if (targetMissed && settings.targetSizeEnabled) {
      noteParts.push(`Best achievable was larger than ${settings.targetSizeKB} KB.`);
    }
    if (bestBlob.size >= job.originalSize && forceKeepResult) {
      if (formatChanged) noteParts.push(`Converted to ${getMimeLabel(targetMime)} as requested.`);
      else if (settings.stripMetadata && job.hasMetadata) noteParts.push('Metadata removed cleanly.');
    }

    return {
      blob: bestBlob,
      width: curW,
      height: curH,
      mimeType: targetMime,
      extension: getExtensionForMime(targetMime),
      formatLabel: getMimeLabel(targetMime),
      status: bestBlob.size < job.originalSize ? 'done' : 'optimal',
      note: noteParts.length > 0 ? noteParts.join(' ') : undefined,
      metadataStripped: settings.stripMetadata && job.hasMetadata,
      targetMissed,
    };
  } finally {
    source.cleanup();
  }
}
