'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Search, X, CornerDownLeft } from 'lucide-react';
import { ALL_TOOLS, CATEGORIES_CONFIG, ToolCategory, ToolItem, searchTools } from '../../core/toolsData';
import { useTheme } from '../../core/themeContext';
import { useLanguage } from '../../core/languageContext';
import { ToolIconBadge } from '../tools/ToolIconBadge';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTool: (
    section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools',
    subToolId: string
  ) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectTool,
}) => {
  const [query, setQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<ToolCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { t, tToolName, tToolDesc, language } = useLanguage();

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Filter and rank tools based on canonical search algorithm
  const filteredTools = useMemo(() => {
    return searchTools(ALL_TOOLS, query, selectedFilter);
  }, [query, selectedFilter]);

  // Reset active index when query or filter changes
  useEffect(() => {
    setActiveIndex(0);
  }, [query, selectedFilter]);

  const getCategoryLabel = useCallback(
    (category: string) => {
      switch (category) {
        case 'image-tools':
          return language === 'hi' ? 'फ़ोटो' : 'Photo';
        case 'pdf-tools':
          return 'PDF';
        case 'convert':
          return language === 'hi' ? 'कन्वर्टर' : 'Convert';
        case 'document-tools':
          return language === 'hi' ? 'गवर्नमेंट फॉर्म' : 'Govt Form';
        default:
          return '';
      }
    },
    [language]
  );

  // Auto-focus input when opened & reset search
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedFilter('all');
      setActiveIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Handle keyboard navigation within the dialog
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filteredTools.length === 0 ? 0 : (prev + 1) % filteredTools.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredTools.length === 0
            ? 0
            : (prev - 1 + filteredTools.length) % filteredTools.length
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredTools.length > 0 && filteredTools[activeIndex]) {
          const tool = filteredTools[activeIndex];
          onSelectTool(tool.actionSection, tool.subToolId);
          onClose();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    },
    [filteredTools, activeIndex, onSelectTool, onClose]
  );

  // Keep selected item scrolled into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [activeIndex]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-4 sm:px-6 select-none animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onKeyDown={handleKeyDown}
    >
      {/* Subtle Paper Backdrop */}
      <div
        className="fixed inset-0 bg-[#171717]/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Editorial Command Palette */}
      <div
        className="relative w-full max-w-2xl rounded-[6px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#F5F4F0] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] shadow-xl shadow-black/10 flex flex-col overflow-hidden z-10 animate-in zoom-in-98 duration-100"
      >
        {/* Search Input Bar */}
        <div
          className="flex items-center px-4 py-3.5 border-b border-[#E2E0D8] dark:border-[#2A2A27] gap-3 bg-[#FAF9F6] dark:bg-[#1B1B19]"
        >
          <Search className="w-4 h-4 shrink-0 text-[#5E5D59]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'टूल का नाम या काम खोजें (उदा. compress, merge, pdf, pan)...'
                : 'Search any tool or action (e.g. compress, merge, pdf, pan)...'
            }
            className="w-full bg-transparent text-xs sm:text-sm outline-none font-medium text-[#171717] dark:text-[#F5F4F0] placeholder:text-[#5E5D59] dark:placeholder:text-[#9D9B95]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-[4px] text-[#5E5D59] hover:text-[#171717] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#F5F4F0] dark:bg-[#161615] text-[#5E5D59]"
            >
              ESC
            </kbd>
          )}
        </div>

        {/* Category Filter Strip */}
        <div
          className="flex items-center gap-1.5 px-4 py-2 border-b border-[#E2E0D8] dark:border-[#2A2A27] bg-[#F5F4F0] dark:bg-[#161615] overflow-x-auto no-scrollbar text-xs"
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E5D59] mr-1 shrink-0">
            {language === 'hi' ? 'फ़िल्टर:' : 'Filter:'}
          </span>
          {CATEGORIES_CONFIG.map((cat) => {
            const isSelected = selectedFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedFilter(cat.id)}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer border ${
                  isSelected
                    ? 'bg-[#171717] text-[#F5F4F0] dark:bg-[#F5F4F0] dark:text-[#171717] border-[#171717] dark:border-[#F5F4F0] font-semibold'
                    : 'bg-[#FFFFFF] dark:bg-[#1B1B19] border-[#E2E0D8] dark:border-[#2E2E2B] text-[#5E5D59] dark:text-[#9D9B95] hover:border-[#B8B5AA] hover:text-[#171717] dark:hover:text-[#F5F4F0]'
                }`}
              >
                {t(
                  'cat.' +
                    (cat.id === 'all'
                      ? 'all'
                      : cat.id === 'image-tools'
                      ? 'imageTools'
                      : cat.id === 'pdf-tools'
                      ? 'pdfTools'
                      : cat.id === 'convert'
                      ? 'convert'
                      : 'documentTools'),
                  cat.name
                )}
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          className="max-h-[360px] sm:max-h-[400px] overflow-y-auto p-2 space-y-0.5 divide-y-0"
        >
          {filteredTools.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Search className="w-7 h-7 mx-auto stroke-[1.5] text-zinc-300 dark:text-zinc-700" />
              <p className="text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {language === 'hi'
                  ? `"${query}" के लिए कोई टूल नहीं मिला`
                  : `No tools found matching "${query}"`}
              </p>
              <p className="text-xs text-zinc-500">
                {language === 'hi'
                  ? 'जैसे "compress", "pdf", "pan", "crop" या "passport" लिखकर खोजें।'
                  : 'Try searching for "compress", "pdf", "pan", "crop", or "passport".'}
              </p>
            </div>
          ) : (
            filteredTools.map((tool, index) => {
              const isActive = index === activeIndex;
              return (
                <div
                  key={tool.id}
                  data-index={index}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    onSelectTool(tool.actionSection, tool.subToolId);
                    onClose();
                  }}
                  className={`group flex items-center justify-between px-3 py-2 rounded-[6px] transition-colors duration-100 cursor-pointer ${
                    isActive
                      ? 'bg-[#FFFFFF] dark:bg-[#22221F] text-[#171717] dark:text-[#F5F4F0] border border-[#E2E0D8] dark:border-[#2E2E2B]'
                      : 'text-[#5E5D59] dark:text-[#9D9B95] border border-transparent hover:bg-[#FAF9F6] dark:hover:bg-[#1B1B19]'
                  }`}
                >
                  {/* Left: Icon + Tool Name + Compact Badge */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ToolIconBadge
                      toolId={tool.id}
                      category={tool.category}
                      iconName={tool.icon}
                      size="sm"
                    />
                    <span className="font-semibold text-xs sm:text-sm truncate text-[#171717] dark:text-[#F5F4F0]">
                      {tToolName(tool.id, tool.name)}
                    </span>
                    {tool.badge && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#F5F4F0] dark:bg-[#161615] text-[#5E5D59] dark:text-[#9D9B95] shrink-0 hidden sm:inline-block">
                        {tool.badge}
                      </span>
                    )}
                  </div>

                  {/* Right: Category label + Action Key Pill */}
                  <div className="flex items-center gap-2.5 shrink-0 ml-3">
                    <span className="text-[11px] font-mono text-[#5E5D59] dark:text-[#9D9B95] hidden sm:inline-block">
                      {getCategoryLabel(tool.category)}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] flex items-center gap-1 transition-opacity ${
                        isActive
                          ? 'bg-[#C84B31] text-white font-semibold'
                          : 'opacity-0 group-hover:opacity-100 text-[#5E5D59] bg-[#F5F4F0] border border-[#E2E0D8] dark:bg-[#1B1B19] dark:border-[#2E2E2B]'
                      }`}
                    >
                      <span className="hidden sm:inline">{language === 'hi' ? 'खोलें' : 'Open'}</span>
                      <CornerDownLeft className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Hints (Flat 2D Strip) */}
        <div
          className="flex items-center justify-between px-4 py-2 border-t border-[#E2E0D8] dark:border-[#2A2A27] bg-[#FAF9F6] dark:bg-[#1B1B19] text-[11px] font-mono text-[#5E5D59] dark:text-[#9D9B95]"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 py-0.2 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] text-[10px]">↑</kbd>
              <kbd className="px-1 py-0.2 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] text-[10px]">↓</kbd>
              <span className="font-sans ml-1">{language === 'hi' ? 'नेविगेट' : 'Navigate'}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.2 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] text-[10px]">↵</kbd>
              <span className="font-sans ml-1">{language === 'hi' ? 'खोलें' : 'Select'}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.2 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0] text-[10px]">esc</kbd>
              <span className="font-sans ml-1">{language === 'hi' ? 'बंद करें' : 'Close'}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C84B31]" />
            <span className="font-sans text-[11px] tabular-nums">
              {filteredTools.length} {language === 'hi' ? 'टूल्स' : 'tools'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
