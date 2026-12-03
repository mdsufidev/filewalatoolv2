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
      className={`flex items-center gap-1.5 overflow-x-auto py-1.5 px-2 rounded-xl border no-scrollbar ${
        isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
      }`}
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
            className={`group flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-lg border shrink-0 cursor-pointer transition-all max-w-[175px] ${
              isActive
                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 shadow-2xs'
                : isDark
                  ? 'bg-zinc-950/60 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300'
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
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed text-[11px] font-medium shrink-0 cursor-pointer transition-colors ${
          isDark
            ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:border-zinc-600'
            : 'border-zinc-300 text-zinc-700 hover:bg-white hover:border-zinc-400'
        }`}
      >
        <Plus className="w-3 h-3" />
        <span>Add</span>
      </button>
    </div>
  );
};
