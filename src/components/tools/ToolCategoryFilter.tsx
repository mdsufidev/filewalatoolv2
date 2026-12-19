'use client';

import React from 'react';
import { CATEGORIES_CONFIG, ToolCategory } from '../../core/toolsData';
import { getCategoryRouteUrl } from '../../core/urlRoutes';

interface ToolCategoryFilterProps {
  selectedCategory: ToolCategory;
  onSelectCategory: (category: ToolCategory) => void;
  className?: string;
}

/**
 * Responsive Category Filter Pills
 * - Mobile: Clean centered multi-row wrapped pills (matching Reference Image 1)
 * - PC / Desktop: Centered single horizontal row of rounded pills (matching Reference Image 2)
 * - Active pill: Solid dark pill with high contrast
 * - Inactive pills: Clean white/surface pill with subtle border
 * - Semantic <a> tags with canonical category route for search crawlers & middle-click
 */
export const ToolCategoryFilter: React.FC<ToolCategoryFilterProps> = ({
  selectedCategory,
  onSelectCategory,
  className = '',
}) => {
  return (
    <div className={`w-full border-b border-[#E2E0D8] dark:border-[#2A2A27] ${className}`}>
      <nav
        className="flex flex-wrap md:flex-nowrap items-center justify-center gap-1 sm:gap-2 max-w-full px-2 select-none"
        aria-label="Tool Categories"
      >
        {CATEGORIES_CONFIG.map((cat) => {
          const isActive = selectedCategory === cat.id;
          const href = cat.id === 'all' ? '/' : getCategoryRouteUrl(cat.id);

          return (
            <a
              key={cat.id}
              href={href}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                  return;
                }
                e.preventDefault();
                onSelectCategory(cat.id);
              }}
              className={`relative inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-[13.5px] sm:text-[14.5px] tracking-[-0.015em] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] no-underline ${
                isActive
                  ? 'text-[#171717] dark:text-[#F5F4F0] font-bold'
                  : 'text-[#5E5D59] dark:text-[#9D9B95] font-medium hover:text-[#171717] dark:hover:text-[#F5F4F0]'
              }`}
            >
              <span>{cat.name}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-[2px] bg-[#C84B31]"
                />
              )}
            </a>
          );
        })}
      </nav>
    </div>
  );
};
