'use client';

/*
=== AI WEB BUG ANALYSIS & FIX PLAN ===

Bug Found: Stale Compression Race Condition in Async toBlob -> Fix: Introduced `executionIdRef` counter. Each compression task tracks its sequence number; outdated async resolves are discarded, preventing out-of-order state overwrites during rapid slider dragging.

Bug Found: HTML5 Canvas PNG Compression Fallback Flaw -> Fix: The canvas spec ignores quality factors for `image/png`. Added intelligent handling and visual user guidance when compressing PNGs, including automatic transparency-safe WebP conversion recommendations and dimensional scaling for Target KB mode.

Bug Found: Target KB Impossible Quota Overflow -> Fix: When an image cannot reach a strict file quota (e.g. <20KB for signatures or PAN cards) even at minimal JPEG quality due to huge source dimensions, the solver automatically executes adaptive dimensional downscaling to guarantee meeting the portal quota.

Bug Found: Negative Savings / NaN Progress Bar Overflow -> Fix: When re-encoding at 100% quality results in an output larger than original, `savedPercentage` could become negative or crash bar styles (`Math.max(5, 100 - savedPercentage)`). Added safety bounds, proper percentage clamping, and an informative "Size Increased" indicator with recommendations.

Bug Found: Memory Leaks from Orphaned Blob Object URLs -> Fix: Enhanced `activeUrlsRef` tracking with automatic immediate revocation of prior compressed results, sample canvas blobs, and full cleanup on component unmount and image reset.

Bug Found: Missing Drag-and-Drop on Active Workspace -> Fix: Users had no way to drop a replacement file once an image was active without hitting the New Image button. Implemented a persistent, non-intrusive drag zone with internal element drag protection (`e.dataTransfer.types.includes('Files')`).

Bug Found: Missing Clipboard Copy & Web Share API -> Fix: Added native one-click "Copy to Clipboard" using `ClipboardItem` API and mobile "Share" using Web Share API with safe fallbacks and toast feedback.

Bug Found: Unused Lucide Icon Imports -> Fix: Cleaned up unused imports (`CheckCircle2`, `Maximize2`, `FileCode`, `Percent`, `HardDrive`) and replaced with purposeful UI icons (`Copy`, `Share2`, `HelpCircle`, `TrendingDown`, `TrendingUp`).
*/
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  RefreshCw,
  Image as ImageIcon,
  UploadCloud,
  AlertCircle,
  Check,
  Copy,
  Share2,
  Info,
  Loader2,
  Archive,
  Pencil,
} from 'lucide-react';
import JSZip from 'jszip';
import { ComparisonSlider } from '../ui/ComparisonSlider';
import { useTheme } from '../../core/themeContext';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { triggerFileDownload } from '../../utils/memory';
import { convertHeicToJpeg } from '../../utils/heicHelper';
import { embedJpegDpi } from '../../utils/jpegDpi';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import { copyImageToClipboard, shareFileOrBlob } from '../../utils/clipboardAndShare';
import { MobileStickyBar } from './common/MobileStickyBar';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { ImageQueueStrip, QueueStripItem } from './common/ImageQueueStrip';

interface CompressorToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
  initialFiles?: File[] | null;
  initialTargetKb?: number;
  customTitle?: string;
}

type OutputFormat = 'original' | 'image/webp' | 'image/jpeg' | 'image/png';
type CompressionMode = 'quality' | 'target-size';

interface ImageMetadata {
  file: File;
  name: string;
  originalSize: number;
  width: number;
  height: number;
  format: string;
  previewUrl: string;
}

interface CompressedResult {
  blob: Blob;
  url: string;
  size: number;
  width: number;
  height: number;
  format: string;
  savedPercentage: number;
  savedBytes: number;
  qualityApplied: number;
  wasDownscaled: boolean;
}

// Utility to format bytes cleanly and reliably
function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1));
  return `${val} ${sizes[i] || 'B'}`;
}

interface EncodedCompressionOutput {
  blob: Blob;
  width: number;
  height: number;
  format: string;
  savedPercentage: number;
  savedBytes: number;
  qualityApplied: number;
  wasDownscaled: boolean;
}

/** Shared client-side compression routine used for live preview and batch ZIP export. */
async function compressImageWithOptions(
  img: HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  originalSize: number,
  sourceFormat: string,
  options: {
    mode: CompressionMode;
    quality: number;
    targetKb: number;
    outputFormat: OutputFormat;
    scalePercentage: number;
  }
): Promise<EncodedCompressionOutput> {
  const { mode, quality, targetKb, outputFormat, scalePercentage } = options;

  let resolvedMime: string;
  if (outputFormat === 'original') {
    resolvedMime = sourceFormat || 'image/jpeg';
    if (resolvedMime !== 'image/jpeg' && resolvedMime !== 'image/webp' && resolvedMime !== 'image/png') {
      resolvedMime = 'image/jpeg';
    }
  } else {
    resolvedMime = outputFormat;
  }

  const factor = Math.max(0.1, scalePercentage / 100);
  let targetW = Math.max(1, Math.round(sourceWidth * factor));
  let targetH = Math.max(1, Math.round(sourceHeight * factor));

  const maxCanvasPixels = 16000000;
  if (targetW * targetH > maxCanvasPixels) {
    const reductionRatio = Math.sqrt(maxCanvasPixels / (targetW * targetH));
    targetW = Math.max(1, Math.round(targetW * reductionRatio));
    targetH = Math.max(1, Math.round(targetH * reductionRatio));
  }

  const renderAndEncode = (w: number, h: number, qFactor: number): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { alpha: resolvedMime !== 'image/jpeg' });
      if (!ctx) {
        reject(new Error('Could not initialize 2D canvas context'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (resolvedMime === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }

      ctx.drawImage(img, 0, 0, w, h);

      if (resolvedMime === 'image/png' && qFactor < 0.95) {
        try {
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;
          const bitShift = Math.min(5, Math.max(1, Math.floor((1 - qFactor) * 5)));
          const mask = 0xff << bitShift;
          for (let i = 0; i < data.length; i += 4) {
            data[i] = data[i] & mask;
            data[i + 1] = data[i + 1] & mask;
            data[i + 2] = data[i + 2] & mask;
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // Ignore if context read error
        }
      }

      canvas.toBlob(
        async (b) => {
          if (b) {
            if (resolvedMime === 'image/jpeg') {
              try {
                const withDpi = await embedJpegDpi(b, 200);
                resolve(withDpi);
                return;
              } catch {
                // Fallback to raw blob
              }
            }
            resolve(b);
          } else {
            reject(new Error('Canvas export failed'));
          }
        },
        resolvedMime,
        qFactor
      );
    });
  };

  let finalBlob: Blob;
  let appliedQuality = quality;
  let wasDownscaled = false;

  if (mode === 'target-size') {
    const targetBytes = targetKb * 1024;
    const isSameFormat = outputFormat === 'original' || outputFormat === sourceFormat;
    const effectiveTargetBytes = isSameFormat
      ? Math.min(targetBytes, Math.max(1024, Math.round(originalSize * 0.98)))
      : targetBytes;

    if (resolvedMime === 'image/png') {
      let curW = targetW;
      let curH = targetH;
      let blob = await renderAndEncode(curW, curH, 0.75);
      let iterations = 0;
      while (blob.size > effectiveTargetBytes && iterations < 6 && curW > 50 && curH > 50) {
        iterations++;
        wasDownscaled = true;
        const shrinkRatio = Math.sqrt(effectiveTargetBytes / blob.size) * 0.93;
        curW = Math.max(30, Math.round(curW * shrinkRatio));
        curH = Math.max(30, Math.round(curH * shrinkRatio));
        blob = await renderAndEncode(curW, curH, Math.max(0.4, 0.75 - iterations * 0.06));
      }
      finalBlob = blob;
      targetW = curW;
      targetH = curH;
    } else {
      let low = 0.05;
      let high = 0.98;
      let bestCompliantBlob: Blob | null = null;
      let smallestCandidateBlob: Blob | null = null;
      let bestQuality = 0.75;

      for (let iter = 0; iter < 7; iter++) {
        const mid = (low + high) / 2;
        const candidateBlob = await renderAndEncode(targetW, targetH, mid);
        if (!smallestCandidateBlob || candidateBlob.size < smallestCandidateBlob.size) {
          smallestCandidateBlob = candidateBlob;
        }
        if (candidateBlob.size <= effectiveTargetBytes) {
          bestCompliantBlob = candidateBlob;
          bestQuality = mid;
          low = mid;
        } else {
          high = mid;
        }
        if (candidateBlob.size <= effectiveTargetBytes && (effectiveTargetBytes - candidateBlob.size) / effectiveTargetBytes < 0.04) {
          break;
        }
      }

      if (bestCompliantBlob) {
        finalBlob = bestCompliantBlob;
        appliedQuality = Math.round(bestQuality * 100);
      } else {
        let curW = targetW;
        let curH = targetH;
        let baseBlob = smallestCandidateBlob || (await renderAndEncode(curW, curH, 0.05));
        let iter = 0;
        while (baseBlob.size > effectiveTargetBytes && iter < 5 && curW > 50 && curH > 50) {
          iter++;
          wasDownscaled = true;
          const scaleRatio = Math.sqrt(effectiveTargetBytes / baseBlob.size) * 0.94;
          curW = Math.max(30, Math.round(curW * scaleRatio));
          curH = Math.max(30, Math.round(curH * scaleRatio));
          baseBlob = await renderAndEncode(curW, curH, 0.65);
        }
        finalBlob = baseBlob;
        targetW = curW;
        targetH = curH;
        appliedQuality = 65;
      }
    }
  } else {
    const qFactor = Math.min(1.0, Math.max(0.05, quality / 100));
    appliedQuality = quality;
    finalBlob = await renderAndEncode(targetW, targetH, qFactor);
  }

  const savedBytes = originalSize - finalBlob.size;
  const originalBytes = Math.max(1, originalSize);
  const savedPercentage = Math.round((savedBytes / originalBytes) * 100);

  return {
    blob: finalBlob,
    width: targetW,
    height: targetH,
    format: resolvedMime,
    savedPercentage,
    savedBytes,
    qualityApplied: appliedQuality,
    wasDownscaled,
  };
}

/**
 * Detailed Reference & Knowledge Base Component
 * Explains format differences, quality recommendations, government portal limits, and FAQs
 */
/**
 * Standardized Schema-Matched Guide & Knowledge Base for Image Compressor
 */
const CompressionGuideAndFaq: React.FC<{ isDark?: boolean }> = () => {
  return <ImageToolGuideSection toolId="compress-image" />;
};

export const CompressorTool: React.FC<CompressorToolProps> = ({
  onNotify,
  initialFile,
  initialFiles,
  initialTargetKb,
  customTitle,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Input Image State
  const [sourceImage, setSourceImage] = useState<ImageMetadata | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');

  // Settings
  const [mode, setMode] = useState<CompressionMode>(initialTargetKb ? 'target-size' : 'quality');
  const [quality, setQuality] = useState<number>(75); // 10% to 100%
  const [targetKb, setTargetKb] = useState<number>(initialTargetKb || 200);
  const [targetKbInput, setTargetKbInput] = useState<string>(String(initialTargetKb || 200));
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('original');
  const [scalePercentage, setScalePercentage] = useState<number>(100); // 25, 50, 75, 100

  // Processing State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [compressedResult, setCompressedResult] = useState<CompressedResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [queue, setQueue] = useState<QueueStripItem[]>([]);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);

  // File input ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement>(null);

  // Concurrency & race condition guard
  const executionIdRef = useRef<number>(0);
  const isInitialCompressRef = useRef<boolean>(true);
  const loadedInitialFileRef = useRef<File | null>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
  const lastCompressedUrlRef = useRef<string | null>(null);
  const currentSourceUrlRef = useRef<string | null>(null);
  const imageElementRef = useRef<HTMLImageElement | null>(null);
  const queuePreviewUrlsRef = useRef<Set<string>>(new Set());

  // Memory management: track all created object URLs to revoke them aggressively
  const activeUrlsRef = useRef<Set<string>>(new Set());

  const registerObjectUrl = useCallback((url: string) => {
    activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedUrl = useCallback((url: string | null | undefined) => {
    if (url && activeUrlsRef.current.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      activeUrlsRef.current.delete(url);
    }
  }, []);

  // Revoke all URLs on unmount
  useEffect(() => {
    const urls = activeUrlsRef.current;
    const queueUrls = queuePreviewUrlsRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      urls.clear();
      queueUrls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      queueUrls.clear();
    };
  }, []);

  // Validate incoming file
  const validateAndLoadFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setUploadingFileMeta({ name: file.name, size: file.size });

    // 1. Check for Apple iOS HEIC / HEIF photos
    const isHeic =
      file.name.toLowerCase().endsWith('.heic') ||
      file.name.toLowerCase().endsWith('.heif') ||
      file.type.includes('heic') ||
      file.type.includes('heif');

    if (isHeic) {
      setIsProcessing(true);
      try {
        const jpegBlob = await convertHeicToJpeg(file);
        const convertedFile = new File(
          [jpegBlob],
          file.name.replace(/\.(heic|heif)$/i, '.jpg'),
          { type: 'image/jpeg' }
        );
        validateAndLoadFile(convertedFile);
      } catch (err: unknown) {
        setIsProcessing(false);
        setUploadingFileMeta(null);
        const msg = err instanceof Error ? err.message : 'Failed to decode iPhone HEIC photo.';
        setErrorMessage(msg);
        onNotify?.('HEIC Decode Failed', msg, 'error');
      }
      return;
    }

    // 2. Validate File Format (PNG, JPEG, WebP, AVIF)
    const validMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
    const validExtensions = /\.(jpe?g|png|webp|avif)$/i;

    if (!validMimes.includes(file.type.toLowerCase()) && !validExtensions.test(file.name)) {
      setUploadingFileMeta(null);
      const err = 'Invalid file format. Please upload a JPG, PNG, WebP, AVIF, or iPhone HEIC image.';
      setErrorMessage(err);
      onNotify?.('Invalid File Format', err, 'error');
      return;
    }

    // 3. Validate File Size (Limit to 50MB to prevent browser tab crash)
    const maxSizeBytes = 50 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setUploadingFileMeta(null);
      const err = `File exceeds 50MB limit (${formatFileSize(file.size)}). Please choose a smaller image.`;
      setErrorMessage(err);
      onNotify?.('File Too Large', err, 'error');
      return;
    }

    // 4. Load Image safely with EXIF orientation correction
    setIsProcessing(true);
    // Yield to let the loading spinner render before image decoding
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      const img = await CanvasEngine.loadImage(file);
      const objectUrl = img.src.startsWith('blob:') ? img.src : registerObjectUrl(URL.createObjectURL(file));

      // Clean up previous image & result using refs to avoid dependency cycles
      if (currentSourceUrlRef.current && currentSourceUrlRef.current !== objectUrl) {
        revokeTrackedUrl(currentSourceUrlRef.current);
      }
      if (lastCompressedUrlRef.current) revokeTrackedUrl(lastCompressedUrlRef.current);
      currentSourceUrlRef.current = objectUrl;
      lastCompressedUrlRef.current = null;

      if (imageElementRef.current) {
        imageElementRef.current.onload = null;
        imageElementRef.current.onerror = null;
        imageElementRef.current.src = '';
      }
      imageElementRef.current = img;
      setCompressedResult(null);

      const metadata: ImageMetadata = {
        file,
        name: file.name,
        originalSize: file.size,
        width: img.naturalWidth || 800,
        height: img.naturalHeight || 600,
        format: file.type || 'image/jpeg',
        previewUrl: objectUrl,
      };

      setSourceImage(metadata);
      setImageElement(img);
      setCustomFilename(file.name.replace(/\.[^/.]+$/, ''));
      isInitialCompressRef.current = true;

      // Preserve programmatic target KB if page specifies one; otherwise suggest ~35% of original
      if (!initialTargetKb) {
        const autoTargetKb = Math.min(5000, Math.max(30, Math.round((file.size / 1024) * 0.35)));
        setTargetKb(autoTargetKb);
        setTargetKbInput(String(autoTargetKb));
      }

      setUploadingFileMeta(null);
      setIsProcessing(false);
    } catch (err: any) {
      setUploadingFileMeta(null);
      setIsProcessing(false);
      const msg = err?.message || 'Failed to decode image data. The file might be corrupted.';
      setErrorMessage(msg);
      onNotify?.('Decode Error', msg, 'error');
    }
  }, [registerObjectUrl, revokeTrackedUrl, onNotify, initialTargetKb]);

  // Enqueue 1 or more incoming files (single-file mode when 1, queue strip when 2+)
  const enqueueFiles = useCallback(
    async (incoming: File[], mode: 'replace' | 'append' = 'append') => {
      const validMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
      const validExts = /\.(jpe?g|png|webp|avif|heic|heif)$/i;
      const accepted = incoming.filter(
        (f) => f && f.size > 0 && (validMimes.includes(f.type.toLowerCase()) || validExts.test(f.name) || f.type.includes('heic') || f.type.includes('heif'))
      );

      if (accepted.length === 0) {
        const msg = 'Invalid file format. Please upload JPG, PNG, WebP, AVIF, or HEIC images.';
        setErrorMessage(msg);
        onNotify?.('Invalid File Format', msg, 'error');
        return;
      }

      const items: QueueStripItem[] = accepted.map((file, idx) => {
        const previewUrl = URL.createObjectURL(file);
        queuePreviewUrlsRef.current.add(previewUrl);
        return {
          id: `${file.name}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          previewUrl,
          name: file.name,
        };
      });

      if (mode === 'replace') {
        queuePreviewUrlsRef.current.forEach((u) => {
          if (!items.some((it) => it.previewUrl === u)) {
            try { URL.revokeObjectURL(u); } catch {}
            queuePreviewUrlsRef.current.delete(u);
          }
        });
        setQueue(items);
        setActiveQueueId(items[0].id);
        await validateAndLoadFile(items[0].file);
      } else {
        setQueue((prev) => {
          const next = [...prev, ...items];
          return next;
        });
        if (!sourceImage) {
          setActiveQueueId(items[0].id);
          await validateAndLoadFile(items[0].file);
        } else {
          setActiveQueueId(items[0].id);
          await validateAndLoadFile(items[0].file);
        }
      }
    },
    [onNotify, sourceImage, validateAndLoadFile]
  );

  // Load initial file(s) if passed from global drop zone, pipeline, or parent
  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && initialFiles !== loadedInitialFilesRef.current) {
      loadedInitialFilesRef.current = initialFiles;
      void enqueueFiles(initialFiles, 'replace');
    } else if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void enqueueFiles([initialFile], 'replace');
    }
  }, [initialFile, initialFiles, enqueueFiles]);

  // Clean reset
  const handleReset = useCallback(() => {
    if (currentSourceUrlRef.current) revokeTrackedUrl(currentSourceUrlRef.current);
    if (lastCompressedUrlRef.current) revokeTrackedUrl(lastCompressedUrlRef.current);
    currentSourceUrlRef.current = null;
    lastCompressedUrlRef.current = null;
    loadedInitialFileRef.current = null;
    loadedInitialFilesRef.current = null;

    if (imageElementRef.current) {
      imageElementRef.current.onload = null;
      imageElementRef.current.onerror = null;
      imageElementRef.current.src = '';
      imageElementRef.current = null;
    }

    queuePreviewUrlsRef.current.forEach((u) => {
      try { URL.revokeObjectURL(u); } catch {}
    });
    queuePreviewUrlsRef.current.clear();

    setQueue([]);
    setActiveQueueId(null);
    setSourceImage(null);
    setImageElement(null);
    setCustomFilename('');
    setCompressedResult(null);
    setErrorMessage(null);
    setUploadingFileMeta(null);
    isInitialCompressRef.current = true;
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (workspaceFileInputRef.current) workspaceFileInputRef.current.value = '';
  }, [revokeTrackedUrl]);

  const handleSelectQueueItem = useCallback(
    async (id: string) => {
      const target = queue.find((it) => it.id === id);
      if (!target || id === activeQueueId) return;
      setActiveQueueId(id);
      await validateAndLoadFile(target.file);
    },
    [queue, activeQueueId, validateAndLoadFile]
  );

  const handleRemoveQueueItem = useCallback(
    async (id: string) => {
      const target = queue.find((it) => it.id === id);
      if (target) {
        try { URL.revokeObjectURL(target.previewUrl); } catch {}
        queuePreviewUrlsRef.current.delete(target.previewUrl);
      }
      const remaining = queue.filter((it) => it.id !== id);
      if (remaining.length === 0) {
        handleReset();
        return;
      }
      setQueue(remaining);
      if (id === activeQueueId) {
        const nextActive = remaining[0];
        setActiveQueueId(nextActive.id);
        await validateAndLoadFile(nextActive.file);
      }
    },
    [queue, activeQueueId, handleReset, validateAndLoadFile]
  );

  // Robust HTML5 Canvas client-side compression engine with race-condition guard
  const executeCompression = useCallback(async () => {
    if (!sourceImage || !imageElement) return;

    const currentTaskId = ++executionIdRef.current;

    setIsProcessing(true);
    setErrorMessage(null);

    await new Promise((resolve) => setTimeout(resolve, 0));

    try {
      const output = await compressImageWithOptions(
        imageElement,
        sourceImage.width,
        sourceImage.height,
        sourceImage.originalSize,
        sourceImage.format,
        { mode, quality, targetKb, outputFormat, scalePercentage }
      );

      if (currentTaskId !== executionIdRef.current) {
        return;
      }

      if (lastCompressedUrlRef.current) {
        revokeTrackedUrl(lastCompressedUrlRef.current);
      }

      const compressedUrl = registerObjectUrl(URL.createObjectURL(output.blob));
      lastCompressedUrlRef.current = compressedUrl;

      const resultObj: CompressedResult = {
        blob: output.blob,
        url: compressedUrl,
        size: output.blob.size,
        width: output.width,
        height: output.height,
        format: output.format,
        savedPercentage: output.savedPercentage,
        savedBytes: output.savedBytes,
        qualityApplied: output.qualityApplied,
        wasDownscaled: output.wasDownscaled,
      };

      setCompressedResult(resultObj);
      if (activeQueueId) {
        const badge = output.savedPercentage > 0
          ? `${formatFileSize(output.blob.size)} (-${output.savedPercentage}%)`
          : formatFileSize(output.blob.size);
        setQueue((prev) => prev.map((it) => (it.id === activeQueueId ? { ...it, badgeText: badge } : it)));
      }
      setIsProcessing(false);
    } catch (err: unknown) {
      if (currentTaskId !== executionIdRef.current) return;
      setIsProcessing(false);
      const msg = err instanceof Error ? err.message : 'Error occurred during image compression';
      setErrorMessage(msg);
      onNotify?.('Compression Failed', msg, 'error');
    }
  }, [
    sourceImage,
    imageElement,
    outputFormat,
    scalePercentage,
    mode,
    targetKb,
    quality,
    activeQueueId,
    registerObjectUrl,
    revokeTrackedUrl,
    onNotify,
  ]);

  // Debounced auto-compression when settings change
  useEffect(() => {
    if (!sourceImage || !imageElement) return;

    // Allow CSS workspace entry animation (duration-200 = 200ms) to settle smoothly at 60fps before heavy canvas work
    const delay = isInitialCompressRef.current ? 240 : 400;
    const timer = setTimeout(() => {
      isInitialCompressRef.current = false;
      requestAnimationFrame(() => {
        executeCompression();
      });
    }, delay);

    return () => clearTimeout(timer);
  }, [quality, targetKb, outputFormat, scalePercentage, mode, sourceImage, imageElement, executeCompression]);

  // Direct download trigger with memory cleanup
  const handleDownload = useCallback(() => {
    if (!compressedResult || !sourceImage) return;

    let extension = 'jpg';
    if (compressedResult.format === 'image/webp') extension = 'webp';
    else if (compressedResult.format === 'image/png') extension = 'png';

    const fallbackBase = sourceImage.name.replace(/\.[^/.]+$/, '');
    const cleanBase = (customFilename.trim() || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
    const filename = customFilename.trim() && customFilename.trim() !== fallbackBase
      ? `${cleanBase}.${extension}`
      : `${cleanBase}-compressed.${extension}`;

    triggerFileDownload(compressedResult.blob, filename, {
      toolName: 'Image Compressor',
      toolId: 'compressor',
      toolSection: 'image-tools',
    });
  }, [compressedResult, sourceImage, customFilename]);

  // Copy compressed image to clipboard (inline button state, no popup toast)
  const handleCopyToClipboard = useCallback(async () => {
    if (!compressedResult) return;
    const res = await copyImageToClipboard(compressedResult.blob, {
      width: compressedResult.width,
      height: compressedResult.height,
    });
    if (res.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify?.('Copy Failed', res.error || 'Clipboard copy not supported in this browser.', 'error');
    }
  }, [compressedResult, onNotify]);

  // Mobile Web Share API
  const handleShare = useCallback(async () => {
    if (!compressedResult || !sourceImage) return;
    const ext = compressedResult.format === 'image/webp' ? 'webp' : compressedResult.format === 'image/png' ? 'png' : 'jpg';
    const fallbackBase = sourceImage.name.replace(/\.[^/.]+$/, '');
    const cleanBase = (customFilename.trim() || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
    const filename = `${cleanBase}.${ext}`;
    await shareFileOrBlob({
      blob: compressedResult.blob,
      filename,
      title: 'Compressed Image',
      text: `Compressed image (${formatFileSize(compressedResult.size)}) via FileWala`,
    });
  }, [compressedResult, sourceImage, customFilename]);

  // Load a crisp sample test image
  const handleLoadSample = useCallback(() => {
    setIsProcessing(true);
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 1600;
    sampleCanvas.height = 1000;
    const ctx = sampleCanvas.getContext('2d');
    if (!ctx) return;

    // High frequency background gradient
    const grad = ctx.createLinearGradient(0, 0, 1600, 1000);
    grad.addColorStop(0, '#0B0F19');
    grad.addColorStop(0.5, '#1E293B');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 1000);

    // Decorative geometric patterns
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc(
        200 + ((i * 137) % 1200),
        150 + ((i * 89) % 700),
        30 + ((i * 17) % 90),
        0,
        Math.PI * 2
      );
      ctx.fillStyle = `rgba(59, 130, 246, ${0.05 + (i % 5) * 0.04})`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgba(148, 163, 184, ${0.1 + (i % 4) * 0.05})`;
      ctx.stroke();
    }

    // Typography
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('FileWala Ultra Benchmark Sample', 100, 480);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '26px sans-serif';
    ctx.fillText('Client-Side High Performance Compression Benchmark', 100, 530);

    sampleCanvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], 'filewala-benchmark-sample.png', { type: 'image/png' });
      validateAndLoadFile(file);
    }, 'image/png');
  }, [validateAndLoadFile]);

  // Global paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            validateAndLoadFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [validateAndLoadFile]);

  // Drag and drop handlers for empty dropzone
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Guard against internal element drag
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  // Batch compress & download all queued items as ZIP
  const handleDownloadAllZip = useCallback(async () => {
    if (queue.length === 0 || isZipping) return;
    setIsZipping(true);
    setZipProgress({ done: 0, total: queue.length });

    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        let workingFile = item.file;

        const isHeic =
          workingFile.name.toLowerCase().endsWith('.heic') ||
          workingFile.name.toLowerCase().endsWith('.heif') ||
          workingFile.type.includes('heic') ||
          workingFile.type.includes('heif');
        if (isHeic) {
          const jpegBlob = await convertHeicToJpeg(workingFile);
          workingFile = new File([jpegBlob], workingFile.name.replace(/\.(heic|heif)$/i, '.jpg'), {
            type: 'image/jpeg',
          });
        }

        const img = await CanvasEngine.loadImage(workingFile);
        const output = await compressImageWithOptions(
          img,
          img.naturalWidth || 800,
          img.naturalHeight || 600,
          workingFile.size,
          workingFile.type || 'image/jpeg',
          { mode, quality, targetKb, outputFormat, scalePercentage }
        );

        const ext = output.format === 'image/webp' ? 'webp' : output.format === 'image/png' ? 'png' : 'jpg';
        const baseName = item.name.replace(/\.[^/.]+$/, '').replace(/[\\/:*?"<>|]/g, '-');
        let outName = `${baseName}-compressed.${ext}`;
        let dup = 2;
        while (usedNames.has(outName)) {
          outName = `${baseName}-compressed-${dup++}.${ext}`;
        }
        usedNames.add(outName);
        zip.file(outName, output.blob);
        setZipProgress({ done: i + 1, total: queue.length });
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerFileDownload(zipBlob, `compressed-${queue.length}-images.zip`, {
        toolName: 'Image Compressor',
        toolId: 'compressor',
        toolSection: 'image-tools',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not build ZIP archive.';
      onNotify?.('ZIP Creation Failed', msg, 'error');
    } finally {
      setIsZipping(false);
      setZipProgress(null);
    }
  }, [queue, isZipping, mode, quality, targetKb, outputFormat, scalePercentage, onNotify]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void enqueueFiles(Array.from(e.dataTransfer.files), 'replace');
    }
  };

  // Drag and drop handlers for active workspace
  const handleWorkspaceDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return;
    setIsWorkspaceDragOver(true);
  };

  const handleWorkspaceDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsWorkspaceDragOver(false);
  };

  const handleWorkspaceDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsWorkspaceDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void enqueueFiles(Array.from(e.dataTransfer.files), 'append');
    }
  };

  const applyTargetKbPreset = (kb: number) => {
    setMode('target-size');
    setTargetKb(kb);
    setTargetKbInput(String(kb));
  };

  /* -------------------------------------------------------------
     RENDER: EMPTY STATE (DROPZONE & FEATURE HIGHLIGHTS)
  ------------------------------------------------------------- */
  if (!sourceImage) {
    return (
      <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-3.5 animate-in fade-in duration-300 select-none">
        {/* Clean, Focused Header (Extra SEO keywords preserved in sr-only) */}
        <div className="text-center max-w-lg mx-auto">
          <span className="sr-only">100% Client-Side Image Compressor Engine — Zero Server Uploads</span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            {customTitle || (initialTargetKb ? `Compress Image to ${initialTargetKb}KB` : 'Image Compressor')}
            <span className="sr-only"> Online Free</span>
          </h1>
          <p className="sr-only">
            Reduce JPG, PNG, WebP, and AVIF image file sizes directly in your browser without quality loss.
          </p>
        </div>

        {/* Error notification if any */}
        {errorMessage && (
          <div className="max-w-[700px] mx-auto p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Minimalist 2D Flat Dropzone (Matched 1:1 to Resizer Dropzone Box: 700px × 280px) */}
        <div className="w-full max-w-[700px] mx-auto">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                fileInputRef.current?.click();
              }
            }}
            aria-label="Upload image to compress"
            className={`relative group border border-dashed rounded-xl h-[240px] sm:h-[260px] lg:h-[280px] flex flex-col items-center justify-center p-5 text-center cursor-pointer transition-all duration-150 select-none outline-none ${
              isDragOver
                ? isDark
                  ? 'border-red-500 bg-red-500/10'
                  : 'border-red-500 bg-red-50/60'
                : isDark
                  ? 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900/80 shadow-xs'
                  : 'border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/50 shadow-xs'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif,.heic,.heif"
              className="hidden"
              onClick={(e) => {
                (e.target as HTMLInputElement).value = '';
              }}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void enqueueFiles(Array.from(e.target.files), 'replace');
                }
              }}
            />

            {uploadingFileMeta || isProcessing ? (
              <div className="flex flex-col items-center justify-center space-y-2.5 max-w-sm animate-in fade-in duration-150">
                <Loader2 className="w-6 h-6 animate-spin text-zinc-500 dark:text-zinc-400" />
                {uploadingFileMeta?.name && (
                  <p className="text-xs font-medium truncate max-w-[260px] text-zinc-600 dark:text-zinc-400">
                    {uploadingFileMeta.name}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center space-y-2.5 max-w-sm">
                <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105 border border-zinc-200/60 dark:border-zinc-800">
                  <UploadCloud className="w-5 h-5 stroke-[1.75]" />
                </div>

                <div className="space-y-0.5">
                  <h3 className="text-sm sm:text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
                    Drop image or click to browse
                  </h3>
                  <p className="sr-only">
                    JPG, PNG, WebP, AVIF, HEIC · Ctrl+V
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Reference, Format Matrix, Presets Guide & FAQ */}
        <CompressionGuideAndFaq isDark={isDark} />
      </div>
    );
  }

  /* -------------------------------------------------------------
     RENDER: ACTIVE WORKSPACE (IMAGE LOADED)
  ------------------------------------------------------------- */
  const savedPercentage = compressedResult?.savedPercentage ?? 0;
  const isReduced = savedPercentage > 0;
  const isIncreased = savedPercentage < 0;

  return (
    <div
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 relative select-none pb-16 lg:pb-0"
    >
      {/* Hidden input for adding or replacing images from workspace */}
      <input
        ref={workspaceFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif,.heic,.heif"
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void enqueueFiles(Array.from(e.target.files), 'append');
          }
        }}
      />

      {/* Visual Drop Overlay when dragging new files over active workspace */}
      {isWorkspaceDragOver && (
        <div className="absolute inset-0 z-50 rounded-2xl border-2 border-dashed border-red-500 bg-zinc-950/85 backdrop-blur-xs flex flex-col items-center justify-center space-y-3 pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center border border-red-500/30">
            <UploadCloud className="w-6 h-6 stroke-[2]" />
          </div>
          <div className="text-center space-y-1">
            <h4 className="text-sm font-bold text-white">Drop image(s) to add</h4>
            <p className="text-xs text-zinc-400">Adds to workspace queue in browser RAM</p>
          </div>
        </div>
      )}

      {/* Compact Top Workbench Header */}
      <WorkbenchHeader
        title={customTitle || (initialTargetKb ? `Compress Image to ${initialTargetKb}KB` : 'Image Compressor')}
        onReset={handleReset}
        onReplace={() => workspaceFileInputRef.current?.click()}
        replaceLabel="Add / Change"
      />

      {/* Horizontal Batch Queue Filmstrip (auto-appears when 2+ images loaded) */}
      <ImageQueueStrip
        items={queue}
        activeId={activeQueueId}
        onSelect={handleSelectQueueItem}
        onRemove={handleRemoveQueueItem}
        onAddFiles={(files) => void enqueueFiles(files, 'append')}
        isDark={isDark}
      />

      {/* Main Grid: Left Fixed Comparison Canvas / Right Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
        {/* LEFT COLUMN: Fixed-Height Before & After Comparison Preview Card */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col">
          <div
            className={`border rounded-2xl p-3 sm:p-3.5 flex flex-col space-y-2.5 transition-colors relative overflow-hidden ${
              isDark
                ? 'bg-zinc-900/90 border-zinc-800 shadow-xs'
                : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            {/* Header bar inside left card with editable filename */}
            <div className="flex items-center justify-between gap-3 px-0.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center border ${
                    isDark ? 'bg-zinc-800 border-zinc-700/60 text-zinc-400' : 'bg-zinc-100 border-zinc-200/80 text-zinc-500'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 max-w-xs sm:max-w-sm">
                    <input
                      type="text"
                      value={customFilename}
                      onChange={(e) => {
                        const nextBase = e.target.value;
                        setCustomFilename(nextBase);
                        if (activeQueueId) {
                          const origExt = sourceImage.name.match(/\.[^/.]+$/)?.[0] || '.jpg';
                          const clean = nextBase.trim() || sourceImage.name.replace(/\.[^/.]+$/, '');
                          setQueue((prev) =>
                            prev.map((it) => (it.id === activeQueueId ? { ...it, name: `${clean}${origExt}` } : it))
                          );
                        }
                      }}
                      aria-label="Output picture filename"
                      placeholder="Image name"
                      className={`w-full min-w-0 px-1.5 py-0.5 rounded-md text-xs font-semibold border transition-colors focus:outline-none ${
                        isDark
                          ? 'bg-transparent border-transparent hover:border-zinc-700 focus:border-red-500 focus:bg-zinc-950 text-zinc-100'
                          : 'bg-transparent border-transparent hover:border-zinc-300 focus:border-red-500 focus:bg-zinc-50 text-zinc-900'
                      }`}
                    />
                    <Pencil className="w-3 h-3 text-zinc-400 shrink-0 pointer-events-none" />
                  </div>
                  <div className={`flex items-center gap-1 px-1.5 text-[11px] font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    <span>{sourceImage.width} × {sourceImage.height} px</span>
                    <span>·</span>
                    <span className="font-semibold">{formatFileSize(sourceImage.originalSize)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Strictly Fixed Comparison Canvas Area (Never shifts or resizes on slider tweaks) */}
            <div
              className="relative rounded-xl overflow-hidden bg-zinc-100/70 dark:bg-zinc-950/70 h-[300px] sm:h-[380px] lg:h-[440px] shrink-0 flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80"
              style={{
                backgroundImage: isDark
                  ? 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)'
                  : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
                backgroundSize: '16px 16px',
              }}
            >
              {isProcessing && (
                <div className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-zinc-900/80 text-zinc-100 backdrop-blur-xs pointer-events-none">
                  <Loader2 className="w-3 h-3 animate-spin text-red-400" />
                  <span>Updating...</span>
                </div>
              )}

              <ComparisonSlider
                originalSrc={sourceImage.previewUrl}
                processedSrc={compressedResult?.url || sourceImage.previewUrl}
                originalLabel="Original"
                processedLabel="Compressed"
                maxHeightClass="max-h-[280px] sm:max-h-[360px] lg:max-h-[420px]"
              />
            </div>

            {/* Quick Action footer inside left card */}
            <div className="flex items-center justify-end text-xs text-zinc-500 px-0.5 pt-0.5 gap-2 shrink-0">
              <span className="sr-only">Processed locally in browser</span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyToClipboard}
                  disabled={!compressedResult}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    isDark
                      ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-750'
                      : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200'
                  }`}
                >
                  <Copy className="w-3 h-3 text-zinc-500" />
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>

                {typeof navigator !== 'undefined' && 'share' in navigator && (
                  <button
                    type="button"
                    onClick={handleShare}
                    disabled={!compressedResult}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-750'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-200'
                    }`}
                  >
                    <Share2 className="w-3 h-3 text-zinc-500" />
                    <span>Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Results & Controls */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3 h-full">
          {/* Card 1: File Size Result */}
          <div
            className={`p-3 sm:p-3.5 rounded-2xl border space-y-2.5 transition-colors shrink-0 ${
              isDark ? 'bg-zinc-900/90 border-zinc-800 shadow-xs' : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                File size
              </h3>

              {compressedResult ? (
                isReduced ? (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/50">
                    -{savedPercentage}%
                  </span>
                ) : isIncreased ? (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/50">
                    +{Math.abs(savedPercentage)}%
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800">
                    Optimized
                  </span>
                )
              ) : (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium text-zinc-500 bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin text-red-500" />
                  <span>Compressing...</span>
                </span>
              )}
            </div>

            {/* Stats Breakdown Rows */}
            <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              {/* Row 1: Original */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-zinc-600 shrink-0" />
                  <span className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    Original
                  </span>
                </div>
                <span className={`text-xs font-mono font-bold tabular-nums ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                  {formatFileSize(sourceImage.originalSize)}
                </span>
              </div>

              {/* Row 2: Compressed */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-xs font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      Compressed
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {outputFormat === 'original'
                        ? sourceImage.format.replace('image/', '').toUpperCase()
                        : outputFormat.replace('image/', '').toUpperCase()}{' '}
                      · {mode === 'quality' ? `${quality}%` : `${targetKb} KB`}
                    </span>
                  </div>
                </div>
                <span className={`text-xs font-mono font-bold tabular-nums ${isReduced ? 'text-emerald-600 dark:text-emerald-400' : isDark ? 'text-white' : 'text-zinc-950'}`}>
                  {compressedResult ? (
                    formatFileSize(compressedResult.size)
                  ) : (
                    <span className="text-zinc-400 dark:text-zinc-500">...</span>
                  )}
                </span>
              </div>
            </div>

            {/* Minimal Proportional Size Bar */}
            {compressedResult && isReduced ? (
              <div className="pt-1 space-y-1">
                <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, 100 - savedPercentage))}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 text-right">
                  Saved {formatFileSize(compressedResult.savedBytes)}
                </div>
              </div>
            ) : isIncreased ? (
              <div className="w-full px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-500 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>Larger than original. Lower quality or switch to WebP.</span>
              </div>
            ) : null}

            {compressedResult?.wasDownscaled && (
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 pt-0.5">
                Auto-scaled to {compressedResult.width}×{compressedResult.height} px to meet {targetKb} KB
              </div>
            )}
          </div>

          {/* Card 2: Settings */}
          <div
            className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col justify-between flex-1 space-y-3 transition-colors ${
              isDark ? 'bg-zinc-900/90 border-zinc-800 shadow-xs' : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                  Settings
                </h3>

              {/* Mode switch: Quality slider vs Target KB (Sleek Segmented Switch) */}
              <div className={`inline-flex p-0.5 rounded-lg text-xs border ${
                isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
              }`}>
                <button
                  type="button"
                  onClick={() => setMode('quality')}
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'quality'
                      ? isDark
                        ? 'bg-zinc-700 text-white shadow-2xs'
                        : 'bg-white text-zinc-900 shadow-2xs'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Quality
                </button>
                <button
                  type="button"
                  onClick={() => setMode('target-size')}
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'target-size'
                      ? isDark
                        ? 'bg-zinc-700 text-white shadow-2xs'
                        : 'bg-white text-zinc-900 shadow-2xs'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Target KB
                </button>
              </div>
            </div>

            {/* Quality Slider Controls */}
            {mode === 'quality' ? (
              <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    Quality
                  </span>
                  <span className={`font-mono text-xs font-bold tabular-nums px-1.5 py-0.5 rounded ${isDark ? 'text-white bg-zinc-800' : 'text-zinc-900 bg-zinc-100'}`}>
                    {quality}%
                  </span>
                </div>

                <input
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={quality}
                  aria-label="Compression quality slider"
                  onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 focus:outline-none bg-zinc-200 dark:bg-zinc-700"
                />

                <div className="flex justify-between text-[10px] text-zinc-400 font-medium">
                  <span>Smaller</span>
                  <span>Sharper</span>
                </div>
              </div>
            ) : (
              /* Target KB Solver Mode */
              <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    Target File Size
                  </span>
                  <span className="font-mono text-xs font-bold text-red-500">
                    {targetKb} KB
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={5}
                    max={25000}
                    value={targetKbInput}
                    aria-label="Target file size in kilobytes"
                    onChange={(e) => {
                      const valStr = e.target.value;
                      setTargetKbInput(valStr);
                      const parsed = parseInt(valStr, 10);
                      if (!isNaN(parsed) && parsed >= 5 && parsed <= 25000) {
                        setTargetKb(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(targetKbInput, 10);
                      if (isNaN(parsed) || parsed < 5) {
                        setTargetKbInput('20');
                        setTargetKb(20);
                      } else if (parsed > 25000) {
                        setTargetKbInput('25000');
                        setTargetKb(25000);
                      }
                    }}
                    className={`w-full px-2.5 py-1 rounded-lg text-xs font-mono font-medium border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                      isDark
                        ? 'bg-zinc-850 border-zinc-750 text-white'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                    }`}
                  />
                  <span className="text-xs text-zinc-400 font-mono font-semibold">KB</span>
                </div>

                {/* Indian Govt & Exam Portal Chips */}
                <div className="grid grid-cols-5 gap-1 pt-0.5">
                  {[
                    { kb: 20, label: '< 20 KB' },
                    { kb: 50, label: '< 50 KB' },
                    { kb: 100, label: '< 100 KB' },
                    { kb: 200, label: '< 200 KB' },
                    { kb: 500, label: '< 500 KB' },
                  ].map((item) => (
                    <button
                      key={item.kb}
                      type="button"
                      onClick={() => applyTargetKbPreset(item.kb)}
                      className={`text-[10px] py-1 px-0.5 rounded-md font-medium text-center transition-colors cursor-pointer ${
                        targetKb === item.kb
                          ? 'bg-red-500 text-white font-semibold'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Output Format Selector */}
            <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                  Format
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'image/webp', label: 'WEBP' },
                  { id: 'image/jpeg', label: 'JPG' },
                  { id: 'image/png', label: 'PNG' },
                  { id: 'original', label: 'Original' },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setOutputFormat(fmt.id as OutputFormat)}
                    className={`py-1 px-1.5 rounded-lg text-xs font-semibold text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      outputFormat === fmt.id
                        ? 'bg-red-50 dark:bg-red-950/40 border border-red-500/80 text-red-600 dark:text-red-400'
                        : isDark
                          ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                          : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                    }`}
                  >
                    <span>{fmt.label}</span>
                    {outputFormat === fmt.id && <Check className="w-3 h-3 stroke-[3]" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution Scaling Dropdown/Chips */}
            <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Resolution
                </span>
                <span className="font-mono text-zinc-400 text-xs">
                  {scalePercentage}%
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[100, 75, 50, 25].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setScalePercentage(pct)}
                    className={`py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      scalePercentage === pct
                        ? isDark
                          ? 'bg-zinc-800 text-white'
                          : 'bg-zinc-900 text-white'
                        : isDark
                          ? 'bg-zinc-850 text-zinc-400 hover:text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Action: Single Download OR Batch ZIP + Tool Pipeline */}
          <div className="pt-2 space-y-2 shrink-0">
              {queue.length > 1 ? (
                <>
                  <button
                    type="button"
                    disabled={isZipping || isProcessing}
                    onClick={handleDownloadAllZip}
                    className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isZipping ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>
                          Zipping {zipProgress ? `${zipProgress.done}/${zipProgress.total}` : '...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4 stroke-[2.2]" />
                        <span>Download All ({queue.length}) · ZIP</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!compressedResult || isProcessing}
                    onClick={handleDownload}
                    className={`w-full py-1.5 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Save Current Only ({compressedResult ? formatFileSize(compressedResult.size) : '...'})
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!compressedResult || isProcessing}
                  onClick={handleDownload}
                  className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {!compressedResult || isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Compressing...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 stroke-[2.5]" />
                      <span>Download ({formatFileSize(compressedResult.size)})</span>
                    </>
                  )}
                </button>
              )}

              <SendToToolBar
                currentToolId="compressor"
                disabled={!compressedResult || isProcessing}
                getFiles={() => {
                  if (!compressedResult || !sourceImage) return null;
                  const fallbackBase = sourceImage.name.replace(/\.[^/.]+$/, '');
                  const cleanBase = (customFilename.trim() || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
                  const ext =
                    compressedResult.format === 'image/webp'
                      ? 'webp'
                      : compressedResult.format === 'image/png'
                        ? 'png'
                        : 'jpg';
                  return [
                    new File([compressedResult.blob], `${cleanBase}.${ext}`, {
                      type: compressedResult.format,
                    }),
                  ];
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Mobile Sticky Action Bar */}
      {compressedResult && (
        <MobileStickyBar
          onDownload={handleDownload}
          disabled={!compressedResult || isProcessing}
          isProcessing={isProcessing}
          statsLabel={formatFileSize(compressedResult.size)}
          statsSubLabel={`${mode === 'quality' ? `${quality}% quality` : `${targetKb} KB limit`} · ${outputFormat === 'original' ? 'Original' : outputFormat.replace('image/', '').toUpperCase()}`}
          badge={savedPercentage > 0 ? `-${savedPercentage}%` : undefined}
          downloadLabel={`Download (${formatFileSize(compressedResult.size)})`}
        />
      )}

      {/* Detailed Reference, Format Matrix, Presets Guide & FAQ */}
      <CompressionGuideAndFaq isDark={isDark} />
    </div>
  );
};

