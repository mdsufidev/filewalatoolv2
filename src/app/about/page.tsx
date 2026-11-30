'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AboutUs } from '@/components/pages/AboutUs';

export default function AboutPage() {
  const router = useRouter();

  return (
    <AboutUs
      onBackHome={() => router.push('/')}
      onNavigate={(page) => router.push(`/${page}`)}
    />
  );
}
