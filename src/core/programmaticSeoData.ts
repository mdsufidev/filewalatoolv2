import type { FlagshipSeoConfig } from './flagshipSeoData';

export interface ProgrammaticTargetPage extends FlagshipSeoConfig {
  section: 'image-tools' | 'document-tools';
  subToolId: 'compressor' | 'gov-compressor';
  defaultTargetKb: number;
}

function buildImageKbPage(params: {
  kb: number;
  useCaseTitle: string;
  useCaseDesc: string;
  extraFaqs?: { question: string; answer: string }[];
}): ProgrammaticTargetPage {
  const { kb, useCaseTitle, useCaseDesc, extraFaqs = [] } = params;
  const slug = `compress-image-to-${kb}kb`;
  const url = `https://www.filewalatool.com/${slug}`;
  const toolName = `Compress Image to ${kb}KB`;
  const title = `Compress Image to ${kb}KB Online Free (${useCaseTitle}) | FileWala`;
  const description = `Reduce JPG, PNG, WebP & HEIC photo size under ${kb}KB online in seconds without losing clarity. Ideal for ${useCaseDesc}. 100% browser-based, zero uploads.`;
  const intro = `Compress any photo or scanned document strictly under ${kb}KB in seconds. FileWala automatically adjusts JPEG/WebP quality and dimensions locally in your browser so your image meets the ${kb}KB limit for ${useCaseDesc} with zero server uploads.`;

  const faqs = [
    {
      question: `How can I compress an image to exactly under ${kb}KB without losing quality?`,
      answer: `Drop your JPG, PNG, WebP, or HEIC photo on this page — Target KB mode is pre-set to ${kb}KB. The local binary-search engine finds the sharpest quality that stays strictly under ${kb}KB.`,
    },
    {
      question: `Is my photo uploaded to a server when compressing to ${kb}KB?`,
      answer: `No. Compression runs 100% client-side inside your browser RAM using HTML5 Canvas. Your photos and documents never leave your device.`,
    },
    ...extraFaqs,
  ];

  return {
    id: slug,
    toolName,
    slug: `/${slug}`,
    section: 'image-tools',
    subToolId: 'compressor',
    defaultTargetKb: kb,
    title,
    description,
    canonicalUrl: url,
    intro,
    category: 'image-tools',
    matchingSubToolIds: [slug],
    faqs,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          '@id': `${url}#app`,
          name: `FileWala ${toolName}`,
          url,
          applicationCategory: 'MultimediaApplication',
          operatingSystem: 'All (Modern Web Browser)',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
          description,
        },
        {
          '@type': 'FAQPage',
          '@id': `${url}#faq`,
          mainEntity: faqs.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        },
      ],
    },
  };
}

function buildPdfKbPage(params: {
  kb: number;
  useCaseTitle: string;
  useCaseDesc: string;
}): ProgrammaticTargetPage {
  const { kb, useCaseTitle, useCaseDesc } = params;
  const slug = `compress-pdf-to-${kb}kb`;
  const url = `https://www.filewalatool.com/${slug}`;
  const toolName = `Compress PDF to ${kb}KB`;
  const title = `Compress PDF to ${kb}KB Online Free (${useCaseTitle}) | FileWala`;
  const description = `Shrink PDF documents under ${kb}KB online with crisp, legible text. Built for ${useCaseDesc}. 100% client-side browser compression with zero uploads.`;
  const intro = `Reduce multi-page PDF documents strictly under ${kb}KB while keeping text, roll numbers, and signatures readable. Ideal for ${useCaseDesc} — processed completely in local browser memory.`;

  const faqs = [
    {
      question: `How do I compress a PDF file to under ${kb}KB?`,
      answer: `Upload your PDF on this page with the ${kb}KB limit pre-selected. FileWala optimizes page resolution and compresses embedded images locally until the output PDF is under ${kb}KB.`,
    },
    {
      question: `Will text stay readable in a ${kb}KB PDF?`,
      answer: `Yes. Text clarity enhancement sharpens dark ink and cleans scanner noise before compression so names, dates, and marks remain legible.`,
    },
  ];

  return {
    id: slug,
    toolName,
    slug: `/${slug}`,
    section: 'document-tools',
    subToolId: 'gov-compressor',
    defaultTargetKb: kb,
    title,
    description,
    canonicalUrl: url,
    intro,
    category: 'document-tools',
    matchingSubToolIds: [slug],
    faqs,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          '@id': `${url}#app`,
          name: `FileWala ${toolName}`,
          url,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All (Modern Web Browser)',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
          description,
        },
        {
          '@type': 'FAQPage',
          '@id': `${url}#faq`,
          mainEntity: faqs.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        },
      ],
    },
  };
}

export const PROGRAMMATIC_SEO_PAGES: Record<string, ProgrammaticTargetPage> = {
  'compress-image-to-20kb': buildImageKbPage({
    kb: 20,
    useCaseTitle: 'Signature & SSC/PAN',
    useCaseDesc: 'SSC signatures, NSDL PAN signatures, and UPSC forms',
  }),
  'compress-image-to-50kb': buildImageKbPage({
    kb: 50,
    useCaseTitle: 'PAN & Govt Photo',
    useCaseDesc: 'PAN card photos, SSC CGL/CHSL photos, and exam applications',
  }),
  'compress-image-to-100kb': buildImageKbPage({
    kb: 100,
    useCaseTitle: 'Aadhaar, EPFO & Jobs',
    useCaseDesc: 'EPFO KYC, Aadhaar updates, Driving License, and job portals',
  }),
  'compress-image-to-200kb': buildImageKbPage({
    kb: 200,
    useCaseTitle: 'Banking & Railway RRB',
    useCaseDesc: 'SBI/IBPS banking forms, Railway RRB, and passport uploads',
  }),
  'compress-image-to-500kb': buildImageKbPage({
    kb: 500,
    useCaseTitle: 'Certificates & Docs',
    useCaseDesc: 'caste, income, domicile certificates, and web uploads',
  }),
  'compress-pdf-to-100kb': buildPdfKbPage({
    kb: 100,
    useCaseTitle: 'EPFO & Portal PDF',
    useCaseDesc: 'EPFO, Aadhaar proof, and Driving License PDF uploads',
  }),
  'compress-pdf-to-200kb': buildPdfKbPage({
    kb: 200,
    useCaseTitle: 'Banking & Exam PDF',
    useCaseDesc: 'SBI/IBPS, Railway RRB, and scholarship PDF submissions',
  }),
  'compress-pdf-to-500kb': buildPdfKbPage({
    kb: 500,
    useCaseTitle: 'Certificates & ITR PDF',
    useCaseDesc: 'marksheets, ITR documents, and university portal uploads',
  }),
};

export function getProgrammaticSeoPage(slug?: string): ProgrammaticTargetPage | null {
  if (!slug) return null;
  const clean = slug.replace(/^\//, '').trim();
  return PROGRAMMATIC_SEO_PAGES[clean] || null;
}
