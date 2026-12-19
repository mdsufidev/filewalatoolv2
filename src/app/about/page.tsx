import type { Metadata } from 'next';
import { LegalPageClient } from '@/components/pages/LegalPageClient';
import { ABOUT_FAQS } from '@/components/pages/aboutData';

export const metadata: Metadata = {
  title: {
    absolute:
      'About FileWalaTool — Local-First File & Exam Utilities | Naizon.in',
  },
  description:
    'Learn about FileWalaTool by Naizon.in, founded by Muhammad Sufiyan (@mdsufidev). 100% in-browser image, PDF, and Indian government exam form utilities with zero server uploads.',
  alternates: { canonical: 'https://www.filewalatool.com/about' },
  openGraph: {
    type: 'website',
    url: 'https://www.filewalatool.com/about',
    title: 'About FileWalaTool — Local-First File & Exam Utilities',
    description:
      'Founded by Muhammad Sufiyan (@mdsufidev) under Naizon.in. Process UPSC, SSC, PAN, PDF, and image files directly in your browser with zero uploads.',
    siteName: 'FileWalaTool',
    locale: 'en_IN',
  },
};

const ABOUT_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'AboutPage',
      '@id': 'https://www.filewalatool.com/about#webpage',
      url: 'https://www.filewalatool.com/about',
      name: 'About FileWalaTool',
      isPartOf: { '@id': 'https://www.filewalatool.com/#website' },
      about: { '@id': 'https://www.filewalatool.com/#naizon' },
      mainEntity: { '@id': 'https://www.filewalatool.com/#founder' },
    },
    {
      '@type': 'Organization',
      '@id': 'https://www.filewalatool.com/#naizon',
      name: 'Naizon.in',
      url: 'https://naizon.in',
      logo: 'https://www.filewalatool.com/naizon-logo.png',
      founder: { '@id': 'https://www.filewalatool.com/#founder' },
      sameAs: [
        'https://naizon.in',
        'https://www.reddit.com/r/filewalatool/',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': 'https://www.filewalatool.com/#website',
      name: 'FileWalaTool',
      alternateName: ['FileWala Tool'],
      url: 'https://www.filewalatool.com',
      publisher: { '@id': 'https://www.filewalatool.com/#naizon' },
    },
    {
      '@type': 'Person',
      '@id': 'https://www.filewalatool.com/#founder',
      name: 'Muhammad Sufiyan',
      alternateName: ['Muhamd Sufiyan', 'mdsufidev'],
      jobTitle: 'Founder & CEO',
      worksFor: { '@id': 'https://www.filewalatool.com/#naizon' },
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Kushinagar',
        addressRegion: 'Uttar Pradesh',
        addressCountry: 'IN',
      },
      sameAs: [
        'https://github.com/mdsufidev',
        'https://linkedin.com/in/mdsufidev',
        'https://instagram.com/mdsufidev',
        'https://naizon.in',
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': 'https://www.filewalatool.com/about#faq',
      mainEntity: ABOUT_FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
  ],
};

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT_JSON_LD) }}
      />
      <LegalPageClient page="about" />
    </>
  );
}
