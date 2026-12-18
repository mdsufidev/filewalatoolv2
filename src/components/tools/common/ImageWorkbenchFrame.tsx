'use client';

import React from 'react';
import { Pencil, Copy, Share2 } from 'lucide-react';
import { isShareSupported } from '../../../utils/clipboardAndShare';

interface ImageWorkbenchFrameProps {
  isDark: boolean;
  /** Editable output base filename (without extension) */
  filename?: string;
  onFilenameChange?: (next: string) => void;
  readOnlyFilename?: string;
  /** Subtitle line under filename, e.g. "1920 × 1080 px · 420 KB" */
  metaText: React.ReactNode;
  /** Small thumbnail or tool icon in left header */
  thumbnailSrc?: string | null;
  iconFallback?: React.ReactNode;
  /** Optional button on right side of left card header (e.g. Reset Crop / Re-run AI) */
  headerAction?: React.ReactNode;
  /** Main canvas stage (rendered inside fixed lg:h-[430px] dot-grid box) */
  canvasContent: React.ReactNode;
  /** Optional extra className for the canvas container */
  canvasClassName?: string;
  /** Optional left-side footer element (e.g. Preview / Compare toggle) */
  footerLeft?: React.ReactNode;
  /** Built-in Copy & Share action helpers */
  onCopy?: () => void;
  isCopied?: boolean;
  copyDisabled?: boolean;
  onShare?: () => void;
  shareDisabled?: boolean;
  /** Optional custom right footer elements instead of/in addition to Copy & Share */
  footerRightExtra?: React.ReactNode;
  /** Optional top compact summary card in Right Column (Card 1) */
  rightSummaryCard?: React.ReactNode;
  /** Main scrollable controls inside Right Card 2 */
  rightControls: React.ReactNode;
  /** Pinned bottom CTA + SendToToolBar inside Right Card 2 */
  rightActions: React.ReactNode;
}

/**
 * Shared 2-column image workbench locking left canvas to lg:h-[430px]
 * inside a balanced lg:h-[550px] left/right card layout matching Image Compressor.
 */
export const ImageWorkbenchFrame: React.FC<ImageWorkbenchFrameProps> = ({
  isDark,
  filename,
  onFilenameChange,
  readOnlyFilename,
  metaText,
  thumbnailSrc,
  iconFallback,
  headerAction,
  canvasContent,
  canvasClassName = '',
  footerLeft,
  onCopy,
  isCopied = false,
  copyDisabled = false,
  onShare,
  shareDisabled = false,
  footerRightExtra,
  rightSummaryCard,
  rightControls,
  rightActions,
}) => {
  const showShare = Boolean(onShare && isShareSupported());

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
      {/* LEFT COLUMN: Fixed-Height lg:h-[550px] Canvas Card */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col">
        <div
          className={`border rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between space-y-2 lg:h-[550px] transition-colors relative overflow-hidden ${
            isDark
              ? 'bg-zinc-900/90 border-zinc-800 shadow-xs'
              : 'bg-white border-zinc-200 shadow-xs'
          }`}
        >
          {/* Left Card Header Row */}
          <div className="flex items-center justify-between gap-3 px-0.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className={`w-7 h-7 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border ${
                  isDark
                    ? 'bg-zinc-800 border-zinc-700/60 text-zinc-400'
                    : 'bg-zinc-100 border-zinc-200/80 text-zinc-500'
                }`}
              >
                {thumbnailSrc ? (
                  <img
                    src={thumbnailSrc}
                    alt="Source thumbnail"
                    className="w-full h-full object-cover select-none"
                  />
                ) : (
                  iconFallback
                )}
              </div>

              <div className="min-w-0 flex-1">
                {onFilenameChange ? (
                  <div className="flex items-center gap-1 max-w-xs sm:max-w-sm">
                    <input
                      type="text"
                      value={filename ?? ''}
                      onChange={(e) => onFilenameChange(e.target.value)}
                      aria-label="Output picture filename"
                      placeholder="Image name"
                      className={`w-full min-w-0 px-1.5 py-0.5 rounded-md text-xs font-semibold border transition-colors focus:outline-none ${
                        isDark
                          ? 'bg-transparent border-transparent hover:border-zinc-700 focus:border-red-500 focus:bg-zinc-950 text-zinc-100'
                          : 'bg-transparent border-transparent hover:border-zinc-300 focus:border-red-500 focus:bg-zinc-50 text-zinc-900'
                      }`}
                    />
                    <Pencil className="w-3 h-3 text-zinc-400 shrink-0 pointer-events-none" />
                  </div>
                ) : (
                  <div
                    className={`px-1.5 py-0.5 text-xs font-semibold truncate max-w-xs sm:max-w-sm ${
                      isDark ? 'text-zinc-100' : 'text-zinc-900'
                    }`}
                  >
                    {readOnlyFilename}
                  </div>
                )}

                <div
                  className={`flex items-center gap-1 px-1.5 text-[11px] font-mono truncate ${
                    isDark ? 'text-zinc-400' : 'text-zinc-500'
                  }`}
                >
                  {metaText}
                </div>
              </div>
            </div>

            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>

          {/* Locked Dot-Grid Preview Canvas Area (lg:h-[430px]) */}
          <div
            className={`relative rounded-xl overflow-hidden bg-zinc-100/70 dark:bg-zinc-950/70 h-[240px] sm:h-[340px] lg:h-[430px] shrink-0 flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80 ${canvasClassName}`}
            style={{
              backgroundImage: isDark
                ? 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)'
                : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
              backgroundSize: '16px 16px',
            }}
          >
            {canvasContent}
          </div>

          {/* Compact Footer Action Row */}
          <div className="flex flex-wrap items-center justify-between text-xs text-zinc-500 px-0.5 pt-0.5 gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">{footerLeft}</div>

            <div className="flex items-center gap-1.5 shrink-0">
              {footerRightExtra}
              {onCopy && (
                <button
                  type="button"
                  onClick={onCopy}
                  disabled={copyDisabled}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    isDark
                      ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-750'
                      : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200'
                  }`}
                >
                  <Copy className="w-3 h-3 text-zinc-500" />
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              )}

              {showShare && (
                <button
                  type="button"
                  onClick={onShare}
                  disabled={shareDisabled}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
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

      {/* RIGHT COLUMN: Fixed-Height lg:h-[550px] Toolbar & Actions */}
      <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-2.5 lg:h-[550px]">
        {rightSummaryCard && (
          <div
            className={`p-3 rounded-2xl border space-y-2 transition-colors shrink-0 ${
              isDark ? 'bg-zinc-900/90 border-zinc-800 shadow-xs' : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            {rightSummaryCard}
          </div>
        )}

        <div
          className={`p-3 sm:p-3.5 rounded-2xl border flex-1 flex flex-col justify-between gap-2 min-h-0 transition-colors ${
            isDark ? 'bg-zinc-900/90 border-zinc-800 shadow-xs' : 'bg-white border-zinc-200 shadow-xs'
          }`}
        >
          <div className="space-y-2.5 overflow-y-auto no-scrollbar pr-0.5">
            {rightControls}
          </div>

          <div className="pt-1.5 space-y-1.5 shrink-0">{rightActions}</div>
        </div>
      </div>
    </div>
  );
};
