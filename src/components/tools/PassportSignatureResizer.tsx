'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  RotateCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  UploadCloud,
  FlipHorizontal2,
  Scan,
  SlidersHorizontal,
  LayoutGrid,
  Image as ImageIcon,
} from 'lucide-react';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { MobileStickyBar } from './common/MobileStickyBar';
import { SendToToolBar } from './common/SendToToolBar';
import { useTheme } from '../../core/themeContext';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../utils/memory';
import {
  compressCanvasToPortalSpecs,
  readJpegDpi,
} from '../../utils/jpegDpi';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../utils/clipboardAndShare';
import { GovToolGuideSection } from './gov/GovToolGuideSection';

export type PassportSignaturePreset = 'passport-400x200' | 'passport-200dpi' | 'custom';

interface PassportSignaturePresetConfig {
  id: PassportSignaturePreset;
  name: string;
  portal: string;
  width: number;
  height: number;
  minKb: number;
  maxKb: number;
  dpi: number;
}

const PASSPORT_SIGNATURE_PRESETS: Record<PassportSignaturePreset, PassportSignaturePresetConfig> = {
  'passport-400x200': {
    id: 'passport-400x200',
    name: 'Passport Seva Standard',
    portal: 'Passport Seva Portal (PSK)',
    width: 400,
    height: 200,
    minKb: 10,
    maxKb: 100,
    dpi: 300,
  },
  'passport-200dpi': {
    id: 'passport-200dpi',
    name: 'Passport Compact (200 DPI)',
    portal: 'Passport Seva Compact',
    width: 400,
    height: 200,
    minKb: 10,
    maxKb: 60,
    dpi: 200,
  },
  custom: {
    id: 'custom',
    name: 'Custom Signature',
    portal: 'Custom Specifications',
    width: 400,
    height: 200,
    minKb: 10,
    maxKb: 100,
    dpi: 300,
  },
};

const SIGN_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif';

function isValidSignatureFile(file: File): boolean {
  if (!file || file.size <= 0) return false;
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|avif|heic|heif|svg|bmp|gif|ico)$/i.test(file.name);
}

interface PassportSignatureResizerProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const PassportSignatureResizer: React.FC<PassportSignatureResizerProps> = ({
  onNotify,
  initialFile,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Preset & safe custom config
  const [selectedPreset, setSelectedPreset] = useState<PassportSignaturePreset>('passport-400x200');
  const [customW, setCustomW] = useState<number>(400);
  const [customH, setCustomH] = useState<number>(200);
  const [customMinKb, setCustomMinKb] = useState<number>(10);
  const [customMaxKb, setCustomMaxKb] = useState<number>(100);
  const [customDpi, setCustomDpi] = useState<number>(300);
  const [draftCustom, setDraftCustom] = useState({
    w: '400',
    h: '200',
    minKb: '10',
    maxKb: '100',
    dpi: '300',
  });
  const [activeTab, setActiveTab] = useState<'portal' | 'ink'>('portal');

  const activeConfig = PASSPORT_SIGNATURE_PRESETS[selectedPreset];
  const targetWidth =
    selectedPreset === 'custom' ? Math.max(32, Math.min(2400, customW || 400)) : activeConfig.width;
  const targetHeight =
    selectedPreset === 'custom' ? Math.max(32, Math.min(2400, customH || 200)) : activeConfig.height;
  const targetMinKb =
    selectedPreset === 'custom' ? Math.max(2, Math.min(2000, customMinKb || 10)) : activeConfig.minKb;
  const targetMaxKb =
    selectedPreset === 'custom'
      ? Math.max(targetMinKb, Math.min(2500, customMaxKb || targetMinKb))
      : activeConfig.maxKb;
  const targetDpi =
    selectedPreset === 'custom' ? Math.max(72, Math.min(1200, customDpi || 300)) : activeConfig.dpi;
  const cropAspectRatio = targetWidth / Math.max(1, targetHeight);

  // Image source state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('passport-signature');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [imageNaturalSize, setImageNaturalSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  // Viewport transforms
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showResultPreview, setShowResultPreview] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLiveSyncing, setIsLiveSyncing] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Signature ink & paper controls
  const [paperWhitening, setPaperWhitening] = useState<number>(115);
  const [inkDarkness, setInkDarkness] = useState<number>(145);
  const [autoCleanPaper, setAutoCleanPaper] = useState<boolean>(true);

  // Crop viewport box dimensions
  const isMobileBox = typeof window !== 'undefined' && window.innerWidth < 1024;
  const BOX_MAX_W = isMobileBox ? 270 : 340;
  const BOX_MAX_H = isMobileBox ? 150 : 180;
  let boxW = BOX_MAX_W;
  let boxH = Math.round(boxW / cropAspectRatio);
  if (boxH > BOX_MAX_H) {
    boxH = BOX_MAX_H;
    boxW = Math.max(1, Math.round(boxH * cropAspectRatio));
  }

  // Rotation-aware contain base dimensions so full signature sits nicely inside frame
  const isSideways = rotation === 90 || rotation === 270;
  const effNatW = isSideways ? imageNaturalSize.height : imageNaturalSize.width;
  const effNatH = isSideways ? imageNaturalSize.width : imageNaturalSize.height;
  let baseW = boxW;
  let baseH = boxH;
  if (imageNaturalSize.width > 0 && imageNaturalSize.height > 0 && effNatW > 0 && effNatH > 0) {
    const containScale = Math.min((boxW * 0.96) / effNatW, (boxH * 0.96) / effNatH);
    baseW = Math.max(1, Math.round(imageNaturalSize.width * containScale));
    baseH = Math.max(1, Math.round(imageNaturalSize.height * containScale));
  }

  // Output state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [verifiedDpi, setVerifiedDpi] = useState<number | null>(null);
  const [resultSizeBytes, setResultSizeBytes] = useState<number>(0);

  // Refs
  const loadedInitialFileRef = useRef<File | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const resultUrlRef = useRef<string | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const processSeqRef = useRef<number>(0);
  const dragStartRef = useRef<{ x: number; y: number; initialPanX: number; initialPanY: number }>({
    x: 0,
    y: 0,
    initialPanX: 0,
    initialPanY: 0,
  });
  const livePanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafDragRef = useRef<number | null>(null);
  const dimLayerRef = useRef<HTMLDivElement | null>(null);
  const cropLayerRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number }>({ dist: 0, zoom: 1 });
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    livePanRef.current = pan;
  }, [pan]);

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++processSeqRef.current;
      if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
      if (resultUrlRef.current) {
        revokeSafeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
      if (sourceUrlRef.current) {
        revokeSafeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
    };
  }, []);

  const handleFileSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;

    if (!isValidSignatureFile(file)) {
      const msg = 'Please upload a valid JPG, PNG, WebP, or HEIC signature image.';
      setUploadError(msg);
      onNotifyRef.current('Invalid File', msg, 'error');
      return;
    }

    const loadId = ++loadSeqRef.current;
    setUploadError(null);
    setIsLoadingFile(true);

    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResultUrl(null);
    setResultBlob(null);
    setShowResultPreview(false);

    CanvasEngine.loadImage(file, { maxDimension: 1400 })
      .then((img) => {
        if (loadId !== loadSeqRef.current) {
          if (img.src.startsWith('blob:')) revokeSafeObjectURL(img.src);
          return;
        }
        if (sourceUrlRef.current && sourceUrlRef.current !== img.src) {
          revokeSafeObjectURL(sourceUrlRef.current);
        }
        sourceUrlRef.current = img.src.startsWith('blob:') ? img.src : null;

        setImageNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
        setImageElement(img);
        setImageSrc(img.src);
        setSourceFile(file);
        setCustomFilename(`${file.name.replace(/\.[^/.]+$/, '') || 'passport'}-signature`);
        setZoom(1);
        livePanRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
        setRotation(0);
        setFlipH(false);
        setPaperWhitening(115);
        setInkDarkness(145);
        setActiveTab('portal');
        onNotifyRef.current('Signature Loaded', `${file.name} ready for framing.`, 'info');
      })
      .catch(() => {
        if (loadId !== loadSeqRef.current) return;
        setUploadError('Could not decode the selected signature image.');
        onNotifyRef.current('Error Loading Image', 'Could not parse the signature image file.', 'error');
      })
      .finally(() => {
        if (loadId === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      });
  }, []);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            handleFileSelected([file]);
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
      handleFileSelected([initialFile]);
    }
  }, [initialFile, handleFileSelected]);

  const handleCenter = useCallback(() => {
    livePanRef.current = { x: 0, y: 0 };
    setPan({ x: 0, y: 0 });
  }, []);

  const nudge = useCallback((dx: number, dy: number) => {
    setPan((p) => {
      const next = { x: p.x + dx, y: p.y + dy };
      livePanRef.current = next;
      return next;
    });
  }, []);

  const rotateCCW = useCallback(() => setRotation((prev) => (prev - 90 + 360) % 360), []);
  const rotateCW = useCallback(() => setRotation((prev) => (prev + 90) % 360), []);
  const toggleFlipH = useCallback(() => setFlipH((prev) => !prev), []);

  // 1-Click Auto Fit Signature: detects ink stroke bounding box and centers/zooms inside portal box
  const handleAutoFitSignature = useCallback(() => {
    if (!imageElement) return;
    const natW = imageElement.naturalWidth || imageElement.width || 1;
    const natH = imageElement.naturalHeight || imageElement.height || 1;
    const effW = isSideways ? natH : natW;
    const effH = isSideways ? natW : natH;

    const sampleScale = Math.min(1, 320 / Math.max(effW, effH));
    const sw = Math.max(24, Math.round(effW * sampleScale));
    const sh = Math.max(24, Math.round(effH * sampleScale));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sw, sh);
    ctx.save();
    ctx.translate(sw / 2, sh / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, 1);
    ctx.drawImage(
      imageElement,
      (-natW * sampleScale) / 2,
      (-natH * sampleScale) / 2,
      natW * sampleScale,
      natH * sampleScale
    );
    ctx.restore();

    const data = ctx.getImageData(0, 0, sw, sh).data;
    canvas.width = 0;
    canvas.height = 0;

    // Estimate paper luminance from border pixels so shadows/off-white paper don't trigger ink bounds
    let borderLumSum = 0;
    let borderCount = 0;
    for (let x = 0; x < sw; x += 2) {
      const top = x * 4;
      const bot = ((sh - 1) * sw + x) * 4;
      borderLumSum += 0.299 * data[top] + 0.587 * data[top + 1] + 0.114 * data[top + 2];
      borderLumSum += 0.299 * data[bot] + 0.587 * data[bot + 1] + 0.114 * data[bot + 2];
      borderCount += 2;
    }
    const paperLum = borderCount > 0 ? borderLumSum / borderCount : 240;
    const inkThreshold = Math.max(40, Math.min(195, paperLum - 38));

    let minX = sw;
    let maxX = 0;
    let minY = sh;
    let maxY = 0;
    let inkPixels = 0;

    for (let y = 2; y < sh - 2; y++) {
      for (let x = 2; x < sw - 2; x++) {
        const idx = (y * sw + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < inkThreshold) {
          inkPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (inkPixels < 15 || maxX <= minX || maxY <= minY) {
      handleCenter();
      setZoom(1);
      onNotifyRef.current('Centered', 'Centered signature in frame.', 'info');
      return;
    }

    const inkCenterX = ((minX + maxX) / 2 / sw) * effW;
    const inkCenterY = ((minY + maxY) / 2 / sh) * effH;
    const inkW = ((maxX - minX + 1) / sw) * effW;
    const inkH = ((maxY - minY + 1) / sh) * effH;

    const containScale = Math.min((boxW * 0.96) / effW, (boxH * 0.96) / effH);
    const previewInkW = inkW * containScale;
    const previewInkH = inkH * containScale;
    const fitW = previewInkW > 4 ? (boxW * 0.8) / previewInkW : 1;
    const fitH = previewInkH > 4 ? (boxH * 0.72) / previewInkH : 1;
    const nextZoom = Math.min(3.5, Math.max(0.75, parseFloat(Math.min(fitW, fitH).toFixed(2))));

    const relX = (inkCenterX - effW / 2) * containScale;
    const relY = (inkCenterY - effH / 2) * containScale;
    const nextX = Math.round(-relX * nextZoom);
    const nextY = Math.round(-relY * nextZoom);

    setZoom(nextZoom);
    livePanRef.current = { x: nextX, y: nextY };
    setPan({ x: nextX, y: nextY });
    setShowResultPreview(false);
    onNotifyRef.current('Signature Auto-Fitted', 'Centered ink strokes inside Passport Seva frame.', 'success');
  }, [imageElement, isSideways, rotation, flipH, boxW, boxH, handleCenter]);

  const applyTransformToDom = useCallback(
    (nx: number, ny: number) => {
      const transform = `translate(${nx}px, ${ny}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`;
      if (dimLayerRef.current) dimLayerRef.current.style.transform = transform;
      if (cropLayerRef.current) cropLayerRef.current.style.transform = transform;
    },
    [rotation, zoom, flipH]
  );

  // 60 FPS DOM-ref drag handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageElement || showResultPreview) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      initialPanX: livePanRef.current.x,
      initialPanY: livePanRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const nx = Math.round(dragStartRef.current.initialPanX + dx);
    const ny = Math.round(dragStartRef.current.initialPanY + dy);
    livePanRef.current = { x: nx, y: ny };
    if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
    rafDragRef.current = requestAnimationFrame(() => {
      applyTransformToDom(nx, ny);
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (rafDragRef.current !== null) {
      cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = null;
    }
    setIsDragging(false);
    setPan({ ...livePanRef.current });
  };

  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el || showResultPreview) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((prev) => Math.min(3.5, Math.max(0.6, parseFloat((prev + delta).toFixed(2)))));
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [imageSrc, imageElement, showResultPreview]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (showResultPreview) return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = {
        x: t.clientX,
        y: t.clientY,
        initialPanX: livePanRef.current.x,
        initialPanY: livePanRef.current.y,
      };
    } else if (e.touches.length === 2) {
      setIsDragging(false);
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartRef.current = { dist, zoom };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (showResultPreview) return;
    if (e.touches.length === 1 && isDragging) {
      const t = e.touches[0];
      const nx = Math.round(dragStartRef.current.initialPanX + (t.clientX - dragStartRef.current.x));
      const ny = Math.round(dragStartRef.current.initialPanY + (t.clientY - dragStartRef.current.y));
      livePanRef.current = { x: nx, y: ny };
      if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = requestAnimationFrame(() => {
        applyTransformToDom(nx, ny);
      });
    } else if (e.touches.length === 2 && pinchStartRef.current.dist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / pinchStartRef.current.dist;
      setZoom(Math.min(3.5, Math.max(0.6, parseFloat((pinchStartRef.current.zoom * ratio).toFixed(2)))));
    }
  };

  const handleTouchEnd = () => {
    if (rafDragRef.current !== null) {
      cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = null;
    }
    if (isDragging) {
      setPan({ ...livePanRef.current });
    }
    setIsDragging(false);
    pinchStartRef.current = { dist: 0, zoom: 1 };
  };

  // Race-condition-safe signature export + DPI embedding
  const handleProcessSignature = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!imageElement) return;
      const seq = ++processSeqRef.current;

      if (options?.silent) setIsLiveSyncing(true);
      else setIsProcessing(true);

      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not get canvas rendering context');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        const scale = targetWidth / boxW;
        ctx.filter = `brightness(${paperWhitening}%) contrast(${inkDarkness}%)`;

        ctx.save();
        ctx.translate(targetWidth / 2, targetHeight / 2);
        ctx.translate(pan.x * scale, pan.y * scale);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(zoom * (flipH ? -1 : 1), zoom);
        const drawW = baseW * scale;
        const drawH = baseH * scale;
        ctx.drawImage(imageElement, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
        ctx.filter = 'none';

        if (autoCleanPaper) {
          const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) {
              data[i] = 255;
              data[i + 1] = 255;
              data[i + 2] = 255;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        const compressionResult = await compressCanvasToPortalSpecs(canvas, {
          minKb: targetMinKb,
          maxKb: targetMaxKb,
          dpi: targetDpi,
        });
        canvas.width = 0;
        canvas.height = 0;

        if (seq !== processSeqRef.current) return;

        const dpiInfo = await readJpegDpi(compressionResult.blob);
        if (seq !== processSeqRef.current) return;
        const verified = dpiInfo ? dpiInfo.dpiX : targetDpi;

        const outUrl = createSafeObjectURL(compressionResult.blob);
        if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
        resultUrlRef.current = outUrl;

        setResultBlob(compressionResult.blob);
        setResultUrl(outUrl);
        setResultSizeBytes(compressionResult.sizeBytes);
        setVerifiedDpi(verified);

        if (!options?.silent) {
          onNotifyRef.current(
            'Compliant Signature Ready!',
            `Size: ${formatBytes(compressionResult.sizeBytes)} · ${targetWidth}×${targetHeight} px · ${verified} DPI`,
            'success'
          );
        }
      } catch (err: any) {
        if (seq === processSeqRef.current && !options?.silent) {
          onNotifyRef.current('Processing Error', err?.message || 'Could not process signature', 'error');
        }
      } finally {
        if (seq === processSeqRef.current) {
          setIsProcessing(false);
          setIsLiveSyncing(false);
        }
      }
    },
    [
      imageElement,
      targetWidth,
      targetHeight,
      boxW,
      paperWhitening,
      inkDarkness,
      pan.x,
      pan.y,
      rotation,
      flipH,
      zoom,
      baseW,
      baseH,
      autoCleanPaper,
      targetMinKb,
      targetMaxKb,
      targetDpi,
    ]
  );

  // Live sync — pauses while dragging so pan stays 60 FPS
  useEffect(() => {
    if (!imageElement || isDragging) return;
    const timer = window.setTimeout(() => {
      void handleProcessSignature({ silent: true });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [imageElement, isDragging, handleProcessSignature]);

  const handleDownload = useCallback(() => {
    if (!resultBlob) return;
    const cleanName =
      customFilename.trim() || (sourceFile ? sourceFile.name.replace(/\.[^/.]+$/, '') : 'passport-signature');
    const filename = cleanName.toLowerCase().endsWith('.jpg') ? cleanName : `${cleanName}.jpg`;
    triggerFileDownload(resultBlob, filename);
    onNotifyRef.current('Download Started', `Saved ${filename}`, 'success');
  }, [resultBlob, customFilename, sourceFile]);

  const handleCopySignature = useCallback(async () => {
    if (!resultBlob) return;
    const res = await copyImageToClipboard(resultBlob, { width: targetWidth, height: targetHeight });
    if (res.success) {
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
      onNotifyRef.current('Copied to Clipboard', 'Passport signature copied.', 'success');
    } else {
      onNotifyRef.current('Copy Failed', res.error || 'Clipboard copy unsupported.', 'error');
    }
  }, [resultBlob, targetWidth, targetHeight]);

  const handleShareSignature = useCallback(async () => {
    if (!resultBlob) return;
    const cleanName = customFilename.trim() || 'passport-signature';
    const filename = `${cleanName}.jpg`;
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'Passport Seva Signature',
      text: `Passport Signature (${targetWidth}×${targetHeight}px, ${formatBytes(resultSizeBytes)})`,
    });
    if (shared.shared) {
      onNotifyRef.current('Shared Successfully', '', 'success');
    }
  }, [resultBlob, customFilename, targetWidth, targetHeight, resultSizeBytes]);

  const handleResetFile = useCallback(() => {
    ++loadSeqRef.current;
    ++processSeqRef.current;
    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (sourceUrlRef.current) {
      revokeSafeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = null;
    }
    setResultUrl(null);
    setResultBlob(null);
    setImageElement(null);
    setImageSrc(null);
    setSourceFile(null);
    setShowResultPreview(false);
    setUploadError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, []);

  const isSizeCompliant =
    Boolean(resultBlob) &&
    resultSizeBytes >= targetMinKb * 1024 &&
    resultSizeBytes <= targetMaxKb * 1024;
  const isDpiCompliant =
    Boolean(resultBlob) && Math.abs((verifiedDpi || targetDpi) - targetDpi) <= 1;
  const isAllCompliant = isSizeCompliant && isDpiCompliant;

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

      if (e.key === '1') {
        e.preventDefault();
        setSelectedPreset('passport-400x200');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        setSelectedPreset('passport-200dpi');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        setSelectedPreset('custom');
        return;
      }

      if (!imageElement) return;

      if (e.key === 'd' || e.key === 'D' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        if (resultBlob) handleDownload();
        return;
      }
      if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && resultBlob) {
        e.preventDefault();
        void handleCopySignature();
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setAutoCleanPaper((prev) => !prev);
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        rotateCW();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleFlipH();
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowGuides((prev) => !prev);
        return;
      }

      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudge(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudge(step, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudge(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudge(0, step);
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        setZoom((prev) => Math.min(3.5, parseFloat((prev + 0.08).toFixed(2))));
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        setZoom((prev) => Math.max(0.6, parseFloat((prev - 0.08).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [imageElement, resultBlob, handleDownload, handleCopySignature, rotateCW, toggleFlipH, nudge]);

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!imageElement) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!imageElement) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!imageElement) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files?.length) {
          handleFileSelected(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept={SIGN_ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFileSelected(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && imageElement && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop signature image to replace
            </span>
          </div>
        </div>
      )}

      {!imageElement ? (
        <div className="space-y-4">
          <ImageDropzoneShell
            title="Passport Signature Resizer (400×200 px)"
            srSubtitle="Crop physical signature, whiten paper background, and format strictly for Indian Passport Seva (400×200 px, 10–100 KB, 300 DPI)."
            ariaLabel="Drop signature image or click to browse"
            accept={SIGN_ACCEPT}
            isBusy={isLoadingFile}
            errorMessage={uploadError}
            isDark={isDark}
            onFilesSelected={handleFileSelected}
          />
          <GovToolGuideSection toolId="passport-signature-resize" />
        </div>
      ) : (
        <>
          <WorkbenchHeader
            title="Passport Signature Resizer"
            onReset={handleResetFile}
            onReplace={() => replaceInputRef.current?.click()}
            replaceLabel="Change image"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            thumbnailSrc={imageSrc}
            iconFallback={<ImageIcon className="w-3.5 h-3.5" />}
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={
              <>
                <span>{targetWidth} × {targetHeight} px</span>
                <span>·</span>
                <span>{targetDpi} DPI</span>
                {sourceFile && (
                  <>
                    <span>·</span>
                    <span className="font-semibold">{formatBytes(sourceFile.size)}</span>
                  </>
                )}
              </>
            }
            headerAction={
              <button
                type="button"
                onClick={handleAutoFitSignature}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
                title="Auto-detect ink strokes and center signature"
              >
                <Scan className="w-3 h-3 text-zinc-500" />
                <span>Auto Fit</span>
              </button>
            }
            canvasClassName="p-0"
            canvasContent={
              <div
                ref={canvasContainerRef}
                tabIndex={0}
                className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none focus:outline-none touch-none ${
                  showResultPreview ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                }`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                {!showResultPreview && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
                    <div
                      ref={dimLayerRef}
                      className="flex items-center justify-center origin-center"
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`,
                        transformOrigin: 'center center',
                        filter: `brightness(${paperWhitening}%) contrast(${inkDarkness}%)`,
                        transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                      }}
                    >
                      <img
                        src={imageSrc || imageElement.src}
                        alt=""
                        aria-hidden="true"
                        className="max-w-none pointer-events-none select-none"
                        style={{ width: `${baseW}px`, height: `${baseH}px` }}
                        draggable={false}
                      />
                    </div>
                    <div className="absolute inset-0 bg-zinc-950/60" />
                  </div>
                )}

                <div
                  ref={viewportRef}
                  className="relative overflow-hidden border-2 border-white rounded-xs shadow-2xl bg-white pointer-events-none"
                  style={{ width: `${boxW}px`, height: `${boxH}px` }}
                >
                  {showResultPreview && resultUrl ? (
                    <img
                      src={resultUrl}
                      alt="Final white-washed Passport Seva signature"
                      className="w-full h-full object-contain pointer-events-none select-none"
                      draggable={false}
                    />
                  ) : (
                    <div
                      ref={cropLayerRef}
                      className="absolute inset-0 flex items-center justify-center origin-center pointer-events-none"
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`,
                        transformOrigin: 'center center',
                        filter: `brightness(${paperWhitening}%) contrast(${inkDarkness}%)`,
                        transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                      }}
                    >
                      <img
                        src={imageSrc || imageElement.src}
                        alt="Passport Signature Preview"
                        className="max-w-none pointer-events-none select-none"
                        style={{ width: `${baseW}px`, height: `${baseH}px` }}
                        draggable={false}
                      />
                    </div>
                  )}

                  {showGuides && !showResultPreview && (
                    <div className="absolute inset-0 pointer-events-none">
                      <div className="absolute top-1/2 left-4 right-4 border-t border-dashed border-zinc-500/40" />
                      <div className="absolute left-1/2 top-3 bottom-3 border-l border-dashed border-zinc-500/35" />
                    </div>
                  )}
                </div>
              </div>
            }
            footerLeft={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!resultUrl}
                  onClick={() => setShowResultPreview((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    showResultPreview
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>{showResultPreview ? 'Edit Crop' : 'Preview Output'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuides((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? isDark
                        ? 'bg-zinc-800 text-zinc-200'
                        : 'bg-zinc-100 text-zinc-800'
                      : isDark
                        ? 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
                        : 'bg-zinc-50 text-zinc-400 hover:text-zinc-700'
                  }`}
                  title={showGuides ? 'Hide crosshair [G]' : 'Show crosshair [G]'}
                >
                  {showGuides ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>Guide</span>
                </button>
              </div>
            }
            onCopy={() => void handleCopySignature()}
            isCopied={isCopied}
            copyDisabled={!resultBlob || isProcessing}
            onShare={() => void handleShareSignature()}
            shareDisabled={!resultBlob || isProcessing}
            rightSummaryCard={
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {sourceFile ? formatBytes(sourceFile.size) : '...'}
                    </span>
                    <span className="text-zinc-400">→</span>
                    <span
                      className={`text-sm font-bold ${
                        isAllCompliant
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isDark
                            ? 'text-zinc-100'
                            : 'text-zinc-900'
                      }`}
                    >
                      {resultBlob ? formatBytes(resultSizeBytes) : '...'}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold shrink-0 ${
                      !resultBlob || isLiveSyncing
                        ? isDark
                          ? 'bg-zinc-800 text-zinc-400'
                          : 'bg-zinc-100 text-zinc-500'
                        : isAllCompliant
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {!resultBlob || isLiveSyncing
                      ? 'Syncing...'
                      : isAllCompliant
                        ? 'PASS'
                        : 'Adjust'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {targetWidth}×{targetHeight} px · {verifiedDpi || targetDpi} DPI · Limit {targetMinKb}–{targetMaxKb} KB
                </div>
              </>
            }
            rightControls={
              <>
                {/* Monochrome 2-Tab Switcher */}
                <div
                  className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${
                    isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100/80 border-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('portal')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'portal'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>Portal &amp; Crop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ink')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'ink'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Ink &amp; Paper</span>
                  </button>
                </div>

                {activeTab === 'portal' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(PASSPORT_SIGNATURE_PRESETS) as PassportSignaturePreset[]).map((key) => {
                        const preset = PASSPORT_SIGNATURE_PRESETS[key];
                        const active = selectedPreset === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedPreset(key)}
                            className={`py-2 px-2 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                : isDark
                                  ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-300'
                            }`}
                          >
                            <div className="text-[11px] font-semibold leading-tight truncate">
                              {key === 'custom'
                                ? 'Custom'
                                : key === 'passport-400x200'
                                  ? 'Passport Seva'
                                  : '200 DPI Compact'}
                            </div>
                            <div
                              className={`text-[9px] font-mono mt-0.5 truncate ${
                                active ? 'opacity-80' : 'text-zinc-500'
                              }`}
                            >
                              {key === 'custom'
                                ? 'Own Specs'
                                : `${preset.width}×${preset.height} · ${preset.dpi}DPI`}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {selectedPreset === 'custom' && (
                      <div
                        className={`p-2.5 rounded-xl border grid grid-cols-3 gap-2 text-[11px] ${
                          isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                        }`}
                      >
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">Width (px)</span>
                          <input
                            type="number"
                            min={32}
                            max={2400}
                            value={draftCustom.w}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, w: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 32) {
                                setCustomW(Math.min(2400, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(32, Math.min(2400, Math.round(Number(draftCustom.w) || 400)));
                              setCustomW(clamped);
                              setDraftCustom((d) => ({ ...d, w: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">Height (px)</span>
                          <input
                            type="number"
                            min={32}
                            max={2400}
                            value={draftCustom.h}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, h: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 32) {
                                setCustomH(Math.min(2400, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(32, Math.min(2400, Math.round(Number(draftCustom.h) || 200)));
                              setCustomH(clamped);
                              setDraftCustom((d) => ({ ...d, h: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">DPI</span>
                          <input
                            type="number"
                            min={72}
                            max={1200}
                            value={draftCustom.dpi}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, dpi: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 72) {
                                setCustomDpi(Math.min(1200, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(72, Math.min(1200, Math.round(Number(draftCustom.dpi) || 300)));
                              setCustomDpi(clamped);
                              setDraftCustom((d) => ({ ...d, dpi: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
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
                        <label className="space-y-0.5 col-span-2">
                          <span className="text-[10px] text-zinc-500">Max KB</span>
                          <input
                            type="number"
                            min={2}
                            max={2500}
                            value={draftCustom.maxKb}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, maxKb: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 2) {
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

                    {/* Clean Zoom Control */}
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-zinc-600 dark:text-zinc-400">
                          Zoom ({Math.round(zoom * 100)}%)
                        </span>
                        <div className="flex items-center gap-1">
                          {[
                            { label: 'Fit', val: 1 },
                            { label: '125%', val: 1.25 },
                            { label: '150%', val: 1.5 },
                          ].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => setZoom(p.val)}
                              className={`px-1.5 py-0.5 text-[10px] font-mono rounded transition-colors cursor-pointer ${
                                Math.abs(zoom - p.val) < 0.05
                                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setZoom((prev) => Math.max(0.6, parseFloat((prev - 0.1).toFixed(2))))}
                          className="w-6 h-6 rounded flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                          title="Zoom Out [-]"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="range"
                          min="0.6"
                          max="3.5"
                          step="0.05"
                          value={zoom}
                          aria-label="Signature zoom"
                          onChange={(e) => setZoom(parseFloat(e.target.value))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                        <button
                          type="button"
                          onClick={() => setZoom((prev) => Math.min(3.5, parseFloat((prev + 0.1).toFixed(2))))}
                          className="w-6 h-6 rounded flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                          title="Zoom In [= or +]"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Orientation & Center */}
                    <div className="grid grid-cols-5 gap-1.5">
                      <button
                        type="button"
                        onClick={rotateCCW}
                        className="py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                        title="Rotate -90°"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={rotateCW}
                        className="py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                        title="Rotate +90° [T]"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleFlipH}
                        className={`py-1.5 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                          flipH
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900'
                        }`}
                        title="Flip Horizontal [H]"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCenter}
                        className="col-span-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Center signature"
                      >
                        Center
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === 'ink' && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-2.5 text-[11px]">
                      <div>
                        <div className="flex justify-between text-zinc-500 dark:text-zinc-400 mb-1">
                          <span>Paper Whitening</span>
                          <span className="font-mono">{paperWhitening}%</span>
                        </div>
                        <input
                          type="range"
                          min="80"
                          max="160"
                          step="2"
                          value={paperWhitening}
                          onChange={(e) => setPaperWhitening(parseInt(e.target.value, 10))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-zinc-500 dark:text-zinc-400 mb-1">
                          <span>Ink Contrast</span>
                          <span className="font-mono">{inkDarkness}%</span>
                        </div>
                        <input
                          type="range"
                          min="100"
                          max="220"
                          step="5"
                          value={inkDarkness}
                          onChange={(e) => setInkDarkness(parseInt(e.target.value, 10))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer text-[11px] text-zinc-600 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={autoCleanPaper}
                        onChange={(e) => setAutoCleanPaper(e.target.checked)}
                        className="rounded accent-red-600 cursor-pointer w-3.5 h-3.5"
                      />
                      <span>Pure White Paper Wash [W]</span>
                    </label>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPaperWhitening(126);
                          setInkDarkness(165);
                          setAutoCleanPaper(true);
                        }}
                        className="py-1.5 px-2.5 rounded-xl text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white cursor-pointer transition-colors"
                      >
                        Crisp Ink Boost
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaperWhitening(115);
                          setInkDarkness(145);
                          setAutoCleanPaper(true);
                        }}
                        className="py-1.5 px-2.5 rounded-xl text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-750 text-zinc-700 dark:text-zinc-300 cursor-pointer transition-colors"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </>
            }
            rightActions={
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!resultBlob || isProcessing}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>
                    {resultBlob
                      ? `Download Signature (${formatBytes(resultSizeBytes)})`
                      : 'Preparing Signature...'}
                  </span>
                </button>

                {resultBlob && (
                  <SendToToolBar
                    currentToolId="passport-signature-resize"
                    targets={['compressor', 'resizer', 'image-to-pdf', 'gov-compressor']}
                    getFiles={() => [
                      new File(
                        [resultBlob],
                        `${customFilename.trim() || 'passport-signature'}.jpg`,
                        { type: 'image/jpeg' }
                      ),
                    ]}
                  />
                )}
              </>
            }
          />

          <MobileStickyBar
            onDownload={handleDownload}
            disabled={!resultBlob || isProcessing}
            isProcessing={isProcessing || isLiveSyncing}
            statsLabel={resultBlob ? formatBytes(resultSizeBytes) : `${targetWidth}×${targetHeight}px`}
            statsSubLabel={`${targetWidth}×${targetHeight}px · ${verifiedDpi || targetDpi} DPI`}
            badge={isAllCompliant ? 'PASS' : undefined}
            downloadLabel={
              resultBlob ? `Download (${formatBytes(resultSizeBytes)})` : 'Formatting...'
            }
          />

          <div className="pt-2">
            <GovToolGuideSection toolId="passport-signature-resize" />
          </div>
        </>
      )}
    </div>
  );
};
