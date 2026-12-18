import Link from 'next/link';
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

      {(summaryText || faqs.length > 0) && (
        <section className="w-full max-w-3xl mx-auto px-4 pb-8">
          <details className="group rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40">
            <summary className="flex items-center justify-between px-4 py-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer list-none [&::-webkit-details-marker]:hidden select-none">
              <span>About {displayName} &amp; FAQs</span>
              <span className="text-[11px] text-zinc-400 transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="px-4 pb-4 pt-2.5 border-t border-zinc-200/60 dark:border-zinc-800/60 space-y-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {summaryText && <p>{summaryText}</p>}
              {faqs.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {faqs.map((faq, idx) => (
                    <div key={idx}>
                      <h2 className="font-semibold text-zinc-800 dark:text-zinc-200">{faq.question}</h2>
                      <p className="mt-0.5">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              )}
              {(subToolId === 'compressor' ||
                subToolId === 'gov-compressor' ||
                subToolId === 'compress-pdf' ||
                subToolId === 'resizer' ||
                subToolId === 'cropper' ||
                subToolId === 'passport-photo-resize' ||
                subToolId === 'ssc-resizer' ||
                subToolId === 'pan-photo-resize' ||
                subToolId === 'signature-resize' ||
                subToolId === 'upsc-photo-maker') && (
                <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-zinc-500">Quick limits &amp; portals:</span>
                  {Object.keys(PROGRAMMATIC_SEO_PAGES).map((kbSlug) => (
                    <Link
                      key={kbSlug}
                      href={`/${kbSlug}`}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 text-[11px] hover:border-zinc-400 transition-colors"
                    >
                      {PROGRAMMATIC_SEO_PAGES[kbSlug].toolName}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </details>
        </section>
      )}
    </main>
  );
}
