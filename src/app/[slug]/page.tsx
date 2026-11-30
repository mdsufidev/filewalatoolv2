import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { resolveRouteFromUrl } from '@/core/urlRoutes';
import { getFlagshipSeoForTool } from '@/core/flagshipSeoData';
import { ALL_TOOLS } from '@/core/toolsData';
import { ToolWorkspace } from '@/components/tools/ToolWorkspace';

export const dynamicParams = true;

export const TOOL_SLUGS = [
  'image-resizer',
  'compress-image',
  'pan-photo-resize',
  'signature-resize',
  'passport-photo',
  'passport-signature-resize',
  'upsc-photo-maker',
  'ssc-photo-signature',
  'kb-resizer',
  'merge-pdf',
  'compress-pdf',
  'crop-image',
  'bg-remover',
  'face-enhancer',
  'split-pdf',
  'rotate-pdf',
  'pdf-to-image',
  'image-to-pdf',
  'pdf-to-word',
  'pdf-to-text',
  'jpg-to-png',
  'png-to-jpg',
  'heic-to-jpg',
  'png-to-webp',
  'webp-to-jpg',
  'jpg-to-webp',
  'avif-to-jpg',
  'svg-to-png',
  'watermark-image',
  'round-corners',
  'meme-generator',
  'color-palette',
  'image-to-base64',
  'batch-image-cropper',
  'filter-adjust',
  'cyber-cafe-ai-studio',
];

export async function generateStaticParams() {
  return TOOL_SLUGS.map((slug) => ({ slug }));
}

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const resolved = resolveRouteFromUrl(`/${slug}`);

  if (!resolved.activeTool) {
    return {
      title: 'Tool Not Found | FileWala Tool',
    };
  }

  const { section, subToolId } = resolved.activeTool;
  const seo = getFlagshipSeoForTool(section, subToolId);
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);

  const title = seo?.title || `${matchedTool?.name || subToolId} - Free In-Browser Tool | FileWala`;
  const description =
    seo?.description ||
    matchedTool?.description ||
    '100% Client-Side In-Browser Tool. Fast, private, and secure with zero server uploads.';
  const canonicalUrl = seo?.canonicalUrl || `https://www.filewalatool.com/${slug}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `${title} - FileWala Tool`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.png'],
    },
  };
}

export default async function ToolPage({ params }: Props) {
  const { slug } = await params;
  const resolved = resolveRouteFromUrl(`/${slug}`);

  if (!resolved.activeTool) {
    notFound();
  }

  const { section, subToolId } = resolved.activeTool;
  const seo = getFlagshipSeoForTool(section, subToolId);

  return (
    <main className="min-h-screen">
      {seo?.schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(seo.schema) }}
        />
      )}
      <ToolWorkspace section={section} subToolId={subToolId} />
    </main>
  );
}
