import { ImageResponse } from 'next/og';
import { notFound } from 'next/navigation';
import { resolveRouteFromUrl } from '@/core/urlRoutes';
import { getFlagshipSeoForTool } from '@/core/flagshipSeoData';
import { getProgrammaticSeoPage } from '@/core/programmaticSeoData';
import { ALL_TOOLS } from '@/core/toolsData';

export const alt = 'FileWala Tool - Free Client-Side Online Tool';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

const CATEGORY_LABELS: Record<string, string> = {
  'image-tools': 'IMAGE TOOL',
  'pdf-tools': 'PDF TOOL',
  convert: 'FORMAT CONVERTER',
  'document-tools': 'GOVT & EXAM DOCS',
};

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = resolveRouteFromUrl(`/${slug}`);
  if (!resolved.activeTool) {
    notFound();
  }
  const progSeo = getProgrammaticSeoPage(slug);
  const section = resolved.activeTool?.section || 'image-tools';
  const subToolId = resolved.activeTool?.subToolId || slug;
  const seo = progSeo || getFlagshipSeoForTool(section, subToolId);
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);

  const title =
    progSeo?.toolName ||
    matchedTool?.name ||
    seo?.toolName ||
    slug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

  const subtitle =
    seo?.description ||
    matchedTool?.description ||
    'Fast, private in-browser file tool with zero server uploads.';

  const badge = CATEGORY_LABELS[section] || 'IN-BROWSER TOOL';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #09090b 0%, #18181b 55%, #27272a 100%)',
          color: '#fafafa',
          padding: '64px 72px',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row: Brand & Category Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: '#e11d2a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '26px',
                fontWeight: 900,
                color: '#ffffff',
              }}
            >
              F
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.02em', color: '#ffffff' }}>
                FileWala Tool
              </span>
              <span style={{ fontSize: '16px', color: '#a1a1aa' }}>filewalatool.com</span>
            </div>
          </div>

          <div
            style={{
              padding: '10px 20px',
              borderRadius: '999px',
              background: 'rgba(225, 29, 42, 0.16)',
              border: '1px solid rgba(225, 29, 42, 0.45)',
              color: '#fda4af',
              fontSize: '18px',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            {badge}
          </div>
        </div>

        {/* Center: Tool Name & Concise Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1000px' }}>
          <div
            style={{
              fontSize: title.length > 34 ? '54px' : '64px',
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: '#ffffff',
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: '24px',
              lineHeight: 1.4,
              color: '#d4d4d8',
              maxWidth: '940px',
            }}
          >
            {subtitle.length > 145 ? `${subtitle.slice(0, 142)}...` : subtitle}
          </div>
        </div>

        {/* Bottom Trust Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '20px',
            paddingTop: '24px',
            borderTop: '1px solid rgba(255,255,255,0.12)',
            fontSize: '19px',
            color: '#a1a1aa',
          }}
        >
          <span style={{ color: '#34d399', fontWeight: 700 }}>100% Client-Side</span>
          <span>•</span>
          <span>Zero Server Uploads</span>
          <span>•</span>
          <span>Free &amp; Instant in Browser</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
