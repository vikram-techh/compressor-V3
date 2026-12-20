import { useRef, useState } from 'react';
import { Upload, Plus } from 'lucide-react';

interface DropZoneProps {
  compact?: boolean;
  accept: string;
  title: string;
  subtitle: string;
  buttonLabel: string;
  onFilesSelected: (files: File[]) => void;
}

export function DropZone({
  compact = false,
  accept,
  title,
  subtitle,
  buttonLabel,
  onFilesSelected,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const openPicker = () => {
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.click();
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  if (compact) {
    return (
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex flex-col gap-3 rounded-xl border border-dashed px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
          isDragging
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--fg-muted)]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          onChange={handleInputChange}
          className="hidden"
        />
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--fg-secondary)]">
            <Upload className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--fg-primary)]">
              {isDragging ? 'Release files to add to batch' : title}
            </p>
            <p className="truncate text-xs text-[var(--fg-muted)]">{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openPicker}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 text-sm font-medium text-[var(--fg-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:h-9"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {buttonLabel}
        </button>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={title}
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPicker();
        }
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`group flex min-h-[260px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:min-h-[300px] ${
        isDragging
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-surface)]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={accept}
        onChange={handleInputChange}
        className="hidden"
      />
      <div
        className={`mb-5 flex h-12 w-12 items-center justify-center rounded-xl border transition-colors ${
          isDragging
            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--fg-secondary)] group-hover:border-[var(--border-strong)] group-hover:text-[var(--fg-primary)]'
        }`}
      >
        <Upload className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="font-display max-w-md text-balance text-lg font-semibold text-[var(--fg-primary)] sm:text-xl">
        {isDragging ? 'Release to queue your files' : title}
      </h2>
      <p className="mt-2 max-w-md text-sm text-[var(--fg-muted)]">{subtitle}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <span className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-fg)] transition-colors group-hover:bg-[var(--accent-hover)]">
          {buttonLabel}
        </span>
      </div>
      <p className="mt-5 text-xs text-[var(--fg-muted)]">
        JPG · PNG · WebP · GIF · BMP · PDF
      </p>
    </div>
  );
}
