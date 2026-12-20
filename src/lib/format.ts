import { FileKind, ImageOutputFormat } from '../types/slimfile';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatBytes(bytes: number | undefined, decimals = 1): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  if (i === 0) return `${Math.round(val)} B`;
  const fixed = val >= 100 ? 0 : decimals;
  return `${val.toFixed(fixed)} ${units[i]}`;
}

export function getSavingsPercent(original: number, compressed: number | undefined): number {
  if (!compressed || original <= 0) return 0;
  return ((original - compressed) / original) * 100;
}

export function formatPercent(value: number): string {
  const abs = Math.abs(value);
  if (abs < 0.05) return '0%';
  return `${value > 0 ? '-' : '+'}${abs >= 10 ? abs.toFixed(0) : abs.toFixed(1)}%`;
}

export function detectFileKind(file: File): FileKind | null {
  const type = (file.type || '').toLowerCase();
  const ext = getFileExtension(file.name);

  if (type === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (
    type.startsWith('image/') &&
    ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/bmp', 'image/gif'].includes(type)
  ) {
    return 'image';
  }
  if (['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'].includes(ext)) return 'image';
  return null;
}

export function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) return '';
  return filename.slice(dot + 1).toLowerCase();
}

export function stripFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0) return filename;
  return filename.slice(0, dot);
}

export function getMimeLabel(mimeOrExt: string): string {
  const norm = mimeOrExt.toLowerCase();
  if (norm.includes('jpeg') || norm.includes('jpg')) return 'JPG';
  if (norm.includes('png')) return 'PNG';
  if (norm.includes('webp')) return 'WebP';
  if (norm.includes('pdf')) return 'PDF';
  if (norm.includes('gif')) return 'GIF';
  if (norm.includes('bmp')) return 'BMP';
  return norm.toUpperCase() || 'FILE';
}

export function getExtensionForMime(mime: string): string {
  const norm = mime.toLowerCase();
  if (norm === 'image/jpeg' || norm === 'image/jpg') return 'jpg';
  if (norm === 'image/png') return 'png';
  if (norm === 'image/webp') return 'webp';
  if (norm === 'application/pdf') return 'pdf';
  if (norm === 'image/gif') return 'gif';
  if (norm === 'image/bmp') return 'bmp';
  return 'bin';
}

export function resolveOutputImageMime(
  inputMime: string,
  inputName: string,
  target: ImageOutputFormat
): string {
  if (target === 'jpeg') return 'image/jpeg';
  if (target === 'webp') return 'image/webp';
  if (target === 'png') return 'image/png';

  const mime = inputMime.toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'image/webp') return 'image/webp';
  if (mime === 'image/png') return 'image/png';

  const ext = getFileExtension(inputName);
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return 'image/png';
}

export function buildOutputFilename(
  originalName: string,
  suffix: string,
  newExtension?: string
): string {
  const base = stripFileExtension(originalName);
  const ext = (newExtension || getFileExtension(originalName) || 'bin').replace(/^\./, '');
  const safeSuffix = suffix.trim();
  return `${base}${safeSuffix}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface ParsedRangeGroup {
  label: string;
  indices: number[]; // 0-based page indices
}

export function parsePageRanges(
  input: string,
  totalPages: number
): { groups: ParsedRangeGroup[]; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { groups: [], error: 'Enter at least one page or range (e.g., 1-3, 5).' };
  }
  if (totalPages <= 0) {
    return { groups: [], error: 'Add at least one PDF page first.' };
  }

  const tokens = trimmed.split(',').map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0) {
    return { groups: [], error: 'Enter valid page numbers separated by commas.' };
  }

  const groups: ParsedRangeGroup[] = [];

  for (const token of tokens) {
    const matchRange = token.match(/^(\d+)\s*-\s*(\d+)$/);
    const matchSingle = token.match(/^(\d+)$/);

    if (matchRange) {
      const start = Number(matchRange[1]);
      const end = Number(matchRange[2]);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          groups: [],
          error: `Range "${token}" is outside the available pages (1–${totalPages}).`,
        };
      }
      if (start > end) {
        return {
          groups: [],
          error: `Range "${token}" must go from lower to higher page number.`,
        };
      }
      const indices: number[] = [];
      for (let p = start; p <= end; p++) indices.push(p - 1);
      groups.push({ label: `pages-${start}-${end}`, indices });
    } else if (matchSingle) {
      const page = Number(matchSingle[1]);
      if (page < 1 || page > totalPages) {
        return {
          groups: [],
          error: `Page ${page} does not exist (1–${totalPages}).`,
        };
      }
      groups.push({ label: `page-${page}`, indices: [page - 1] });
    } else {
      return {
        groups: [],
        error: `Could not understand "${token}". Use formats like 1-3, 4, 6-8.`,
      };
    }
  }

  return { groups };
}
