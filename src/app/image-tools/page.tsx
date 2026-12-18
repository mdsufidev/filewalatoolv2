import type { Metadata } from 'next';
import { CategoryHubClient } from '@/components/layout/CategoryHubClient';

export const metadata: Metadata = {
  title: { absolute: 'Free Online Image Tools - Compress, Resize, Crop & Remove BG | FileWala' },
  description:
    'Free 100% client-side image tools: compress photos to KB, resize by pixels, crop, remove background, add watermark, and batch process with zero uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/image-tools' },
  openGraph: {
    type: 'website',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    title: 'Free Online Image Tools - Compress, Resize, Crop & Remove BG | FileWala',
    description:
      'Compress photos to KB, resize by pixels, crop, and remove background 100% in-browser with zero server uploads.',
    url: 'https://www.filewalatool.com/image-tools',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'FileWala Image Tools' }],
  },
};

export default function ImageToolsPage() {
  return <CategoryHubClient category="image-tools" currentPath="/image-tools" />;
}
