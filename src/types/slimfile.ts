export type ThemeMode = 'dark' | 'light';

export type ActiveView = 'compress' | 'pdf-studio';

export type PresetId = 'balanced' | 'quality' | 'max' | 'custom';

export type ImageOutputFormat = 'keep' | 'jpeg' | 'webp' | 'png';

export type ResizeMode = 'original' | 'max-dimensions' | 'percentage';

export type PdfCompressMode = 'smart' | 'raster';

export type JobStatus = 'idle' | 'processing' | 'done' | 'optimal' | 'error';

export type FileKind = 'image' | 'pdf';

export type QueueFilter = 'all' | 'image' | 'pdf' | 'done' | 'attention';

export type QueueSort = 'added' | 'name' | 'original-desc' | 'compressed-desc' | 'savings-desc';

export interface CompressionSettings {
  preset: PresetId;
  outputFormat: ImageOutputFormat;
  quality: number; // 1 - 100
  resizeMode: ResizeMode;
  maxWidth: number;
  maxHeight: number;
  scalePercent: number; // 10 - 100
  keepAspectRatio: boolean;
  targetSizeEnabled: boolean;
  targetSizeKB: number;
  allowDownscaleForTarget: boolean;
  stripMetadata: boolean;
  pdfMode: PdfCompressMode;
  pdfDpi: number; // 72 - 200
  pdfImageQuality: number; // 30 - 95
  filenameSuffix: string;
  autoCompress: boolean;
}

export type JobOverrides = Partial<
  Pick<
    CompressionSettings,
    | 'outputFormat'
    | 'quality'
    | 'resizeMode'
    | 'maxWidth'
    | 'maxHeight'
    | 'scalePercent'
    | 'keepAspectRatio'
    | 'targetSizeEnabled'
    | 'targetSizeKB'
    | 'allowDownscaleForTarget'
    | 'stripMetadata'
    | 'pdfMode'
    | 'pdfDpi'
    | 'pdfImageQuality'
  >
>;

export interface PdfMetadataSummary {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  hasAny: boolean;
}

export interface FileJob {
  id: string;
  file: File;
  kind: FileKind;
  name: string;
  mimeType: string;
  originalSize: number;
  originalUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  pageCount?: number;
  hasMetadata: boolean;
  metadataNote?: string;
  metadataStripped?: boolean;
  addedAt: number;

  overrides?: JobOverrides;
  status: JobStatus;
  progress: number;
  stage: string;
  error?: string;
  note?: string;

  resultBlob?: Blob;
  resultUrl?: string;
  resultSize?: number;
  resultMimeType?: string;
  resultExtension?: string;
  resultWidth?: number;
  resultHeight?: number;
  resultFormatLabel?: string;
  targetMissed?: boolean;
  usedRasterPdf?: boolean;
  settingsDirty?: boolean;
}

export interface PdfSourceDoc {
  id: string;
  name: string;
  fileSize: number;
  bytes: Uint8Array;
  pageCount: number;
  metadata: PdfMetadataSummary;
  encrypted?: boolean;
}

export interface PdfPageItem {
  id: string;
  docId: string;
  docName: string;
  pageIndex: number; // 0-based within source doc
  thumbnailUrl: string;
  rotation: 0 | 90 | 180 | 270;
  selected: boolean;
  aspectRatio: number;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export const PRESET_CONFIGS: Record<
  Exclude<PresetId, 'custom'>,
  {
    label: string;
    shortDesc: string;
    values: Pick<
      CompressionSettings,
      'quality' | 'pdfMode' | 'pdfDpi' | 'pdfImageQuality'
    >;
  }
> = {
  quality: {
    label: 'High Quality',
    shortDesc: 'Near-lossless fidelity',
    values: {
      quality: 90,
      pdfMode: 'smart',
      pdfDpi: 160,
      pdfImageQuality: 85,
    },
  },
  balanced: {
    label: 'Balanced',
    shortDesc: 'Best size-to-quality ratio',
    values: {
      quality: 78,
      pdfMode: 'smart',
      pdfDpi: 120,
      pdfImageQuality: 72,
    },
  },
  max: {
    label: 'Max Savings',
    shortDesc: 'Smallest possible footprint',
    values: {
      quality: 60,
      pdfMode: 'raster',
      pdfDpi: 96,
      pdfImageQuality: 58,
    },
  },
};

export const DEFAULT_SETTINGS: CompressionSettings = {
  preset: 'balanced',
  outputFormat: 'keep',
  quality: 78,
  resizeMode: 'original',
  maxWidth: 1920,
  maxHeight: 1920,
  scalePercent: 75,
  keepAspectRatio: true,
  targetSizeEnabled: false,
  targetSizeKB: 500,
  allowDownscaleForTarget: true,
  stripMetadata: true,
  pdfMode: 'smart',
  pdfDpi: 120,
  pdfImageQuality: 72,
  filenameSuffix: '-min',
  autoCompress: true,
};
