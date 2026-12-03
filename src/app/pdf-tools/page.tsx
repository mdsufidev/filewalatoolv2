import type { Metadata } from 'next';
import { CategoryHubClient } from '@/components/layout/CategoryHubClient';

export const metadata: Metadata = {
  title: { absolute: 'Private Online PDF Tools - Merge, Compress, Split & Convert | FileWala' },
  description:
    'Merge, compress, split, rotate, convert PDF to Word or JPG, and convert images to PDF 100% inside your browser with zero server uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/pdf-tools' },
  openGraph: {
    title: 'Private Online PDF Tools - Merge, Compress, Split & Convert | FileWala',
    description:
      'Merge, compress, split, rotate, and convert PDF files locally in your browser with total privacy.',
    url: 'https://www.filewalatool.com/pdf-tools',
  },
};

export default function PdfToolsPage() {
  return <CategoryHubClient category="pdf-tools" currentPath="/pdf-tools" />;
}
