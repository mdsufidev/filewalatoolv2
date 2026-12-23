'use client';

import React from 'react';
import { RefreshCw, UploadCloud } from 'lucide-react';

interface WorkbenchHeaderProps {
  title: string;
  onReset?: () => void;
  resetLabel?: string;
  onReplace?: () => void;
  replaceLabel?: string;
  middleSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

/**
 * Shared active-workspace top bar used across Image, Gov, and PDF tools
 * for consistent hierarchy and zero subtitle clutter.
 */
export const WorkbenchHeader: React.FC<WorkbenchHeaderProps> = ({
  title,
  onReset,
  resetLabel = 'Reset',
  onReplace,
  replaceLabel = 'Replace',
  middleSlot,
  rightSlot,
}) => {
  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3 pt-0 pb-0.5 flex-nowrap">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <h1 className="text-[13px] sm:text-lg font-bold tracking-[-0.02em] text-[#171717] dark:text-[#F5F4F0] leading-tight truncate">
          {title}
        </h1>
        {middleSlot}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {rightSlot}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-[6px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FAF9F6] hover:border-[#B8B5AA] hover:bg-[#FFFFFF] dark:bg-[#1B1B19] text-[11px] sm:text-xs font-medium text-[#5E5D59] hover:text-[#171717] dark:text-[#9D9B95] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{resetLabel}</span>
          </button>
        )}
        {onReplace && (
          <button
            type="button"
            onClick={onReplace}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-[6px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#1E1E1C] hover:border-[#171717] text-[11px] sm:text-xs font-semibold text-[#171717] dark:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 text-[#5E5D59]" />
            <span>{replaceLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
