import type { Metadata } from 'next';
import { Outfit, Sniglet } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { AppShell } from '@/components/layout/AppShell';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['800', '900'],
  variable: '--font-outfit',
  display: 'swap',
});

const sniglet = Sniglet({
  subsets: ['latin'],
  weight: ['800'],
  variable: '--font-sniglet',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://www.filewalatool.com'),
  title: {
    default: 'FileWala Tool - Indian Government Document & Photo Resizer Suite',
    template: '%s | FileWala Tool',
  },
  description:
    '100% Client-Side Indian Government Document Resizer. Precision photo and signature compliance for PAN (Protean/UTIITSL), Passport Seva (350x450px), UPSC & SSC (with Date Stamp), EPFO & Banking forms under 20KB-300KB.',
  keywords: [
    'PAN card photo resizer',
    'PAN signature resizer 354x157',
    'Passport photo size compressor 35x45mm',
    'UPSC photo resizer with date stamp',
    'SSC photo and signature maker',
    'government form document compressor under 100kb',
    'Protean UTIITSL photo resize',
    'Indian government photo resize',
  ],
  openGraph: {
    type: 'website',
    title: 'FileWala Tool - Indian Government Document & Photo Resizer Suite',
    description:
      '100% Client-Side Indian Government Document Resizer. Precision photo and signature compliance for PAN, Passport Seva, UPSC & SSC.',
    siteName: 'FileWala Tool',
    locale: 'en_IN',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'FileWala Tool - Free 100% Client-Side In-Browser File Utilities',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FileWala Tool - Indian Government Document & Photo Resizer Suite',
    description:
      '100% Client-Side Indian Government Document Resizer. Precision photo and signature compliance for PAN, Passport Seva, UPSC, and SSC.',
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
    },
  },
  icons: {
    icon: [
      { url: '/favicon.ico?v=11' },
      { url: '/favicon.webp?v=11', type: 'image/webp', sizes: '48x48' },
      { url: '/favicon-48x48.png?v=11', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-96x96.png?v=11', sizes: '96x96', type: 'image/png' },
      { url: '/favicon-144x144.png?v=11', sizes: '144x144', type: 'image/png' },
      { url: '/favicon-192x192.png?v=11', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.ico?v=11',
    apple: [
      { url: '/apple-touch-icon.png?v=11', sizes: '180x180' },
      { url: '/web-app-manifest-192x192.png?v=11', sizes: '192x192' },
    ],
  },
  manifest: '/site.webmanifest?v=11',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN" className={`light ${outfit.variable} ${sniglet.variable}`} suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'Organization',
                  '@id': 'https://www.filewalatool.com/#organization',
                  name: 'FileWala Tool',
                  url: 'https://www.filewalatool.com/',
                  logo: {
                    '@type': 'ImageObject',
                    url: 'https://www.filewalatool.com/logo.png',
                  },
                },
                {
                  '@type': 'WebSite',
                  '@id': 'https://www.filewalatool.com/#website',
                  url: 'https://www.filewalatool.com/',
                  name: 'FileWala Tool',
                  publisher: { '@id': 'https://www.filewalatool.com/#organization' },
                  inLanguage: ['en-IN', 'hi-IN'],
                },
                {
                  '@type': 'WebApplication',
                  '@id': 'https://www.filewalatool.com/#webapp',
                  name: 'FileWala Tool - Indian Government Document & Photo Resizer Suite',
                  url: 'https://www.filewalatool.com/',
                  applicationCategory: 'UtilitiesApplication',
                  operatingSystem: 'All',
                  inLanguage: ['en-IN', 'hi-IN', 'en'],
                  description:
                    '100% Client-Side Indian Government Document Resizer. Precision photo and signature compliance for PAN (Protean/UTIITSL), Passport Seva (350x450px), UPSC & SSC (with Date Stamp), EPFO & Banking forms under 20KB-300KB.',
                  offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'INR',
                  },
                },
              ],
            }),
          }}
        />
      </head>
      <body className="min-h-screen bg-white text-zinc-900 antialiased selection:bg-zinc-900 selection:text-white dark:bg-[#09090b] dark:text-zinc-100 dark:selection:bg-zinc-100 dark:selection:text-zinc-950">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
