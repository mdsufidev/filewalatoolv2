import type { Metadata } from 'next';
import { CategoryHubClient } from '@/components/layout/CategoryHubClient';

export const metadata: Metadata = {
  title: { absolute: 'Image Format Converters - HEIC, WebP, PNG, JPG & AVIF | FileWala' },
  description:
    'Convert iPhone HEIC to JPG, PNG to WebP, WebP to JPG, AVIF to JPG, and SVG to PNG instantly in your browser with zero uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/convert-tools' },
  openGraph: {
    type: 'website',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    title: 'Image Format Converters - HEIC, WebP, PNG, JPG & AVIF | FileWala',
    description:
      'Convert HEIC, WebP, PNG, JPG, AVIF, and SVG formats instantly in your browser without uploading files.',
    url: 'https://www.filewalatool.com/convert-tools',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FileWala Format Converters' }],
  },
};

export default function ConvertToolsPage() {
  return <CategoryHubClient category="convert" currentPath="/convert-tools" />;
}
