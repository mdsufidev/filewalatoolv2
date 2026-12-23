'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  Eye,
  RotateCcw,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { MobileStickyBar } from './common/MobileStickyBar';
import { SafeColorInput } from './common/SafeColorInput';
import { useImageUpload } from '../../hooks/useImageUpload';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import { formatBytes, triggerFileDownload } from '../../utils/memory';
import { useTheme } from '../../core/themeContext';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../utils/clipboardAndShare';

type ControlTab = 'presets' | 'tune' | 'fx';
type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';

interface StudioFilters {
  brightness: number; // 20..200 (100 default)
  contrast: number;   // 20..200 (100 default)
  saturation: number; // 0..200 (100 default)
  hue: number;        // -180..180 (0 default)
  blur: number;       // 0..20 (0 default)
  grayscale: number;  // 0..100 (0 default)
  sepia: number;      // 0..100 (0 default)
  vignette: number;   // 0..80 (0 default)
  sharpen: boolean;
}

const DEFAULT_FILTERS: StudioFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  vignette: 0,
  sharpen: false,
};

interface FilterPreset {
  id: string;
  label: string;
  swatch: string;
  values: Partial<StudioFilters>;
}

const FILTER_PRESETS: FilterPreset[] = [
  { id: 'original', label: 'Original', swatch: 'linear-gradient(135deg,#e4e4e7,#a1a1aa)', values: {} },
  {
    id: 'vivid',
    label: 'Vivid',
    swatch: 'linear-gradient(135deg,#f97316,#ec4899)',
    values: { brightness: 106, contrast: 118, saturation: 136, sharpen: true },
  },
  {
    id: 'warm',
    label: 'Warm',
    swatch: 'linear-gradient(135deg,#f59e0b,#d97706)',
    values: { brightness: 104, contrast: 108, saturation: 114, sepia: 24 },
  },
  {
    id: 'cool',
    label: 'Cool',
    swatch: 'linear-gradient(135deg,#06b6d4,#3b82f6)',
    values: { brightness: 102, contrast: 112, saturation: 94, hue: -14 },
  },
  {
    id: 'bw',
    label: 'B&W',
    swatch: 'linear-gradient(135deg,#fafafa,#27272a)',
    values: { grayscale: 100, contrast: 122, brightness: 104 },
  },
  {
    id: 'noir',
    label: 'Noir',
    swatch: 'linear-gradient(135deg,#52525b,#09090b)',
    values: { grayscale: 100, contrast: 148, brightness: 92, vignette: 45 },
  },
  {
    id: 'vintage',
    label: 'Vintage',
    swatch: 'linear-gradient(135deg,#d6b384,#78552b)',
    values: { sepia: 48, contrast: 94, brightness: 105, saturation: 85, vignette: 26 },
  },
  {
    id: 'cinema',
    label: 'Cinema',
    swatch: 'linear-gradient(135deg,#0f766e,#b45309)',
    values: { contrast: 124, saturation: 112, hue: -8, vignette: 34, sharpen: true },
  },
];

const FORMAT_EXT: Record<OutputFormat, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const FORMAT_LABEL: Record<OutputFormat, string> = {
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
};

function interpolatePreset(preset: FilterPreset, intensity: number): StudioFilters {
  const t = Math.max(0, Math.min(1, intensity / 100));
  const target = { ...DEFAULT_FILTERS, ...preset.values };
  const lerp = (base: number, dest: number) => Math.round(base + (dest - base) * t);
  return {
    brightness: lerp(DEFAULT_FILTERS.brightness, target.brightness),
    contrast: lerp(DEFAULT_FILTERS.contrast, target.contrast),
    saturation: lerp(DEFAULT_FILTERS.saturation, target.saturation),
    hue: lerp(DEFAULT_FILTERS.hue, target.hue),
    blur: lerp(DEFAULT_FILTERS.blur, target.blur),
    grayscale: lerp(DEFAULT_FILTERS.grayscale, target.grayscale),
    sepia: lerp(DEFAULT_FILTERS.sepia, target.sepia),
    vignette: lerp(DEFAULT_FILTERS.vignette, target.vignette),
    sharpen: t > 0.35 ? target.sharpen : false,
  };
}

function applyPixelFallbackFilters(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  f: StudioFilters
): void {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const bFactor = f.brightness / 100;
    const cFactor = f.contrast / 100;
    const sFactor = f.saturation / 100;
    const gAmt = f.grayscale / 100;
    const sepAmt = f.sepia / 100;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i] * bFactor;
      let g = data[i + 1] * bFactor;
      let b = data[i + 2] * bFactor;

      if (cFactor !== 1) {
        r = (r - 128) * cFactor + 128;
        g = (g - 128) * cFactor + 128;
        b = (b - 128) * cFactor + 128;
      }

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (sFactor !== 1) {
        r = luma + (r - luma) * sFactor;
        g = luma + (g - luma) * sFactor;
        b = luma + (b - luma) * sFactor;
      }

      if (gAmt > 0) {
        r = r * (1 - gAmt) + luma * gAmt;
        g = g * (1 - gAmt) + luma * gAmt;
        b = b * (1 - gAmt) + luma * gAmt;
      }

      if (sepAmt > 0) {
        const sr = r * 0.393 + g * 0.769 + b * 0.189;
        const sg = r * 0.349 + g * 0.686 + b * 0.168;
        const sb = r * 0.272 + g * 0.534 + b * 0.131;
        r = r * (1 - sepAmt) + sr * sepAmt;
        g = g * (1 - sepAmt) + sg * sepAmt;
        b = b * (1 - sepAmt) + sb * sepAmt;
      }

      data[i] = Math.min(255, Math.max(0, r));
      data[i + 1] = Math.min(255, Math.max(0, g));
      data[i + 2] = Math.min(255, Math.max(0, b));
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // ignore if cross-origin tainted
  }
}

function applySharpenConvolution(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const src = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const val =
            5 * src[idx + c] -
            src[((y - 1) * w + x) * 4 + c] -
            src[((y + 1) * w + x) * 4 + c] -
            src[(y * w + (x - 1)) * 4 + c] -
            src[(y * w + (x + 1)) * 4 + c];
          data[idx + c] = Math.min(255, Math.max(0, val));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // ignore
  }
}

export const FilterWatermarkTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { currentImage, isLoading: isUploading, error: uploadError, loadFile, reset: resetImage } = useImageUpload();

  // Studio Tab & Filter State
  const [activeTab, setActiveTab] = useState<ControlTab>('presets');
  const [activePresetId, setActivePresetId] = useState<string>('original');
  const [presetIntensity, setPresetIntensity] = useState<number>(100);
  const [filters, setFilters] = useState<StudioFilters>(DEFAULT_FILTERS);

  // Optional Watermark Overlay (applied ON TOP of adjusted image)
  const [enableStamp, setEnableStamp] = useState<boolean>(false);
  const [stampText, setStampText] = useState<string>('© Studio 2026');
  const [stampColor, setStampColor] = useState<string>('#ffffff');
  const [stampOpacity, setStampOpacity] = useState<number>(75);

  // Export & Preview UI
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('image/jpeg');
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [renderedSignature, setRenderedSignature] = useState<string>('');
  const [outputDims, setOutputDims] = useState<{ width: number; height: number } | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialRef = useRef<File | null>(null);
  const lastImageRef = useRef<File | null>(null);
  const lastRenderedFileRef = useRef<File | null>(null);
  const renderSeqRef = useRef<number>(0);
  const activeResultUrlRef = useRef<string | null>(null);

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const loadFileRef = useRef(loadFile);
  loadFileRef.current = loadFile;

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFile;
      void loadFile(initialFile);
    }
  }, [initialFile, loadFile]);

  // Sync filename extension and auto-pick lossless/matching default format on new upload
  useEffect(() => {
    if (!currentImage) {
      lastImageRef.current = null;
      setCustomFilename('');
      setResultBlob(null);
      setResultUrl(null);
      setOutputDims(null);
      setRenderedSignature('');
      return;
    }
    if (currentImage.file !== lastImageRef.current) {
      lastImageRef.current = currentImage.file;
      setShowOriginalPreview(false);
      setRenderedSignature('');
      const mime = currentImage.format.toLowerCase();
      const autoFmt: OutputFormat =
        mime.includes('png') || mime.includes('svg') || /\.png$|\.svg$/i.test(currentImage.name)
          ? 'image/png'
          : mime.includes('webp') || /\.webp$/i.test(currentImage.name)
            ? 'image/webp'
            : 'image/jpeg';
      setOutputFormat(autoFmt);
      const base = currentImage.name.replace(/\.[^/.]+$/, '');
      setCustomFilename(`${base}-edited.${FORMAT_EXT[autoFmt]}`);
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
      onNotifyRef.current('Unsupported or Unreadable Image', uploadError, 'error');
    }
  }, [uploadError]);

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

  useEffect(() => {
    return () => {
      if (activeResultUrlRef.current) {
        URL.revokeObjectURL(activeResultUrlRef.current);
        activeResultUrlRef.current = null;
      }
    };
  }, []);

  const currentRenderSig = `${currentImage?.name || ''}|${JSON.stringify(filters)}|${enableStamp}|${stampText}|${stampColor}|${stampOpacity}|${outputFormat}`;

  // Auto live canvas renderer (debounced 90ms on edits, instant on file open)
  useEffect(() => {
    if (!currentImage) return;
    const seq = ++renderSeqRef.current;
    const targetSig = currentRenderSig;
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
        if (seq === renderSeqRef.current) setIsProcessing(false);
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

      const supportsCtxFilter = typeof ctx.filter === 'string';
      if (supportsCtxFilter) {
        const blurScaled = filters.blur > 0 ? (filters.blur * Math.max(w, h)) / 1200 : 0;
        ctx.filter = [
          `brightness(${filters.brightness}%)`,
          `contrast(${filters.contrast}%)`,
          `saturate(${filters.saturation}%)`,
          `hue-rotate(${filters.hue}deg)`,
          `blur(${blurScaled.toFixed(2)}px)`,
          `grayscale(${filters.grayscale}%)`,
          `sepia(${filters.sepia}%)`,
        ].join(' ');
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = 'none';
      } else {
        ctx.drawImage(img, 0, 0, w, h);
        applyPixelFallbackFilters(ctx, w, h, filters);
      }

      if (filters.sharpen) {
        applySharpenConvolution(ctx, w, h);
      }

      // Vignette radial darkening
      if (filters.vignette > 0) {
        const cx = w / 2;
        const cy = h / 2;
        const outerR = Math.hypot(cx, cy);
        const innerR = outerR * 0.35;
        const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${(filters.vignette / 100) * 0.9})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Optional bottom-right stamp composited ON TOP of adjusted photo
      if (enableStamp && stampText.trim()) {
        const scaledSize = Math.max(14, Math.round(32 * (w / 1200)));
        const pad = Math.round(Math.min(w, h) * 0.04);
        ctx.save();
        ctx.globalAlpha = Math.max(0.1, Math.min(1, stampOpacity / 100));
        ctx.font = `600 ${scaledSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = stampColor;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 4;
        ctx.fillText(stampText, w - pad, h - pad);
        ctx.restore();
      }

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
            setRenderedSignature(targetSig);
          } else {
            onNotifyRef.current('Render Failed', 'Could not export adjusted photo.', 'error');
          }
          setIsProcessing(false);
        },
        outputFormat,
        quality
      );
    };

    const delay = isNewFile ? 0 : 90;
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
  }, [currentImage, filters, enableStamp, stampText, stampColor, stampOpacity, outputFormat, currentRenderSig]);

  const handleSelectPreset = (preset: FilterPreset) => {
    setActivePresetId(preset.id);
    if (preset.id === 'original') {
      setPresetIntensity(100);
      setFilters(DEFAULT_FILTERS);
    } else {
      setFilters(interpolatePreset(preset, presetIntensity));
    }
  };

  const handleIntensityChange = (val: number) => {
    setPresetIntensity(val);
    const activePreset = FILTER_PRESETS.find((p) => p.id === activePresetId);
    if (activePreset && activePreset.id !== 'original') {
      setFilters(interpolatePreset(activePreset, val));
    }
  };

  const handleFilterSlider = <K extends keyof StudioFilters>(key: K, value: StudioFilters[K]) => {
    setActivePresetId('custom');
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetAll = () => {
    setActivePresetId('original');
    setPresetIntensity(100);
    setFilters(DEFAULT_FILTERS);
    setEnableStamp(false);
  };

  const resolveFilename = useCallback(() => {
    const ext = FORMAT_EXT[outputFormat];
    const baseName = (currentImage?.name || 'image').replace(/\.[^/.]+$/, '');
    const raw = (customFilename.trim() || `${baseName}-edited`).replace(/\.[^/.]+$/, '');
    return `${raw}.${ext}`;
  }, [currentImage, customFilename, outputFormat]);

  const handleDownload = useCallback(() => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveFilename();
    triggerFileDownload(resultBlob, filename);
    onNotify('Image Downloaded!', `Saved ${filename}`, 'success');
  }, [resultBlob, currentImage, resolveFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      onNotify(
        'Copied to Clipboard',
        `Adjusted ${FORMAT_LABEL[outputFormat]} copied. Paste (Ctrl+V) anywhere.`,
        'success'
      );
    } else {
      onNotify('Copy Failed', ok.error || 'Could not copy image to clipboard.', 'error');
    }
  }, [resultBlob, outputFormat, onNotify]);

  const handleShare = useCallback(async () => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveFilename();
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'Edited Photo',
      text: 'Edited with FileWala Photo Filter Studio.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Image shared successfully.', 'success');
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
          onNotifyRef.current('Reset', 'Cleared workspace.', 'info');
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
  }, [currentImage, resultBlob, handleDownload, resetImage]);

  const isSyncedWithCanvas = Boolean(resultUrl) && renderedSignature === currentRenderSig;
  const liveCssFilter = `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturation}%) hue-rotate(${filters.hue}deg) blur(${filters.blur}px) grayscale(${filters.grayscale}%) sepia(${filters.sepia}%)`;
  const hasAnyEdits =
    filters.brightness !== 100 ||
    filters.contrast !== 100 ||
    filters.saturation !== 100 ||
    filters.hue !== 0 ||
    filters.blur !== 0 ||
    filters.grayscale !== 0 ||
    filters.sepia !== 0 ||
    filters.vignette !== 0 ||
    filters.sharpen ||
    enableStamp;

  const activePresetLabel =
    FILTER_PRESETS.find((p) => p.id === activePresetId)?.label || 'Custom';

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
          title="Photo Filters &amp; Color Adjustments"
          srSubtitle="Apply studio filter presets, fine-tune exposure, contrast, saturation, vignette, and sharpen images privately in-browser."
          ariaLabel="Drop image to edit filters or colors"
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
            title="Photo Filters &amp; Adjustments"
            onReset={() => {
              resetImage();
              handleResetAll();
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
              <img
                src={
                  showOriginalPreview
                    ? currentImage.previewUrl
                    : isSyncedWithCanvas && resultUrl
                      ? resultUrl
                      : currentImage.previewUrl
                }
                alt={showOriginalPreview ? 'Original image' : 'Filtered preview'}
                draggable={false}
                className="w-full h-full max-h-full max-w-full object-contain rounded-lg shadow-sm select-none"
                style={{
                  filter: showOriginalPreview || isSyncedWithCanvas ? undefined : liveCssFilter,
                }}
              />
            }
            footerLeft={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!currentImage}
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
                {hasAnyEdits && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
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
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                  {activePresetLabel}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2">
                {/* Header + Clean 3-Tab Switch (Presets | Tune | FX) */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    Studio
                  </span>

                  <div
                    className={`inline-flex p-0.5 rounded-lg text-[11px] border ${
                      isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
                    }`}
                  >
                    {(
                      [
                        { id: 'presets', label: 'Presets' },
                        { id: 'tune', label: 'Tune' },
                        { id: 'fx', label: 'FX' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`px-2 py-0.5 rounded-md font-semibold transition-all cursor-pointer ${
                          activeTab === t.id
                            ? isDark
                              ? 'bg-zinc-700 text-white shadow-2xs'
                              : 'bg-white text-zinc-900 shadow-2xs'
                            : isDark
                              ? 'text-zinc-400 hover:text-white'
                              : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeTab === 'presets' && (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    <div className="grid grid-cols-4 gap-1.5">
                      {FILTER_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectPreset(p)}
                          className={`p-1.5 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                            activePresetId === p.id
                              ? 'border-zinc-900 dark:border-white bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border-zinc-800 bg-zinc-850 text-zinc-300 hover:bg-zinc-800'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/40 shadow-2xs shrink-0"
                            style={{ background: p.swatch }}
                          />
                          <span className="text-[10px] font-semibold leading-none">{p.label}</span>
                        </button>
                      ))}
                    </div>

                    {activePresetId !== 'original' && activePresetId !== 'custom' && (
                      <div>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Filter Intensity</span>
                          <span className="font-mono font-semibold">{presetIntensity}%</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={presetIntensity}
                          onChange={(e) => handleIntensityChange(Number(e.target.value))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'tune' && (
                  <div className="space-y-1.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {(
                      [
                        { key: 'brightness', label: 'Brightness', min: 30, max: 180, unit: '%' },
                        { key: 'contrast', label: 'Contrast', min: 30, max: 180, unit: '%' },
                        { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                        { key: 'hue', label: 'Hue Shift', min: -180, max: 180, unit: '°' },
                      ] as const
                    ).map((s) => (
                      <div key={s.key}>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                          <span>{s.label}</span>
                          <span className="font-mono font-semibold">
                            {filters[s.key]}
                            {s.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          value={filters[s.key]}
                          onChange={(e) => handleFilterSlider(s.key, Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    ))}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => handleFilterSlider('sharpen', !filters.sharpen)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          filters.sharpen
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Sharpen {filters.sharpen ? 'ON' : 'OFF'}</span>
                      </button>

                      {hasAnyEdits && (
                        <button
                          type="button"
                          onClick={handleResetAll}
                          className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                        >
                          Reset All
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'fx' && (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Vignette</span>
                          <span className="font-mono font-semibold">{filters.vignette}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={80}
                          value={filters.vignette}
                          onChange={(e) => handleFilterSlider('vignette', Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Blur</span>
                          <span className="font-mono font-semibold">{filters.blur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          value={filters.blur}
                          onChange={(e) => handleFilterSlider('blur', Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Grayscale</span>
                          <span className="font-mono font-semibold">{filters.grayscale}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={filters.grayscale}
                          onChange={(e) => handleFilterSlider('grayscale', Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Sepia</span>
                          <span className="font-mono font-semibold">{filters.sepia}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={filters.sepia}
                          onChange={(e) => handleFilterSlider('sepia', Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    </div>

                    {/* Optional Signature Stamp Composited on Top */}
                    <div className="pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                          <input
                            type="checkbox"
                            checked={enableStamp}
                            onChange={(e) => setEnableStamp(e.target.checked)}
                            className="rounded border-zinc-300 text-red-600 focus:ring-red-500 w-3.5 h-3.5"
                          />
                          <span>Watermark Stamp</span>
                        </label>
                        {enableStamp && (
                          <div className="flex items-center gap-1.5">
                            <SafeColorInput
                              aria-label="Stamp text color"
                              value={stampColor}
                              onChange={setStampColor}
                              className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
                            />
                            <input
                              type="range"
                              min={20}
                              max={100}
                              value={stampOpacity}
                              aria-label="Stamp opacity"
                              onChange={(e) => setStampOpacity(Number(e.target.value))}
                              className="w-16 h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                            />
                          </div>
                        )}
                      </div>
                      {enableStamp && (
                        <input
                          type="text"
                          value={stampText}
                          onChange={(e) => setStampText(e.target.value)}
                          placeholder="© Studio 2026"
                          className={`w-full px-2 py-1 text-xs rounded-lg border focus:outline-none ${
                            isDark
                              ? 'bg-zinc-800 border-zinc-700 text-white'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                          }`}
                        />
                      )}
                    </div>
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
                  <span>Download Edited {FORMAT_LABEL[outputFormat]}</span>
                </button>
                <SendToToolBar
                  currentToolId="filter-adjust"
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
            statsSubLabel={`${activePresetLabel} · ${FORMAT_LABEL[outputFormat]}`}
            downloadLabel={`Download ${FORMAT_LABEL[outputFormat]}`}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="filter-adjust" />
      </div>
    </div>
  );
};
