'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  Sparkles,
  FileText,
  ZoomIn,
  Loader2,
  ExternalLink,
  UploadCloud,
  X,
  FileArchive,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { openPdfInNewTab } from '../../utils/openPdfInNewTab';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { MobileStickyBar } from './common/MobileStickyBar';
import { SendToToolBar } from './common/SendToToolBar';
import { useTheme } from '../../core/themeContext';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../utils/memory';
import { compressCanvasToPortalSpecs } from '../../utils/jpegDpi';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import { copyImageToClipboard, shareFileOrBlob } from '../../utils/clipboardAndShare';
import { PDFDocument } from 'pdf-lib';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../../core/pdfWorker';
import {
  inspectPdfSafely,
  unlockPdfWithPassword,
  PdfPasswordError,
} from '../../utils/pdfUnlock';
import { PdfPreviewModal } from './pdf/PdfPreviewModal';
import { LockedPdfModal } from './pdf/LockedPdfModal';
import { GovToolGuideSection } from './gov/GovToolGuideSection';

ensurePdfWorkerInitialized();

export type GovPortalPreset =
  | 'under-20kb'
  | 'under-50kb'
  | 'under-100kb'
  | 'under-200kb'
  | 'under-300kb'
  | 'under-500kb'
  | 'custom';

interface GovPortalPresetConfig {
  id: GovPortalPreset;
  name: string;
  portalDescription: string;
  targetMaxKb: number;
  targetMinKb: number;
}

const GOV_PRESETS: Record<GovPortalPreset, GovPortalPresetConfig> = {
  'under-20kb': {
    id: 'under-20kb',
    name: 'Under 20 KB',
    portalDescription: 'NSDL PAN Signature, SSC & UPSC Signature (10–20 KB)',
    targetMaxKb: 20,
    targetMinKb: 5,
  },
  'under-50kb': {
    id: 'under-50kb',
    name: 'Under 50 KB',
    portalDescription: 'NSDL PAN, SSC Signature, State PSC Certificates',
    targetMaxKb: 50,
    targetMinKb: 10,
  },
  'under-100kb': {
    id: 'under-100kb',
    name: 'Under 100 KB',
    portalDescription: 'EPFO KYC, Aadhaar Proof, Driving License (Sarathi)',
    targetMaxKb: 100,
    targetMinKb: 20,
  },
  'under-200kb': {
    id: 'under-200kb',
    name: 'Under 200 KB',
    portalDescription: 'Banking KYC, SBI/IBPS PO, Railway RRB Applications',
    targetMaxKb: 200,
    targetMinKb: 50,
  },
  'under-300kb': {
    id: 'under-300kb',
    name: 'Under 300 KB',
    portalDescription: 'UPSC Civil Services OTR, Passport Seva Documents',
    targetMaxKb: 300,
    targetMinKb: 50,
  },
  'under-500kb': {
    id: 'under-500kb',
    name: 'Under 500 KB',
    portalDescription: 'ITR Verification, Caste & Income Certificate Portals',
    targetMaxKb: 500,
    targetMinKb: 100,
  },
  custom: {
    id: 'custom',
    name: 'Custom KB',
    portalDescription: 'Manually specify upper and lower size bounds',
    targetMaxKb: 100,
    targetMinKb: 20,
  },
};

const PRESET_ORDER: GovPortalPreset[] = [
  'under-20kb',
  'under-50kb',
  'under-100kb',
  'under-200kb',
  'under-300kb',
  'under-500kb',
  'custom',
];

const DOC_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif,application/pdf,.pdf';

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|avif|bmp|heic|heif|svg|gif|ico)$/i.test(file.name);
}

/**
 * Gentle Document Text Sharpening & Background Cleaning Filter.
 * Preserves anti-aliased font edges while lifting bright paper noise (> 228) to white.
 */
function applyTextClarityFilter(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const len = d.length;

    for (let i = 0; i < len; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum > 228) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else if (lum < 120) {
        d[i] = Math.max(0, Math.floor(r * 0.84));
        d[i + 1] = Math.max(0, Math.floor(g * 0.84));
        d[i + 2] = Math.max(0, Math.floor(b * 0.84));
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    console.warn('Text clarity filter pass skipped:', err);
  }
}

interface GovCompressorProps {
  initialFile?: File | null;
  initialTargetKb?: number;
  customTitle?: string;
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
}

function resolveInitialGovPreset(kb?: number): GovPortalPreset {
  if (kb === 20) return 'under-20kb';
  if (kb === 50) return 'under-50kb';
  if (kb === 100) return 'under-100kb';
  if (kb === 200) return 'under-200kb';
  if (kb === 300) return 'under-300kb';
  if (kb === 500) return 'under-500kb';
  return kb ? 'custom' : 'under-100kb';
}

export const GovCompressor: React.FC<GovCompressorProps> = ({
  initialFile,
  initialTargetKb,
  customTitle,
  onNotify,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [selectedPreset, setSelectedPreset] = useState<GovPortalPreset>(
    resolveInitialGovPreset(initialTargetKb)
  );
  const [customMaxKb, setCustomMaxKb] = useState<number>(initialTargetKb || 100);
  const [customMinKb, setCustomMinKb] = useState<number>(
    Math.max(5, Math.round((initialTargetKb || 100) * 0.2))
  );
  const [draftCustom, setDraftCustom] = useState({
    minKb: String(Math.max(5, Math.round((initialTargetKb || 100) * 0.2))),
    maxKb: String(initialTargetKb || 100),
  });
  const [textClarityBoost, setTextClarityBoost] = useState<boolean>(false);

  // File & preview state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('compressed-document');
  const [fileType, setFileType] = useState<'image' | 'pdf'>('image');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [showCompressedPreview, setShowCompressedPreview] = useState<boolean>(true);

  // Password-protected PDF unlock modal state
  const [pendingLockedFile, setPendingLockedFile] = useState<File | null>(null);
  const [isUnlockingPdf, setIsUnlockingPdf] = useState<boolean>(false);
  const [unlockModalError, setUnlockModalError] = useState<string | null>(null);

  // Processing & Result State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStage, setProgressStage] = useState<string>('');
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultThumbUrl, setResultThumbUrl] = useState<string | null>(null);
  const [resultSizeBytes, setResultSizeBytes] = useState<number>(0);
  const [pdfPageCount, setPdfPageCount] = useState<number>(1);

  // Inspector modal state
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);

  // Refs
  const loadedInitialFileRef = useRef<File | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const resultThumbUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const compressSeqRef = useRef<number>(0);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  previewUrlRef.current = previewUrl;
  resultUrlRef.current = resultUrl;
  resultThumbUrlRef.current = resultThumbUrl;

  // Invalidate stale compressed output if preset, KB limits, or clarity boost change
  useEffect(() => {
    setResultBlob(null);
    setResultSizeBytes(0);
    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      setResultUrl(null);
    }
    if (resultThumbUrlRef.current) {
      revokeSafeObjectURL(resultThumbUrlRef.current);
      setResultThumbUrl(null);
    }
  }, [selectedPreset, customMinKb, customMaxKb, textClarityBoost]);

  const activePreset = GOV_PRESETS[selectedPreset];
  const maxKb =
    selectedPreset === 'custom' ? Math.max(10, Math.min(2500, customMaxKb || 100)) : activePreset.targetMaxKb;
  const minKb =
    selectedPreset === 'custom'
      ? Math.max(2, Math.min(maxKb, customMinKb || 5))
      : activePreset.targetMinKb;

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++compressSeqRef.current;
      if (previewUrlRef.current) revokeSafeObjectURL(previewUrlRef.current);
      if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
      if (
        resultThumbUrlRef.current &&
        resultThumbUrlRef.current !== previewUrlRef.current &&
        resultThumbUrlRef.current !== resultUrlRef.current
      ) {
        revokeSafeObjectURL(resultThumbUrlRef.current);
      }
    };
  }, []);

  const clearObjectUrls = useCallback(() => {
    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (
      resultThumbUrlRef.current &&
      resultThumbUrlRef.current !== previewUrlRef.current &&
      resultThumbUrlRef.current !== resultUrlRef.current
    ) {
      revokeSafeObjectURL(resultThumbUrlRef.current);
      resultThumbUrlRef.current = null;
    }
    if (previewUrlRef.current) {
      revokeSafeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setResultUrl(null);
    setResultThumbUrl(null);
    setResultBlob(null);
    setResultSizeBytes(0);
    setPreviewUrl(null);
  }, []);

  const renderPdfFirstPagePreview = useCallback(async (pdfFile: File): Promise<{ url: string | null; pages: number }> => {
    let loadingTask: any = null;
    let pdfDoc: any = null;
    try {
      const arrayBuf = await pdfFile.arrayBuffer();
      loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuf),
        cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
        cMapPacked: true,
      });
      pdfDoc = await loadingTask.promise;
      const pages = pdfDoc.numPages || 1;

      const firstPage = await pdfDoc.getPage(1);
      try {
        const viewport = firstPage.getViewport({ scale: 1.1 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        let previewBlob: Blob | null = null;
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await firstPage.render({ canvasContext: ctx, viewport, canvas } as any).promise;
          previewBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', 0.85)
          );
        }
        canvas.width = 0;
        canvas.height = 0;
        return { url: previewBlob ? createSafeObjectURL(previewBlob) : null, pages };
      } finally {
        try {
          firstPage.cleanup?.();
        } catch {
          // ignore
        }
      }
    } finally {
      if (pdfDoc) {
        try {
          await pdfDoc.destroy?.();
          await loadingTask?.destroy?.();
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const applyReadyPdfFile = useCallback(
    async (readyFile: File, seq: number, notifyUnlocked = false) => {
      const { url, pages } = await renderPdfFirstPagePreview(readyFile);
      if (seq !== loadSeqRef.current) {
        if (url) revokeSafeObjectURL(url);
        return;
      }
      clearObjectUrls();
      setSourceFile(readyFile);
      setFileType('pdf');
      setPdfPageCount(pages);
      setPreviewUrl(url);
      setCustomFilename(`${readyFile.name.replace(/\.[^/.]+$/, '') || 'document'}-under-${maxKb}kb`);
      setShowCompressedPreview(true);
      onNotifyRef.current(
        notifyUnlocked ? 'PDF Unlocked Permanently' : 'PDF Document Loaded',
        `${readyFile.name} (${formatBytes(readyFile.size)}) · ${pages} page(s) ready to compress.`,
        notifyUnlocked ? 'success' : 'info'
      );
    },
    [clearObjectUrls, maxKb, renderPdfFirstPagePreview]
  );

  const handleFileSelected = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;

      const pdf = isPdfFile(file);
      const image = !pdf && isImageFile(file);
      if (!pdf && !image) {
        const msg = 'Please select a valid PDF document or JPG/PNG/WebP/HEIC image.';
        setUploadError(msg);
        onNotifyRef.current('Invalid File', msg, 'error');
        return;
      }

      const seq = ++loadSeqRef.current;
      ++compressSeqRef.current;
      setUploadError(null);
      setIsLoadingFile(true);
      setUnlockModalError(null);

      try {
        if (pdf) {
          const inspectRes = await inspectPdfSafely(file);
          if (seq !== loadSeqRef.current) return;

          if (inspectRes.status === 'locked') {
            setPendingLockedFile(file);
            setIsLoadingFile(false);
            return;
          }

          if (inspectRes.status === 'error') {
            const msg = inspectRes.errorMessage || 'Could not read this PDF file.';
            setUploadError(msg);
            onNotifyRef.current('Invalid PDF', msg, 'error');
            return;
          }

          await applyReadyPdfFile(inspectRes.file, seq, inspectRes.file !== file);
        } else {
          const img = await CanvasEngine.loadImage(file, { maxDimension: 1800 });
          if (seq !== loadSeqRef.current) {
            if (img.src.startsWith('blob:')) revokeSafeObjectURL(img.src);
            return;
          }
          clearObjectUrls();
          setSourceFile(file);
          setFileType('image');
          setPdfPageCount(1);
          setPreviewUrl(img.src);
          setCustomFilename(`${file.name.replace(/\.[^/.]+$/, '') || 'document'}-under-${maxKb}kb`);
          setShowCompressedPreview(true);
          onNotifyRef.current(
            'Image Loaded',
            `${file.name} (${formatBytes(file.size)}) ready for compression.`,
            'info'
          );
        }
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        const msg = err instanceof Error ? err.message : 'Could not load the selected file.';
        setUploadError(msg);
        onNotifyRef.current('Load Error', msg, 'error');
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      }
    },
    [applyReadyPdfFile, clearObjectUrls, maxKb]
  );

  const handleUnlockLockedPdf = useCallback(
    async (password: string) => {
      if (!pendingLockedFile || isUnlockingPdf) return;
      const seq = ++loadSeqRef.current;
      setIsUnlockingPdf(true);
      setUnlockModalError(null);

      try {
        const unlocked = await unlockPdfWithPassword(pendingLockedFile, password);
        if (seq !== loadSeqRef.current) return;
        setPendingLockedFile(null);
        await applyReadyPdfFile(unlocked.file, seq, true);
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        if (err instanceof PdfPasswordError) {
          setUnlockModalError(err.message);
        } else {
          setUnlockModalError(err instanceof Error ? err.message : 'Could not unlock PDF.');
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setIsUnlockingPdf(false);
        }
      }
    },
    [applyReadyPdfFile, isUnlockingPdf, pendingLockedFile]
  );

  const handleCancelLockedPdf = useCallback(() => {
    setPendingLockedFile(null);
    setUnlockModalError(null);
    setIsUnlockingPdf(false);
  }, []);

  // Global paste listener (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf('image') !== -1 || item.type === 'application/pdf') {
          const file = item.getAsFile();
          if (file) {
            void handleFileSelected([file]);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleFileSelected]);

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handleFileSelected([initialFile]);
    }
  }, [initialFile, handleFileSelected]);

  const handleCompress = useCallback(async () => {
    if (!sourceFile) return;
    const seq = ++compressSeqRef.current;
    setIsProcessing(true);
    setProgressPercent(10);
    setProgressStage('Initializing document engine...');

    try {
      if (fileType === 'image') {
        setProgressPercent(30);
        setProgressStage('Loading and analyzing image pixels...');
        const imgMaxDim = maxKb >= 250 ? 2600 : maxKb >= 120 ? 2200 : 1800;
        const img = await CanvasEngine.loadImage(sourceFile, { maxDimension: imgMaxDim });
        if (seq !== compressSeqRef.current) return;

        const targetW = img.naturalWidth || img.width;
        const targetH = img.naturalHeight || img.height;

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas initialization failed');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        if (textClarityBoost) {
          setProgressPercent(50);
          setProgressStage('Enhancing text contrast & cleaning paper background...');
          applyTextClarityFilter(ctx, targetW, targetH);
        }

        setProgressPercent(75);
        setProgressStage(`Compressing strictly under ${maxKb} KB...`);
        const compressionResult = await compressCanvasToPortalSpecs(canvas, {
          minKb,
          maxKb,
          dpi: 200,
        });
        canvas.width = 0;
        canvas.height = 0;
        if (seq !== compressSeqRef.current) return;

        if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
        if (
          resultThumbUrlRef.current &&
          resultThumbUrlRef.current !== previewUrlRef.current &&
          resultThumbUrlRef.current !== resultUrlRef.current
        ) {
          revokeSafeObjectURL(resultThumbUrlRef.current);
        }

        const outUrl = createSafeObjectURL(compressionResult.blob);
        resultUrlRef.current = outUrl;
        resultThumbUrlRef.current = outUrl;

        setResultBlob(compressionResult.blob);
        setResultUrl(outUrl);
        setResultThumbUrl(outUrl);
        setResultSizeBytes(compressionResult.sizeBytes);
        setShowCompressedPreview(true);
        setProgressPercent(100);
        setProgressStage('Document compression complete!');

        onNotifyRef.current(
          'Document Compressed!',
          `Original: ${formatBytes(sourceFile.size)} → Optimized: ${formatBytes(compressionResult.sizeBytes)}`,
          'success'
        );
      } else {
        const arrayBuf = await sourceFile.arrayBuffer();
        if (seq !== compressSeqRef.current) return;

        const maxBytes = maxKb * 1024;
        const minBytes = minKb * 1024;

        try {
          const directDoc = await PDFDocument.load(arrayBuf, { ignoreEncryption: true });
          const directBytes = await directDoc.save({ useObjectStreams: true });
          if (seq !== compressSeqRef.current) return;

          if (directBytes.length <= maxBytes && (minBytes === 0 || directBytes.length >= minBytes)) {
            const directBlob = new Blob([new Uint8Array(directBytes).buffer as ArrayBuffer], {
              type: 'application/pdf',
            });
            if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
            const directUrl = createSafeObjectURL(directBlob);
            resultUrlRef.current = directUrl;
            setResultBlob(directBlob);
            setResultUrl(directUrl);
            setResultSizeBytes(directBlob.size);
            if (previewUrlRef.current) {
              if (resultThumbUrlRef.current && resultThumbUrlRef.current !== previewUrlRef.current) {
                revokeSafeObjectURL(resultThumbUrlRef.current);
              }
              resultThumbUrlRef.current = previewUrlRef.current;
              setResultThumbUrl(previewUrlRef.current);
            }
            setProgressPercent(100);
            onNotifyRef.current(
              'PDF Optimized (Vector Text)!',
              `Preserved vector text: ${formatBytes(directBlob.size)} (Under ${maxKb} KB)`,
              'success'
            );
            return;
          }
        } catch {
          // Proceed to rasterization + clarity pass
        }

        setProgressPercent(20);
        setProgressStage('Parsing document pages & fonts...');
        let procTask: any = null;
        let procDoc: any = null;
        try {
          procTask = pdfjsLib.getDocument({
            data: new Uint8Array(arrayBuf),
            cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
            cMapPacked: true,
          });
          procDoc = await procTask.promise;
          if (seq !== compressSeqRef.current) return;

          const numPages = procDoc.numPages;
          const structuralOverhead = 4096;
          const netBudget = Math.max(12 * 1024, maxBytes - structuralOverhead);
          const targetPerPageBytes = Math.floor(netBudget / numPages);

          const newDoc = await PDFDocument.create();
          let firstPageThumbBlob: Blob | null = null;

          for (let pageNum = 1; pageNum <= numPages; pageNum++) {
            if (seq !== compressSeqRef.current) return;
            const pageProg = Math.round(20 + ((pageNum - 1) / numPages) * 70);
            setProgressPercent(pageProg);
            setProgressStage(`Optimizing page ${pageNum} of ${numPages}...`);

            const page = await procDoc.getPage(pageNum);
            try {
              const originalViewport = page.getViewport({ scale: 1.0 });
              const maxPageSide = Math.max(originalViewport.width, originalViewport.height, 1);
              let desiredScale = 1.85;
              if (targetPerPageBytes < 35 * 1024) desiredScale = 1.45;
              else if (targetPerPageBytes < 75 * 1024) desiredScale = 1.75;
              else if (targetPerPageBytes < 140 * 1024) desiredScale = 2.15;
              else desiredScale = 2.5;
              const scale = Math.min(desiredScale, 2500 / maxPageSide);

              const viewport = page.getViewport({ scale });
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(viewport.width);
              canvas.height = Math.round(viewport.height);
              const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
              if (!ctx) throw new Error('Canvas 2D context unavailable');

              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

              if (textClarityBoost) {
                applyTextClarityFilter(ctx, canvas.width, canvas.height);
              }

              let bestPageBlob: Blob | null = await new Promise((resolve) => {
                canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.94);
              });

              if (!bestPageBlob || bestPageBlob.size > targetPerPageBytes) {
                let lowQ = 0.35;
                let highQ = 0.92;
                bestPageBlob = null;

                for (let iter = 0; iter < 6; iter++) {
                  const midQ = (lowQ + highQ) / 2;
                  const testBlob: Blob = await new Promise((resolve) => {
                    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', midQ);
                  });
                  if (testBlob.size <= targetPerPageBytes) {
                    bestPageBlob = testBlob;
                    lowQ = midQ;
                  } else {
                    highQ = midQ;
                  }
                }

                if (!bestPageBlob) {
                  bestPageBlob = await new Promise((resolve) => {
                    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.32);
                  });
                }
              }

              let currentCanvas = canvas;
              let downscaleLoops = 0;
              while (
                bestPageBlob &&
                bestPageBlob.size > targetPerPageBytes &&
                downscaleLoops < 4 &&
                currentCanvas.width > 280 &&
                currentCanvas.height > 280
              ) {
                downscaleLoops++;
                const shrinkRatio = Math.sqrt(targetPerPageBytes / bestPageBlob.size) * 0.94;
                const newW = Math.max(220, Math.round(currentCanvas.width * shrinkRatio));
                const newH = Math.max(220, Math.round(currentCanvas.height * shrinkRatio));

                const scaledCanvas = document.createElement('canvas');
                scaledCanvas.width = newW;
                scaledCanvas.height = newH;
                const scaledCtx = scaledCanvas.getContext('2d');
                if (!scaledCtx) break;

                scaledCtx.fillStyle = '#FFFFFF';
                scaledCtx.fillRect(0, 0, newW, newH);
                scaledCtx.drawImage(currentCanvas, 0, 0, newW, newH);

                if (currentCanvas !== canvas) {
                  currentCanvas.width = 0;
                  currentCanvas.height = 0;
                }
                currentCanvas = scaledCanvas;

                bestPageBlob = await new Promise((resolve) => {
                  currentCanvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.65);
                });
              }

              if (currentCanvas !== canvas) {
                currentCanvas.width = 0;
                currentCanvas.height = 0;
              }

              if (pageNum === 1) firstPageThumbBlob = bestPageBlob;

              const pageJpgBytes = await bestPageBlob!.arrayBuffer();
              const embeddedImg = await newDoc.embedJpg(pageJpgBytes);
              const pdfPage = newDoc.addPage([originalViewport.width, originalViewport.height]);
              pdfPage.drawImage(embeddedImg, {
                x: 0,
                y: 0,
                width: originalViewport.width,
                height: originalViewport.height,
              });

              canvas.width = 0;
              canvas.height = 0;
            } finally {
              try {
                page.cleanup?.();
              } catch {
                // ignore
              }
            }
          }

          if (seq !== compressSeqRef.current) return;

          setProgressPercent(92);
          setProgressStage('Finalizing optimized PDF...');

          const optimizedBytes = await newDoc.save({ useObjectStreams: true });
          let outBlob = new Blob([new Uint8Array(optimizedBytes).buffer as ArrayBuffer], {
            type: 'application/pdf',
          });

          if (minBytes > 0 && outBlob.size < minBytes) {
            const needed = minBytes - outBlob.size + 512;
            if (needed > 0 && needed < 200 * 1024) {
              newDoc.setTitle('Government Document - Form Compliant');
              newDoc.setProducer(`FileWala-GovSafe-${'0'.repeat(needed)}`);
              const paddedBytes = await newDoc.save({ useObjectStreams: false });
              outBlob = new Blob([new Uint8Array(paddedBytes).buffer as ArrayBuffer], {
                type: 'application/pdf',
              });
            }
          }

          if (seq !== compressSeqRef.current) return;

          if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
          if (
            resultThumbUrlRef.current &&
            resultThumbUrlRef.current !== previewUrlRef.current &&
            resultThumbUrlRef.current !== resultUrlRef.current
          ) {
            revokeSafeObjectURL(resultThumbUrlRef.current);
          }

          const outUrl = createSafeObjectURL(outBlob);
          resultUrlRef.current = outUrl;
          setResultBlob(outBlob);
          setResultUrl(outUrl);
          setResultSizeBytes(outBlob.size);

          if (firstPageThumbBlob) {
            const thumbUrl = createSafeObjectURL(firstPageThumbBlob);
            resultThumbUrlRef.current = thumbUrl;
            setResultThumbUrl(thumbUrl);
          }

          setShowCompressedPreview(true);
          setProgressPercent(100);
          setProgressStage('PDF Compression complete!');

          onNotifyRef.current(
            'PDF Compressed!',
            `Original: ${formatBytes(sourceFile.size)} → Optimized: ${formatBytes(outBlob.size)}`,
            'success'
          );
        } finally {
          if (procDoc) {
            try {
              await procDoc.destroy?.();
              await procTask?.destroy?.();
            } catch {
              // ignore
            }
          }
        }
      }
    } catch (err: any) {
      if (seq !== compressSeqRef.current) return;
      if (err?.name === 'PasswordException' && sourceFile) {
        setPendingLockedFile(sourceFile);
        setUnlockModalError(null);
        return;
      }
      console.error(err);
      onNotifyRef.current('Compression Error', err?.message || 'Failed to compress document', 'error');
    } finally {
      if (seq === compressSeqRef.current) {
        setIsProcessing(false);
      }
    }
  }, [sourceFile, fileType, textClarityBoost, maxKb, minKb]);

  const handleDownload = useCallback(() => {
    if (!resultBlob || !sourceFile) return;
    const extension = fileType === 'pdf' ? '.pdf' : '.jpg';
    const base =
      customFilename.trim() || `${sourceFile.name.replace(/\.[^/.]+$/, '')}-compressed-under-${maxKb}kb`;
    const filename = base.toLowerCase().endsWith(extension) ? base : `${base}${extension}`;
    triggerFileDownload(resultBlob, filename);
    onNotifyRef.current('Download Started', `Saved ${filename}`, 'success');
  }, [customFilename, fileType, maxKb, resultBlob, sourceFile]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
      onNotifyRef.current('Copied to Clipboard', 'Compressed image copied.', 'success');
    } else {
      onNotifyRef.current('Copy Failed', ok.error || 'Clipboard copy unsupported.', 'error');
    }
  }, [resultBlob]);

  const handleShare = useCallback(async () => {
    if (!resultBlob || !sourceFile) return;
    const extension = fileType === 'pdf' ? '.pdf' : '.jpg';
    const base = customFilename.trim() || `${sourceFile.name.replace(/\.[^/.]+$/, '')}-under-${maxKb}kb`;
    const filename = base.toLowerCase().endsWith(extension) ? base : `${base}${extension}`;
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'Compressed Document',
      text: `Compressed ${fileType.toUpperCase()} (${formatBytes(resultSizeBytes)}) via FileWala.`,
    });
    if (shared.shared) {
      onNotifyRef.current('Shared', 'File shared successfully.', 'success');
    }
  }, [customFilename, fileType, maxKb, resultBlob, resultSizeBytes, sourceFile]);

  const handleResetFile = useCallback(() => {
    ++loadSeqRef.current;
    ++compressSeqRef.current;
    clearObjectUrls();
    setSourceFile(null);
    setPendingLockedFile(null);
    setUnlockModalError(null);
    setUploadError(null);
    setIsProcessing(false);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, [clearObjectUrls]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        tag === 'a' ||
        el?.isContentEditable
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '6') {
        const idx = parseInt(e.key, 10) - 1;
        const preset = PRESET_ORDER[idx];
        if (preset) {
          e.preventDefault();
          setSelectedPreset(preset);
        }
        return;
      }

      if (!sourceFile) return;

      if (e.key === 'd' || e.key === 'D' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        if (resultBlob) handleDownload();
        return;
      }
      if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && fileType === 'image' && resultBlob) {
        e.preventDefault();
        void handleCopy();
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setTextClarityBoost((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [sourceFile, resultBlob, fileType, handleDownload, handleCopy]);

  const isCompliant =
    Boolean(resultBlob) &&
    resultSizeBytes <= maxKb * 1024 &&
    resultSizeBytes >= minKb * 1024;

  const reductionPercent =
    sourceFile && resultSizeBytes > 0 && sourceFile.size > resultSizeBytes
      ? Math.round(((sourceFile.size - resultSizeBytes) / sourceFile.size) * 100)
      : 0;

  const activeCanvasPreview = showCompressedPreview ? resultThumbUrl || previewUrl : previewUrl;

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!sourceFile) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!sourceFile) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!sourceFile) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files?.length) {
          void handleFileSelected(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept={DOC_ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFileSelected(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && sourceFile && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop PDF or image to replace
            </span>
          </div>
        </div>
      )}

      {!sourceFile ? (
        <div className="space-y-4">
          <ImageDropzoneShell
            title={customTitle || 'General Gov Form Document Compressor'}
            srSubtitle="Compress PDF, JPG, or PNG documents under exact KB limits (20 KB – 500 KB) 100% locally in browser RAM."
            ariaLabel="Drop PDF, JPG, or PNG document or click to browse"
            accept={DOC_ACCEPT}
            isBusy={isLoadingFile}
            errorMessage={uploadError}
            isDark={isDark}
            onFilesSelected={(files) => void handleFileSelected(files)}
          />
          <GovToolGuideSection toolId="kb-resizer" />
        </div>
      ) : (
        <>
          <WorkbenchHeader
            title={customTitle || 'General Gov Form Document Compressor'}
            onReset={handleResetFile}
            onReplace={() => replaceInputRef.current?.click()}
            replaceLabel="Change file"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            thumbnailSrc={fileType === 'image' ? activeCanvasPreview : null}
            iconFallback={<FileArchive className="w-3.5 h-3.5" />}
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={
              <>
                <span>{fileType === 'pdf' ? `PDF · ${pdfPageCount} page(s)` : 'IMAGE'}</span>
                <span>·</span>
                <span className="font-semibold">{formatBytes(sourceFile.size)}</span>
              </>
            }
            headerAction={
              <div className="flex items-center gap-1.5">
                {fileType === 'pdf' && (
                  <button
                    type="button"
                    onClick={() => openPdfInNewTab(resultBlob || sourceFile)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                    }`}
                    title="Open PDF full-size in new tab"
                  >
                    <ExternalLink className="w-3 h-3 text-zinc-500" />
                    <span className="hidden sm:inline">New Tab</span>
                  </button>
                )}
                {(resultThumbUrl || previewUrl) && (
                  <button
                    type="button"
                    onClick={() => setIsPreviewModalOpen(true)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                    }`}
                    title="Inspect text clarity"
                  >
                    <ZoomIn className="w-3 h-3 text-zinc-500" />
                    <span>Inspect</span>
                  </button>
                )}
              </div>
            }
            canvasContent={
              <div className="relative w-full h-full flex items-center justify-center">
                {activeCanvasPreview ? (
                  <img
                    src={activeCanvasPreview}
                    alt="Document Preview"
                    className="max-h-full max-w-full object-contain rounded-lg shadow-md border border-zinc-200 dark:border-zinc-800 bg-white"
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText className="w-12 h-12 mx-auto text-zinc-400 mb-2 opacity-50" />
                    <p className="text-xs text-zinc-500">
                      {fileType === 'pdf' ? `${pdfPageCount} Page(s) PDF Document` : 'Document Ready'}
                    </p>
                  </div>
                )}

                {isProcessing && (
                  <div className="absolute inset-0 bg-zinc-950/65 backdrop-blur-xs rounded-xl flex items-center justify-center p-4 z-10">
                    <div className="w-full max-w-xs p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-100">
                        <span className="flex items-center gap-1.5 truncate">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600 shrink-0" />
                          <span className="truncate">{progressStage || 'Compressing...'}</span>
                        </span>
                        <span className="font-mono font-semibold shrink-0">{progressPercent}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-red-600 transition-all duration-200"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            }
            footerLeft={
              <div className="flex items-center gap-1.5">
                {resultThumbUrl && previewUrl && resultThumbUrl !== previewUrl && (
                  <button
                    type="button"
                    onClick={() => setShowCompressedPreview((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      showCompressedPreview
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                          : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>{showCompressedPreview ? 'Compressed' : 'Original'}</span>
                  </button>
                )}
                <span className="text-[11px] font-mono text-zinc-500">
                  {textClarityBoost ? 'Clarity Boost ON' : 'Standard Mode'}
                </span>
              </div>
            }
            onCopy={fileType === 'image' ? () => void handleCopy() : undefined}
            isCopied={isCopied}
            copyDisabled={!resultBlob || isProcessing}
            onShare={() => void handleShare()}
            shareDisabled={!resultBlob || isProcessing}
            rightSummaryCard={
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {formatBytes(sourceFile.size)}
                    </span>
                    <span className="text-zinc-400">→</span>
                    <span
                      className={`text-sm font-bold ${
                        isCompliant
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isDark
                            ? 'text-zinc-100'
                            : 'text-zinc-900'
                      }`}
                    >
                      {resultBlob ? formatBytes(resultSizeBytes) : `Target < ${maxKb} KB`}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold shrink-0 ${
                      !resultBlob
                        ? isDark
                          ? 'bg-zinc-800 text-zinc-400'
                          : 'bg-zinc-100 text-zinc-500'
                        : isCompliant
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {!resultBlob
                      ? 'Ready'
                      : isCompliant
                        ? reductionPercent > 0
                          ? `PASS -${reductionPercent}%`
                          : 'PASS'
                        : 'Over/Under'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {activePreset.portalDescription}
                </div>
              </>
            }
            rightControls={
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Portal Size Limit
                    </span>
                    <span className="font-mono text-zinc-500">
                      {minKb}–{maxKb} KB
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PRESET_ORDER.map((presetKey, idx) => {
                      const preset = GOV_PRESETS[presetKey];
                      const active = selectedPreset === presetKey;
                      return (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() => setSelectedPreset(presetKey)}
                          className={`py-1.5 px-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            presetKey === 'custom' ? 'col-span-3 flex items-center justify-between' : ''
                          } ${
                            active
                              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                              : isDark
                                ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold truncate">{preset.name}</div>
                          <div className={`text-[9px] font-mono ${active ? 'opacity-75' : 'text-zinc-500'}`}>
                            {idx < 6 ? `Key ${idx + 1}` : `${minKb}–${maxKb} KB`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedPreset === 'custom' && (
                  <div
                    className={`p-2.5 rounded-xl border grid grid-cols-2 gap-2 text-[11px] ${
                      isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                    }`}
                  >
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-500">Min KB</span>
                      <input
                        type="number"
                        min={2}
                        max={2000}
                        value={draftCustom.minKb}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftCustom((d) => ({ ...d, minKb: val }));
                          const num = Number(val);
                          if (val !== '' && Number.isFinite(num) && num >= 2) {
                            setCustomMinKb(Math.min(2000, Math.round(num)));
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.max(2, Math.min(2000, Math.round(Number(draftCustom.minKb) || 10)));
                          setCustomMinKb(clamped);
                          setDraftCustom((d) => ({ ...d, minKb: String(clamped) }));
                        }}
                        className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                          isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-zinc-500">Max KB</span>
                      <input
                        type="number"
                        min={10}
                        max={2500}
                        value={draftCustom.maxKb}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftCustom((d) => ({ ...d, maxKb: val }));
                          const num = Number(val);
                          if (val !== '' && Number.isFinite(num) && num >= 10) {
                            setCustomMaxKb(Math.min(2500, Math.round(num)));
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.max(
                            customMinKb,
                            Math.min(2500, Math.round(Number(draftCustom.maxKb) || 100))
                          );
                          setCustomMaxKb(clamped);
                          setDraftCustom((d) => ({ ...d, maxKb: String(clamped) }));
                        }}
                        className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                          isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    </label>
                  </div>
                )}

                {/* Text Clarity Boost */}
                <label
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-red-600 shrink-0" />
                      <span>Text Clarity Boost [T]</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">
                      Whitens paper grain &amp; sharpens printed text
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={textClarityBoost}
                    onChange={(e) => setTextClarityBoost(e.target.checked)}
                    className="rounded accent-red-600 cursor-pointer w-4 h-4 shrink-0"
                  />
                </label>

                {resultBlob && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void handleCompress()}
                    className={`w-full py-1.5 px-3 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      isDark
                        ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Re-compress with Current Settings</span>
                  </button>
                )}
              </div>
            }
            rightActions={
              <>
                <button
                  type="button"
                  onClick={resultBlob ? handleDownload : () => void handleCompress()}
                  disabled={isProcessing}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {resultBlob ? (
                    <Download className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <Sparkles className="w-4 h-4 stroke-[2.5]" />
                  )}
                  <span>
                    {resultBlob
                      ? `Download ${fileType.toUpperCase()} (${formatBytes(resultSizeBytes)})`
                      : `Compress Under ${maxKb} KB`}
                  </span>
                </button>

                {resultBlob && (
                  <SendToToolBar
                    currentToolId="kb-resizer"
                    targets={
                      fileType === 'pdf'
                        ? ['compress-pdf', 'merge-pdf', 'split-pdf', 'pdf-to-jpg']
                        : ['resizer', 'image-to-pdf', 'compressor']
                    }
                    getFiles={() => {
                      const ext = fileType === 'pdf' ? '.pdf' : '.jpg';
                      const mime = fileType === 'pdf' ? 'application/pdf' : 'image/jpeg';
                      const base = customFilename.trim() || 'compressed-document';
                      const name = base.toLowerCase().endsWith(ext) ? base : `${base}${ext}`;
                      return [new File([resultBlob], name, { type: mime })];
                    }}
                  />
                )}
              </>
            }
          />

          <MobileStickyBar
            onDownload={resultBlob ? handleDownload : () => void handleCompress()}
            disabled={isProcessing}
            isProcessing={isProcessing}
            statsLabel={resultBlob ? formatBytes(resultSizeBytes) : `Target < ${maxKb} KB`}
            statsSubLabel={`${activePreset.name} · ${fileType.toUpperCase()}`}
            badge={resultBlob && reductionPercent > 0 ? `-${reductionPercent}%` : undefined}
            downloadLabel={
              resultBlob ? `Download (${formatBytes(resultSizeBytes)})` : `Compress < ${maxKb}KB`
            }
          />

          <div className="pt-2">
            <GovToolGuideSection toolId="kb-resizer" />
          </div>
        </>
      )}

      {/* Password Unlock Modal (permanently unlocks locked PDFs on submit) */}
      <LockedPdfModal
        isOpen={Boolean(pendingLockedFile)}
        fileName={pendingLockedFile?.name || 'Locked Document.pdf'}
        fileSize={pendingLockedFile?.size}
        isDark={isDark}
        isUnlocking={isUnlockingPdf}
        errorMessage={unlockModalError}
        description="Yeh PDF password-protected hai. Password daalte hi PDF permanently unlock ho jayega aur preview/compression ke liye open ho jayega."
        onUnlock={(pw) => void handleUnlockLockedPdf(pw)}
        onRemove={handleCancelLockedPdf}
        onClose={handleCancelLockedPdf}
      />

      {/* PDF Document Preview & Comparison Modal */}
      {isPreviewModalOpen && fileType === 'pdf' && sourceFile && (
        <PdfPreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => setIsPreviewModalOpen(false)}
          title="Document Clarity & Quality Inspector"
          isDark={isDark}
          file={sourceFile}
          fileName={sourceFile.name}
          fileSize={sourceFile.size}
          originalFile={sourceFile}
          originalFileName={sourceFile.name}
          originalFileSize={sourceFile.size}
          processedFile={resultBlob}
          processedFileName={`compressed-${sourceFile.name}`}
          processedFileSize={resultSizeBytes}
          onDownload={handleDownload}
        />
      )}

      {/* High-Resolution Image Clarity Inspection Modal */}
      {isPreviewModalOpen && fileType === 'image' && (resultThumbUrl || previewUrl) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  <span>Document Text Clarity Inspector</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Verify that roll numbers, candidate names, and marks are 100% legible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-auto max-h-[60vh] flex items-center justify-center bg-zinc-100 dark:bg-zinc-950">
              <img
                src={resultThumbUrl || previewUrl || ''}
                alt="High resolution text preview"
                className="max-w-full h-auto object-contain rounded border border-zinc-200 dark:border-zinc-800 bg-white shadow-sm"
              />
            </div>
            <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex items-center justify-between text-xs text-zinc-500">
              <span>
                {resultBlob ? `Optimized size: ${formatBytes(resultSizeBytes)}` : 'Original preview'}
              </span>
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                className="px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
