import JSZip from 'jszip';
import { FileJob } from '../types/slimfile';
import { buildOutputFilename, getFileExtension, stripFileExtension, triggerBlobDownload } from './format';

function makeUniqueName(name: string, used: Set<string>): string {
  if (!used.has(name.toLowerCase())) {
    used.add(name.toLowerCase());
    return name;
  }
  const base = stripFileExtension(name);
  const ext = getFileExtension(name);
  let counter = 2;
  while (true) {
    const candidate = ext ? `${base}-${counter}.${ext}` : `${base}-${counter}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
    counter++;
  }
}

export async function downloadJobsAsZip(
  jobs: FileJob[],
  suffix: string,
  zipName = 'compressor-v3-files.zip'
): Promise<number> {
  const ready = jobs.filter((j) => j.resultBlob && (j.status === 'done' || j.status === 'optimal'));
  if (ready.length === 0) {
    throw new Error('No compressed files are ready to download yet.');
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const job of ready) {
    if (!job.resultBlob) continue;
    const rawName = buildOutputFilename(job.name, suffix, job.resultExtension);
    const unique = makeUniqueName(rawName, usedNames);
    zip.file(unique, job.resultBlob);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerBlobDownload(blob, zipName);
  return ready.length;
}

export async function downloadPdfPartsAsZip(
  parts: Array<{ label: string; blob: Blob }>,
  baseName: string
): Promise<void> {
  const zip = new JSZip();
  const cleanBase = stripFileExtension(baseName || 'document');
  const used = new Set<string>();

  for (const part of parts) {
    const name = makeUniqueName(`${cleanBase}-${part.label}.pdf`, used);
    zip.file(name, part.blob);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${cleanBase}-split.zip`);
}
