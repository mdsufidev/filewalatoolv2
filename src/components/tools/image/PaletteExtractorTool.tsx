'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Pipette,
  Copy,
  Check,
  Palette,
  Download,
  UploadCloud,
} from 'lucide-react';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { formatBytes, triggerFileDownload } from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';

type ColorFormat = 'hex' | 'rgb' | 'hsl';
type ExportFormat = 'css' | 'tailwind' | 'scss' | 'json';
type ControlTab = 'palette' | 'export';

interface ColorSwatch {
  hex: string;
  rgb: string;
  hsl: string;
  r: number;
  g: number;
  b: number;
  percentage: number;
  isLightBg: boolean;
}

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => clampByte(x).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r: number, g: number, b: number): string {
  const nr = clampByte(r) / 255;
  const ng = clampByte(g) / 255;
  const nb = clampByte(b) / 255;
  const max = Math.max(nr, ng, nb);
  const min = Math.min(nr, ng, nb);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case nr:
        h = (ng - nb) / d + (ng < nb ? 6 : 0);
        break;
      case ng:
        h = (nb - nr) / d + 2;
        break;
      case nb:
        h = (nr - ng) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function isLightLuminance(r: number, g: number, b: number): boolean {
  const lum = (0.2126 * clampByte(r) + 0.7152 * clampByte(g) + 0.0722 * clampByte(b)) / 255;
  return lum > 0.6;
}

function colorDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  // Weighted perceptual Euclidean distance
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
}

function extractDistinctPalette(img: HTMLImageElement, targetCount: number): ColorSwatch[] {
  const sampleSize = 140;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
  canvas.width = 0;
  canvas.height = 0;

  // Fine quantization bins accumulating TRUE un-rounded RGB sums (eliminates exact-color distortion)
  const buckets = new Map<
    string,
    { sumR: number; sumG: number; sumB: number; count: number }
  >();
  let totalOpaque = 0;

  for (let i = 0; i < imgData.length; i += 4) {
    const a = imgData[i + 3];
    if (a < 128) continue;

    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    totalOpaque++;

    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.sumR += r;
      existing.sumG += g;
      existing.sumB += b;
      existing.count++;
    } else {
      buckets.set(key, { sumR: r, sumG: g, sumB: b, count: 1 });
    }
  }

  if (totalOpaque === 0) return [];

  const clusters = Array.from(buckets.values())
    .map((c) => {
      const r = clampByte(c.sumR / c.count);
      const g = clampByte(c.sumG / c.count);
      const b = clampByte(c.sumB / c.count);
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = (maxC - minC) / 255;
      // Score balances coverage with chromatic vibrancy so rich accents surface cleanly
      const score = c.count * (1 + chroma * 0.65);
      return { r, g, b, count: c.count, score };
    })
    .sort((a, b) => b.score - a.score);

  const picked: typeof clusters = [];
  const thresholds = [88, 56, 32, 0];

  for (const minDist of thresholds) {
    for (const c of clusters) {
      if (picked.length >= targetCount) break;
      if (picked.some((p) => colorDistance(p, c) < minDist)) continue;
      picked.push(c);
    }
    if (picked.length >= targetCount) break;
  }

  // Normalize percentages relative to picked set total so visual bar sums cleanly to 100%
  const pickedSum = Math.max(
    1,
    picked.reduce((acc, c) => acc + c.count, 0)
  );

  return picked.map((c) => ({
    r: c.r,
    g: c.g,
    b: c.b,
    hex: rgbToHex(c.r, c.g, c.b),
    rgb: `rgb(${c.r}, ${c.g}, ${c.b})`,
    hsl: rgbToHsl(c.r, c.g, c.b),
    percentage: Math.max(1, Math.round((c.count / pickedSum) * 100)),
    isLightBg: isLightLuminance(c.r, c.g, c.b),
  }));
}

export const PaletteExtractorTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { currentImage, isLoading: isUploading, error: uploadError, loadFile, reset: resetImage } = useImageUpload();

  const [activeTab, setActiveTab] = useState<ControlTab>('palette');
  const [colorCount, setColorCount] = useState<4 | 6 | 8 | 10>(8);
  const [colorFormat, setColorFormat] = useState<ColorFormat>('hex');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('css');
  const [palette, setPalette] = useState<ColorSwatch[]>([]);

  const [hoveredColor, setHoveredColor] = useState<{
    hex: string;
    rgb: string;
    hsl: string;
    isLightBg: boolean;
  } | null>(null);
  const [pickedColor, setPickedColor] = useState<{
    hex: string;
    rgb: string;
    hsl: string;
    isLightBg: boolean;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedInitialRef = useRef<File | null>(null);
  const lastImageRef = useRef<File | null>(null);
  const imageDisplayRef = useRef<HTMLImageElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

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
    if (uploadError) {
      onNotifyRef.current('Unsupported or Unreadable Image', uploadError, 'error');
    }
  }, [uploadError]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      if (sampleCanvasRef.current) {
        sampleCanvasRef.current.width = 0;
        sampleCanvasRef.current.height = 0;
        sampleCanvasRef.current = null;
      }
    };
  }, []);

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

  // Extract distinct dominant + accent palette when image or count changes
  useEffect(() => {
    if (!currentImage) {
      lastImageRef.current = null;
      setPalette([]);
      setPickedColor(null);
      setHoveredColor(null);
      return;
    }
    const isNewFile = currentImage.file !== lastImageRef.current;
    lastImageRef.current = currentImage.file;
    if (isNewFile) {
      setPickedColor(null);
      setHoveredColor(null);
    }

    const swatches = extractDistinctPalette(currentImage.imageElement, colorCount);
    setPalette(swatches);
  }, [currentImage, colorCount]);

  const formatSwatchValue = useCallback(
    (item: { hex: string; rgb: string; hsl: string }) => {
      if (colorFormat === 'rgb') return item.rgb;
      if (colorFormat === 'hsl') return item.hsl;
      return item.hex;
    },
    [colorFormat]
  );

  const exportCode = useMemo(() => {
    if (palette.length === 0) return '';
    if (exportFormat === 'css') {
      return `:root {\n${palette.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}`;
    }
    if (exportFormat === 'tailwind') {
      return `colors: {\n${palette.map((c, i) => `  brand${i + 1}: '${c.hex}',`).join('\n')}\n}`;
    }
    if (exportFormat === 'scss') {
      return palette.map((c, i) => `$color-${i + 1}: ${c.hex};`).join('\n');
    }
    return JSON.stringify(
      palette.map((c) => ({ hex: c.hex, rgb: c.rgb, hsl: c.hsl })),
      null,
      2
    );
  }, [palette, exportFormat]);

  const copyTextWithBadge = useCallback(
    (value: string, key: string, toastTitle: string) => {
      if (!value) return;
      void navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setCopiedKey(null), 1600);
      onNotifyRef.current(toastTitle, value.length > 48 ? undefined : value, 'info');
    },
    []
  );

  const handleCopyExportCode = useCallback(() => {
    if (!exportCode) return;
    copyTextWithBadge(exportCode, 'export-code', `${exportFormat.toUpperCase()} Palette Copied!`);
  }, [exportCode, exportFormat, copyTextWithBadge]);

  const handleDownloadPaletteCard = useCallback(() => {
    if (palette.length === 0 || !currentImage) return;
    const width = 1200;
    const height = 640;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, width, height);

    const pad = 48;
    const headerH = 84;
    ctx.fillStyle = '#F4F4F5';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(currentImage.name.replace(/\.[^/.]+$/, '') || 'Color Palette', pad, 56);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '16px ui-monospace, monospace';
    ctx.fillText(`${palette.length} Extracted Colors · FileWala Color Studio`, pad, 84);

    const cols = palette.length;
    const colGap = 14;
    const availW = width - pad * 2 - colGap * (cols - 1);
    const colW = availW / cols;
    const swatchTop = headerH + 36;
    const swatchH = 380;

    palette.forEach((c, idx) => {
      const x = pad + idx * (colW + colGap);
      ctx.fillStyle = c.hex;
      ctx.beginPath();
      ctx.roundRect(x, swatchTop, colW, swatchH, 14);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 18px ui-monospace, monospace';
      ctx.fillText(c.hex, x, swatchTop + swatchH + 34, colW);

      ctx.fillStyle = '#A1A1AA';
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillText(c.rgb, x, swatchTop + swatchH + 56, colW);
    });

    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) return;
      const base = currentImage.name.replace(/\.[^/.]+$/, '');
      triggerFileDownload(blob, `${base}-palette.png`);
      onNotifyRef.current('Palette Card Downloaded!', `Saved ${base}-palette.png`, 'success');
    }, 'image/png');
  }, [palette, currentImage]);

  // Unified pointer sampler for desktop hover + mobile touch
  const sampleColorAtPointer = useCallback(
    (clientX: number, clientY: number) => {
      const imgEl = imageDisplayRef.current;
      if (!imgEl || !currentImage) return null;

      const rect = imgEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const img = currentImage.imageElement;
      const natW = Math.max(1, img.naturalWidth || currentImage.width || 1);
      const natH = Math.max(1, img.naturalHeight || currentImage.height || 1);

      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const naturalX = Math.max(0, Math.min(natW - 1, Math.floor((x / rect.width) * natW)));
      const naturalY = Math.max(0, Math.min(natH - 1, Math.floor((y / rect.height) * natH)));

      if (!sampleCanvasRef.current) {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        sampleCanvasRef.current = c;
      }
      const ctx = sampleCanvasRef.current.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.clearRect(0, 0, 1, 1);
      ctx.drawImage(img, naturalX, naturalY, 1, 1, 0, 0, 1, 1);
      const p = ctx.getImageData(0, 0, 1, 1).data;
      const sampled = {
        hex: rgbToHex(p[0], p[1], p[2]),
        rgb: `rgb(${p[0]}, ${p[1]}, ${p[2]})`,
        hsl: rgbToHsl(p[0], p[1], p[2]),
        isLightBg: isLightLuminance(p[0], p[1], p[2]),
      };
      setHoveredColor(sampled);
      return sampled;
    },
    [currentImage]
  );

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

      if (e.key === 'c' || e.key === 'C' || e.key === 'Enter') {
        if (palette.length > 0) {
          e.preventDefault();
          handleCopyExportCode();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentImage, palette.length, handleCopyExportCode, resetImage]);

  const activePreviewSwatch = hoveredColor || pickedColor;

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
              Drop image to extract palette
            </span>
          </div>
        </div>
      )}

      {!currentImage ? (
        <ImageDropzoneShell
          title="Color Palette Extractor"
          srSubtitle="Extract distinct brand color palettes, inspect pixel colors with eyedropper, and export CSS, Tailwind, SCSS, JSON, or PNG cards."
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
            title="Color Palette Extractor"
            onReset={resetImage}
            onReplace={() => replaceInputRef.current?.click()}
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            readOnlyFilename={currentImage.name}
            metaText={`${currentImage.width}×${currentImage.height}px · ${formatBytes(currentImage.sizeBytes)}`}
            thumbnailSrc={currentImage.previewUrl}
            headerAction={
              activePreviewSwatch ? (
                <div className="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-700 shrink-0">
                  <div
                    className="w-2.5 h-2.5 rounded-full border border-zinc-300 dark:border-zinc-600 shadow-xs"
                    style={{ backgroundColor: activePreviewSwatch.hex }}
                  />
                  <span>{formatSwatchValue(activePreviewSwatch)}</span>
                </div>
              ) : (
                <span className="hidden sm:flex items-center gap-1 text-[11px] font-mono text-zinc-400 shrink-0">
                  <Pipette className="w-3 h-3 text-blue-500" />
                  <span>Hover or tap pixel</span>
                </span>
              )
            }
            canvasContent={
              <img
                ref={imageDisplayRef}
                src={currentImage.previewUrl}
                alt="Source"
                draggable={false}
                onPointerMove={(e) => {
                  sampleColorAtPointer(e.clientX, e.clientY);
                }}
                onPointerLeave={() => setHoveredColor(null)}
                onClick={(e) => {
                  const sampled = sampleColorAtPointer(e.clientX, e.clientY);
                  if (sampled) {
                    setPickedColor(sampled);
                    const formatted = formatSwatchValue(sampled);
                    copyTextWithBadge(formatted, 'picked-color', 'Color Picked & Copied!');
                  }
                }}
                className="max-h-full max-w-full object-contain rounded-lg shadow-sm cursor-crosshair select-none"
              />
            }
            footerLeft={
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                {palette.length} distinct colors · Click image pixel or swatch to copy
              </span>
            }
            rightSummaryCard={
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {palette.length} Swatches
                  </span>
                  <span className="font-bold text-zinc-900 dark:text-white">
                    {palette[0] ? formatSwatchValue(palette[0]) : '—'}
                  </span>
                </div>
                {palette.length > 0 && (
                  <div className="w-full h-2 rounded-full overflow-hidden flex border border-zinc-200/70 dark:border-zinc-800">
                    {palette.map((c, idx) => (
                      <div
                        key={`${c.hex}-${idx}`}
                        style={{ width: `${c.percentage}%`, backgroundColor: c.hex }}
                        title={`${c.hex} (${c.percentage}%)`}
                        className="h-full min-w-[4%]"
                      />
                    ))}
                  </div>
                )}
              </div>
            }
            rightControls={
              <div className="space-y-2">
                {/* Header + Clean 2-Tab Switch (Palette | Export) */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    Color Studio
                  </span>

                  <div
                    className={`inline-flex p-0.5 rounded-lg text-xs border ${
                      isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTab('palette')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'palette'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Palette
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('export')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'export'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Export
                    </button>
                  </div>
                </div>

                {activeTab === 'palette' ? (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Swatch Count & Value Format Controls */}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`inline-flex p-0.5 rounded-md text-[10px] font-mono border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                        {([4, 6, 8, 10] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setColorCount(cnt)}
                            className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                              colorCount === cnt
                                ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>

                      <div className={`inline-flex p-0.5 rounded-md text-[10px] font-mono border ${isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'}`}>
                        {(['hex', 'rgb', 'hsl'] as const).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setColorFormat(fmt)}
                            className={`px-1.5 py-0.5 rounded font-semibold uppercase cursor-pointer ${
                              colorFormat === fmt
                                ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Swatch Grid (Fits cleanly inside 550px frame) */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {palette.map((swatch, idx) => {
                        const displayVal = formatSwatchValue(swatch);
                        const key = `swatch-${idx}`;
                        const isCopied = copiedKey === key;
                        return (
                          <button
                            key={`${swatch.hex}-${idx}`}
                            type="button"
                            onClick={() => copyTextWithBadge(displayVal, key, `${colorFormat.toUpperCase()} Copied!`)}
                            className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200/60 dark:border-zinc-750 transition-all cursor-pointer group text-left min-w-0"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <div
                                className="w-5 h-5 rounded-md border border-zinc-300/80 dark:border-zinc-700 shadow-2xs shrink-0 flex items-center justify-center text-[8px] font-bold"
                                style={{
                                  backgroundColor: swatch.hex,
                                  color: swatch.isLightBg ? '#18181b' : '#ffffff',
                                }}
                                title={`${swatch.percentage}% · Best text: ${swatch.isLightBg ? 'Dark' : 'Light'}`}
                              >
                                Aa
                              </div>
                              <div className="min-w-0">
                                <span className="text-[10px] font-mono font-bold text-zinc-900 dark:text-white block truncate">
                                  {displayVal}
                                </span>
                              </div>
                            </div>

                            <div className="shrink-0 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white ml-1">
                              {isCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Pinned Eyedropper Pixel Pick */}
                    {pickedColor && (
                      <button
                        type="button"
                        onClick={() =>
                          copyTextWithBadge(formatSwatchValue(pickedColor), 'picked-color', 'Picked Color Copied!')
                        }
                        className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/40 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-300 truncate">
                          <span
                            className="w-3.5 h-3.5 rounded border border-white/60 shrink-0"
                            style={{ backgroundColor: pickedColor.hex }}
                          />
                          <span>Picked: {formatSwatchValue(pickedColor)}</span>
                        </span>
                        {copiedKey === 'picked-color' ? (
                          <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 text-blue-500 shrink-0" />
                        )}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* Code Format Selector */}
                    <div className="grid grid-cols-4 gap-1">
                      {(['css', 'tailwind', 'scss', 'json'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setExportFormat(fmt)}
                          className={`py-1 rounded-md text-[10px] font-mono font-semibold uppercase cursor-pointer transition-colors ${
                            exportFormat === fmt
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>

                    {/* Live Copyable Code Snippet */}
                    <pre
                      className={`p-2.5 rounded-xl text-[10px] font-mono leading-relaxed overflow-auto max-h-[168px] border ${
                        isDark
                          ? 'bg-zinc-950 border-zinc-800 text-zinc-300'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-800'
                      }`}
                    >
                      {exportCode}
                    </pre>
                    <button
                      type="button"
                      onClick={handleDownloadPaletteCard}
                      disabled={palette.length === 0}
                      className={`lg:hidden w-full py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        isDark ? 'border-zinc-800 bg-zinc-950 text-zinc-200' : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Palette Card PNG</span>
                    </button>
                  </div>
                )}
              </div>
            }
            rightActions={
              <>
                <button
                  type="button"
                  onClick={handleCopyExportCode}
                  disabled={palette.length === 0}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {copiedKey === 'export-code' ? <Check className="w-4 h-4" /> : <Palette className="w-4 h-4" />}
                  <span>
                    {copiedKey === 'export-code'
                      ? `Copied ${exportFormat.toUpperCase()}!`
                      : `Copy ${exportFormat.toUpperCase()} Palette`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPaletteCard}
                  disabled={palette.length === 0}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                    isDark
                      ? 'border-zinc-800 bg-zinc-850 text-zinc-200 hover:bg-zinc-800'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Palette Card PNG</span>
                </button>
              </>
            }
          />

          <MobileStickyBar
            onDownload={handleCopyExportCode}
            disabled={palette.length === 0}
            statsLabel={`${palette.length} colors`}
            statsSubLabel={palette[0] ? formatSwatchValue(palette[0]) : ''}
            downloadLabel={`Copy ${exportFormat.toUpperCase()}`}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="color-palette" />
      </div>
    </div>
  );
};
