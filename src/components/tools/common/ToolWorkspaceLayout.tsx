'use client';

import React, { useRef, useState } from 'react';
import { UploadCloud, RefreshCw, ShieldCheck, Copy, Share2, Loader2, Image as ImageIcon } from 'lucide-react';
import { useTheme } from '@/core/themeContext';
import { MobileStickyBar } from './MobileStickyBar';

export interface ToolWorkspaceLayoutProps {
  categoryLabel?: string;
  toolTitle: string;
  toolSubtitle?: string;
  sourceFileName?: string;
  sourceDimensions?: string;
  sourceSizeFormatted?: string;
  sourcePreviewUrl?: string;
  isProcessing?: boolean;
  processingLabel?: string;
  accept?: string;
  onFileReplace: (file: File) => void;
  onReset: () => void;
  onCopyToClipboard?: () => void;
  onShare?: () => void;
  canCopyOrShare?: boolean;
  previewContent: React.ReactNode;
  resultsCard: React.ReactNode;
  controlsCard: React.ReactNode;
  downloadCta: React.ReactNode;
  mobileStatsLabel?: string;
  mobileStatsSubLabel?: string;
  mobileBadge?: string;
  onDownloadMobile?: () => void;
  guideComponent?: React.ReactNode;
}

export const ToolWorkspaceLayout: React.FC<ToolWorkspaceLayoutProps> = ({
  categoryLabel = 'PHOTO TOOLS',
  toolTitle,
  toolSubtitle = 'Fast, private, and 100% in-browser processing in local RAM.',
  sourceFileName,
  sourceDimensions,
  sourceSizeFormatted,
  sourcePreviewUrl,
  isProcessing = false,
  processingLabel = 'Processing in local RAM...',
  accept = 'image/jpeg,image/png,image/webp,image/avif,.heic,.heif',
  onFileReplace,
  onReset,
  onCopyToClipboard,
  onShare,
  canCopyOrShare = true,
  previewContent,
  resultsCard,
  controlsCard,
  downloadCta,
  mobileStatsLabel,
  mobileStatsSubLabel,
  mobileBadge,
  onDownloadMobile,
  guideComponent,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const workspaceFileInputRef = useRef<HTMLInputElement>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return;
    setIsWorkspaceDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsWorkspaceDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsWorkspaceDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileReplace(e.dataTransfer.files[0]);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="w-full max-w-6xl mx-auto space-y-2.5 sm:space-y-3 animate-in fade-in duration-200 relative select-none pb-20 lg:pb-0"
    >
      {/* Hidden file input for replacing file */}
      <input
        ref={workspaceFileInputRef}
        type="file"
        accept={accept}
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            onFileReplace(e.target.files[0]);
          }
        }}
      />

      {/* Visual Drag Overlay when dragging a replacement file over active workspace */}
      {isWorkspaceDragOver && (
        <div className="absolute inset-0 z-50 rounded-2xl border-2 border-dashed border-red-500 bg-zinc-950/85 backdrop-blur-xs flex flex-col items-center justify-center space-y-3 pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center border border-red-500/30">
            <UploadCloud className="w-6 h-6 stroke-[2]" />
          </div>
          <div className="text-center space-y-1">
            <h4 className="text-sm font-bold text-white">Drop replacement file</h4>
            <p className="text-xs text-zinc-400">Replaces current file immediately in local browser memory</p>
          </div>
        </div>
      )}

      {/* Top Workspace Header Bar */}
      <div className="flex items-center justify-between gap-3 pt-0 pb-1">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400 dark:text-zinc-500">
              {categoryLabel}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-white leading-tight truncate">
            {toolTitle}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block truncate">
            {toolSubtitle}
          </p>
        </div>

        {/* Action Controls: Reset & Replace */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
              isDark
                ? 'border-zinc-800 bg-zinc-850 text-zinc-300 hover:text-white hover:bg-zinc-800'
                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
            }`}
            title="Clear file and start over"
          >
            <RefreshCw className="w-3.5 h-3.5 text-zinc-500" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => workspaceFileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all shadow-2xs shrink-0 cursor-pointer ${
              isDark
                ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750 text-zinc-200'
                : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5 text-zinc-500" />
            <span>Choose image</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Responsive Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* LEFT COLUMN: Before & After or Canvas Preview Card */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col h-full">
          <div
            className={`border rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between h-full space-y-2.5 transition-colors relative overflow-hidden ${
              isDark
                ? 'bg-zinc-900/90 border-zinc-800 shadow-xs'
                : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            {/* Header bar inside left card */}
            <div className="flex items-center justify-between gap-3 px-0.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center border overflow-hidden ${
                    isDark ? 'bg-zinc-800 border-zinc-700/60 text-zinc-400' : 'bg-zinc-100 border-zinc-200/80 text-zinc-500'
                  }`}
                >
                  {sourcePreviewUrl ? (
                    <img src={sourcePreviewUrl} alt="Thumbnail" className="w-full h-full object-cover select-none" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className={`text-xs font-semibold truncate max-w-[180px] sm:max-w-xs ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                    {sourceFileName || 'Loaded image'}
                  </h3>
                  <div className={`flex items-center gap-1 text-[11px] font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {sourceDimensions && <span>{sourceDimensions}</span>}
                    {sourceDimensions && sourceSizeFormatted && <span>·</span>}
                    {sourceSizeFormatted && <span className="font-semibold">{sourceSizeFormatted}</span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => workspaceFileInputRef.current?.click()}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-750'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <UploadCloud className="w-3 h-3 text-zinc-500" />
                <span>Replace</span>
              </button>
            </div>

            {/* Canvas Preview Area with Responsive Height Budgeting */}
            <div
              className="relative rounded-xl overflow-hidden bg-zinc-100/70 dark:bg-zinc-950/70 h-[260px] sm:h-[340px] md:h-[400px] lg:h-[460px] xl:h-[490px] flex-1 min-h-[240px] sm:min-h-[320px] md:min-h-[380px] lg:min-h-[440px] flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80"
              style={{
                backgroundImage: isDark
                  ? 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)'
                  : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
                backgroundSize: '16px 16px',
              }}
            >
              {isProcessing && (
                <div className="absolute inset-0 z-20 bg-zinc-950/60 backdrop-blur-xs flex flex-col items-center justify-center space-y-2.5">
                  <Loader2 className="w-7 h-7 text-red-500 animate-spin" />
                  <span className="text-xs font-mono font-medium text-zinc-200 bg-zinc-900/90 px-3 py-1 rounded-md border border-zinc-800">
                    {processingLabel}
                  </span>
                </div>
              )}

              {previewContent}
            </div>

            {/* Quick Action Footer inside left card */}
            <div className="flex flex-wrap items-center justify-between text-xs text-zinc-500 px-0.5 pt-0.5 gap-2 shrink-0">
              <span className="flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Processed locally in browser RAM · Zero server uploads</span>
              </span>

              <div className="flex items-center gap-1.5">
                {onCopyToClipboard && (
                  <button
                    type="button"
                    onClick={onCopyToClipboard}
                    disabled={!canCopyOrShare}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-750'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200'
                    }`}
                  >
                    <Copy className="w-3 h-3 text-zinc-500" />
                    <span>Copy</span>
                  </button>
                )}

                {onShare && typeof navigator !== 'undefined' && 'share' in navigator && (
                  <button
                    type="button"
                    onClick={onShare}
                    disabled={!canCopyOrShare}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-750'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200'
                    }`}
                  >
                    <Share2 className="w-3 h-3 text-zinc-500" />
                    <span>Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Stacked Cards (Results + Controls + Primary CTA) */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3 h-full">
          {/* Card 1: Results */}
          {resultsCard}

          {/* Card 2: Controls & Fine Tune */}
          {controlsCard}

          {/* Card 3: Primary Download Action CTA */}
          <div className="pt-1 shrink-0">
            {downloadCta}
          </div>
        </div>
      </div>

      {/* Floating Mobile Sticky Action Bar */}
      {onDownloadMobile && (
        <MobileStickyBar
          onDownload={onDownloadMobile}
          disabled={!canCopyOrShare || isProcessing}
          isProcessing={isProcessing}
          statsLabel={mobileStatsLabel}
          statsSubLabel={mobileStatsSubLabel}
          badge={mobileBadge}
        />
      )}

      {/* SEO & Knowledge Base Section Below Workspace */}
      {guideComponent}
    </div>
  );
};
