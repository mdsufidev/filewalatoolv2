import type { Metadata } from 'next';
import { HomePageClient } from '@/components/layout/HomePageClient';

export const metadata: Metadata = {
  alternates: {
    canonical: 'https://www.filewalatool.com/',
  },
  openGraph: {
    type: 'website',
    title: 'FileWala Tool - Indian Government Document & Photo Resizer Suite',
    description:
      '100% Client-Side Indian Government Document Resizer. Precision photo and signature compliance for PAN, Passport Seva, UPSC & SSC.',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    url: 'https://www.filewalatool.com/',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'FileWala Tool - Free 100% Client-Side In-Browser File Utilities',
      },
    ],
  },
};

export default function Home() {
  return <HomePageClient />;
}
