'use client';

import React from 'react';
import Link from 'next/link';
import { Home, ChevronRight } from 'lucide-react';
import { ALL_TOOLS } from '@/core/toolsData';

interface BreadcrumbsProps {
  section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools';
  subToolId: string;
}

const SECTION_LABELS: Record<string, { label: string; href: string }> = {
  'image-tools': { label: 'Image Tools', href: '/image-tools' },
  'pdf-tools': { label: 'PDF Tools', href: '/pdf-tools' },
  convert: { label: 'Convert Tools', href: '/convert-tools' },
  'document-tools': { label: 'Gov Documents', href: '/document-tools' },
};

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ section, subToolId }) => {
  const sectionMeta = SECTION_LABELS[section] || { label: 'Tools', href: '/tools' };
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);
  const toolName = matchedTool?.name || subToolId.replace(/-/g, ' ');

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://www.filewalatool.com',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: sectionMeta.label,
        item: `https://www.filewalatool.com${sectionMeta.href}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: toolName,
        item: `https://www.filewalatool.com/${subToolId}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mb-3 select-none">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          <Home className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Home</span>
        </Link>

        <ChevronRight className="w-3 h-3 text-zinc-400 dark:text-zinc-600 shrink-0" />

        <Link
          href={sectionMeta.href}
          className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors capitalize"
        >
          {sectionMeta.label}
        </Link>

        <ChevronRight className="w-3 h-3 text-zinc-400 dark:text-zinc-600 shrink-0" />

        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate max-w-[200px] sm:max-w-none" aria-current="page">
          {toolName}
        </span>
      </nav>
    </>
  );
};
