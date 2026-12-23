'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Archive,
  Trash2,
  Zap,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Plus,
  Download,
  RotateCw,
  UploadCloud,
} from 'lucide-react';
import JSZip from 'jszip';
import { ImageToolGuideSection } from './image/ImageToolGuideSection';
import { Dropzone } from '../ui/Dropzone';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { SendToToolBar } from './common/SendToToolBar';
import { MobileStickyBar } from './common/MobileStickyBar';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import { formatBytes, triggerFileDownload } from '../../utils/memory';
import { useTheme } from '../../core/themeContext';

type BatchMode = 'crop' | 'compress' | 'resize' | 'convert';
type CropAspect = '1:1' | '4:5' | '16:9' | '9:16' | '3:2' | '4:3';
type FocalAlign = 'top' | 'center' | 'bottom';
type ResizeUnit = 'percent' | 'exact';
type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

interface BatchItem {
  id: string;
  file: File;
  previewUrl: string;
  originalSize: number;
  processedBlob?: Blob;
  processedSize?: number;
  outputDims?: { width: number; height: number };
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
}

const ASPECT_RATIOS: Record<CropAspect, number> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '3:2': 3 / 2,
  '4:3': 4 / 3,
};

const FORMAT_EXT: Record<OutputFormat, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const FORMAT_LABEL: Record<OutputFormat, string> = {
  'image/webp': 'WEBP',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
};

function canvasExportBlob(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const q = format === 'image/png' ? undefined : quality;
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const fallbackMime = format === 'image/jpeg' ? 'image/jpeg' : 'image/png';
          const dataUrl = canvas.toDataURL(fallbackMime, q);
          const arr = dataUrl.split(',');
          if (arr.length === 2 && arr[1]) {
            const bstr = atob(arr[1]);
            const u8arr = new Uint8Array(bstr.length);
            for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
            resolve(new Blob([u8arr], { type: fallbackMime }));
            return;
          }
        } catch {
          // fallback failed
        }
        reject(new Error('Canvas export failed'));
      },
      format,
      q
    );
  });
}

export const BatchTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFiles?: File[] | null;
}> = ({ onNotify, initialFiles }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [items, setItems] = useState<BatchItem[]>([]);
  const [mode, setMode] = useState<BatchMode>('crop');

  // Crop Settings
  const [cropAspect, setCropAspect] = useState<CropAspect>('1:1');
  const [focalAlign, setFocalAlign] = useState<FocalAlign>('center');
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);

  // Compress Settings
  const [compressType, setCompressType] = useState<'quality' | 'target-kb'>('quality');
  const [quality, setQuality] = useState<number>(80);
  const [targetKb, setTargetKb] = useState<number>(200);

  // Resize Settings
  const [resizeUnit, setResizeUnit] = useState<ResizeUnit>('percent');
  const [scalePct, setScalePct] = useState<number>(50);
  const [targetWidth, setTargetWidth] = useState<number>(1080);
  const [targetHeight, setTargetHeight] = useState<number>(1080);

  // Shared Export Settings
  const [targetFormat, setTargetFormat] = useState<OutputFormat>('image/webp');
  const [filenameSuffix, setFilenameSuffix] = useState<string>('batch');

  // Queue Run State
  const [isProcessingAll, setIsProcessingAll] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [lastProcessedSig, setLastProcessedSig] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  const addFilesInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialRef = useRef<File[] | null>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const runIdRef = useRef<number>(0);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const settingsSignature = `${mode}|${cropAspect}|${focalAlign}|${rotateDeg}|${compressType}|${quality}|${targetKb}|${resizeUnit}|${scalePct}|${targetWidth}|${targetHeight}|${targetFormat}`;

  const revokeUrl = useCallback((url?: string) => {
    if (!url) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
    previewUrlsRef.current.delete(url);
  }, []);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      urls.clear();
    };
  }, []);

  const handleAddFiles = useCallback((files: File[]) => {
    const validExts = /\.(jpe?g|png|webp|avif|heic|heif|svg|bmp|gif|ico)$/i;
    const accepted = files.filter(
      (f) => f && f.size > 0 && (f.type.startsWith('image/') || validExts.test(f.name))
    );
    if (accepted.length === 0) {
      onNotifyRef.current('Invalid Files', 'Please drop supported image files.', 'error');
      return;
    }

    const newItems: BatchItem[] = accepted.map((f, idx) => {
      const url = URL.createObjectURL(f);
      previewUrlsRef.current.add(url);
      return {
        id: `${f.name}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        previewUrl: url,
        originalSize: f.size,
        status: 'pending',
      };
    });
    setItems((prev) => [...prev, ...newItems]);
  }, []);

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && initialFiles !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFiles;
      handleAddFiles(initialFiles);
    }
  }, [initialFiles, handleAddFiles]);

  // Global clipboard paste (Ctrl+V adds image directly to batch queue)
  const addFilesRef = useRef(handleAddFiles);
  addFilesRef.current = handleAddFiles;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const list = e.clipboardData?.items;
      if (!list) return;
      const pasted: File[] = [];
      for (let i = 0; i < list.length; i++) {
        if (list[i].type.startsWith('image/')) {
          const f = list[i].getAsFile();
          if (f) pasted.push(f);
        }
      }
      if (pasted.length > 0) {
        e.preventDefault();
        addFilesRef.current(pasted);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) revokeUrl(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleClearAll = useCallback(() => {
    ++runIdRef.current;
    setItems((prev) => {
      prev.forEach((it) => revokeUrl(it.previewUrl));
      return [];
    });
    setIsProcessingAll(false);
    setProgress(0);
    setLastProcessedSig(null);
  }, [revokeUrl]);

  const processSingleItem = async (file: File): Promise<{ blob: Blob; width: number; height: number }> => {
    const img = await CanvasEngine.loadImage(file);
    const rawW = Math.max(1, img.naturalWidth || img.width || 1024);
    const rawH = Math.max(1, img.naturalHeight || img.height || 1024);
    const isSvg = file.type.toLowerCase().includes('svg') || /\.svg$/i.test(file.name);
    const vectorScale = isSvg && Math.max(rawW, rawH) < 1024 ? 1024 / Math.max(rawW, rawH) : 1;

    // Step 1: Normalize rotation & clamp source canvas up to 16MP
    const swapped = rotateDeg === 90 || rotateDeg === 270;
    const baseRotW = Math.round((swapped ? rawH : rawW) * vectorScale);
    const baseRotH = Math.round((swapped ? rawW : rawH) * vectorScale);
    const { width: srcW, height: srcH } = CanvasEngine.clampDimensions(baseRotW, baseRotH, 16000000);

    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = srcW;
    rotCanvas.height = srcH;
    const rotCtx = rotCanvas.getContext('2d', { alpha: targetFormat !== 'image/jpeg' });
    if (!rotCtx) throw new Error('Canvas 2D context unavailable');

    rotCtx.imageSmoothingEnabled = true;
    rotCtx.imageSmoothingQuality = 'high';
    if (targetFormat === 'image/jpeg') {
      rotCtx.fillStyle = '#FFFFFF';
      rotCtx.fillRect(0, 0, srcW, srcH);
    }

    rotCtx.save();
    rotCtx.translate(srcW / 2, srcH / 2);
    if (rotateDeg !== 0) rotCtx.rotate((rotateDeg * Math.PI) / 180);
    const drawW = swapped ? srcH : srcW;
    const drawH = swapped ? srcW : srcH;
    rotCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    rotCtx.restore();

    const qFactor = Math.max(0.1, Math.min(1, quality / 100));

    try {
      if (mode === 'crop') {
        const targetRatio = ASPECT_RATIOS[cropAspect];
        const srcRatio = srcW / srcH;
        let cropW = srcW;
        let cropH = srcH;
        let sx = 0;
        let sy = 0;

        if (srcRatio > targetRatio) {
          cropH = srcH;
          cropW = Math.max(1, Math.round(srcH * targetRatio));
          sx = Math.round((srcW - cropW) / 2);
        } else {
          cropW = srcW;
          cropH = Math.max(1, Math.round(srcW / targetRatio));
          const maxOffsetY = Math.max(0, srcH - cropH);
          sy =
            focalAlign === 'top'
              ? 0
              : focalAlign === 'bottom'
                ? maxOffsetY
                : Math.round(maxOffsetY / 2);
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        const outCtx = outCanvas.getContext('2d', { alpha: targetFormat !== 'image/jpeg' });
        if (!outCtx) throw new Error('Canvas 2D context unavailable');
        if (targetFormat === 'image/jpeg') {
          outCtx.fillStyle = '#FFFFFF';
          outCtx.fillRect(0, 0, cropW, cropH);
        }
        outCtx.drawImage(rotCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
        const blob = await canvasExportBlob(outCanvas, targetFormat, qFactor);
        outCanvas.width = 0;
        outCanvas.height = 0;
        return { blob, width: cropW, height: cropH };
      }

      if (mode === 'resize') {
        let outW = Math.max(1, Math.round(srcW * (scalePct / 100)));
        let outH = Math.max(1, Math.round(srcH * (scalePct / 100)));
        if (resizeUnit === 'exact') {
          outW = Math.max(16, targetWidth);
          outH = Math.max(16, targetHeight);
        }
        const clamped = CanvasEngine.clampDimensions(outW, outH, 16000000);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = clamped.width;
        outCanvas.height = clamped.height;
        const outCtx = outCanvas.getContext('2d', { alpha: targetFormat !== 'image/jpeg' });
        if (!outCtx) throw new Error('Canvas 2D context unavailable');
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        if (targetFormat === 'image/jpeg') {
          outCtx.fillStyle = '#FFFFFF';
          outCtx.fillRect(0, 0, clamped.width, clamped.height);
        }
        // In Exact px mode, cover-crop cleanly so aspect never stretches/distorts
        if (resizeUnit === 'exact') {
          const srcRatio = srcW / srcH;
          const dstRatio = clamped.width / clamped.height;
          let sx = 0;
          let sy = 0;
          let sw = srcW;
          let sh = srcH;
          if (srcRatio > dstRatio) {
            sw = Math.round(srcH * dstRatio);
            sx = Math.round((srcW - sw) / 2);
          } else {
            sh = Math.round(srcW / dstRatio);
            sy = Math.round((srcH - sh) / 2);
          }
          outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, clamped.width, clamped.height);
        } else {
          outCtx.drawImage(rotCanvas, 0, 0, clamped.width, clamped.height);
        }
        const blob = await canvasExportBlob(outCanvas, targetFormat, qFactor);
        outCanvas.width = 0;
        outCanvas.height = 0;
        return { blob, width: clamped.width, height: clamped.height };
      }

      if (mode === 'compress' && compressType === 'target-kb') {
        const res = await CanvasEngine.compressToTargetSize(rotCanvas, {
          targetKb,
          format: targetFormat,
          allowDownscaling: true,
        });
        return { blob: res.blob, width: res.width, height: res.height };
      }

      // Default: Compress (Quality) or Convert
      const blob = await canvasExportBlob(rotCanvas, targetFormat, mode === 'convert' ? 0.92 : qFactor);
      return { blob, width: srcW, height: srcH };
    } finally {
      rotCanvas.width = 0;
      rotCanvas.height = 0;
    }
  };

  const processAll = useCallback(async () => {
    if (items.length === 0 || isProcessingAll) return;
    const currentRunId = ++runIdRef.current;
    setIsProcessingAll(true);
    setProgress(0);

    const snapshot = items.map((item) => ({
      ...item,
      status: 'pending' as const,
      error: undefined,
    }));
    const snapshotIds = new Set(snapshot.map((it) => it.id));
    setItems((prev) =>
      prev.map((item) =>
        snapshotIds.has(item.id)
          ? { ...item, status: 'pending', error: undefined }
          : item
      )
    );

    let doneCount = 0;
    for (let i = 0; i < snapshot.length; i++) {
      if (currentRunId !== runIdRef.current) return;

      const targetId = snapshot[i].id;
      setItems((prev) =>
        prev.map((item) =>
          item.id === targetId
            ? { ...item, status: 'processing', error: undefined }
            : item
        )
      );

      try {
        const res = await processSingleItem(snapshot[i].file);
        if (currentRunId !== runIdRef.current) return;
        doneCount++;
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  processedBlob: res.blob,
                  processedSize: res.blob.size,
                  outputDims: { width: res.width, height: res.height },
                  status: 'done',
                }
              : item
          )
        );
      } catch (err: unknown) {
        if (currentRunId !== runIdRef.current) return;
        const errMsg = err instanceof Error ? err.message : 'Processing failed';
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  status: 'error',
                  error: errMsg,
                }
              : item
          )
        );
      }

      setProgress(Math.round(((i + 1) / snapshot.length) * 100));
      // Yield 1 tick to keep progress UI responsive
      await new Promise((r) => setTimeout(r, 0));
    }

    if (currentRunId !== runIdRef.current) return;
    setLastProcessedSig(settingsSignature);
    setIsProcessingAll(false);
    onNotifyRef.current(
      'Batch Processing Complete!',
      `Processed ${doneCount} of ${snapshot.length} images.`,
      'success'
    );
  }, [
    items,
    isProcessingAll,
    mode,
    cropAspect,
    focalAlign,
    rotateDeg,
    compressType,
    quality,
    targetKb,
    resizeUnit,
    scalePct,
    targetWidth,
    targetHeight,
    targetFormat,
    settingsSignature,
  ]);

  const buildOutputFilename = useCallback(
    (origName: string, index: number) => {
      const ext = FORMAT_EXT[targetFormat];
      const base = origName.replace(/\.[^/.]+$/, '');
      const cleanSuffix = filenameSuffix.trim().replace(/[\\/:*?"<>|]/g, '-');
      return cleanSuffix ? `${base}-${cleanSuffix}.${ext}` : `${base}-${index + 1}.${ext}`;
    },
    [targetFormat, filenameSuffix]
  );

  const downloadSingleItem = useCallback(
    (item: BatchItem, index: number) => {
      if (!item.processedBlob) return;
      const filename = buildOutputFilename(item.file.name, index);
      triggerFileDownload(item.processedBlob, filename);
    },
    [buildOutputFilename]
  );

  const downloadAllAsZip = useCallback(async () => {
    const processedItems = items.filter((i) => i.processedBlob && i.status === 'done');
    if (processedItems.length === 0) return;

    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      processedItems.forEach((item, index) => {
        let filename = buildOutputFilename(item.file.name, index);
        if (usedNames.has(filename)) {
          const ext = FORMAT_EXT[targetFormat];
          const stem = filename.replace(/\.[^/.]+$/, '');
          filename = `${stem}-${index + 1}.${ext}`;
        }
        usedNames.add(filename);
        zip.file(filename, item.processedBlob!);
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerFileDownload(zipBlob, `filewala-${mode}-${Date.now()}.zip`);
      onNotifyRef.current('ZIP Downloaded!', `Archived ${processedItems.length} files.`, 'success');
    } catch (e: unknown) {
      onNotifyRef.current(
        'ZIP Creation Failed',
        e instanceof Error ? e.message : 'Error compiling zip',
        'error'
      );
    }
  }, [items, buildOutputFilename, targetFormat, mode]);

  const totalOriginal = items.reduce((acc, curr) => acc + curr.originalSize, 0);
  const totalProcessed = items.reduce(
    (acc, curr) => acc + (curr.processedSize || curr.originalSize),
    0
  );
  const readyCount = items.filter((i) => i.status === 'done' && i.processedBlob).length;
  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const hasFinished = readyCount > 0;
  const needsReprocess =
    items.length > 0 &&
    (pendingCount > 0 || (lastProcessedSig !== null && lastProcessedSig !== settingsSignature));

  const handleGetSendFiles = useCallback(async () => {
    const done = items.filter((i) => i.status === 'done' && i.processedBlob);
    if (done.length === 0) return null;
    return done.map(
      (item, idx) =>
        new File([item.processedBlob!], buildOutputFilename(item.file.name, idx), {
          type: item.processedBlob!.type || targetFormat,
        })
    );
  }, [items, buildOutputFilename, targetFormat]);

  // Global Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'n' || e.key === 'N' || e.key === 'Escape') {
        if (items.length > 0) {
          e.preventDefault();
          handleClearAll();
          onNotifyRef.current('Reset', 'Cleared batch queue.', 'info');
          return;
        }
      }

      if (e.key === 'd' || e.key === 'D') {
        if (hasFinished && !isProcessingAll) {
          e.preventDefault();
          void downloadAllAsZip();
          return;
        }
      }

      if (e.key === 'Enter') {
        if (needsReprocess && !isProcessingAll) {
          e.preventDefault();
          void processAll();
        } else if (hasFinished && !isProcessingAll) {
          e.preventDefault();
          void downloadAllAsZip();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items.length, hasFinished, needsReprocess, isProcessingAll, handleClearAll, downloadAllAsZip, processAll]);

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (items.length === 0) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (items.length === 0) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (items.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files?.length) {
          handleAddFiles(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={addFilesInputRef}
        type="file"
        multiple
        accept="image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleAddFiles(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && items.length > 0 && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop images to add to queue
            </span>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <ImageDropzoneShell
          title="Batch Image Cropper &amp; Processor"
          srSubtitle="Bulk crop, compress, resize, or convert dozens of images simultaneously and download as ZIP."
          ariaLabel="Drop multiple images for bulk processing"
          accept="image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif"
          multiple
          isDark={isDark}
          onFilesSelected={handleAddFiles}
        />
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          <WorkbenchHeader
            title="Batch Image Cropper"
            onReset={handleClearAll}
            resetLabel="Clear queue"
            onReplace={() => addFilesInputRef.current?.click()}
            replaceLabel="Add images"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            readOnlyFilename={`Batch Queue (${items.length} files)`}
            metaText={`Total: ${formatBytes(totalOriginal)}${hasFinished ? ` → ${formatBytes(totalProcessed)}` : ''}`}
            iconFallback={<Archive className="w-3.5 h-3.5 text-red-500" />}
            headerAction={
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                {readyCount}/{items.length} Processed
              </span>
            }
            canvasClassName="!items-stretch !justify-start !p-2.5 sm:!p-3"
            canvasContent={
              <div className="w-full h-full flex flex-col justify-between gap-2 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800 pr-1">
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="py-1.5 flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-9 h-9 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0 bg-zinc-100 dark:bg-zinc-800"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-[11px] text-zinc-900 dark:text-white truncate">
                            {item.file.name}
                          </p>
                          <div className="flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500 text-[10px] mt-0.5 font-mono">
                            <span>{formatBytes(item.originalSize)}</span>
                            {item.processedSize !== undefined && (
                              <>
                                <ArrowRight className="w-2.5 h-2.5 text-zinc-400" />
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {formatBytes(item.processedSize)}
                                </span>
                              </>
                            )}
                            {item.outputDims && (
                              <span className="hidden sm:inline text-zinc-400">
                                · {item.outputDims.width}×{item.outputDims.height}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.status === 'processing' && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-500" />
                        )}
                        {item.status === 'done' && (
                          <>
                            <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                              <CheckCircle2 className="w-3 h-3" />
                              Done
                            </span>
                            <button
                              type="button"
                              aria-label={`Download ${item.file.name}`}
                              onClick={() => downloadSingleItem(item, idx)}
                              className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        {item.status === 'error' && (
                          <span
                            title={item.error}
                            className="text-rose-600 dark:text-rose-400 text-[10px] font-medium bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded"
                          >
                            Failed
                          </span>
                        )}
                        {item.status === 'pending' && (
                          <span className="text-zinc-400 text-[10px] font-medium">Queued</span>
                        )}

                        <button
                          type="button"
                          aria-label={`Remove ${item.file.name}`}
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={isProcessingAll}
                          className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="shrink-0 pt-1">
                  <Dropzone
                    multiple
                    compact
                    onFilesSelected={handleAddFiles}
                    title="Add more images to queue"
                    description="Click or drop additional files (Ctrl+V supported)"
                  />
                </div>
              </div>
            }
            footerLeft={
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                {mode.toUpperCase()}
                {mode === 'crop' ? ` (${cropAspect})` : ''} · {FORMAT_LABEL[targetFormat]}
                {rotateDeg > 0 ? ` · ${rotateDeg}°` : ''}
              </span>
            }
            footerRightExtra={
              <button
                type="button"
                onClick={() => addFilesInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            }
            rightSummaryCard={
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums truncate">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {formatBytes(totalOriginal)}
                    </span>
                    <span className="text-zinc-400">→</span>
                    <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      {hasFinished ? formatBytes(totalProcessed) : '...'}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                    {readyCount}/{items.length} Done
                  </span>
                </div>
                {isProcessingAll && (
                  <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-red-600 transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}
              </div>
            }
            rightControls={
              <div className="space-y-2">
                <div className="flex items-center justify-between pb-1 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    Batch Rule
                  </span>
                  <button
                    type="button"
                    onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
                    title="Rotate all images by 90°"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                      rotateDeg > 0
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                    <span>{rotateDeg}°</span>
                  </button>
                </div>

                {/* 4-Mode Selector */}
                <div className={`grid grid-cols-4 gap-1 p-0.5 rounded-lg text-[11px] border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                  {(
                    [
                      { id: 'crop', label: 'Crop' },
                      { id: 'compress', label: 'Compress' },
                      { id: 'resize', label: 'Resize' },
                      { id: 'convert', label: 'Convert' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        mode === m.id
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-950 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Mode-Specific Compact Controls */}
                {mode === 'crop' && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-6 gap-1">
                      {(['1:1', '4:5', '16:9', '9:16', '3:2', '4:3'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setCropAspect(ratio)}
                          className={`py-1 rounded text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                            cropAspect === ratio
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Crop Focus
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['top', 'center', 'bottom'] as const).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => setFocalAlign(pos)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer ${
                              focalAlign === pos
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {mode === 'compress' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setCompressType('quality')}
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                            compressType === 'quality'
                              ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white'
                              : 'text-zinc-500'
                          }`}
                        >
                          Quality
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompressType('target-kb')}
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                            compressType === 'target-kb'
                              ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white'
                              : 'text-zinc-500'
                          }`}
                        >
                          Target KB
                        </button>
                      </div>
                      <span className="font-mono text-xs font-bold text-zinc-700 dark:text-zinc-200">
                        {compressType === 'quality' ? `${quality}%` : `${targetKb} KB`}
                      </span>
                    </div>

                    {compressType === 'quality' ? (
                      <input
                        type="range"
                        min={20}
                        max={95}
                        step={5}
                        value={quality}
                        aria-label="Batch compression quality"
                        onChange={(e) => setQuality(Number(e.target.value))}
                        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                      />
                    ) : (
                      <div className="grid grid-cols-5 gap-1">
                        {[50, 100, 200, 500, 1000].map((kb) => (
                          <button
                            key={kb}
                            type="button"
                            onClick={() => setTargetKb(kb)}
                            className={`py-1 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                              targetKb === kb
                                ? 'bg-red-600 text-white'
                                : isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-100 text-zinc-700'
                            }`}
                          >
                            {kb >= 1000 ? `${kb / 1000}MB` : `${kb}K`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {mode === 'resize' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setResizeUnit('percent')}
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                            resizeUnit === 'percent'
                              ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white'
                              : 'text-zinc-500'
                          }`}
                        >
                          Scale %
                        </button>
                        <button
                          type="button"
                          onClick={() => setResizeUnit('exact')}
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                            resizeUnit === 'exact'
                              ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white'
                              : 'text-zinc-500'
                          }`}
                        >
                          Exact px
                        </button>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        {resizeUnit === 'percent' ? `${scalePct}%` : `${targetWidth}×${targetHeight}`}
                      </span>
                    </div>

                    {resizeUnit === 'percent' ? (
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={scalePct}
                        aria-label="Scale percentage"
                        onChange={(e) => setScalePct(Number(e.target.value))}
                        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-red-600 bg-zinc-200 dark:bg-zinc-700"
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          min={16}
                          max={8000}
                          value={targetWidth}
                          aria-label="Target width pixels"
                          onChange={(e) => setTargetWidth(Math.max(16, Number(e.target.value) || 16))}
                          className={`px-2 py-1 rounded-lg text-xs font-mono border focus:outline-none ${
                            isDark ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                          }`}
                        />
                        <input
                          type="number"
                          min={16}
                          max={8000}
                          value={targetHeight}
                          aria-label="Target height pixels"
                          onChange={(e) => setTargetHeight(Math.max(16, Number(e.target.value) || 16))}
                          className={`px-2 py-1 rounded-lg text-xs font-mono border focus:outline-none ${
                            isDark ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                )}

                {mode === 'convert' && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Converts all {items.length} queued images cleanly to {FORMAT_LABEL[targetFormat]} at native resolution.
                  </p>
                )}

                {/* Output Format + Suffix Row */}
                <div className="space-y-1.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Format
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['image/webp', 'image/jpeg', 'image/png'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setTargetFormat(fmt)}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                            targetFormat === fmt
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {FORMAT_LABEL[fmt]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Suffix
                    </span>
                    <input
                      type="text"
                      value={filenameSuffix}
                      onChange={(e) => setFilenameSuffix(e.target.value)}
                      placeholder="batch"
                      aria-label="Output filename suffix"
                      className={`w-28 px-2 py-0.5 rounded text-[11px] font-mono border focus:outline-none ${
                        isDark ? 'bg-zinc-800 border-zinc-700 text-white' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    />
                  </div>
                </div>
                {hasFinished && needsReprocess && !isProcessingAll && (
                  <button
                    type="button"
                    onClick={downloadAllAsZip}
                    className={`lg:hidden w-full py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700 bg-white'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Download Previous ZIP ({readyCount})</span>
                  </button>
                )}
              </div>
            }
            rightActions={
              <>
                {needsReprocess || !hasFinished ? (
                  <button
                    type="button"
                    disabled={isProcessingAll}
                    onClick={processAll}
                    className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isProcessingAll ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Processing ({progress}%)...</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-white fill-white" />
                        <span>
                          {hasFinished
                            ? `Re-process All (${items.length})`
                            : `Start Batch ${mode.charAt(0).toUpperCase() + mode.slice(1)} (${items.length})`}
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={downloadAllAsZip}
                    className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Archive className="w-4 h-4 stroke-[2.5]" />
                    <span>Download All as ZIP ({readyCount})</span>
                  </button>
                )}

                {hasFinished && needsReprocess && !isProcessingAll && (
                  <button
                    type="button"
                    onClick={downloadAllAsZip}
                    className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      isDark ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-800' : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Download Previous ZIP ({readyCount})</span>
                  </button>
                )}

                {hasFinished && !needsReprocess && (
                  <SendToToolBar
                    currentToolId="batch-image-cropper"
                    disabled={readyCount === 0}
                    getFiles={handleGetSendFiles}
                  />
                )}
              </>
            }
          />

          <MobileStickyBar
            onDownload={needsReprocess || !hasFinished ? processAll : downloadAllAsZip}
            disabled={isProcessingAll}
            isProcessing={isProcessingAll}
            statsLabel={hasFinished ? formatBytes(totalProcessed) : `${items.length} files`}
            statsSubLabel={hasFinished ? `${readyCount} ready` : formatBytes(totalOriginal)}
            downloadLabel={needsReprocess || !hasFinished ? `Process (${items.length})` : `ZIP (${readyCount})`}
          />
        </div>
      )}
      <ImageToolGuideSection toolId="batch-image-cropper" />
    </div>
  );
};
