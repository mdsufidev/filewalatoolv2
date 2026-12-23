'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Download,
  RefreshCw,
  Eye,
  UploadCloud,
  Circle,
} from 'lucide-react';
import { useTheme } from '../../core/themeContext';
import { useFileTransfer } from '../../core/fileTransferContext';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { formatBytes, triggerFileDownload, createSafeObjectURL } from '../../utils/memory';
import { convertHeicToJpeg } from '../../utils/heicHelper';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../utils/clipboardAndShare';
import { MobileStickyBar } from './common/MobileStickyBar';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';

interface CropRotateToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
  initialFiles?: File[] | null;
  customTitle?: string;
}

export type AspectPreset = 'free' | '1:1' | '4:5' | '16:9' | '9:16' | '4:3' | '3:2' | '35:45' | '21:9';
type OutputFormatOption = 'original' | 'image/webp' | 'image/jpeg' | 'image/png';

interface AspectPresetOption {
  id: AspectPreset;
  label: string;
  ratio: number | null; // width / height
  description: string;
}

const ASPECT_PRESETS: AspectPresetOption[] = [
  { id: 'free', label: 'Freeform', ratio: null, description: 'Custom unconstrained framing' },
  { id: '1:1', label: '1:1 Square', ratio: 1, description: 'Instagram post, avatars & icons' },
  { id: '4:5', label: '4:5 Portrait', ratio: 4 / 5, description: 'Instagram feed portrait framing' },
  { id: '16:9', label: '16:9 Video', ratio: 16 / 9, description: 'YouTube thumbnail, widescreen' },
  { id: '9:16', label: '9:16 Story', ratio: 9 / 16, description: 'Instagram Reels, Stories, TikTok' },
  { id: '4:3', label: '4:3 Standard', ratio: 4 / 3, description: 'Classic digital photos, tablets' },
  { id: '3:2', label: '3:2 Photo', ratio: 3 / 2, description: 'Classic 35mm DSLR photography' },
  { id: '35:45', label: 'Passport 35×45', ratio: 35 / 45, description: 'Passport & Govt form portrait ratio' },
  { id: '21:9', label: '21:9 Cinema', ratio: 21 / 9, description: 'Cinematic ultrawide banners' },
];

type DragHandleType = 'box' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w' | 'draw';

const getCursorForHandle = (handle: DragHandleType): string => {
  switch (handle) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'box':
      return 'grabbing';
    case 'draw':
      return 'crosshair';
  }
};

interface CropBox {
  x: number; // 0 to 1 normalized
  y: number; // 0 to 1 normalized
  w: number; // 0 to 1 normalized
  h: number; // 0 to 1 normalized
}

interface DragSession {
  handle: DragHandleType;
  startX: number;
  startY: number;
  startBox: CropBox;
  stageRect: {
    width: number;
    height: number;
    left: number;
    top: number;
  };
}

interface LoadedImage {
  file: File;
  name: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
  previewUrl: string;
  imageElement: HTMLImageElement;
}

/**
 * Standardized Schema-Matched Guide & Knowledge Base for Crop & Rotate
 */
const CropRotateGuideAndFaq: React.FC<{ isDark?: boolean }> = () => {
  return <ImageToolGuideSection toolId="crop-image" />;
};

export const CropRotateTool: React.FC<CropRotateToolProps> = ({
  onNotify,
  initialFile,
  initialFiles,
  customTitle,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { setActiveWorkingImage } = useFileTransfer();

  // Loaded Source Image
  const [sourceImage, setSourceImage] = useState<LoadedImage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [activeDragHandle, setActiveDragHandle] = useState<DragHandleType | null>(null);
  const [stageDisplaySize, setStageDisplaySize] = useState<{ width: number; height: number } | null>(null);

  // Geometric Transformation States
  const [rotation, setRotation] = useState<number>(0); // 0, 90, 180, 270
  const [straightenAngle, setStraightenAngle] = useState<number>(0); // -45 to +45 deg
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [aspectRatio, setAspectRatio] = useState<AspectPreset>('free');
  const [circleCrop, setCircleCrop] = useState<boolean>(false);
  const [showResultPreview, setShowResultPreview] = useState<boolean>(false);

  // Crop Box Coordinates (relative 0 to 1 based on transformed canvas)
  const [cropBox, setCropBox] = useState<CropBox>({
    x: 0.05,
    y: 0.05,
    w: 0.9,
    h: 0.9,
  });

  // Output Settings (default Auto preserves source format cleanly)
  const [outputFormat, setOutputFormat] = useState<OutputFormatOption>('original');
  const [quality, setQuality] = useState<number>(92);

  // Processing & Live Preview
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [uploadingFileMeta, setUploadingFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewSizeBytes, setPreviewSizeBytes] = useState<number | null>(null);
  const [lastCroppedBlob, setLastCroppedBlob] = useState<Blob | null>(null);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const currentSourceUrlRef = useRef<string | null>(null);
  const lastPreviewUrlRef = useRef<string | null>(null);
  const loadedInitialFileRef = useRef<File | null>(null);
  const executionIdRef = useRef<number>(0);
  const loadIdRef = useRef<number>(0);

  // Pointer drag session
  const dragStateRef = useRef<DragSession | null>(null);

  // Memory URL management
  const registerObjectUrl = useCallback((url: string) => {
    activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedUrl = useCallback((url: string | null | undefined) => {
    if (url && activeUrlsRef.current.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
      activeUrlsRef.current.delete(url);
    }
  }, []);

  const revokeAllTrackedUrls = useCallback(() => {
    activeUrlsRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    });
    activeUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      revokeAllTrackedUrls();
    };
  }, [revokeAllTrackedUrls]);

  // Transformed image dimensions (swaps width/height on 90° or 270°)
  const isSwapped = rotation === 90 || rotation === 270;
  const currentTransformedW = sourceImage
    ? isSwapped
      ? sourceImage.height
      : sourceImage.width
    : 1920;
  const currentTransformedH = sourceImage
    ? isSwapped
      ? sourceImage.width
      : sourceImage.height
    : 1080;

  // Pixel dimensions of current crop selection
  const cropPixelW = Math.max(1, Math.round(cropBox.w * currentTransformedW));
  const cropPixelH = Math.max(1, Math.round(cropBox.h * currentTransformedH));

  // Auto-inscribed cover scale when fine straightening so rotated corners never expose empty triangles
  const rad = (Math.abs(straightenAngle) * Math.PI) / 180;
  const coverScale =
    rad === 0 || currentTransformedW <= 0 || currentTransformedH <= 0
      ? 1
      : Math.max(
          (currentTransformedW * Math.cos(rad) + currentTransformedH * Math.sin(rad)) / currentTransformedW,
          (currentTransformedW * Math.sin(rad) + currentTransformedH * Math.cos(rad)) / currentTransformedH
        );

  const getEffectiveFormat = useCallback((): 'image/png' | 'image/jpeg' | 'image/webp' => {
    if (outputFormat === 'original') {
      if (sourceImage?.format === 'image/png') return 'image/png';
      if (sourceImage?.format === 'image/webp') return 'image/webp';
      return 'image/jpeg';
    }
    return outputFormat;
  }, [outputFormat, sourceImage]);

  const getSuggestedFilename = useCallback(
    (resolvedFmt?: string): string => {
      if (!sourceImage) return 'cropped-image.jpg';
      const fallbackBase = sourceImage.name.replace(/\.[^/.]+$/, '');
      const rawCustom = customFilename.trim();
      const cleanBase = (rawCustom || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
      const fmt = resolvedFmt || getEffectiveFormat();
      const ext = fmt === 'image/png' ? 'png' : fmt === 'image/webp' ? 'webp' : 'jpg';
      return rawCustom && rawCustom !== fallbackBase
        ? `${cleanBase}.${ext}`
        : `${cleanBase}-cropped-${cropPixelW}x${cropPixelH}.${ext}`;
    },
    [sourceImage, customFilename, getEffectiveFormat, cropPixelW, cropPixelH]
  );

  // Render transformed image directly onto stage canvas buffer
  useEffect(() => {
    const canvas = stageCanvasRef.current;
    if (!canvas || !sourceImage || showResultPreview) return;

    canvas.width = currentTransformedW;
    canvas.height = currentTransformedH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, currentTransformedW, currentTransformedH);

    ctx.save();
    ctx.translate(currentTransformedW / 2, currentTransformedH / 2);
    ctx.rotate(((rotation + straightenAngle) * Math.PI) / 180);
    ctx.scale(coverScale * (flipH ? -1 : 1), coverScale * (flipV ? -1 : 1));
    const img = sourceImage.imageElement;
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();
  }, [sourceImage, showResultPreview, currentTransformedW, currentTransformedH, rotation, straightenAngle, coverScale, flipH, flipV, stageDisplaySize]);

  // Build an in-memory transformed canvas (rotated, straightened and flipped) for crop exports
  const renderTransformedCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!sourceImage) return null;

    const img = sourceImage.imageElement;
    const canvas = document.createElement('canvas');
    canvas.width = currentTransformedW;
    canvas.height = currentTransformedH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.translate(currentTransformedW / 2, currentTransformedH / 2);
    ctx.rotate(((rotation + straightenAngle) * Math.PI) / 180);
    ctx.scale(coverScale * (flipH ? -1 : 1), coverScale * (flipV ? -1 : 1));
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    return canvas;
  }, [sourceImage, currentTransformedW, currentTransformedH, rotation, straightenAngle, coverScale, flipH, flipV]);

  // Snap crop box to ratio when aspect preset or image orientation changes
  const applyAspectPreset = useCallback(
    (presetId: AspectPreset, silent: boolean = false) => {
      setAspectRatio(presetId);
      if (presetId !== '1:1') {
        setCircleCrop(false);
      }
      const preset = ASPECT_PRESETS.find((p) => p.id === presetId);
      if (!preset || preset.ratio === null) {
        return;
      }

      const rNorm = preset.ratio * (currentTransformedH / currentTransformedW);

      let newW: number;
      let newH: number;

      if (rNorm >= 1) {
        newW = 0.9;
        newH = newW / rNorm;
        if (newH > 0.9) {
          newH = 0.9;
          newW = newH * rNorm;
        }
      } else {
        newH = 0.9;
        newW = newH * rNorm;
        if (newW > 0.9) {
          newW = 0.9;
          newH = newW / rNorm;
        }
      }

      newW = Math.max(0.05, Math.min(1, newW));
      newH = Math.max(0.05, Math.min(1, newH));

      setCropBox({
        x: Math.max(0, (1 - newW) / 2),
        y: Math.max(0, (1 - newH) / 2),
        w: newW,
        h: newH,
      });

      if (!silent) {
        onNotify('Aspect Ratio Snapped', `${preset.label} (${preset.description})`, 'info');
      }
    },
    [currentTransformedW, currentTransformedH, onNotify]
  );

  // Re-adjust crop box when rotation alters canvas aspect ratio
  useEffect(() => {
    if (!sourceImage) return;
    if (aspectRatio !== 'free') {
      applyAspectPreset(aspectRatio, true);
    } else {
      setCropBox((prev) => ({
        x: Math.max(0, Math.min(0.95, prev.x)),
        y: Math.max(0, Math.min(0.95, prev.y)),
        w: Math.max(0.05, Math.min(1 - prev.x, prev.w)),
        h: Math.max(0.05, Math.min(1 - prev.y, prev.h)),
      }));
    }
  }, [rotation, sourceImage, aspectRatio, applyAspectPreset]);

  // Generate live preview of the cropped area and resolve directly with Blob
  const updateCropPreview = useCallback(async (): Promise<Blob | null> => {
    if (!sourceImage) return null;

    const currentTaskId = ++executionIdRef.current;
    const transformedCanvas = renderTransformedCanvas();
    if (!transformedCanvas) return null;

    const cropX = Math.max(0, Math.round(cropBox.x * transformedCanvas.width));
    const cropY = Math.max(0, Math.round(cropBox.y * transformedCanvas.height));
    const cropW = Math.max(1, Math.min(transformedCanvas.width - cropX, Math.round(cropBox.w * transformedCanvas.width)));
    const cropH = Math.max(1, Math.min(transformedCanvas.height - cropY, Math.round(cropBox.h * transformedCanvas.height)));

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = cropW;
    finalCanvas.height = cropH;

    const ctx = finalCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const resolvedFormat = getEffectiveFormat();

    // Fill white background for JPEG so transparent areas don't turn black
    if (resolvedFormat === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cropW, cropH);
    }

    if (circleCrop) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cropW / 2, cropH / 2, Math.min(cropW, cropH) / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
    }

    ctx.drawImage(
      transformedCanvas,
      cropX,
      cropY,
      cropW,
      cropH,
      0,
      0,
      cropW,
      cropH
    );

    if (circleCrop) {
      ctx.restore();
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      finalCanvas.toBlob(
        (b) => resolve(b),
        resolvedFormat,
        resolvedFormat === 'image/png' ? undefined : quality / 100
      );
    });

    if (!blob || currentTaskId !== executionIdRef.current) {
      return null;
    }

    if (lastPreviewUrlRef.current) {
      revokeTrackedUrl(lastPreviewUrlRef.current);
    }
    const url = registerObjectUrl(createSafeObjectURL(blob));
    lastPreviewUrlRef.current = url;
    setPreviewBlobUrl(url);
    setPreviewSizeBytes(blob.size);
    setLastCroppedBlob(blob);
    return blob;
  }, [sourceImage, renderTransformedCanvas, cropBox, getEffectiveFormat, circleCrop, quality, registerObjectUrl, revokeTrackedUrl]);

  // Debounce live preview update when crop box, rotation, straighten, circle, or format changes
  useEffect(() => {
    if (!sourceImage) return;

    const timer = setTimeout(() => {
      requestAnimationFrame(() => {
        void updateCropPreview();
      });
    }, 240);

    return () => clearTimeout(timer);
  }, [cropBox, rotation, straightenAngle, flipH, flipV, circleCrop, outputFormat, quality, sourceImage, updateCropPreview]);

  // File loading with HEIC support & race guard
  const validateAndLoadFile = useCallback(
    async (file: File, existingLoadId?: number) => {
      const currentLoadId = existingLoadId ?? ++loadIdRef.current;
      setErrorMessage(null);
      setUploadingFileMeta({ name: file.name, size: file.size });

      const isHeic =
        file.name.toLowerCase().endsWith('.heic') ||
        file.name.toLowerCase().endsWith('.heif') ||
        file.type.toLowerCase().includes('heic') ||
        file.type.toLowerCase().includes('heif');

      if (isHeic) {
        setIsProcessing(true);
        try {
          const jpegBlob = await convertHeicToJpeg(file);
          if (currentLoadId !== loadIdRef.current) return;
          const convertedFile = new File(
            [jpegBlob],
            file.name.replace(/\.(heic|heif)$/i, '.jpg'),
            { type: 'image/jpeg' }
          );
          await validateAndLoadFile(convertedFile, currentLoadId);
        } catch (err: unknown) {
          if (currentLoadId !== loadIdRef.current) return;
          setUploadingFileMeta(null);
          setIsProcessing(false);
          const msg = err instanceof Error ? err.message : 'Failed to decode iPhone HEIC photo.';
          setErrorMessage(msg);
          onNotify('HEIC Decode Failed', msg, 'error');
        }
        return;
      }

      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif', 'image/bmp'];
      if (!validTypes.includes(file.type.toLowerCase()) && !/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)) {
        setUploadingFileMeta(null);
        const msg = 'Unsupported file format. Please upload JPG, PNG, WebP, AVIF, BMP, or HEIC image.';
        setErrorMessage(msg);
        onNotify('Invalid File', msg, 'error');
        return;
      }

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
        const url = registerObjectUrl(createSafeObjectURL(file));

        if (currentLoadId !== loadIdRef.current) {
          revokeTrackedUrl(url);
          return;
        }

        if (currentSourceUrlRef.current && currentSourceUrlRef.current !== url) {
          revokeTrackedUrl(currentSourceUrlRef.current);
        }
        if (lastPreviewUrlRef.current) {
          revokeTrackedUrl(lastPreviewUrlRef.current);
        }
        currentSourceUrlRef.current = url;
        lastPreviewUrlRef.current = null;

        const meta: LoadedImage = {
          file,
          name: file.name,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          sizeBytes: file.size,
          format: file.type || 'image/jpeg',
          previewUrl: url,
          imageElement: img,
        };

        setActiveWorkingImage([file]);
        setSourceImage(meta);
        setCustomFilename(file.name.replace(/\.[^/.]+$/, ''));
        setRotation(0);
        setStraightenAngle(0);
        setFlipH(false);
        setFlipV(false);
        setAspectRatio('free');
        setCircleCrop(false);
        setShowResultPreview(false);
        setCropBox({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
        setLastCroppedBlob(null);
        setPreviewBlobUrl(null);
        setPreviewSizeBytes(null);
        dragStateRef.current = null;
        setActiveDragHandle(null);
        setStageDisplaySize(null);
      } catch (err: any) {
        if (currentLoadId !== loadIdRef.current) return;
        const msg = err?.message || 'Failed to decode image file.';
        setErrorMessage(msg);
        onNotify('Load Error', msg, 'error');
      } finally {
        if (currentLoadId === loadIdRef.current) {
          setIsProcessing(false);
          setUploadingFileMeta(null);
        }
      }
    },
    [onNotify, registerObjectUrl, revokeTrackedUrl]
  );

  // Sample Benchmark Image loader
  const handleLoadSample = useCallback(() => {
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 1920;
    sampleCanvas.height = 1080;
    const ctx = sampleCanvas.getContext('2d');
    if (!ctx) return;

    // Dark sleek gradient
    const grad = ctx.createLinearGradient(0, 0, 1920, 1080);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.4, '#0F172A');
    grad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1920, 1080);

    // Rule of thirds reference lines
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(640, 0);
    ctx.lineTo(640, 1080);
    ctx.moveTo(1280, 0);
    ctx.lineTo(1280, 1080);
    ctx.moveTo(0, 360);
    ctx.lineTo(1920, 360);
    ctx.moveTo(0, 720);
    ctx.lineTo(1920, 720);
    ctx.stroke();

    // Geometric rings
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(960, 540, 80 + i * 50, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(129, 140, 248, ${0.35 - i * 0.04})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('FileWala Crop & Rotate Benchmark', 200, 520);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '26px sans-serif';
    ctx.fillText('1920 × 1080 · High Precision Interactive Test Image', 200, 570);

    sampleCanvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], 'filewala-crop-sample.png', { type: 'image/png' });
      validateAndLoadFile(file);
    }, 'image/png');
  }, [validateAndLoadFile]);

  // Global clipboard paste listener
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

  // Handle incoming initialFile / initialFiles from drag-and-drop or tool selector
  useEffect(() => {
    const incoming = initialFile || (initialFiles && initialFiles.length > 0 ? initialFiles[0] : null);
    if (incoming && incoming !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = incoming;
      void validateAndLoadFile(incoming);
    }
  }, [initialFile, initialFiles, validateAndLoadFile]);

  // Drag-and-drop on active workspace to replace photo quickly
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
      void validateAndLoadFile(e.dataTransfer.files[0]);
    }
  };

  // Rotation, Straighten & Circle operations
  const handleRotateClockwise = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleRotateCounterClockwise = () => {
    setRotation((prev) => (prev - 90 + 360) % 360);
  };

  const handleToggleFlipH = () => {
    setFlipH((prev) => !prev);
  };

  const handleToggleFlipV = () => {
    setFlipV((prev) => !prev);
  };

  const handleToggleCircleCrop = () => {
    setCircleCrop((prev) => {
      const next = !prev;
      if (next) {
        applyAspectPreset('1:1', true);
        if (getEffectiveFormat() === 'image/jpeg') {
          setOutputFormat('image/png');
        }
      }
      return next;
    });
  };

  // Reset crop & orientation adjustments while staying on current image
  const handleResetAdjustments = () => {
    setRotation(0);
    setStraightenAngle(0);
    setFlipH(false);
    setFlipV(false);
    setAspectRatio('free');
    setCircleCrop(false);
    setShowResultPreview(false);
    setCropBox({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
  };

  // Center crop selection
  const handleCenterCrop = () => {
    setCropBox((prev) => ({
      ...prev,
      x: Math.max(0, (1 - prev.w) / 2),
      y: Math.max(0, (1 - prev.h) / 2),
    }));
    onNotify('Centered', 'Crop box centered on image', 'info');
  };

  // Maximize / Fit to image
  const handleFitToImage = () => {
    if (aspectRatio === 'free') {
      setCropBox({ x: 0.02, y: 0.02, w: 0.96, h: 0.96 });
    } else {
      applyAspectPreset(aspectRatio);
    }
    onNotify('Fit to Image', 'Crop box expanded to fill canvas', 'info');
  };

  // Compute exact fitted stage dimensions inside the canvas container (prevents small-image squish & aspect-ratio quirks)
  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container || !sourceImage || showResultPreview) return;

    const recomputeSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 60 || rect.height < 60) return;
      const style = window.getComputedStyle(container);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const availW = Math.max(60, rect.width - padX);
      const availH = Math.max(60, rect.height - padY);
      const scale = Math.min(availW / currentTransformedW, availH / currentTransformedH);
      const nextW = Math.max(60, Math.floor(currentTransformedW * scale));
      const nextH = Math.max(60, Math.floor(currentTransformedH * scale));
      setStageDisplaySize((prev) =>
        prev && prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    };

    recomputeSize();
    const rafId = requestAnimationFrame(recomputeSize);
    window.addEventListener('resize', recomputeSize);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => recomputeSize()) : null;
    observer?.observe(container);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', recomputeSize);
      observer?.disconnect();
    };
  }, [sourceImage, showResultPreview, currentTransformedW, currentTransformedH]);

  /* -------------------------------------------------------------
     POINTER DRAG ENGINE (GLOBAL WINDOW CAPTURE & CURSOR LOCK)
  ------------------------------------------------------------- */
  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    handle: DragHandleType
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dragStateRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...cropBox },
      stageRect: {
        width: rect.width,
        height: rect.height,
        left: rect.left,
        top: rect.top,
      },
    };
    setActiveDragHandle(handle);
  };

  useEffect(() => {
    if (!activeDragHandle) return;

    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = getCursorForHandle(activeDragHandle);

    const handleWindowPointerMove = (e: PointerEvent) => {
      const session = dragStateRef.current;
      if (!session) return;

      const { handle, startX, startY, startBox, stageRect } = session;
      const dx = (e.clientX - startX) / stageRect.width;
      const dy = (e.clientY - startY) / stageRect.height;

      const minNormW = Math.max(0.02, 24 / stageRect.width);
      const minNormH = Math.max(0.02, 24 / stageRect.height);

      // 0. Drawing a fresh crop box directly on darkened canvas outside current box
      if (handle === 'draw') {
        const pixelDist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (pixelDist < 5) return;

        const anchorX = Math.max(0, Math.min(1, (startX - stageRect.left) / stageRect.width));
        const anchorY = Math.max(0, Math.min(1, (startY - stageRect.top) / stageRect.height));
        const curX = Math.max(0, Math.min(1, (e.clientX - stageRect.left) / stageRect.width));
        const curY = Math.max(0, Math.min(1, (e.clientY - stageRect.top) / stageRect.height));

        const preset = ASPECT_PRESETS.find((p) => p.id === aspectRatio);
        const fixedRatio = preset && preset.ratio !== null ? preset.ratio : null;

        if (fixedRatio === null) {
          const x = Math.min(anchorX, curX);
          const y = Math.min(anchorY, curY);
          const w = Math.max(minNormW, Math.min(1 - x, Math.abs(curX - anchorX)));
          const h = Math.max(minNormH, Math.min(1 - y, Math.abs(curY - anchorY)));
          setCropBox({
            x: Math.min(x, 1 - w),
            y: Math.min(y, 1 - h),
            w,
            h,
          });
        } else {
          const rNorm = fixedRatio * (currentTransformedH / currentTransformedW);
          const dirX = curX >= anchorX ? 1 : -1;
          const dirY = curY >= anchorY ? 1 : -1;
          const maxAvailW = dirX > 0 ? 1 - anchorX : anchorX;
          const maxAvailH = dirY > 0 ? 1 - anchorY : anchorY;

          let targetW = Math.max(minNormW, Math.abs(curX - anchorX));
          let targetH = targetW / rNorm;
          if (Math.abs(curY - anchorY) * rNorm > targetW) {
            targetH = Math.max(minNormH, Math.abs(curY - anchorY));
            targetW = targetH * rNorm;
          }
          if (targetW > maxAvailW) {
            targetW = maxAvailW;
            targetH = targetW / rNorm;
          }
          if (targetH > maxAvailH) {
            targetH = maxAvailH;
            targetW = targetH * rNorm;
          }
          const finalW = Math.max(0.02, targetW);
          const finalH = Math.max(0.02, targetH);
          setCropBox({
            x: dirX > 0 ? anchorX : Math.max(0, anchorX - finalW),
            y: dirY > 0 ? anchorY : Math.max(0, anchorY - finalH),
            w: finalW,
            h: finalH,
          });
        }
        return;
      }

      // 1. Moving the entire box
      if (handle === 'box') {
        const maxX = 1 - startBox.w;
        const maxY = 1 - startBox.h;
        const newX = Math.max(0, Math.min(maxX, startBox.x + dx));
        const newY = Math.max(0, Math.min(maxY, startBox.y + dy));
        setCropBox((prev) => ({ ...prev, x: newX, y: newY }));
        return;
      }

      const preset = ASPECT_PRESETS.find((p) => p.id === aspectRatio);
      const fixedRatio = preset && preset.ratio !== null ? preset.ratio : null;

      if (fixedRatio === null) {
        // 2. FREEFORM RESIZING (Strict edge-anchored clamping so fast drags never stick mid-air)
        const rightEdge = startBox.x + startBox.w;
        const bottomEdge = startBox.y + startBox.h;

        let newX = startBox.x;
        let newY = startBox.y;
        let newW = startBox.w;
        let newH = startBox.h;

        if (handle.includes('e')) {
          newW = Math.max(minNormW, Math.min(1 - startBox.x, startBox.w + dx));
        }
        if (handle.includes('w')) {
          const clampedLeft = Math.max(0, Math.min(rightEdge - minNormW, startBox.x + dx));
          newX = clampedLeft;
          newW = rightEdge - clampedLeft;
        }
        if (handle.includes('s')) {
          newH = Math.max(minNormH, Math.min(1 - startBox.y, startBox.h + dy));
        }
        if (handle.includes('n')) {
          const clampedTop = Math.max(0, Math.min(bottomEdge - minNormH, startBox.y + dy));
          newY = clampedTop;
          newH = bottomEdge - clampedTop;
        }

        setCropBox({ x: newX, y: newY, w: newW, h: newH });
      } else {
        // 3. FIXED ASPECT RATIO RESIZING
        const rNorm = fixedRatio * (currentTransformedH / currentTransformedW);
        const effMinW = Math.min(0.9, Math.max(minNormW, minNormH * rNorm));

        let newX = startBox.x;
        let newY = startBox.y;
        let newW = startBox.w;
        let newH = startBox.h;

        if (handle === 'se') {
          let targetW = Math.max(effMinW, startBox.w + dx);
          let targetH = targetW / rNorm;
          if (startBox.x + targetW > 1) {
            targetW = 1 - startBox.x;
            targetH = targetW / rNorm;
          }
          if (startBox.y + targetH > 1) {
            targetH = 1 - startBox.y;
            targetW = targetH * rNorm;
          }
          newW = Math.max(effMinW, targetW);
          newH = newW / rNorm;
        } else if (handle === 'sw') {
          const anchorRight = startBox.x + startBox.w;
          let targetW = Math.max(effMinW, startBox.w - dx);
          let targetH = targetW / rNorm;
          if (anchorRight - targetW < 0) {
            targetW = anchorRight;
            targetH = targetW / rNorm;
          }
          if (startBox.y + targetH > 1) {
            targetH = 1 - startBox.y;
            targetW = targetH * rNorm;
          }
          newW = Math.max(effMinW, targetW);
          newH = newW / rNorm;
          newX = Math.max(0, anchorRight - newW);
        } else if (handle === 'ne') {
          const anchorBottom = startBox.y + startBox.h;
          let targetW = Math.max(effMinW, startBox.w + dx);
          let targetH = targetW / rNorm;
          if (startBox.x + targetW > 1) {
            targetW = 1 - startBox.x;
            targetH = targetW / rNorm;
          }
          if (anchorBottom - targetH < 0) {
            targetH = anchorBottom;
            targetW = targetH * rNorm;
          }
          newW = Math.max(effMinW, targetW);
          newH = newW / rNorm;
          newY = Math.max(0, anchorBottom - newH);
        } else if (handle === 'nw') {
          const anchorRight = startBox.x + startBox.w;
          const anchorBottom = startBox.y + startBox.h;
          let targetW = Math.max(effMinW, startBox.w - dx);
          let targetH = targetW / rNorm;
          if (anchorRight - targetW < 0) {
            targetW = anchorRight;
            targetH = targetW / rNorm;
          }
          if (anchorBottom - targetH < 0) {
            targetH = anchorBottom;
            targetW = targetH * rNorm;
          }
          newW = Math.max(effMinW, targetW);
          newH = newW / rNorm;
          newX = Math.max(0, anchorRight - newW);
          newY = Math.max(0, anchorBottom - newH);
        } else if (handle === 'e' || handle === 'w') {
          const change = handle === 'e' ? dx : -dx;
          let targetW = Math.max(effMinW, startBox.w + change);
          let targetH = targetW / rNorm;
          if (targetH > 1) {
            targetH = 1;
            targetW = targetH * rNorm;
          }
          if (handle === 'e' && startBox.x + targetW > 1) {
            targetW = 1 - startBox.x;
            targetH = targetW / rNorm;
          }
          if (handle === 'w' && startBox.x + startBox.w - targetW < 0) {
            targetW = startBox.x + startBox.w;
            targetH = targetW / rNorm;
          }
          newW = Math.max(effMinW, targetW);
          newH = newW / rNorm;
          if (handle === 'w') {
            newX = Math.max(0, startBox.x + startBox.w - newW);
          }
          const centerY = startBox.y + startBox.h / 2;
          newY = Math.max(0, Math.min(1 - newH, centerY - newH / 2));
        } else if (handle === 's' || handle === 'n') {
          const change = handle === 's' ? dy : -dy;
          let targetH = Math.max(effMinW / rNorm, startBox.h + change);
          let targetW = targetH * rNorm;
          if (targetW > 1) {
            targetW = 1;
            targetH = targetW / rNorm;
          }
          if (handle === 's' && startBox.y + targetH > 1) {
            targetH = 1 - startBox.y;
            targetW = targetH * rNorm;
          }
          if (handle === 'n' && startBox.y + startBox.h - targetH < 0) {
            targetH = startBox.y + startBox.h;
            targetW = targetH * rNorm;
          }
          newH = Math.max(effMinW / rNorm, targetH);
          newW = newH * rNorm;
          if (handle === 'n') {
            newY = Math.max(0, startBox.y + startBox.h - newH);
          }
          const centerX = startBox.x + startBox.w / 2;
          newX = Math.max(0, Math.min(1 - newW, centerX - newW / 2));
        }

        const clampedW = Math.min(1, Math.max(0.02, newW));
        const clampedH = Math.min(1, Math.max(0.02, newH));
        setCropBox({
          x: Math.max(0, Math.min(1 - clampedW, newX)),
          y: Math.max(0, Math.min(1 - clampedH, newY)),
          w: clampedW,
          h: clampedH,
        });
      }
    };

    const endDragSession = () => {
      dragStateRef.current = null;
      setActiveDragHandle(null);
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', endDragSession);
    window.addEventListener('pointercancel', endDragSession);
    window.addEventListener('blur', endDragSession);

    return () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', endDragSession);
      window.removeEventListener('pointercancel', endDragSession);
      window.removeEventListener('blur', endDragSession);
    };
  }, [activeDragHandle, aspectRatio, currentTransformedW, currentTransformedH]);

  // Download Cropped & Rotated Image (resolves fresh Blob directly if debounce hasn't committed yet)
  const handleDownload = async () => {
    const blob = lastCroppedBlob || (await updateCropPreview());
    if (!blob || !sourceImage) {
      onNotify('Download Error', 'No image ready for export', 'error');
      return;
    }

    const filename = getSuggestedFilename(blob.type || getEffectiveFormat());
    triggerFileDownload(blob, filename);
    onNotify(
      'Download Started',
      `Saved ${filename} (${cropPixelW} × ${cropPixelH} px · ${formatBytes(blob.size)})`,
      'success'
    );
  };

  const handleCopyImage = async () => {
    const blob = lastCroppedBlob || (await updateCropPreview());
    if (!blob) {
      onNotify('Copy Failed', 'No image ready to copy.', 'error');
      return;
    }
    const ok = await copyImageToClipboard(blob, { width: cropPixelW, height: cropPixelH });
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify('Copy Failed', ok.error || 'Your browser could not copy image directly to clipboard.', 'error');
    }
  };

  const handleShareImage = async () => {
    const blob = lastCroppedBlob || (await updateCropPreview());
    if (!blob || !sourceImage) {
      onNotify('Share Failed', 'No image ready to share.', 'error');
      return;
    }
    const filename = getSuggestedFilename(blob.type || getEffectiveFormat());
    const shared = await shareFileOrBlob({
      blob,
      filename,
      title: 'Cropped Image',
      text: 'Cropped image created with FileWala.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Image shared successfully.', 'success');
    }
  };

  // Full reset back to dropzone
  const handleFullReset = useCallback(() => {
    ++loadIdRef.current;
    ++executionIdRef.current;
    revokeAllTrackedUrls();
    setActiveWorkingImage(null);
    currentSourceUrlRef.current = null;
    lastPreviewUrlRef.current = null;
    loadedInitialFileRef.current = null;
    setSourceImage(null);
    setCustomFilename('');
    setPreviewBlobUrl(null);
    setPreviewSizeBytes(null);
    setLastCroppedBlob(null);
    setErrorMessage(null);
    setUploadingFileMeta(null);
    setIsProcessing(false);
    setCircleCrop(false);
    setStraightenAngle(0);
    setShowResultPreview(false);
    dragStateRef.current = null;
    setActiveDragHandle(null);
    setStageDisplaySize(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [revokeAllTrackedUrls, setActiveWorkingImage]);

  // Global Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'r' || e.key === 'R') {
        if (sourceImage) {
          e.preventDefault();
          handleRotateClockwise();
          return;
        }
      }

      if (e.key === 'd' || e.key === 'D') {
        if (sourceImage) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }

      if (e.key === 'Enter') {
        if (sourceImage) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sourceImage, handleDownload, handleRotateClockwise, handleFullReset, onNotify]);

  /* -------------------------------------------------------------
     RENDER: EMPTY STATE (DROPZONE & WORKFLOW BANNER)
  ------------------------------------------------------------- */
  if (!sourceImage) {
    return (
      <ImageDropzoneShell
        title={customTitle || 'Crop & Rotate Tool'}
        srSubtitle="Crop images with custom aspect ratios, rotate 90°, straighten, circle-cut, and flip in-browser."
        ariaLabel="Upload image to crop and rotate"
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,.heic,.heif"
        isDark={isDark}
        isBusy={Boolean(uploadingFileMeta || isProcessing)}
        busyFilename={uploadingFileMeta?.name}
        errorMessage={errorMessage}
        onFilesSelected={(files) => {
          if (files[0]) void validateAndLoadFile(files[0]);
        }}
      >
        <CropRotateGuideAndFaq isDark={isDark} />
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
      {/* Hidden file input for changing image */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,.heic,.heif"
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            void validateAndLoadFile(e.target.files[0]);
          }
        }}
      />

      {isWorkspaceDragOver && (
        <div className="absolute inset-0 z-50 rounded-[6px] border-2 border-dashed border-[#C84B31] bg-zinc-950/85 backdrop-blur-xs flex flex-col items-center justify-center space-y-3 pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center border border-red-500/30">
            <UploadCloud className="w-6 h-6 stroke-[2]" />
          </div>
          <div className="text-center space-y-1">
            <h4 className="text-sm font-bold text-white">Drop image to replace</h4>
            <p className="text-xs text-zinc-400">Processed 100% locally in browser RAM</p>
          </div>
        </div>
      )}

      {/* Compact Top Workbench Header (New returns to dropzone cleanly) */}
      <WorkbenchHeader
        title={customTitle || 'Crop & Rotate Tool'}
        onReset={handleFullReset}
        onReplace={() => fileInputRef.current?.click()}
        replaceLabel="Change image"
      />

      {/* Main Grid: Unified lg:h-[550px] Left Stage & Fixed-Height Right Panel */}
      <ImageWorkbenchFrame
        isDark={isDark}
        thumbnailSrc={sourceImage.previewUrl}
        filename={customFilename}
        onFilenameChange={setCustomFilename}
        metaText={
          <>
            <span>{sourceImage.width} × {sourceImage.height} px</span>
            <span>·</span>
            <span className="font-semibold">{formatBytes(sourceImage.sizeBytes)}</span>
          </>
        }
        headerAction={
          <button
            type="button"
            onClick={handleResetAdjustments}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
              isDark
                ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <RefreshCw className="w-3 h-3 text-zinc-500" />
            <span>Reset Crop</span>
          </button>
        }
        canvasClassName="p-0"
        canvasContent={
          showResultPreview && previewBlobUrl ? (
            <div className="w-full h-full flex items-center justify-center p-3 sm:p-4">
              <div
                className="max-h-full max-w-full rounded-lg overflow-hidden shadow-sm flex items-center justify-center"
                style={
                  circleCrop || getEffectiveFormat() !== 'image/jpeg'
                    ? {
                        backgroundImage: `linear-gradient(45deg, ${isDark ? '#27272a' : '#e4e4e7'} 25%, transparent 25%), linear-gradient(-45deg, ${isDark ? '#27272a' : '#e4e4e7'} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${isDark ? '#27272a' : '#e4e4e7'} 75%), linear-gradient(-45deg, transparent 75%, ${isDark ? '#27272a' : '#e4e4e7'} 75%)`,
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                      }
                    : undefined
                }
              >
                <img
                  src={previewBlobUrl}
                  alt="Cropped result preview"
                  draggable={false}
                  className="w-full h-full max-h-full max-w-full object-contain select-none"
                />
              </div>
            </div>
          ) : (
            <div
              ref={stageContainerRef}
              className="w-full h-full flex items-center justify-center p-3 sm:p-4"
            >
              <div
                ref={stageRef}
                onPointerDown={(e) => handlePointerDown(e, 'draw')}
                className="relative select-none touch-none"
                style={{
                  width: stageDisplaySize ? `${stageDisplaySize.width}px` : undefined,
                  height: stageDisplaySize ? `${stageDisplaySize.height}px` : undefined,
                  aspectRatio: stageDisplaySize ? undefined : `${currentTransformedW} / ${currentTransformedH}`,
                  maxWidth: '100%',
                  maxHeight: '100%',
                  cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'crosshair',
                }}
              >
                {/* Clipped Stage Layer: Transparency Checkerboard + Transformed Canvas + Darkened Crop Backdrop */}
                <div
                  className="absolute inset-0 overflow-hidden rounded-lg pointer-events-none"
                  style={{
                    backgroundImage: `linear-gradient(45deg, ${isDark ? '#27272a' : '#e4e4e7'} 25%, transparent 25%), linear-gradient(-45deg, ${isDark ? '#27272a' : '#e4e4e7'} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${isDark ? '#27272a' : '#e4e4e7'} 75%), linear-gradient(-45deg, transparent 75%, ${isDark ? '#27272a' : '#e4e4e7'} 75%)`,
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                  }}
                >
                  <canvas
                    ref={stageCanvasRef}
                    className="w-full h-full block pointer-events-none"
                  />

                  <div
                    className={`absolute pointer-events-none ${circleCrop ? 'rounded-full' : ''}`}
                    style={{
                      left: `${cropBox.x * 100}%`,
                      top: `${cropBox.y * 100}%`,
                      width: `${cropBox.w * 100}%`,
                      height: `${cropBox.h * 100}%`,
                      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
                    }}
                  />
                </div>

                {/* Unclipped Crop Frame & High-Precision Handles */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'box')}
                  className={`absolute z-10 border-2 border-white select-none touch-none ${
                    circleCrop ? 'rounded-full' : ''
                  }`}
                  style={{
                    left: `${cropBox.x * 100}%`,
                    top: `${cropBox.y * 100}%`,
                    width: `${cropBox.w * 100}%`,
                    height: `${cropBox.h * 100}%`,
                    cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'grab',
                  }}
                >
                  {/* Rule of Thirds Grid */}
                  <div
                    className={`absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-45 overflow-hidden ${
                      circleCrop ? 'rounded-full' : ''
                    }`}
                  >
                    <div className="border-r border-b border-white" />
                    <div className="border-r border-b border-white" />
                    <div className="border-b border-white" />
                    <div className="border-r border-b border-white" />
                    <div className="border-r border-b border-white" />
                    <div className="border-b border-white" />
                    <div className="border-r border-b border-white" />
                    <div className="border-r border-b border-white" />
                    <div />
                  </div>

                  {/* Live Dimensions Badge */}
                  <div className="absolute top-1.5 left-1.5 pointer-events-none bg-black/80 backdrop-blur-xs text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow">
                    {cropPixelW}×{cropPixelH}
                  </div>

                  {/* Corner Handles (z-30; expanded touch hit-area on mobile, compact on lg+) */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'nw')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'nwse-resize' }}
                    className="absolute -top-4 -left-4 lg:-top-2.5 lg:-left-2.5 z-30 w-9 h-9 lg:w-5 lg:h-5 flex items-center justify-center touch-none"
                  >
                    <span className="w-3.5 h-3.5 bg-white border-2 border-slate-900 rounded-full shadow-md pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'ne')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'nesw-resize' }}
                    className="absolute -top-4 -right-4 lg:-top-2.5 lg:-right-2.5 z-30 w-9 h-9 lg:w-5 lg:h-5 flex items-center justify-center touch-none"
                  >
                    <span className="w-3.5 h-3.5 bg-white border-2 border-slate-900 rounded-full shadow-md pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'sw')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'nesw-resize' }}
                    className="absolute -bottom-4 -left-4 lg:-bottom-2.5 lg:-left-2.5 z-30 w-9 h-9 lg:w-5 lg:h-5 flex items-center justify-center touch-none"
                  >
                    <span className="w-3.5 h-3.5 bg-white border-2 border-slate-900 rounded-full shadow-md pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'se')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'nwse-resize' }}
                    className="absolute -bottom-4 -right-4 lg:-bottom-2.5 lg:-right-2.5 z-30 w-9 h-9 lg:w-5 lg:h-5 flex items-center justify-center touch-none"
                  >
                    <span className="w-3.5 h-3.5 bg-white border-2 border-slate-900 rounded-full shadow-md pointer-events-none" />
                  </div>

                  {/* Edge Handles (z-20, inset cleanly from corners so they never cover corners) */}
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'n')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'ns-resize' }}
                    className="absolute -top-3 lg:-top-2 left-4 right-4 lg:left-3 lg:right-3 z-20 h-6 lg:h-4 flex items-center justify-center touch-none"
                  >
                    <span className="w-7 lg:w-6 h-1.5 bg-white border border-slate-900 rounded-full shadow-sm pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 's')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'ns-resize' }}
                    className="absolute -bottom-3 lg:-bottom-2 left-4 right-4 lg:left-3 lg:right-3 z-20 h-6 lg:h-4 flex items-center justify-center touch-none"
                  >
                    <span className="w-7 lg:w-6 h-1.5 bg-white border border-slate-900 rounded-full shadow-sm pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'w')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'ew-resize' }}
                    className="absolute -left-3 lg:-left-2 top-4 bottom-4 lg:top-3 lg:bottom-3 z-20 w-6 lg:w-4 flex items-center justify-center touch-none"
                  >
                    <span className="w-1.5 h-7 lg:h-6 bg-white border border-slate-900 rounded-full shadow-sm pointer-events-none" />
                  </div>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'e')}
                    style={{ cursor: activeDragHandle ? getCursorForHandle(activeDragHandle) : 'ew-resize' }}
                    className="absolute -right-3 lg:-right-2 top-4 bottom-4 lg:top-3 lg:bottom-3 z-20 w-6 lg:w-4 flex items-center justify-center touch-none"
                  >
                    <span className="w-1.5 h-7 lg:h-6 bg-white border border-slate-900 rounded-full shadow-sm pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          )
        }
        footerLeft={
          <button
            type="button"
            disabled={!previewBlobUrl}
            onClick={() => setShowResultPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
              showResultPreview
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : isDark
                  ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>{showResultPreview ? 'Edit Crop Stage' : 'Preview Output'}</span>
          </button>
        }
        onCopy={handleCopyImage}
        isCopied={isCopied}
        copyDisabled={isProcessing}
        onShare={handleShareImage}
        shareDisabled={isProcessing}
        rightSummaryCard={
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {sourceImage.width}×{sourceImage.height}
                </span>
                <span className="text-zinc-400">→</span>
                <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  {cropPixelW}×{cropPixelH}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                {previewSizeBytes ? formatBytes(previewSizeBytes) : '...'} · {getEffectiveFormat().replace('image/', '').toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
              <span>Ratio: {circleCrop ? 'CIRCLE 1:1' : aspectRatio.toUpperCase()}</span>
              <span>
                {rotation + straightenAngle}°{flipH ? ' · FlipH' : ''}{flipV ? ' · FlipV' : ''}
              </span>
            </div>
          </>
        }
        hideMobileExportTab
        mobilePanels={[
          {
            id: 'ratio',
            label: 'Ratio',
            content: (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleCircleCrop}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${
                      circleCrop
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 border-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <Circle className="w-3.5 h-3.5" />
                    <span>Circle</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCenterCrop}
                      className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer bg-zinc-100 border-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      Center
                    </button>
                    <button
                      type="button"
                      onClick={handleFitToImage}
                      className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer bg-zinc-100 border-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      Fit
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {ASPECT_PRESETS.map((preset) => {
                    const active = aspectRatio === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyAspectPreset(preset.id)}
                        className={`shrink-0 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap border cursor-pointer transition-colors ${
                          active
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-semibold'
                            : 'bg-white border-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {preset.id === 'free' ? 'Free' : preset.id === '35:45' ? 'Passport' : preset.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
          },
          {
            id: 'rotate',
            label: 'Rotate',
            content: (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={handleRotateCounterClockwise}
                    className="py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1 cursor-pointer bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>-90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateClockwise}
                    className="py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1 cursor-pointer bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFlipH}
                    className={`py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1 cursor-pointer ${
                      flipH ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    <FlipHorizontal className="w-3.5 h-3.5" />
                    <span>Flip H</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFlipV}
                    className={`py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1 cursor-pointer ${
                      flipV ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    <FlipVertical className="w-3.5 h-3.5" />
                    <span>Flip V</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-zinc-500 w-11 shrink-0">
                    {straightenAngle > 0 ? `+${straightenAngle}°` : `${straightenAngle}°`}
                  </span>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={0.5}
                    value={straightenAngle}
                    aria-label="Straighten angle"
                    onChange={(e) => setStraightenAngle(parseFloat(e.target.value))}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#C84B31] bg-zinc-200 dark:bg-zinc-700"
                  />
                  <button
                    type="button"
                    onClick={() => setStraightenAngle(0)}
                    disabled={straightenAngle === 0}
                    className="px-2 py-1 rounded text-[11px] font-mono font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-40 shrink-0 cursor-pointer"
                  >
                    0°
                  </button>
                </div>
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
                      min={20}
                      max={100}
                      step={2}
                      value={quality}
                      aria-label="Output quality"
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
              {/* Header + Center / Fit / Circle */}
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                  Crop &amp; Rotate
                </h3>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleToggleCircleCrop}
                    title="Circular avatar / profile cutout"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer ${
                      circleCrop
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : isDark
                          ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white'
                          : 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    <Circle className="w-2.5 h-2.5" />
                    <span>Circle</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCenterCrop}
                    title="Center Crop Box"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                      isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white' : 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    Center
                  </button>
                  <button
                    type="button"
                    onClick={handleFitToImage}
                    title="Fit to Image"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                      isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white' : 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    Fit
                  </button>
                </div>
              </div>

              {/* Aspect Ratio Presets Chips */}
              <div className="space-y-1">
                <div className="grid grid-cols-5 gap-1">
                  {ASPECT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={`${preset.label} — ${preset.description}`}
                      onClick={() => applyAspectPreset(preset.id)}
                      className={`text-[10px] py-1 px-0.5 rounded-md font-medium text-center transition-colors cursor-pointer truncate ${
                        aspectRatio === preset.id
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                      }`}
                    >
                      {preset.id === 'free' ? 'Free' : preset.id === '35:45' ? 'Passp.' : preset.id}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rotation, Straighten & Flip Controls */}
              <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={handleRotateCounterClockwise}
                    className={`py-1 px-1 rounded-md text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>-90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateClockwise}
                    className={`py-1 px-1 rounded-md text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFlipH}
                    className={`py-1 px-1 rounded-md text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      flipH
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                        : isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <FlipHorizontal className="w-3 h-3" />
                    <span>Flip H</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFlipV}
                    className={`py-1 px-1 rounded-md text-[10px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      flipV
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                        : isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <FlipVertical className="w-3 h-3" />
                    <span>Flip V</span>
                  </button>
                </div>

                {/* Fine Angle Straighten Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Straighten
                    </span>
                    <button
                      type="button"
                      onClick={() => setStraightenAngle(0)}
                      title="Reset straighten angle to 0°"
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer ${
                        straightenAngle !== 0
                          ? 'bg-red-500/15 text-red-500'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-400'
                            : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {straightenAngle > 0 ? `+${straightenAngle}°` : `${straightenAngle}°`}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={0.5}
                    value={straightenAngle}
                    aria-label="Straighten rotation angle"
                    onChange={(e) => setStraightenAngle(parseFloat(e.target.value))}
                    className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                  />
                </div>
              </div>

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
                    min="30"
                    max="100"
                    step="5"
                    value={quality}
                    onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-750"
                  />
                </div>
              )}
            </>
        }
        rightActions={
          <>
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleDownload}
                className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>
                      Crop &amp; Download ({cropPixelW}×{cropPixelH}
                      {previewSizeBytes ? ` · ${formatBytes(previewSizeBytes)}` : ''})
                    </span>
                  </>
                )}
              </button>

              <SendToToolBar
                currentToolId="cropper"
                disabled={isProcessing}
                getFiles={async () => {
                  const blob = lastCroppedBlob || (await updateCropPreview());
                  if (!blob || !sourceImage) return null;
                  const fmt = blob.type || getEffectiveFormat();
                  return [
                    new File([blob], getSuggestedFilename(fmt), {
                      type: fmt,
                    }),
                  ];
                }}
              />
          </>
        }
      />

      {/* Floating Mobile Sticky Action Bar */}
      {sourceImage && (
        <MobileStickyBar
          onDownload={handleDownload}
          disabled={isProcessing}
          isProcessing={isProcessing}
          statsLabel={`${cropPixelW}×${cropPixelH} px`}
          statsSubLabel={`${getEffectiveFormat().replace('image/', '').toUpperCase()}${previewSizeBytes ? ` · ${formatBytes(previewSizeBytes)}` : ''}`}
          downloadLabel={`Crop (${cropPixelW}×${cropPixelH})`}
        />
      )}

      {/* Detailed Reference, Aspect Ratio Matrix & FAQ */}
      <CropRotateGuideAndFaq isDark={isDark} />
    </div>
  );
};
