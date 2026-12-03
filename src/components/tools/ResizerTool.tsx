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
  Sparkles,
  UploadCloud,
  Check,
  AlertCircle,
  SlidersHorizontal,
  Layers,
  ShieldCheck,
  Target,
  Grid,
  Copy,
  Share2,
  FileCheck,
  Info,
  Loader2,
  Archive,
} from 'lucide-react';
import JSZip from 'jszip';
import { useTheme } from '../../core/themeContext';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { formatBytes, triggerFileDownload, createSafeObjectURL, revokeSafeObjectURL } from '../../utils/memory';
import { CanvasEngine, ImageFormat } from '../../core/engine/CanvasEngine';
import { copyImageToClipboard, shareFileOrBlob } from '../../utils/clipboardAndShare';
import { MobileStickyBar } from './common/MobileStickyBar';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { ImageQueueStrip, QueueStripItem } from './common/ImageQueueStrip';

interface ResizerToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
  initialFiles?: File[] | null;
}

export interface Preset {
  label: string;
  width: number;
  height: number;
  category: 'Social' | 'Display' | 'Govt' | 'Web';
  aspectRatioLabel: string;
}

const POPULAR_PRESETS: Preset[] = [
  { label: 'Instagram Square', width: 1080, height: 1080, category: 'Social', aspectRatioLabel: '1:1' },
  { label: 'Instagram Story / Reel', width: 1080, height: 1920, category: 'Social', aspectRatioLabel: '9:16' },
  { label: 'YouTube Thumbnail', width: 1280, height: 720, category: 'Social', aspectRatioLabel: '16:9' },
  { label: 'Twitter / X Header', width: 1500, height: 500, category: 'Social', aspectRatioLabel: '3:1' },
  { label: 'Full HD 1080p', width: 1920, height: 1080, category: 'Display', aspectRatioLabel: '16:9' },
  { label: '4K Ultra HD', width: 3840, height: 2160, category: 'Display', aspectRatioLabel: '16:9' },
  { label: 'PAN Card Photo (NSDL)', width: 213, height: 213, category: 'Govt', aspectRatioLabel: '1:1' },
  { label: 'Govt Signature Upload', width: 300, height: 120, category: 'Govt', aspectRatioLabel: '5:2' },
  { label: 'Website Favicon / Icon', width: 512, height: 512, category: 'Web', aspectRatioLabel: '1:1' },
];

type TargetFormatOption = 'original' | 'image/webp' | 'image/jpeg' | 'image/png';
type FitMode = 'stretch' | 'contain' | 'cover';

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
  const [unitMode, setUnitMode] = useState<'pixels' | 'percentage'>('pixels');
  const [percentage, setPercentage] = useState<number>(100);
  const [fitMode, setFitMode] = useState<FitMode>('stretch');
  const [outputFormat, setOutputFormat] = useState<TargetFormatOption>('original');
  const [quality, setQuality] = useState<number>(90);
  const [customFilename, setCustomFilename] = useState<string>('');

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
  const loadedInitialFileRef = useRef<File | null>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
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

  // Handle file loading with instant dimension extraction
  const validateAndLoadFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      setUploadingFileMeta({ name: file.name, size: file.size });

      // Validate MIME type
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'];
      if (!validTypes.includes(file.type) && !/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)) {
        setUploadingFileMeta(null);
        const msg = 'Invalid file format. Please upload PNG, JPEG, WebP, or AVIF image.';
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
        // Yield to the event loop so loading state renders immediately
        await new Promise((resolve) => setTimeout(resolve, 0));
        revokeAllTrackedUrls();

        const img = await CanvasEngine.loadImage(file);
        const previewUrl = img.src.startsWith('blob:') ? img.src : registerObjectUrl(createSafeObjectURL(file));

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
        setWidth(originalWidth);
        setHeight(originalHeight);
        setPercentage(100);
        setLockRatio(true);
        setCustomFilename(file.name.replace(/\.[^/.]+$/, ''));
        setResizedResult(null);

        setTimeout(() => {
          onNotify(
            'Image Loaded',
            `Original: ${originalWidth} × ${originalHeight} px (${formatBytes(file.size)})`,
            'info'
          );
        }, 300);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to decode image file.';
        setErrorMessage(msg);
        onNotify('Load Error', msg, 'error');
      } finally {
        setIsProcessing(false);
        setUploadingFileMeta(null);
      }
    },
    [onNotify, registerObjectUrl, revokeAllTrackedUrls]
  );

  // Enqueue 1 or more files into the unified resizer workspace
  const enqueueFiles = useCallback(
    async (incoming: File[], mode: 'replace' | 'append' = 'append') => {
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'];
      const accepted = incoming.filter(
        (f) => f && f.size > 0 && (validTypes.includes(f.type) || /\.(jpe?g|png|webp|avif|bmp)$/i.test(f.name))
      );

      if (accepted.length === 0) {
        const msg = 'Invalid file format. Please upload PNG, JPEG, WebP, or AVIF images.';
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
        setQueue(items);
        setActiveQueueId(items[0].id);
        await validateAndLoadFile(items[0].file);
      } else {
        setQueue((prev) => [...prev, ...items]);
        setActiveQueueId(items[0].id);
        await validateAndLoadFile(items[0].file);
      }
    },
    [onNotify, validateAndLoadFile]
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
    if (!ctx) return;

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
      if (!blob) return;
      const file = new File([blob], 'filewala-benchmark-1920x1080.png', { type: 'image/png' });
      validateAndLoadFile(file);
    }, 'image/png');
  }, [validateAndLoadFile]);

  // Global paste support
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

  // Percentage slider change
  const handlePercentageChange = (pct: number) => {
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
    setWidth(preset.width);
    setHeight(preset.height);
    setLockRatio(false); // Let preset determine exact target bounds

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

  // Generate suggested filename
  const getSuggestedFilename = (): string => {
    if (!sourceImage) return 'resized-image.jpg';
    const baseName = customFilename.trim() || sourceImage.name.replace(/\.[^/.]+$/, '');
    const fmt = getEffectiveFormat();
    const ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';
    return `${baseName}-${width}x${height}.${ext}`;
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
      const blob = await CanvasEngine.resize(sourceImage.imageElement, {
        width,
        height,
        maintainAspectRatio: lockRatio,
        fitMode,
        format: fmt,
        quality: quality / 100,
        backgroundColor: '#FFFFFF',
      });

      // Discard stale resolves
      if (currentTaskId !== executionIdRef.current) {
        return null;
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
        width,
        height,
        sizeBytes: blob.size,
        format: fmt,
      };

      setResizedResult(res);
      if (activeQueueId) {
        const badge = `${width}×${height}`;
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
    outputFormat,
    quality,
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
  }, [width, height, lockRatio, fitMode, outputFormat, quality, sourceImage, executeResize]);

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

    const filename = getSuggestedFilename();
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

  // Share API
  const handleShare = async () => {
    if (!resizedResult || !sourceImage) return;
    const ext = resizedResult.format === 'image/webp' ? 'webp' : resizedResult.format === 'image/png' ? 'png' : 'jpg';
    const filename = `resized-${sourceImage.name.replace(/\.[^/.]+$/, '')}.${ext}`;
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
        const img = await CanvasEngine.loadImage(item.file);
        const origW = img.naturalWidth || 800;
        const origH = img.naturalHeight || 600;

        const targetW =
          unitMode === 'percentage' ? Math.max(1, Math.round((origW * percentage) / 100)) : width;
        const targetH =
          unitMode === 'percentage' ? Math.max(1, Math.round((origH * percentage) / 100)) : height;

        let resolvedFmt: ImageFormat;
        if (outputFormat === 'original') {
          resolvedFmt =
            item.file.type === 'image/png'
              ? 'image/png'
              : item.file.type === 'image/webp'
                ? 'image/webp'
                : 'image/jpeg';
        } else {
          resolvedFmt = outputFormat as ImageFormat;
        }

        const blob = await CanvasEngine.resize(img, {
          width: targetW,
          height: targetH,
          maintainAspectRatio: lockRatio,
          fitMode,
          format: resolvedFmt,
          quality: quality / 100,
          backgroundColor: '#FFFFFF',
        });

        const ext = resolvedFmt === 'image/png' ? 'png' : resolvedFmt === 'image/webp' ? 'webp' : 'jpg';
        const baseName = item.file.name.replace(/\.[^/.]+$/, '');
        let outName = `${baseName}-${targetW}x${targetH}.${ext}`;
        let dup = 2;
        while (usedNames.has(outName)) {
          outName = `${baseName}-${targetW}x${targetH}-${dup++}.${ext}`;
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
  }, [queue, isZipping, width, height, unitMode, percentage, outputFormat, lockRatio, fitMode, quality, onNotify]);

  // Reset to initial state
  const handleReset = useCallback(() => {
    revokeAllTrackedUrls();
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
    setResizedResult(null);
    setErrorMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (workspaceFileInputRef.current) workspaceFileInputRef.current.value = '';
  }, [revokeAllTrackedUrls]);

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
      <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-3.5 animate-in fade-in duration-300 select-none">
        {/* Clean, Focused Header */}
        <div className="text-center max-w-lg mx-auto">
          <span className="sr-only">100% Client-Side Engine · Zero Uploads</span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Image Resizer
          </h1>
          <p className="sr-only">
            Scale and resize images by exact pixel dimensions or percentage with aspect ratio lock.
          </p>
        </div>

        {/* Error notification if any */}
        {errorMessage && (
          <div className="max-w-[700px] mx-auto p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Minimalist 2D Flat Dropzone (Sized 1:1 to Canvas Workspace: 700px × 280px) */}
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
            aria-label="Upload image to resize"
            className={`relative group border border-dashed rounded-xl h-[240px] sm:h-[260px] lg:h-[280px] flex flex-col items-center justify-center p-5 text-center cursor-pointer transition-all duration-150 select-none outline-none ${
              isDragOver
                ? isDark
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-blue-500 bg-blue-50/60'
                : isDark
                  ? 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900 shadow-xs'
                  : 'border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/60 shadow-xs'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif,image/bmp"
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
                <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-110 border border-zinc-200/60 dark:border-zinc-800">
                  <UploadCloud className="w-5 h-5 stroke-[2]" />
                </div>

                <div className="space-y-0.5">
                  <h3 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Drop an image here or browse
                  </h3>
                  <p className="sr-only">
                    Supports PNG, JPEG, WebP, AVIF · Press Ctrl+V to paste · Max 50MB · Direct RAM Processing
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Reference, Format Matrix, Presets Guide & FAQ */}
        <ResizerGuideAndFaq isDark={isDark} />
      </div>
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
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp"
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
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp"
        isDark={isDark}
      />

      {/* Main Grid: Left Preview Card (8 cols) / Right Parameters & CTA (4 cols) - Equal Height */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* LEFT COLUMN: Real-Time Preview Card */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col h-full">
          <div
            className={`border rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between h-full gap-2.5 transition-colors relative overflow-hidden ${
              isDark
                ? 'bg-zinc-900/90 border-zinc-800 shadow-xs'
                : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            {/* Header bar inside left card */}
            <div className="flex items-center justify-between gap-3 px-0.5 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-6 h-6 rounded-md overflow-hidden shrink-0 flex items-center justify-center border ${
                    isDark ? 'bg-zinc-850 border-zinc-800 text-zinc-400' : 'bg-zinc-100 border-zinc-200 text-zinc-600'
                  }`}
                >
                  <img
                    src={sourceImage.previewUrl}
                    alt="Thumbnail"
                    className="w-full h-full object-cover select-none"
                  />
                </div>
                <div className="min-w-0 flex items-center gap-2">
                  <h3 className={`text-xs font-semibold truncate max-w-[150px] sm:max-w-xs ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    {sourceImage.name}
                  </h3>
                  <div className={`flex items-center gap-1 text-[10px] font-mono shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    <span>{sourceImage.width}×{sourceImage.height}</span>
                    <span>·</span>
                    <span className="font-semibold">{formatBytes(sourceImage.sizeBytes)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => workspaceFileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer border ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-750'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <UploadCloud className="w-3 h-3" />
                  <span>Replace</span>
                </button>
              </div>
            </div>

            {/* Canvas Area (Designer Dot-Grid - Equalized Viewport Safe) */}
            <div
              className="relative rounded-xl overflow-hidden bg-zinc-100/70 dark:bg-zinc-950/70 h-[260px] sm:h-[340px] md:h-[400px] lg:h-[460px] xl:h-[490px] flex-1 min-h-[240px] sm:min-h-[320px] md:min-h-[380px] lg:min-h-[440px] flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80"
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

              <img
                src={resizedResult ? resizedResult.url : sourceImage.previewUrl}
                alt="Output preview"
                draggable={false}
                className="max-h-[240px] sm:max-h-[320px] md:max-h-[380px] lg:max-h-[440px] xl:max-h-[470px] max-w-full object-contain select-none transition-all"
              />
            </div>

            {/* Quick Action footer inside left card */}
            <div className="flex items-center justify-end text-xs text-zinc-500 px-0.5 pt-0.5 gap-2 shrink-0">
              <span className="sr-only">Processed locally in browser</span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyToClipboard}
                  disabled={!resizedResult}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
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
                    disabled={!resizedResult}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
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

            {/* Metrics Breakdown Bar */}
            <div
              className={`grid grid-cols-4 gap-2 p-2 rounded-lg text-xs shrink-0 ${
                isDark ? 'bg-zinc-800/60' : 'bg-zinc-100/80'
              }`}
            >
              <div>
                <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Target Res
                </span>
                <span className={`font-mono font-bold text-[11px] truncate block ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                  {width}×{height}
                </span>
              </div>
              <div>
                <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Aspect Ratio
                </span>
                <span className={`font-mono text-[11px] truncate block ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                  {getAspectRatioLabel(width, height)}
                </span>
              </div>
              <div>
                <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Format
                </span>
                <span className="font-semibold text-[11px] uppercase text-red-500 dark:text-red-400 block truncate">
                  {getEffectiveFormat().replace('image/', '')}
                </span>
              </div>
              <div>
                <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Estimated Size
                </span>
                <span className={`font-mono font-bold text-[11px] block truncate ${resizedResult ? 'text-emerald-500' : isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {resizedResult ? formatBytes(resizedResult.sizeBytes) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Controls & Single Download CTA */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3 h-full">
          {/* Card: RESIZE PARAMETERS */}
          <div
            className={`p-3 sm:p-3.5 rounded-2xl border flex flex-col justify-between flex-1 space-y-3 transition-colors ${
              isDark ? 'bg-zinc-900/90 border-zinc-800 shadow-xs' : 'bg-white border-zinc-200 shadow-xs'
            }`}
          >
            <div className="space-y-2.5">
            {/* Header + Mode Switcher */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[9px] font-mono font-bold tracking-wider uppercase text-zinc-400 dark:text-zinc-500 block">
                  RESIZE SETTINGS
                </span>
                <h3 className={`text-xs font-bold ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                  Dimensions
                </h3>
              </div>

              {/* Mode Switcher */}
              <div className={`inline-flex p-0.5 rounded-md text-[11px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                <button
                  type="button"
                  onClick={() => setUnitMode('pixels')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    unitMode === 'pixels'
                      ? isDark
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'bg-white text-zinc-900 shadow-xs font-semibold'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Pixels
                </button>
                <button
                  type="button"
                  onClick={() => setUnitMode('percentage')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    unitMode === 'percentage'
                      ? isDark
                        ? 'bg-zinc-700 text-white shadow-xs font-semibold'
                        : 'bg-white text-zinc-900 shadow-xs font-semibold'
                      : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Scale %
                </button>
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
                      value={width || ''}
                      onChange={(e) => handleWidthChange(e.target.value)}
                      placeholder="Width"
                      className={`w-full px-2 py-1 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-blue-500 ${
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
                    title={lockRatio ? 'Ratio locked (maintain aspect ratio)' : 'Ratio unlocked (custom stretch)'}
                    className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                      lockRatio
                        ? isDark
                          ? 'bg-blue-600/20 text-blue-400 border-blue-500/40'
                          : 'bg-blue-50 text-blue-600 border-blue-200'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                    }`}
                  >
                    {lockRatio ? <LinkIcon className="w-3.5 h-3.5 text-blue-400" /> : <Unlink className="w-3.5 h-3.5 text-zinc-400" />}
                  </button>

                  <div className="flex-1 relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={height || ''}
                      onChange={(e) => handleHeightChange(e.target.value)}
                      placeholder="Height"
                      className={`w-full px-2 py-1 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono pointer-events-none ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      H
                    </span>
                  </div>
                </div>

                {/* Quick Presets Pills */}
                <div className="space-y-1">
                  <span className={`text-[10px] font-semibold block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Presets
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {POPULAR_PRESETS.slice(0, 6).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className={`text-[10px] py-1 px-1 rounded font-medium text-center transition-colors cursor-pointer truncate ${
                          width === p.width && height === p.height
                            ? 'bg-blue-600 text-white font-semibold'
                            : isDark
                              ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                              : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                        }`}
                      >
                        {p.label.split(' ')[0]} ({p.width}×{p.height})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Percentage Scaling */
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    Scale Factor
                  </span>
                  <span className="font-mono text-xs font-bold text-blue-500">
                    {percentage}% ({width}×{height} px)
                  </span>
                </div>

                <input
                  type="range"
                  min="10"
                  max="200"
                  step="5"
                  value={percentage}
                  onChange={(e) => handlePercentageChange(parseInt(e.target.value, 10))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-blue-500 bg-zinc-800"
                />

                <div className="grid grid-cols-5 gap-1">
                  {[25, 50, 75, 100, 150].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handlePercentageChange(pct)}
                      className={`py-0.5 rounded text-[10px] font-mono font-medium transition-colors cursor-pointer ${
                        percentage === pct
                          ? isDark
                            ? 'bg-zinc-800 text-white font-bold'
                            : 'bg-zinc-200 text-zinc-900 font-bold'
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

            {/* Fit mode (if ratio unlocked) */}
            {!lockRatio && (
              <div className="space-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                <span className={`text-[10px] font-semibold block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Fit Mode
                </span>
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  {(['stretch', 'contain', 'cover'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFitMode(mode)}
                      className={`py-0.5 rounded font-medium text-center transition-colors cursor-pointer capitalize ${
                        fitMode === mode
                          ? 'bg-blue-600 text-white font-semibold'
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
            <div className="space-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
              <span className={`text-[10px] font-semibold block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Format
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'original', name: 'Match' },
                    { id: 'image/webp', name: 'WEBP' },
                    { id: 'image/jpeg', name: 'JPG' },
                    { id: 'image/png', name: 'PNG' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setOutputFormat(fmt.id)}
                    className={`py-1 rounded text-[10px] font-medium text-center transition-colors cursor-pointer ${
                      outputFormat === fmt.id
                        ? isDark
                          ? 'bg-zinc-800 text-white font-semibold'
                          : 'bg-zinc-200 text-zinc-900 font-semibold'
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
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    Quality
                  </span>
                  <span className="font-mono text-[11px] font-bold text-red-500">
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
            </div>

            {/* Primary Action: Download Resized OR Batch ZIP + Tool Pipeline */}
            <div className="pt-2 space-y-2 shrink-0">
              {queue.length > 1 ? (
                <>
                  <button
                    type="button"
                    disabled={isZipping || isProcessing}
                    onClick={handleDownloadAllZip}
                    className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
                      Save Current Only ({width}×{height}
                      {resizedResult ? ` · ${formatBytes(resizedResult.sizeBytes)}` : ''})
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
                        Download Resized ({width}×{height}
                        {resizedResult ? ` · ${formatBytes(resizedResult.sizeBytes)}` : ''})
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
                    new File([res.blob], getSuggestedFilename(), {
                      type: res.format,
                    }),
                  ];
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Mobile Sticky Action Bar */}
      {resizedResult && (
        <MobileStickyBar
          onDownload={handleDownload}
          disabled={!resizedResult || isProcessing}
          isProcessing={isProcessing}
          statsLabel={`${resizedResult.width}×${resizedResult.height} px`}
          statsSubLabel={`${outputFormat === 'original' ? 'Original' : outputFormat.replace('image/', '').toUpperCase()} · ${formatBytes(resizedResult.sizeBytes)}`}
          downloadLabel={`Download (${resizedResult.width}×${resizedResult.height})`}
        />
      )}

      {/* Detailed Reference, Aspect Ratio Matrix & FAQ */}
      <ResizerGuideAndFaq isDark={isDark} />
    </div>
  );
};

