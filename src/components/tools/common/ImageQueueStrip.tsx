'use client';

import React, { useRef } from 'react';
import { Plus, X } from 'lucide-react';

export interface QueueStripItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  badgeText?: string;
}

interface ImageQueueStripProps {
  items: QueueStripItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAddFiles: (files: File[]) => void;
  accept?: string;
  isDark?: boolean;
}

/**
 * Compact horizontal filmstrip shown only when 2+ images are loaded into
 * Compressor or Resizer, enabling instant preview switching and batch ZIP export.
 */
export const ImageQueueStrip: React.FC<ImageQueueStripProps> = ({
  items,
  activeId,
  onSelect,
  onRemove,
  onAddFiles,
  accept = 'image/jpeg,image/png,image/webp,image/avif,.heic,.heif',
  isDark = false,
}) => {
  const addInputRef = useRef<HTMLInputElement>(null);

  if (items.length <= 1) return null;

  return (
    <div
      className="flex items-center gap-1.5 overflow-x-auto py-1.5 px-2 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] no-scrollbar dark:border-[#2A2A27] dark:bg-[#1B1B19]"
    >
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept={accept}
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(Array.from(e.target.files));
          }
        }}
      />

      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <div
            key={item.id}
            onClick={() => onSelect(item.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(item.id);
              }
            }}
            className={`group flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-[6px] border shrink-0 cursor-pointer transition-colors max-w-[175px] ${
              isActive
                ? 'bg-[#171717] text-[#F5F4F0] border-[#171717] dark:bg-[#F5F4F0] dark:text-[#171717] dark:border-[#F5F4F0]'
                : 'bg-[#FFFFFF] border-[#E2E0D8] text-[#171717] hover:border-[#B8B5AA] dark:bg-[#161615] dark:border-[#2E2E2B] dark:text-[#F5F4F0]'
            }`}
          >
            <img
              src={item.previewUrl}
              alt={item.name}
              className="w-6 h-6 rounded object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium truncate leading-tight">
                {item.name}
              </div>
              {item.badgeText && (
                <div
                  className={`text-[9px] font-mono leading-tight ${
                    isActive
                      ? 'opacity-80'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {item.badgeText}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(item.id);
              }}
              aria-label={`Remove ${item.name}`}
              className={`p-0.5 rounded opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer ${
                isActive
                  ? 'hover:bg-white/20 dark:hover:bg-black/10'
                  : 'hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => addInputRef.current?.click()}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-dashed border-[#C9C6BC] text-[#5E5D59] hover:bg-[#FFFFFF] hover:border-[#171717] hover:text-[#171717] text-[11px] font-medium shrink-0 cursor-pointer transition-colors dark:border-[#2E2E2B] dark:text-[#9D9B95]"
      >
        <Plus className="w-3 h-3" />
        <span>Add</span>
      </button>
    </div>
  );
};
