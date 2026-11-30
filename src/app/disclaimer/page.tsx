'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Disclaimer } from '@/components/pages/Disclaimer';

export default function DisclaimerPage() {
  const router = useRouter();

  return (
    <Disclaimer
      onBackHome={() => router.push('/')}
      onNavigate={(page) => router.push(`/${page}`)}
    />
  );
}
