'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { HomePage } from '@/components/layout/HomePage';
import { getToolRouteUrl } from '@/core/urlRoutes';
import type { ToolCategory } from '@/core/toolsData';

interface CategoryHubClientProps {
  category: ToolCategory;
  currentPath: string;
}

export function CategoryHubClient({ category, currentPath }: CategoryHubClientProps) {
  const router = useRouter();

  return (
    <HomePage
      selectedCategory={category}
      onLaunchTool={(section, subToolId) => router.push(getToolRouteUrl(section, subToolId))}
      onNavigatePage={(page) => router.push(`/${page}`)}
      currentPath={currentPath}
    />
  );
}
