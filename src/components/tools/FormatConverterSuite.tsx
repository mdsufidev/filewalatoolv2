'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  FileCode,
  Loader2,
  Eye,
  Zap,
} from 'lucide-react';
import { CanvasEngine, ImageFormat } from '../../core/engine/CanvasEngine';
import { convertHeicToJpeg } from '../../utils/heicHelper';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../utils/memory';
import { copyImageToClipboard, shareFileOrBlob } from '../../utils/clipboardAndShare';
import { useTheme } from '../../core/themeContext';
import { useFileTransfer } from '../../core/fileTransferContext';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { MobileStickyBar } from './common/MobileStickyBar';
import { SendToToolBar } from './common/SendToToolBar';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';

export type ConverterToolId =
  | 'png-to-webp'
  | 'webp-to-jpg'
  | 'heic-to-jpg'
  | 'jpg-to-webp'
  | 'png-to-jpg'
  | 'jpg-to-png'
  | 'avif-to-jpg'
  | 'svg-to-png';

export interface ConverterToolMeta {
  id: ConverterToolId;
  name: string;
  from: string;
  to: string;
  accept: string;
  targetFormat: ImageFormat;
  extension: string;
  description: string;
  badge?: string;
}

export const CONVERTER_TOOLS: ConverterToolMeta[] = [
  {
    id: 'png-to-webp',
    name: 'PNG to WebP',
    from: 'PNG',
    to: 'WebP',
    accept: 'image/png,.png',
    targetFormat: 'image/webp',
    extension: 'webp',
    description: 'Compress PNG by up to 80% while keeping alpha transparency intact.',
    badge: 'Popular',
  },
  {
    id: 'webp-to-jpg',
    name: 'WebP to JPG',
    from: 'WebP',
    to: 'JPG',
    accept: 'image/webp,.webp',
    targetFormat: 'image/jpeg',
    extension: 'jpg',
    description: 'Convert modern WebP graphics to universal, universally compatible JPEG.',
  },
  {
    id: 'heic-to-jpg',
    name: 'HEIC to JPG',
    from: 'HEIC',
    to: 'JPG',
    accept: '.heic,.heif,image/heic,image/heif',
    targetFormat: 'image/jpeg',
    extension: 'jpg',
    description: 'Decode Apple iPhone HEIC photos into standard JPEG files right in your browser.',
    badge: 'iPhone / iOS',
  },
  {
    id: 'jpg-to-webp',
    name: 'JPG to WebP',
    from: 'JPG',
    to: 'WebP',
    accept: 'image/jpeg,image/jpg,.jpg,.jpeg',
    targetFormat: 'image/webp',
    extension: 'webp',
    description: 'Convert heavy JPEG files to lightweight WebP for lightning-fast web performance.',
    badge: 'Modern Web',
  },
  {
    id: 'png-to-jpg',
    name: 'PNG to JPG',
    from: 'PNG',
    to: 'JPG',
    accept: 'image/png,.png',
    targetFormat: 'image/jpeg',
    extension: 'jpg',
    description: 'Convert PNG graphics with automatic crisp white background fill for transparency.',
  },
  {
    id: 'jpg-to-png',
    name: 'JPG to PNG',
    from: 'JPG',
    to: 'PNG',
    accept: 'image/jpeg,image/jpg,.jpg,.jpeg',
    targetFormat: 'image/png',
    extension: 'png',
    description: 'Convert JPEG images to uncompressed, lossless PNG image format.',
  },
  {
    id: 'avif-to-jpg',
    name: 'AVIF to JPG',
    from: 'AVIF',
    to: 'JPG',
    accept: 'image/avif,.avif',
    targetFormat: 'image/jpeg',
    extension: 'jpg',
    description: 'Transcode high-efficiency AVIF photos to standard JPEG for legacy photo editors.',
    badge: 'Next-Gen',
  },
  {
    id: 'svg-to-png',
    name: 'SVG to PNG',
    from: 'SVG',
    to: 'PNG',
    accept: 'image/svg+xml,.svg',
    targetFormat: 'image/png',
    extension: 'png',
    description: 'Rasterize vector SVG artwork into crisp, high-resolution PNG bitmap graphics.',
    badge: 'Vector',
  },
];

const normalizeToolId = (id?: string): ConverterToolId => {
  if (id && CONVERTER_TOOLS.some((t) => t.id === id)) {
    return id as ConverterToolId;
  }
  return 'png-to-webp';
};

interface FormatConverterSuiteProps {
  initialToolId?: ConverterToolId;
  initialFiles?: File[] | null;
  onClearPendingFiles?: () => void;
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
}

export const FormatConverterSuite: React.FC<FormatConverterSuiteProps> = ({
  initialToolId = 'png-to-webp',
  initialFiles,
  onClearPendingFiles,
  onNotify,
}) => {
  const [activeToolId, setActiveToolId] = useState<ConverterToolId>(() => normalizeToolId(initialToolId));
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedPreviewUrl, setConvertedPreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<'target-size' | 'quality'>('quality');
  const [quality, setQuality] = useState<number>(92);
  const [svgScale, setSvgScale] = useState<1 | 2 | 4>(2);
  const [targetKb, setTargetKb] = useState<number>(100);
  const [targetKbInput, setTargetKbInput] = useState<string>('100');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(null);
  const [outputDimensions, setOutputDimensions] = useState<{ width: number; height: number } | null>(null);
  const [wasDownscaled, setWasDownscaled] = useState<boolean>(false);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const imageElementRef = useRef<HTMLImageElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const executionIdRef = useRef<number>(0);
  const loadIdRef = useRef<number>(0);
  const debounceTimerRef = useRef<any>(null);

  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { setActiveWorkingImage } = useFileTransfer();
  const sourcePreviewUrlRef = useRef<string | null>(null);
  const convertedPreviewUrlRef = useRef<string | null>(null);
  sourcePreviewUrlRef.current = sourcePreviewUrl;
  convertedPreviewUrlRef.current = convertedPreviewUrl;

  useEffect(() => {
    if (initialToolId) {
      setActiveToolId(normalizeToolId(initialToolId));
    }
  }, [initialToolId]);

  const activeMeta = CONVERTER_TOOLS.find((t) => t.id === activeToolId) || CONVERTER_TOOLS[0];

  const runConversion = async (
    img: HTMLImageElement,
    currentQuality: number,
    currentTargetKb: number,
    currentMode: 'target-size' | 'quality',
    notifyOnSuccess: boolean = true,
    metaOverride?: ConverterToolMeta,
    sourceFileOverride?: File | null,
    currentSvgScale: 1 | 2 | 4 = svgScale
  ) => {
    const targetMeta = metaOverride || activeMeta;
    const activeSrcFile = sourceFileOverride !== undefined ? sourceFileOverride : sourceFile;
    const currentTaskId = ++executionIdRef.current;
    setIsProcessing(true);
    setWasDownscaled(false);
    try {
      let blob: Blob;
      const baseW = img.naturalWidth || img.width;
      const baseH = img.naturalHeight || img.height;
      const isSvgSrc = Boolean(
        activeSrcFile &&
          (activeSrcFile.type.toLowerCase().includes('svg') || /\.svg$/i.test(activeSrcFile.name))
      );
      let outW = isSvgSrc ? Math.round(baseW * currentSvgScale) : baseW;
      let outH = isSvgSrc ? Math.round(baseH * currentSvgScale) : baseH;
      let didDownscale = false;

      const normalizeMime = (mime?: string, name?: string) => {
        const raw = (mime || '').toLowerCase();
        if (raw === 'image/jpg' || (!raw && name && /\.jpe?g$/i.test(name))) return 'image/jpeg';
        if (raw === 'image/png' || (!raw && name && /\.png$/i.test(name))) return 'image/png';
        if (raw === 'image/webp' || (!raw && name && /\.webp$/i.test(name))) return 'image/webp';
        if (raw === 'image/avif' || (!raw && name && /\.avif$/i.test(name))) return 'image/avif';
        return raw;
      };

      const sourceMime = activeSrcFile ? normalizeMime(activeSrcFile.type, activeSrcFile.name) : '';
      const isExactSameFormat =
        currentMode === 'quality' &&
        Boolean(activeSrcFile) &&
        !isSvgSrc &&
        sourceMime !== '' &&
        sourceMime === targetMeta.targetFormat;

      if (isExactSameFormat && activeSrcFile) {
        // Exact same format pass-through: preserve original bytes with 0% size distortion & zero generation loss
        blob = activeSrcFile;
      } else if (currentMode === 'target-size') {
        const res = await CanvasEngine.compressToTargetSize(img, {
          targetKb: currentTargetKb,
          format: targetMeta.targetFormat,
          allowDownscaling: true,
        });
        blob = res.blob;
        outW = res.width;
        outH = res.height;
        didDownscale = res.wasDownscaled;
      } else if (isSvgSrc && currentSvgScale > 1) {
        blob = await CanvasEngine.resize(img, {
          width: outW,
          height: outH,
          maintainAspectRatio: true,
          format: targetMeta.targetFormat,
          quality: targetMeta.targetFormat === 'image/png' ? 1.0 : currentQuality / 100,
        });
      } else {
        const q = targetMeta.targetFormat === 'image/png' ? 1.0 : currentQuality / 100;
        blob = await CanvasEngine.compress(img, {
          format: targetMeta.targetFormat,
          quality: q,
        });
      }

      // Discard stale responses if a newer conversion was triggered in the meantime
      if (currentTaskId !== executionIdRef.current) return;

      setConvertedBlob(blob);
      setWasDownscaled(didDownscale);
      setOutputDimensions({ width: outW, height: outH });

      if (convertedPreviewUrlRef.current && convertedPreviewUrlRef.current !== sourcePreviewUrlRef.current) {
        revokeSafeObjectURL(convertedPreviewUrlRef.current);
      }
      const resUrl = createSafeObjectURL(blob);
      convertedPreviewUrlRef.current = resUrl;
      setConvertedPreviewUrl(resUrl);

      if (didDownscale) {
        onNotify(
          'Dimensions Auto-Adjusted',
          `Resolution reduced to ${outW}×${outH}px to strictly meet the ${currentTargetKb} KB limit.`,
          'info'
        );
      } else if (notifyOnSuccess) {
        onNotify('Converted Successfully', `Target: ${targetMeta.to} format (${formatBytes(blob.size)})`, 'success');
      }
    } catch (e: any) {
      if (currentTaskId !== executionIdRef.current) return;
      onNotify('Conversion Failed', e?.message || 'Error converting graphic', 'error');
    } finally {
      if (currentTaskId === executionIdRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const handleToolChange = (newToolId: ConverterToolId) => {
    if (newToolId === activeToolId) return;
    const nextMeta = CONVERTER_TOOLS.find((t) => t.id === newToolId) || CONVERTER_TOOLS[0];
    setActiveToolId(newToolId);
    setShowOriginalPreview(false);
    try {
      window.history.pushState(null, '', `/${newToolId}`);
    } catch {
      // safe fallback if history API is restricted
    }

    if (sourceFile && imageElementRef.current) {
      // Keep the loaded image intact and immediately auto-convert to the newly selected target format
      void runConversion(imageElementRef.current, quality, targetKb, mode, true, nextMeta);
    } else {
      setConvertedBlob(null);
      if (convertedPreviewUrlRef.current && convertedPreviewUrlRef.current !== sourcePreviewUrlRef.current) {
        revokeSafeObjectURL(convertedPreviewUrlRef.current);
      }
      convertedPreviewUrlRef.current = null;
      setConvertedPreviewUrl(null);
    }
  };

  const triggerConversionDebounced = (
    newQuality: number,
    newTargetKb: number,
    newMode: 'target-size' | 'quality',
    newSvgScale: 1 | 2 | 4 = svgScale
  ) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      if (imageElementRef.current) {
        void runConversion(
          imageElementRef.current,
          newQuality,
          newTargetKb,
          newMode,
          false,
          undefined,
          undefined,
          newSvgScale
        );
      }
    }, 70);
  };

  const handleFileLoaded = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    const currentLoadId = ++loadIdRef.current;
    setActiveWorkingImage([file]);
    setSourceFile(file);
    setCustomFilename(file.name.replace(/\.[^/.]+$/, ''));
    setShowOriginalPreview(false);
    setConvertedBlob(null);
    if (convertedPreviewUrl && convertedPreviewUrl !== sourcePreviewUrl) {
      revokeSafeObjectURL(convertedPreviewUrl);
    }
    setConvertedPreviewUrl(null);
    setIsProcessing(true);

    // Yield to the event loop so loading state renders immediately
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (currentLoadId !== loadIdRef.current) return;

    try {
      let img: HTMLImageElement;
      let preview: string;

      if (activeToolId === 'heic-to-jpg' || /\.(heic|heif)$/i.test(file.name) || file.type.includes('heic') || file.type.includes('heif')) {
        const jpegBlob = await convertHeicToJpeg(file);
        if (currentLoadId !== loadIdRef.current) return;
        img = await CanvasEngine.loadImage(jpegBlob);
        preview = createSafeObjectURL(jpegBlob);
      } else {
        // Automatically extracts and corrects EXIF rotation for iPhone/Android photos
        img = await CanvasEngine.loadImage(file);
        preview = img.src.startsWith('blob:') ? img.src : createSafeObjectURL(file);
      }

      if (currentLoadId !== loadIdRef.current) return;
      imageElementRef.current = img;
      setSourcePreviewUrl(preview);
      const w = img.naturalWidth || img.width || 800;
      const h = img.naturalHeight || img.height || 600;
      setImgDimensions({ width: w, height: h });
      setOutputDimensions({ width: w, height: h });

      // Intelligently suggest Target KB (~35% of original size, clamped between 30 and 4000 KB) for optional Target KB mode
      const initialTarget = Math.min(4000, Math.max(30, Math.round((file.size / 1024) * 0.35)));
      setTargetKb(initialTarget);
      setTargetKbInput(String(initialTarget));

      await runConversion(img, quality, initialTarget, mode, true, activeMeta, file);
    } catch (err: any) {
      if (currentLoadId !== loadIdRef.current) return;
      setIsProcessing(false);
      onNotify('File Error', err?.message || 'Could not decode image.', 'error');
    }
  };

  const handleFileLoadedRef = useRef(handleFileLoaded);
  handleFileLoadedRef.current = handleFileLoaded;

  // Global clipboard paste (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            void handleFileLoadedRef.current([file]);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  // Load initial files if passed from global drop zone
  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      handleFileLoaded(initialFiles);
      onClearPendingFiles?.();
    }
  }, [initialFiles]);

  const getSuggestedFilename = useCallback(() => {
    if (!sourceFile) return `converted.${activeMeta.extension}`;
    const fallbackBase = sourceFile.name.replace(/\.[^/.]+$/, '');
    const cleanBase = (customFilename.trim() || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
    return `${cleanBase}.${activeMeta.extension}`;
  }, [sourceFile, customFilename, activeMeta.extension]);

  const handleDownload = useCallback(() => {
    if (!convertedBlob || !sourceFile) return;
    const outName = getSuggestedFilename();
    triggerFileDownload(convertedBlob, outName);
    onNotify('Download Started', `Saved ${outName}`, 'success');
  }, [convertedBlob, sourceFile, getSuggestedFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!convertedBlob) return;
    const res = await copyImageToClipboard(convertedBlob);
    if (res.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify('Copy Failed', res.error || 'Clipboard copy not supported.', 'error');
    }
  }, [convertedBlob, onNotify]);

  const handleShare = useCallback(async () => {
    if (!convertedBlob || !sourceFile) return;
    await shareFileOrBlob({
      blob: convertedBlob,
      filename: getSuggestedFilename(),
      title: `${activeMeta.name} Output`,
      text: `Converted to ${activeMeta.to.toUpperCase()} (${formatBytes(convertedBlob.size)}) via FileWala`,
    });
  }, [convertedBlob, sourceFile, getSuggestedFilename, activeMeta.name, activeMeta.to]);

  const handleReset = useCallback(() => {
    ++loadIdRef.current;
    ++executionIdRef.current;
    setActiveWorkingImage(null);
    setSourceFile(null);
    setCustomFilename('');
    setShowOriginalPreview(false);
    setConvertedBlob(null);
    if (sourcePreviewUrlRef.current) revokeSafeObjectURL(sourcePreviewUrlRef.current);
    if (convertedPreviewUrlRef.current && convertedPreviewUrlRef.current !== sourcePreviewUrlRef.current) {
      revokeSafeObjectURL(convertedPreviewUrlRef.current);
    }
    sourcePreviewUrlRef.current = null;
    convertedPreviewUrlRef.current = null;
    setSourcePreviewUrl(null);
    setConvertedPreviewUrl(null);
    setImgDimensions(null);
    setOutputDimensions(null);
    setWasDownscaled(false);
    imageElementRef.current = null;
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, [setActiveWorkingImage]);

  // Cleanup object URLs only on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (sourcePreviewUrlRef.current) revokeSafeObjectURL(sourcePreviewUrlRef.current);
      if (convertedPreviewUrlRef.current && convertedPreviewUrlRef.current !== sourcePreviewUrlRef.current) {
        revokeSafeObjectURL(convertedPreviewUrlRef.current);
      }
    };
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'd' || e.key === 'D') {
        if (convertedBlob) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }

      if (e.key === 'Enter') {
        if (convertedBlob) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sourceFile, convertedBlob, handleDownload, handleReset, onNotify]);

  const savings =
    convertedBlob && sourceFile && sourceFile.size > convertedBlob.size
      ? Math.round(((sourceFile.size - convertedBlob.size) / sourceFile.size) * 100)
      : 0;

  if (!sourceFile) {
    return (
      <>
        <ImageDropzoneShell
          title={`${activeMeta.name} Converter`}
          srSubtitle={activeMeta.description}
          ariaLabel={`Upload ${activeMeta.from} image to convert`}
          accept={activeMeta.accept}
          isDark={isDark}
          isBusy={isProcessing}
          onFilesSelected={(files) => void handleFileLoaded(files)}
        >
          <ImageToolGuideSection toolId={activeToolId} />
        </ImageDropzoneShell>
      </>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-16 lg:pb-0">
      <input
        ref={replaceInputRef}
        type="file"
        accept={activeMeta.accept}
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFileLoaded(Array.from(e.target.files));
          }
        }}
      />

      <WorkbenchHeader
        title={`${activeMeta.name} Converter`}
        onReset={handleReset}
        onReplace={() => replaceInputRef.current?.click()}
        replaceLabel="Change image"
      />

      <ImageWorkbenchFrame
        isDark={isDark}
        thumbnailSrc={sourcePreviewUrl}
        filename={customFilename}
        onFilenameChange={setCustomFilename}
        metaText={
          <>
            <span>{imgDimensions ? `${imgDimensions.width} × ${imgDimensions.height} px` : activeMeta.from}</span>
            <span>·</span>
            <span className="font-semibold">{formatBytes(sourceFile.size)}</span>
          </>
        }
        canvasContent={
          <>
            {isProcessing && (
              <div className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-zinc-900/80 text-zinc-100 backdrop-blur-xs pointer-events-none">
                <Loader2 className="w-3 h-3 animate-spin text-red-400" />
                <span>Converting...</span>
              </div>
            )}

            {wasDownscaled && outputDimensions && (
              <div className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-950/85 text-indigo-200 border border-indigo-700/50 pointer-events-none">
                <Zap className="w-3 h-3 text-indigo-400" />
                <span>Scaled {outputDimensions.width}×{outputDimensions.height}px</span>
              </div>
            )}

            {convertedPreviewUrl || sourcePreviewUrl ? (
              <img
                src={showOriginalPreview ? (sourcePreviewUrl || '') : (convertedPreviewUrl || sourcePreviewUrl || '')}
                alt={showOriginalPreview ? 'Original preview' : 'Converted Output Preview'}
                draggable={false}
                className="max-h-[280px] sm:max-h-[360px] lg:max-h-[410px] max-w-full object-contain select-none"
              />
            ) : (
              <div className="text-center p-4">
                <FileCode className="w-10 h-10 mx-auto text-zinc-400 mb-2 opacity-50" />
                <p className="text-xs text-zinc-500">Decoding image...</p>
              </div>
            )}
          </>
        }
        footerLeft={
          <button
            type="button"
            disabled={!convertedPreviewUrl}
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
        copyDisabled={!convertedBlob || isProcessing}
        onShare={handleShare}
        shareDisabled={!convertedBlob || isProcessing}
        rightSummaryCard={
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {formatBytes(sourceFile.size)}
                </span>
                <span className="text-zinc-400">→</span>
                <span className={`font-bold text-sm ${convertedBlob ? 'text-emerald-600 dark:text-emerald-400' : isDark ? 'text-white' : 'text-zinc-950'}`}>
                  {convertedBlob ? formatBytes(convertedBlob.size) : '...'}
                </span>
              </div>

              {convertedBlob ? (
                savings > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/50 shrink-0">
                    -{savings}%
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                    {activeMeta.to.toUpperCase()}
                  </span>
                )
              ) : (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-red-500 shrink-0" />
              )}
            </div>

            <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300 bg-emerald-500"
                style={{
                  width: convertedBlob
                    ? `${Math.max(8, Math.min(100, savings > 0 ? 100 - savings : 100))}%`
                    : '35%',
                }}
              />
            </div>
          </>
        }
        rightControls={
          <>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Convert Settings
              </span>

              <div className={`inline-flex p-0.5 rounded-lg text-xs border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setMode('quality');
                    triggerConversionDebounced(quality, targetKb, 'quality');
                  }}
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'quality'
                      ? isDark ? 'bg-zinc-700 text-white shadow-2xs' : 'bg-white text-zinc-900 shadow-2xs'
                      : isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Quality
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('target-size');
                    triggerConversionDebounced(quality, targetKb, 'target-size');
                  }}
                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'target-size'
                      ? isDark ? 'bg-zinc-700 text-white shadow-2xs' : 'bg-white text-zinc-900 shadow-2xs'
                      : isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Target KB
                </button>
              </div>
            </div>

            <div className="h-[72px] flex flex-col justify-center pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
              {mode === 'quality' ? (
                activeMeta.targetFormat === 'image/png' ? (
                  sourceFile && (sourceFile.type.toLowerCase().includes('svg') || /\.svg$/i.test(sourceFile.name)) ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          SVG Raster Scale
                        </span>
                        <span className="text-[10px] font-mono text-emerald-500 font-semibold">
                          Lossless PNG
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([1, 2, 4] as const).map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => {
                              setSvgScale(sc);
                              triggerConversionDebounced(quality, targetKb, 'quality', sc);
                            }}
                            className={`py-1 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
                              svgScale === sc
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : isDark
                                  ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                                  : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                            }`}
                          >
                            {sc}× Scale
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                          Lossless PNG (Full Resolution)
                        </span>
                        <span className="text-[10px] font-mono text-emerald-500 font-semibold">
                          100% Crisp
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
                        PNG keeps every pixel lossless. Want 3–5× smaller file size? Try{' '}
                        <button
                          type="button"
                          onClick={() => handleToolChange('png-to-webp')}
                          className="underline font-semibold text-red-500 hover:text-red-400 cursor-pointer"
                        >
                          WebP
                        </button>.
                      </p>
                    </div>
                  )
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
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
                      aria-label="Output quality percentage"
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setQuality(val);
                        triggerConversionDebounced(val, targetKb, 'quality');
                      }}
                      className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                    />
                  </div>
                )
              ) : (
                <div className="space-y-1.5">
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
                        const num = parseInt(valStr, 10);
                        if (!isNaN(num) && num >= 5) {
                          setTargetKb(num);
                          triggerConversionDebounced(quality, num, 'target-size');
                        }
                      }}
                      className={`w-full px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                        isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                    <span className="text-xs text-zinc-400 font-mono font-semibold shrink-0">KB</span>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {[20, 50, 100, 200, 500].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setTargetKb(preset);
                          setTargetKbInput(String(preset));
                          triggerConversionDebounced(quality, preset, 'target-size');
                        }}
                        className={`text-[10px] py-1 rounded-md font-mono font-semibold text-center transition-colors cursor-pointer ${
                          targetKb === preset
                            ? 'bg-red-600 text-white'
                            : isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950'
                        }`}
                      >
                        {preset}K
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Switch Converter Preset */}
            <div className="space-y-1.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
              <span className={`text-xs font-medium block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Conversion Pair
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {CONVERTER_TOOLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleToolChange(t.id)}
                    className={`py-1 px-2 rounded-lg text-[11px] font-mono font-semibold text-center transition-colors cursor-pointer truncate ${
                      activeToolId === t.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                          : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                    }`}
                  >
                    {t.from} → {t.to}
                  </button>
                ))}
              </div>
            </div>
          </>
        }
        rightActions={
          <>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!convertedBlob || isProcessing}
              className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>
                {convertedBlob
                  ? `Download ${activeMeta.to.toUpperCase()} (${formatBytes(convertedBlob.size)})`
                  : 'Converting...'}
              </span>
            </button>

            <SendToToolBar
              currentToolId="compressor"
              targets={['compressor', 'resizer', 'cropper', 'bg-remover', 'image-to-pdf', 'gov-compressor']}
              disabled={!convertedBlob || isProcessing}
              getFiles={() => {
                if (!convertedBlob || !sourceFile) return null;
                return [
                  new File([convertedBlob], getSuggestedFilename(), {
                    type: convertedBlob.type || activeMeta.targetFormat,
                  }),
                ];
              }}
            />
          </>
        }
      />

      <MobileStickyBar
        onDownload={handleDownload}
        disabled={!convertedBlob || isProcessing}
        isProcessing={isProcessing}
        statsLabel={convertedBlob ? `${activeMeta.to.toUpperCase()} · ${formatBytes(convertedBlob.size)}` : 'Converting...'}
        statsSubLabel={`${activeMeta.from} → ${activeMeta.to}`}
        downloadLabel={convertedBlob ? `Download (${formatBytes(convertedBlob.size)})` : 'Converting...'}
      />

      <ImageToolGuideSection toolId={activeToolId} />
    </div>
  );
};
