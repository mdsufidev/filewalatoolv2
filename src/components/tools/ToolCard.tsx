'use client';

import React from 'react';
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
      className="group flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-600 hover:shadow-sm hover:-translate-y-0.5 transition-all duration-150 cursor-pointer select-none text-center no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100 min-h-[104px] sm:min-h-[116px]"
    >
      {/* Centered Brand Icon */}
      <div className="mb-2.5 transition-transform duration-200 ease-out group-hover:scale-105 shrink-0 flex items-center justify-center">
        <ToolIconBadge
          toolId={tool.id}
          category={tool.category}
          iconName={tool.icon}
        />
      </div>

      {/* Centered Tool Name */}
      <h3 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight group-hover:text-[#E11D2A] transition-colors line-clamp-2 sm:line-clamp-1 max-w-full leading-snug">
        {title}
      </h3>

      {/* Preserved semantically for Google SEO & Screen Readers, visually 100% clean */}
      <span className="sr-only">
        {description} {tool.badge ? `(${tool.badge})` : ''}
      </span>
    </a>
  );
};
