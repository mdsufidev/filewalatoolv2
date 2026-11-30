'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { HomePage } from '@/components/layout/HomePage';
import { getToolRouteUrl, getCategoryRouteUrl } from '@/core/urlRoutes';

export default function PdfToolsPage() {
  const router = useRouter();

  return (
    <HomePage
      selectedCategory="pdf-tools"
      onSelectCategory={(cat) => router.push(getCategoryRouteUrl(cat))}
      onLaunchTool={(section, subToolId) => router.push(getToolRouteUrl(section, subToolId))}
      onNavigatePage={(page) => router.push(`/${page}`)}
      currentPath="/pdf-tools"
    />
  );
}
