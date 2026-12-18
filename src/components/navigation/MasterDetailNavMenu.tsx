'use client';

import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MainNavSection } from '../layout/Navbar';
import { getToolRouteUrl } from '../../core/urlRoutes';

export interface MasterNavTool {
  id: string;
  name: string;
  subToolId: string;
  section: MainNavSection;
}

export interface MasterNavCategory {
  id: MainNavSection;
  name: string;
  hubUrl: string;
  tools: MasterNavTool[];
}

export const MASTER_NAV_DATA: MasterNavCategory[] = [
  {
    id: 'document-tools',
    name: 'Govt & Exam Forms',
    hubUrl: '/document-tools',
    tools: [
      { id: 'upsc-photo-maker', name: 'UPSC Photo Maker', subToolId: 'upsc-photo-maker', section: 'document-tools' },
      { id: 'ssc-resizer', name: 'SSC Photo & Sign', subToolId: 'ssc-resizer', section: 'document-tools' },
      { id: 'pan-photo-resize', name: 'PAN Photo Resizer', subToolId: 'pan-photo-resize', section: 'document-tools' },
      { id: 'signature-resize', name: 'PAN Signature Resizer', subToolId: 'signature-resize', section: 'document-tools' },
      { id: 'passport-photo-resize', name: 'Passport Photo Resizer', subToolId: 'passport-photo-resize', section: 'document-tools' },
      { id: 'passport-signature-resize', name: 'Passport Signature', subToolId: 'passport-signature-resize', section: 'document-tools' },
      { id: 'gov-compressor', name: 'Gov Form Compressor', subToolId: 'gov-compressor', section: 'document-tools' },
    ],
  },
  {
    id: 'image-tools',
    name: 'Image Tools',
    hubUrl: '/image-tools',
    tools: [
      { id: 'compressor', name: 'Image Compressor', subToolId: 'compressor', section: 'image-tools' },
      { id: 'resizer', name: 'Image Resizer', subToolId: 'resizer', section: 'image-tools' },
      { id: 'bg-remover', name: 'Background Remover', subToolId: 'bg-remover', section: 'image-tools' },
      { id: 'face-enhancer', name: 'AI Face Enhancer', subToolId: 'face-enhancer', section: 'image-tools' },
      { id: 'cropper', name: 'Image Cropper', subToolId: 'cropper', section: 'image-tools' },
      { id: 'batch', name: 'Batch Processor', subToolId: 'batch', section: 'image-tools' },
      { id: 'adjust', name: 'Filters & Adjust', subToolId: 'adjust', section: 'image-tools' },
      { id: 'rounded', name: 'Rounded Corners', subToolId: 'rounded', section: 'image-tools' },
      { id: 'watermark', name: 'Image Watermarker', subToolId: 'watermark', section: 'image-tools' },
      { id: 'meme', name: 'Meme Generator', subToolId: 'meme', section: 'image-tools' },
      { id: 'palette', name: 'Color Palette', subToolId: 'palette', section: 'image-tools' },
      { id: 'base64', name: 'Image to Base64', subToolId: 'base64', section: 'image-tools' },
      { id: 'image-to-text', name: 'Image to Text (OCR)', subToolId: 'image-to-text', section: 'image-tools' },
    ],
  },
  {
    id: 'pdf-tools',
    name: 'PDF Tools',
    hubUrl: '/pdf-tools',
    tools: [
      { id: 'merge-pdf', name: 'Merge PDF', subToolId: 'merge-pdf', section: 'pdf-tools' },
      { id: 'compress-pdf', name: 'Compress PDF', subToolId: 'compress-pdf', section: 'pdf-tools' },
      { id: 'split-pdf', name: 'Split PDF', subToolId: 'split-pdf', section: 'pdf-tools' },
      { id: 'pdf-to-jpg', name: 'PDF to Image', subToolId: 'pdf-to-jpg', section: 'pdf-tools' },
      { id: 'image-to-pdf', name: 'Image to PDF', subToolId: 'image-to-pdf', section: 'pdf-tools' },
      { id: 'rotate-pdf', name: 'Rotate PDF', subToolId: 'rotate-pdf', section: 'pdf-tools' },
      { id: 'pdf-to-word', name: 'PDF to Word', subToolId: 'pdf-to-word', section: 'pdf-tools' },
      { id: 'pdf-to-text', name: 'PDF to Text (OCR)', subToolId: 'pdf-to-text', section: 'pdf-tools' },
    ],
  },
  {
    id: 'convert',
    name: 'Converters',
    hubUrl: '/convert-tools',
    tools: [
      { id: 'heic-to-jpg', name: 'HEIC to JPG', subToolId: 'heic-to-jpg', section: 'convert' },
      { id: 'png-to-webp', name: 'PNG to WebP', subToolId: 'png-to-webp', section: 'convert' },
      { id: 'webp-to-jpg', name: 'WebP to JPG', subToolId: 'webp-to-jpg', section: 'convert' },
      { id: 'jpg-to-webp', name: 'JPG to WebP', subToolId: 'jpg-to-webp', section: 'convert' },
      { id: 'jpg-to-png', name: 'JPG to PNG', subToolId: 'jpg-to-png', section: 'convert' },
      { id: 'png-to-jpg', name: 'PNG to JPG', subToolId: 'png-to-jpg', section: 'convert' },
      { id: 'svg-to-png', name: 'SVG to PNG', subToolId: 'svg-to-png', section: 'convert' },
      { id: 'avif-to-jpg', name: 'AVIF to JPG', subToolId: 'avif-to-jpg', section: 'convert' },
    ],
  },
];

export interface MasterDetailNavMenuProps {
  initialCategory?: MainNavSection;
  activeToolId?: string;
  activeSection?: MainNavSection | null;
  onSelectTool: (section: MainNavSection, subToolId: string) => void;
  onSelectCategoryHub: (section: MainNavSection) => void;
  onClose?: () => void;
  className?: string;
}

export const MasterDetailNavMenu: React.FC<MasterDetailNavMenuProps> = ({
  initialCategory = 'document-tools',
  activeToolId,
  activeSection,
  onSelectTool,
  onSelectCategoryHub,
  onClose,
  className = '',
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<MainNavSection>(initialCategory);

  useEffect(() => {
    setActiveCategoryId(initialCategory);
  }, [initialCategory]);

  const activeCategory =
    MASTER_NAV_DATA.find((c) => c.id === activeCategoryId) || MASTER_NAV_DATA[0];

  const handleToolClick = (section: MainNavSection, subToolId: string) => {
    onSelectTool(section, subToolId);
    if (onClose) onClose();
  };

  const handleHubClick = (section: MainNavSection) => {
    onSelectCategoryHub(section);
    if (onClose) onClose();
  };

  return (
    <div className={`select-none ${className}`}>
      {/* ========================================================= */}
      {/* DESKTOP VIEW: Two-Panel Cascading Flyout (Side-by-Side)   */}
      {/* Matching Reference Image Exactly                          */}
      {/* ========================================================= */}
      <div className="hidden md:flex flex-row-reverse items-start gap-2.5 animate-in fade-in-0 zoom-in-95 duration-150">
        {/* RIGHT CARD: MAIN TOOLS (Master Categories) */}
        <div className="w-[220px] bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl shadow-zinc-950/10 dark:shadow-black/60 p-2 shrink-0">
          <div className="px-3 pt-2 pb-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            MAIN TOOLS
          </div>

          <div className="space-y-1 pt-0.5">
            {MASTER_NAV_DATA.map((cat) => {
              const isActive = cat.id === activeCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseEnter={() => setActiveCategoryId(cat.id)}
                  onClick={() => handleHubClick(cat.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer text-left ${
                    isActive
                      ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 font-semibold'
                      : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-850 hover:text-zinc-950 dark:hover:text-white font-medium'
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  {isActive ? (
                    <ChevronLeft className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-zinc-400 dark:text-zinc-500 opacity-60" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* LEFT CARD: SUBMENU FLYOUT (Detail Tools List) */}
        <div className="w-[260px] bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl shadow-zinc-950/10 dark:shadow-black/60 p-2 shrink-0 animate-in fade-in-50 duration-150">
          {/* Header Title */}
          <div className="px-3.5 pt-2 pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
            <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-50 tracking-tight">
              {activeCategory.name}
            </h3>
          </div>

          {/* Sub-tools List */}
          <div className="py-1 space-y-0.5">
            {activeCategory.tools.map((tool) => {
              const toolUrl = getToolRouteUrl(tool.section, tool.subToolId);
              const isCurrentTool = activeToolId === tool.subToolId;
              return (
                <a
                  key={tool.id}
                  href={toolUrl}
                  onClick={(e) => {
                    e.preventDefault();
                    handleToolClick(tool.section, tool.subToolId);
                  }}
                  className={`w-full text-left px-3.5 py-2 rounded-lg text-sm transition-colors cursor-pointer truncate block ${
                    isCurrentTool
                      ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-zinc-850 font-medium'
                  }`}
                >
                  {tool.name}
                </a>
              );
            })}
          </div>

          {/* Footer Link: View all → */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 px-3.5 pb-1">
            <a
              href={activeCategory.hubUrl}
              onClick={(e) => {
                e.preventDefault();
                handleHubClick(activeCategory.id);
              }}
              className="text-sm font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <span>→</span>
            </a>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MOBILE VIEW: Full-Width Clean Sheet + 2x2 Category Grid   */}
      {/* ========================================================= */}
      <div className="md:hidden w-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl p-3 space-y-2.5">
        {/* 2x2 Category Grid (Zero horizontal scroll clipping) */}
        <div className="grid grid-cols-2 gap-1.5 pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
          {MASTER_NAV_DATA.map((cat) => {
            const isActive = cat.id === activeCategoryId;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                className={`px-2.5 py-2 rounded-xl text-xs text-center transition-colors cursor-pointer truncate border ${
                  isActive
                    ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-semibold'
                    : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Active Category Tool List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-[50vh] overflow-y-auto pr-0.5">
          {activeCategory.tools.map((tool) => {
            const toolUrl = getToolRouteUrl(tool.section, tool.subToolId);
            const isCurrentTool = activeToolId === tool.subToolId;
            return (
              <a
                key={tool.id}
                href={toolUrl}
                onClick={(e) => {
                  e.preventDefault();
                  handleToolClick(tool.section, tool.subToolId);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer truncate block ${
                  isCurrentTool
                    ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400 font-semibold'
                    : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium'
                }`}
              >
                {tool.name}
              </a>
            );
          })}
        </div>

        {/* Category Footer: View all → */}
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between px-1">
          <a
            href={activeCategory.hubUrl}
            onClick={(e) => {
              e.preventDefault();
              handleHubClick(activeCategory.id);
            }}
            className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>View all {activeCategory.name}</span>
            <span>→</span>
          </a>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white px-2 py-1 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
