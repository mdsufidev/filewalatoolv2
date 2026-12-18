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
        <h1 className="text-sm sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-white leading-tight truncate">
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
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-750 text-[11px] sm:text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3 text-zinc-500" />
            <span>{resetLabel}</span>
          </button>
        )}
        {onReplace && (
          <button
            type="button"
            onClick={onReplace}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-750 text-[11px] sm:text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors shadow-2xs cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 text-zinc-500" />
            <span>{replaceLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
