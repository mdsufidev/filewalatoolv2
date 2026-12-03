import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';

export const metadata: Metadata = {
  title: { absolute: 'Privacy Policy - 100% Client-Side Processing | FileWala' },
  description:
    'Read the FileWala Tool Privacy Policy. All image, PDF, and document processing happens locally in your browser with zero file uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/privacy' },
};

export default function PrivacyPage() {
  return <LegalPageClient page="privacy" />;
}
