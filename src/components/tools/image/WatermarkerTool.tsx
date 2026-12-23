'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  Eye,
  RotateCcw,
  UploadCloud,
  ImagePlus,
} from 'lucide-react';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { SendToToolBar } from '../common/SendToToolBar';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SafeColorInput } from '../common/SafeColorInput';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { triggerFileDownload, formatBytes } from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';
import { CanvasEngine } from '../../../core/engine/CanvasEngine';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../../utils/clipboardAndShare';

type WatermarkType = 'text' | 'logo';
type FontStyle = 'sans' | 'serif' | 'mono';
type ControlTab = 'content' | 'layout';
type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';
type AnchorPreset =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'mid-left'
  | 'center'
  | 'mid-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

const ANCHOR_COORDS: Record<AnchorPreset, { x: number; y: number; short: string }> = {
  'top-left': { x: 0, y: 0, short: 'TL' },
  'top-center': { x: 0.5, y: 0, short: 'TC' },
  'top-right': { x: 1, y: 0, short: 'TR' },
  'mid-left': { x: 0, y: 0.5, short: 'ML' },
  'center': { x: 0.5, y: 0.5, short: 'CTR' },
  'mid-right': { x: 1, y: 0.5, short: 'MR' },
  'bottom-left': { x: 0, y: 1, short: 'BL' },
  'bottom-center': { x: 0.5, y: 1, short: 'BC' },
  'bottom-right': { x: 1, y: 1, short: 'BR' },
};

const ANCHOR_ORDER: AnchorPreset[] = [
  'top-left',
  'top-center',
  'top-right',
  'mid-left',
  'center',
  'mid-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

const FONT_CSS: Record<FontStyle, string> = {
  sans: 'system-ui, -apple-system, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
};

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

export const WatermarkerTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { currentImage, isLoading: isUploading, error: uploadError, loadFile, reset: resetImage } = useImageUpload();

  const [activeTab, setActiveTab] = useState<ControlTab>('content');
  const [type, setType] = useState<WatermarkType>('text');
  const [tileRepeat, setTileRepeat] = useState<boolean>(false);

  // Text settings
  const [text, setText] = useState<string>('© Studio 2026');
  const [fontSize, setFontSize] = useState<number>(36);
  const [fontStyle, setFontStyle] = useState<FontStyle>('sans');
  const [color, setColor] = useState<string>('#ffffff');
  const [textShadow, setTextShadow] = useState<boolean>(true);

  // Logo settings
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoName, setLogoName] = useState<string>('');
  const [logoScale, setLogoScale] = useState<number>(20); // 5% to 60% of canvas width

  // Placement & Appearance
  const [opacity, setOpacity] = useState<number>(75);
  const [anchor, setAnchor] = useState<AnchorPreset | 'custom'>('bottom-right');
  const [posNorm, setPosNorm] = useState<{ x: number; y: number }>({ x: 1, y: 1 });
  const [marginPct, setMarginPct] = useState<number>(4); // 1% to 12%
  const [rotation, setRotation] = useState<number>(0); // -45 to +45 for single; tile defaults to -25 via tileAngle
  const [tileAngle, setTileAngle] = useState<number>(-25);
  const [tileDensity, setTileDensity] = useState<number>(1.8); // multiplier 1.2 to 3.0

  // Export & Preview UI
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('image/jpeg');
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isDraggingWatermark, setIsDraggingWatermark] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [outputDims, setOutputDims] = useState<{ width: number; height: number } | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const loadedInitialRef = useRef<File | null>(null);
  const lastImageRef = useRef<File | null>(null);
  const renderSeqRef = useRef<number>(0);
  const activeResultUrlRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);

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

  // Auto-select transparency-preserving format when new PNG/WebP/SVG arrives
  useEffect(() => {
    if (!currentImage) {
      lastImageRef.current = null;
      setCustomFilename('');
      return;
    }
    if (currentImage.file !== lastImageRef.current) {
      lastImageRef.current = currentImage.file;
      setShowOriginalPreview(false);
      const mime = currentImage.format.toLowerCase();
      const autoFmt: OutputFormat =
        mime.includes('png') || mime.includes('svg') || /\.png$|\.svg$/i.test(currentImage.name)
          ? 'image/png'
          : mime.includes('webp') || /\.webp$/i.test(currentImage.name)
            ? 'image/webp'
            : 'image/jpeg';
      setOutputFormat(autoFmt);
      const base = currentImage.name.replace(/\.[^/.]+$/, '');
      setCustomFilename(`${base}-watermarked.${FORMAT_EXT[autoFmt]}`);
    } else {
      const ext = FORMAT_EXT[outputFormat];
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

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const img = await CanvasEngine.loadImage(file);
      setLogoImg(img);
      setLogoName(file.name);
    } catch {
      onNotify('Invalid Logo Image', 'Could not decode the selected logo file.', 'error');
    }
  };

  useEffect(() => {
    return () => {
      if (activeResultUrlRef.current) {
        URL.revokeObjectURL(activeResultUrlRef.current);
        activeResultUrlRef.current = null;
      }
    };
  }, []);

  // Main race-safe watermark render engine (immediate on new image, debounced during drags)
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
      const vectorScale = isSvg && Math.max(rawW, rawH) < 1024 ? 1024 / Math.max(rawW, rawH) : 1;

      const { width: w, height: h } = CanvasEngine.clampDimensions(
        Math.round(rawW * vectorScale),
        Math.round(rawH * vectorScale),
        16000000
      );

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { alpha: outputFormat !== 'image/jpeg' });
      if (!ctx) {
        if (seq === renderSeqRef.current) {
          setIsProcessing(false);
          onNotifyRef.current('Render Failed', 'Canvas 2D context could not be initialized.', 'error');
        }
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (outputFormat === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }

      ctx.drawImage(img, 0, 0, w, h);

      const alpha = Math.max(0.05, Math.min(1, opacity / 100));
      ctx.save();
      ctx.globalAlpha = alpha;

      const minDim = Math.min(w, h);
      const margin = Math.round(minDim * (marginPct / 100));

      if (type === 'text') {
        const displayText = text || ' ';
        const scaledFontSize = Math.max(12, Math.round(fontSize * (w / 1200)));
        ctx.font = `bold ${scaledFontSize}px ${FONT_CSS[fontStyle]}`;
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';

        if (textShadow) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
          ctx.shadowBlur = Math.max(2, Math.round(scaledFontSize * 0.14));
          ctx.shadowOffsetX = Math.max(1, Math.round(scaledFontSize * 0.04));
          ctx.shadowOffsetY = Math.max(1, Math.round(scaledFontSize * 0.04));
        }

        const metrics = ctx.measureText(displayText);
        const itemW = Math.max(scaledFontSize, metrics.width);
        const itemH = scaledFontSize;

        if (tileRepeat) {
          const stepX = Math.max(itemW * 1.15 + scaledFontSize * 1.4, scaledFontSize * 4) * (tileDensity / 1.8);
          const stepY = Math.max(itemH * 2.5, scaledFontSize * 3) * (tileDensity / 1.8);
          const diag = Math.ceil(Math.hypot(w, h));
          ctx.translate(w / 2, h / 2);
          ctx.rotate((tileAngle * Math.PI) / 180);

          let rowIndex = 0;
          for (let y = -diag; y <= diag; y += stepY) {
            const stagger = rowIndex % 2 === 1 ? stepX * 0.5 : 0;
            for (let x = -diag - stepX; x <= diag + stepX; x += stepX) {
              ctx.fillText(displayText, x + stagger, y);
            }
            rowIndex++;
          }
        } else {
          const usableW = Math.max(0, w - margin * 2 - itemW);
          const usableH = Math.max(0, h - margin * 2 - itemH);
          const cx = margin + itemW / 2 + posNorm.x * usableW;
          const cy = margin + itemH / 2 + posNorm.y * usableH;

          ctx.translate(cx, cy);
          ctx.rotate((rotation * Math.PI) / 180);
          ctx.fillText(displayText, 0, 0);
        }
      } else if (type === 'logo' && logoImg) {
        const lw = Math.max(1, logoImg.naturalWidth || logoImg.width || 100);
        const lh = Math.max(1, logoImg.naturalHeight || logoImg.height || 100);
        const targetW = Math.max(16, w * (logoScale / 100));
        const targetH = targetW * (lh / lw);

        if (tileRepeat) {
          const stepX = (targetW * 1.4 + minDim * 0.06) * (tileDensity / 1.8);
          const stepY = (targetH * 1.6 + minDim * 0.06) * (tileDensity / 1.8);
          const diag = Math.ceil(Math.hypot(w, h));
          ctx.translate(w / 2, h / 2);
          ctx.rotate((tileAngle * Math.PI) / 180);

          let rowIndex = 0;
          for (let y = -diag; y <= diag; y += stepY) {
            const stagger = rowIndex % 2 === 1 ? stepX * 0.5 : 0;
            for (let x = -diag - stepX; x <= diag + stepX; x += stepX) {
              ctx.drawImage(logoImg, x + stagger - targetW / 2, y - targetH / 2, targetW, targetH);
            }
            rowIndex++;
          }
        } else {
          const usableW = Math.max(0, w - margin * 2 - targetW);
          const usableH = Math.max(0, h - margin * 2 - targetH);
          const cx = margin + targetW / 2 + posNorm.x * usableW;
          const cy = margin + targetH / 2 + posNorm.y * usableH;

          ctx.translate(cx, cy);
          ctx.rotate((rotation * Math.PI) / 180);
          ctx.drawImage(logoImg, -targetW / 2, -targetH / 2, targetW, targetH);
        }
      }

      ctx.restore();

      const quality = outputFormat === 'image/png' ? undefined : 0.93;
      canvas.toBlob(
        (blob) => {
          let finalBlob = blob;
          if (!finalBlob) {
            try {
              const fallbackMime = outputFormat === 'image/jpeg' ? 'image/jpeg' : 'image/png';
              const dataUrl = canvas.toDataURL(fallbackMime, quality);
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
          canvas.width = 0;
          canvas.height = 0;
          if (seq !== renderSeqRef.current) return;
          if (finalBlob) {
            if (activeResultUrlRef.current) URL.revokeObjectURL(activeResultUrlRef.current);
            const url = URL.createObjectURL(finalBlob);
            activeResultUrlRef.current = url;
            setResultBlob(finalBlob);
            setResultUrl(url);
            setOutputDims({ width: w, height: h });
          } else {
            onNotifyRef.current('Render Failed', 'Could not export watermarked photo from this file.', 'error');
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
    type,
    text,
    fontSize,
    fontStyle,
    color,
    textShadow,
    opacity,
    posNorm,
    marginPct,
    rotation,
    tileRepeat,
    tileAngle,
    tileDensity,
    logoImg,
    logoScale,
    outputFormat,
  ]);

  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const resolveFilename = useCallback(() => {
    const ext = FORMAT_EXT[outputFormat];
    const baseName = (currentImage?.name || 'image').replace(/\.[^/.]+$/, '');
    const cleanBase = (customFilename.trim() || `${baseName}-watermarked`).replace(/\.[^/.]+$/, '');
    return `${cleanBase}.${ext}`;
  }, [currentImage, customFilename, outputFormat]);

  const handleDownload = useCallback(() => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveFilename();
    triggerFileDownload(resultBlob, filename);
    onNotify('Watermarked Photo Saved!', `Saved ${filename}`, 'success');
  }, [resultBlob, currentImage, resolveFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      onNotify(
        'Copied to Clipboard',
        `Watermarked ${FORMAT_LABEL[outputFormat]} copied. Paste (Ctrl+V) it anywhere.`,
        'success'
      );
    } else {
      onNotify('Copy Failed', ok.error || 'Your browser could not copy image directly to clipboard.', 'error');
    }
  }, [resultBlob, outputFormat, onNotify]);

  const handleShare = useCallback(async () => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveFilename();
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'Watermarked Photo',
      text: 'Photo protected with FileWala Watermarker.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Photo shared successfully.', 'success');
    }
  }, [resultBlob, currentImage, resolveFilename, onNotify]);

  const handleGetSendFiles = useCallback(async () => {
    if (!resultBlob || !currentImage) return null;
    const filename = resolveFilename();
    return [new File([resultBlob], filename, { type: resultBlob.type || outputFormat })];
  }, [resultBlob, currentImage, resolveFilename, outputFormat]);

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

  // Drag watermark on canvas when Single placement is active
  const canDragWatermark = !tileRepeat && !showOriginalPreview && (type === 'text' || Boolean(logoImg));

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragWatermark) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingWatermark(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      x: posNorm.x,
      y: posNorm.y,
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingWatermark || !dragStartRef.current || !previewBoxRef.current) return;
    const rect = previewBoxRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragStartRef.current.clientX) / Math.max(80, rect.width * 0.72);
    const dy = (e.clientY - dragStartRef.current.clientY) / Math.max(80, rect.height * 0.72);
    setAnchor('custom');
    setPosNorm({
      x: Math.max(0, Math.min(1, Number((dragStartRef.current.x + dx).toFixed(3)))),
      y: Math.max(0, Math.min(1, Number((dragStartRef.current.y + dy).toFixed(3)))),
    });
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingWatermark) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsDraggingWatermark(false);
    dragStartRef.current = null;
  };

  const modeBadge = tileRepeat
    ? `Tile ${type === 'text' ? 'Text' : 'Logo'}`
    : `${type === 'text' ? 'Text' : 'Logo'} · ${anchor === 'custom' ? 'Custom' : ANCHOR_COORDS[anchor].short}`;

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

      <input
        ref={logoInputRef}
        type="file"
        accept="image/*,.svg,.png,.webp,.avif,.jpg,.jpeg"
        className="hidden"
        onChange={handleLogoUpload}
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
          title="Image Watermarker"
          srSubtitle="Protect photos and artwork with custom copyright text, logo stamps, or repeating anti-theft diagonal tiles."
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
            title="Image Watermarker"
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
                {FORMAT_LABEL[outputFormat]} Output
              </span>
            }
            canvasContent={
              <div
                ref={previewBoxRef}
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className={`relative w-full h-full flex items-center justify-center rounded-lg touch-none ${
                  canDragWatermark ? (isDraggingWatermark ? 'cursor-grabbing' : 'cursor-grab') : ''
                }`}
              >
                {canDragWatermark && (
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-900/75 text-white backdrop-blur-xs pointer-events-none">
                    Drag to position watermark
                  </span>
                )}
                {(showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)) && (
                  <img
                    src={showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)}
                    alt={showOriginalPreview ? 'Original image' : 'Watermarked preview'}
                    draggable={false}
                    className="w-full h-full max-h-full max-w-full object-contain rounded-md shadow-xs pointer-events-none"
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
                  {modeBadge}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2">
                {/* Header + Clean 2-Tab Switch (Content | Layout) */}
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
                      onClick={() => setActiveTab('content')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'content'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Content
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('layout')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'layout'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Layout
                    </button>
                  </div>
                </div>

                {activeTab === 'content' ? (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Type + Single/Tile Toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`inline-flex p-0.5 rounded-lg text-[11px] border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                        <button
                          type="button"
                          onClick={() => setType('text')}
                          className={`px-2.5 py-0.5 rounded-md font-semibold cursor-pointer ${
                            type === 'text'
                              ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          Text
                        </button>
                        <button
                          type="button"
                          onClick={() => setType('logo')}
                          className={`px-2.5 py-0.5 rounded-md font-semibold cursor-pointer ${
                            type === 'logo'
                              ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          Logo
                        </button>
                      </div>

                      <div className={`inline-flex p-0.5 rounded-lg text-[11px] border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                        <button
                          type="button"
                          onClick={() => setTileRepeat(false)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            !tileRepeat
                              ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          Single
                        </button>
                        <button
                          type="button"
                          onClick={() => setTileRepeat(true)}
                          className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                            tileRepeat
                              ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          Tile Grid
                        </button>
                      </div>
                    </div>

                    {type === 'text' ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder="e.g. © Studio 2026"
                          className={`w-full px-2.5 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                            isDark
                              ? 'bg-zinc-800 border-zinc-700 text-white'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                          }`}
                        />

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Font Size</span>
                              <span className="font-mono font-semibold">{fontSize}px</span>
                            </div>
                            <input
                              type="range"
                              min={14}
                              max={96}
                              value={fontSize}
                              onChange={(e) => setFontSize(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Opacity</span>
                              <span className="font-mono font-semibold">{opacity}%</span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={opacity}
                              onChange={(e) => setOpacity(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {(['sans', 'serif', 'mono'] as const).map((fs) => (
                              <button
                                key={fs}
                                type="button"
                                onClick={() => setFontStyle(fs)}
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer ${
                                  fontStyle === fs
                                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                    : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                                }`}
                              >
                                {fs}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setTextShadow((v) => !v)}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                textShadow
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                  : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              Shadow
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <SafeColorInput
                              aria-label="Watermark text color"
                              value={color}
                              onChange={setColor}
                              className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                            />
                            {['#ffffff', '#000000', '#ef4444'].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setColor(c)}
                                className={`w-4 h-4 rounded border cursor-pointer ${
                                  color === c ? 'ring-2 ring-red-500 border-white' : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                                style={{ backgroundColor: c }}
                                aria-label={`Text color ${c}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className={`w-full py-2 px-3 rounded-lg border border-dashed flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                            isDark
                              ? 'border-zinc-700 bg-zinc-800/60 hover:bg-zinc-800 text-zinc-200'
                              : 'border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-800'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0 truncate">
                            <ImagePlus className="w-4 h-4 text-red-500 shrink-0" />
                            <span className="truncate font-medium">
                              {logoImg ? (logoName || 'Logo loaded') : 'Choose PNG / SVG Logo'}
                            </span>
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shrink-0">
                            {logoImg ? 'Change' : 'Browse'}
                          </span>
                        </button>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Logo Scale</span>
                              <span className="font-mono font-semibold">{logoScale}%</span>
                            </div>
                            <input
                              type="range"
                              min={5}
                              max={60}
                              value={logoScale}
                              onChange={(e) => setLogoScale(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Opacity</span>
                              <span className="font-mono font-semibold">{opacity}%</span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              value={opacity}
                              onChange={(e) => setOpacity(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {!tileRepeat ? (
                      <>
                        {/* 3x3 Visual Position Grid + Drag Reset */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 flex-1">
                            <span className={`text-xs font-medium block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              Position
                            </span>
                            <span className="text-[10px] text-zinc-400 block leading-snug">
                              Click a cell or drag directly on preview.
                            </span>
                            {(anchor === 'custom' || rotation !== 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAnchor('bottom-right');
                                  setPosNorm(ANCHOR_COORDS['bottom-right']);
                                  setRotation(0);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 cursor-pointer"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-1 w-[132px] shrink-0">
                            {ANCHOR_ORDER.map((pos) => (
                              <button
                                key={pos}
                                type="button"
                                onClick={() => {
                                  setAnchor(pos);
                                  setPosNorm({ x: ANCHOR_COORDS[pos].x, y: ANCHOR_COORDS[pos].y });
                                }}
                                className={`py-1.5 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer text-center ${
                                  anchor === pos
                                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                    : isDark
                                      ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                      : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                                }`}
                              >
                                {ANCHOR_COORDS[pos].short}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Rotation</span>
                              <span className="font-mono font-semibold">{rotation}°</span>
                            </div>
                            <input
                              type="range"
                              min={-45}
                              max={45}
                              step={1}
                              value={rotation}
                              onChange={(e) => setRotation(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Margin</span>
                              <span className="font-mono font-semibold">{marginPct}%</span>
                            </div>
                            <input
                              type="range"
                              min={1}
                              max={12}
                              step={1}
                              value={marginPct}
                              onChange={(e) => setMarginPct(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Diagonal Pattern Settings
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setTileAngle(-25);
                              setTileDensity(1.8);
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Default</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Angle</span>
                              <span className="font-mono font-semibold">{tileAngle}°</span>
                            </div>
                            <input
                              type="range"
                              min={-60}
                              max={60}
                              step={1}
                              value={tileAngle}
                              onChange={(e) => setTileAngle(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                              <span>Spacing</span>
                              <span className="font-mono font-semibold">{tileDensity.toFixed(1)}×</span>
                            </div>
                            <input
                              type="range"
                              min={1.1}
                              max={3.2}
                              step={0.1}
                              value={tileDensity}
                              onChange={(e) => setTileDensity(Number(e.target.value))}
                              className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Always-Visible Format Row */}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Format
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['image/jpeg', 'image/png', 'image/webp'] as const).map((fmt) => (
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
                  <span>Download Watermarked {FORMAT_LABEL[outputFormat]}</span>
                </button>
                <SendToToolBar
                  currentToolId="watermark-image"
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
            statsLabel={resultBlob ? formatBytes(resultBlob.size) : 'Preparing...'}
            statsSubLabel={`${outputDims?.width || currentImage.width}×${outputDims?.height || currentImage.height}px · ${FORMAT_LABEL[outputFormat]}`}
            downloadLabel={`Download ${FORMAT_LABEL[outputFormat]}`}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="watermark-image" />
      </div>
    </div>
  );
};
