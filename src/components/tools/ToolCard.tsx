'use client';

import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ToolItem } from '../../core/toolsData';
import { ToolIconBadge } from './ToolIconBadge';
import { useLanguage } from '../../core/languageContext';
import { getToolRouteUrl } from '../../core/urlRoutes';

interface ToolCardProps {
  tool: ToolItem;
  onLaunch: (
    section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools',
    subToolId: string
  ) => void;
  title: string;
  description: string;
}

/**
 * Practical, Human-Crafted Tool Card
 * - Semantic anchor tag with canonical route destination
 * - Solid 1px neutral border with subtle hover feedback
 * - Restrained typography and zero floating/gradient effects
 * - High density and clean vertical alignment
 */
export const ToolCard: React.FC<ToolCardProps> = ({
  tool,
  onLaunch,
  title,
  description,
}) => {
  const { language } = useLanguage();
  const href = getToolRouteUrl(tool.actionSection, tool.subToolId);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Preserve default browser behavior for modifier keys or middle click (open in new tab/window)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onLaunch(tool.actionSection, tool.subToolId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
      onLaunch(tool.actionSection, tool.subToolId);
    }
  };

  return (
    <a
      href={href}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={`Open ${title}`}
      className="relative group flex flex-col items-center justify-center p-3.5 sm:p-5 rounded-[6px] border border-[#E2E0D8] dark:border-[#2A2A27] bg-[#FAF9F6] dark:bg-[#1B1B19] hover:border-[#B8B5AA] dark:hover:border-[#4A4A44] hover:bg-[#FFFFFF] dark:hover:bg-[#22221F] transition-colors duration-150 cursor-pointer select-none text-center no-underline focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] min-h-[108px] sm:min-h-[120px]"
    >
      <ArrowUpRight
        aria-hidden="true"
        className="absolute top-2.5 right-2.5 h-3.5 w-3.5 text-[#5E5D59] opacity-0 transition-opacity duration-150 group-hover:opacity-100 dark:text-[#9D9B95]"
      />

      {/* Centered Brand Icon */}
      <div className="mb-2.5 shrink-0 flex items-center justify-center">
        <ToolIconBadge
          toolId={tool.id}
          category={tool.category}
          iconName={tool.icon}
        />
      </div>

      {/* Centered Tool Name */}
      <h3 className="text-[13.5px] sm:text-[14.5px] font-semibold text-[#171717] dark:text-[#F5F4F0] tracking-[-0.015em] line-clamp-2 sm:line-clamp-1 max-w-full leading-snug">
        {title}
      </h3>

      {/* Preserved semantically for Google SEO & Screen Readers, visually 100% clean */}
      <span className="sr-only">
        {description} {tool.badge ? `(${tool.badge})` : ''}
      </span>
    </a>
  );
};
