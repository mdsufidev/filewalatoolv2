'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { PrivacyPolicy } from '@/components/pages/PrivacyPolicy';

export default function PrivacyPage() {
  const router = useRouter();

  return (
    <PrivacyPolicy
      onBackHome={() => router.push('/')}
      onNavigate={(page) => router.push(`/${page}`)}
    />
  );
}
