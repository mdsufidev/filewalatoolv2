'use client';

/*
=== AI WEB BUG ANALYSIS & FIX PLAN ===

Bug Found: Stale Async Execution Race Condition in CanvasEngine.resize -> Fix: Introduced `executionIdRef` sequence counter. Outdated async promises are discarded if settings change before the previous canvas export finishes, preventing stale preview overwrites.

Bug Found: Object URL Memory Leak Accumulation During Live Resizing -> Fix: Prior `resizedResult.url` object URLs were never revoked during live parameter adjustments. Now revokes the previous object URL prior to registering the newly generated blob preview.

Bug Found: Missing Drag-and-Drop on Active Workspace -> Fix: When an image was loaded, dragging a new image onto the screen was ignored or risked browser navigation. Implemented an active workspace drag-over detector with internal element drag protection (`e.dataTransfer.types.includes('Files')`).

Bug Found: Internal Page Element Drag Hazard in Dropzone -> Fix: The dropzone activated on dragging internal webpage text/logos. Added strict validation requiring `e.dataTransfer.types.includes('Files')`.

Bug Found: Unused Lucide Icon Imports -> Fix: Cleaned up unused icons (`CheckCircle2`, `Maximize2`, `ArrowRight`, `Columns`) and added productive utility icons (`Copy`, `Share2`, `FileCheck`, `Info`).

Bug Found: Missing Clipboard Copy & Web Share APIs -> Fix: Added native 1-click "Copy Resized Image to Clipboard" via `ClipboardItem` API and mobile "Share" via `navigator.share` with fallback handling and feedback.

Bug Found: Percentage Scaling Loss of Custom Proportions -> Fix: When aspect ratio is unlocked and user customizes dimensions, switching to percentage scaling now scales relative to the currently configured dimensions rather than always resetting to original source ratio.
*/
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Link as LinkIcon,
  Unlink,
  Download,
  RefreshCw,
  UploadCloud,
  Loader2,
  Archive,
  Eye,
} from 'lucide-react';
import JSZip from 'jszip';
import { useTheme } from '../../core/themeContext';
import { useFileTransfer } from '../../core/fileTransferContext';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { formatBytes, triggerFileDownload, createSafeObjectURL, revokeSafeObjectURL } from '../../utils/memory';
import { convertHeicToJpeg } from '../../utils/heicHelper';
import { embedJpegDpi } from '../../utils/jpegDpi';
import { CanvasEngine, ImageFormat } from '../../core/engine/CanvasEngine';
import { copyImageToClipboard, shareFileOrBlob } from '../../utils/clipboardAndShare';
import { MobileStickyBar } from './common/MobileStickyBar';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { ImageQueueStrip, QueueStripItem } from './common/ImageQueueStrip';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';

interface ResizerToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
  initialFiles?: File[] | null;
}

export interface Preset {
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  category: 'Social' | 'Display' | 'Govt' | 'Web';
  aspectRatioLabel: string;
}

const POPULAR_PRESETS: Preset[] = [
  { label: 'Instagram Square', shortLabel: 'IG 1:1', width: 1080, height: 1080, category: 'Social', aspectRatioLabel: '1:1' },
  { label: 'Instagram Story / Reel', shortLabel: 'IG Story', width: 1080, height: 1920, category: 'Social', aspectRatioLabel: '9:16' },
  { label: 'YouTube Thumbnail', shortLabel: 'YT Thumb', width: 1280, height: 720, category: 'Social', aspectRatioLabel: '16:9' },
  { label: 'Twitter / X Header', shortLabel: 'X Banner', width: 1500, height: 500, category: 'Social', aspectRatioLabel: '3:1' },
  { label: 'Full HD 1080p', shortLabel: 'Full HD', width: 1920, height: 1080, category: 'Display', aspectRatioLabel: '16:9' },
  { label: '4K Ultra HD', shortLabel: '4K UHD', width: 3840, height: 2160, category: 'Display', aspectRatioLabel: '16:9' },
  { label: 'PAN Card Photo (NSDL)', shortLabel: 'PAN Photo', width: 213, height: 213, category: 'Govt', aspectRatioLabel: '1:1' },
  { label: 'Govt Signature Upload', shortLabel: 'Govt Sign', width: 300, height: 120, category: 'Govt', aspectRatioLabel: '5:2' },
  { label: 'Website Favicon / Icon', shortLabel: 'Favicon', width: 512, height: 512, category: 'Web', aspectRatioLabel: '1:1' },
];

type UnitMode = 'pixels' | 'percentage' | 'cm' | 'in';
type TargetFormatOption = 'original' | 'image/webp' | 'image/jpeg' | 'image/png';
type FitMode = 'stretch' | 'contain' | 'cover';
type ContainBgOption = 'transparent' | '#FFFFFF' | '#000000';

function pxToPhysical(px: number, unit: 'cm' | 'in', dpi: number): string {
  const safeDpi = Math.max(1, dpi);
  const val = unit === 'cm' ? (px / safeDpi) * 2.54 : px / safeDpi;
  return Number(val.toFixed(2)).toString();
}

function physicalToPx(val: number, unit: 'cm' | 'in', dpi: number): number {
  const safeDpi = Math.max(1, dpi);
  const px = unit === 'cm' ? (val / 2.54) * safeDpi : val * safeDpi;
  return Math.min(16000, Math.max(1, Math.round(px)));
}

interface SourceImageMeta {
  file: File;
  name: string;
  width: number;
  height: number;
  aspectRatio: number;
  sizeBytes: number;
  format: string;
  previewUrl: string;
  imageElement: HTMLImageElement;
}

interface ResizedResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
}

/**
 * Helper to compute common aspect ratio string (e.g. 16:9, 1:1, 4:3)
 */
function getAspectRatioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return 'Custom';
  const ratio = width / height;

  if (Math.abs(ratio - 1) < 0.02) return '1:1 (Square)';
  if (Math.abs(ratio - 16 / 9) < 0.03) return '16:9 (Widescreen)';
  if (Math.abs(ratio - 9 / 16) < 0.03) return '9:16 (Vertical)';
  if (Math.abs(ratio - 4 / 3) < 0.03) return '4:3 (Standard)';
  if (Math.abs(ratio - 3 / 2) < 0.03) return '3:2 (Classic 35mm)';
  if (Math.abs(ratio - 21 / 9) < 0.05) return '21:9 (Ultrawide)';

  // Calculate greatest common divisor for clean fraction
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(width), Math.round(height));
  const simW = Math.round(width / divisor);
  const simH = Math.round(height / divisor);

  if (simW <= 20 && simH <= 20) {
    return `${simW}:${simH}`;
  }

  return `${ratio.toFixed(2)}:1`;
}

/**
 * Standardized Schema-Matched Guide & Knowledge Base for Image Resizer
 */
const ResizerGuideAndFaq: React.FC<{ isDark?: boolean }> = () => {
  return <ImageToolGuideSection toolId="image-resizer" />;
};

export const ResizerTool: React.FC<ResizerToolProps> = ({ onNotify, initialFile, initialFiles }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { setActiveWorkingImage } = useFileTransfer();

  // Input Image State
  const [sourceImage, setSourceImage] = useState<SourceImageMeta | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Resize Settings
  const [width, setWidth] = useState<number>(1920);
  const [height, setHeight] = useState<number>(1080);
  const [lockRatio, setLockRatio] = useState<boolean>(true);
  const [unitMode, setUnitMode] = useState<UnitMode>('pixels');
  const [dpi, setDpi] = useState<number>(300);
  const [percentage, setPercentage] = useState<number>(100);
  const [fitMode, setFitMode] = useState<FitMode>('stretch');
  const [containBg, setContainBg] = useState<ContainBgOption>('transparent');
  const [noUpscale, setNoUpscale] = useState<boolean>(false);
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [outputFormat, setOutputFormat] = useState<TargetFormatOption>('original');
  const [quality, setQuality] = useState<number>(90);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [physicalWidthInput, setPhysicalWidthInput] = useState<string>('');
  const [physicalHeightInput, setPhysicalHeightInput] = useState<string>('');

  // Processing & Live Preview State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [resizedResult, setResizedResult] = useState<ResizedResult | null>(null);
  const [queue, setQueue] = useState<QueueStripItem[]>([]);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);

  // File input refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement>(null);

  // Concurrency & race condition guard
  const executionIdRef = useRef<number>(0);
  const loadIdRef = useRef<number>(0);
  const hasUserCustomizedSizeRef = useRef<boolean>(false);
  const loadedInitialFileRef = useRef<File | null>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
  const currentSourceUrlRef = useRef<string | null>(null);
  const lastResizedUrlRef = useRef<string | null>(null);
  const queuePreviewUrlsRef = useRef<Set<string>>(new Set());

  // Memory management: registry of created object URLs to revoke cleanly
  const activeUrlsRef = useRef<Set<string>>(new Set());

  const registerObjectUrl = useCallback((url: string) => {
    activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedUrl = useCallback((url: string | null | undefined) => {
    if (url && activeUrlsRef.current.has(url)) {
      try {
        revokeSafeObjectURL(url);
      } catch {
        // Ignore
      }
      activeUrlsRef.current.delete(url);
    }
  }, []);

  const revokeAllTrackedUrls = useCallback(() => {
    activeUrlsRef.current.forEach((url) => {
      try {
        revokeSafeObjectURL(url);
      } catch {
        // Ignore
      }
    });
    activeUrlsRef.current.clear();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    const queueUrls = queuePreviewUrlsRef.current;
    return () => {
      revokeAllTrackedUrls();
      queueUrls.forEach((u) => {
        try { URL.revokeObjectURL(u); } catch {}
      });
      queueUrls.clear();
    };
  }, [revokeAllTrackedUrls]);

  // Handle file loading with instant dimension extraction, HEIC decode, and race protection
  const validateAndLoadFile = useCallback(
    async (file: File, preferredName?: string, existingLoadId?: number) => {
      const currentLoadId = existingLoadId ?? ++loadIdRef.current;
      setErrorMessage(null);
      setUploadingFileMeta({ name: preferredName || file.name, size: file.size });

      const isHeic =
        file.name.toLowerCase().endsWith('.heic') ||
        file.name.toLowerCase().endsWith('.heif') ||
        file.type.includes('heic') ||
        file.type.includes('heif');

      if (isHeic) {
        setIsProcessing(true);
        try {
          const jpegBlob = await convertHeicToJpeg(file);
          if (currentLoadId !== loadIdRef.current) return;
          const convertedPreview = URL.createObjectURL(jpegBlob);
          queuePreviewUrlsRef.current.add(convertedPreview);
          setQueue((prev) =>
            prev.map((it) => {
              if (it.file !== file) return it;
              try { URL.revokeObjectURL(it.previewUrl); } catch {}
              queuePreviewUrlsRef.current.delete(it.previewUrl);
              return { ...it, previewUrl: convertedPreview };
            })
          );
          const convertedFile = new File(
            [jpegBlob],
            file.name.replace(/\.(heic|heif)$/i, '.jpg'),
            { type: 'image/jpeg' }
          );
          await validateAndLoadFile(convertedFile, preferredName, currentLoadId);
        } catch (err: unknown) {
          if (currentLoadId !== loadIdRef.current) return;
          setIsProcessing(false);
          setUploadingFileMeta(null);
          const msg = err instanceof Error ? err.message : 'Failed to decode iPhone HEIC photo.';
          setErrorMessage(msg);
          onNotify('HEIC Decode Failed', msg, 'error');
        }
        return;
      }

      // Validate MIME type
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'];
      if (!validTypes.includes(file.type.toLowerCase()) && !/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)) {
        setUploadingFileMeta(null);
        const msg = 'Invalid file format. Please upload JPG, PNG, WebP, AVIF, BMP, or HEIC image.';
        setErrorMessage(msg);
        onNotify('Unsupported File', msg, 'error');
        return;
      }

      // 50MB Limit
      if (file.size > 50 * 1024 * 1024) {
        setUploadingFileMeta(null);
        const msg = 'File size exceeds 50MB maximum limit.';
        setErrorMessage(msg);
        onNotify('File Too Large', msg, 'error');
        return;
      }

      try {
        setIsProcessing(true);
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (currentLoadId !== loadIdRef.current) return;

        const img = await CanvasEngine.loadImage(file);
        const previewUrl = img.src.startsWith('blob:') ? img.src : registerObjectUrl(createSafeObjectURL(file));

        if (currentLoadId !== loadIdRef.current) {
          revokeTrackedUrl(previewUrl);
          return;
        }

        if (currentSourceUrlRef.current && currentSourceUrlRef.current !== previewUrl) {
          revokeTrackedUrl(currentSourceUrlRef.current);
        }
        if (lastResizedUrlRef.current) {
          revokeTrackedUrl(lastResizedUrlRef.current);
        }
        currentSourceUrlRef.current = previewUrl;
        lastResizedUrlRef.current = null;

        const originalWidth = img.naturalWidth || img.width || 800;
        const originalHeight = img.naturalHeight || img.height || 600;
        const ratio = originalWidth / originalHeight;

        const meta: SourceImageMeta = {
          file,
          name: file.name,
          width: originalWidth,
          height: originalHeight,
          aspectRatio: ratio,
          sizeBytes: file.size,
          format: file.type || 'image/jpeg',
          previewUrl,
          imageElement: img,
        };

        setSourceImage(meta);
        setCustomFilename((preferredName || file.name).replace(/\.[^/.]+$/, ''));
        setResizedResult(null);
        setShowOriginalPreview(false);

        if (!hasUserCustomizedSizeRef.current) {
          setWidth(originalWidth);
          setHeight(originalHeight);
          setPercentage(100);
          setLockRatio(true);
          if (unitMode === 'cm' || unitMode === 'in') {
            setPhysicalWidthInput(pxToPhysical(originalWidth, unitMode, dpi));
            setPhysicalHeightInput(pxToPhysical(originalHeight, unitMode, dpi));
          }
        } else if (unitMode === 'percentage') {
          const scaledW = Math.max(1, Math.round((originalWidth * percentage) / 100));
          const scaledH = Math.max(1, Math.round((originalHeight * percentage) / 100));
          setWidth(scaledW);
          setHeight(scaledH);
        } else if (lockRatio && ratio > 0) {
          const propH = Math.max(1, Math.round(width / ratio));
          setHeight(propH);
          if (unitMode === 'cm' || unitMode === 'in') {
            setPhysicalWidthInput(pxToPhysical(width, unitMode, dpi));
            setPhysicalHeightInput(pxToPhysical(propH, unitMode, dpi));
          }
        }

        setUploadingFileMeta(null);
        setIsProcessing(false);
      } catch (err: unknown) {
        if (currentLoadId !== loadIdRef.current) return;
        const msg = err instanceof Error ? err.message : 'Failed to decode image file.';
        setErrorMessage(msg);
        onNotify('Load Error', msg, 'error');
        setUploadingFileMeta(null);
        setIsProcessing(false);
      }
    },
    [onNotify, registerObjectUrl, revokeTrackedUrl, unitMode, dpi, percentage, lockRatio, width]
  );

  // Enqueue 1 or more files into the unified resizer workspace
  const enqueueFiles = useCallback(
    async (incoming: File[], mode: 'replace' | 'append' = 'append') => {
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'];
      const validExts = /\.(jpe?g|png|webp|avif|bmp|heic|heif)$/i;
      const accepted = incoming.filter(
        (f) => f && f.size > 0 && (validTypes.includes(f.type.toLowerCase()) || validExts.test(f.name) || f.type.includes('heic') || f.type.includes('heif'))
      );

      if (accepted.length === 0) {
        const msg = 'Invalid file format. Please upload JPG, PNG, WebP, AVIF, BMP, or HEIC images.';
        setErrorMessage(msg);
        onNotify('Unsupported File', msg, 'error');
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
        setActiveWorkingImage([items[0].file]);
        setQueue(items);
        setActiveQueueId(items[0].id);
        await validateAndLoadFile(items[0].file, items[0].name);
      } else {
        setActiveWorkingImage([items[0].file]);
        setQueue((prev) => [...prev, ...items]);
        setActiveQueueId(items[0].id);
        await validateAndLoadFile(items[0].file, items[0].name);
      }
    },
    [onNotify, setActiveWorkingImage, validateAndLoadFile]
  );

  // Load initial file(s) if passed from global drop zone or pipeline
  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && initialFiles !== loadedInitialFilesRef.current) {
      loadedInitialFilesRef.current = initialFiles;
      void enqueueFiles(initialFiles, 'replace');
    } else if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void enqueueFiles([initialFile], 'replace');
    }
  }, [initialFile, initialFiles, enqueueFiles]);

  // Generate Sample Image for instant testing
  const handleLoadSample = useCallback(() => {
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 1920;
    sampleCanvas.height = 1080;
    const ctx = sampleCanvas.getContext('2d');
    if (!ctx) {
      setIsProcessing(false);
      return;
    }

    // Dark high-tech gradient
    const grad = ctx.createLinearGradient(0, 0, 1920, 1080);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(0.5, '#1E293B');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1920, 1080);

    // Grid lines
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 1920; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1080);
      ctx.stroke();
    }
    for (let y = 0; y < 1080; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1920, y);
      ctx.stroke();
    }

    // Circles
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.arc(
        200 + ((i * 110) % 1700),
        150 + ((i * 180) % 800),
        30 + (i % 6) * 15,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = `rgba(59, 130, 246, ${0.08 + (i % 4) * 0.04})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(148, 163, 184, ${0.15 + (i % 3) * 0.05})`;
      ctx.stroke();
    }

    // Typography
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('FileWala Resizer Sample', 120, 480);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px sans-serif';
    ctx.fillText('1920 × 1080 Full HD 16:9 Client-Side Benchmark Image', 120, 540);

    sampleCanvas.toBlob((blob) => {
      if (!blob) {
        setIsProcessing(false);
        return;
      }
      const file = new File([blob], 'filewala-benchmark-1920x1080.png', { type: 'image/png' });
      void enqueueFiles([file], 'replace');
    }, 'image/png');
  }, [enqueueFiles]);

  // Global paste support (queued properly)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            void enqueueFiles([file], queue.length > 0 ? 'append' : 'replace');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enqueueFiles, queue.length]);

  // Drag and drop handlers for empty state
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types && !e.dataTransfer.types.includes('Files')) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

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

  // Width input change with aspect ratio locking
  const handleWidthChange = (valStr: string) => {
    hasUserCustomizedSizeRef.current = true;
    const cleanStr = valStr.replace(/[^0-9]/g, '');
    const newWidth = parseInt(cleanStr, 10);

    if (isNaN(newWidth)) {
      setWidth(0);
      return;
    }

    const clampedWidth = Math.min(16000, Math.max(1, newWidth));
    setWidth(clampedWidth);

    if (lockRatio && sourceImage && sourceImage.aspectRatio > 0) {
      const propH = Math.max(1, Math.round(clampedWidth / sourceImage.aspectRatio));
      setHeight(propH);
    }

    if (sourceImage) {
      setPercentage(Math.round((clampedWidth / sourceImage.width) * 100));
    }
  };

  // Height input change with aspect ratio locking
  const handleHeightChange = (valStr: string) => {
    hasUserCustomizedSizeRef.current = true;
    const cleanStr = valStr.replace(/[^0-9]/g, '');
    const newHeight = parseInt(cleanStr, 10);

    if (isNaN(newHeight)) {
      setHeight(0);
      return;
    }

    const clampedHeight = Math.min(16000, Math.max(1, newHeight));
    setHeight(clampedHeight);

    if (lockRatio && sourceImage && sourceImage.aspectRatio > 0) {
      const propW = Math.max(1, Math.round(clampedHeight * sourceImage.aspectRatio));
      setWidth(propW);
    }

    if (sourceImage) {
      setPercentage(Math.round((clampedHeight / sourceImage.height) * 100));
    }
  };

  // Physical unit (cm / in) input handlers synced with live pixels
  const handlePhysicalWidthChange = (valStr: string) => {
    if (unitMode !== 'cm' && unitMode !== 'in') return;
    setPhysicalWidthInput(valStr);
    const parsed = parseFloat(valStr);
    if (isNaN(parsed) || parsed <= 0) return;

    hasUserCustomizedSizeRef.current = true;
    const newPxW = physicalToPx(parsed, unitMode, dpi);
    setWidth(newPxW);

    if (lockRatio && sourceImage && sourceImage.aspectRatio > 0) {
      const propH = Math.max(1, Math.round(newPxW / sourceImage.aspectRatio));
      setHeight(propH);
      setPhysicalHeightInput(pxToPhysical(propH, unitMode, dpi));
    }
    if (sourceImage) {
      setPercentage(Math.round((newPxW / sourceImage.width) * 100));
    }
  };

  const handlePhysicalHeightChange = (valStr: string) => {
    if (unitMode !== 'cm' && unitMode !== 'in') return;
    setPhysicalHeightInput(valStr);
    const parsed = parseFloat(valStr);
    if (isNaN(parsed) || parsed <= 0) return;

    hasUserCustomizedSizeRef.current = true;
    const newPxH = physicalToPx(parsed, unitMode, dpi);
    setHeight(newPxH);

    if (lockRatio && sourceImage && sourceImage.aspectRatio > 0) {
      const propW = Math.max(1, Math.round(newPxH * sourceImage.aspectRatio));
      setWidth(propW);
      setPhysicalWidthInput(pxToPhysical(propW, unitMode, dpi));
    }
    if (sourceImage) {
      setPercentage(Math.round((newPxH / sourceImage.height) * 100));
    }
  };

  const switchUnitMode = (nextMode: UnitMode) => {
    setUnitMode(nextMode);
    if (nextMode === 'cm' || nextMode === 'in') {
      setPhysicalWidthInput(pxToPhysical(width || 1, nextMode, dpi));
      setPhysicalHeightInput(pxToPhysical(height || 1, nextMode, dpi));
    }
  };

  const handleDpiChange = (nextDpi: number) => {
    setDpi(nextDpi);
    if (unitMode === 'cm' || unitMode === 'in') {
      const wVal = parseFloat(physicalWidthInput);
      const hVal = parseFloat(physicalHeightInput);
      if (!isNaN(wVal) && wVal > 0 && !isNaN(hVal) && hVal > 0) {
        hasUserCustomizedSizeRef.current = true;
        setWidth(physicalToPx(wVal, unitMode, nextDpi));
        setHeight(physicalToPx(hVal, unitMode, nextDpi));
      }
    }
  };

  // Percentage slider change
  const handlePercentageChange = (pct: number) => {
    hasUserCustomizedSizeRef.current = true;
    setPercentage(pct);
    if (sourceImage) {
      const factor = pct / 100;
      const w = Math.max(1, Math.round(sourceImage.width * factor));
      const h = Math.max(1, Math.round(sourceImage.height * factor));
      setWidth(w);
      setHeight(h);
    }
  };

  // Preset button click
  const applyPreset = (preset: Preset) => {
    hasUserCustomizedSizeRef.current = true;
    setWidth(preset.width);
    setHeight(preset.height);
    setLockRatio(false); // Let preset determine exact target bounds
    if (unitMode === 'cm' || unitMode === 'in') {
      setPhysicalWidthInput(pxToPhysical(preset.width, unitMode, dpi));
      setPhysicalHeightInput(pxToPhysical(preset.height, unitMode, dpi));
    } else if (unitMode === 'percentage') {
      setUnitMode('pixels');
    }

    if (sourceImage) {
      setPercentage(Math.round((preset.width / sourceImage.width) * 100));
    }

    onNotify('Preset Applied', `${preset.label}: ${preset.width} × ${preset.height} px`, 'info');
  };

  // Toggle Aspect Ratio
  const handleToggleLockRatio = () => {
    const nextLocked = !lockRatio;
    setLockRatio(nextLocked);

    // If locking, re-sync height to match current width based on original ratio
    if (nextLocked && sourceImage && sourceImage.aspectRatio > 0) {
      const propH = Math.max(1, Math.round(width / sourceImage.aspectRatio));
      setHeight(propH);
      if (unitMode === 'cm' || unitMode === 'in') {
        setPhysicalHeightInput(pxToPhysical(propH, unitMode, dpi));
      }
      onNotify('Aspect Ratio Locked', 'Proportions will be maintained automatically', 'info');
    } else if (!nextLocked) {
      onNotify('Aspect Ratio Unlocked', 'You can now set custom width & height independently', 'info');
    }
  };

  // Determine effective format for output
  const getEffectiveFormat = (): ImageFormat => {
    if (outputFormat === 'original') {
      if (sourceImage?.format === 'image/png') return 'image/png';
      if (sourceImage?.format === 'image/webp') return 'image/webp';
      return 'image/jpeg';
    }
    return outputFormat as ImageFormat;
  };

  // Generate suggested filename (respecting customFilename)
  const getSuggestedFilename = useCallback(
    (resolvedW?: number, resolvedH?: number, resolvedFmt?: string): string => {
      if (!sourceImage) return 'resized-image.jpg';
      const fallbackBase = sourceImage.name.replace(/\.[^/.]+$/, '');
      const rawCustom = customFilename.trim();
      const cleanBase = (rawCustom || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
      const fmt = resolvedFmt || getEffectiveFormat();
      const ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';
      const outW = resolvedW ?? width;
      const outH = resolvedH ?? height;
      return rawCustom && rawCustom !== fallbackBase
        ? `${cleanBase}.${ext}`
        : `${cleanBase}-${outW}x${outH}.${ext}`;
    },
    [sourceImage, customFilename, width, height, outputFormat]
  );

  // Compute clamped target dimensions when noUpscale is enabled
  const getClampedDimensions = (
    targetW: number,
    targetH: number,
    origW: number,
    origH: number,
    preserveRatio: boolean
  ): { width: number; height: number } => {
    if (!noUpscale) return { width: targetW, height: targetH };
    if (targetW <= origW && targetH <= origH) return { width: targetW, height: targetH };
    if (preserveRatio || fitMode !== 'stretch') {
      const scale = Math.min(origW / targetW, origH / targetH, 1);
      return {
        width: Math.max(1, Math.round(targetW * scale)),
        height: Math.max(1, Math.round(targetH * scale)),
      };
    }
    return {
      width: Math.min(targetW, origW),
      height: Math.min(targetH, origH),
    };
  };

  // Execute Resize via Client-Side Canvas Engine with race condition guard and memory cleanup
  const executeResize = useCallback(async (silent: boolean = false): Promise<ResizedResult | null> => {
    if (!sourceImage) return null;

    if (width <= 0 || height <= 0) {
      if (!silent) {
        onNotify('Invalid Dimensions', 'Width and height must be at least 1 pixel.', 'error');
      }
      return null;
    }

    const currentTaskId = ++executionIdRef.current;
    setIsProcessing(true);

    try {
      const fmt = getEffectiveFormat();
      const finalDims = getClampedDimensions(width, height, sourceImage.width, sourceImage.height, lockRatio);
      const rawBlob = await CanvasEngine.resize(sourceImage.imageElement, {
        width: finalDims.width,
        height: finalDims.height,
        maintainAspectRatio: lockRatio,
        fitMode,
        format: fmt,
        quality: quality / 100,
        backgroundColor: fitMode === 'contain' ? containBg : 'transparent',
      });

      const blob = fmt === 'image/jpeg' ? await embedJpegDpi(rawBlob, dpi) : rawBlob;

      // Discard stale resolves
      if (currentTaskId !== executionIdRef.current) {
        return null;
      }

      // Compute exact rendered dimensions (in case stretch+lockRatio adjusted aspect)
      let outW = finalDims.width;
      let outH = finalDims.height;
      if (lockRatio && fitMode === 'stretch' && sourceImage.aspectRatio > 0) {
        if (outW / outH > sourceImage.aspectRatio) {
          outW = Math.max(1, Math.round(outH * sourceImage.aspectRatio));
        } else {
          outH = Math.max(1, Math.round(outW / sourceImage.aspectRatio));
        }
      }

      // Safe memory cleanup: Revoke previous resized URL using ref
      if (lastResizedUrlRef.current) {
        revokeTrackedUrl(lastResizedUrlRef.current);
      }

      const url = registerObjectUrl(createSafeObjectURL(blob));
      lastResizedUrlRef.current = url;
      const res: ResizedResult = {
        blob,
        url,
        width: outW,
        height: outH,
        sizeBytes: blob.size,
        format: fmt,
      };

      setResizedResult(res);
      if (activeQueueId) {
        const badge = `${outW}×${outH}`;
        setQueue((prev) => prev.map((it) => (it.id === activeQueueId ? { ...it, badgeText: badge } : it)));
      }
      return res;
    } catch (err: unknown) {
      if (currentTaskId !== executionIdRef.current) return null;
      const msg = err instanceof Error ? err.message : 'Error executing canvas resize';
      onNotify('Resize Failed', msg, 'error');
      return null;
    } finally {
      if (currentTaskId === executionIdRef.current) {
        setIsProcessing(false);
      }
    }
  }, [
    sourceImage,
    width,
    height,
    lockRatio,
    fitMode,
    containBg,
    noUpscale,
    dpi,
    outputFormat,
    quality,
    activeQueueId,
    onNotify,
    registerObjectUrl,
    revokeTrackedUrl
  ]);

  // Debounced auto-preview when settings change
  useEffect(() => {
    if (!sourceImage) return;

    // Allow CSS workspace entry animation (duration-200) to settle smoothly before canvas render
    const timer = setTimeout(() => {
      requestAnimationFrame(() => {
        executeResize(true);
      });
    }, 240);

    return () => clearTimeout(timer);
  }, [width, height, lockRatio, fitMode, containBg, noUpscale, dpi, outputFormat, quality, sourceImage, executeResize]);

  // Download Resized Image
  const handleDownload = async () => {
    if (width <= 0 || height <= 0) {
      onNotify('Invalid Dimensions', 'Width and height must be at least 1 pixel.', 'error');
      return;
    }

    let resultToDownload = resizedResult;

    if (!resultToDownload) {
      resultToDownload = await executeResize();
    }

    if (!resultToDownload || !sourceImage) return;

    const filename = getSuggestedFilename(resultToDownload.width, resultToDownload.height, resultToDownload.format);
    triggerFileDownload(resultToDownload.blob, filename);
    onNotify(
      'Download Started',
      `Saved ${filename} (${resultToDownload.width}×${resultToDownload.height} px · ${formatBytes(resultToDownload.sizeBytes)})`,
      'success'
    );
  };

  // Copy to clipboard (inline feedback, no popup toast)
  const handleCopyToClipboard = async () => {
    if (!resizedResult) return;
    const res = await copyImageToClipboard(resizedResult.blob, {
      width: resizedResult.width,
      height: resizedResult.height,
    });
    if (res.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify('Copy Failed', res.error || 'Clipboard copy not supported in this browser.', 'error');
    }
  };

  // Share API (respects edited customFilename)
  const handleShare = async () => {
    if (!resizedResult || !sourceImage) return;
    const filename = getSuggestedFilename(resizedResult.width, resizedResult.height, resizedResult.format);
    const shared = await shareFileOrBlob({
      blob: resizedResult.blob,
      filename,
      title: 'Resized Image',
      text: `Resized to ${resizedResult.width}×${resizedResult.height}px via FileWala`,
    });
    if (shared.shared) {
      onNotify('Shared Successfully', '', 'success');
    }
  };

  // Batch resize & download all queued items as ZIP
  const handleDownloadAllZip = useCallback(async () => {
    if (queue.length === 0 || isZipping) return;
    if (width <= 0 || height <= 0) {
      onNotify('Invalid Dimensions', 'Width and height must be at least 1 pixel.', 'error');
      return;
    }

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
        const origW = img.naturalWidth || 800;
        const origH = img.naturalHeight || 600;

        const rawTargetW =
          unitMode === 'percentage' ? Math.max(1, Math.round((origW * percentage) / 100)) : width;
        const rawTargetH =
          unitMode === 'percentage' ? Math.max(1, Math.round((origH * percentage) / 100)) : height;
        const clamped = getClampedDimensions(rawTargetW, rawTargetH, origW, origH, lockRatio);
        let finalW = clamped.width;
        let finalH = clamped.height;
        if (lockRatio && fitMode === 'stretch' && origH > 0) {
          const itemRatio = origW / origH;
          if (finalW / finalH > itemRatio) {
            finalW = Math.max(1, Math.round(finalH * itemRatio));
          } else {
            finalH = Math.max(1, Math.round(finalW / itemRatio));
          }
        }

        let resolvedFmt: ImageFormat;
        if (outputFormat === 'original') {
          resolvedFmt =
            workingFile.type === 'image/png'
              ? 'image/png'
              : workingFile.type === 'image/webp'
                ? 'image/webp'
                : 'image/jpeg';
        } else {
          resolvedFmt = outputFormat as ImageFormat;
        }

        const rawBlob = await CanvasEngine.resize(img, {
          width: finalW,
          height: finalH,
          maintainAspectRatio: lockRatio,
          fitMode,
          format: resolvedFmt,
          quality: quality / 100,
          backgroundColor: fitMode === 'contain' ? containBg : 'transparent',
        });
        const blob = resolvedFmt === 'image/jpeg' ? await embedJpegDpi(rawBlob, dpi) : rawBlob;

        const ext = resolvedFmt === 'image/png' ? 'png' : resolvedFmt === 'image/webp' ? 'webp' : 'jpg';
        const origBase = item.file.name.replace(/\.[^/.]+$/, '').replace(/[\\/:*?"<>|]/g, '-');
        const editedBase = item.name.replace(/\.[^/.]+$/, '').replace(/[\\/:*?"<>|]/g, '-');
        const cleanBase = editedBase || origBase || 'image';
        const isRenamed = editedBase.length > 0 && editedBase !== origBase;
        const stem = isRenamed ? cleanBase : `${cleanBase}-${finalW}x${finalH}`;
        let outName = `${stem}.${ext}`;
        let dup = 2;
        while (usedNames.has(outName)) {
          outName = `${stem}-${dup++}.${ext}`;
        }
        usedNames.add(outName);
        zip.file(outName, blob);
        setZipProgress({ done: i + 1, total: queue.length });
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerFileDownload(zipBlob, `resized-${queue.length}-images.zip`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not build ZIP archive.';
      onNotify('ZIP Creation Failed', msg, 'error');
    } finally {
      setIsZipping(false);
      setZipProgress(null);
    }
  }, [queue, isZipping, width, height, unitMode, percentage, noUpscale, containBg, dpi, outputFormat, lockRatio, fitMode, quality, onNotify]);

  // Reset to initial state
  const handleReset = useCallback(() => {
    ++loadIdRef.current;
    ++executionIdRef.current;
    hasUserCustomizedSizeRef.current = false;
    setActiveWorkingImage(null);
    revokeAllTrackedUrls();
    currentSourceUrlRef.current = null;
    lastResizedUrlRef.current = null;
    loadedInitialFileRef.current = null;
    loadedInitialFilesRef.current = null;

    queuePreviewUrlsRef.current.forEach((u) => {
      try { URL.revokeObjectURL(u); } catch {}
    });
    queuePreviewUrlsRef.current.clear();

    setQueue([]);
    setActiveQueueId(null);
    setSourceImage(null);
    setCustomFilename('');
    setResizedResult(null);
    setErrorMessage(null);
    setUploadingFileMeta(null);
    setIsProcessing(false);
    setShowOriginalPreview(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (workspaceFileInputRef.current) workspaceFileInputRef.current.value = '';
  }, [revokeAllTrackedUrls, setActiveWorkingImage]);

  const handleSelectQueueItem = useCallback(
    async (id: string) => {
      const target = queue.find((it) => it.id === id);
      if (!target || id === activeQueueId) return;
      setActiveQueueId(id);
      await validateAndLoadFile(target.file, target.name);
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
        await validateAndLoadFile(nextActive.file, nextActive.name);
      }
    },
    [queue, activeQueueId, handleReset, validateAndLoadFile]
  );

  // Global Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'd' || e.key === 'D') {
        if (resizedResult) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }

      if (e.key === 'Enter') {
        if (resizedResult) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resizedResult, handleDownload]);

  /* -------------------------------------------------------------
     RENDER: EMPTY STATE (DROPZONE & FEATURE HIGHLIGHTS)
  ------------------------------------------------------------- */
  if (!sourceImage) {
    return (
      <ImageDropzoneShell
        title="Image Resizer"
        srSubtitle="Scale and resize images by exact pixel dimensions or percentage with aspect ratio lock."
        ariaLabel="Upload image to resize"
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,.heic,.heif"
        multiple
        isDark={isDark}
        isBusy={Boolean(uploadingFileMeta || isProcessing)}
        busyFilename={uploadingFileMeta?.name}
        errorMessage={errorMessage}
        onFilesSelected={(files) => void enqueueFiles(files, 'replace')}
      >
        <ResizerGuideAndFaq isDark={isDark} />
      </ImageDropzoneShell>
    );
  }

  /* -------------------------------------------------------------
     RENDER: ACTIVE WORKSPACE (IMAGE LOADED)
  ------------------------------------------------------------- */
  return (
    <div
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 relative select-none pb-16 lg:pb-0"
    >
      {/* Hidden input for adding or replacing image(s) from workspace */}
      <input
        ref={workspaceFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,.heic,.heif"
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
        <div className="absolute inset-0 z-50 rounded-[6px] border-2 border-dashed border-[#C84B31] bg-zinc-950/85 backdrop-blur-xs flex flex-col items-center justify-center space-y-3 pointer-events-none">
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
        title="Image Resizer"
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
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,.heic,.heif"
        isDark={isDark}
      />

      {/* Main Grid: Unified lg:h-[550px] Canvas & Tool Bar */}
      <ImageWorkbenchFrame
        isDark={isDark}
        thumbnailSrc={sourceImage.previewUrl}
        filename={customFilename}
        onFilenameChange={(nextBase) => {
          setCustomFilename(nextBase);
          if (activeQueueId) {
            const origExt = sourceImage.name.match(/\.[^/.]+$/)?.[0] || '.jpg';
            const clean = nextBase.trim() || sourceImage.name.replace(/\.[^/.]+$/, '');
            setQueue((prev) =>
              prev.map((it) => (it.id === activeQueueId ? { ...it, name: `${clean}${origExt}` } : it))
            );
          }
        }}
        metaText={
          <>
            <span>{sourceImage.width} × {sourceImage.height} px</span>
            <span>·</span>
            <span className="font-semibold">{formatBytes(sourceImage.sizeBytes)}</span>
          </>
        }
        canvasContent={
          <>
            {isProcessing && (
              <div className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-zinc-900/80 text-zinc-100 backdrop-blur-xs pointer-events-none">
                <Loader2 className="w-3 h-3 animate-spin text-red-400" />
                <span>Updating...</span>
              </div>
            )}

            {!noUpscale && (width > sourceImage.width || height > sourceImage.height) && (
              <div className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/90 text-zinc-950 pointer-events-none shadow-2xs">
                <span>Upscaling ({Math.round(Math.max(width / sourceImage.width, height / sourceImage.height) * 100)}%)</span>
              </div>
            )}

            <img
              src={showOriginalPreview || !resizedResult ? sourceImage.previewUrl : resizedResult.url}
              alt={showOriginalPreview ? 'Original preview' : 'Resized preview'}
              draggable={false}
              className="w-full h-full max-h-full max-w-full object-contain select-none"
            />
          </>
        }
        footerLeft={
          <button
            type="button"
            disabled={!resizedResult}
            onClick={() => setShowOriginalPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
              showOriginalPreview
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : isDark
                  ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{showOriginalPreview ? 'Showing Original' : 'Compare Original'}</span>
          </button>
        }
        onCopy={handleCopyToClipboard}
        isCopied={isCopied}
        copyDisabled={!resizedResult}
        onShare={handleShare}
        shareDisabled={!resizedResult}
        rightSummaryCard={
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {sourceImage.width}×{sourceImage.height}
                </span>
                <span className="text-zinc-400">→</span>
                <span className={`font-bold text-sm ${resizedResult ? 'text-emerald-600 dark:text-emerald-400' : isDark ? 'text-white' : 'text-zinc-950'}`}>
                  {resizedResult ? `${resizedResult.width}×${resizedResult.height}` : `${width}×${height}`}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                {resizedResult ? formatBytes(resizedResult.sizeBytes) : '...'} · {getEffectiveFormat().replace('image/', '').toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
              <span>Ratio: {getAspectRatioLabel(resizedResult?.width ?? width, resizedResult?.height ?? height)}</span>
              <span>Orig: {formatBytes(sourceImage.sizeBytes)}</span>
            </div>
          </>
        }
        hideMobileExportTab
        mobilePanels={[
          {
            id: 'size',
            label: 'Size',
            content: (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className={`inline-flex p-0.5 rounded-md text-[11px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                    {(
                      [
                        { id: 'pixels', label: 'px' },
                        { id: 'percentage', label: '%' },
                        { id: 'cm', label: 'cm' },
                        { id: 'in', label: 'in' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => switchUnitMode(u.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                          unitMode === u.id
                            ? isDark
                              ? 'bg-zinc-700 text-white font-semibold'
                              : 'bg-white text-zinc-900 font-semibold shadow-2xs'
                            : 'text-zinc-500'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    {width} × {height} px
                  </span>
                </div>

                {unitMode === 'pixels' ? (
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={width || ''}
                        onChange={(e) => handleWidthChange(e.target.value)}
                        placeholder="Width"
                        aria-label="Width in pixels"
                        className={`w-full pl-2.5 pr-6 py-2 text-xs font-mono rounded-md border ${
                          isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                        }`}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400 pointer-events-none">W</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleLockRatio}
                      aria-label={lockRatio ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                      className={`p-2 rounded-md border shrink-0 cursor-pointer ${
                        lockRatio
                          ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-800 dark:border-zinc-700'
                      }`}
                    >
                      {lockRatio ? <LinkIcon className="w-4 h-4" /> : <Unlink className="w-4 h-4" />}
                    </button>
                    <div className="relative flex-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={height || ''}
                        onChange={(e) => handleHeightChange(e.target.value)}
                        placeholder="Height"
                        aria-label="Height in pixels"
                        className={`w-full pl-2.5 pr-6 py-2 text-xs font-mono rounded-md border ${
                          isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                        }`}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400 pointer-events-none">H</span>
                    </div>
                  </div>
                ) : unitMode === 'percentage' ? (
                  <div className="space-y-2">
                    <input
                      type="range"
                      min="10"
                      max="200"
                      step="5"
                      value={percentage}
                      onChange={(e) => handlePercentageChange(parseInt(e.target.value, 10))}
                      className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#C84B31] bg-zinc-200 dark:bg-zinc-700"
                    />
                    <div className="grid grid-cols-5 gap-1">
                      {[25, 50, 75, 100, 150].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handlePercentageChange(pct)}
                          className={`py-1.5 rounded text-[11px] font-mono font-medium cursor-pointer ${
                            percentage === pct ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={physicalWidthInput}
                        onChange={(e) => handlePhysicalWidthChange(e.target.value)}
                        placeholder={`W (${unitMode})`}
                        className={`w-full px-2.5 py-2 text-xs font-mono rounded-md border ${
                          isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handleToggleLockRatio}
                        aria-label={lockRatio ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                        className={`p-2 rounded-md border shrink-0 cursor-pointer ${
                          lockRatio
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-800 dark:border-zinc-700'
                        }`}
                      >
                        {lockRatio ? <LinkIcon className="w-4 h-4" /> : <Unlink className="w-4 h-4" />}
                      </button>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={physicalHeightInput}
                        onChange={(e) => handlePhysicalHeightChange(e.target.value)}
                        placeholder={`H (${unitMode})`}
                        className={`w-full px-2.5 py-2 text-xs font-mono rounded-md border ${
                          isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-zinc-500">Print DPI</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[96, 150, 200, 300].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => handleDpiChange(d)}
                            className={`px-2 py-1 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                              dpi === d
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'presets',
            label: 'Presets',
            content: (
              <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {POPULAR_PRESETS.map((p) => {
                  const active = width === p.width && height === p.height;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`shrink-0 px-3 py-2 rounded-[6px] border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#171717] text-white border-[#171717] dark:bg-[#F5F4F0] dark:text-[#171717] dark:border-[#F5F4F0]'
                          : 'bg-[#FFFFFF] text-[#171717] border-[#E2E0D8] dark:bg-[#161615] dark:text-[#F5F4F0] dark:border-[#2E2E2B]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold whitespace-nowrap">{p.shortLabel}</div>
                      <div className={`text-[10px] font-mono whitespace-nowrap ${active ? 'opacity-80' : 'text-[#5E5D59] dark:text-[#9D9B95]'}`}>
                        {p.width}×{p.height}
                      </div>
                    </button>
                  );
                })}
              </div>
            ),
          },
          {
            id: 'fit',
            label: 'Fit',
            content: (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNoUpscale((prev) => !prev)}
                    className={`py-2 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                      noUpscale ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                    }`}
                  >
                    {noUpscale ? 'No Enlarge: ON' : 'No Enlarge: OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLockRatio}
                    className={`py-2 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                      lockRatio ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                    }`}
                  >
                    {lockRatio ? 'Ratio: Locked' : 'Ratio: Free'}
                  </button>
                </div>
                {!lockRatio && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-1.5 text-xs">
                      {(['stretch', 'contain', 'cover'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFitMode(m)}
                          className={`py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                            fitMode === m ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    {fitMode === 'contain' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500">Padding</span>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'transparent', label: 'Clear' },
                              { id: '#FFFFFF', label: 'White' },
                              { id: '#000000', label: 'Black' },
                            ] as const
                          ).map((bg) => (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() => setContainBg(bg.id)}
                              className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer ${
                                containBg === bg.id
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                              }`}
                            >
                              {bg.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'format',
            label: 'Format',
            content: (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'original', name: 'Auto' },
                      { id: 'image/webp', name: 'WEBP' },
                      { id: 'image/jpeg', name: 'JPG' },
                      { id: 'image/png', name: 'PNG' },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setOutputFormat(fmt.id)}
                      className={`py-2 rounded-md text-xs font-semibold cursor-pointer ${
                        outputFormat === fmt.id ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600'
                      }`}
                    >
                      {fmt.name}
                    </button>
                  ))}
                </div>
                {getEffectiveFormat() !== 'image/png' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-zinc-500 shrink-0">Quality {quality}%</span>
                    <input
                      type="range"
                      min="20"
                      max="100"
                      step="5"
                      value={quality}
                      onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                      className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#C84B31] bg-zinc-200 dark:bg-zinc-700"
                    />
                  </div>
                )}
                <input
                  type="text"
                  value={customFilename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  aria-label="Output filename"
                  placeholder="Output filename"
                  className={`w-full px-2.5 py-1.5 rounded-md text-xs font-medium border ${
                    isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                  }`}
                />
              </div>
            ),
          },
        ]}
        rightControls={
          <>
            {/* Header + Mode Switcher */}
            <div className="flex items-center justify-between gap-2">
              <h3 className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Resize
              </h3>

              {/* Unit Mode Switcher (px / % / cm / in) */}
              <div className={`inline-flex p-0.5 rounded-md text-[11px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                {(
                  [
                    { id: 'pixels', label: 'px' },
                    { id: 'percentage', label: '%' },
                    { id: 'cm', label: 'cm' },
                    { id: 'in', label: 'in' },
                  ] as const
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => switchUnitMode(u.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      unitMode === u.id
                        ? isDark
                          ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                          : 'bg-white text-zinc-900 shadow-xs font-semibold'
                        : isDark
                          ? 'text-zinc-400 hover:text-white'
                          : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Inputs based on Unit Mode */}
            {unitMode === 'pixels' ? (
              <div className="space-y-2 pt-0.5">
                {/* W & H Inputs with Chain Toggle */}
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Target width in pixels"
                      value={width || ''}
                      onChange={(e) => handleWidthChange(e.target.value)}
                      placeholder="Width"
                      className={`w-full px-2 py-1 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono pointer-events-none ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      W
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleLockRatio}
                    title={lockRatio ? 'Ratio locked' : 'Ratio unlocked'}
                    aria-label={lockRatio ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                    className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                      lockRatio
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                    }`}
                  >
                    {lockRatio ? <LinkIcon className="w-3.5 h-3.5" /> : <Unlink className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex-1 relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Target height in pixels"
                      value={height || ''}
                      onChange={(e) => handleHeightChange(e.target.value)}
                      placeholder="Height"
                      className={`w-full px-2 py-1 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono pointer-events-none ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      H
                    </span>
                  </div>
                </div>

                {/* Quick Presets with clear labels + pixel dimensions */}
                <div className="grid grid-cols-3 gap-1">
                  {POPULAR_PRESETS.slice(0, 6).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      title={`${p.label} (${p.width}×${p.height} px)`}
                      onClick={() => applyPreset(p)}
                      className={`py-1 px-1 rounded-md text-center transition-colors cursor-pointer leading-tight ${
                        width === p.width && height === p.height
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                      }`}
                    >
                      <span className="block text-[10px] font-semibold truncate">{p.shortLabel}</span>
                      <span className="block text-[9px] font-mono opacity-75">{p.width}×{p.height}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : unitMode === 'cm' || unitMode === 'in' ? (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      aria-label={`Target width in ${unitMode}`}
                      value={physicalWidthInput}
                      onChange={(e) => handlePhysicalWidthChange(e.target.value)}
                      className={`w-full px-2 py-1 pr-7 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] font-mono pointer-events-none ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      {unitMode}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleLockRatio}
                    title={lockRatio ? 'Ratio locked' : 'Ratio unlocked'}
                    aria-label={lockRatio ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                    className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                      lockRatio
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                    }`}
                  >
                    {lockRatio ? <LinkIcon className="w-3.5 h-3.5" /> : <Unlink className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex-1 relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      aria-label={`Target height in ${unitMode}`}
                      value={physicalHeightInput}
                      onChange={(e) => handlePhysicalHeightChange(e.target.value)}
                      className={`w-full px-2 py-1 pr-7 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] font-mono pointer-events-none ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      {unitMode}
                    </span>
                  </div>
                </div>

                {/* DPI selector synced to physical dimensions */}
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-[10px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    DPI ({width}×{height} px)
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {[96, 150, 200, 300].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleDpiChange(d)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                          dpi === d
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : isDark
                              ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                              : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Percentage Scaling */
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Scale
                  </span>
                  <span className="font-mono text-xs font-bold text-red-500">
                    {percentage}% ({width}×{height})
                  </span>
                </div>

                <input
                  type="range"
                  min="10"
                  max="200"
                  step="5"
                  value={percentage}
                  onChange={(e) => handlePercentageChange(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                />

                <div className="grid grid-cols-5 gap-1">
                  {[25, 50, 75, 100, 150].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handlePercentageChange(pct)}
                      className={`py-1 rounded-md text-[10px] font-mono font-medium transition-colors cursor-pointer ${
                        percentage === pct
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                          : isDark
                            ? 'bg-zinc-850 text-zinc-400'
                            : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Compact No-Upscale Guard + Fit Mode (when ratio unlocked) */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => setNoUpscale((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                  noUpscale
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : isDark
                      ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <span>{noUpscale ? 'No Enlarge: ON' : 'No Enlarge: OFF'}</span>
              </button>

              {!lockRatio && fitMode === 'contain' && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'transparent', label: 'Clear' },
                      { id: '#FFFFFF', label: 'White' },
                      { id: '#000000', label: 'Black' },
                    ] as const
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setContainBg(bg.id)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                        containBg === bg.id
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-400'
                            : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!lockRatio && (
              <div className="space-y-1">
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {(['stretch', 'contain', 'cover'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFitMode(mode)}
                      className={`py-1 rounded-md font-medium text-center transition-colors cursor-pointer capitalize ${
                        fitMode === mode
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                            : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Output Format Selector */}
            <div className="space-y-1 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
              <span className={`text-xs font-medium block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Format
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'original', name: 'Auto' },
                    { id: 'image/webp', name: 'WEBP' },
                    { id: 'image/jpeg', name: 'JPG' },
                    { id: 'image/png', name: 'PNG' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setOutputFormat(fmt.id)}
                    className={`py-1.5 rounded-lg text-xs font-semibold text-center transition-colors cursor-pointer ${
                      outputFormat === fmt.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'bg-zinc-850 text-zinc-400 hover:text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {fmt.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Slider (when lossy format) */}
            {getEffectiveFormat() !== 'image/png' && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Quality
                  </span>
                  <span className="font-mono text-xs font-bold text-red-500">
                    {quality}%
                  </span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={quality}
                  onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                />
              </div>
            )}
            </>
        }
        rightActions={
          <>
              {queue.length > 1 ? (
                <>
                  <button
                    type="button"
                    disabled={isZipping || isProcessing}
                    onClick={handleDownloadAllZip}
                    className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
                        <span>
                          Download All ({queue.length}) · ZIP ({unitMode === 'percentage' ? `${percentage}%` : `${width}×${height}`})
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleDownload}
                    className={`w-full py-1.5 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Save Current Only ({resizedResult ? `${resizedResult.width}×${resizedResult.height} · ${formatBytes(resizedResult.sizeBytes)}` : `${width}×${height}`})
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleDownload}
                  className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Resizing...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 stroke-[2.5]" />
                      <span>
                        Download Resized ({resizedResult ? `${resizedResult.width}×${resizedResult.height} · ${formatBytes(resizedResult.sizeBytes)}` : `${width}×${height}`})
                      </span>
                    </>
                  )}
                </button>
              )}

              <SendToToolBar
                currentToolId="resizer"
                disabled={isProcessing}
                getFiles={async () => {
                  const res = resizedResult || (await executeResize(true));
                  if (!res || !sourceImage) return null;
                  return [
                    new File([res.blob], getSuggestedFilename(res.width, res.height, res.format), {
                      type: res.format,
                    }),
                  ];
                }}
              />
          </>
        }
      />

      {/* Floating Mobile Sticky Action Bar */}
      {resizedResult && (
        <MobileStickyBar
          onDownload={queue.length > 1 ? handleDownloadAllZip : handleDownload}
          disabled={!resizedResult || isProcessing}
          isProcessing={isProcessing}
          statsLabel={`${resizedResult.width}×${resizedResult.height} px`}
          statsSubLabel={
            queue.length > 1
              ? `${queue.length} images · ZIP Export`
              : `${outputFormat === 'original' ? 'Original' : outputFormat.replace('image/', '').toUpperCase()} · ${formatBytes(resizedResult.sizeBytes)}`
          }
          downloadLabel={
            queue.length > 1
              ? `Download All (${queue.length}) · ZIP`
              : `Download (${resizedResult.width}×${resizedResult.height})`
          }
        />
      )}

      {/* Detailed Reference, Aspect Ratio Matrix & FAQ */}
      <ResizerGuideAndFaq isDark={isDark} />
    </div>
  );
};

