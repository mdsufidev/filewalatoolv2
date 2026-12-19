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
      <div className="text-center max-w-xl mx-auto pt-1">
        <span className="sr-only">100% Client-Side Engine — Zero Server Uploads</span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
          {title}
        </h1>
        <p className="sr-only">{srSubtitle}</p>
      </div>

      {errorMessage && (
        <div className="max-w-[700px] mx-auto p-2.5 rounded-[6px] border border-[#C84B31]/40 bg-[#C84B31]/10 text-[#C84B31] text-xs flex items-center gap-2">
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
          className={`relative group border border-dashed rounded-[6px] h-[240px] sm:h-[260px] lg:h-[280px] flex flex-col items-center justify-center p-5 text-center cursor-pointer transition-colors duration-150 select-none outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] ${
            isDragOver
              ? 'border-[#C84B31] bg-[#FFFFFF] dark:bg-[#1E1E1C]'
              : 'border-[#C9C6BC] bg-[#FAF9F6] hover:border-[#171717] hover:bg-[#FFFFFF] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:hover:border-[#5E5D59]'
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
              <div className="w-10 h-10 rounded-[6px] bg-[#F5F4F0] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] flex items-center justify-center shrink-0 border border-[#E2E0D8] dark:border-[#2E2E2B]">
                <UploadCloud className="w-5 h-5 stroke-[1.75]" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-[15px] font-semibold text-[#171717] dark:text-[#F5F4F0]">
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
