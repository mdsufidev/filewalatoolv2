import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';

export const metadata: Metadata = {
  title: { absolute: 'About FileWala Tool - Privacy-First Client-Side Utilities' },
  description:
    'Learn about FileWala Tool, built by Muhammad Sufiyan (mdsufidev) — 100% browser-based image, PDF, and Indian government form utilities with zero uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/about' },
};

export default function AboutPage() {
  return <LegalPageClient page="about" />;
}
