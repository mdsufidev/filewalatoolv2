'use client';

import React, { useRef, useState } from 'react';
import { UploadCloud, Sparkles, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { useTheme } from '@/core/themeContext';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1));
  return `${val} ${sizes[i] || 'B'}`;
}

export interface ToolDropzoneProps {
  title: string;
  subtitle: string;
  toolBadge?: string;
  accept?: string;
  formatsHint?: string;
  uploadingFileMeta?: { name: string; size: number } | null;
  isProcessing?: boolean;
  errorMessage?: string | null;
  onFileSelect: (file: File) => void;
  onLoadSample?: () => void;
  sampleButtonLabel?: string;
  guideComponent?: React.ReactNode;
}

export const ToolDropzone: React.FC<ToolDropzoneProps> = ({
  title,
  subtitle,
  toolBadge = '100% CLIENT-SIDE ENGINE · ZERO UPLOADS',
  accept = 'image/jpeg,image/png,image/webp,image/avif,.heic,.heif',
  formatsHint = 'Supports PNG, JPG, WebP, AVIF, HEIC · Press Ctrl+V to paste',
  uploadingFileMeta,
  isProcessing = false,
  errorMessage,
  onFileSelect,
  onLoadSample,
  sampleButtonLabel = 'Try Sample Image',
  guideComponent,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const fileInputRef = useRef<HTMLInputElement>(null);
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
      onFileSelect(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-300 select-none">
      {/* Header Section */}
      <div className="text-center space-y-1.5 max-w-lg mx-auto">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{toolBadge}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {title}
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Error notification if any */}
      {errorMessage && (
        <div className="max-w-[770px] mx-auto p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Minimalist 2D Flat Dropzone (Linear / Apple grade) */}
      <div className="w-full max-w-[770px] mx-auto">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              fileInputRef.current?.click();
            }
          }}
          aria-label={`Upload file to ${title}`}
          className={`relative group border-2 border-dashed rounded-2xl h-[200px] sm:h-[220px] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all duration-150 select-none outline-none ${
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
            ref={fileInputRef}
            type="file"
            accept={accept}
            className="hidden"
            onClick={(e) => {
              (e.target as HTMLInputElement).value = '';
            }}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                onFileSelect(e.target.files[0]);
              }
            }}
          />

          {uploadingFileMeta || isProcessing ? (
            <div className="flex flex-col items-center justify-center space-y-3 max-w-sm animate-in fade-in duration-200">
              <div className="relative w-12 h-12 rounded-2xl bg-red-500/10 dark:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center border border-red-500/30">
                <Loader2 className="w-6 h-6 animate-spin text-red-600 dark:text-red-400" />
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full animate-ping" />
              </div>

              <div className="space-y-1 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  <span>Loading into browser memory...</span>
                </div>
                <h3 className="text-sm font-semibold truncate max-w-[280px] sm:max-w-xs text-zinc-900 dark:text-zinc-100">
                  {uploadingFileMeta?.name || 'Selected file'}
                </h3>
                {uploadingFileMeta?.size ? (
                  <p className="text-[11px] font-mono text-zinc-400">
                    {formatBytes(uploadingFileMeta.size)} · 100% Client-Side RAM
                  </p>
                ) : null}
              </div>

              <div className="w-48 sm:w-56 h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden relative">
                <div className="h-full bg-red-600 rounded-full w-full animate-pulse transition-all duration-300" />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center space-y-2.5 max-w-sm">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105 border border-zinc-200/60 dark:border-zinc-800">
                <UploadCloud className="w-5 h-5 stroke-[1.75]" />
              </div>

              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
                  Drop a file here or browse
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {formatsHint}
                </p>
              </div>

              {onLoadSample && (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onLoadSample();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-750 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer border border-zinc-200 dark:border-zinc-700"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                    <span>{sampleButtonLabel}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Guide Section Below Dropzone */}
      {guideComponent}
    </div>
  );
};
