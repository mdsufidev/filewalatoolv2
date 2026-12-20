'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import {
  UniversalDropzone,
  parseAcceptStringToFormats,
} from '../../ui/UniversalDropzone';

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
 * Standardized upload dropzone shell matching UniversalDropzone 1:1 across all tools.
 */
export const ImageDropzoneShell: React.FC<ImageDropzoneShellProps> = ({
  title,
  srSubtitle,
  dropHeadline,
  accept = 'image/jpeg,image/png,image/webp,image/avif,.heic,.heif',
  multiple = false,
  isBusy = false,
  busyFilename,
  errorMessage,
  onFilesSelected,
  children,
}) => {
  const formats = parseAcceptStringToFormats(accept);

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
        <div className="max-w-4xl mx-auto p-2.5 rounded-[6px] border border-[#C84B31]/40 bg-[#C84B31]/10 text-[#C84B31] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="w-full max-w-4xl mx-auto">
        <UniversalDropzone
          title={dropHeadline || `Drop ${formats.includes('PDF') && formats.length === 1 ? 'PDF' : 'files'} here`}
          accept={formats}
          multiple={multiple}
          isLoading={isBusy}
          loadingLabel={busyFilename || undefined}
          onFilesSelected={onFilesSelected}
        />
      </div>

      {children}
    </div>
  );
};
