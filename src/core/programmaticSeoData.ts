import type { FlagshipSeoConfig } from './flagshipSeoData';

export interface ProgrammaticTargetPage extends FlagshipSeoConfig {
  section: 'image-tools' | 'document-tools';
  subToolId:
    | 'compressor'
    | 'gov-compressor'
    | 'passport-photo-resize'
    | 'ssc-resizer'
    | 'pan-photo-resize'
    | 'signature-resize'
    | 'upsc-photo-maker'
    | 'resizer'
    | 'cropper'
    | 'bg-remover'
    | 'face-enhancer';
  defaultTargetKb?: number;
}

function buildImageKbPage(params: {
  kb: number;
  slugOverride?: string;
  labelOverride?: string;
  useCaseTitle: string;
  useCaseDesc: string;
  extraFaqs?: { question: string; answer: string }[];
}): ProgrammaticTargetPage {
  const { kb, slugOverride, labelOverride, useCaseTitle, useCaseDesc, extraFaqs = [] } = params;
  const slug = slugOverride || `compress-image-to-${kb}kb`;
  const kbLabel = labelOverride || `${kb}KB`;
  const url = `https://www.filewalatool.com/${slug}`;
  const toolName = `Compress Image to ${kbLabel}`;
  const title = `Compress Image to ${kbLabel} Online Free (${useCaseTitle}) | FileWala`;
  const description = `Reduce JPG, PNG, WebP & HEIC photo size under ${kbLabel} online in seconds without losing clarity. Ideal for ${useCaseDesc}. 100% browser-based, zero uploads.`;
  const intro = `Compress any photo or scanned document strictly under ${kbLabel} in seconds. FileWala automatically adjusts JPEG/WebP quality and dimensions locally in your browser so your image meets the ${kbLabel} limit for ${useCaseDesc} with zero server uploads.`;

  const faqs = [
    {
      question: `How can I compress an image to exactly under ${kbLabel} without losing quality?`,
      answer: `Drop your JPG, PNG, WebP, or HEIC photo on this page — Target KB mode is pre-set to ${kb}KB. The local binary-search engine finds the sharpest quality that stays strictly under ${kbLabel}.`,
    },
    {
      question: `Is my photo uploaded to a server when compressing to ${kbLabel}?`,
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
  slugOverride?: string;
  toolNameOverride?: string;
  useCaseTitle: string;
  useCaseDesc: string;
}): ProgrammaticTargetPage {
  const { kb, slugOverride, toolNameOverride, useCaseTitle, useCaseDesc } = params;
  const slug = slugOverride || `compress-pdf-to-${kb}kb`;
  const url = `https://www.filewalatool.com/${slug}`;
  const toolName = toolNameOverride || `Compress PDF to ${kb}KB`;
  const title = `${toolName} Online Free (${useCaseTitle}) | FileWala`;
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

function buildSpecializedPortalPage(params: {
  slug: string;
  toolName: string;
  title: string;
  description: string;
  intro: string;
  section: 'image-tools' | 'document-tools';
  subToolId:
    | 'gov-compressor'
    | 'passport-photo-resize'
    | 'ssc-resizer'
    | 'pan-photo-resize'
    | 'signature-resize'
    | 'upsc-photo-maker'
    | 'resizer'
    | 'cropper'
    | 'bg-remover'
    | 'face-enhancer';
  defaultTargetKb?: number;
  faqs: { question: string; answer: string }[];
}): ProgrammaticTargetPage {
  const { slug, toolName, title, description, intro, section, subToolId, defaultTargetKb, faqs } = params;
  const url = `https://www.filewalatool.com/${slug}`;
  return {
    id: slug,
    toolName,
    slug: `/${slug}`,
    section,
    subToolId,
    ...(defaultTargetKb !== undefined ? { defaultTargetKb } : {}),
    title,
    description,
    canonicalUrl: url,
    intro,
    category: section,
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
  'compress-image-to-10kb': buildImageKbPage({
    kb: 10,
    useCaseTitle: 'Strict Portal Signature Limit',
    useCaseDesc: 'banking, state PSC, and railway signatures strictly between 10KB-20KB',
  }),
  'compress-image-to-20kb': buildImageKbPage({
    kb: 20,
    useCaseTitle: 'Signature & SSC/PAN',
    useCaseDesc: 'SSC signatures, NSDL PAN signatures, and UPSC forms',
  }),
  'compress-image-to-30kb': buildImageKbPage({
    kb: 30,
    useCaseTitle: 'UPSC & SSC Photo Limit',
    useCaseDesc: 'UPSC, SSC CGL/CHSL, and scholarship passport photos under 30KB',
  }),
  'compress-image-to-40kb': buildImageKbPage({
    kb: 40,
    useCaseTitle: 'State Govt & Job Forms',
    useCaseDesc: 'UPPSC, BPSC, and state government application photo uploads',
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
  'compress-image-to-150kb': buildImageKbPage({
    kb: 150,
    useCaseTitle: 'University & College Portals',
    useCaseDesc: 'CUET, university admissions, and DigiLocker scanned uploads',
  }),
  'compress-image-to-200kb': buildImageKbPage({
    kb: 200,
    useCaseTitle: 'Banking & Railway RRB',
    useCaseDesc: 'SBI/IBPS banking forms, Railway RRB, and passport uploads',
  }),
  'compress-image-to-300kb': buildImageKbPage({
    kb: 300,
    useCaseTitle: 'NTA NEET, JEE & IDs',
    useCaseDesc: 'NEET postcard photos, JEE Main documents, and passport portals',
  }),
  'compress-image-to-500kb': buildImageKbPage({
    kb: 500,
    useCaseTitle: 'Certificates & Docs',
    useCaseDesc: 'caste, income, domicile certificates, and web uploads',
  }),
  'compress-image-to-1mb': buildImageKbPage({
    kb: 1024,
    slugOverride: 'compress-image-to-1mb',
    labelOverride: '1MB',
    useCaseTitle: 'Web & Document Portals',
    useCaseDesc: 'high-resolution ID scans, job portals, and websites strictly under 1MB',
  }),
  'compress-pdf-to-50kb': buildPdfKbPage({
    kb: 50,
    useCaseTitle: 'Single-Page Portal PDF',
    useCaseDesc: 'strict 50KB portal PDF uploads and compact ID proofs',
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
  'compress-pdf-to-300kb': buildPdfKbPage({
    kb: 300,
    useCaseTitle: 'NTA & Admission PDFs',
    useCaseDesc: 'NEET, JEE Main, CUET certificates, and caste proofs under 300KB',
  }),
  'compress-pdf-to-500kb': buildPdfKbPage({
    kb: 500,
    useCaseTitle: 'Certificates & ITR PDF',
    useCaseDesc: 'marksheets, ITR documents, and university portal uploads',
  }),
  'epfo-pdf-compressor': buildPdfKbPage({
    kb: 100,
    slugOverride: 'epfo-pdf-compressor',
    toolNameOverride: 'EPFO PDF Compressor',
    useCaseTitle: 'EPFO UAN KYC & Claims',
    useCaseDesc: 'EPFO bank passbook, cancelled cheque, and Form 15G/19 PDF uploads under 100KB-500KB',
  }),
  'aadhaar-document-compressor': buildPdfKbPage({
    kb: 100,
    slugOverride: 'aadhaar-document-compressor',
    toolNameOverride: 'Aadhaar Document Compressor',
    useCaseTitle: 'UIDAI Proof of Identity/Address',
    useCaseDesc: 'myAadhaar portal PDF uploads strictly under 100KB-2MB with crisp legible text',
  }),
  'neet-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'neet-photo-signature-resize',
    toolName: 'NEET Photo & Signature Resizer',
    title: 'NEET UG Photo, Postcard Size & Signature Resizer Online | FileWala',
    description: 'Resize NEET UG passport photo (10KB-200KB), 4x6 postcard photo, and signature strictly per NTA specifications in-browser with zero uploads.',
    intro: 'Prepare NEET UG application passport photos, 4×6 postcard images, and white-background signatures cleanly inside your browser without uploading documents.',
    section: 'document-tools',
    subToolId: 'passport-photo-resize',
    faqs: [
      {
        question: 'What is the NTA NEET passport and postcard photo size?',
        answer: 'NTA NEET typically requires passport-size photos (10KB-200KB, white background) and 4×6 inch postcard photos (10KB-200KB) plus a running-hand signature (4KB-30KB).',
      },
    ],
  }),
  'jee-main-photo-resizer': buildSpecializedPortalPage({
    slug: 'jee-main-photo-resizer',
    toolName: 'JEE Main Photo & Signature Resizer',
    title: 'JEE Main Photo & Signature Resizer Online Free (NTA Specs) | FileWala',
    description: 'Format JEE Main passport photo (10KB-200KB) and signature (4KB-30KB) accurately per NTA guidelines 100% locally in your browser.',
    intro: 'Resize and compress JEE Main candidate photos and ink signatures strictly to NTA portal dimensions and KB bounds in seconds.',
    section: 'document-tools',
    subToolId: 'passport-photo-resize',
    faqs: [
      {
        question: 'What background and format does JEE Main require?',
        answer: 'JEE Main accepts JPG/JPEG format with 80% face coverage against a clear white background.',
      },
    ],
  }),
  'gate-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'gate-photo-signature-resize',
    toolName: 'GATE Photo & Signature Resizer',
    title: 'GATE Photo & Signature Resizer Online Free (Exact PX & KB) | FileWala',
    description: 'Crop and resize GATE exam candidate photo and signature cleanly to exact pixel aspect ratio and KB quota client-side.',
    intro: 'Format GATE application photographs and rectangular signatures cleanly with crisp ink whitening and exact KB limits.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    faqs: [
      {
        question: 'Does FileWala crop both GATE photo and signature?',
        answer: 'Yes. Select custom dimensions, adjust crop framing, and export compliant JPEG under your target KB.',
      },
    ],
  }),
  'ibps-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'ibps-photo-signature-resize',
    toolName: 'IBPS & SBI Bank Photo Signature Resizer',
    title: 'IBPS PO/Clerk & SBI Photo Signature Resizer (20KB-50KB) | FileWala',
    description: 'Resize IBPS and SBI banking exam photo (200x230px, 20-50KB) and signature/thumb impression (140x60px, 10-20KB) online free.',
    intro: 'Create compliant IBPS, SBI, and RBI banking exam photos, signatures, and thumb impressions offline in browser RAM.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    faqs: [
      {
        question: 'What are standard IBPS photo and signature sizes?',
        answer: 'IBPS typically asks for 200×230 pixels (20-50KB) for photo and 140×60 pixels (10-20KB) for signature in JPG format.',
      },
    ],
  }),
  'rrb-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'rrb-photo-signature-resize',
    toolName: 'Railway RRB Photo & Signature Resizer',
    title: 'Railway RRB NTPC & Group D Photo Signature Resizer | FileWala',
    description: 'Format Railway RRB NTPC, ALP, and Group D photo (35x45mm, 30-70KB) and signature cleanly in your browser with zero uploads.',
    intro: 'Resize Railway Recruitment Board (RRB) candidate photographs and signatures cleanly to portal pixel and KB specs.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    faqs: [
      {
        question: 'Can I set exact pixel and KB limits for RRB forms?',
        answer: 'Yes. Choose preset dimensions or enter exact portal width, height, and KB target.',
      },
    ],
  }),
  'resize-image-to-1080x1080': buildSpecializedPortalPage({
    slug: 'resize-image-to-1080x1080',
    toolName: 'Resize Image to 1080x1080 (Instagram Square)',
    title: 'Resize Image to 1080x1080 Pixels Online Free (No Crop Loss) | FileWala',
    description: 'Resize any photo to exact 1080x1080 pixels for Instagram posts and profile icons using Cover, Contain, or Stretch modes in-browser.',
    intro: 'Convert landscape or portrait photos into crisp 1080×1080 square images using smart contain padding or center cover crop locally.',
    section: 'image-tools',
    subToolId: 'resizer',
    faqs: [
      {
        question: 'Can I make a 1080x1080 image without cropping out edges?',
        answer: 'Yes. Unlock aspect ratio and pick Contain fit mode to letterbox cleanly with transparent, white, or black padding.',
      },
    ],
  }),
  'youtube-thumbnail-resizer-1280x720': buildSpecializedPortalPage({
    slug: 'youtube-thumbnail-resizer-1280x720',
    toolName: 'YouTube Thumbnail Resizer (1280x720)',
    title: 'YouTube Thumbnail Resizer 1280x720 Online Free (<2MB) | FileWala',
    description: 'Resize images to crisp 1280x720 HD 16:9 YouTube thumbnail dimensions directly in your browser with instant WebP/JPG/PNG export.',
    intro: 'Resize graphics and screenshots to exact 1280×720 HD pixels for YouTube thumbnails with zero uploads.',
    section: 'image-tools',
    subToolId: 'resizer',
    faqs: [
      {
        question: 'What is the recommended YouTube thumbnail resolution?',
        answer: 'YouTube recommends 1280×720 pixels (16:9 aspect ratio) in JPG, PNG, or WebP under 2MB.',
      },
    ],
  }),
  'passport-size-photo-35x45mm': buildSpecializedPortalPage({
    slug: 'passport-size-photo-35x45mm',
    toolName: '35x45mm Passport Size Photo Maker',
    title: '35x45mm Passport Size Photo Maker (3.5 x 4.5 cm, 300 DPI) | FileWala',
    description: 'Create exact 35x45mm (3.5x4.5 cm / 350x450px) Indian Passport and visa photos with clean white background offline in-browser.',
    intro: 'Crop and export exact 35×45mm (3.5×4.5 cm) passport size photos compliant with Passport Seva and visa portals.',
    section: 'document-tools',
    subToolId: 'passport-photo-resize',
    faqs: [
      {
        question: 'How many pixels is 35x45mm?',
        answer: 'At 200 DPI it is roughly 276×354 px, at 300 DPI 413×531 px, and Passport Seva accepts 350×450 px (minimum 200 DPI).',
      },
    ],
  }),
  'rotate-image': buildSpecializedPortalPage({
    slug: 'rotate-image',
    toolName: 'Rotate & Straighten Image',
    title: 'Rotate Image Online Free (90°, 180°, Straighten Angle) | FileWala',
    description: 'Rotate JPG, PNG, WebP & HEIC photos 90 degrees left/right, 180°, or straighten tilted horizons with -45° to +45° angle control offline in-browser.',
    intro: 'Fix sideways phone pictures or tilted document scans in seconds with lossless 90° rotation and precision -45° to +45° straightening in browser RAM.',
    section: 'image-tools',
    subToolId: 'cropper',
    faqs: [
      {
        question: 'Can I rotate an image 90 degrees without losing quality?',
        answer: 'Yes. Rotating by 90° or 180° transposes pixels cleanly on canvas, and Auto/PNG export keeps sharp edges without blurry re-compression.',
      },
    ],
  }),
  'flip-image': buildSpecializedPortalPage({
    slug: 'flip-image',
    toolName: 'Flip & Mirror Image Online',
    title: 'Flip Image Horizontally & Vertically Online Free (Mirror Photo) | FileWala',
    description: 'Mirror flip selfie photos, logos, and scanned images horizontally or upside-down vertically in one click with zero uploads.',
    intro: 'Mirror selfies and reverse inverted graphics horizontally or vertically locally in your browser with instant Auto, PNG, JPG, or WebP download.',
    section: 'image-tools',
    subToolId: 'cropper',
    faqs: [
      {
        question: 'Does flipping an image horizontally reverse mirrored selfie text?',
        answer: 'Yes. Clicking Flip H mirrors your image left-to-right instantly so reversed selfie text reads normally.',
      },
    ],
  }),
  'circle-crop-image': buildSpecializedPortalPage({
    slug: 'circle-crop-image',
    toolName: 'Circle Crop Image (Round PNG)',
    title: 'Circle Crop Image Online Free - Transparent Round Avatar Maker | FileWala',
    description: 'Crop any photo into a crisp circular avatar with transparent PNG/WebP background for WhatsApp, LinkedIn, YouTube, and websites offline.',
    intro: 'Turn square or rectangular portraits into crisp transparent round profile images locally with interactive 1:1 framing.',
    section: 'image-tools',
    subToolId: 'cropper',
    faqs: [
      {
        question: 'Will my circular cropped image have a transparent background?',
        answer: 'Yes. Enabling Circle Crop automatically sets transparent PNG export (or WebP) so corners stay completely transparent.',
      },
    ],
  }),
  'crop-image-to-square': buildSpecializedPortalPage({
    slug: 'crop-image-to-square',
    toolName: 'Square Crop Image (1:1)',
    title: 'Crop Image to Square (1:1 Aspect Ratio) Online Free | FileWala',
    description: 'Crop JPG, PNG, WebP & HEIC photos into exact 1:1 square dimensions for Instagram posts, product thumbnails, and profile icons in-browser.',
    intro: 'Snap cleanly to 1:1 square aspect ratio and frame your subject accurately before downloading at full sharpness.',
    section: 'image-tools',
    subToolId: 'cropper',
    faqs: [
      {
        question: 'Can I lock 1:1 aspect ratio while dragging crop handles?',
        answer: 'Yes. Selecting the 1:1 preset locks corner and edge dragging strictly to an equal width-to-height square.',
      },
    ],
  }),
  'cuet-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'cuet-photo-signature-resize',
    toolName: 'CUET Photo & Signature Resizer',
    title: 'CUET UG/PG Photo & Signature Resizer (10KB–200KB) | FileWala',
    description: 'Resize and compress NTA CUET UG & PG passport photo (10KB–200KB) and signature (4KB–30KB) in JPG format locally with zero server uploads.',
    intro: 'Format your NTA CUET UG/PG photograph (10KB to 200KB) and signature scan (4KB to 30KB) accurately in your browser with automatic JPEG sizing.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    defaultTargetKb: 50,
    faqs: [
      {
        question: 'What is the CUET UG/PG photo and signature KB requirement?',
        answer: 'NTA CUET typically requires a recent passport photo in JPG format between 10KB and 200KB and a signature scan between 4KB and 30KB.',
      },
    ],
  }),
  'agniveer-photo-signature-resize': buildSpecializedPortalPage({
    slug: 'agniveer-photo-signature-resize',
    toolName: 'Agniveer & Army Photo Resizer',
    title: 'Agniveer Photo & Signature Resizer (10KB–50KB, Date Strip) | FileWala',
    description: 'Create Indian Army & Agniveer Bharti recruitment photos (10KB–50KB) with optional Name & Date stamp and clear signature scans in-browser.',
    intro: 'Prepare Agniveer and defense recruitment passport photos strictly within 10KB–50KB with clean date-of-photo text strip and instant client-side download.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    defaultTargetKb: 40,
    faqs: [
      {
        question: 'Can I add Name and Date on my Agniveer recruitment photo?',
        answer: 'Yes. Enable the Name & Date strip inside the workstation to embed clear black text on a white strip below your portrait.',
      },
    ],
  }),
  'ssc-gd-photo-resize': buildSpecializedPortalPage({
    slug: 'ssc-gd-photo-resize',
    toolName: 'SSC GD / CGL Photo & Signature Resizer',
    title: 'SSC GD, CGL & CHSL Photo Resizer (20KB–50KB, 3.5×4.5cm) | FileWala',
    description: 'Resize SSC GD, CGL, CHSL, and MTS photo (3.5×4.5cm, 20KB–50KB) and signature (10KB–20KB) offline in your browser with zero uploads.',
    intro: 'Pre-configured 3.5×4.5cm proportion and 20KB–50KB compression for SSC GD, CGL, CHSL, and MTS portal uploads with zero server transmission.',
    section: 'document-tools',
    subToolId: 'ssc-resizer',
    defaultTargetKb: 45,
    faqs: [
      {
        question: 'What are the SSC GD and CGL signature dimensions and KB limits?',
        answer: 'SSC portals require a horizontal signature scan in JPEG format between 10KB and 20KB (4.0×2.0cm aspect ratio).',
      },
    ],
  }),
  'pan-card-photo-resize-nsdl': buildSpecializedPortalPage({
    slug: 'pan-card-photo-resize-nsdl',
    toolName: 'NSDL / Protean PAN Photo Resizer',
    title: 'NSDL (Protean) PAN Card Photo Resizer 213×213px (<50KB) | FileWala',
    description: 'Resize PAN card photo to exact 213×213px (2.5×3.5cm) at 300 DPI under 50KB for NSDL / Protean online PAN application with zero uploads.',
    intro: 'Exact Protean (formerly NSDL) PAN card photo resizer pre-set to 213×213px and under 50KB JPEG in local browser RAM.',
    section: 'document-tools',
    subToolId: 'pan-photo-resize',
    defaultTargetKb: 45,
    faqs: [
      {
        question: 'What are the exact NSDL / Protean PAN photo dimensions?',
        answer: 'Protean PAN applications require a 213×213 pixel (3.5×2.5cm) color photo in JPEG format strictly under 50KB.',
      },
    ],
  }),
  'utiitsl-pan-photo-signature': buildSpecializedPortalPage({
    slug: 'utiitsl-pan-photo-signature',
    toolName: 'UTIITSL PAN Photo & Signature Resizer',
    title: 'UTIITSL PAN Photo (213×213px <30KB) & Signature Resizer | FileWala',
    description: 'Format UTIITSL PAN card photo (213×213px, <30KB, 300 DPI) and signature (<60KB, 600 DPI) cleanly inside your browser without uploading files.',
    intro: 'Compliant UTIITSL PAN photo and signature formatter with strict sub-30KB photo and sub-60KB signature compression in-browser.',
    section: 'document-tools',
    subToolId: 'pan-photo-resize',
    defaultTargetKb: 28,
    faqs: [
      {
        question: 'How is UTIITSL PAN photo size different from NSDL?',
        answer: 'UTIITSL enforces a stricter 30KB maximum file size for the 213×213px photo (vs 50KB on Protean/NSDL) and 60KB max for the signature scan.',
      },
    ],
  }),
  'us-visa-photo-maker': buildSpecializedPortalPage({
    slug: 'us-visa-photo-maker',
    toolName: 'US Visa Photo Maker (2×2 Inch)',
    title: 'US Visa / DS-160 Photo Maker Online Free (2×2 Inch, 600×600px) | FileWala',
    description: 'Crop and resize US Visa DS-160 & Green Card lottery photos to 2×2 inches (600×600px, under 240KB) in-browser with zero cloud uploads.',
    intro: 'Create compliant 2×2 inch (600×600px to 1200×1200px) US Visa DS-160 photos strictly under 240KB JPEG locally on your device.',
    section: 'document-tools',
    subToolId: 'passport-photo-resize',
    defaultTargetKb: 220,
    faqs: [
      {
        question: 'What are the digital US Visa DS-160 photo dimensions and KB limit?',
        answer: 'Digital DS-160 uploads require a square 1:1 photo between 600×600px and 1200×1200px in JPEG format strictly under 240KB.',
      },
    ],
  }),
  'digilocker-certificate-pdf-100kb': buildSpecializedPortalPage({
    slug: 'digilocker-certificate-pdf-100kb',
    toolName: 'Certificate & DigiLocker PDF Compressor',
    title: 'Compress Caste, Income & Domicile Certificate PDF Under 100KB | FileWala',
    description: 'Compress Aadhaar, DigiLocker, Caste, Income, and Domicile certificate PDFs under 100KB or 200KB locally with crisp readable text.',
    intro: 'Compress scanned or vector government certificates, marksheets, and DigiLocker PDFs strictly under 100KB with readable text clarity.',
    section: 'document-tools',
    subToolId: 'gov-compressor',
    defaultTargetKb: 100,
    faqs: [
      {
        question: 'Will text on my caste or income certificate stay readable under 100KB?',
        answer: 'Yes. Vector PDFs preserve sharp embedded text first, and scanned certificates use text-clarity adaptive scaling.',
      },
    ],
  }),
  'transparent-png-maker': buildSpecializedPortalPage({
    slug: 'transparent-png-maker',
    toolName: 'Transparent PNG Maker',
    title: 'Transparent PNG Maker Online Free — AI Background Eraser | FileWala',
    description: 'Convert any photo or logo into a clean transparent PNG cutout in-browser using WebGPU AI, Magic Wand, and Erase/Restore brush with zero uploads.',
    intro: 'Generate alpha-transparent PNG stickers, portraits, and product cutouts directly in your browser with BRIA RMBG-1.4 AI and precision brush tools.',
    section: 'image-tools',
    subToolId: 'bg-remover',
    faqs: [
      {
        question: 'Does Transparent PNG Maker preserve full alpha transparency?',
        answer: 'Yes. Clear mode exports true 32-bit RGBA PNG cutouts with smooth feathered edges and zero watermarks.',
      },
    ],
  }),
  'passport-photo-white-background': buildSpecializedPortalPage({
    slug: 'passport-photo-white-background',
    toolName: 'White Background Photo Maker',
    title: 'Change Photo Background to White Free — Passport & ID Ready | FileWala',
    description: 'Remove busy backgrounds and replace with pure solid white (#FFFFFF) or passport blue for ID cards and exam forms 100% in-browser.',
    intro: 'Isolate your portrait with AI and apply a clean studio White or Passport Blue background in one click, then send directly to Passport/PAN resizers.',
    section: 'image-tools',
    subToolId: 'bg-remover',
    faqs: [
      {
        question: 'Can I export the white-background photo as a lightweight JPG?',
        answer: 'Yes. After choosing White background, switch Export to JPG or WEBP for smaller portal-ready file sizes.',
      },
    ],
  }),
  'unblur-face-photo': buildSpecializedPortalPage({
    slug: 'unblur-face-photo',
    toolName: 'Unblur Face Photo AI',
    title: 'Unblur Face Photo Online Free — Clear Blurry Portraits AI | FileWala',
    description: 'Unblur and sharpen blurry portraits and group photos online free using in-browser Multi-Face GFPGAN and Studio Ultra 4K AI with zero uploads.',
    intro: 'Restore blurry faces, eyes, and smiles in single portraits or group photos using client-side WebGPU/WASM neural networks with zero server uploads.',
    section: 'image-tools',
    subToolId: 'face-enhancer',
    faqs: [
      {
        question: 'Can I unblur multiple faces in a group photo at once?',
        answer: 'Yes. Multi-Face GFPGAN automatically detects and restores every visible face in a group photo sequentially.',
      },
    ],
  }),
  'old-photo-restoration-online': buildSpecializedPortalPage({
    slug: 'old-photo-restoration-online',
    toolName: 'Old & Dark Photo Restoration AI',
    title: 'Old & Dark Photo Restoration Online Free — AI Face & Shadow Fix | FileWala',
    description: 'Restore vintage, faded, and dark shadow photos free in your browser with Zero-DCE++ Low-Light AI, Real-ESRGAN 4K, and GFPGAN v1.4.',
    intro: 'Bring old, low-light, and low-resolution family photos back to life locally in your browser with optional Dark Shadow AI and 4K Studio Ultra.',
    section: 'image-tools',
    subToolId: 'face-enhancer',
    faqs: [
      {
        question: 'How should I restore dark or night group photos?',
        answer: 'Turn ON the Dark / Low-Light AI (Shadow Fix) toggle inside Neural AI Engine before clicking Restore All Faces or Run Studio Ultra.',
      },
    ],
  }),
};

export function getProgrammaticSeoPage(slug?: string): ProgrammaticTargetPage | null {
  if (!slug) return null;
  const clean = slug.replace(/^\//, '').trim();
  return PROGRAMMATIC_SEO_PAGES[clean] || null;
}
