'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ContactUs } from '@/components/pages/ContactUs';

export default function ContactPage() {
  const router = useRouter();

  return (
    <ContactUs
      onBackHome={() => router.push('/')}
      onNavigate={(page) => router.push(`/${page}`)}
    />
  );
}
