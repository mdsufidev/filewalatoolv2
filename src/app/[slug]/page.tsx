import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { resolveRouteFromUrl } from '@/core/urlRoutes';
import { getFlagshipSeoForTool } from '@/core/flagshipSeoData';
import { PROGRAMMATIC_SEO_PAGES, getProgrammaticSeoPage } from '@/core/programmaticSeoData';
import { getImageToolContent } from '@/core/imageToolsContent';
import { PDF_TOOLS_CONTENT } from '@/core/pdfToolsContent';
import { GOV_TOOLS_CONTENT } from '@/core/govToolsContent';
import { ALL_TOOLS } from '@/core/toolsData';
import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { ToolEditorialSeoSection } from '@/components/tools/ToolEditorialSeoSection';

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
  'image-to-text',
  'image-to-base64',
  'batch-image-cropper',
  'filter-adjust',
  ...Object.keys(PROGRAMMATIC_SEO_PAGES),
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
      title: 'Tool Not Found',
    };
  }

  const { section, subToolId } = resolved.activeTool;
  const progSeo = getProgrammaticSeoPage(slug);
  const seo = progSeo || getFlagshipSeoForTool(section, subToolId);
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);

  const rawTitle = seo?.title || `${matchedTool?.name || subToolId} - Free In-Browser Tool | FileWala`;
  const description =
    seo?.description ||
    matchedTool?.description ||
    '100% Client-Side In-Browser Tool. Fast, private, and secure with zero server uploads.';
  const canonicalUrl = seo?.canonicalUrl || `https://www.filewalatool.com/${slug}`;

  return {
    title: /filewala/i.test(rawTitle) ? { absolute: rawTitle } : rawTitle,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: 'website',
      siteName: 'FileWala Tool',
      locale: 'en_IN',
      title: rawTitle,
      description,
      url: canonicalUrl,
    },
    twitter: {
      card: 'summary_large_image',
      title: rawTitle,
      description,
    },
  };
}

export default async function ToolPage({ params }: Props) {
  const { slug } = await params;
  const resolved = resolveRouteFromUrl(`/${slug}`);

  if (!resolved.activeTool) {
    notFound();
  }

  const { section, subToolId, defaultTargetKb } = resolved.activeTool;
  const progSeo = getProgrammaticSeoPage(slug);
  const seo = progSeo || getFlagshipSeoForTool(section, subToolId);
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);
  const imageContent = section === 'image-tools' || section === 'convert' ? getImageToolContent(slug) : undefined;
  const pdfContent = section === 'pdf-tools' ? (PDF_TOOLS_CONTENT[slug] || PDF_TOOLS_CONTENT[subToolId]) : undefined;
  const govContent = section === 'document-tools' ? (GOV_TOOLS_CONTENT[slug] || GOV_TOOLS_CONTENT[subToolId]) : undefined;

  const displayName = progSeo?.toolName || matchedTool?.name || seo?.toolName || slug.replace(/-/g, ' ');
  const canonicalUrl = seo?.canonicalUrl || `https://www.filewalatool.com/${slug}`;
  const summaryText =
    seo?.intro ||
    imageContent?.whatItDoes ||
    pdfContent?.whatItDoes ||
    govContent?.whatItDoes ||
    matchedTool?.description;
  const faqs = seo?.faqs?.length
    ? seo.faqs
    : imageContent?.faqs || pdfContent?.faqs || govContent?.faqs || [];

  const baseSchema =
    seo?.schema ||
    ({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          '@id': `${canonicalUrl}#app`,
          name: `FileWala ${displayName}`,
          url: canonicalUrl,
          applicationCategory: section === 'pdf-tools' ? 'UtilitiesApplication' : 'MultimediaApplication',
          operatingSystem: 'All (Modern Web Browser)',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
          description: summaryText || `${displayName} — 100% client-side in-browser tool with zero uploads.`,
        },
        ...(faqs.length > 0
          ? [
              {
                '@type': 'FAQPage',
                '@id': `${canonicalUrl}#faq`,
                mainEntity: faqs.map((f) => ({
                  '@type': 'Question',
                  name: f.question,
                  acceptedAnswer: { '@type': 'Answer', text: f.answer },
                })),
              },
            ]
          : []),
      ],
    } as const);

  const categoryMetaMap: Record<string, { name: string; url: string }> = {
    'image-tools': { name: 'Image Tools', url: 'https://www.filewalatool.com/image-tools' },
    'pdf-tools': { name: 'PDF Tools', url: 'https://www.filewalatool.com/pdf-tools' },
    'document-tools': { name: 'Document Tools', url: 'https://www.filewalatool.com/document-tools' },
    convert: { name: 'Format Converters', url: 'https://www.filewalatool.com/convert-tools' },
  };
  const catCrumb = categoryMetaMap[section] || {
    name: 'All Tools',
    url: 'https://www.filewalatool.com/tools',
  };
  const breadcrumbNode = {
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.filewalatool.com/' },
      { '@type': 'ListItem', position: 2, name: catCrumb.name, item: catCrumb.url },
      { '@type': 'ListItem', position: 3, name: displayName, item: canonicalUrl },
    ],
  };

  const existingGraph = Array.isArray((baseSchema as any)['@graph'])
    ? (baseSchema as any)['@graph']
    : [];
  const hasBreadcrumb = existingGraph.some((n: any) => n?.['@type'] === 'BreadcrumbList');
  const jsonLdSchema =
    existingGraph.length > 0 && !hasBreadcrumb
      ? { ...baseSchema, '@graph': [...existingGraph, breadcrumbNode] }
      : baseSchema;

  return (
    <main className="min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchema) }}
      />
      <ToolWorkspace
        section={section}
        subToolId={subToolId}
        defaultTargetKb={defaultTargetKb}
        customTitle={progSeo?.toolName}
        canonicalPath={progSeo ? `/${slug}` : undefined}
      />

      <div className="px-4">
        <ToolEditorialSeoSection
          slug={slug}
          section={section}
          displayName={displayName}
          summaryText={summaryText}
          faqs={faqs}
        />
      </div>
    </main>
  );
}
