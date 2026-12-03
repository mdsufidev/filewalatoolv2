'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AboutUs } from './AboutUs';
import { ContactUs } from './ContactUs';
import { PrivacyPolicy } from './PrivacyPolicy';
import { TermsAndConditions } from './TermsAndConditions';
import { Disclaimer } from './Disclaimer';

export type LegalPageKey = 'about' | 'contact' | 'privacy' | 'terms' | 'disclaimer';

export function LegalPageClient({ page }: { page: LegalPageKey }) {
  const router = useRouter();
  const onBackHome = () => router.push('/');
  const onNavigate = (target: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy') => {
    router.push(`/${target}`);
  };

  if (page === 'about') return <AboutUs onBackHome={onBackHome} onNavigate={onNavigate} />;
  if (page === 'contact') return <ContactUs onBackHome={onBackHome} onNavigate={onNavigate} />;
  if (page === 'privacy') return <PrivacyPolicy onBackHome={onBackHome} onNavigate={onNavigate} />;
  if (page === 'terms') return <TermsAndConditions onBackHome={onBackHome} onNavigate={onNavigate} />;
  return <Disclaimer onBackHome={onBackHome} onNavigate={onNavigate} />;
}
