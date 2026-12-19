'use client';

import React from 'react';
import { Download, Loader2 } from 'lucide-react';

interface MobileStickyBarProps {
  onDownload: () => void;
  disabled?: boolean;
  isProcessing?: boolean;
  downloadLabel?: string;
  statsLabel?: string;
  statsSubLabel?: string;
  badge?: string;
}

/**
 * High-Converting Mobile Sticky Action Bar
 * Floats at the bottom of the viewport on mobile screens (<1024px)
 * ensuring the user never has to scroll down searching for the download button.
 */
export const MobileStickyBar: React.FC<MobileStickyBarProps> = ({
  onDownload,
  disabled = false,
  isProcessing = false,
  downloadLabel = 'Download',
  statsLabel,
  statsSubLabel,
  badge,
}) => {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 px-2.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:p-3 bg-[#F5F4F0]/95 dark:bg-[#161615]/95 backdrop-blur-sm border-t border-[#E2E0D8] dark:border-[#2A2A27] lg:hidden select-none">
      <div className="max-w-md mx-auto flex items-center justify-between gap-3">
        {/* Left Stats / Info */}
        <div className="min-w-0 flex-1">
          {statsLabel ? (
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-xs font-mono font-bold text-[#171717] dark:text-[#F5F4F0] truncate">
                {statsLabel}
              </span>
              {badge && (
                <span className="px-1.5 py-0.2 rounded-[4px] text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/50">
                  {badge}
                </span>
              )}
            </div>
          ) : null}
          {statsSubLabel && (
            <p className="text-[10px] text-[#5E5D59] dark:text-[#9D9B95] font-mono truncate">
              {statsSubLabel}
            </p>
          )}
        </div>

        {/* Right Download Button */}
        <button
          type="button"
          disabled={disabled || isProcessing}
          onClick={onDownload}
          className="py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Processing...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>{downloadLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
