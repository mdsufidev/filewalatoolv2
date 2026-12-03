import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';

export const metadata: Metadata = {
  title: { absolute: 'Disclaimer | FileWala Tool' },
  description:
    'Official disclaimer for FileWala Tool Indian government portal presets (PAN, Passport, UPSC, SSC) and client-side utilities.',
  alternates: { canonical: 'https://www.filewalatool.com/disclaimer' },
};

export default function DisclaimerPage() {
  return <LegalPageClient page="disclaimer" />;
}
