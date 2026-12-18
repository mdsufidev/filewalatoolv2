'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { HomePage } from '@/components/layout/HomePage';
import { getToolRouteUrl } from '@/core/urlRoutes';

export function HomePageClient() {
  const router = useRouter();

  return (
    <HomePage
      selectedCategory="all"
      onLaunchTool={(section, subToolId) => router.push(getToolRouteUrl(section, subToolId))}
      onNavigatePage={(page) => router.push(`/${page}`)}
      currentPath="/"
    />
  );
}
