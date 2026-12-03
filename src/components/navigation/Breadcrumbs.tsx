'use client';

import React from 'react';
import Link from 'next/link';
import { ALL_TOOLS } from '@/core/toolsData';
import { getToolRouteUrl } from '@/core/urlRoutes';

interface BreadcrumbsProps {
  section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools';
  subToolId: string;
  customTitle?: string;
  canonicalPath?: string;
}

const SECTION_LABELS: Record<string, { label: string; href: string }> = {
  'image-tools': { label: 'Image Tools', href: '/image-tools' },
  'pdf-tools': { label: 'PDF Tools', href: '/pdf-tools' },
  convert: { label: 'Convert Tools', href: '/convert-tools' },
  'document-tools': { label: 'Gov Documents', href: '/document-tools' },
};

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  section,
  subToolId,
  customTitle,
  canonicalPath,
}) => {
  const sectionMeta = SECTION_LABELS[section] || { label: 'Tools', href: '/tools' };
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);
  const toolName = customTitle || matchedTool?.name || subToolId.replace(/-/g, ' ');
  const toolPath = canonicalPath || getToolRouteUrl(section, subToolId);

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
        item: `https://www.filewalatool.com${toolPath}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <nav aria-label="Breadcrumb" className="sr-only">
        <Link href="/">Home</Link>
        <Link href={sectionMeta.href}>{sectionMeta.label}</Link>
        <span aria-current="page">{toolName}</span>
      </nav>
    </>
  );
};
