'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  Eye,
  Plus,
  Trash2,
  X,
  UploadCloud,
  Sparkles,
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

type MemeLayout = 'classic' | 'caption-bar' | 'free';
type MemeFont = 'impact' | 'sans' | 'mono';
type ControlTab = 'captions' | 'style';
type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';

interface FreeTextBox {
  id: string;
  text: string;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

const FONT_CSS: Record<MemeFont, string> = {
  impact: 'Impact, "Arial Black", "Helvetica Neue", sans-serif',
  sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
};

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

const LAYOUT_LABEL: Record<MemeLayout, string> = {
  classic: 'Classic',
  'caption-bar': 'White Bar',
  free: 'Free Drag',
};

/** Word-wraps text (respecting explicit newlines) to fit inside `maxWidth`. */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string[] {
  const paragraphs = rawText.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export const MemeGeneratorTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { currentImage, isLoading: isUploading, error: uploadError, loadFile, reset: resetImage } = useImageUpload();

  // Tabs & Layout
  const [activeTab, setActiveTab] = useState<ControlTab>('captions');
  const [memeLayout, setMemeLayout] = useState<MemeLayout>('classic');

  // Classic / White Bar Captions
  const [topText, setTopText] = useState<string>('WHEN THE CODE COMPILES');
  const [bottomText, setBottomText] = useState<string>('ON THE FIRST TRY');

  // Free Drag Boxes
  const [freeBoxes, setFreeBoxes] = useState<FreeTextBox[]>([
    { id: 'box-1', text: 'Me writing clean code', x: 0.5, y: 0.2 },
    { id: 'box-2', text: 'Production edge cases', x: 0.5, y: 0.8 },
  ]);
  const [selectedBoxId, setSelectedBoxId] = useState<string>('box-1');

  // Style & Export
  const [fontFamily, setFontFamily] = useState<MemeFont>('impact');
  const [fontSize, setFontSize] = useState<number>(46);
  const [isUppercase, setIsUppercase] = useState<boolean>(true);
  const [textColor, setTextColor] = useState<string>('#ffffff');
  const [strokeColor, setStrokeColor] = useState<string>('#000000');
  const [strokeWidth, setStrokeWidth] = useState<number>(6);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('image/jpeg');

  // Workspace & Preview State
  const [showOriginalPreview, setShowOriginalPreview] = useState<boolean>(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isDraggingBox, setIsDraggingBox] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [outputDims, setOutputDims] = useState<{ width: number; height: number } | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const loadedInitialRef = useRef<File | null>(null);
  const lastRenderedFileRef = useRef<File | null>(null);
  const lastImageRef = useRef<File | null>(null);
  const renderSeqRef = useRef<number>(0);
  const activeResultUrlRef = useRef<string | null>(null);
  const dragBoxStartRef = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);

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

  useEffect(() => {
    if (!currentImage) {
      lastImageRef.current = null;
      setCustomFilename('');
      return;
    }
    const ext = FORMAT_EXT[outputFormat];
    if (currentImage.file !== lastImageRef.current) {
      lastImageRef.current = currentImage.file;
      setShowOriginalPreview(false);
      const base = currentImage.name.replace(/\.[^/.]+$/, '');
      setCustomFilename(`${base}-meme.${ext}`);
    } else {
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

  // Starter sample/blank meme template generator
  const handleLoadStarter = useCallback(
    (preset: 'reaction' | 'two-panel' | 'caption') => {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 900;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      if (preset === 'two-panel') {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 600, 900);
        ctx.fillStyle = '#27272a';
        ctx.fillRect(600, 0, 600, 900);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(596, 0, 8, 900);
        setMemeLayout('free');
        setFreeBoxes([
          { id: 'box-1', text: 'Option A', x: 0.25, y: 0.5 },
          { id: 'box-2', text: 'Option B', x: 0.75, y: 0.5 },
        ]);
        setSelectedBoxId('box-1');
      } else {
        const grad = ctx.createLinearGradient(0, 0, 1200, 900);
        if (preset === 'caption') {
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(1, '#1e293b');
          setMemeLayout('caption-bar');
          setTopText('Wait until you see how fast client-side memes render');
          setFontFamily('sans');
          setIsUppercase(false);
        } else {
          grad.addColorStop(0, '#1e1b4b');
          grad.addColorStop(0.5, '#312e81');
          grad.addColorStop(1, '#09090b');
          setMemeLayout('classic');
          setTopText('WHEN THE CODE COMPILES');
          setBottomText('ON THE FIRST TRY');
          setFontFamily('impact');
          setIsUppercase(true);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1200, 900);
      }

      c.toBlob(
        (blob) => {
          c.width = 0;
          c.height = 0;
          if (!blob) return;
          const f = new File([blob], `meme-${preset}.png`, { type: 'image/png' });
          void loadFile(f);
        },
        'image/png'
      );
    },
    [loadFile]
  );

  // Main debounced race-safe meme canvas renderer
  useEffect(() => {
    if (!currentImage) return;
    const seq = ++renderSeqRef.current;
    const isNewFile = currentImage.file !== lastRenderedFileRef.current;
    lastRenderedFileRef.current = currentImage.file;

    const render = () => {
      if (seq !== renderSeqRef.current) return;
      const img = currentImage.imageElement;
      const rawW = Math.max(1, img.naturalWidth || img.width || 1024);
      const rawH = Math.max(1, img.naturalHeight || img.height || 1024);
      const isSvg =
        currentImage.format.toLowerCase().includes('svg') ||
        /\.svg$/i.test(currentImage.name);
      const vectorScale = isSvg && Math.max(rawW, rawH) < 1024 ? 1024 / Math.max(rawW, rawH) : 1;

      const baseImgDims = CanvasEngine.clampDimensions(
        Math.round(rawW * vectorScale),
        Math.round(rawH * vectorScale),
        14000000
      );
      const imgW = baseImgDims.width;
      const imgH = baseImgDims.height;

      const scaledSize = Math.max(18, Math.round(fontSize * (imgW / 800)));
      const lineHeight = Math.round(scaledSize * 1.18);
      const padX = Math.round(imgW * 0.04);
      const maxTextW = Math.max(60, imgW - padX * 2);

      // Measure White Caption Header height cleanly first
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      let captionLines: string[] = [];
      let headerH = 0;

      if (memeLayout === 'caption-bar' && mCtx) {
        const rawCaption = isUppercase ? topText.toUpperCase() : topText;
        const captionWeight = fontFamily === 'impact' ? 900 : 700;
        mCtx.font = `${captionWeight} ${scaledSize}px ${FONT_CSS[fontFamily]}`;
        captionLines = wrapCanvasText(mCtx, rawCaption, maxTextW);
        const vertPad = Math.max(18, Math.round(scaledSize * 0.65));
        headerH =
          captionLines.length > 0
            ? captionLines.length * lineHeight + vertPad * 2
            : Math.round(scaledSize * 1.6);
      }
      measureCanvas.width = 0;
      measureCanvas.height = 0;

      const totalDims = CanvasEngine.clampDimensions(imgW, imgH + headerH, 16000000);
      const totalW = totalDims.width;
      const totalH = totalDims.height;
      const scaleOut = totalW / Math.max(1, imgW);
      const finalHeaderH = Math.round(headerH * scaleOut);
      const finalImgH = Math.max(1, totalH - finalHeaderH);

      const canvas = document.createElement('canvas');
      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext('2d', { alpha: outputFormat !== 'image/jpeg' });
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (outputFormat === 'image/jpeg' || memeLayout === 'caption-bar') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, totalW, totalH);
      } else {
        ctx.clearRect(0, 0, totalW, totalH);
      }

      // Draw photo below header (headerH === 0 unless caption-bar)
      ctx.drawImage(img, 0, finalHeaderH, totalW, finalImgH);

      const finalFontSize = Math.max(14, Math.round(scaledSize * scaleOut));
      const finalLineH = Math.round(finalFontSize * 1.18);
      const finalPadX = Math.round(totalW * 0.04);
      const finalMaxW = Math.max(60, totalW - finalPadX * 2);
      const fontWeight = fontFamily === 'impact' ? '900' : '800';
      ctx.font = `${fontWeight} ${finalFontSize}px ${FONT_CSS[fontFamily]}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      const drawOutlinedLines = (lines: string[], cx: number, startY: number, isHeaderDarkText = false) => {
        ctx.fillStyle = isHeaderDarkText ? '#111827' : textColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isHeaderDarkText ? 0 : Math.max(0, strokeWidth * (totalW / 800));

        lines.forEach((line, idx) => {
          const y = startY + idx * finalLineH;
          if (!isHeaderDarkText && strokeWidth > 0) {
            ctx.strokeText(line, cx, y, finalMaxW);
          }
          ctx.fillText(line, cx, y, finalMaxW);
        });
      };

      if (memeLayout === 'caption-bar') {
        if (captionLines.length > 0) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const blockH = captionLines.length * finalLineH;
          const startY = Math.max(8, Math.round((finalHeaderH - blockH) / 2));
          drawOutlinedLines(captionLines, finalPadX, startY, true);
        }
        // Subtle 1px divider below white bar
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, Math.max(0, finalHeaderH - 1), totalW, 1);
      } else if (memeLayout === 'classic') {
        const topRaw = isUppercase ? topText.toUpperCase() : topText;
        const bottomRaw = isUppercase ? bottomText.toUpperCase() : bottomText;
        const topLines = wrapCanvasText(ctx, topRaw, finalMaxW);
        const bottomLines = wrapCanvasText(ctx, bottomRaw, finalMaxW);
        const vertMargin = Math.max(12, Math.round(finalImgH * 0.035));

        if (topLines.length > 0) {
          ctx.textBaseline = 'top';
          drawOutlinedLines(topLines, totalW / 2, vertMargin);
        }

        if (bottomLines.length > 0) {
          ctx.textBaseline = 'bottom';
          const blockOffset = (bottomLines.length - 1) * finalLineH;
          const startY = totalH - vertMargin - blockOffset;
          drawOutlinedLines(bottomLines, totalW / 2, startY);
        }
      } else {
        // Free Drag multi-box mode
        ctx.textBaseline = 'middle';
        for (const box of freeBoxes) {
          const formatted = isUppercase ? box.text.toUpperCase() : box.text;
          const lines = wrapCanvasText(ctx, formatted, finalMaxW * 0.85);
          if (lines.length === 0) continue;
          const cx = Math.round(totalW * (0.08 + box.x * 0.84));
          const cy = Math.round(totalH * (0.08 + box.y * 0.84));
          const startY = cy - ((lines.length - 1) * finalLineH) / 2;
          drawOutlinedLines(lines, cx, startY);
        }
      }

      const quality = outputFormat === 'image/png' ? undefined : 0.94;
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
            setOutputDims({ width: totalW, height: totalH });
          } else {
            onNotifyRef.current('Render Failed', 'Could not export meme from this file.', 'error');
          }
        },
        outputFormat,
        quality
      );
    };

    const delay = isNewFile ? 0 : 75;
    let rafId: number | null = null;
    const timer = setTimeout(() => {
      rafId = requestAnimationFrame(() => render());
    }, delay);

    return () => {
      clearTimeout(timer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [
    currentImage,
    memeLayout,
    topText,
    bottomText,
    freeBoxes,
    fontFamily,
    fontSize,
    isUppercase,
    textColor,
    strokeColor,
    strokeWidth,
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

  const resolveFilename = useCallback(() => {
    const ext = FORMAT_EXT[outputFormat];
    const baseName = (currentImage?.name || 'meme').replace(/\.[^/.]+$/, '');
    const raw = (customFilename.trim() || `${baseName}-meme`).replace(/\.[^/.]+$/, '');
    return `${raw}.${ext}`;
  }, [currentImage, customFilename, outputFormat]);

  const handleDownload = useCallback(() => {
    if (!resultBlob || !currentImage) return;
    const filename = resolveFilename();
    triggerFileDownload(resultBlob, filename);
    onNotify('Meme Downloaded!', `Saved ${filename}`, 'success');
  }, [resultBlob, currentImage, resolveFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
      onNotify(
        'Copied to Clipboard',
        `Meme copied as ${FORMAT_LABEL[outputFormat]}! Paste (Ctrl+V) anywhere.`,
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
      title: 'Meme created on FileWala',
      text: 'Check out this meme created with FileWala Meme Generator.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Meme shared successfully.', 'success');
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

  // Drag selected text box on canvas in Free Drag mode
  const selectedBox = freeBoxes.find((b) => b.id === selectedBoxId) || freeBoxes[0];
  const canDragBox = memeLayout === 'free' && !showOriginalPreview && Boolean(selectedBox);

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragBox || !selectedBox) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingBox(true);
    dragBoxStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      x: selectedBox.x,
      y: selectedBox.y,
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingBox || !dragBoxStartRef.current || !previewBoxRef.current || !selectedBox) return;
    const rect = previewBoxRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragBoxStartRef.current.clientX) / Math.max(80, rect.width * 0.78);
    const dy = (e.clientY - dragBoxStartRef.current.clientY) / Math.max(80, rect.height * 0.78);
    const nextX = Math.max(0, Math.min(1, Number((dragBoxStartRef.current.x + dx).toFixed(3))));
    const nextY = Math.max(0, Math.min(1, Number((dragBoxStartRef.current.y + dy).toFixed(3))));
    setFreeBoxes((prev) =>
      prev.map((b) => (b.id === selectedBox.id ? { ...b, x: nextX, y: nextY } : b))
    );
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingBox) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsDraggingBox(false);
    dragBoxStartRef.current = null;
  };

  const handleAddFreeBox = () => {
    if (freeBoxes.length >= 4) return;
    const id = `box-${Date.now()}`;
    const newBox: FreeTextBox = {
      id,
      text: `Caption ${freeBoxes.length + 1}`,
      x: 0.5,
      y: freeBoxes.length === 2 ? 0.5 : 0.35,
    };
    setFreeBoxes((prev) => [...prev, newBox]);
    setSelectedBoxId(id);
  };

  const handleDeleteFreeBox = (id: string) => {
    if (freeBoxes.length <= 1) return;
    setFreeBoxes((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (selectedBoxId === id && next[0]) setSelectedBoxId(next[0].id);
      return next;
    });
  };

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
          title="Meme Generator"
          srSubtitle="Generate iconic memes and bold social captions with multi-line word wrapping, white caption headers, and custom text boxes."
          ariaLabel="Drop image or click to browse"
          accept="image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif"
          isBusy={isUploading}
          errorMessage={uploadError}
          isDark={isDark}
          onFilesSelected={(files) => {
            if (files[0]) void loadFile(files[0]);
          }}
        >
          <div className="max-w-[700px] mx-auto flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-zinc-400">Or start with template:</span>
            {[
              { id: 'reaction', label: 'Classic Reaction' },
              { id: 'caption', label: 'White Caption Bar' },
              { id: 'two-panel', label: '2-Panel Split' },
            ].map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleLoadStarter(tpl.id as 'reaction' | 'two-panel' | 'caption')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950'
                }`}
              >
                <Sparkles className="w-3 h-3 text-red-500" />
                <span>{tpl.label}</span>
              </button>
            ))}
          </div>
        </ImageDropzoneShell>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          <WorkbenchHeader
            title="Meme Generator"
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
                  canDragBox ? (isDraggingBox ? 'cursor-grabbing' : 'cursor-grab') : ''
                }`}
              >
                {canDragBox && selectedBox && (
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-zinc-900/75 text-white backdrop-blur-xs pointer-events-none">
                    Drag to move &ldquo;{selectedBox.text.slice(0, 18) || 'Box'}&rdquo;
                  </span>
                )}
                {(showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)) && (
                  <img
                    src={showOriginalPreview ? currentImage.previewUrl : (resultUrl || currentImage.previewUrl)}
                    alt={showOriginalPreview ? 'Original image' : 'Generated Meme Preview'}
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
            copyDisabled={!resultBlob}
            onShare={handleShare}
            shareDisabled={!resultBlob}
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
                  {LAYOUT_LABEL[memeLayout]}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2">
                {/* Header + Clean 2-Tab Switch (Captions | Style) */}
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
                      onClick={() => setActiveTab('captions')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'captions'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Captions
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('style')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'style'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Style
                    </button>
                  </div>
                </div>

                {activeTab === 'captions' ? (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Meme Layout Mode Pills */}
                    <div className="grid grid-cols-3 gap-1">
                      {(['classic', 'caption-bar', 'free'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setMemeLayout(mode);
                            if (mode === 'caption-bar') {
                              setFontFamily('sans');
                              setIsUppercase(false);
                            }
                          }}
                          className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            memeLayout === mode
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'bg-zinc-800 text-zinc-400 hover:text-white'
                                : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {LAYOUT_LABEL[mode]}
                        </button>
                      ))}
                    </div>

                    {memeLayout === 'free' ? (
                      <div className="space-y-2">
                        {/* Box Selector Chips + Add */}
                        <div className="flex items-center gap-1 flex-wrap">
                          {freeBoxes.map((b, i) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setSelectedBoxId(b.id)}
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                                selectedBox?.id === b.id
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                  : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              Box {i + 1}
                            </button>
                          ))}
                          {freeBoxes.length < 4 && (
                            <button
                              type="button"
                              onClick={handleAddFreeBox}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 hover:bg-red-100 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>

                        {selectedBox && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={selectedBox.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFreeBoxes((prev) =>
                                  prev.map((b) => (b.id === selectedBox.id ? { ...b, text: val } : b))
                                );
                              }}
                              placeholder="Enter box caption..."
                              className={`flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold rounded-lg border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                                isDark
                                  ? 'bg-zinc-800 border-zinc-700 text-white'
                                  : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                              }`}
                            />
                            {freeBoxes.length > 1 && (
                              <button
                                type="button"
                                aria-label="Delete selected caption box"
                                onClick={() => handleDeleteFreeBox(selectedBox.id)}
                                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-red-600 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="relative">
                          <input
                            type="text"
                            value={topText}
                            onChange={(e) => setTopText(e.target.value)}
                            placeholder={memeLayout === 'caption-bar' ? 'Header caption text...' : 'TOP TEXT...'}
                            className={`w-full pl-2.5 pr-7 py-1.5 text-xs font-semibold rounded-lg border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                              isDark
                                ? 'bg-zinc-800 border-zinc-700 text-white'
                                : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                            }`}
                          />
                          {topText && (
                            <button
                              type="button"
                              aria-label="Clear top text"
                              onClick={() => setTopText('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {memeLayout === 'classic' && (
                          <div className="relative">
                            <input
                              type="text"
                              value={bottomText}
                              onChange={(e) => setBottomText(e.target.value)}
                              placeholder="BOTTOM TEXT..."
                              className={`w-full pl-2.5 pr-7 py-1.5 text-xs font-semibold rounded-lg border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                                isDark
                                  ? 'bg-zinc-800 border-zinc-700 text-white'
                                  : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                              }`}
                            />
                            {bottomText && (
                              <button
                                type="button"
                                aria-label="Clear bottom text"
                                onClick={() => setBottomText('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Quick Size + ALL CAPS Row */}
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                          <span>Text Size</span>
                          <span className="font-mono font-semibold">{fontSize}px</span>
                        </div>
                        <input
                          type="range"
                          min={22}
                          max={84}
                          value={fontSize}
                          onChange={(e) => setFontSize(Number(e.target.value))}
                          className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsUppercase((v) => !v)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer shrink-0 transition-colors ${
                          isUppercase
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        ALL CAPS
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Font Switcher */}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Font
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['impact', 'sans', 'mono'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFontFamily(f)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                              fontFamily === f
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Outline Stroke Slider */}
                    <div>
                      <div className="flex justify-between text-[10px] font-medium text-zinc-500 dark:text-zinc-400 mb-0.5">
                        <span>Outline Stroke</span>
                        <span className="font-mono font-semibold">{strokeWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        value={strokeWidth}
                        onChange={(e) => setStrokeWidth(Number(e.target.value))}
                        className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                      />
                    </div>

                    {/* Text & Outline Colors via SafeColorInput */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Text</span>
                        <SafeColorInput
                          aria-label="Meme text color"
                          value={textColor}
                          onChange={setTextColor}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
                        {['#FFFFFF', '#FFEB3B', '#EF4444'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setTextColor(c)}
                            className={`w-4 h-4 rounded border cursor-pointer ${
                              textColor.toUpperCase() === c ? 'ring-2 ring-red-500 border-white' : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`Text color ${c}`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Stroke</span>
                        <SafeColorInput
                          aria-label="Meme stroke color"
                          value={strokeColor}
                          onChange={setStrokeColor}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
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
                  <span>Download Meme {FORMAT_LABEL[outputFormat]}</span>
                </button>
                <SendToToolBar
                  currentToolId="meme-generator"
                  disabled={!resultBlob}
                  getFiles={handleGetSendFiles}
                />
              </>
            }
          />

          <MobileStickyBar
            onDownload={handleDownload}
            disabled={!resultBlob}
            statsLabel={resultBlob ? formatBytes(resultBlob.size) : 'Preparing...'}
            statsSubLabel={`${outputDims?.width || currentImage.width}×${outputDims?.height || currentImage.height}px · ${FORMAT_LABEL[outputFormat]}`}
            downloadLabel={`Download ${FORMAT_LABEL[outputFormat]}`}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="meme-generator" />
      </div>
    </div>
  );
};
