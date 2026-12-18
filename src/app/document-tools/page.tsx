import type { Metadata } from 'next';
import { CategoryHubClient } from '@/components/layout/CategoryHubClient';

export const metadata: Metadata = {
  title: { absolute: 'Indian Govt Form Photo & Signature Resizer - PAN, UPSC, SSC | FileWala' },
  description:
    'Resize and compress photos and signatures for PAN (Protean/UTIITSL), Passport Seva, UPSC (Name & DOP), SSC, and EPFO portals under 20KB-300KB at 200 DPI.',
  alternates: { canonical: 'https://www.filewalatool.com/document-tools' },
  openGraph: {
    type: 'website',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    title: 'Indian Govt Form Photo & Signature Resizer - PAN, UPSC, SSC | FileWala',
    description:
      'Precision 200 DPI photo and signature compliance for PAN, Passport Seva, UPSC, SSC, and banking portals.',
    url: 'https://www.filewalatool.com/document-tools',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FileWala Govt Document Tools' }],
  },
};

export default function DocumentToolsPage() {
  return <CategoryHubClient category="document-tools" currentPath="/document-tools" />;
}
