export interface AboutChapterNav {
  id: string;
  label: string;
}

export interface ArchitecturePillar {
  title: string;
  runtime: string;
  detail: string;
}

export interface NeuralModelPipeline {
  toolName: string;
  href: string;
  models: string;
  detail: string;
}

export interface ExamStandardSpec {
  portal: string;
  dimensions: string;
  fileLimit: string;
  notes: string;
  href: string;
}

export interface SuiteDirectoryItem {
  id: string;
  name: string;
  hubHref: string;
  scope: string;
  spokes: ReadonlyArray<{ label: string; href: string }>;
}

export interface LimitationItem {
  title: string;
  detail: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  avatarUrl: string;
  badgeIconOrLogoUrl?: string;
  badgeLabel?: string;
  profileUrl?: string;
  handle?: string;
  isActive: boolean;
  isContributorSlot?: boolean;
}

export interface MilestoneItem {
  period: string;
  status: 'Shipped' | 'Planned';
  title: string;
  detail: string;
}

export interface AboutFaqItem {
  question: string;
  answer: string;
}

export const SHOW_OPEN_CONTRIBUTOR_SLOT = false;

export const ABOUT_CHAPTERS: readonly AboutChapterNav[] = [
  { id: 'our-story', label: '1. Our Story' },
  { id: 'architecture', label: '2. Local Architecture' },
  { id: 'standards', label: '3. Form Standards' },
  { id: 'suites', label: '4. Product Suites' },
  { id: 'privacy-limits', label: '5. Privacy & Limits' },
  { id: 'team', label: '6. The Team' },
  { id: 'milestones', label: '7. Milestones' },
  { id: 'faq-colophon', label: '8. FAQ & Colophon' },
];

export const ARCHITECTURE_PILLARS: readonly ArchitecturePillar[] = [
  {
    title: 'HTML5 Canvas & Pixel Buffers',
    runtime: '2D Canvas / OffscreenCanvas',
    detail:
      'Resizing, cropping, UPSC Name + Date stamping, DPI metadata, and JPEG/WebP quality encoding run directly on local pixel buffers inside your browser tab.',
  },
  {
    title: 'WebAssembly & Local AI',
    runtime: 'ONNX Runtime Web / WebGPU',
    detail:
      'Background removal (RMBG-1.4) and portrait restoration execute inside isolated Web Workers using WebGPU when available, falling back cleanly to CPU WASM.',
  },
  {
    title: 'Client-Side PDF & OCR',
    runtime: 'pdf-lib / PDF.js / Tesseract',
    detail:
      'Merging, splitting, rotating, page extraction, and OCR run in browser RAM without sending multi-page documents to an external queue.',
  },
  {
    title: 'Zero Server Uploads',
    runtime: '0 B File Payload Sent',
    detail:
      'Because no remote file-processing API is called, there are no upload queues, no server-side temp files, and no third-party storage cleanup delays.',
  },
];

export const NEURAL_MODEL_PIPELINES: readonly NeuralModelPipeline[] = [
  {
    toolName: 'Background Remover',
    href: '/bg-remover',
    models: 'BRIA RMBG-1.4 · ONNX',
    detail:
      'Runs foreground/background segmentation directly in browser memory for clean hair and edge cutouts—plus local brush/wand refinement—without uploading photos to an AI cloud.',
  },
  {
    toolName: 'AI Face Enhancer & 4× Upscaler',
    href: '/face-enhancer',
    models: 'GFPGAN v1.4 · Real-ESRGAN x4v3 · NAFNet',
    detail:
      'Combines facial prior restoration (GFPGAN v1.4), tiled super-resolution (Real-ESRGAN General x4v3), and optional deblur/low-light passes (NAFNet / Zero-DCE++) inside an isolated Web Worker.',
  },
  {
    toolName: 'Image & PDF OCR',
    href: '/image-to-text',
    models: 'Tesseract.js WASM',
    detail:
      'Extracts editable text from screenshots, scanned documents, and PDFs locally using WebAssembly OCR workers.',
  },
];

export const EXAM_DOCUMENT_STANDARDS: readonly ExamStandardSpec[] = [
  {
    portal: 'UPSC (IAS / NDA / CDS)',
    dimensions: '350×350 px to 1000×1000 px',
    fileLimit: '20–300 KB (JPG)',
    notes: 'Clear Name + Date of Photograph (DOP) strip supported cleanly.',
    href: '/upsc-photo-maker',
  },
  {
    portal: 'SSC (CGL / CHSL / GD)',
    dimensions: '3.5×4.5 cm (Photo) · 4×2 cm (Sign)',
    fileLimit: '20–50 KB / 10–20 KB',
    notes: 'Strict byte ceiling calibration without blurry artifacts.',
    href: '/ssc-resizer',
  },
  {
    portal: 'PAN Card (NSDL & UTIITSL)',
    dimensions: '197×276 px / 213×213 px',
    fileLimit: '≤50 KB · 200/300 DPI',
    notes: 'Separate photo and 354×157 px signature compliance presets.',
    href: '/pan-photo-resize',
  },
  {
    portal: 'Passport Seva (MEA)',
    dimensions: '630×810 px / 350×450 px',
    fileLimit: '≤250 KB · 300 DPI',
    notes: 'Biometric framing guide plus 400×200 px signature tool.',
    href: '/passport-photo-resize',
  },
  {
    portal: 'Everyday KB & PDF Limits',
    dimensions: 'Custom px or A4/Page PDF',
    fileLimit: '<100 KB / <200 KB targets',
    notes: 'Binary-search compression hits target file sizes predictably.',
    href: '/compress-image',
  },
];

export const PRODUCT_SUITES_DIRECTORY: readonly SuiteDirectoryItem[] = [
  {
    id: 'document-tools',
    name: 'Govt & Exam Forms',
    hubHref: '/document-tools',
    scope:
      'Calibrated photo, signature, and document compressors for Indian government portals.',
    spokes: [
      { label: 'UPSC Photo Maker', href: '/upsc-photo-maker' },
      { label: 'SSC Resizer', href: '/ssc-resizer' },
      { label: 'PAN Photo Resizer', href: '/pan-photo-resize' },
      { label: 'Passport Photo', href: '/passport-photo-resize' },
    ],
  },
  {
    id: 'image-tools',
    name: 'Image Tools',
    hubHref: '/image-tools',
    scope:
      'KB compression, pixel resizing, cropping, watermarking, OCR, and local AI background/face tools.',
    spokes: [
      { label: 'Image Compressor', href: '/compress-image' },
      { label: 'Image Resizer', href: '/image-resizer' },
      { label: 'Background Remover', href: '/bg-remover' },
      { label: 'AI Face Enhancer', href: '/face-enhancer' },
    ],
  },
  {
    id: 'pdf-tools',
    name: 'PDF Suite',
    hubHref: '/pdf-tools',
    scope:
      'Merge, split, rotate, compress, convert PDF to JPG/Word, and extract searchable text.',
    spokes: [
      { label: 'Merge PDF', href: '/merge-pdf' },
      { label: 'Compress PDF', href: '/compress-pdf' },
      { label: 'Split PDF', href: '/split-pdf' },
      { label: 'PDF to Image', href: '/pdf-to-jpg' },
    ],
  },
  {
    id: 'convert',
    name: 'Format Converters',
    hubHref: '/convert-tools',
    scope:
      'Fast client-side transcoding across HEIC, WebP, AVIF, SVG, PNG, and JPG.',
    spokes: [
      { label: 'HEIC to JPG', href: '/heic-to-jpg' },
      { label: 'WebP to JPG', href: '/webp-to-jpg' },
      { label: 'PNG to WebP', href: '/png-to-webp' },
      { label: 'SVG to PNG', href: '/svg-to-png' },
    ],
  },
];

export const PRIVACY_LIMITATIONS: readonly LimitationItem[] = [
  {
    title: 'Device RAM & Very Large Files',
    detail:
      'Because processing runs inside your browser tab, multi-hundred-megabyte PDFs or ultra-high-resolution images depend on your device RAM and CPU/GPU speed.',
  },
  {
    title: 'Initial Asset & AI Model Caching',
    detail:
      'Your browser fetches static app scripts—and optional ONNX neural weights if you open AI tools—over HTTPS on first use. Your actual photos and PDFs are never uploaded.',
  },
  {
    title: 'Browser & WebGPU Quirks',
    detail:
      'Hardware acceleration varies across Safari, Firefox, and older Android WebViews. When WebGPU is unavailable or blocked, tools automatically fall back to CPU WebAssembly.',
  },
];

export const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    id: 'muhammad-sufiyan',
    name: 'Muhammad Sufiyan',
    role: 'Founder & Lead Engineer · Naizon.in',
    avatarUrl: '/founder-muhammad-sufiyan.webp',
    badgeIconOrLogoUrl: '/naizon-logo.png',
    badgeLabel: 'Naizon.in',
    profileUrl: 'https://github.com/mdsufidev',
    handle: '@mdsufidev · Kushinagar, UP',
    isActive: true,
  },
  {
    id: 'open-contributor',
    name: 'Open Contributor',
    role: 'Frontend / WebAssembly',
    avatarUrl: '',
    badgeLabel: 'Join',
    profileUrl: 'https://github.com/mdsufidev',
    handle: 'Collaborate on GitHub',
    isActive: true,
    isContributorSlot: true,
  },
];

export const MILESTONES_ROADMAP: readonly MilestoneItem[] = [
  {
    period: '2024',
    status: 'Shipped',
    title: 'FileWalaTool Launch under Naizon.in',
    detail:
      'Launched core browser-based image compressor, pixel resizer, and Indian exam form presets (PAN, UPSC, SSC).',
  },
  {
    period: '2025',
    status: 'Shipped',
    title: 'PDF Suite & Format Converters',
    detail:
      'Added client-side PDF merge, split, compress, OCR, and HEIC/WebP/AVIF format converters with zero server uploads.',
  },
  {
    period: '2026',
    status: 'Shipped',
    title: 'Local AI Background & Face Tools',
    detail:
      'Integrated WebGPU/WASM neural pipelines for in-browser background removal and portrait enhancement inside Web Workers.',
  },
  {
    period: 'Next',
    status: 'Planned',
    title: 'Offline PWA & State Exam Presets',
    detail:
      'Service-worker offline caching for core non-AI utilities plus expanded state PSC and university portal presets.',
  },
];

export const ABOUT_FAQS: readonly AboutFaqItem[] = [
  {
    question: 'Does FileWalaTool upload my photos or PDFs to any server?',
    answer:
      'No. All image resizing, KB compression, PDF merging, and format conversions execute locally inside your browser memory. Your files never leave your device.',
  },
  {
    question: 'Why does the page still need internet on the first visit?',
    answer:
      'Your browser needs an initial connection to download the website code, fonts, and optional AI model weights (such as for background removal). Once loaded, file processing itself happens locally without uploading user files.',
  },
  {
    question: 'Are UPSC, SSC, PAN, and Passport presets guaranteed to match portal rules?',
    answer:
      'Our presets are calibrated to published NSDL, UTIITSL, UPSC, SSC, and Passport Seva pixel and KB guidelines. Because recruitment boards occasionally revise circular rules, always double-check your specific exam notification before final submission.',
  },
  {
    question: 'Who builds and maintains FileWalaTool?',
    answer:
      'FileWalaTool is built and maintained under Naizon.in by Muhammad Sufiyan (@mdsufidev) in Kushinagar, Uttar Pradesh, India, alongside remote engineering collaborators.',
  },
];
