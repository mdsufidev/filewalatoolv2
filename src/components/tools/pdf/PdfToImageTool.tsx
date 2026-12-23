'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  FileImage,
  Download,
  FileText,
  UploadCloud,
  Sparkles,
  Loader2,
  X,
  Copy,
  Check,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Share2,
  ExternalLink,
  Grid2X2,
  Image as ImageIcon,
  Eye,
  Archive,
} from 'lucide-react';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../../utils/memory';
import {
  inspectPdfSafely,
  unlockPdfWithPassword,
  PdfPasswordError,
} from '../../../utils/pdfUnlock';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import { useTheme } from '../../../core/themeContext';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SendToToolBar } from '../common/SendToToolBar';
import { LockedPdfModal } from './LockedPdfModal';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import {
  copyImageToClipboard,
  shareFileOrBlob,
  isShareSupported,
} from '../../../utils/clipboardAndShare';

ensurePdfWorkerInitialized();

export type ImageFormat = 'jpg' | 'png' | 'webp';
export type ScaleFactor = 1 | 2 | 3;

export interface RenderedPageItem {
  pageNum: number;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  size: number;
  format: ImageFormat;
}

interface PdfToImageToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

const DPI_LABEL: Record<ScaleFactor, string> = {
  1: '72 DPI',
  2: '150 DPI',
  3: '300 DPI',
};

const MAX_RENDER_SIDE_PX: Record<ScaleFactor, number> = {
  1: 1200,
  2: 2200,
  3: 3200,
};

export const PdfToImageTool: React.FC<PdfToImageToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Source PDF state
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [sourceThumbUrl, setSourceThumbUrl] = useState<string | null>(null);
  const [docReadyId, setDocReadyId] = useState<number>(0);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  // Encrypted PDF unlock state
  const [lockedFile, setLockedFile] = useState<File | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  // Studio Settings (2-tab right controls matching Image Tools)
  const [activeTab, setActiveTab] = useState<'export' | 'pages'>('export');
  const [format, setFormat] = useState<ImageFormat>('jpg');
  const [scale, setScale] = useState<ScaleFactor>(2);
  const [quality, setQuality] = useState<number>(0.92);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);

  // Page Range & Visual Grid state
  const [rangeMode, setRangeMode] = useState<'all' | 'custom' | 'odd' | 'even'>('all');
  const [customRangeStr, setCustomRangeStr] = useState<string>('');
  const [activePage, setActivePage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'stage' | 'grid'>('stage');
  const [gridThumbs, setGridThumbs] = useState<Record<number, string>>({});
  const [thumbLimit, setThumbLimit] = useState<number>(24);

  // Live Active-Page Preview Render
  const [livePreview, setLivePreview] = useState<RenderedPageItem | null>(null);
  const [isPreviewRendering, setIsPreviewRendering] = useState(false);

  // Batch ZIP Export & Lightbox
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{
    current: number;
    total: number;
    percentage: number;
    stage: string;
  } | null>(null);
  const [renderedCache, setRenderedCache] = useState<Record<number, RenderedPageItem>>({});
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [expandedImage, setExpandedImage] = useState<RenderedPageItem | null>(null);

  // Refs
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialFileRef = useRef<File | null>(null);
  const pdfDocRef = useRef<any>(null);
  const loadingTaskRef = useRef<any>(null);
  const loadSeqRef = useRef<number>(0);
  const liveSeqRef = useRef<number>(0);
  const thumbSeqRef = useRef<number>(0);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const registerUrl = useCallback((url: string) => {
    activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeAllTrackedUrls = useCallback(() => {
    activeUrlsRef.current.forEach((u) => revokeSafeObjectURL(u));
    activeUrlsRef.current.clear();
  }, []);

  const destroyPdfDoc = useCallback(() => {
    ++loadSeqRef.current;
    ++liveSeqRef.current;
    ++thumbSeqRef.current;
    if (pdfDocRef.current) {
      try {
        (pdfDocRef.current as any).destroy?.();
      } catch {
        // ignore
      }
      pdfDocRef.current = null;
    }
    if (loadingTaskRef.current) {
      try {
        loadingTaskRef.current.destroy?.();
      } catch {
        // ignore
      }
      loadingTaskRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      destroyPdfDoc();
      revokeAllTrackedUrls();
    };
  }, [destroyPdfDoc, revokeAllTrackedUrls]);

  // Compute selected target pages
  const parsedTargetPages = useMemo(() => {
    if (!pageCount || pageCount <= 0) return [];
    if (rangeMode === 'all') {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }
    if (rangeMode === 'odd') {
      return Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p % 2 === 1);
    }
    if (rangeMode === 'even') {
      return Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p % 2 === 0);
    }
    if (!customRangeStr.trim()) {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }

    const pagesSet = new Set<number>();
    for (const token of customRangeStr.split(/[,;\s]+/)) {
      if (!token) continue;
      if (token.includes('-')) {
        const [aStr, bStr] = token.split('-');
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        if (!isNaN(a) && !isNaN(b)) {
          const from = Math.max(1, Math.min(a, b));
          const to = Math.min(pageCount, Math.max(a, b));
          for (let p = from; p <= to; p++) pagesSet.add(p);
        }
      } else {
        const p = parseInt(token, 10);
        if (!isNaN(p) && p >= 1 && p <= pageCount) pagesSet.add(p);
      }
    }
    return Array.from(pagesSet).sort((a, b) => a - b);
  }, [pageCount, rangeMode, customRangeStr]);

  // Render a single PDF page to a memory-safe Blob + RenderedPageItem
  const renderSinglePageToBlob = useCallback(
    async (
      doc: any,
      pgNum: number,
      targetFormat: ImageFormat,
      targetScale: ScaleFactor,
      targetQuality: number,
      allowTransparent: boolean
    ): Promise<RenderedPageItem> => {
      const page = await doc.getPage(pgNum);
      try {
        const baseVp = page.getViewport({ scale: 1.0 });
        const longEdge = Math.max(baseVp.width, baseVp.height, 1);
        const maxPx = MAX_RENDER_SIDE_PX[targetScale];
        const clampedScale = Math.min(targetScale, maxPx / longEdge);
        const viewport = page.getViewport({ scale: Math.max(0.5, clampedScale) });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const useAlpha = targetFormat !== 'jpg' && allowTransparent;
        const ctx = canvas.getContext('2d', { alpha: useAlpha });
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        if (!useAlpha) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

        const mimeType =
          targetFormat === 'png'
            ? 'image/png'
            : targetFormat === 'webp'
              ? 'image/webp'
              : 'image/jpeg';
        const q = targetFormat === 'png' ? undefined : targetQuality;

        const blob: Blob = await new Promise((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error(`Failed to encode page ${pgNum}`))),
            mimeType,
            q
          );
        });

        const w = canvas.width;
        const h = canvas.height;
        canvas.width = 0;
        canvas.height = 0;

        const url = registerUrl(createSafeObjectURL(blob));
        return {
          pageNum: pgNum,
          blob,
          url,
          width: w,
          height: h,
          size: blob.size,
          format: targetFormat,
        };
      } finally {
        try {
          page.cleanup?.();
        } catch {
          // ignore
        }
      }
    },
    [registerUrl]
  );

  // Activate a clean unencrypted PDF into workspace & keep live PDF.js instance cached
  const activateReadyPdf = useCallback(
    async (readyFile: File, count: number | null, thumbUrl?: string) => {
      destroyPdfDoc();
      revokeAllTrackedUrls();

      const seq = ++loadSeqRef.current;
      ensurePdfWorkerInitialized();

      setFile(readyFile);
      setCustomFilename(readyFile.name.replace(/\.[^/.]+$/, ''));
      setPageCount(count);
      setSourceThumbUrl(thumbUrl || null);
      setActivePage(1);
      setViewMode('stage');
      setRangeMode('all');
      setCustomRangeStr(count ? `1-${count}` : '');
      setGridThumbs(thumbUrl ? { 1: thumbUrl } : {});
      setThumbLimit(24);
      setLivePreview(null);
      setRenderedCache({});
      setExpandedImage(null);
      setErrorMessage(null);

      try {
        const buffer = await readyFile.arrayBuffer();
        if (seq !== loadSeqRef.current) return;
        const task = pdfjsLib.getDocument({
          data: new Uint8Array(buffer),
          cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/standard_fonts/`,
        });
        loadingTaskRef.current = task;
        const doc = await task.promise;
        if (seq !== loadSeqRef.current) {
          try {
            (doc as any).destroy?.();
          } catch {
            // ignore
          }
          return;
        }
        loadingTaskRef.current = null;
        pdfDocRef.current = doc;
        if (!count || count !== doc.numPages) {
          setPageCount(doc.numPages);
          setCustomRangeStr(`1-${doc.numPages}`);
        }
        setDocReadyId((id) => id + 1);
      } catch (err: any) {
        if (seq === loadSeqRef.current) {
          setErrorMessage(err?.message || 'Unable to parse PDF pages.');
        }
      }
    },
    [destroyPdfDoc, revokeAllTrackedUrls]
  );

  // Unified file upload & safe encryption inspection (reuses pdfUnlock.ts)
  const handleFileSelected = useCallback(
    async (incoming: File) => {
      if (!incoming) return;
      const isPdf =
        incoming.type === 'application/pdf' || incoming.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setErrorMessage('Please select a valid PDF document (.pdf).');
        onNotifyRef.current?.('Invalid File', 'Only PDF (.pdf) documents are supported.', 'error');
        return;
      }
      if (incoming.size <= 0) {
        setErrorMessage('The selected PDF file is empty (0 bytes).');
        return;
      }

      setErrorMessage(null);
      setIsAnalyzing(true);
      await new Promise((r) => setTimeout(r, 0));

      try {
        const inspected = await inspectPdfSafely(incoming);
        if (inspected.status === 'ready') {
          await activateReadyPdf(inspected.file, inspected.pageCount, inspected.thumbnailUrl);
          onNotifyRef.current?.(
            'PDF Loaded',
            `${inspected.file.name} (${inspected.pageCount || '?'} pages) ready.`,
            'success'
          );
        } else if (inspected.status === 'locked') {
          setLockedFile(inspected.file);
          setUnlockError(null);
        } else {
          setErrorMessage(inspected.errorMessage || 'Could not inspect this PDF file.');
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [activateReadyPdf]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handleFileSelected(initialFile);
    }
  }, [initialFile, handleFileSelected]);

  const handleUnlockPdf = async (password: string) => {
    if (!lockedFile) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const unlocked = await unlockPdfWithPassword(lockedFile, password);
      setLockedFile(null);
      await activateReadyPdf(unlocked.file, unlocked.pageCount, unlocked.thumbnailUrl);
      onNotifyRef.current?.('PDF Unlocked', `${unlocked.file.name} is ready.`, 'success');
    } catch (err) {
      if (err instanceof PdfPasswordError) {
        setUnlockError(err.message);
      } else {
        setUnlockError('Unable to unlock this PDF.');
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  // Auto-render active page live whenever format / DPI / quality / transparency / activePage changes!
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!doc || !pageCount || activePage < 1 || activePage > pageCount) return;

    const seq = ++liveSeqRef.current;
    const timer = window.setTimeout(async () => {
      setIsPreviewRendering(true);
      try {
        const rendered = await renderSinglePageToBlob(
          doc,
          activePage,
          format,
          scale,
          quality,
          transparentBg
        );
        if (seq !== liveSeqRef.current) {
          revokeSafeObjectURL(rendered.url);
          activeUrlsRef.current.delete(rendered.url);
          return;
        }
        setLivePreview(rendered);
        setRenderedCache((prev) => ({ ...prev, [activePage]: rendered }));
      } catch (err: any) {
        if (seq === liveSeqRef.current) {
          console.warn('Live page render warning:', err?.message || err);
        }
      } finally {
        if (seq === liveSeqRef.current) {
          setIsPreviewRendering(false);
        }
      }
    }, 55);

    return () => {
      window.clearTimeout(timer);
    };
  }, [file, docReadyId, pageCount, activePage, format, scale, quality, transparentBg, renderSinglePageToBlob]);

  // Clear stale cached renders from other export settings when user changes format/scale/quality/transparency
  useEffect(() => {
    setRenderedCache({});
  }, [format, scale, quality, transparentBg]);

  // Lazy-render visual page thumbnails when user switches to Visual Grid view
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (viewMode !== 'grid' || !doc || !pageCount) return;
    const seq = ++thumbSeqRef.current;
    const maxToGen = Math.min(pageCount, thumbLimit);

    const run = async () => {
      for (let p = 1; p <= maxToGen; p++) {
        if (seq !== thumbSeqRef.current) return;
        if (gridThumbs[p]) continue;
        try {
          const page = await doc.getPage(p);
          if (seq !== thumbSeqRef.current) return;
          const baseVp = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: 140 / Math.max(1, baseVp.width) });
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
            const url = registerUrl(c.toDataURL('image/jpeg', 0.72));
            if (seq === thumbSeqRef.current) {
              setGridThumbs((prev) => ({ ...prev, [p]: url }));
            }
          }
          c.width = 0;
          c.height = 0;
        } catch {
          // ignore thumb error
        }
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, pageCount, thumbLimit, docReadyId]);

  // Toggle a single page inside custom range cleanly when clicking from grid or chips
  const togglePageSelection = (pg: number) => {
    const currentSet = new Set(parsedTargetPages);
    if (currentSet.has(pg)) {
      if (currentSet.size <= 1) return; // keep at least 1 selected
      currentSet.delete(pg);
    } else {
      currentSet.add(pg);
    }
    const sorted = Array.from(currentSet).sort((a, b) => a - b);
    setRangeMode('custom');
    setCustomRangeStr(sorted.join(', '));
  };

  // Sample PDF loader
  const handleLoadSamplePdf = async () => {
    try {
      setIsAnalyzing(true);
      const pdfDoc = await PDFDocument.create();
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const page1 = pdfDoc.addPage([595.28, 841.89]);
      page1.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.96, 0.97, 0.99) });
      page1.drawRectangle({ x: 40, y: 720, width: 515.28, height: 80, color: rgb(0.12, 0.28, 0.55) });
      page1.drawText('FileWala Studio Suite', { x: 60, y: 760, size: 24, font: helveticaBold, color: rgb(1, 1, 1) });
      page1.drawText('PDF to Image Converter (JPG · PNG · WebP)', { x: 60, y: 735, size: 13, font: helvetica, color: rgb(0.85, 0.9, 1) });
      page1.drawText('Sample Page 1 of 3', { x: 60, y: 660, size: 15, font: helveticaBold, color: rgb(0.1, 0.15, 0.25) });
      page1.drawText('Instant in-browser live preview with Transparent PNG & 300 DPI export.', { x: 60, y: 628, size: 11, font: helvetica, color: rgb(0.35, 0.4, 0.5) });

      const page2 = pdfDoc.addPage([595.28, 841.89]);
      page2.drawText('Page 2: Summary & Metrics', { x: 50, y: 780, size: 20, font: helveticaBold, color: rgb(0.05, 0.1, 0.2) });
      page2.drawRectangle({ x: 50, y: 640, width: 495, height: 110, color: rgb(0.92, 0.95, 0.99), borderColor: rgb(0.7, 0.8, 0.95), borderWidth: 1 });
      page2.drawText('Live Canvas Preview + Batch ZIP Export', { x: 70, y: 705, size: 14, font: helveticaBold, color: rgb(0.1, 0.3, 0.6) });

      const page3 = pdfDoc.addPage([595.28, 841.89]);
      page3.drawText('Page 3: Export Specifications', { x: 50, y: 780, size: 18, font: helveticaBold, color: rgb(0.05, 0.1, 0.2) });
      page3.drawText('72 DPI (1x) · 150 DPI (2x) · 300 DPI (3x Ultra HD)', { x: 50, y: 730, size: 12, font: helvetica, color: rgb(0.25, 0.3, 0.4) });

      const bytes = await pdfDoc.save();
      const sampleFile = new File([bytes as unknown as BlobPart], 'FileWala-Sample-Document.pdf', {
        type: 'application/pdf',
      });
      await handleFileSelected(sampleFile);
    } catch {
      onNotifyRef.current?.('Sample Load Failed', 'Could not create sample PDF.', 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Output filename resolver
  const resolvePageFilename = useCallback(
    (pg: number, fmt: ImageFormat) => {
      const base = (customFilename || file?.name.replace(/\.pdf$/i, '') || 'document').trim();
      const ext = fmt === 'jpg' ? 'jpg' : fmt === 'png' ? 'png' : 'webp';
      return `${base}-page-${String(pg).padStart(2, '0')}.${ext}`;
    },
    [customFilename, file]
  );

  // Batch Export (Single Image Download OR Full Batch ZIP Download)
  const handlePrimaryExport = useCallback(async () => {
    const doc = pdfDocRef.current;
    if (!doc || !file || parsedTargetPages.length === 0 || isExporting) return;

    const ext = format === 'jpg' ? 'jpg' : format === 'png' ? 'png' : 'webp';

    // Single-page shortcut: use cached livePreview if settings match!
    if (parsedTargetPages.length === 1) {
      const targetPg = parsedTargetPages[0];
      if (livePreview && livePreview.pageNum === targetPg && livePreview.format === format) {
        const fname = resolvePageFilename(targetPg, format);
        triggerFileDownload(livePreview.blob, fname);
        onNotifyRef.current?.('Downloaded!', `Saved ${fname}`, 'success');
        return;
      }
      setIsExporting(true);
      setExportProgress({ current: 1, total: 1, percentage: 50, stage: `Rendering page ${targetPg}...` });
      try {
        const rendered = await renderSinglePageToBlob(doc, targetPg, format, scale, quality, transparentBg);
        setRenderedCache((prev) => ({ ...prev, [targetPg]: rendered }));
        const fname = resolvePageFilename(targetPg, format);
        triggerFileDownload(rendered.blob, fname);
        onNotifyRef.current?.('Downloaded!', `Saved ${fname}`, 'success');
      } catch (err: any) {
        onNotifyRef.current?.('Export Failed', err?.message || 'Could not export image.', 'error');
      } finally {
        setIsExporting(false);
        setExportProgress(null);
      }
      return;
    }

    // Multi-page Batch ZIP Export
    setIsExporting(true);
    try {
      const zip = new JSZip();
      const nextCache: Record<number, RenderedPageItem> = { ...renderedCache };
      const total = parsedTargetPages.length;

      for (let i = 0; i < total; i++) {
        const pg = parsedTargetPages[i];
        setExportProgress({
          current: i + 1,
          total,
          percentage: Math.round(((i + 1) / total) * 85),
          stage: `Rendering Page ${pg} of ${pageCount} to ${format.toUpperCase()}...`,
        });

        let rendered = nextCache[pg];
        if (!rendered || rendered.format !== format) {
          rendered = await renderSinglePageToBlob(doc, pg, format, scale, quality, transparentBg);
          nextCache[pg] = rendered;
        }
        zip.file(resolvePageFilename(pg, format), rendered.blob);
        await new Promise((r) => setTimeout(r, 10));
      }

      setRenderedCache(nextCache);
      setExportProgress({ current: total, total, percentage: 92, stage: 'Packaging ZIP archive...' });

      const zipBlob = await zip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
        (meta) => {
          setExportProgress({
            current: total,
            total,
            percentage: Math.round(92 + meta.percent * 0.08),
            stage: `Compressing ZIP (${Math.round(meta.percent)}%)...`,
          });
        }
      );

      const base = (customFilename || file.name.replace(/\.pdf$/i, '') || 'document').trim();
      const zipName = `${base}-${ext.toUpperCase()}-images.zip`;
      triggerFileDownload(zipBlob, zipName);
      onNotifyRef.current?.(
        'ZIP Downloaded!',
        `Exported ${total} pages as ${format.toUpperCase()} (${formatBytes(zipBlob.size)}).`,
        'success'
      );
    } catch (err: any) {
      onNotifyRef.current?.('Export Failed', err?.message || 'Failed to build ZIP.', 'error');
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  }, [
    file,
    pageCount,
    parsedTargetPages,
    isExporting,
    format,
    scale,
    quality,
    transparentBg,
    livePreview,
    renderedCache,
    customFilename,
    resolvePageFilename,
    renderSinglePageToBlob,
  ]);

  const handleDownloadActivePage = useCallback(() => {
    if (!livePreview) return;
    const fname = resolvePageFilename(livePreview.pageNum, livePreview.format);
    triggerFileDownload(livePreview.blob, fname);
    onNotifyRef.current?.('Downloaded!', `Saved ${fname}`, 'success');
  }, [livePreview, resolvePageFilename]);

  const handleCopyActivePage = useCallback(async () => {
    if (!livePreview) return;
    const ok = await copyImageToClipboard(livePreview.blob);
    if (ok.success) {
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 2000);
      onNotifyRef.current?.('Copied', `Page ${livePreview.pageNum} copied to clipboard.`, 'success');
    } else {
      onNotifyRef.current?.('Copy Failed', ok.error || 'Clipboard copy unsupported.', 'error');
    }
  }, [livePreview]);

  const handleShareActivePage = useCallback(async () => {
    if (!livePreview) return;
    const fname = resolvePageFilename(livePreview.pageNum, livePreview.format);
    const shared = await shareFileOrBlob({
      blob: livePreview.blob,
      filename: fname,
      title: `Page ${livePreview.pageNum}`,
      text: `Converted from PDF with FileWala.`,
    });
    if (shared.shared) {
      onNotifyRef.current?.('Shared', `Page ${livePreview.pageNum} shared.`, 'success');
    }
  }, [livePreview, resolvePageFilename]);

  const handleGetSendFiles = useCallback(async () => {
    if (livePreview) {
      const fname = resolvePageFilename(livePreview.pageNum, livePreview.format);
      return [
        new File([livePreview.blob], fname, {
          type: livePreview.blob.type || 'image/jpeg',
        }),
      ];
    }
    return null;
  }, [livePreview, resolvePageFilename]);

  const handleReset = useCallback(() => {
    destroyPdfDoc();
    revokeAllTrackedUrls();
    setFile(null);
    setPageCount(null);
    setSourceThumbUrl(null);
    setCustomFilename('');
    setLivePreview(null);
    setRenderedCache({});
    setGridThumbs({});
    setExpandedImage(null);
    setErrorMessage(null);
    setLockedFile(null);
    setUnlockError(null);
    setIsPdfPreviewOpen(false);
  }, [destroyPdfDoc, revokeAllTrackedUrls]);

  // Lightbox step navigation (ArrowLeft / ArrowRight + Escape closes Lightbox first)
  const stepLightboxPage = useCallback(
    async (delta: number) => {
      if (!expandedImage || !pageCount || !pdfDocRef.current) return;
      const nextPg = Math.max(1, Math.min(pageCount, expandedImage.pageNum + delta));
      if (nextPg === expandedImage.pageNum) return;
      setActivePage(nextPg);
      const cached = renderedCache[nextPg];
      if (cached && cached.format === format) {
        setExpandedImage(cached);
        return;
      }
      try {
        const rendered = await renderSinglePageToBlob(
          pdfDocRef.current,
          nextPg,
          format,
          scale,
          quality,
          transparentBg
        );
        setRenderedCache((prev) => ({ ...prev, [nextPg]: rendered }));
        setExpandedImage(rendered);
      } catch {
        // ignore
      }
    },
    [expandedImage, pageCount, renderedCache, format, scale, quality, transparentBg, renderSinglePageToBlob]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
        return;
      }

      if (expandedImage) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setExpandedImage(null);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          void stepLightboxPage(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          void stepLightboxPage(1);
        }
        return;
      }

      if (!file) return;
      if (e.key === 'ArrowLeft' && activePage > 1) {
        e.preventDefault();
        setActivePage((p) => Math.max(1, p - 1));
      } else if (e.key === 'ArrowRight' && pageCount && activePage < pageCount) {
        e.preventDefault();
        setActivePage((p) => Math.min(pageCount, p + 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, expandedImage, activePage, pageCount, stepLightboxPage]);

  const useCheckerboard = format !== 'jpg' && transparentBg && viewMode === 'stage';

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!file) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!file) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!file) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFileSelected(f);
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileSelected(f);
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && file && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop PDF to replace
            </span>
          </div>
        </div>
      )}

      {!file ? (
        <ImageDropzoneShell
          title="PDF to Image Converter"
          srSubtitle="Convert PDF pages to high-resolution JPG, PNG, or WebP images locally in your browser."
          ariaLabel="Drop PDF or click to browse"
          dropHeadline="Drop PDF or click to browse"
          accept="application/pdf,.pdf"
          isBusy={isAnalyzing}
          errorMessage={errorMessage}
          isDark={isDark}
          onFilesSelected={(files) => {
            if (files[0]) void handleFileSelected(files[0]);
          }}
        >
          <div className="flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={() => void handleLoadSamplePdf()}
              disabled={isAnalyzing}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isAnalyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Try with a Sample PDF</span>
            </button>
          </div>
        </ImageDropzoneShell>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {/* EXACT SAME WORKBENCH HEADER AS IMAGE TOOLS */}
          <WorkbenchHeader
            title="PDF to Image Converter"
            onReset={handleReset}
            onReplace={() => replaceInputRef.current?.click()}
          />

          {/* EXACT SAME 2-COLUMN ZERO-SCROLL WORKBENCH FRAME AS IMAGE TOOLS */}
          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={`${pageCount || '?'} pages · ${formatBytes(file.size)}${
              livePreview ? ` · Pg ${livePreview.pageNum}: ${livePreview.width}×${livePreview.height}px (${formatBytes(livePreview.size)})` : ''
            }`}
            thumbnailSrc={sourceThumbUrl}
            iconFallback={<FileText className="w-4 h-4" />}
            headerAction={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPdfPreviewOpen(true)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                  title="Open Full PDF Viewer"
                >
                  <Eye className="w-3 h-3" />
                  <span className="hidden sm:inline">Source PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPdfInNewTab(file)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                  title="Open Source PDF Full-Size in New Tab"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span className="hidden sm:inline">New Tab</span>
                </button>
              </div>
            }
            canvasContent={
              viewMode === 'stage' ? (
                <div
                  className="relative w-full h-full flex items-center justify-center p-3"
                  style={
                    useCheckerboard
                      ? {
                          backgroundImage: `linear-gradient(45deg, ${isDark ? '#18181b' : '#f0f0f0'} 25%, transparent 25%), linear-gradient(-45deg, ${isDark ? '#18181b' : '#f0f0f0'} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${isDark ? '#18181b' : '#f0f0f0'} 75%), linear-gradient(-45deg, transparent 75%, ${isDark ? '#18181b' : '#f0f0f0'} 75%)`,
                          backgroundSize: '16px 16px',
                          backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                        }
                      : undefined
                  }
                >
                  {/* Floating Left Format/DPI Chip */}
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-zinc-900/75 text-white backdrop-blur-xs pointer-events-none">
                    {format.toUpperCase()} · {DPI_LABEL[scale]}
                    {format !== 'jpg' && transparentBg ? ' · Alpha' : ''}
                  </span>

                  {/* Expand Zoom Button */}
                  {livePreview && (
                    <button
                      type="button"
                      onClick={() => setExpandedImage(livePreview)}
                      title="Expand Full Preview"
                      className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-zinc-900/75 hover:bg-zinc-900 text-white backdrop-blur-xs cursor-pointer transition-colors"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {livePreview ? (
                    <img
                      src={livePreview.url}
                      alt={`Page ${livePreview.pageNum} preview`}
                      onClick={() => setExpandedImage(livePreview)}
                      draggable={false}
                      className="w-full h-full max-h-full max-w-full object-contain rounded-md shadow-md cursor-zoom-in transition-opacity"
                      style={{ opacity: isPreviewRendering ? 0.72 : 1 }}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-zinc-400">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="text-xs">Rendering preview...</span>
                    </div>
                  )}

                  {/* Batch Export Progress Overlay inside Canvas Stage */}
                  {isExporting && exportProgress && (
                    <div className="absolute inset-0 z-20 bg-zinc-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                      <div className="space-y-1 max-w-xs w-full">
                        <p className="text-xs font-semibold text-white">{exportProgress.stage}</p>
                        <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-red-600 transition-all duration-150"
                            style={{ width: `${exportProgress.percentage}%` }}
                          />
                        </div>
                        <p className="text-[11px] font-mono text-zinc-400">
                          {exportProgress.percentage}% ({exportProgress.current}/{exportProgress.total})
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Visual Thumbnail Page Picker inside the 430px stage */
                <div className="w-full h-full overflow-y-auto p-3">
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                    {Array.from(
                      { length: Math.min(pageCount || 0, thumbLimit) },
                      (_, i) => i + 1
                    ).map((pg) => {
                      const isSelected = parsedTargetPages.includes(pg);
                      const isActive = activePage === pg;
                      return (
                        <div
                          key={pg}
                          className={`group relative rounded-lg border p-1.5 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                            isActive
                              ? 'border-red-500 ring-1 ring-red-500 bg-red-500/5'
                              : isSelected
                                ? isDark
                                  ? 'border-zinc-700 bg-zinc-900'
                                  : 'border-zinc-300 bg-white'
                                : 'opacity-45 border-zinc-200 dark:border-zinc-800 bg-zinc-100/50 dark:bg-zinc-950'
                          }`}
                          onClick={() => {
                            setActivePage(pg);
                            setViewMode('stage');
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePageSelection(pg);
                            }}
                            title={isSelected ? 'Exclude from export' : 'Include in export'}
                            className={`absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-md flex items-center justify-center text-[10px] border cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-red-600 border-red-600 text-white'
                                : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-300 dark:border-zinc-700 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <div className="w-full aspect-[3/4] rounded overflow-hidden bg-white flex items-center justify-center">
                            {gridThumbs[pg] ? (
                              <img
                                src={gridThumbs[pg]}
                                alt={`Page ${pg}`}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[11px] font-mono text-zinc-400">{pg}</span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-zinc-600 dark:text-zinc-300">
                            Pg {pg}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {pageCount && pageCount > thumbLimit && (
                    <div className="pt-3 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setThumbLimit((l) => l + 24)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        Load More Pages ({pageCount - thumbLimit} remaining)
                      </button>
                    </div>
                  )}
                </div>
              )
            }
            footerLeft={
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Stage <-> Visual Grid Mode Toggle */}
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'stage' ? 'grid' : 'stage'))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  {viewMode === 'grid' ? (
                    <>
                      <ImageIcon className="w-3 h-3" />
                      <span>Preview Stage</span>
                    </>
                  ) : (
                    <>
                      <Grid2X2 className="w-3 h-3" />
                      <span>Select Pages ({pageCount || 1})</span>
                    </>
                  )}
                </button>

                {/* Page Navigation Arrows */}
                {pageCount && pageCount > 1 && viewMode === 'stage' && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-1 py-0.5">
                    <button
                      type="button"
                      disabled={activePage <= 1}
                      onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                      className="p-0.5 rounded disabled:opacity-30 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Previous Page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono px-1 text-zinc-700 dark:text-zinc-300">
                      {activePage} / {pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={activePage >= pageCount}
                      onClick={() => setActivePage((p) => Math.min(pageCount, p + 1))}
                      className="p-0.5 rounded disabled:opacity-30 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Next Page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            }
            onCopy={() => void handleCopyActivePage()}
            isCopied={copiedFlag}
            copyDisabled={!livePreview || isExporting}
            onShare={() => void handleShareActivePage()}
            shareDisabled={!livePreview || isExporting}
            footerRightExtra={
              livePreview && (
                <button
                  type="button"
                  onClick={handleDownloadActivePage}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                  }`}
                  title={`Download Page ${livePreview.pageNum}`}
                >
                  <Download className="w-3 h-3" />
                  <span>Pg {livePreview.pageNum}</span>
                </button>
              )
            }
            rightSummaryCard={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums truncate">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Pg {activePage}/{pageCount || 1}
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {livePreview ? formatBytes(livePreview.size) : '...'}
                  </span>
                  {livePreview && (
                    <span className="text-[11px] text-zinc-400">
                      · {livePreview.width}×{livePreview.height}
                    </span>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                  {parsedTargetPages.length} Pg{parsedTargetPages.length === 1 ? '' : 's'}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2.5">
                {/* Header + Clean 2-Tab Switch (Export | Pages) matching Image Tools */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    Customize
                  </span>
                  <div
                    className={`inline-flex p-0.5 rounded-lg text-xs border ${
                      isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTab('export')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'export'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pages')}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'pages'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <span>Pages</span>
                      {rangeMode !== 'all' && <span className="w-1.5 h-1.5 rounded-full bg-red-500" />}
                    </button>
                  </div>
                </div>

                {activeTab === 'export' ? (
                  <div className="space-y-2.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Format Selector */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          Format
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {format === 'jpg'
                            ? 'Universal Photo'
                            : format === 'png'
                              ? 'Lossless Crisp'
                              : 'Compact Web'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['jpg', 'png', 'webp'] as ImageFormat[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setFormat(fmt)}
                            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer uppercase ${
                              format === fmt
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : isDark
                                  ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Resolution / DPI Scale */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          Resolution
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">{DPI_LABEL[scale]}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 3] as ScaleFactor[]).map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => setScale(sc)}
                            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                              scale === sc
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : isDark
                                  ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                            }`}
                          >
                            {sc}x ({sc === 1 ? '72' : sc === 2 ? '150' : '300'})
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quality Slider (JPG / WebP) */}
                    {format !== 'png' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                            Quality
                          </span>
                          <span className="font-mono text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                            {Math.round(quality * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.7}
                          max={1.0}
                          step={0.02}
                          value={quality}
                          aria-label="Image quality slider"
                          onChange={(e) => setQuality(parseFloat(e.target.value))}
                          className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                        />
                      </div>
                    )}

                    {/* Transparent Background Toggle (PNG / WebP) */}
                    {format !== 'jpg' && (
                      <label className="flex items-center justify-between p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 cursor-pointer">
                        <div className="text-xs">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            Transparent Background
                          </span>
                          <p className="text-[10px] text-zinc-500">Removes solid white paper fill</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={transparentBg}
                          onChange={(e) => setTransparentBg(e.target.checked)}
                          className="accent-red-600 w-4 h-4 cursor-pointer"
                        />
                      </label>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Quick Page Filter Pills */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'custom', label: 'Custom' },
                          { id: 'odd', label: 'Odd' },
                          { id: 'even', label: 'Even' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setRangeMode(m.id);
                            if (m.id === 'custom') setViewMode('grid');
                          }}
                          className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            rangeMode === m.id
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {/* Range Text Input */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-zinc-500">Page Range</span>
                        <span className="font-mono text-emerald-500 font-semibold">
                          {parsedTargetPages.length} / {pageCount || 1} selected
                        </span>
                      </div>
                      <input
                        type="text"
                        value={customRangeStr}
                        onChange={(e) => {
                          setRangeMode('custom');
                          setCustomRangeStr(e.target.value);
                        }}
                        placeholder={`e.g. 1-${Math.min(pageCount || 3, 3)}, 5`}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-mono border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                          isDark
                            ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-600'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400'
                        }`}
                      />
                    </div>

                    {/* Compact Clickable Page Toggle Chips */}
                    {pageCount && (
                      <div className="flex items-center gap-1 flex-wrap max-h-[120px] overflow-y-auto pr-0.5">
                        {Array.from({ length: Math.min(pageCount, 36) }, (_, i) => i + 1).map(
                          (pg) => {
                            const selected = parsedTargetPages.includes(pg);
                            return (
                              <button
                                key={pg}
                                type="button"
                                onClick={() => togglePageSelection(pg)}
                                className={`min-w-[28px] h-6 px-1.5 rounded text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-red-600 border-red-600 text-white'
                                    : isDark
                                      ? 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:text-zinc-200'
                                      : 'bg-zinc-50 border-zinc-200 text-zinc-500 hover:text-zinc-900'
                                }`}
                              >
                                {pg}
                              </button>
                            );
                          }
                        )}
                        {pageCount > 36 && (
                          <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className="text-[11px] font-medium text-blue-500 hover:underline px-1 cursor-pointer"
                          >
                            +{pageCount - 36} in Grid…
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            }
            rightActions={
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isExporting || parsedTargetPages.length === 0 || !livePreview}
                  onClick={() => void handlePrimaryExport()}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer bg-[#C84B31] hover:bg-[#b03e26] text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Exporting {exportProgress?.percentage || 0}%...</span>
                    </>
                  ) : parsedTargetPages.length > 1 ? (
                    <>
                      <Archive className="w-4 h-4" />
                      <span>
                        Download ZIP ({parsedTargetPages.length} {format.toUpperCase()})
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>
                        Download {format.toUpperCase()}
                        {livePreview ? ` (${formatBytes(livePreview.size)})` : ''}
                      </span>
                    </>
                  )}
                </button>

                <SendToToolBar
                  currentToolId="pdf-to-jpg"
                  mode="image"
                  targets={['compressor', 'resizer', 'cropper', 'bg-remover']}
                  disabled={!livePreview || isExporting}
                  getFiles={handleGetSendFiles}
                />
              </div>
            }
          />
        </div>
      )}

      {/* Mobile Sticky Action Bar matching Image Tools */}
      {file && (
        <MobileStickyBar
          onDownload={() => void handlePrimaryExport()}
          disabled={isExporting || parsedTargetPages.length === 0 || !livePreview}
          isProcessing={isExporting}
          statsLabel={
            livePreview
              ? `Pg ${livePreview.pageNum}: ${formatBytes(livePreview.size)}`
              : file.name
          }
          statsSubLabel={`${parsedTargetPages.length} pg(s) · ${format.toUpperCase()} ${DPI_LABEL[scale]}`}
          downloadLabel={
            parsedTargetPages.length > 1
              ? `Download ZIP (${parsedTargetPages.length})`
              : `Download ${format.toUpperCase()}`
          }
        />
      )}

      {/* Password-Protected PDF Modal */}
      <LockedPdfModal
        isOpen={Boolean(lockedFile)}
        fileName={lockedFile?.name || ''}
        fileSize={lockedFile?.size}
        isDark={isDark}
        isUnlocking={isUnlocking}
        errorMessage={unlockError}
        description="Yeh PDF password-protected hai. Images convert karne ke liye password daal kar unlock karein."
        onUnlock={handleUnlockPdf}
        onRemove={() => {
          setLockedFile(null);
          setUnlockError(null);
        }}
        onClose={() => {
          setLockedFile(null);
          setUnlockError(null);
        }}
      />

      {/* Built-in Source PDF Preview Modal */}
      <PdfPreviewModal
        isOpen={isPdfPreviewOpen}
        onClose={() => setIsPdfPreviewOpen(false)}
        isDark={isDark}
        title="Source PDF Document Preview"
        file={file}
        fileName={file?.name || 'Document.pdf'}
        fileSize={file?.size || 0}
      />

      {/* Enlarged Lightbox Modal with Prev/Next Navigation */}
      {expandedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setExpandedImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl max-h-[90vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden ${
              isDark
                ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            <div className="p-3.5 sm:p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <FileImage className="w-4 h-4 text-zinc-500 shrink-0" />
                <h3 className="text-sm font-semibold truncate">
                  Page {expandedImage.pageNum} of {pageCount || 1}
                </h3>
                <span className="text-xs text-zinc-500 font-mono">
                  ({expandedImage.width}×{expandedImage.height} · {formatBytes(expandedImage.size)})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {pageCount && pageCount > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={expandedImage.pageNum <= 1}
                      onClick={() => void stepLightboxPage(-1)}
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                      title="Previous Page (←)"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={expandedImage.pageNum >= pageCount}
                      onClick={() => void stepLightboxPage(1)}
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                      title="Next Page (→)"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const fname = resolvePageFilename(expandedImage.pageNum, expandedImage.format);
                    triggerFileDownload(expandedImage.blob, fname);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer bg-[#C84B31] hover:bg-[#b03e26] text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>

                {isShareSupported() && (
                  <button
                    type="button"
                    onClick={() => void handleShareActivePage()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setExpandedImage(null)}
                  className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 overflow-auto flex items-center justify-center bg-zinc-950 max-h-[76vh]">
              <img
                src={expandedImage.url}
                alt={`Page ${expandedImage.pageNum} enlarged`}
                className="max-w-full max-h-[72vh] object-contain rounded"
              />
            </div>

            <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
              <span>
                {expandedImage.format.toUpperCase()} · {DPI_LABEL[scale]}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyActivePage()}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Page Image</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Educational Guide */}
      <PdfToolGuideSection toolId="pdf-to-image" />
    </div>
  );
};
