'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  Eye,
  Link as LinkIcon,
  Unlink,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { SendToToolBar } from '../common/SendToToolBar';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SafeColorInput } from '../common/SafeColorInput';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { CanvasEngine } from '../../../core/engine/CanvasEngine';
import { triggerFileDownload, formatBytes } from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../../utils/clipboardAndShare';

type OutputFormat = 'image/png' | 'image/webp' | 'image/jpeg';
type ShadowMode = 'none' | 'soft' | 'deep';
type ControlTab = 'shape' | 'style';

interface CornerRadii {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

const FORMAT_EXT: Record<OutputFormat, string> = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
};

const FORMAT_LABEL: Record<OutputFormat, string> = {
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'image/jpeg': 'JPG',
};

function traceRoundedCornersPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: [number, number, number, number]
): void {
  let [tl, tr, br, bl] = radii.map((r) => Math.max(0, r));
  const scale = Math.min(
    1,
    tl + tr > 0 ? w / (tl + tr) : 1,
    bl + br > 0 ? w / (bl + br) : 1,
    tl + bl > 0 ? h / (tl + bl) : 1,
    tr + br > 0 ? h / (tr + br) : 1
  );
  tl *= scale;
  tr *= scale;
  br *= scale;
  bl *= scale;

  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr);
  else ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - br);
  if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  else ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + bl, y + h);
  if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl);
  else ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + tl);
  if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl);
  else ctx.lineTo(x, y);
  ctx.closePath();
}

export const RoundedCornerTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { currentImage, isLoading: isUploading, error: uploadError, loadFile, reset: resetImage } = useImageUpload();

  // Simplified 2-tab workbench control state
  const [activeTab, setActiveTab] = useState<ControlTab>('shape');

  // Shape & Framing
  const [radius, setRadius] = useState<number>(30); // percentage 0-50
  const [linkCorners, setLinkCorners] = useState<boolean>(true);
  const [corners, setCorners] = useState<CornerRadii>({ tl: 30, tr: 30, br: 30, bl: 30 });
  const [aspectMode, setAspectMode] = useState<'original' | 'square'>('original');
  const [panX, setPanX] = useState<number>(0); // -100 to 100
  const [panY, setPanY] = useState<number>(0); // -100 to 100
  const [cropZoom, setCropZoom] = useState<number>(1); // 1 to 2.5

  // Border, Shadow, Fill & Export
  const [borderWidth, setBorderWidth] = useState<number>(0);
  const [borderColor, setBorderColor] = useState<string>('#ffffff');
  const [bgColor, setBgColor] = useState<string>('transparent');
  const [shadowMode, setShadowMode] = useState<ShadowMode>('none');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('image/png');

  // UI & Result State
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isDraggingPan, setIsDraggingPan] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [outputDims, setOutputDims] = useState<{ width: number; height: number } | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialRef = useRef<File | null>(null);
  const renderSeqRef = useRef<number>(0);
  const activeResultUrlRef = useRef<string | null>(null);
  const lastImageRef = useRef<File | null>(null);
  const panDragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const loadFileRef = useRef(loadFile);
  loadFileRef.current = loadFile;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const lastRenderedFileRef = useRef<File | null>(null);

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFile;
      void loadFile(initialFile);
    }
  }, [initialFile, loadFile]);

  // Reset pan/zoom on new image load; sync filename extension when format changes
  useEffect(() => {
    if (!currentImage) {
      lastImageRef.current = null;
      setCustomFilename('');
      return;
    }
    const ext = FORMAT_EXT[outputFormat];
    if (currentImage.file !== lastImageRef.current) {
      lastImageRef.current = currentImage.file;
      setPanX(0);
      setPanY(0);
      setCropZoom(1);
      setShowOriginalPreview(false);
      const base = currentImage.name.replace(/\.[^/.]+$/, '');
      setCustomFilename(`${base}-rounded.${ext}`);
    } else {
      setCustomFilename((prev) => {
        const base = (prev || currentImage.name).replace(/\.[^/.]+$/, '');
        return `${base}.${ext}`;
      });
    }
  }, [currentImage, outputFormat]);

  useEffect(() => {
    if (uploadError) {
      onNotify('Unsupported or Unreadable Image', uploadError, 'error');
    }
  }, [uploadError, onNotify]);

  // Global clipboard paste (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            void loadFileRef.current(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // Render rounded image onto canvas (immediate on new image, debounced during slider/color drags)
  useEffect(() => {
    if (!currentImage) return;
    const seq = ++renderSeqRef.current;
    const isNewFile = currentImage.file !== lastRenderedFileRef.current;
    lastRenderedFileRef.current = currentImage.file;

    const render = async () => {
      if (seq !== renderSeqRef.current) return;
      setIsProcessing(true);
      const img = currentImage.imageElement;
      const rawW = Math.max(1, img.naturalWidth || img.width || 1024);
      const rawH = Math.max(1, img.naturalHeight || img.height || 1024);

      const isSvg =
        currentImage.format.toLowerCase().includes('svg') ||
        /\.svg$/i.test(currentImage.name);

      // Upscale tiny/vector SVGs so rounded edges stay sharp
      const vectorScale = isSvg && Math.max(rawW, rawH) < 1024
        ? 1024 / Math.max(rawW, rawH)
        : 1;

      const isSquare = aspectMode === 'square';
      const zoom = isSquare ? Math.max(1, cropZoom) : 1;
      const cropW = isSquare
        ? Math.max(1, Math.min(rawW, rawH) / zoom)
        : rawW;
      const cropH = isSquare
        ? Math.max(1, Math.min(rawW, rawH) / zoom)
        : rawH;

      const maxOffsetX = Math.max(0, rawW - cropW);
      const maxOffsetY = Math.max(0, rawH - cropH);
      const sx = isSquare ? ((panX + 100) / 200) * maxOffsetX : 0;
      const sy = isSquare ? ((panY + 100) / 200) * maxOffsetY : 0;

      const cardTargetW = Math.round(cropW * vectorScale);
      const cardTargetH = Math.round(cropH * vectorScale);
      const baseMinDim = Math.min(cardTargetW, cardTargetH);
      const padRatio = shadowMode === 'deep' ? 0.11 : shadowMode === 'soft' ? 0.07 : 0;
      const rawPad = Math.round(baseMinDim * padRatio);

      const totalDesiredW = cardTargetW + rawPad * 2;
      const totalDesiredH = cardTargetH + rawPad * 2;
      const { width: totalW, height: totalH } = CanvasEngine.clampDimensions(totalDesiredW, totalDesiredH, 16000000);
      const clampScale = totalW / Math.max(1, totalDesiredW);
      const pad = Math.round(rawPad * clampScale);
      const cardW = Math.max(1, totalW - pad * 2);
      const cardH = Math.max(1, totalH - pad * 2);
      const minDim = Math.min(cardW, cardH);

      const activeCorners: CornerRadii = linkCorners
        ? { tl: radius, tr: radius, br: radius, bl: radius }
        : corners;
      const cornerPx: [number, number, number, number] = [
        (activeCorners.tl / 100) * minDim,
        (activeCorners.tr / 100) * minDim,
        (activeCorners.br / 100) * minDim,
        (activeCorners.bl / 100) * minDim,
      ];

      const effectiveBg =
        outputFormat === 'image/jpeg' && bgColor === 'transparent' ? '#ffffff' : bgColor;

      const cardCanvas = document.createElement('canvas');
      cardCanvas.width = cardW;
      cardCanvas.height = cardH;
      const cardCtx = cardCanvas.getContext('2d', { alpha: true });

      const outCanvas = document.createElement('canvas');
      outCanvas.width = totalW;
      outCanvas.height = totalH;
      const outCtx = outCanvas.getContext('2d', { alpha: outputFormat !== 'image/jpeg' });

      if (!cardCtx || !outCtx) {
        cardCanvas.width = 0;
        cardCanvas.height = 0;
        outCanvas.width = 0;
        outCanvas.height = 0;
        if (seq === renderSeqRef.current) {
          setIsProcessing(false);
          onNotifyRef.current('Render Failed', 'Canvas 2D context could not be initialized.', 'error');
        }
        return;
      }

      cardCtx.imageSmoothingEnabled = true;
      cardCtx.imageSmoothingQuality = 'high';
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';

      // 1. Render clipped rounded image + inset border
      cardCtx.save();
      traceRoundedCornersPath(cardCtx, 0, 0, cardW, cardH, cornerPx);
      cardCtx.clip();
      cardCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cardW, cardH);
      cardCtx.restore();

      if (borderWidth > 0) {
        cardCtx.save();
        const strokePx = Math.max(1, borderWidth * (minDim / 400));
        const half = Math.min(strokePx / 2, minDim / 4);
        const insetRadii: [number, number, number, number] = [
          Math.max(0, cornerPx[0] - half),
          Math.max(0, cornerPx[1] - half),
          Math.max(0, cornerPx[2] - half),
          Math.max(0, cornerPx[3] - half),
        ];
        cardCtx.strokeStyle = borderColor;
        cardCtx.lineWidth = strokePx;
        traceRoundedCornersPath(cardCtx, half, half, cardW - half * 2, cardH - half * 2, insetRadii);
        cardCtx.stroke();
        cardCtx.restore();
      }

      // 2. Composite onto final canvas with background fill & optional drop shadow
      if (effectiveBg !== 'transparent') {
        outCtx.fillStyle = effectiveBg;
        outCtx.fillRect(0, 0, totalW, totalH);
      } else {
        outCtx.clearRect(0, 0, totalW, totalH);
      }

      outCtx.save();
      if (shadowMode !== 'none' && pad > 0) {
        outCtx.shadowColor = shadowMode === 'deep' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.22)';
        outCtx.shadowBlur = Math.max(4, pad * (shadowMode === 'deep' ? 0.85 : 0.65));
        outCtx.shadowOffsetX = 0;
        outCtx.shadowOffsetY = Math.round(pad * (shadowMode === 'deep' ? 0.34 : 0.22));
      }
      outCtx.drawImage(cardCanvas, pad, pad);
      outCtx.restore();

      cardCanvas.width = 0;
      cardCanvas.height = 0;

      const quality = outputFormat === 'image/png' ? undefined : 0.92;
      outCanvas.toBlob(
        (blob) => {
          let finalBlob = blob;
          if (!finalBlob) {
            try {
              const fallbackMime = outputFormat === 'image/jpeg' ? 'image/jpeg' : 'image/png';
              const dataUrl = outCanvas.toDataURL(fallbackMime, quality);
              const arr = dataUrl.split(',');
              if (arr.length === 2 && arr[1]) {
                const bstr = atob(arr[1]);
                const u8arr = new Uint8Array(bstr.length);
                for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
                finalBlob = new Blob([u8arr], { type: fallbackMime });
              }
            } catch {
              finalBlob = null;
            }
          }
          outCanvas.width = 0;
          outCanvas.height = 0;
          if (seq !== renderSeqRef.current) return;
          if (finalBlob) {
            if (activeResultUrlRef.current) URL.revokeObjectURL(activeResultUrlRef.current);
            const url = URL.createObjectURL(finalBlob);
            activeResultUrlRef.current = url;
            setResultBlob(finalBlob);
            setResultUrl(url);
            setOutputDims({ width: totalW, height: totalH });
          } else {
            onNotifyRef.current('Render Failed', 'Could not export rounded image from this file.', 'error');
          }
          setIsProcessing(false);
        },
        outputFormat,
        quality
      );
    };

    const delay = isNewFile ? 0 : 75;
    let rafId: number | null = null;
    const timer = setTimeout(() => {
      rafId = requestAnimationFrame(() => {
        void render();
      });
    }, delay);

    return () => {
      clearTimeout(timer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [
    currentImage,
    radius,
    linkCorners,
    corners,
    aspectMode,
    panX,
    panY,
    cropZoom,
    borderWidth,
    borderColor,
    bgColor,
    shadowMode,
    outputFormat,
  ]);

  useEffect(() => {
    return () => {
      if (activeResultUrlRef.current) {
        URL.revokeObjectURL(activeResultUrlRef.current);
        activeResultUrlRef.current = null;
      }
    };
  }, []);

  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const resolveOutputFilename = useCallback(() => {
    const ext = FORMAT_EXT[outputFormat];
    const baseName = (currentImage?.name || 'image').replace(/\.[^/.]+$/, '');
    const raw = (customFilename.trim() || `${baseName}-rounded`).replace(/\.[^/.]+$/, '');
    return `${raw}.${ext}`;
  }, [currentImage, customFilename, outputFormat]);

  const handleDownload = useCallback(() => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveOutputFilename();
    triggerFileDownload(resultBlob, filename);
    onNotify('Rounded Image Downloaded!', `Saved ${filename}`, 'success');
  }, [resultBlob, currentImage, resolveOutputFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      onNotify(
        'Copied to Clipboard',
        `Rounded ${FORMAT_LABEL[outputFormat]} copied. Paste (Ctrl+V) it anywhere.`,
        'success'
      );
    } else {
      onNotify('Copy Failed', ok.error || 'Your browser could not copy image directly to clipboard.', 'error');
    }
  }, [resultBlob, outputFormat, onNotify]);

  const handleShare = useCallback(async () => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveOutputFilename();
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'Rounded Image',
      text: 'Created with FileWala Rounded Corner Tool.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Image shared successfully.', 'success');
    }
  }, [resultBlob, currentImage, resolveOutputFilename, onNotify]);

  const handleGetSendFiles = useCallback(async () => {
    if (!resultBlob || !currentImage) return null;
    const filename = resolveOutputFilename();
    return [new File([resultBlob], filename, { type: resultBlob.type || outputFormat })];
  }, [resultBlob, currentImage, resolveOutputFilename, outputFormat]);

  // Global Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'n' || e.key === 'N' || e.key === 'Escape') {
        if (currentImage) {
          e.preventDefault();
          resetImage();
          setResultBlob(null);
          setResultUrl(null);
          setOutputDims(null);
          onNotify('Reset', 'Cleared workspace.', 'info');
          return;
        }
      }

      if (e.key === 'd' || e.key === 'D' || e.key === 'Enter') {
        if (resultBlob) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentImage, resultBlob, handleDownload, resetImage, onNotify]);

  const canPanPreview = aspectMode === 'square' && !showOriginalPreview;

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPanPreview) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPan(true);
    panDragStartRef.current = { x: e.clientX, y: e.clientY, panX, panY };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPan || !panDragStartRef.current) return;
    const dx = e.clientX - panDragStartRef.current.x;
    const dy = e.clientY - panDragStartRef.current.y;
    const sensitivity = 0.75;
    setPanX(Math.max(-100, Math.min(100, Math.round(panDragStartRef.current.panX - dx * sensitivity))));
    setPanY(Math.max(-100, Math.min(100, Math.round(panDragStartRef.current.panY - dy * sensitivity))));
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingPan) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsDraggingPan(false);
    panDragStartRef.current = null;
  };

  const allCornersEqual =
    corners.tl === corners.tr && corners.tr === corners.br && corners.br === corners.bl;
  const effectiveRadius = linkCorners ? radius : allCornersEqual ? corners.tl : null;
  const isCircleShape = effectiveRadius === 50 && aspectMode === 'square';
  const radiusLabel = isCircleShape
    ? 'Circle (1:1)'
    : effectiveRadius !== null
      ? `${effectiveRadius}%`
      : `${corners.tl}/${corners.tr}/${corners.br}/${corners.bl}%`;
  const hasActiveStyle = borderWidth > 0 || shadowMode !== 'none' || bgColor !== 'transparent';

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!currentImage) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!currentImage) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!currentImage) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void loadFile(f);
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && currentImage && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop image to replace
            </span>
          </div>
        </div>
      )}

      {!currentImage ? (
        <ImageDropzoneShell
          title="Rounded Corner Image Maker"
          srSubtitle="Round image corners or generate circular avatar photos with custom border strokes and transparent background."
          ariaLabel="Drop image or click to browse"
          accept="image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif"
          isBusy={isUploading}
          errorMessage={uploadError}
          isDark={isDark}
          onFilesSelected={(files) => {
            if (files[0]) void loadFile(files[0]);
          }}
        />
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          <WorkbenchHeader
            title="Rounded Corner Maker"
            onReset={() => {
              resetImage();
              setResultBlob(null);
              setResultUrl(null);
              setOutputDims(null);
            }}
            onReplace={() => replaceInputRef.current?.click()}
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={`${outputDims?.width || currentImage.width}×${outputDims?.height || currentImage.height}px · ${resultBlob ? formatBytes(resultBlob.size) : formatBytes(currentImage.sizeBytes)}`}
            thumbnailSrc={resultUrl || currentImage.previewUrl}
            headerAction={
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                {outputFormat === 'image/jpeg'
                  ? 'Solid JPG'
                  : `Transparent ${FORMAT_LABEL[outputFormat]}`}
              </span>
            }
            canvasClassName="border-zinc-200/80 dark:border-zinc-800/80"
            canvasContent={
              <div
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className={`relative w-full h-full flex items-center justify-center rounded-lg touch-none ${
                  canPanPreview ? (isDraggingPan ? 'cursor-grabbing' : 'cursor-grab') : ''
                }`}
                style={{
                  backgroundImage: `linear-gradient(45deg, ${isDark ? '#18181b' : '#f0f0f0'} 25%, transparent 25%), linear-gradient(-45deg, ${isDark ? '#18181b' : '#f0f0f0'} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${isDark ? '#18181b' : '#f0f0f0'} 75%), linear-gradient(-45deg, transparent 75%, ${isDark ? '#18181b' : '#f0f0f0'} 75%)`,
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                {canPanPreview && (
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-900/75 text-white backdrop-blur-xs pointer-events-none">
                    Drag to position · {cropZoom.toFixed(1)}×
                  </span>
                )}
                {(showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)) && (
                  <img
                    src={showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)}
                    alt={showOriginalPreview ? 'Original image' : 'Rounded preview'}
                    draggable={false}
                    className="w-full h-full max-h-full max-w-full object-contain drop-shadow-sm pointer-events-none"
                  />
                )}
              </div>
            }
            footerLeft={
              <button
                type="button"
                disabled={!resultUrl}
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
            onCopy={handleCopy}
            isCopied={isCopied}
            copyDisabled={!resultBlob || isProcessing}
            onShare={handleShare}
            shareDisabled={!resultBlob || isProcessing}
            rightSummaryCard={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums truncate">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {formatBytes(currentImage.sizeBytes)}
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {resultBlob ? formatBytes(resultBlob.size) : '...'}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    · {outputDims ? `${outputDims.width}×${outputDims.height}` : `${currentImage.width}×${currentImage.height}`}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                  {radiusLabel}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2">
                {/* Header + Clean 2-Tab Switch (Shape | Style) */}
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
                      onClick={() => setActiveTab('shape')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'shape'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Shape
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('style')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'style'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <span>Style</span>
                      {hasActiveStyle && <span className="w-1.5 h-1.5 rounded-full bg-red-500" />}
                    </button>
                  </div>
                </div>

                {/* Tab Body (Fits cleanly inside 550px frame with zero scroll) */}
                {activeTab === 'shape' ? (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Quick Presets */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {[10, 20, 30, 50].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setLinkCorners(true);
                            setRadius(r);
                            setCorners({ tl: r, tr: r, br: r, bl: r });
                            if (r === 50) {
                              setAspectMode('square');
                            }
                          }}
                          className={`py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer text-center ${
                            linkCorners && radius === r && (r !== 50 || aspectMode === 'square')
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                          }`}
                        >
                          {r === 50 ? 'Circle' : `${r}%`}
                        </button>
                      ))}
                    </div>

                    {/* Corner Curvature Slider or Compact 4-Corner Sliders */}
                    {linkCorners ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                            Radius
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded ${
                                isDark ? 'text-white bg-zinc-800' : 'text-zinc-900 bg-zinc-100'
                              }`}
                            >
                              {radius}%
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCorners({ tl: radius, tr: radius, br: radius, bl: radius });
                                setLinkCorners(false);
                              }}
                              title="Customize individual corners"
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                                isDark
                                  ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                              }`}
                            >
                              <LinkIcon className="w-2.5 h-2.5" />
                              <span>4-Corner</span>
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={50}
                          step={1}
                          value={radius}
                          aria-label="Corner radius slider"
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setRadius(v);
                            setCorners({ tl: v, tr: v, br: v, bl: v });
                          }}
                          className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 focus:outline-none bg-zinc-200 dark:bg-zinc-700"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                            Corners
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRadius(corners.tl);
                              setLinkCorners(true);
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 cursor-pointer"
                          >
                            <Unlink className="w-2.5 h-2.5" />
                            <span>Link All</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
                          {(
                            [
                              { key: 'tl', label: 'TL' },
                              { key: 'tr', label: 'TR' },
                              { key: 'bl', label: 'BL' },
                              { key: 'br', label: 'BR' },
                            ] as const
                          ).map((c) => (
                            <div key={c.key} className="flex items-center gap-1.5">
                              <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 w-4 shrink-0">
                                {c.label}
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={50}
                                step={1}
                                value={corners[c.key]}
                                aria-label={`${c.label} corner radius`}
                                onChange={(e) =>
                                  setCorners((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))
                                }
                                className="flex-1 min-w-0 h-1 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                              />
                              <span className="text-[10px] font-mono font-semibold text-zinc-500 dark:text-zinc-400 w-6 text-right shrink-0">
                                {corners[c.key]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Frame Aspect Mode */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                      <span className={`text-xs font-medium shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Frame
                      </span>
                      <div className="grid grid-cols-2 gap-1 flex-1 max-w-[195px]">
                        <button
                          type="button"
                          onClick={() => setAspectMode('original')}
                          className={`py-1 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer text-center ${
                            aspectMode === 'original'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark
                                ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          Original
                        </button>
                        <button
                          type="button"
                          onClick={() => setAspectMode('square')}
                          className={`py-1 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer text-center ${
                            aspectMode === 'square'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark
                                ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          1:1 Square
                        </button>
                      </div>
                    </div>

                    {/* Ultra-Compact Single-Row Framing Controls (Shown only in 1:1 Square mode) */}
                    {aspectMode === 'square' && (
                      <div className="px-2 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-700/50 flex items-center gap-2">
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[
                            { label: 'Top', y: -100 },
                            { label: 'Mid', y: 0 },
                            { label: 'Bot', y: 100 },
                          ].map((pos) => (
                            <button
                              key={pos.label}
                              type="button"
                              onClick={() => {
                                setPanX(0);
                                setPanY(pos.y);
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                (pos.y === 0 ? panX === 0 && panY === 0 : panY === pos.y)
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'bg-zinc-200/80 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {pos.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={2.5}
                          step={0.05}
                          value={cropZoom}
                          aria-label="Crop zoom"
                          onChange={(e) => setCropZoom(Number(e.target.value))}
                          className="flex-1 min-w-0 h-1 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                        />
                        <span className="text-[10px] font-mono font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                          {cropZoom.toFixed(1)}×
                        </span>
                        {(panX !== 0 || panY !== 0 || cropZoom > 1) && (
                          <button
                            type="button"
                            aria-label="Reset framing"
                            onClick={() => {
                              setPanX(0);
                              setPanY(0);
                              setCropZoom(1);
                            }}
                            className="p-0.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer shrink-0"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Border Stroke */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          Border Stroke
                        </span>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums px-1.5 py-0.5 rounded ${
                            isDark ? 'text-white bg-zinc-800' : 'text-zinc-900 bg-zinc-100'
                          }`}
                        >
                          {borderWidth}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        step={1}
                        value={borderWidth}
                        aria-label="Border stroke width"
                        onChange={(e) => setBorderWidth(Number(e.target.value))}
                        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                      />
                      {borderWidth > 0 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Stroke Color</span>
                          <div className="flex items-center gap-1.5">
                            <SafeColorInput
                              aria-label="Custom border color"
                              value={borderColor}
                              onChange={setBorderColor}
                              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                            />
                            {['#ffffff', '#000000', '#3b82f6', '#ef4444', '#10b981'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setBorderColor(c)}
                                className={`w-4 h-4 rounded border cursor-pointer ${
                                  borderColor === c ? 'ring-2 ring-red-500 border-white' : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Drop Shadow */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Drop Shadow
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['none', 'soft', 'deep'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setShadowMode(s)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                              shadowMode === s
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : isDark
                                  ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                            }`}
                          >
                            {s === 'none' ? 'Off' : s}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Corner Fill */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Corner Fill
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBgColor('transparent')}
                          disabled={outputFormat === 'image/jpeg'}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                            bgColor === 'transparent' && outputFormat !== 'image/jpeg'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark
                                ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          Transparent
                        </button>
                        <SafeColorInput
                          aria-label="Custom corner background color"
                          value={bgColor === 'transparent' ? '#ffffff' : bgColor}
                          onChange={setBgColor}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
                        {['#ffffff', '#000000'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setBgColor(c)}
                            className={`w-4 h-4 rounded border cursor-pointer ${
                              bgColor === c ? 'ring-2 ring-red-500 border-white' : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`Background ${c}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Always-Visible Format Row */}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Format
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['image/png', 'image/webp', 'image/jpeg'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setOutputFormat(fmt)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          outputFormat === fmt
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : isDark
                              ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                              : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                        }`}
                      >
                        {FORMAT_LABEL[fmt]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            }
            rightActions={
              <>
                <button
                  type="button"
                  disabled={!resultBlob}
                  onClick={handleDownload}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Download Rounded {FORMAT_LABEL[outputFormat]}</span>
                </button>
                <SendToToolBar
                  currentToolId="round-corners"
                  disabled={!resultBlob}
                  getFiles={handleGetSendFiles}
                />
              </>
            }
          />

          <MobileStickyBar
            onDownload={handleDownload}
            disabled={!resultBlob}
            isProcessing={isProcessing}
            statsLabel={resultBlob ? formatBytes(resultBlob.size) : 'Rendering...'}
            statsSubLabel={isCircleShape ? `Circle ${FORMAT_LABEL[outputFormat]}` : `${radiusLabel} ${FORMAT_LABEL[outputFormat]}`}
            downloadLabel={`Download ${FORMAT_LABEL[outputFormat]}`}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="round-corners" />
      </div>
    </div>
  );
};
