import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Layers,
  MonitorSmartphone,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { FLAGSHIP_SEO_TOOLS } from '@/core/flagshipSeoData';
import { PROGRAMMATIC_SEO_PAGES } from '@/core/programmaticSeoData';

export interface SeoFaqItem {
  question: string;
  answer: string;
}

interface ToolEditorialSeoSectionProps {
  slug: string;
  section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools';
  displayName: string;
  summaryText?: string;
  faqs?: SeoFaqItem[];
}

interface EditorialOverride {
  heroTitle: string;
  row1Title: string;
  row1Text: string;
  row1Badge: string;
  row2Title: string;
  row2Text: string;
  row2Badge: string;
  row3Title: string;
  row3Text: string;
  howTitle: string;
  steps: string[];
  previewHeader: string;
  previewField1Label: string;
  previewField1Value: string;
  previewField2Label: string;
  previewField2Value: string;
  previewCta: string;
  gridTitle: string;
  related: { name: string; href: string }[];
}

const SLUG_OVERRIDES: Record<string, Partial<EditorialOverride>> = {
  'image-resizer': {
    heroTitle: 'Resize Images to Exact Size, Preserve Quality',
    row1Title: 'Fast & Exact Image Resizer',
    row1Text:
      'Resize your photos effortlessly in pixels (px), percentage (%), or physical units (cm, mm, inches) with 72–300 DPI support across Windows, Mac, Android, and iPhone.',
    row1Badge: '1080×1080',
    row2Title: 'Smaller Dimensions, Same Sharp Quality',
    row2Text:
      'Lock Aspect Ratio to prevent stretching, choose Stretch, Contain, or Cover fit modes, turn on No Upscale protection, and export clean JPG, PNG, or WebP files.',
    row2Badge: 'NO DISTORTION',
    howTitle: 'How to Resize an Image Online for Free',
    steps: [
      'Drop your image into the green box, paste with Ctrl+V, or import from Dropbox.',
      'Enter exact Width × Height in pixels, %, cm, or select a social/exam preset.',
      'Pick output format (JPG, PNG, WebP) and Aspect Ratio / Fit mode.',
      'Download your resized image (or ZIP for batch files) instantly.',
    ],
    previewHeader: 'RESIZE WORKSPACE',
    previewField1Label: 'Width',
    previewField1Value: '1080 px',
    previewField2Label: 'Height',
    previewField2Value: '1080 px',
    previewCta: 'Download Resized Image',
  },
  'compress-image': {
    heroTitle: 'Shrink Image Size to KB, Preserve Quality',
    row1Title: 'Fast & Exact Target KB Compressor',
    row1Text:
      'Compress photos to exact portal thresholds like 20 KB, 50 KB, 100 KB, or 200 KB automatically. Drop multiple photos and optimize them in seconds on mobile or desktop.',
    row1Badge: 'UNDER 50 KB',
    row2Title: 'Smaller File Size, Crisp Visual Detail',
    row2Text:
      'Choose Quality Slider or Target KB solver mode, compare Before vs After side-by-side, and convert heavy PNGs to lightweight JPG or WebP without losing clarity.',
    row2Badge: '-78% SAVED',
    howTitle: 'How to Compress an Image to KB Online',
    steps: [
      'Drop your JPG, PNG, WebP, AVIF, or HEIC photo into the green box or paste with Ctrl+V.',
      'Choose Quality % or switch to Target KB mode (20KB, 50KB, 100KB, 200KB, or custom).',
      'Preview the live compressed file size and compare sharpness side-by-side.',
      'Click Download (or Download All ZIP for batch photos) with zero watermark.',
    ],
    previewHeader: 'TARGET KB SOLVER',
    previewField1Label: 'Target Limit',
    previewField1Value: '≤ 50 KB',
    previewField2Label: 'Output',
    previewField2Value: '46.4 KB',
    previewCta: 'Download Compressed Photo',
    related: [
      { name: 'Image Resizer', href: '/image-resizer' },
      { name: 'Compress Under 50KB', href: '/compress-image-to-50kb' },
      { name: 'Compress Under 20KB', href: '/compress-image-to-20kb' },
      { name: 'PAN Photo Resizer', href: '/pan-photo-resize' },
      { name: 'UPSC Photo Maker', href: '/upsc-photo-maker' },
      { name: 'Compress PDF', href: '/compress-pdf' },
    ],
  },
  'compress-pdf': {
    heroTitle: 'Shrink PDF Size, Preserve Document Quality',
    row1Title: 'Fast & Exact PDF Size Compressor',
    row1Text:
      'Reduce heavy PDF documents under 100 KB, 200 KB, 500 KB, or 1 MB directly in your browser. Ideal for Sarkari form uploads, email attachments, and portals.',
    row1Badge: 'UNDER 100 KB',
    row2Title: 'Smaller PDFs, Readable Text & Scans',
    row2Text:
      'Pick Extreme, Recommended, Low, or Custom Target KB compression to balance crisp readability with strict portal size limits.',
    row2Badge: 'TEXT-SAFE',
    previewHeader: 'PDF COMPRESSOR',
    previewField1Label: 'Target Size',
    previewField1Value: '≤ 100 KB',
    previewField2Label: 'Privacy',
    previewField2Value: '0 Uploads',
    previewCta: 'Download Compressed PDF',
  },
  'merge-pdf': {
    heroTitle: 'Combine Multiple PDFs in Seconds',
    row1Title: 'Fast Drag-and-Drop PDF Merger',
    row1Text:
      'Combine certificates, mark sheets, invoices, and scanned pages into one clean PDF file directly inside your browser.',
    row1Badge: 'MULTI-PDF',
    row2Title: 'Reorder Pages Before Exporting',
    row2Text:
      'Arrange PDF files in any sequence, preview page counts, and merge everything into a single print-ready document with zero quality loss.',
    row2Badge: 'LOSSLESS',
    previewHeader: 'PDF MERGE QUEUE',
    previewField1Label: 'Order',
    previewField1Value: 'Drag & Sort',
    previewField2Label: 'Output',
    previewField2Value: 'Single PDF',
    previewCta: 'Download Merged PDF',
  },
  'bg-remover': {
    heroTitle: 'Remove Image Background Free in Seconds',
    row1Title: 'Clean AI Subject Cutout in Browser',
    row1Text:
      'Remove backgrounds from portraits, products, and ID photos directly in your browser using local WebGPU/WASM AI—no server uploads.',
    row1Badge: 'TRANSPARENT',
    row2Title: 'Switch to White, Passport Blue, or Custom BG',
    row2Text:
      'Export transparent PNG or instantly apply pure white, passport blue, or custom solid backgrounds for forms and e-commerce.',
    row2Badge: 'PNG · JPG',
    previewHeader: 'BG REMOVER',
    previewField1Label: 'Output',
    previewField1Value: 'Transparent',
    previewField2Label: 'Privacy',
    previewField2Value: '0 Uploads',
    previewCta: 'Download Cutout PNG',
  },
  'face-enhancer': {
    heroTitle: 'Unblur & Enhance Face Photos in HD',
    row1Title: 'Multi-Face AI Restoration & Upscaling',
    row1Text:
      'Restore blurry portraits, group photos, and low-light faces directly inside your browser using local neural models with zero uploads.',
    row1Badge: 'STUDIO 4K',
    row2Title: 'Natural Skin Detail & Sharp Eyes',
    row2Text:
      'Compare Before vs After with an interactive slider and export crisp HD portraits without artificial over-smoothing.',
    row2Badge: 'HD CLARITY',
    previewHeader: 'FACE ENHANCER',
    previewField1Label: 'Mode',
    previewField1Value: 'Studio Ultra',
    previewField2Label: 'Privacy',
    previewField2Value: 'Browser GPU',
    previewCta: 'Download Enhanced Photo',
  },
  'crop-image': {
    heroTitle: 'Crop, Rotate & Straighten Photos Easily',
    row1Title: 'Exact Aspect Ratios & Circle Crop',
    row1Text:
      'Crop photos to 1:1, 4:5, 16:9, Passport ratios, or transparent Circle avatars, plus rotate 90° and straighten tilted scans.',
    row1Badge: '1:1 · 16:9',
    row2Title: 'Lossless Framing & Flip Controls',
    row2Text:
      'Mirror images horizontally or vertically and export clean JPG, PNG, or WebP cutouts without losing resolution.',
    row2Badge: 'CIRCLE PNG',
    previewHeader: 'CROP & ROTATE',
    previewField1Label: 'Preset',
    previewField1Value: '1:1 / Circle',
    previewField2Label: 'Privacy',
    previewField2Value: '0 Uploads',
    previewCta: 'Download Cropped Image',
  },
  'pan-photo-resize': {
    heroTitle: 'PAN Card Photo Resizer (NSDL & UTIITSL)',
    row1Title: 'Exact 197×276 px & 213×213 px Calibration',
    row1Text:
      'Automatically format PAN application photos to Protean NSDL (197×276 px) or UTIITSL (213×213 px) at 200/300 DPI.',
    row1Badge: '20–50 KB',
    row2Title: 'Strict Under-50 KB Portal Compliance',
    row2Text:
      'Byte-accurate compression keeps your PAN photo strictly within portal KB limits so your form never fails upload validation.',
    row2Badge: '200 DPI',
    previewHeader: 'PAN PORTAL SPEC',
    previewField1Label: 'Dimensions',
    previewField1Value: '213×213 px',
    previewField2Label: 'Size Limit',
    previewField2Value: '< 50 KB',
    previewCta: 'Download PAN Photo',
  },
  'upsc-photo-maker': {
    heroTitle: 'UPSC Photo Maker with Name & Date Stamp',
    row1Title: 'Automatic Name & DOP Banner',
    row1Text:
      'Add candidate Name and Date of Photo (DOP) cleanly below your portrait in 350×350 px format for UPSC OTR, CSE, NDA, and CDS.',
    row1Badge: 'NAME + DOP',
    row2Title: 'Strict 20–300 KB OTR Compliance',
    row2Text:
      'Exports crisp 200 DPI JPG photos locked strictly between 20 KB and 300 KB directly in your browser.',
    row2Badge: '350×350 PX',
    previewHeader: 'UPSC OTR SPEC',
    previewField1Label: 'Dimensions',
    previewField1Value: '350×350 px',
    previewField2Label: 'Size Range',
    previewField2Value: '20–300 KB',
    previewCta: 'Download UPSC Photo',
  },
  'ssc-photo-signature': {
    heroTitle: 'SSC Photo & Signature Resizer',
    row1Title: 'CGL, CHSL, MTS & GD Portal Presets',
    row1Text:
      'Format SSC photos to 20–50 KB (3.5×4.5 cm) and signatures to strictly 10–20 KB with crisp black-on-white contrast.',
    row1Badge: '20–50 KB',
    row2Title: 'Zero Rejection Signature Optimization',
    row2Text:
      'Removes dull paper shadows on mobile-captured signatures while keeping file weight strictly inside 10–20 KB.',
    row2Badge: '10–20 KB',
    previewHeader: 'SSC PORTAL SPEC',
    previewField1Label: 'Photo',
    previewField1Value: '20–50 KB',
    previewField2Label: 'Signature',
    previewField2Value: '10–20 KB',
    previewCta: 'Download SSC File',
  },
  'passport-photo': {
    heroTitle: 'Passport Seva Photo Maker (35×45 mm)',
    row1Title: 'Biometric Alignment & 300 DPI Export',
    row1Text:
      'Format Indian Passport Seva digital photos (630×810 px) or 35×45 mm print sheets cleanly between 10 KB and 250 KB.',
    row1Badge: '35×45 MM',
    row2Title: 'Print Sheet & Single Photo Ready',
    row2Text:
      'Align head/eye framing with the biometric guide and export single digital photos or printable 4×6 sheets locally.',
    row2Badge: '300 DPI',
    previewHeader: 'PASSPORT SEVA',
    previewField1Label: 'Digital',
    previewField1Value: '630×810 px',
    previewField2Label: 'Size',
    previewField2Value: '10–250 KB',
    previewCta: 'Download Passport Photo',
  },
  'heic-to-jpg': {
    heroTitle: 'Convert iPhone HEIC to JPG Instantly',
    row1Title: 'Batch HEIC/HEIF Decoding in Browser',
    row1Text:
      'Convert Apple iPhone HEIC photos to universally compatible JPG or PNG directly in your browser without uploading private photos.',
    row1Badge: 'HEIC → JPG',
    row2Title: 'Full Resolution & Quality Slider',
    row2Text:
      'Preserve original camera resolution, batch convert multiple HEIC files, and download individually or as a ZIP.',
    row2Badge: 'BATCH ZIP',
    previewHeader: 'HEIC CONVERTER',
    previewField1Label: 'Input',
    previewField1Value: '.HEIC / .HEIF',
    previewField2Label: 'Output',
    previewField2Value: 'Crisp .JPG',
    previewCta: 'Download JPG',
  },
};

function buildCategoryDefaults(
  section: ToolEditorialSeoSectionProps['section'],
  displayName: string
): EditorialOverride {
  const isPdf = section === 'pdf-tools';
  const isGov = section === 'document-tools';
  const isConvert = section === 'convert';

  const unitLabel = isPdf ? 'PDF' : 'Image';
  const defaultRelated = isPdf
    ? [
        { name: 'Merge PDF', href: '/merge-pdf' },
        { name: 'Compress PDF', href: '/compress-pdf' },
        { name: 'Split PDF', href: '/split-pdf' },
        { name: 'PDF to Image', href: '/pdf-to-image' },
        { name: 'Image to PDF', href: '/image-to-pdf' },
        { name: 'PDF to Word', href: '/pdf-to-word' },
      ]
    : isGov
    ? [
        { name: 'PAN Photo Resizer', href: '/pan-photo-resize' },
        { name: 'UPSC Photo Maker', href: '/upsc-photo-maker' },
        { name: 'SSC Photo & Signature', href: '/ssc-photo-signature' },
        { name: 'Passport Photo', href: '/passport-photo' },
        { name: 'Gov KB Compressor', href: '/kb-resizer' },
        { name: 'Image Compressor', href: '/compress-image' },
      ]
    : isConvert
    ? [
        { name: 'HEIC to JPG', href: '/heic-to-jpg' },
        { name: 'PNG to JPG', href: '/png-to-jpg' },
        { name: 'JPG to PNG', href: '/jpg-to-png' },
        { name: 'PNG to WebP', href: '/png-to-webp' },
        { name: 'AVIF to JPG', href: '/avif-to-jpg' },
        { name: 'Image Compressor', href: '/compress-image' },
      ]
    : [
        { name: 'Image Compressor', href: '/compress-image' },
        { name: 'Image Resizer', href: '/image-resizer' },
        { name: 'Crop & Rotate', href: '/crop-image' },
        { name: 'AI BG Remover', href: '/bg-remover' },
        { name: 'AI Face Enhancer', href: '/face-enhancer' },
        { name: 'PAN Photo Resizer', href: '/pan-photo-resize' },
      ];

  return {
    heroTitle: `${displayName} — Fast, Free & 100% Private`,
    row1Title: `Fast & Reliable ${displayName}`,
    row1Text: isGov
      ? `Format your photos, signatures, and certificates to exact Indian government portal pixel, DPI, and KB rules directly inside your browser.`
      : `Process your ${unitLabel.toLowerCase()} files instantly in your browser across Windows, macOS, Android, and iPhone without installing any app.`,
    row1Badge: isGov ? 'PORTAL READY' : isPdf ? 'PDF ENGINE' : 'IN-BROWSER',
    row2Title: 'Clean Output, Crisp Quality',
    row2Text: isGov
      ? 'Automatic dimension calibration and strict KB threshold optimization ensure zero portal rejection on UPSC, SSC, PAN, and Passport Seva.'
      : `Fine-tune settings with real-time preview so your exported ${unitLabel.toLowerCase()} stays sharp, lightweight, and ready to share.`,
    row2Badge: isGov ? 'STRICT KB' : 'HIGH QUALITY',
    row3Title: 'Private Local Processing, Zero Uploads',
    row3Text:
      'Every file is processed locally in your browser memory. Your personal photos, Aadhaar, PAN, Passport, and PDF documents never leave your device.',
    howTitle: `How to Use ${displayName} Online for Free`,
    steps: [
      `Drop your ${isPdf ? 'PDF file(s)' : 'image(s)'} into the green box, paste with Ctrl+V, or import from Dropbox.`,
      'Adjust the presets, dimensions, or quality settings to match your exact requirement.',
      'Preview the live output directly inside your browser workspace.',
      `Click Download to save your processed ${unitLabel.toLowerCase()} with zero watermarks.`,
    ],
    previewHeader: isGov ? 'PORTAL PRESET' : 'LOCAL WORKSPACE',
    previewField1Label: 'Processing',
    previewField1Value: 'Browser RAM',
    previewField2Label: 'Server Upload',
    previewField2Value: '0 Bytes',
    previewCta: `Download Output`,
    gridTitle: `Everything You Need in ${displayName}`,
    related: defaultRelated,
  };
}

export const ToolEditorialSeoSection: React.FC<ToolEditorialSeoSectionProps> = ({
  slug,
  section,
  displayName,
  summaryText,
  faqs: propFaqs,
}) => {
  const defaults = buildCategoryDefaults(section, displayName);
  const override = SLUG_OVERRIDES[slug] || {};
  const c: EditorialOverride = {
    ...defaults,
    ...override,
    related: override.related || defaults.related,
    steps: override.steps || defaults.steps,
  };

  const resolvedFaqs =
    propFaqs && propFaqs.length > 0
      ? propFaqs
      : FLAGSHIP_SEO_TOOLS[slug]?.faqs || [];

  return (
    <section
      aria-label={`${displayName} Guide and Features`}
      className="w-full max-w-4xl mx-auto pt-12 pb-6 space-y-16 text-[#171717] dark:text-[#F5F4F0]"
    >
      {/* 1. Centered Hero Heading */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em]">
          {c.heroTitle}
        </h2>
        {summaryText && (
          <p className="text-sm text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
            {summaryText}
          </p>
        )}
      </div>

      {/* 2. Three Alternating Feature Rows */}
      <div className="space-y-14">
        {/* Row 1: Text Left, Graphic Right */}
        <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-8 sm:gap-12">
          <div className="space-y-2.5">
            <h3 className="text-lg sm:text-xl font-bold tracking-[-0.015em]">
              {c.row1Title}
            </h3>
            <p className="text-sm text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
              {c.row1Text}
            </p>
          </div>

          <div className="flex justify-center">
            <svg viewBox="0 0 240 150" className="w-full max-w-[260px] h-auto" aria-hidden="true">
              <rect x="28" y="18" width="144" height="106" rx="8" fill="#FFFFFF" stroke="#D6D3C9" strokeWidth="1.8" />
              <rect x="44" y="34" width="112" height="74" rx="5" fill="#FAF9F6" stroke="#16A34A" strokeWidth="1.8" strokeDasharray="4 3" />
              <circle cx="72" cy="58" r="9" fill="#FACC15" />
              <path d="M54 98 L82 72 L106 90 L122 78 L146 98 Z" fill="#16A34A" fillOpacity="0.25" />
              <rect x="136" y="14" width="82" height="26" rx="5" fill="#FACC15" stroke="#EAB308" strokeWidth="1.5" />
              <text x="177" y="31" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#171717" fontFamily="monospace">
                {c.row1Badge}
              </text>
              <line x1="28" y1="136" x2="172" y2="136" stroke="#5E5D59" strokeWidth="1.5" />
              <circle cx="28" cy="136" r="2.5" fill="#171717" />
              <circle cx="172" cy="136" r="2.5" fill="#171717" />
            </svg>
          </div>
        </div>

        {/* Row 2: Graphic Left, Text Right */}
        <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-8 sm:gap-12">
          <div className="order-2 md:order-1 flex justify-center">
            <svg viewBox="0 0 240 150" className="w-full max-w-[260px] h-auto" aria-hidden="true">
              <rect x="24" y="24" width="84" height="100" rx="8" fill="#FFFFFF" stroke="#D6D3C9" strokeWidth="1.8" />
              <rect x="36" y="38" width="60" height="44" rx="4" fill="#FAF9F6" stroke="#E2E0D8" strokeWidth="1.5" />
              <rect x="36" y="92" width="46" height="8" rx="2" fill="#E2E0D8" />
              <path d="M112 74 H134" stroke="#16A34A" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M128 68 L135 74 L128 80" fill="none" stroke="#16A34A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="140" y="34" width="76" height="80" rx="8" fill="#FFFFFF" stroke="#16A34A" strokeWidth="1.8" />
              <circle cx="178" cy="66" r="14" fill="#16A34A" fillOpacity="0.15" stroke="#16A34A" strokeWidth="1.8" />
              <path d="M172 66 L176 70 L185 61" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <text x="178" y="98" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#171717" fontFamily="monospace">
                {c.row2Badge}
              </text>
            </svg>
          </div>

          <div className="order-1 md:order-2 space-y-2.5">
            <h3 className="text-lg sm:text-xl font-bold tracking-[-0.015em]">
              {c.row2Title}
            </h3>
            <p className="text-sm text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
              {c.row2Text}
            </p>
          </div>
        </div>

        {/* Row 3: Text Left, Graphic Right */}
        <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-8 sm:gap-12">
          <div className="space-y-2.5">
            <h3 className="text-lg sm:text-xl font-bold tracking-[-0.015em]">
              {c.row3Title}
            </h3>
            <p className="text-sm text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
              {c.row3Text}
            </p>
          </div>

          <div className="flex justify-center">
            <svg viewBox="0 0 240 150" className="w-full max-w-[260px] h-auto" aria-hidden="true">
              <rect x="34" y="22" width="172" height="94" rx="8" fill="#FFFFFF" stroke="#D6D3C9" strokeWidth="1.8" />
              <rect x="22" y="116" width="196" height="9" rx="4" fill="#E2E0D8" />
              <circle cx="120" cy="64" r="24" fill="#16A34A" fillOpacity="0.12" stroke="#16A34A" strokeWidth="1.8" />
              <rect x="110" y="62" width="20" height="14" rx="2.5" fill="#FACC15" stroke="#171717" strokeWidth="1.4" />
              <path d="M114 62 V57 A6 6 0 0 1 126 57 V62" fill="none" stroke="#171717" strokeWidth="1.6" />
              <text x="120" y="104" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#16A34A" fontFamily="monospace">
                100% IN-BROWSER
              </text>
            </svg>
          </div>
        </div>
      </div>

      {/* 3. How To Split Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] overflow-hidden dark:border-[#2E2E2B] dark:bg-[#1B1B19]">
        <div className="p-6 sm:p-8 space-y-4">
          <h3 className="text-lg sm:text-xl font-bold tracking-[-0.015em]">
            {c.howTitle}
          </h3>

          <ol className="space-y-3 text-xs sm:text-[13px] text-[#5E5D59] dark:text-[#9D9B95]">
            {c.steps.map((stepText, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono font-bold text-[#16A34A] pt-0.5">
                  {idx + 1}.
                </span>
                <span>{stepText}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="bg-[#FAF9F6] border-t md:border-t-0 md:border-l border-[#E2E0D8] p-6 sm:p-8 flex items-center justify-center dark:bg-[#161615] dark:border-[#2E2E2B]">
          <div className="w-full max-w-[280px] rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] p-4 space-y-3 dark:border-[#2E2E2B] dark:bg-[#1B1B19]">
            <div className="flex items-center justify-between text-[10.5px] font-mono text-[#5E5D59]">
              <span>{c.previewHeader}</span>
              <span className="text-[#16A34A] font-semibold">LOCAL RAM</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 py-1.5 dark:border-[#2E2E2B] dark:bg-[#161615]">
                <span className="block text-[10px] text-[#5E5D59]">{c.previewField1Label}</span>
                <span className="font-mono text-xs font-bold">{c.previewField1Value}</span>
              </div>
              <div className="rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 py-1.5 dark:border-[#2E2E2B] dark:bg-[#161615]">
                <span className="block text-[10px] text-[#5E5D59]">{c.previewField2Label}</span>
                <span className="font-mono text-xs font-bold">{c.previewField2Value}</span>
              </div>
            </div>
            <div className="h-8 rounded-[4px] bg-[#FACC15] flex items-center justify-center text-xs font-semibold text-[#171717]">
              {c.previewCta}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Everything You Need 2x2 Grid */}
      <div className="space-y-8">
        <h3 className="text-center text-xl sm:text-2xl font-bold tracking-[-0.02em]">
          {c.gridTitle}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
          <div className="flex items-start gap-3">
            <Zap className="h-4 w-4 shrink-0 mt-0.5 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold">Instant Start—No Installation</h4>
              <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
                Runs directly in your browser—no downloads, no sign-ups, and no watermarks.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MonitorSmartphone className="h-4 w-4 shrink-0 mt-0.5 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold">Works on Any Device</h4>
              <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
                Smooth experience across Android, iPhone, Windows, macOS, and Linux browsers.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Layers className="h-4 w-4 shrink-0 mt-0.5 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold">Batch &amp; Multi-Format Support</h4>
              <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
                Handle JPG, PNG, WebP, AVIF, HEIC, or PDF files smoothly with fast local export.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#16A34A]" aria-hidden="true" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold">Zero-Upload Browser Privacy</h4>
              <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
                Every file stays on your device—nothing is ever uploaded or stored remotely.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Long-Tail FAQs (Synced with FAQPage JSON-LD) */}
      {resolvedFaqs.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold tracking-[-0.015em]">
            Frequently Asked Questions
          </h3>

          <div className="divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
            {resolvedFaqs.map((item) => (
              <div key={item.question} className="py-3.5 space-y-1">
                <h4 className="text-xs sm:text-[13px] font-semibold">
                  {item.question}
                </h4>
                <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] leading-relaxed">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Related Tools & Programmatic Presets Internal Links */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#5E5D59] dark:text-[#9D9B95] mr-1">
            Related tools:
          </span>
          {c.related.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium hover:border-[#171717] transition-colors dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:hover:border-[#F5F4F0]"
            >
              <span>{link.name}</span>
              <ArrowUpRight className="h-3 w-3 text-[#5E5D59]" aria-hidden="true" />
            </Link>
          ))}
        </div>

        {(section === 'image-tools' || section === 'document-tools' || slug === 'compress-pdf') && (
          <div className="pt-3 border-t border-[#E2E0D8] dark:border-[#2A2A27] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#5E5D59] dark:text-[#9D9B95] mr-1">
              Quick limits &amp; exam presets:
            </span>
            {Object.keys(PROGRAMMATIC_SEO_PAGES)
              .filter((pSlug) => pSlug !== slug)
              .map((pSlug) => (
                <Link
                  key={pSlug}
                  href={`/${pSlug}`}
                  className="rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] transition-colors dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#9D9B95] dark:hover:border-[#F5F4F0] dark:hover:text-[#F5F4F0]"
                >
                  {PROGRAMMATIC_SEO_PAGES[pSlug].toolName}
                </Link>
              ))}
          </div>
        )}
      </div>
    </section>
  );
};
