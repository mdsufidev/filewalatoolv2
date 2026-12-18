import type { Metadata } from 'next';
import { CategoryHubClient } from '@/components/layout/CategoryHubClient';

export const metadata: Metadata = {
  title: { absolute: 'All Free Client-Side File, Image, PDF & Govt Tools | FileWala' },
  description:
    'Browse all 35+ free in-browser utilities: image compression to KB, PDF merge & compress, format converters, and Indian government form photo resizers.',
  alternates: { canonical: 'https://www.filewalatool.com/tools' },
  openGraph: {
    type: 'website',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    title: 'All Free Client-Side File, Image, PDF & Govt Tools | FileWala',
    description:
      'Complete directory of 100% browser-based image, PDF, converter, and government document utilities.',
    url: 'https://www.filewalatool.com/tools',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FileWala Tool Suite' }],
  },
};

export default function AllToolsPage() {
  return <CategoryHubClient category="all" currentPath="/tools" />;
}
