'use client';

import React, { useRef, useState } from 'react';
import { UploadCloud, Loader2, AlertCircle } from 'lucide-react';

interface ImageDropzoneShellProps {
  title: string;
  srSubtitle: string;
  ariaLabel?: string;
  dropHeadline?: string;
  accept?: string;
  multiple?: boolean;
  isDark: boolean;
  isBusy?: boolean;
  busyFilename?: string | null;
  errorMessage?: string | null;
  onFilesSelected: (files: File[]) => void;
  children?: React.ReactNode;
}

/**
 * Standardized flat 700x280px upload dropzone matching Image Compressor 1:1.
 */
export const ImageDropzoneShell: React.FC<ImageDropzoneShellProps> = ({
  title,
  srSubtitle,
  ariaLabel,
  dropHeadline,
  accept = 'image/jpeg,image/png,image/webp,image/avif,.heic,.heif',
  multiple = false,
  isDark,
  isBusy = false,
  busyFilename,
  errorMessage,
  onFilesSelected,
  children,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(Array.from(e.dataTransfer.files));
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-3.5 animate-in fade-in duration-300 select-none">
      <div className="text-center max-w-lg mx-auto">
        <span className="sr-only">100% Client-Side Engine — Zero Server Uploads</span>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {title}
        </h1>
        <p className="sr-only">{srSubtitle}</p>
      </div>

      {errorMessage && (
        <div className="max-w-[700px] mx-auto p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="w-full max-w-[700px] mx-auto">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          aria-label={ariaLabel || `Upload image for ${title}`}
          className={`relative group border border-dashed rounded-xl h-[240px] sm:h-[260px] lg:h-[280px] flex flex-col items-center justify-center p-5 text-center cursor-pointer transition-all duration-150 select-none outline-none ${
            isDragOver
              ? isDark
                ? 'border-red-500 bg-red-500/10'
                : 'border-red-500 bg-red-50/60'
              : isDark
                ? 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900/80 shadow-xs'
                : 'border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/50 shadow-xs'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple={multiple}
            accept={accept}
            className="hidden"
            onClick={(e) => {
              (e.target as HTMLInputElement).value = '';
            }}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesSelected(Array.from(e.target.files));
              }
            }}
          />

          {isBusy ? (
            <div className="flex flex-col items-center justify-center space-y-2.5 max-w-sm animate-in fade-in duration-150">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-500 dark:text-zinc-400" />
              {busyFilename && (
                <p className="text-xs font-medium truncate max-w-[260px] text-zinc-600 dark:text-zinc-400">
                  {busyFilename}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-2.5 max-w-sm">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105 border border-zinc-200/60 dark:border-zinc-800">
                <UploadCloud className="w-5 h-5 stroke-[1.75]" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {dropHeadline || `Drop image${multiple ? '(s)' : ''} or click to browse`}
                </h3>
                <p className="sr-only">
                  JPG, PNG, WebP, AVIF, HEIC · Ctrl+V · Max 50MB
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {children}
    </div>
  );
};
