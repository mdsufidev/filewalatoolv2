'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { TermsAndConditions } from '@/components/pages/TermsAndConditions';

export default function TermsPage() {
  const router = useRouter();

  return (
    <TermsAndConditions
      onBackHome={() => router.push('/')}
      onNavigate={(page) => router.push(`/${page}`)}
    />
  );
}
