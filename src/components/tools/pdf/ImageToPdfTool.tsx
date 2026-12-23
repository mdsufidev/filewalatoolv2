'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  FilePlus,
  Trash2,
  Download,
  Eye,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  MoveLeft,
  MoveRight,
  UploadCloud,
  ExternalLink,
  Grid2X2,
  Image as ImageIcon,
  ArrowUpDown,
  Loader2,
  Plus,
} from 'lucide-react';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SendToToolBar } from '../common/SendToToolBar';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import {
  formatBytes,
  triggerFileDownload,
  createSafeObjectURL,
  revokeSafeObjectURL,
} from '../../../utils/memory';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import { useTheme } from '../../../core/themeContext';
import { CanvasEngine } from '../../../core/engine/CanvasEngine';
import { readExifOrientation } from '../../../utils/exifHelper';

export type PageSizeOption = 'a4' | 'letter' | 'fit';
export type OrientationOption = 'portrait' | 'landscape' | 'auto';
export type MarginOption = 'none' | 'small' | 'large';
export type QualityMode = 'high' | 'compact';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  rotation: number; // 0, 90, 180, 270
  hasExifOrientation?: boolean;
}

interface ImageToPdfToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFiles?: File[] | null;
}

const IMAGE_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif';
const MAX_RASTER_EDGE_PX = 2400;

export const ImageToPdfTool: React.FC<ImageToPdfToolProps> = ({ onNotify, initialFiles }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Queue & File State
  const [images, setImages] = useState<ImageItem[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'stage' | 'grid'>('stage');
  const [activeTab, setActiveTab] = useState<'layout' | 'order'>('layout');
  const [customFilename, setCustomFilename] = useState<string>('document');
  const [isLoadingFiles, setIsLoadingFiles] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  // Page Layout Options
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [orientation, setOrientation] = useState<OrientationOption>('portrait');
  const [margin, setMargin] = useState<MarginOption>('none');
  const [qualityMode, setQualityMode] = useState<QualityMode>('high');

  // Compilation & Result State
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileProgress, setCompileProgress] = useState<number>(0);
  const [generatedPdfBlob, setGeneratedPdfBlob] = useState<Blob | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState<boolean>(false);

  // Refs
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
  const imagesRef = useRef<ImageItem[]>([]);
  imagesRef.current = images;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => revokeSafeObjectURL(img.previewUrl));
    };
  }, []);

  // Clamp activeIdx safely whenever images change
  useEffect(() => {
    if (images.length === 0) {
      setActiveIdx(0);
    } else if (activeIdx >= images.length) {
      setActiveIdx(images.length - 1);
    }
  }, [images.length, activeIdx]);

  // Add images (supports JPG, PNG, WebP, SVG, AVIF, HEIC, BMP, GIF via CanvasEngine)
  const handleFilesAdded = useCallback(async (files: File[]) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const validExt = /\.(jpe?g|png|webp|avif|svg|heic|heif|bmp|ico|gif)$/i;
    const validImages = files.filter(
      (f) => f && f.size > 0 && (f.type.startsWith('image/') || validExt.test(f.name))
    );

    if (validImages.length === 0) {
      const msg = 'Please select valid image files (JPG, PNG, WebP, SVG, HEIC, AVIF).';
      setUploadError(msg);
      onNotifyRef.current?.('Invalid Files', msg, 'error');
      return;
    }

    setIsLoadingFiles(true);
    const newItems: ImageItem[] = [];

    for (const file of validImages) {
      try {
        const img = await CanvasEngine.loadImage(file);
        const previewUrl = img.src.startsWith('blob:') ? img.src : createSafeObjectURL(file);
        const exifOri = await readExifOrientation(file);

        newItems.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 600,
          rotation: 0,
          hasExifOrientation: exifOri > 1,
        });
      } catch {
        const fallbackUrl = createSafeObjectURL(file);
        newItems.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: fallbackUrl,
          width: 800,
          height: 600,
          rotation: 0,
        });
      }
    }

    setIsLoadingFiles(false);
    if (newItems.length > 0) {
      setImages((prev) => {
        if (prev.length === 0) {
          const base = newItems[0].file.name.replace(/\.[^/.]+$/, '');
          setCustomFilename(newItems.length === 1 ? base : `${base}-bundle`);
        }
        return [...prev, ...newItems];
      });
      setGeneratedPdfBlob(null);
      onNotifyRef.current?.(
        'Images Added',
        `Added ${newItems.length} image(s) to PDF compiler.`,
        'info'
      );
    }
  }, []);

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && initialFiles !== loadedInitialFilesRef.current) {
      loadedInitialFilesRef.current = initialFiles;
      void handleFilesAdded(initialFiles);
    }
  }, [initialFiles, handleFilesAdded]);

  // Sequence & Orientation Modifiers (invalidate compiled PDF so CTA updates cleanly)
  const moveImage = (index: number, direction: 'left' | 'right') => {
    const target = direction === 'left' ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;
    setGeneratedPdfBlob(null);
    setImages((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
    if (activeIdx === index) setActiveIdx(target);
    else if (activeIdx === target) setActiveIdx(index);
  };

  const rotateImageItem = (index: number) => {
    setGeneratedPdfBlob(null);
    setImages((prev) =>
      prev.map((it, idx) =>
        idx === index ? { ...it, rotation: (it.rotation + 90) % 360 } : it
      )
    );
  };

  const removeImage = (index: number) => {
    const item = images[index];
    if (item) revokeSafeObjectURL(item.previewUrl);
    setGeneratedPdfBlob(null);
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const reverseOrder = () => {
    if (images.length < 2) return;
    setGeneratedPdfBlob(null);
    setImages((prev) => [...prev].reverse());
    setActiveIdx(0);
  };

  const sortByFilename = () => {
    if (images.length < 2) return;
    setGeneratedPdfBlob(null);
    setImages((prev) =>
      [...prev].sort((a, b) =>
        a.file.name.localeCompare(b.file.name, undefined, { numeric: true })
      )
    );
    setActiveIdx(0);
  };

  const clearAllImages = useCallback(() => {
    imagesRef.current.forEach((img) => revokeSafeObjectURL(img.previewUrl));
    setImages([]);
    setActiveIdx(0);
    setViewMode('stage');
    setGeneratedPdfBlob(null);
    setUploadError(null);
    setPreviewModalOpen(false);
    if (addMoreInputRef.current) addMoreInputRef.current.value = '';
  }, []);

  // Invalidate compiled PDF cleanly whenever layout options change
  const updatePageSize = (sz: PageSizeOption) => {
    setPageSize(sz);
    setGeneratedPdfBlob(null);
  };
  const updateOrientation = (ori: OrientationOption) => {
    setOrientation(ori);
    setGeneratedPdfBlob(null);
  };
  const updateMargin = (m: MarginOption) => {
    setMargin(m);
    setGeneratedPdfBlob(null);
  };
  const updateQualityMode = (qm: QualityMode) => {
    setQualityMode(qm);
    setGeneratedPdfBlob(null);
  };

  // Encode an ImageItem cleanly into PDF-embeddable JPEG/PNG bytes via magic-byte check & safe canvas normalization
  const renderCanvasJpeg = useCallback(
    async (
      item: ImageItem,
      qMode: QualityMode
    ): Promise<{ bytes: Uint8Array; type: 'jpeg'; width: number; height: number }> => {
      const img = await CanvasEngine.loadImage(item.file);
      const natW = img.naturalWidth || item.width || 800;
      const natH = img.naturalHeight || item.height || 600;
      const isSideways = item.rotation === 90 || item.rotation === 270;
      const rotW = isSideways ? natH : natW;
      const rotH = isSideways ? natW : natH;

      const maxEdge = qMode === 'compact' ? 1600 : MAX_RASTER_EDGE_PX;
      const longSide = Math.max(rotW, rotH, 1);
      const scaleDown = longSide > maxEdge ? maxEdge / longSide : 1;
      const drawWidth = Math.max(1, Math.round(rotW * scaleDown));
      const drawHeight = Math.max(1, Math.round(rotH * scaleDown));

      const canvas = document.createElement('canvas');
      canvas.width = drawWidth;
      canvas.height = drawHeight;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, drawWidth, drawHeight);
      ctx.translate(drawWidth / 2, drawHeight / 2);
      ctx.rotate((item.rotation * Math.PI) / 180);
      const srcDrawW = Math.round(natW * scaleDown);
      const srcDrawH = Math.round(natH * scaleDown);
      ctx.drawImage(img, -srcDrawW / 2, -srcDrawH / 2, srcDrawW, srcDrawH);

      const jpegQuality = qMode === 'compact' ? 0.78 : 0.92;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
      );
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) throw new Error(`Failed to encode image ${item.file.name}`);

      return {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        type: 'jpeg',
        width: drawWidth,
        height: drawHeight,
      };
    },
    []
  );

  const prepareImageBytes = useCallback(
    async (
      item: ImageItem,
      qMode: QualityMode
    ): Promise<{ bytes: Uint8Array; type: 'jpeg' | 'png'; width: number; height: number }> => {
      const canTryDirect =
        item.rotation === 0 &&
        !item.hasExifOrientation &&
        qMode !== 'compact' &&
        Math.max(item.width, item.height) <= MAX_RASTER_EDGE_PX;

      if (canTryDirect) {
        const rawBytes = new Uint8Array(await item.file.arrayBuffer());
        const isTrueJpg =
          rawBytes.length > 3 &&
          rawBytes[0] === 0xff &&
          rawBytes[1] === 0xd8 &&
          rawBytes[2] === 0xff;
        const isTruePng =
          rawBytes.length > 8 &&
          rawBytes[0] === 0x89 &&
          rawBytes[1] === 0x50 &&
          rawBytes[2] === 0x4e &&
          rawBytes[3] === 0x47 &&
          rawBytes[4] === 0x0d &&
          rawBytes[5] === 0x0a &&
          rawBytes[6] === 0x1a &&
          rawBytes[7] === 0x0a;

        if (isTrueJpg) {
          return { bytes: rawBytes, type: 'jpeg', width: item.width, height: item.height };
        }
        if (isTruePng) {
          return { bytes: rawBytes, type: 'png', width: item.width, height: item.height };
        }
      }

      return renderCanvasJpeg(item, qMode);
    },
    [renderCanvasJpeg]
  );

  // Compile all queued images into a clean PDF document
  const handleCompileToPdf = useCallback(async (): Promise<Blob | null> => {
    if (images.length === 0) {
      onNotifyRef.current?.('No Images', 'Please upload at least one image first.', 'error');
      return null;
    }

    setIsCompiling(true);
    setCompileProgress(10);
    setUploadError(null);

    try {
      const pdfDoc = await PDFDocument.create();
      const total = images.length;
      const marginPoints = margin === 'none' ? 0 : margin === 'small' ? 20 : 40;

      for (let i = 0; i < total; i++) {
        const item = images[i];
        setCompileProgress(15 + Math.round(((i + 1) / total) * 75));

        let prepared = await prepareImageBytes(item, qualityMode);
        let embedded;
        try {
          embedded =
            prepared.type === 'jpeg'
              ? await pdfDoc.embedJpg(prepared.bytes)
              : await pdfDoc.embedPng(prepared.bytes);
        } catch {
          // Automatic fallback via Canvas normalizer for exotic JPEG/PNG chunks (CMYK, interlaced, 16-bit, misnamed files)
          prepared = await renderCanvasJpeg(item, qualityMode);
          embedded = await pdfDoc.embedJpg(prepared.bytes);
        }

        let pageWidth = 595.28;
        let pageHeight = 841.89;

        if (pageSize === 'letter') {
          pageWidth = 612;
          pageHeight = 792;
        } else if (pageSize === 'fit') {
          pageWidth = prepared.width + marginPoints * 2;
          pageHeight = prepared.height + marginPoints * 2;
        }

        if (pageSize !== 'fit') {
          if (orientation === 'landscape') {
            [pageWidth, pageHeight] = [
              Math.max(pageWidth, pageHeight),
              Math.min(pageWidth, pageHeight),
            ];
          } else if (orientation === 'auto') {
            if (prepared.width > prepared.height && pageWidth < pageHeight) {
              const tmp = pageWidth;
              pageWidth = pageHeight;
              pageHeight = tmp;
            }
          }
        }

        const page = pdfDoc.addPage([pageWidth, pageHeight]);
        const availableW = Math.max(1, pageWidth - marginPoints * 2);
        const availableH = Math.max(1, pageHeight - marginPoints * 2);
        const imgScale = Math.min(
          availableW / prepared.width,
          availableH / prepared.height,
          pageSize === 'fit' ? 1 : 2
        );
        const renderW = prepared.width * imgScale;
        const renderH = prepared.height * imgScale;

        page.drawImage(embedded, {
          x: marginPoints + (availableW - renderW) / 2,
          y: marginPoints + (availableH - renderH) / 2,
          width: renderW,
          height: renderH,
        });
      }

      setCompileProgress(95);
      const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
      setGeneratedPdfBlob(blob);
      setCompileProgress(100);
      onNotifyRef.current?.(
        'PDF Created!',
        `Compiled ${images.length} image(s) (${formatBytes(blob.size)}).`,
        'success'
      );
      return blob;
    } catch (err: any) {
      const msg = err?.message || 'Error compiling images into PDF.';
      console.warn('Image to PDF compile warning:', msg);
      setUploadError(msg);
      onNotifyRef.current?.('Compilation Failed', msg, 'error');
      return null;
    } finally {
      setIsCompiling(false);
    }
  }, [images, pageSize, orientation, margin, qualityMode, prepareImageBytes, renderCanvasJpeg]);

  const resolvedPdfFilename = useMemo(() => {
    const clean = (customFilename || 'document').trim().replace(/\.pdf$/i, '');
    return `${clean || 'document'}.pdf`;
  }, [customFilename]);

  const handleDownloadPdf = useCallback(async () => {
    let blob = generatedPdfBlob;
    if (!blob) {
      blob = await handleCompileToPdf();
    }
    if (!blob) return;
    triggerFileDownload(blob, resolvedPdfFilename);
    onNotifyRef.current?.('Download Started', `Saved ${resolvedPdfFilename}`, 'success');
  }, [generatedPdfBlob, handleCompileToPdf, resolvedPdfFilename]);

  const handlePrimaryCta = useCallback(async () => {
    if (generatedPdfBlob) {
      triggerFileDownload(generatedPdfBlob, resolvedPdfFilename);
      onNotifyRef.current?.('Download Started', `Saved ${resolvedPdfFilename}`, 'success');
    } else {
      await handleCompileToPdf();
    }
  }, [generatedPdfBlob, resolvedPdfFilename, handleCompileToPdf]);

  const handleGetSendFiles = useCallback(async () => {
    let blob = generatedPdfBlob;
    if (!blob) {
      blob = await handleCompileToPdf();
    }
    if (!blob) return null;
    return [new File([blob], resolvedPdfFilename, { type: 'application/pdf' })];
  }, [generatedPdfBlob, handleCompileToPdf, resolvedPdfFilename]);

  // Keyboard shortcuts (excluding interactive elements so buttons work properly!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
        return;
      }
      if (images.length === 0 || previewModalOpen) return;

      if (e.key === 'ArrowLeft' && activeIdx > 0) {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' && activeIdx < images.length - 1) {
        e.preventDefault();
        setActiveIdx((i) => Math.min(images.length - 1, i + 1));
      } else if (e.key === 'd' || e.key === 'D') {
        if (generatedPdfBlob) {
          e.preventDefault();
          void handleDownloadPdf();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, previewModalOpen, activeIdx, generatedPdfBlob, handleDownloadPdf]);

  const activeItem = images[activeIdx] || null;
  const totalInputSize = useMemo(
    () => images.reduce((acc, it) => acc + it.file.size, 0),
    [images]
  );

  // Live Paper Sheet aspect & padding simulation matching selected PDF layout settings
  const liveSheetStyle = useMemo(() => {
    if (!activeItem) return { aspect: 595.28 / 841.89, padPct: '0%' };
    const sideways = activeItem.rotation === 90 || activeItem.rotation === 270;
    const effW = sideways ? activeItem.height : activeItem.width;
    const effH = sideways ? activeItem.width : activeItem.height;

    let ratio = effW / Math.max(1, effH);
    if (pageSize === 'a4') ratio = 595.28 / 841.89;
    else if (pageSize === 'letter') ratio = 612 / 792;

    if (pageSize !== 'fit') {
      if (orientation === 'landscape') ratio = Math.max(ratio, 1 / ratio);
      else if (orientation === 'auto' && effW > effH && ratio < 1) ratio = 1 / ratio;
      else if (orientation === 'portrait' && ratio > 1) ratio = 1 / ratio;
    }

    const padPct = margin === 'none' ? '0px' : margin === 'small' ? '12px' : '24px';
    return { aspect: ratio, padPct };
  }, [activeItem, pageSize, orientation, margin]);

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (images.length === 0) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (images.length === 0) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (images.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          void handleFilesAdded(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={addMoreInputRef}
        type="file"
        multiple
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFilesAdded(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && images.length > 0 && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop image(s) to add pages
            </span>
          </div>
        </div>
      )}

      {images.length === 0 ? (
        <ImageDropzoneShell
          title="Image to PDF Converter"
          srSubtitle="Convert JPG, PNG, WebP, SVG, and HEIC images into a clean, print-ready PDF document in your browser."
          ariaLabel="Drop images or click to browse"
          dropHeadline="Drop images or click to browse"
          multiple
          accept={IMAGE_ACCEPT}
          isBusy={isLoadingFiles}
          errorMessage={uploadError}
          isDark={isDark}
          onFilesSelected={(files) => void handleFilesAdded(files)}
        />
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {/* EXACT SAME WORKBENCH HEADER AS IMAGE TOOLS */}
          <WorkbenchHeader
            title="Image to PDF Converter"
            onReset={clearAllImages}
            onReplace={() => addMoreInputRef.current?.click()}
            replaceLabel="Add Images"
          />

          {/* EXACT SAME 2-COLUMN ZERO-SCROLL WORKBENCH FRAME AS IMAGE TOOLS */}
          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            filename={customFilename}
            onFilenameChange={(next) => setCustomFilename(next)}
            metaText={`${images.length} image${images.length > 1 ? 's' : ''} (${formatBytes(totalInputSize)})${
              generatedPdfBlob ? ` · Output PDF ${formatBytes(generatedPdfBlob.size)}` : ''
            }`}
            thumbnailSrc={activeItem?.previewUrl}
            headerAction={
              generatedPdfBlob ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewModalOpen(true)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPdfInNewTab(generatedPdfBlob)}
                    title="Open Full-Size PDF in New Tab"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span className="hidden sm:inline">New Tab</span>
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-mono text-zinc-400">
                  {pageSize === 'fit' ? 'Exact Fit' : `${pageSize.toUpperCase()} · ${orientation}`}
                </span>
              )
            }
            canvasContent={
              viewMode === 'stage' && activeItem ? (
                <div className="relative w-full h-full flex items-center justify-center p-4">
                  {/* Top-Left Live Page Pill */}
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-zinc-900/75 text-white backdrop-blur-xs pointer-events-none">
                    Page {activeIdx + 1} / {images.length} · {pageSize.toUpperCase()}
                  </span>

                  {/* Top-Right Quick Rotate */}
                  <button
                    type="button"
                    onClick={() => rotateImageItem(activeIdx)}
                    title="Rotate 90° clockwise"
                    className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-zinc-900/75 hover:bg-zinc-900 text-white backdrop-blur-xs cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  {/* Live Proportional White PDF Paper Sheet Preview */}
                  <div
                    className="bg-white shadow-[0_8px_30px_rgba(0,0,0,0.22)] ring-1 ring-black/10 rounded-[3px] flex items-center justify-center overflow-hidden transition-all duration-150"
                    style={{
                      aspectRatio: String(liveSheetStyle.aspect),
                      height: liveSheetStyle.aspect <= 1 ? '92%' : 'auto',
                      width: liveSheetStyle.aspect > 1 ? '88%' : 'auto',
                      maxWidth: '92%',
                      maxHeight: '92%',
                      padding: liveSheetStyle.padPct,
                    }}
                  >
                    <img
                      src={activeItem.previewUrl}
                      alt={activeItem.file.name}
                      draggable={false}
                      style={{
                        transform: `rotate(${activeItem.rotation}deg)`,
                      }}
                      className={`${
                        activeItem.rotation % 180 !== 0
                          ? 'max-w-[76%] max-h-[76%]'
                          : 'max-w-full max-h-full'
                      } object-contain transition-transform duration-150`}
                    />
                  </div>

                  {/* Compilation Progress Overlay inside Stage */}
                  {isCompiling && (
                    <div className="absolute inset-0 z-20 bg-zinc-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                      <div className="space-y-1 max-w-xs w-full">
                        <p className="text-xs font-semibold text-white">
                          Compiling PDF Pages ({compileProgress}%)...
                        </p>
                        <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-red-600 transition-all duration-150"
                            style={{ width: `${compileProgress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Visual Reorder Grid inside the 430px canvas box */
                <div className="w-full h-full overflow-y-auto p-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {images.map((item, idx) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setActiveIdx(idx);
                          setViewMode('stage');
                        }}
                        className={`relative rounded-xl border p-1.5 flex flex-col justify-between transition-all cursor-pointer ${
                          activeIdx === idx
                            ? 'border-red-500 ring-1 ring-red-500 bg-red-500/5'
                            : isDark
                              ? 'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
                              : 'border-zinc-200 bg-white hover:border-zinc-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1 px-0.5">
                          <span className="text-[10px] font-mono font-bold text-zinc-500">
                            Pg {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeImage(idx);
                            }}
                            className="p-0.5 text-zinc-400 hover:text-rose-500 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="aspect-[3/4] rounded bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center overflow-hidden">
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            style={{ transform: `rotate(${item.rotation}deg)` }}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>

                        <div
                          className="mt-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveImage(idx, 'left')}
                              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                              title="Move Left"
                            >
                              <MoveLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === images.length - 1}
                              onClick={() => moveImage(idx, 'right')}
                              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                              title="Move Right"
                            >
                              <MoveRight className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => rotateImageItem(idx)}
                            className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[10px] flex items-center gap-0.5 cursor-pointer"
                            title="Rotate 90°"
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addMoreInputRef.current?.click()}
                      className={`aspect-[3/4] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        isDark
                          ? 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                          : 'border-zinc-300 text-zinc-500 hover:border-zinc-400 hover:text-zinc-800'
                      }`}
                    >
                      <Plus className="w-5 h-5" />
                      <span>Add More</span>
                    </button>
                  </div>
                </div>
              )
            }
            footerLeft={
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'stage' ? 'grid' : 'stage'))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  {viewMode === 'grid' ? (
                    <>
                      <ImageIcon className="w-3 h-3" />
                      <span>Sheet Preview</span>
                    </>
                  ) : (
                    <>
                      <Grid2X2 className="w-3 h-3" />
                      <span>Reorder Grid ({images.length})</span>
                    </>
                  )}
                </button>

                {images.length > 1 && viewMode === 'stage' && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-1 py-0.5">
                    <button
                      type="button"
                      disabled={activeIdx <= 0}
                      onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                      className="p-0.5 rounded disabled:opacity-30 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono px-1 text-zinc-700 dark:text-zinc-300">
                      {activeIdx + 1} / {images.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeIdx >= images.length - 1}
                      onClick={() => setActiveIdx((i) => Math.min(images.length - 1, i + 1))}
                      className="p-0.5 rounded disabled:opacity-30 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            }
            footerRightExtra={
              <button
                type="button"
                onClick={() => addMoreInputRef.current?.click()}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                }`}
              >
                <FilePlus className="w-3 h-3" />
                <span>Add Images</span>
              </button>
            }
            rightSummaryCard={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums truncate">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {formatBytes(totalInputSize)}
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {generatedPdfBlob ? formatBytes(generatedPdfBlob.size) : `${images.length} Pg PDF`}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                  {generatedPdfBlob ? 'Ready ✓' : `${pageSize.toUpperCase()} · ${margin}`}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2.5">
                {/* 2-Tab Controls Header (Layout | Order) */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    PDF Settings
                  </span>
                  <div
                    className={`inline-flex p-0.5 rounded-lg text-xs border ${
                      isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
                    }`}
                  >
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
                    <button
                      type="button"
                      onClick={() => setActiveTab('order')}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'order'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <span>Order ({images.length})</span>
                    </button>
                  </div>
                </div>

                {activeTab === 'layout' ? (
                  <div className="space-y-2.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Page Size */}
                    <div className="space-y-1">
                      <span className={`block text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Page Size
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['a4', 'letter', 'fit'] as PageSizeOption[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => updatePageSize(sz)}
                            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                              pageSize === sz
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : isDark
                                  ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                            }`}
                          >
                            {sz === 'fit' ? 'Fit Image' : sz.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Orientation */}
                    <div className="space-y-1">
                      <span className={`block text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Orientation
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['portrait', 'landscape', 'auto'] as OrientationOption[]).map((ori) => (
                          <button
                            key={ori}
                            type="button"
                            disabled={pageSize === 'fit'}
                            onClick={() => updateOrientation(ori)}
                            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer capitalize ${
                              pageSize === 'fit' ? 'opacity-35 cursor-not-allowed' : ''
                            } ${
                              orientation === ori && pageSize !== 'fit'
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : isDark
                                  ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                            }`}
                          >
                            {ori}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Margins */}
                    <div className="space-y-1">
                      <span className={`block text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Margins
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['none', 'small', 'large'] as MarginOption[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => updateMargin(m)}
                            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer capitalize ${
                              margin === m
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : isDark
                                  ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Output Quality Mode */}
                    <div className="space-y-1">
                      <span className={`block text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Image Quality
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQualityMode('high')}
                          className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            qualityMode === 'high'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                          }`}
                        >
                          High Quality
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQualityMode('compact')}
                          className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            qualityMode === 'compact'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                          }`}
                        >
                          Smaller PDF
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Quick Order Controls */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={images.length < 2}
                        onClick={sortByFilename}
                        className={`py-1 px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                          isDark ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800' : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <ArrowUpDown className="w-3 h-3" /> Sort A→Z
                      </button>
                      <button
                        type="button"
                        disabled={images.length < 2}
                        onClick={reverseOrder}
                        className={`py-1 px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                          isDark ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800' : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        Reverse Order
                      </button>
                    </div>

                    <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                      {images.map((item, idx) => (
                        <div
                          key={item.id}
                          onClick={() => setActiveIdx(idx)}
                          className={`p-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            activeIdx === idx
                              ? 'border-red-500 bg-red-500/5'
                              : isDark
                                ? 'border-zinc-800 bg-zinc-950/70'
                                : 'border-zinc-200 bg-zinc-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-mono text-zinc-400 w-4 shrink-0">
                              {idx + 1}.
                            </span>
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="w-7 h-7 rounded object-cover bg-white shrink-0"
                            />
                            <span className="text-[11px] font-medium truncate">
                              {item.file.name}
                            </span>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveImage(idx, 'left')}
                              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                            >
                              <MoveLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === images.length - 1}
                              onClick={() => moveImage(idx, 'right')}
                              className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                            >
                              <MoveRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeImage(idx)}
                              className="p-1 rounded text-zinc-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            }
            rightActions={
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isCompiling || images.length === 0}
                  onClick={() => void handlePrimaryCta()}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer bg-[#C84B31] hover:bg-[#b03e26] text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCompiling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating PDF ({compileProgress}%)...</span>
                    </>
                  ) : generatedPdfBlob ? (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Download PDF ({formatBytes(generatedPdfBlob.size)})</span>
                    </>
                  ) : (
                    <>
                      <FilePlus className="w-4 h-4" />
                      <span>
                        Create PDF ({images.length} Page{images.length > 1 ? 's' : ''})
                      </span>
                    </>
                  )}
                </button>

                <SendToToolBar
                  currentToolId="image-to-pdf"
                  mode="pdf"
                  targets={['compress-pdf', 'split-pdf', 'rotate-pdf', 'pdf-to-jpg']}
                  disabled={isCompiling || images.length === 0}
                  getFiles={handleGetSendFiles}
                />
              </div>
            }
          />
        </div>
      )}

      {/* Mobile Sticky Action Bar matching Image Tools */}
      {images.length > 0 && (
        <MobileStickyBar
          onDownload={() => void handlePrimaryCta()}
          disabled={isCompiling}
          isProcessing={isCompiling}
          statsLabel={
            generatedPdfBlob
              ? formatBytes(generatedPdfBlob.size)
              : `${images.length} Image${images.length > 1 ? 's' : ''}`
          }
          statsSubLabel={`${pageSize.toUpperCase()} · ${margin}`}
          downloadLabel={
            generatedPdfBlob
              ? `Download (${formatBytes(generatedPdfBlob.size)})`
              : `Create PDF (${images.length})`
          }
        />
      )}

      {/* Educational Guide */}
      <PdfToolGuideSection toolId="image-to-pdf" />

      {/* Built-in Full PDF Preview Modal */}
      {previewModalOpen && generatedPdfBlob && (
        <PdfPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          file={generatedPdfBlob}
          title="Compiled Image-to-PDF Preview"
          fileName={resolvedPdfFilename}
          fileSize={generatedPdfBlob.size}
          isDark={isDark}
          onDownload={() => void handleDownloadPdf()}
        />
      )}
    </div>
  );
};
