'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, FolderOpen, Loader2 } from 'lucide-react';
import { pickAndDownloadDropboxFiles } from '../../utils/dropboxPicker';

export interface UniversalDropzoneProps {
  /** Primary headline / aria-label (default: "Drop image here") */
  title?: string;
  /** Accepted format labels, e.g. ["JPG", "PNG", "WebP"] or ["PDF"] */
  accept?: string[];
  /** Allow selecting/dropping multiple files */
  multiple?: boolean;
  /** Maximum file size per file in MB */
  maxSizeMB?: number;
  /** Callback fired with validated files */
  onFilesSelected: (files: File[]) => void;
  /** Show Google Drive, Dropbox, and OneDrive icons in the yellow bar (default: true) */
  showCloudSources?: boolean;
  /** Optional handlers for cloud storage pickers */
  onGoogleDriveClick?: () => void;
  onDropboxClick?: () => void;
  onOneDriveClick?: () => void;
  /** Show loading spinner inside the dropzone */
  isLoading?: boolean;
  /** Optional filename/label shown while loading */
  loadingLabel?: string;
  /** Optional container className */
  className?: string;
  /** Disable interactions while processing */
  disabled?: boolean;
}

const FORMAT_ACCEPT_MAP: Record<string, { exts: string[]; mimes: string[] }> = {
  JPG: { exts: ['.jpg', '.jpeg'], mimes: ['image/jpeg', 'image/jpg'] },
  JPEG: { exts: ['.jpg', '.jpeg'], mimes: ['image/jpeg', 'image/jpg'] },
  PNG: { exts: ['.png'], mimes: ['image/png'] },
  WEBP: { exts: ['.webp'], mimes: ['image/webp'] },
  AVIF: { exts: ['.avif'], mimes: ['image/avif'] },
  HEIC: { exts: ['.heic', '.heif'], mimes: ['image/heic', 'image/heif'] },
  HEIF: { exts: ['.heif', '.heic'], mimes: ['image/heif', 'image/heic'] },
  GIF: { exts: ['.gif'], mimes: ['image/gif'] },
  BMP: { exts: ['.bmp'], mimes: ['image/bmp'] },
  SVG: { exts: ['.svg'], mimes: ['image/svg+xml'] },
  ICO: { exts: ['.ico'], mimes: ['image/x-icon', 'image/vnd.microsoft.icon'] },
  TIFF: { exts: ['.tif', '.tiff'], mimes: ['image/tiff'] },
  PDF: { exts: ['.pdf'], mimes: ['application/pdf'] },
  DOCX: {
    exts: ['.docx'],
    mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  },
  TXT: { exts: ['.txt'], mimes: ['text/plain'] },
  JSON: { exts: ['.json'], mimes: ['application/json'] },
};

const DEFAULT_ACCEPT = ['JPG', 'PNG', 'WebP', 'AVIF', 'HEIC'];

/**
 * Converts a raw HTML accept string (e.g. "application/pdf,.pdf" or
 * "image/jpeg,image/png,image/webp") into clean display format badges.
 */
export function parseAcceptStringToFormats(accept?: string): string[] {
  if (!accept || accept.trim() === '' || accept.trim() === 'image/*') {
    return DEFAULT_ACCEPT;
  }
  const lower = accept.toLowerCase();
  const formats: string[] = [];
  const pushUnique = (label: string) => {
    if (!formats.includes(label)) formats.push(label);
  };

  if (lower.includes('pdf')) pushUnique('PDF');
  if (lower.includes('jpeg') || lower.includes('jpg')) pushUnique('JPG');
  if (lower.includes('png')) pushUnique('PNG');
  if (lower.includes('webp')) pushUnique('WebP');
  if (lower.includes('avif')) pushUnique('AVIF');
  if (lower.includes('heic') || lower.includes('heif')) pushUnique('HEIC');
  if (lower.includes('gif')) pushUnique('GIF');
  if (lower.includes('bmp')) pushUnique('BMP');
  if (lower.includes('svg')) pushUnique('SVG');
  if (lower.includes('ico')) pushUnique('ICO');
  if (lower.includes('tiff') || lower.includes('tif')) pushUnique('TIFF');
  if (lower.includes('docx')) pushUnique('DOCX');

  return formats.length > 0 ? formats : DEFAULT_ACCEPT;
}

export const UniversalDropzone: React.FC<UniversalDropzoneProps> = ({
  title = 'Drop files here',
  accept = DEFAULT_ACCEPT,
  multiple = false,
  maxSizeMB,
  onFilesSelected,
  showCloudSources = true,
  onGoogleDriveClick,
  onDropboxClick,
  onOneDriveClick,
  isLoading = false,
  loadingLabel,
  className = '',
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorId = useId();

  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [dropboxLoading, setDropboxLoading] = useState(false);

  const normalizedAccept = useMemo(
    () => (accept.length > 0 ? accept : DEFAULT_ACCEPT),
    [accept]
  );

  const { inputAcceptAttr, allowedExts, allowedMimes } = useMemo(() => {
    const exts = new Set<string>();
    const mimes = new Set<string>();

    for (const raw of normalizedAccept) {
      const key = raw.trim().toUpperCase().replace(/^\./, '');
      const mapped = FORMAT_ACCEPT_MAP[key];
      if (mapped) {
        mapped.exts.forEach((e) => exts.add(e));
        mapped.mimes.forEach((m) => mimes.add(m));
      } else if (key.length > 0) {
        exts.add(`.${key.toLowerCase()}`);
      }
    }

    return {
      inputAcceptAttr: [...exts, ...mimes].join(','),
      allowedExts: exts,
      allowedMimes: mimes,
    };
  }, [normalizedAccept]);

  const triggerError = useCallback((message: string) => {
    setErrorMsg(message);
    setShakeKey((k) => k + 1);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setErrorMsg(null);
    }, 4500);
  }, []);

  const showCloudInfo = useCallback((provider: string) => {
    setCloudNotice(`${provider} coming soon — drop file from device.`);
    if (cloudNoticeTimerRef.current) clearTimeout(cloudNoticeTimerRef.current);
    cloudNoticeTimerRef.current = setTimeout(() => {
      setCloudNotice(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      if (cloudNoticeTimerRef.current) clearTimeout(cloudNoticeTimerRef.current);
    };
  }, []);

  const isFileFormatValid = useCallback(
    (file: File, fromClipboard = false): boolean => {
      if (allowedExts.size === 0 && allowedMimes.size === 0) return true;
      const mime = file.type.toLowerCase();
      if (mime && allowedMimes.has(mime)) return true;

      // Mobile browsers & clipboards often emit image/jpg, image/pjpeg, image/bmp, image/x-png, etc.
      if (
        mime.startsWith('image/') &&
        Array.from(allowedMimes).some((m) => m.startsWith('image/'))
      ) {
        return true;
      }

      const dotIdx = file.name.lastIndexOf('.');
      const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      if (ext && allowedExts.has(ext)) return true;

      return false;
    },
    [allowedExts, allowedMimes]
  );

  const processIncomingFiles = useCallback(
    (incoming: FileList | File[], fromClipboard = false) => {
      if (disabled || isLoading) return;
      const list = Array.from(incoming);
      if (list.length === 0) return;

      const candidates = multiple ? list : [list[0]];
      const validFiles: File[] = [];

      for (const file of candidates) {
        if (!isFileFormatValid(file, fromClipboard)) {
          triggerError(`Unsupported file: ${file.name}`);
          return;
        }
        if (maxSizeMB && file.size > maxSizeMB * 1024 * 1024) {
          triggerError(`Max ${maxSizeMB} MB allowed.`);
          return;
        }
        validFiles.push(file);
      }

      if (validFiles.length > 0) {
        setErrorMsg(null);
        onFilesSelected(validFiles);
      }
    },
    [disabled, isLoading, isFileFormatValid, maxSizeMB, multiple, onFilesSelected, triggerError]
  );

  // Clipboard paste support (Ctrl+V / Cmd+V for copied images or files)
  useEffect(() => {
    if (disabled || isLoading) return;

    let pasteHandledAt = 0;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const handlePaste = (e: ClipboardEvent) => {
      const clipboardFiles = e.clipboardData?.files;
      if (clipboardFiles && clipboardFiles.length > 0) {
        pasteHandledAt = Date.now();
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        processIncomingFiles(clipboardFiles, true);
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;

      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const f = items[i].getAsFile();
          if (f) {
            const namedFile = f.name
              ? f
              : new File([f], `pasted-image-${Date.now()}.png`, {
                  type: f.type || 'image/png',
                });
            pastedFiles.push(namedFile);
          }
        }
      }

      if (pastedFiles.length === 0) return;

      pasteHandledAt = Date.now();
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      processIncomingFiles(pastedFiles, true);
    };

    const handleKeyDownPasteFallback = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'v') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(async () => {
        fallbackTimer = null;
        if (Date.now() - pasteHandledAt < 400) return;
        if (!navigator.clipboard?.read) return;
        try {
          const clipboardItems = await navigator.clipboard.read();
          const extracted: File[] = [];
          for (const item of clipboardItems) {
            const imageType = item.types.find((t) => t.startsWith('image/'));
            if (imageType) {
              const blob = await item.getType(imageType);
              const ext = imageType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
              extracted.push(
                new File([blob], `pasted-image-${Date.now()}.${ext}`, {
                  type: imageType,
                })
              );
            }
          }
          if (extracted.length > 0) {
            processIncomingFiles(extracted, true);
          }
        } catch {
          // Clipboard permission denied or empty — ignore silently
        }
      }, 80);
    };

    document.addEventListener('paste', handlePaste, true);
    document.addEventListener('keydown', handleKeyDownPasteFallback, true);
    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      document.removeEventListener('paste', handlePaste, true);
      document.removeEventListener('keydown', handleKeyDownPasteFallback, true);
    };
  }, [disabled, isLoading, processIncomingFiles]);

  const openFilePicker = useCallback(() => {
    if (disabled || isLoading) return;
    inputRef.current?.click();
  }, [disabled, isLoading]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || isLoading) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openFilePicker();
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isLoading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isLoading) return;
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled || isLoading) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processIncomingFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleOpenDropbox = async () => {
    if (disabled || isLoading || dropboxLoading) return;
    if (onDropboxClick) {
      onDropboxClick();
      return;
    }

    setDropboxLoading(true);
    setErrorMsg(null);
    try {
      const files = await pickAndDownloadDropboxFiles({
        multiple,
        extensions: Array.from(allowedExts),
      });
      if (files.length > 0) {
        processIncomingFiles(files);
      }
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : 'Failed to import from Dropbox.'
      );
    } finally {
      setDropboxLoading(false);
    }
  };

  const isError = Boolean(errorMsg);

  const surfaceStateClasses = isError
    ? 'bg-[#DC2626] dark:bg-[#B91C1C]'
    : isDragging
    ? 'bg-[#15803D] dark:bg-[#166534] scale-[1.005]'
    : 'bg-[#16A34A] hover:bg-[#15803D] dark:bg-[#15803D] dark:hover:bg-[#166534]';

  return (
    <div className={`w-full ${className}`}>
      <div
        key={shakeKey}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || isLoading}
        aria-describedby={isError ? errorId : undefined}
        aria-label={title}
        onClick={openFilePicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative rounded-xl p-2.5 sm:p-3 shadow-sm transition-all duration-150 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] ${
          disabled || isLoading ? 'opacity-70 cursor-wait' : 'cursor-pointer'
        } ${isError ? 'animate-[fwt-shake_0.38s_ease-in-out]' : ''} ${surfaceStateClasses}`}
      >
        <div
          className={`flex flex-col items-center justify-center rounded-lg border border-dashed h-[300px] sm:h-[340px] lg:h-[365px] p-5 text-center transition-colors ${
            isDragging ? 'border-white bg-white/[0.06]' : 'border-white/60'
          }`}
        >
        <input
          ref={inputRef}
          type="file"
          accept={inputAcceptAttr}
          multiple={multiple}
          disabled={disabled || isLoading}
          onChange={handleInputChange}
          className="sr-only"
          tabIndex={-1}
        />

        {isLoading || dropboxLoading ? (
          <div className="flex flex-col items-center justify-center space-y-2.5">
            <Loader2 className="h-6 w-6 animate-spin text-[#FACC15]" />
            {(loadingLabel || dropboxLoading) && (
              <p className="text-xs font-medium truncate max-w-[260px] text-white/90">
                {dropboxLoading ? 'Importing from Dropbox...' : loadingLabel}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-3.5 max-w-md">
            {/* Unified Logo-Yellow Split Action Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-stretch rounded-lg bg-[#FACC15] text-[#171717] border border-[#EAB308] shadow-sm overflow-hidden"
            >
              <button
                type="button"
                disabled={disabled}
                onClick={openFilePicker}
                className="inline-flex h-11 sm:h-12 items-center gap-1.5 sm:gap-2 px-3.5 sm:px-6 text-xs sm:text-sm font-semibold tracking-tight hover:bg-[#EAB308]/80 transition-colors cursor-pointer"
              >
                <FolderOpen className="h-4 w-4 stroke-[2]" aria-hidden="true" />
                <span>
                  {isDragging
                    ? multiple
                      ? 'Release Files'
                      : 'Release File'
                    : multiple
                    ? 'Choose Files'
                    : 'Choose File'}
                </span>
              </button>

              {showCloudSources && (
                <div className="flex items-center border-l border-[#171717]/15">
                  {/* Dropbox */}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleOpenDropbox()}
                    title="Dropbox"
                    aria-label="Import from Dropbox"
                    className="inline-flex h-11 sm:h-12 w-9 sm:w-11 items-center justify-center hover:bg-[#EAB308]/80 transition-colors cursor-pointer"
                  >
                    <svg className="h-4 w-4 fill-[#171717]" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 2L0 6l6 4 6-4-6-4zm12 0l-6 4 6 4 6-4-6-4zM0 14l6 4 6-4-6-4-6 4zm18-4l-6 4 6 4 6-4-6-4zM6 19.5l6 4 6-4-6-4-6 4z" />
                    </svg>
                  </button>

                  {/* Google Drive */}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onGoogleDriveClick
                        ? onGoogleDriveClick()
                        : showCloudInfo('Google Drive')
                    }
                    title="Google Drive (Coming soon)"
                    aria-label="Google Drive (Coming soon)"
                    className="inline-flex h-11 sm:h-12 w-9 sm:w-11 items-center justify-center border-l border-[#171717]/10 hover:bg-[#EAB308]/80 transition-colors cursor-pointer"
                  >
                    <svg className="h-4 w-4 fill-[#171717]" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M7.71 3.5L1.15 15l3.43 6 6.55-11.5L7.71 3.5zm1.14 0l6.56 11.5h6.86L15.71 3.5H8.85zm6.14 12.5H4.99L1.56 22h17l3.43-6h-7z" />
                    </svg>
                  </button>

                  {/* OneDrive */}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onOneDriveClick ? onOneDriveClick() : showCloudInfo('OneDrive')
                    }
                    title="OneDrive"
                    aria-label="Import from OneDrive"
                    className="inline-flex h-11 sm:h-12 w-9 sm:w-11 items-center justify-center border-l border-[#171717]/10 hover:bg-[#EAB308]/80 transition-colors cursor-pointer"
                  >
                    <svg className="h-4 w-4 fill-[#171717]" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Minimal Single-Line Hint */}
            <p className="text-xs text-white/90">
              {title} · Ctrl+V ·{' '}
              <span className="font-mono text-[11px] text-white/80">
                {normalizedAccept.join(' · ')}
              </span>
            </p>

            {/* Inline Error or Cloud Notice */}
            {isError ? (
              <p
                id={errorId}
                role="alert"
                className="inline-flex items-center gap-1.5 rounded-md bg-black/25 px-2.5 py-1 text-xs font-medium text-white"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </p>
            ) : cloudNotice ? (
              <p className="text-[11px] text-white/85">
                {cloudNotice}
              </p>
            ) : null}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
