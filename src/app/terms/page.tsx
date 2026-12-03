import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';

export const metadata: Metadata = {
  title: { absolute: 'Terms & Conditions | FileWala Tool' },
  description:
    'Terms of Service and acceptable usage guidelines for FileWala Tool in-browser file, image, PDF, and document utilities.',
  alternates: { canonical: 'https://www.filewalatool.com/terms' },
};

export default function TermsPage() {
  return <LegalPageClient page="terms" />;
}
