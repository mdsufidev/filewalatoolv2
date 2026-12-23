'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Download,
  RefreshCw,
  Sparkles,
  Eraser,
  Paintbrush,
  Eye,
  Wand2,
  Hand,
  Undo2,
  Redo2,
  Columns2,
} from 'lucide-react';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { Slider } from '../../ui/Slider';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { triggerFileDownload, formatBytes } from '../../../utils/memory';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../../utils/clipboardAndShare';
import { useTheme } from '../../../core/themeContext';
import { CanvasEngine } from '../../../core/engine/CanvasEngine';
import { BriaRmbgWorkerClient } from '../../../core/engine/BriaRmbgWorkerClient';
import { HumanLoadingOverlay } from '../../ui/HumanLoadingOverlay';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { SendToToolBar } from '../common/SendToToolBar';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { SafeColorInput } from '../common/SafeColorInput';

interface BackgroundRemoverToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFiles?: File[] | null;
}

export type RemovalEngine = 'ai' | 'fast';
export type ToolMode = 'wand' | 'erase' | 'restore' | 'hand';
export type BgReplacement =
  | 'transparent'
  | 'white'
  | 'passport-blue'
  | 'visa-grey'
  | 'portrait-beige'
  | 'custom-color'
  | 'gradient-vignette'
  | 'gradient-soft'
  | 'gradient-warm'
  | 'gradient-cool'
  | 'custom-image'
  | 'blur';

export const BackgroundRemoverTool: React.FC<BackgroundRemoverToolProps> = ({
  onNotify,
  initialFiles,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { currentImage, isLoading: isImageLoading, loadFile, reset: resetImage } = useImageUpload();

  // Engine Mode
  const [engineMode, setEngineMode] = useState<RemovalEngine>('ai');
  const [hasWebGPU, setHasWebGPU] = useState<boolean | null>(null);

  // Active Tool Mode
  const [activeToolMode, setActiveToolMode] = useState<ToolMode>('erase');
  const [prevToolBeforeHand, setPrevToolBeforeHand] = useState<ToolMode>('erase');

  // Brush & Wand Settings
  const [brushSize, setBrushSize] = useState<number>(36); // 5 to 120px
  const [brushHardness, setBrushHardness] = useState<number>(75); // 0 to 100%
  const [tolerance, setTolerance] = useState<number>(28); // 5 to 75%

  // Edge Refinement Controls
  const [feather, setFeather] = useState<number>(0); // 0 to 10px
  const [shiftEdge, setShiftEdge] = useState<number>(0); // -5 to +5px

  // Background Replacement Settings
  const [bgMode, setBgMode] = useState<BgReplacement>('transparent');
  const [customBgColor, setCustomBgColor] = useState<string>('#ffffff');
  const [customBackdropImg, setCustomBackdropImg] = useState<HTMLImageElement | null>(null);

  // Realistic Drop Shadow
  const [dropShadow, setDropShadow] = useState<boolean>(false);
  const [shadowBlur, setShadowBlur] = useState<number>(14);
  const [shadowOpacity, setShadowOpacity] = useState<number>(35);
  const [shadowOffsetY, setShadowOffsetY] = useState<number>(8);

  // Comparison & View Modes
  const [isSplitView, setIsSplitView] = useState<boolean>(false);
  const [splitPos, setSplitPos] = useState<number>(50); // 0 to 100%
  const [showOriginal, setShowOriginal] = useState<boolean>(false);

  // Viewport Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef<number>(1.0);
  zoomRef.current = zoom;
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  panRef.current = pan;
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Floating Cursor Ring
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  // Undo / Redo History State
  const historyRef = useRef<ImageData[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  // Export Format
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');

  // Result & AI State
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [aiStatus, setAiStatus] = useState<string>('Ready');
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [isAiProcessing, setIsAiProcessing] = useState<boolean>(false);
  const [aiInferenceTimeMs, setAiInferenceTimeMs] = useState<number | null>(null);

  // Refs
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastDrawPosRef = useRef<{ x: number; y: number } | null>(null);
  const briaWorkerRef = useRef<BriaRmbgWorkerClient | null>(null);
  const isSpacePressedRef = useRef<boolean>(false);
  const backdropInputRef = useRef<HTMLInputElement>(null);
  const splitDragRef = useRef<boolean>(false);
  const blobDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isHoveringDivider, setIsHoveringDivider] = useState<boolean>(false);
  const isHoveringDividerRef = useRef<boolean>(false);
  const renderCompositedResultRef = useRef<() => void>(() => {});
  const pushHistorySnapshotRef = useRef<() => void>(() => {});
  const runAiInferenceRef = useRef<() => Promise<void>>(async () => {});
  const runFastPerimeterCleanRef = useRef<(img: HTMLImageElement, mask: HTMLCanvasElement, tol: number) => void>(() => {});
  const lastInitImageIdRef = useRef<string | null>(null);
  const lastInitEngineModeRef = useRef<RemovalEngine | null>(null);
  const srcDataCacheRef = useRef<Uint8ClampedArray | null>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
  const aiRunIdRef = useRef<number>(0);
  const activeToolModeRef = useRef<ToolMode>(activeToolMode);
  activeToolModeRef.current = activeToolMode;
  const prevToolBeforeHandRef = useRef<ToolMode>(prevToolBeforeHand);
  prevToolBeforeHandRef.current = prevToolBeforeHand;

  // Detect WebGPU hardware availability on mount
  useEffect(() => {
    async function checkWebGPU() {
      if (typeof window !== 'undefined' && 'navigator' in window && 'gpu' in navigator && (navigator as any).gpu) {
        try {
          const adapter = await (navigator as any).gpu.requestAdapter();
          setHasWebGPU(!!adapter);
        } catch {
          setHasWebGPU(false);
        }
      } else {
        setHasWebGPU(false);
      }
    }
    checkWebGPU();
  }, []);

  // Initialize isolated background worker on mount & terminate cleanly on unmount
  useEffect(() => {
    briaWorkerRef.current = new BriaRmbgWorkerClient();
    return () => {
      aiRunIdRef.current += 1;
      if (blobDebounceRef.current) {
        clearTimeout(blobDebounceRef.current);
        blobDebounceRef.current = null;
      }
      briaWorkerRef.current?.terminate();
      briaWorkerRef.current = null;
    };
  }, []);

  // Pre-warm worker once WebGPU availability is resolved
  useEffect(() => {
    if (hasWebGPU !== null && briaWorkerRef.current) {
      briaWorkerRef.current.warmup(!!hasWebGPU);
    }
  }, [hasWebGPU]);

  // Load initial file only once per initialFiles reference (prevents Reset loop)
  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && initialFiles !== loadedInitialFilesRef.current) {
      loadedInitialFilesRef.current = initialFiles;
      loadFile(initialFiles[0]);
    }
  }, [initialFiles, loadFile]);

  // Global Ctrl+V paste support for images
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const file = items[i].getAsFile();
            if (file) {
              e.preventDefault();
              loadFile(file);
              onNotify('Image Pasted', 'Loaded image from clipboard', 'info');
              return;
            }
          }
        }
      }
      const files = e.clipboardData?.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        e.preventDefault();
        loadFile(files[0]);
        onNotify('Image Pasted', 'Loaded image from clipboard', 'info');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile, onNotify]);

  /* -------------------------------------------------------------
     HISTORY STACK MANAGER (8-Step Memory-Optimized Undo / Redo)
  ------------------------------------------------------------- */
  const pushHistorySnapshot = useCallback(() => {
    if (!maskCanvasRef.current) return;
    const mctx = maskCanvasRef.current.getContext('2d');
    if (!mctx) return;
    const w = maskCanvasRef.current.width;
    const h = maskCanvasRef.current.height;
    const snapshot = mctx.getImageData(0, 0, w, h);

    const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
    newHistory.push(snapshot);
    // Clamped to 8 snapshots to prevent 1GB RAM memory exhaustion on mobile/laptops
    if (newHistory.length > 8) {
      newHistory.shift();
    }
    historyRef.current = newHistory;
    historyIndexRef.current = newHistory.length - 1;
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(false);
  }, []);

  /* -------------------------------------------------------------
     PURE CLEAN EXPORT BLOB GENERATOR (NEVER CONTAMINATED WITH SPLIT VIEW)
  ------------------------------------------------------------- */
  const generateCleanExportBlob = useCallback(() => {
    if (!currentImage || !maskCanvasRef.current) return;
    const img = currentImage.imageElement;
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = w;
    exportCanvas.height = h;
    const ectx = exportCanvas.getContext('2d');
    if (!ectx) return;

    let activeMask: HTMLCanvasElement = maskCanvasRef.current;
    if (feather > 0 || shiftEdge !== 0) {
      const refinedCanvas = document.createElement('canvas');
      refinedCanvas.width = w;
      refinedCanvas.height = h;
      const rctx = refinedCanvas.getContext('2d');
      if (rctx) {
        if (feather > 0) rctx.filter = `blur(${feather}px)`;
        rctx.drawImage(maskCanvasRef.current, 0, 0);
        rctx.filter = 'none';

        if (shiftEdge !== 0) {
          const imgData = rctx.getImageData(0, 0, w, h);
          const { data } = imgData;
          const shiftDelta = shiftEdge * 22;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) {
              data[i] = Math.min(255, Math.max(0, data[i] + shiftDelta));
            }
          }
          rctx.putImageData(imgData, 0, 0);
        }
        activeMask = refinedCanvas;
      }
    }

    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = w;
    fgCanvas.height = h;
    const fgCtx = fgCanvas.getContext('2d');
    if (!fgCtx) return;

    fgCtx.drawImage(img, 0, 0, w, h);
    fgCtx.globalCompositeOperation = 'destination-in';
    fgCtx.drawImage(activeMask, 0, 0, w, h);
    fgCtx.globalCompositeOperation = 'source-over';

    // Clear and draw clean chosen backdrop (transparent, solid, or image)
    if (exportFormat === 'image/jpeg' && bgMode === 'transparent') {
      ectx.fillStyle = '#ffffff';
      ectx.fillRect(0, 0, w, h);
    } else {
      drawBackgroundToContext(ectx, w, h, img, bgMode, customBgColor, customBackdropImg);
    }

    if (dropShadow && (bgMode !== 'transparent' || exportFormat === 'image/jpeg')) {
      ectx.save();
      ectx.shadowColor = `rgba(0, 0, 0, ${shadowOpacity / 100})`;
      ectx.shadowBlur = shadowBlur;
      ectx.shadowOffsetY = shadowOffsetY;
      ectx.drawImage(fgCanvas, 0, 0);
      ectx.restore();
    }
    ectx.drawImage(fgCanvas, 0, 0);

    fgCanvas.width = 0;
    fgCanvas.height = 0;
    if (activeMask !== maskCanvasRef.current) {
      activeMask.width = 0;
      activeMask.height = 0;
    }

    exportCanvas.toBlob(
      (blob) => {
        exportCanvas.width = 0;
        exportCanvas.height = 0;
        if (blob) setResultBlob(blob);
      },
      exportFormat,
      exportFormat === 'image/png' ? undefined : 0.92
    );
  }, [
    currentImage,
    feather,
    shiftEdge,
    bgMode,
    customBgColor,
    customBackdropImg,
    exportFormat,
    dropShadow,
    shadowBlur,
    shadowOpacity,
    shadowOffsetY,
  ]);

  /* -------------------------------------------------------------
     COMPOSITING RENDER PIPELINE (Hardware 8-bit Alpha Destination-In)
  ------------------------------------------------------------- */
  const renderCompositedResult = useCallback(() => {
    if (!currentImage || !canvasRef.current || !maskCanvasRef.current) return;
    const img = currentImage.imageElement;
    const canvas = canvasRef.current;
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Prepare Refined Mask (Feather and Shift Edge if active)
    let activeMask: HTMLCanvasElement = maskCanvasRef.current;
    if (feather > 0 || shiftEdge !== 0) {
      const refinedCanvas = document.createElement('canvas');
      refinedCanvas.width = w;
      refinedCanvas.height = h;
      const rctx = refinedCanvas.getContext('2d');
      if (rctx) {
        if (feather > 0) {
          rctx.filter = `blur(${feather}px)`;
        }
        rctx.drawImage(maskCanvasRef.current, 0, 0);
        rctx.filter = 'none';

        if (shiftEdge !== 0) {
          const imgData = rctx.getImageData(0, 0, w, h);
          const { data } = imgData;
          const shiftDelta = shiftEdge * 22;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) {
              data[i] = Math.min(255, Math.max(0, data[i] + shiftDelta));
            }
          }
          rctx.putImageData(imgData, 0, 0);
        }
        activeMask = refinedCanvas;
      }
    }

    // 2. Foreground Cutout via Hardware Destination-In Blending
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = w;
    fgCanvas.height = h;
    const fgCtx = fgCanvas.getContext('2d');
    if (!fgCtx) return;

    fgCtx.drawImage(img, 0, 0, w, h);
    fgCtx.globalCompositeOperation = 'destination-in';
    fgCtx.drawImage(activeMask, 0, 0, w, h);
    fgCtx.globalCompositeOperation = 'source-over';

    // 3. Clear Base Canvas
    ctx.clearRect(0, 0, w, h);

    // 4. Split Comparison View Rendering
    if (isSplitView) {
      const splitX = Math.round((splitPos / 100) * w);

      // Left: Original image
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, h);
      ctx.clip();
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();

      // Right: Cutout with background
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, w - splitX, h);
      ctx.clip();

      drawBackgroundToContext(ctx, w, h, img, bgMode, customBgColor, customBackdropImg);

      if (dropShadow && bgMode !== 'transparent') {
        ctx.save();
        ctx.shadowColor = `rgba(0, 0, 0, ${shadowOpacity / 100})`;
        ctx.shadowBlur = shadowBlur;
        ctx.shadowOffsetY = shadowOffsetY;
        ctx.drawImage(fgCanvas, 0, 0);
        ctx.restore();
      }
      ctx.drawImage(fgCanvas, 0, 0);
      ctx.restore();

      // Divider line + tactile <> handle
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, h);
      ctx.lineWidth = Math.max(2, Math.round(w / 400));
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 4;
      ctx.stroke();

      const handleR = Math.max(14, Math.min(26, Math.round(w / 42)));
      const midY = Math.round(h / 2);
      ctx.beginPath();
      ctx.arc(splitX, midY, handleR, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = Math.max(1.5, handleR * 0.12);
      const arrowOff = handleR * 0.35;
      const arrowSize = handleR * 0.28;
      ctx.beginPath();
      ctx.moveTo(splitX - arrowOff + arrowSize * 0.6, midY - arrowSize);
      ctx.lineTo(splitX - arrowOff, midY);
      ctx.lineTo(splitX - arrowOff + arrowSize * 0.6, midY + arrowSize);
      ctx.moveTo(splitX + arrowOff - arrowSize * 0.6, midY - arrowSize);
      ctx.lineTo(splitX + arrowOff, midY);
      ctx.lineTo(splitX + arrowOff - arrowSize * 0.6, midY + arrowSize);
      ctx.stroke();
      ctx.restore();
    } else {
      // Standard composited render
      drawBackgroundToContext(ctx, w, h, img, bgMode, customBgColor, customBackdropImg);

      if (dropShadow && bgMode !== 'transparent') {
        ctx.save();
        ctx.shadowColor = `rgba(0, 0, 0, ${shadowOpacity / 100})`;
        ctx.shadowBlur = shadowBlur;
        ctx.shadowOffsetY = shadowOffsetY;
        ctx.drawImage(fgCanvas, 0, 0);
        ctx.restore();
      }

      ctx.drawImage(fgCanvas, 0, 0);
    }

    fgCanvas.width = 0;
    fgCanvas.height = 0;
    if (activeMask !== maskCanvasRef.current) {
      activeMask.width = 0;
      activeMask.height = 0;
    }

    // 5. Debounced High-Res Clean Export Blob Generation (200ms debounce prevents CPU thrashing)
    if (blobDebounceRef.current) {
      clearTimeout(blobDebounceRef.current);
    }
    blobDebounceRef.current = setTimeout(() => {
      generateCleanExportBlob();
    }, 200);
  }, [
    currentImage,
    bgMode,
    customBgColor,
    customBackdropImg,
    feather,
    shiftEdge,
    dropShadow,
    shadowBlur,
    shadowOpacity,
    shadowOffsetY,
    isSplitView,
    splitPos,
    generateCleanExportBlob,
  ]);

  renderCompositedResultRef.current = renderCompositedResult;

  // Automatically re-composite canvas whenever background, split view, shadow, or edge settings change
  useEffect(() => {
    if (currentImage && !showOriginal && maskCanvasRef.current) {
      renderCompositedResult();
    }
  }, [currentImage, showOriginal, renderCompositedResult]);
  pushHistorySnapshotRef.current = pushHistorySnapshot;

  // Helper: Draw Background onto 2D Context
  function drawBackgroundToContext(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    img: HTMLImageElement,
    mode: BgReplacement,
    color: string,
    backdrop: HTMLImageElement | null
  ) {
    if (mode === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'passport-blue') {
      ctx.fillStyle = '#0077cc';
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'visa-grey') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'portrait-beige') {
      ctx.fillStyle = '#f5ebe0';
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'custom-color') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'gradient-vignette') {
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.7);
      grad.addColorStop(0, '#475569');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'gradient-soft') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#f8fafc');
      grad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'gradient-warm') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#fffbeb');
      grad.addColorStop(1, '#fed7aa');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'gradient-cool') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(1, '#bae6fd');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (mode === 'custom-image' && backdrop) {
      const bRatio = backdrop.naturalWidth / backdrop.naturalHeight;
      const cRatio = w / h;
      let bw = w, bh = h, bx = 0, by = 0;
      if (bRatio > cRatio) {
        bh = h;
        bw = h * bRatio;
        bx = (w - bw) / 2;
      } else {
        bw = w;
        bh = w / bRatio;
        by = (h - bh) / 2;
      }
      ctx.drawImage(backdrop, bx, by, bw, bh);
    } else if (mode === 'blur') {
      ctx.save();
      ctx.filter = 'blur(16px)';
      ctx.drawImage(img, -20, -20, w + 40, h + 40);
      ctx.restore();
    }
  }

  /* -------------------------------------------------------------
     ZOOM UTILITIES: FIT TO SCREEN
  ------------------------------------------------------------- */
  const handleFitToScreen = useCallback(() => {
    if (!viewportRef.current || !currentImage || !currentImage.width || !currentImage.height) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const w = currentImage.width;
    const h = currentImage.height;
    const padding = 36;
    const scaleX = (rect.width - padding) / w;
    const scaleY = (rect.height - padding) / h;
    const fitZoom = Math.min(1.0, Math.max(0.2, Math.min(scaleX, scaleY)));
    setZoom(+fitZoom.toFixed(2));
    setPan({
      x: Math.round((rect.width - w * fitZoom) / 2),
      y: Math.round((rect.height - h * fitZoom) / 2),
    });
  }, [currentImage]);

  /* -------------------------------------------------------------
     FAST MODE: BFS FLOOD-FILL PERIMETER CLEAN
  ------------------------------------------------------------- */
  const runFastPerimeterClean = useCallback((
    img: HTMLImageElement,
    mask: HTMLCanvasElement,
    tol: number
  ) => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;

    const ctx = tempCanvas.getContext('2d');
    const mctx = mask.getContext('2d');
    if (!ctx || !mctx) return;

    ctx.drawImage(img, 0, 0, w, h);
    const srcData = ctx.getImageData(0, 0, w, h).data;

    // Initialize mask to fully opaque white (255)
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, w, h);
    const maskImgData = mctx.getImageData(0, 0, w, h);
    const maskData = maskImgData.data;

    const clampX = (val: number) => Math.max(0, Math.min(w - 1, val));
    const clampY = (val: number) => Math.max(0, Math.min(h - 1, val));

    const seedPoints = [
      [clampX(2), clampY(2)],
      [clampX(w - 3), clampY(2)],
      [clampX(2), clampY(h - 3)],
      [clampX(w - 3), clampY(h - 3)],
      [clampX(Math.floor(w / 2)), clampY(2)],
      [clampX(Math.floor(w / 2)), clampY(h - 3)],
      [clampX(2), clampY(Math.floor(h / 2))],
      [clampX(w - 3), clampY(Math.floor(h / 2))],
    ];

    const totalPx = w * h;
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    const maxDist = (tol / 100) * 441.67;
    const maxDistSq = maxDist * maxDist;

    for (const [sx, sy] of seedPoints) {
      const startPos = sy * w + sx;
      if (visited[startPos]) continue;

      const startIdx = startPos * 4;
      const targetR = srcData[startIdx];
      const targetG = srcData[startIdx + 1];
      const targetB = srcData[startIdx + 2];

      let head = 0;
      let tail = 0;
      queue[tail++] = startPos;
      visited[startPos] = 1;

      while (head < tail) {
        const pos = queue[head++];
        const x = pos % w;
        const y = (pos - x) / w;

        // Set erased background to transparent alpha (0)
        maskData[pos * 4 + 3] = 0;

        const nbrs = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ];

        for (let i = 0; i < 4; i++) {
          const nx = nbrs[i][0];
          const ny = nbrs[i][1];
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            const nPos = ny * w + nx;
            if (!visited[nPos]) {
              const nIdx = nPos * 4;
              const dr = srcData[nIdx] - targetR;
              const dg = srcData[nIdx + 1] - targetG;
              const db = srcData[nIdx + 2] - targetB;
              const distSq = dr * dr + dg * dg + db * db;

              if (distSq <= maxDistSq) {
                visited[nPos] = 1;
                queue[tail++] = nPos;
              }
            }
          }
        }
      }
    }

    tempCanvas.width = 0;
    tempCanvas.height = 0;

    mctx.putImageData(maskImgData, 0, 0);
    pushHistorySnapshotRef.current();
    renderCompositedResultRef.current();
  }, []);

  runFastPerimeterCleanRef.current = runFastPerimeterClean;

  /* -------------------------------------------------------------
     BRIA RMBG-1.4 AI NEURAL BACKGROUND REMOVAL (OFFLOADED WORKER)
  ------------------------------------------------------------- */
  const runAiInference = useCallback(async () => {
    if (!currentImage || !maskCanvasRef.current) return;
    const runId = ++aiRunIdRef.current;
    setIsAiProcessing(true);
    setAiProgress(5);
    setAiStatus('Initializing BRIA RMBG-1.4 Neural Engine...');

    let progressTimer: ReturnType<typeof setInterval> | null = null;
    let currentPct = 5;

    const stopProgressTimer = () => {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
    };

    let lastReportedPct = -1;
    const reportProgress = (val: number) => {
      const rounded = Math.round(val);
      if (rounded !== lastReportedPct) {
        lastReportedPct = rounded;
        setAiProgress(rounded);
      }
    };

    const startTime = performance.now();
    try {
      if (!briaWorkerRef.current) {
        briaWorkerRef.current = new BriaRmbgWorkerClient();
      }

      const img = currentImage.imageElement;
      const INPUT_SIZE = 1024;
      const w = img.naturalWidth;
      const h = img.naturalHeight;

      // 1. Prepare 1024x1024 intermediate canvas for RMBG-1.4 neural model
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = INPUT_SIZE;
      tempCanvas.height = INPUT_SIZE;
      const tctx = tempCanvas.getContext('2d');
      if (!tctx) throw new Error('Failed to create intermediate AI canvas context');

      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(img, 0, 0, INPUT_SIZE, INPUT_SIZE);

      const imgData = tctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
      tempCanvas.width = 0;
      tempCanvas.height = 0;

      // 2. Offload to background worker for WebGPU / WASM execution (keeps UI responsive)
      const result = await briaWorkerRef.current.removeBackground({
        imageBuffer: imgData.data.buffer,
        hasWebGPU: !!hasWebGPU,
        onProgress: (pct, stage) => {
          setAiStatus(stage);
          if (pct >= 70) {
            stopProgressTimer();
            currentPct = Math.max(currentPct, 72);
            reportProgress(currentPct);
            progressTimer = setInterval(() => {
              if (currentPct < 93) {
                currentPct += (93.5 - currentPct) * 0.05;
                reportProgress(currentPct);
              }
            }, 200);
          } else {
            currentPct = Math.max(currentPct, pct);
            reportProgress(currentPct);
          }
        },
      });

      stopProgressTimer();
      if (aiRunIdRef.current !== runId) return;

      setAiProgress(96);
      setAiStatus('Compositing 8-bit continuous soft alpha...');

      // 3. Hardware GPU bicubic upsample back to original image resolution (zero artifacts, 2ms execution)
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) return;
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mctx = maskCanvas.getContext('2d');
      if (!mctx) return;

      const lowResMaskCanvas = document.createElement('canvas');
      lowResMaskCanvas.width = INPUT_SIZE;
      lowResMaskCanvas.height = INPUT_SIZE;
      const lctx = lowResMaskCanvas.getContext('2d');
      if (!lctx) return;

      const lowResImgData = lctx.createImageData(INPUT_SIZE, INPUT_SIZE);
      const lData32 = new Uint32Array(lowResImgData.data.buffer);
      const alphaArray = new Uint8Array(result.alphaBuffer);
      const totalPixels = INPUT_SIZE * INPUT_SIZE;

      for (let i = 0; i < totalPixels; i++) {
        lData32[i] = (alphaArray[i] << 24) | 0x00ffffff;
      }
      lctx.putImageData(lowResImgData, 0, 0);

      mctx.clearRect(0, 0, w, h);
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = 'high';
      mctx.drawImage(lowResMaskCanvas, 0, 0, w, h);
      lowResMaskCanvas.width = 0;
      lowResMaskCanvas.height = 0;

      const elapsed = Math.round(performance.now() - startTime);
      pushHistorySnapshotRef.current();
      setAiProgress(100);
      setAiStatus('Complete');
      setAiInferenceTimeMs(result.elapsedMs || elapsed);
      renderCompositedResultRef.current();
      onNotify('AI Cutout Complete', `BRIA RMBG-1.4 isolated subject in ${result.elapsedMs || elapsed}ms with 8-bit soft alpha.`, 'success');
    } catch (err: any) {
      if (aiRunIdRef.current !== runId) return;
      console.error('BRIA RMBG-1.4 AI inference failed:', err);
      const msg = (err && err.message) || 'Model execution failed';
      setAiStatus(`Error: ${msg}`);
      onNotify('AI Error', `${msg}. Please click "Re-run AI" to retry.`, 'error');
    } finally {
      stopProgressTimer();
      if (aiRunIdRef.current === runId) {
        setIsAiProcessing(false);
      }
    }
  }, [
    currentImage,
    hasWebGPU,
    onNotify,
  ]);

  runAiInferenceRef.current = runAiInference;

  /* -------------------------------------------------------------
     INITIALIZE ON IMAGE LOAD OR ENGINE SWITCH
  ------------------------------------------------------------- */
  useEffect(() => {
    if (!currentImage) {
      aiRunIdRef.current += 1;
      if (blobDebounceRef.current) {
        clearTimeout(blobDebounceRef.current);
        blobDebounceRef.current = null;
      }
      lastInitImageIdRef.current = null;
      lastInitEngineModeRef.current = null;
      maskCanvasRef.current = null;
      setResultBlob(null);
      setCustomBackdropImg(null);
      srcDataCacheRef.current = null;
      historyRef.current = [];
      historyIndexRef.current = -1;
      setCanUndo(false);
      setCanRedo(false);
      return;
    }

    if (engineMode === 'ai' && hasWebGPU === null) {
      return;
    }

    const imageKey = currentImage.previewUrl || currentImage.name || 'image';
    const isNewImage = lastInitImageIdRef.current !== imageKey;
    if (!isNewImage && lastInitEngineModeRef.current === engineMode) {
      return;
    }

    aiRunIdRef.current += 1;
    if (blobDebounceRef.current) {
      clearTimeout(blobDebounceRef.current);
      blobDebounceRef.current = null;
    }
    if (isNewImage) {
      srcDataCacheRef.current = null;
      historyRef.current = [];
      historyIndexRef.current = -1;
      setCanUndo(false);
      setCanRedo(false);
      setResultBlob(null);
      setIsSplitView(false);
      setShowOriginal(false);
    }

    lastInitImageIdRef.current = imageKey;
    lastInitEngineModeRef.current = engineMode;

    const img = currentImage.imageElement;
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const mctx = mask.getContext('2d');
    if (mctx) {
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, w, h);
    }
    maskCanvasRef.current = mask;

    // Reset Zoom & Pan to Fit Viewport (deferred so viewport DOM has laid out)
    requestAnimationFrame(() => {
      handleFitToScreen();
    });

    // 220ms scheduled delay allows workspace entry animation (duration-200) to settle at 60fps
    const startTimer = setTimeout(() => {
      if (engineMode === 'fast') {
        runFastPerimeterCleanRef.current(img, mask, tolerance);
      } else {
        runAiInferenceRef.current();
      }
    }, 220);

    return () => clearTimeout(startTimer);
  }, [currentImage, engineMode, hasWebGPU, handleFitToScreen]);

  /* -------------------------------------------------------------
     INTERACTIVE BRUSH ENGINE: CONTINUOUS PATH INTERPOLATION
  ------------------------------------------------------------- */
  const stampBrushAt = (
    x: number,
    y: number,
    size: number,
    hardness: number,
    isErase: boolean
  ) => {
    if (!maskCanvasRef.current) return;
    const mctx = maskCanvasRef.current.getContext('2d');
    if (!mctx) return;

    const r = size / 2;
    mctx.save();
    mctx.globalCompositeOperation = isErase ? 'destination-out' : 'source-over';

    const hFactor = hardness / 100;
    if (hFactor >= 0.95) {
      mctx.beginPath();
      mctx.arc(x, y, r, 0, Math.PI * 2);
      mctx.fillStyle = '#ffffff';
      mctx.fill();
    } else {
      const innerRadius = Math.max(0, r * hFactor);
      const grad = mctx.createRadialGradient(x, y, innerRadius, x, y, r);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      mctx.beginPath();
      mctx.arc(x, y, r, 0, Math.PI * 2);
      mctx.fillStyle = grad;
      mctx.fill();
    }
    mctx.restore();
  };

  const paintInterpolatedStroke = (
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    size: number,
    hardness: number,
    isErase: boolean
  ) => {
    const dx = endX - startX;
    const dy = endY - startY;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(1, size * 0.08); // Ultra-smooth interpolation with zero scalloped bumps
    const numSteps = Math.ceil(dist / step);

    for (let s = 1; s <= numSteps; s++) {
      const t = s / numSteps;
      const x = startX + dx * t;
      const y = startY + dy * t;
      stampBrushAt(x, y, size, hardness, isErase);
    }
  };

  /* -------------------------------------------------------------
     MAGIC WAND: COLOR-SIMILARITY FLOOD FILL
  ------------------------------------------------------------- */
  const runMagicWandAt = (clickX: number, clickY: number) => {
    if (!currentImage || !maskCanvasRef.current) return;
    const img = currentImage.imageElement;
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    const mctx = maskCanvasRef.current.getContext('2d');
    if (!mctx) return;

    // Cache source pixel buffer to avoid redundant 48MB canvas re-draws on every wand click
    let srcData = srcDataCacheRef.current;
    if (!srcData || srcData.length !== w * h * 4) {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = w;
      tempCanvas.height = h;
      const ctx = tempCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      srcData = ctx.getImageData(0, 0, w, h).data;
      tempCanvas.width = 0;
      tempCanvas.height = 0;
      srcDataCacheRef.current = srcData;
    }

    const maskImgData = mctx.getImageData(0, 0, w, h);
    const maskData = maskImgData.data;

    const startIdx = (clickY * w + clickX) * 4;
    const targetR = srcData[startIdx];
    const targetG = srcData[startIdx + 1];
    const targetB = srcData[startIdx + 2];
    const maxDist = (tolerance / 100) * 441.67;
    const maxDistSq = maxDist * maxDist;

    const totalPx = w * h;
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;
    const startPos = clickY * w + clickX;
    queue[tail++] = startPos;
    visited[startPos] = 1;

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos - x) / w;

      maskData[pos * 4 + 3] = 0; // Cut alpha

      const nbrs = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ];

      for (let i = 0; i < 4; i++) {
        const nx = nbrs[i][0];
        const ny = nbrs[i][1];
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const nPos = ny * w + nx;
          if (!visited[nPos]) {
            visited[nPos] = 1;
            const nIdx = nPos * 4;
            const dr = srcData[nIdx] - targetR;
            const dg = srcData[nIdx + 1] - targetG;
            const db = srcData[nIdx + 2] - targetB;
            const distSq = dr * dr + dg * dg + db * db;

            if (distSq <= maxDistSq) {
              queue[tail++] = nPos;
            }
          }
        }
      }
    }

    mctx.putImageData(maskImgData, 0, 0);
    pushHistorySnapshot();
    renderCompositedResult();
    onNotify('Region Erased', 'Magic Wand removed matching background color.', 'info');
  };

  /* -------------------------------------------------------------
     CANVAS & VIEWPORT MOUSE INTERACTION HANDLERS
  ------------------------------------------------------------- */
  const getImageCoordinates = (e: { clientX: number; clientY: number }): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || !currentImage) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    // Prevent accidental dot stamping at (0, 0) when clicking outside canvas bounds
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      return null;
    }
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor((e.clientX - rect.left) * scaleX)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor((e.clientY - rect.top) * scaleY)));
    return { x, y };
  };

  // Native non-passive wheel listener: strictly prevents browser page scrolling while zooming on canvas
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;

      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      const newZoom = Math.min(5.0, Math.max(0.25, +(currentZoom * zoomFactor).toFixed(2)));

      const ix = (cx - currentPan.x) / currentZoom;
      const iy = (cy - currentPan.y) / currentZoom;

      const newPan = {
        x: Math.round(cx - ix * newZoom),
        y: Math.round(cy - iy * newZoom),
      };

      zoomRef.current = newZoom;
      panRef.current = newPan;

      setPan(newPan);
      setZoom(newZoom);
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, [currentImage]);

  const handleViewportMouseDown = (e: React.MouseEvent) => {
    // 1. Hand / Pan tool or Spacebar drag
    if (activeToolMode === 'hand' || isSpacePressedRef.current || e.button === 1) {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }

    // 2. Split Slider divider drag
    if (isSplitView && viewportRef.current && canvasRef.current) {
      const cRect = canvasRef.current.getBoundingClientRect();
      const currentSplitX = cRect.left + (splitPos / 100) * cRect.width;
      if (Math.abs(e.clientX - currentSplitX) < 16) {
        splitDragRef.current = true;
        return;
      }
    }

    // 3. Canvas Painting / Magic Wand
    const coords = getImageCoordinates(e);
    if (!coords) return;

    if (activeToolMode === 'wand') {
      runMagicWandAt(coords.x, coords.y);
    } else if (activeToolMode === 'erase' || activeToolMode === 'restore') {
      isDrawingRef.current = true;
      lastDrawPosRef.current = coords;
      stampBrushAt(coords.x, coords.y, brushSize, brushHardness, activeToolMode === 'erase');
      renderCompositedResult();
    }
  };

  const handleViewportMouseMove = (e: React.MouseEvent) => {

    // Split slider hover detection for tactile cursor style
    let isOver = false;
    if (isSplitView && canvasRef.current) {
      const cRect = canvasRef.current.getBoundingClientRect();
      const currentSplitX = cRect.left + (splitPos / 100) * cRect.width;
      if (Math.abs(e.clientX - currentSplitX) <= 14) {
        isOver = true;
      }
    }
    if (isHoveringDividerRef.current !== isOver) {
      isHoveringDividerRef.current = isOver;
      setIsHoveringDivider(isOver);
    }

    // Pan execution
    if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y,
      });
      return;
    }

    // Split slider drag execution
    if (splitDragRef.current && canvasRef.current) {
      const cRect = canvasRef.current.getBoundingClientRect();
      const relX = Math.min(cRect.width, Math.max(0, e.clientX - cRect.left));
      const newPos = Math.round((relX / cRect.width) * 100);
      setSplitPos(newPos);
      return;
    }

    // Continuous brush stroke interpolation
    if (isDrawingRef.current && lastDrawPosRef.current) {
      const coords = getImageCoordinates(e);
      if (!coords) return;

      paintInterpolatedStroke(
        lastDrawPosRef.current.x,
        lastDrawPosRef.current.y,
        coords.x,
        coords.y,
        brushSize,
        brushHardness,
        activeToolMode === 'erase'
      );
      lastDrawPosRef.current = coords;
      renderCompositedResult();
    }
  };

  const handleViewportMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
    }
    if (splitDragRef.current) {
      splitDragRef.current = false;
    }
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      lastDrawPosRef.current = null;
      pushHistorySnapshotRef.current();
      renderCompositedResultRef.current();
    }
  };

  const handleViewportMouseLeave = () => {
    if (isHoveringDividerRef.current) {
      isHoveringDividerRef.current = false;
      setIsHoveringDivider(false);
    }
    if (isPanning) setIsPanning(false);
    if (splitDragRef.current) splitDragRef.current = false;
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      lastDrawPosRef.current = null;
      pushHistorySnapshotRef.current();
      renderCompositedResultRef.current();
    }
  };

  // Touch event handlers for mobile and tablet support
  const handleViewportTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (isSplitView && viewportRef.current && canvasRef.current) {
        const cRect = canvasRef.current.getBoundingClientRect();
        const currentSplitX = cRect.left + (splitPos / 100) * cRect.width;
        if (Math.abs(touch.clientX - currentSplitX) < 24) {
          splitDragRef.current = true;
          return;
        }
      }

      if (activeToolMode === 'hand') {
        setIsPanning(true);
        panStartRef.current = { x: touch.clientX - pan.x, y: touch.clientY - pan.y };
        return;
      }

      const coords = getImageCoordinates(touch);
      if (!coords) return;
      if (activeToolMode === 'erase' || activeToolMode === 'restore') {
        isDrawingRef.current = true;
        lastDrawPosRef.current = coords;
        stampBrushAt(coords.x, coords.y, brushSize, brushHardness, activeToolMode === 'erase');
        renderCompositedResult();
      }
    }
  };

  const handleViewportTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (isPanning) {
        setPan({
          x: touch.clientX - panStartRef.current.x,
          y: touch.clientY - panStartRef.current.y,
        });
        return;
      }
      if (splitDragRef.current && canvasRef.current) {
        const cRect = canvasRef.current.getBoundingClientRect();
        const relX = Math.min(cRect.width, Math.max(0, touch.clientX - cRect.left));
        const newPos = Math.round((relX / cRect.width) * 100);
        setSplitPos(newPos);
        return;
      }
      if (isDrawingRef.current && lastDrawPosRef.current) {
        const coords = getImageCoordinates(touch);
        if (!coords) return;
        paintInterpolatedStroke(
          lastDrawPosRef.current.x,
          lastDrawPosRef.current.y,
          coords.x,
          coords.y,
          brushSize,
          brushHardness,
          activeToolMode === 'erase'
        );
        lastDrawPosRef.current = coords;
        renderCompositedResult();
      }
    }
  };

  const handleViewportTouchEnd = () => {
    handleViewportMouseUp();
  };

  /* -------------------------------------------------------------
     ZOOM UTILITIES: FIT TO SCREEN & 100%
  ------------------------------------------------------------- */
  const handleZoomStep = (delta: number) => {
    if (!viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const newZoom = Math.min(5.0, Math.max(0.25, +(zoom + delta).toFixed(2)));
    const ix = (cx - pan.x) / zoom;
    const iy = (cy - pan.y) / zoom;
    setPan({
      x: Math.round(cx - ix * newZoom),
      y: Math.round(cy - iy * newZoom),
    });
    setZoom(newZoom);
  };

  const handle100Percent = () => {
    if (!viewportRef.current || !currentImage) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const w = currentImage.width;
    const h = currentImage.height;
    setZoom(1.0);
    setPan({
      x: Math.round((rect.width - w) / 2),
      y: Math.round((rect.height - h) / 2),
    });
  };

  /* -------------------------------------------------------------
     UNDO / REDO ACTIONS
  ------------------------------------------------------------- */
  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0 || !maskCanvasRef.current) return;
    historyIndexRef.current--;
    const prevSnapshot = historyRef.current[historyIndexRef.current];
    const mctx = maskCanvasRef.current.getContext('2d');
    if (mctx && prevSnapshot) {
      mctx.putImageData(prevSnapshot, 0, 0);
      renderCompositedResult();
      setCanUndo(historyIndexRef.current > 0);
      setCanRedo(true);
      onNotify('Undo', 'Reverted last edit.', 'info');
    }
  }, [renderCompositedResult, onNotify]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1 || !maskCanvasRef.current) return;
    historyIndexRef.current++;
    const nextSnapshot = historyRef.current[historyIndexRef.current];
    const mctx = maskCanvasRef.current.getContext('2d');
    if (mctx && nextSnapshot) {
      mctx.putImageData(nextSnapshot, 0, 0);
      renderCompositedResult();
      setCanUndo(true);
      setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
      onNotify('Redo', 'Restored edit.', 'info');
    }
  }, [renderCompositedResult, onNotify]);

  /* -------------------------------------------------------------
     CUSTOM BACKDROP IMAGE UPLOAD
  ------------------------------------------------------------- */
  const handleCustomBackdropSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const img = await CanvasEngine.loadImage(file);
      setCustomBackdropImg(img);
      setBgMode('custom-image');
      onNotify('Backdrop Loaded', `Applied "${file.name}" as backdrop.`, 'success');
    } catch {
      onNotify('Backdrop Error', 'Could not load custom backdrop image.', 'error');
    }
  };

  /* -------------------------------------------------------------
     KEYBOARD NAVIGATION & SHORTCUTS
  ------------------------------------------------------------- */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;

      // Undo: Ctrl+Z / Cmd+Z
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Redo: Ctrl+Y or Ctrl+Shift+Z
      if (
        ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z'))
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Spacebar temporary hand pan mode (prevent page scroll down!)
      if (e.code === 'Space' && !isSpacePressedRef.current) {
        e.preventDefault();
        isSpacePressedRef.current = true;
        setPrevToolBeforeHand(activeToolModeRef.current);
        setActiveToolMode('hand');
        return;
      }

      // Tool switches
      if (e.key === 'e' || e.key === 'E') {
        setActiveToolMode('erase');
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        setActiveToolMode('restore');
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        setActiveToolMode('wand');
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setActiveToolMode('hand');
        return;
      }

      // Brush size adjustments: [ to decrease, ] to increase
      if (e.key === '[') {
        setBrushSize((s) => Math.max(5, s - 6));
        return;
      }
      if (e.key === ']') {
        setBrushSize((s) => Math.min(120, s + 6));
        return;
      }

      // Zoom reset: 0 = Fit, 1 = 100%
      if (e.key === '0') {
        handleFitToScreen();
        return;
      }
      if (e.key === '1') {
        handle100Percent();
        return;
      }

      // Download shortcut: D
      if (e.key === 'd' || e.key === 'D') {
        if (resultBlob) {
          e.preventDefault();
          handleDownload();
          return;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpacePressedRef.current = false;
        setActiveToolMode(prevToolBeforeHandRef.current);
      }
    };

    const onBlur = () => {
      if (isSpacePressedRef.current) {
        isSpacePressedRef.current = false;
        setActiveToolMode(prevToolBeforeHandRef.current);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleUndo, handleRedo, handleFitToScreen, resultBlob]);

  // Native hardware SVG cursor for Erase/Restore (zero DOM repaint trails on Windows/Chrome)
  const brushCursorCss = useMemo(() => {
    if (isPanning) return 'grabbing';
    if (isHoveringDivider) return 'col-resize';
    if (activeToolMode === 'hand') return 'grab';
    if (activeToolMode === 'wand') return 'crosshair';
    if (activeToolMode !== 'erase' && activeToolMode !== 'restore') return 'default';

    const size = Math.min(128, Math.max(12, Math.round(brushSize * zoom)));
    const half = Math.floor(size / 2);
    const radius = Math.max(2, half - 1.5);
    const stroke = activeToolMode === 'erase' ? '%23ef4444' : '%233b82f6';
    const fill = activeToolMode === 'erase' ? 'rgba(239,68,68,0.14)' : 'rgba(59,130,246,0.14)';
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'><circle cx='${size / 2}' cy='${size / 2}' r='${radius}' fill='${fill}' stroke='${stroke}' stroke-width='1.5'/></svg>`;
    return `url("data:image/svg+xml,${svg}") ${half} ${half}, crosshair`;
  }, [isPanning, isHoveringDivider, activeToolMode, brushSize, zoom]);

  // Download, Copy & Share Handlers (with editable filename)
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentImage) {
      setCustomFilename(currentImage.name.replace(/\.[^/.]+$/, ''));
    } else {
      setCustomFilename('');
    }
  }, [currentImage]);

  const getSuggestedFilename = useCallback(() => {
    const ext = exportFormat === 'image/jpeg' ? 'jpg' : exportFormat === 'image/webp' ? 'webp' : 'png';
    if (!currentImage) return `cutout.${ext}`;
    const fallbackBase = currentImage.name.replace(/\.[^/.]+$/, '');
    const rawCustom = customFilename.trim();
    const cleanBase = (rawCustom || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
    return rawCustom && rawCustom !== fallbackBase ? `${cleanBase}.${ext}` : `${cleanBase}-cutout.${ext}`;
  }, [currentImage, customFilename, exportFormat]);

  const handleBackdropUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !file.type.startsWith('image/')) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        setCustomBackdropImg(img);
        setBgMode('custom-image');
        onNotify('Backdrop Applied', 'Custom background photo loaded.', 'success');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        onNotify('Backdrop Error', 'Could not load selected background image.', 'error');
      };
      img.src = url;
    },
    [onNotify]
  );

  const handleDownload = useCallback(() => {
    if (!resultBlob || !currentImage) return;
    const outName = getSuggestedFilename();
    triggerFileDownload(resultBlob, outName);
    onNotify('Download Started', `Saved "${outName}".`, 'success');
  }, [resultBlob, currentImage, getSuggestedFilename, onNotify]);

  const handleCopy = useCallback(async () => {
    if (!resultBlob) return;
    const ok = await copyImageToClipboard(resultBlob);
    if (ok.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify('Copy Failed', ok.error || 'Clipboard access was blocked by browser permissions.', 'error');
    }
  }, [resultBlob, onNotify]);

  const handleShare = useCallback(async () => {
    if (!resultBlob || !currentImage) return;
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename: getSuggestedFilename(),
      title: 'Background Cutout',
      text: 'Background removed with FileWala BG Studio.',
    });
    if (shared.shared) {
      onNotify('Shared', 'Cutout shared successfully.', 'success');
    }
  }, [resultBlob, currentImage, getSuggestedFilename, onNotify]);

  if (!currentImage) {
    return (
      <ImageDropzoneShell
        title="Background Remover"
        srSubtitle="Remove image backgrounds cleanly in-browser with WebGPU AI, brush refinement, and transparent PNG export."
        ariaLabel="Upload image to remove background"
        accept="image/*"
        isDark={isDark}
        isBusy={isImageLoading}
        busyFilename={isImageLoading ? 'Reading image file...' : null}
        onFilesSelected={(files) => {
          if (files.length > 0) loadFile(files[0]);
        }}
      >
        <ImageToolGuideSection toolId="bg-remover" />
      </ImageDropzoneShell>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-16 lg:pb-0">
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            loadFile(e.target.files[0]);
          }
        }}
      />

      <WorkbenchHeader
        title="Background Remover"
        onReset={resetImage}
        onReplace={() => replaceInputRef.current?.click()}
        replaceLabel="Change image"
      />

      <ImageWorkbenchFrame
        isDark={isDark}
        thumbnailSrc={currentImage.previewUrl}
        filename={customFilename}
        onFilenameChange={setCustomFilename}
        metaText={
          <>
            <span>{currentImage.width} × {currentImage.height} px</span>
            <span>·</span>
            <span className="font-semibold">{engineMode === 'ai' ? (hasWebGPU ? 'WebGPU AI' : 'WASM AI') : 'Chroma'}</span>
          </>
        }
        headerAction={
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isAiProcessing}
              onClick={runAiInference}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-750 border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3 text-red-500" />
              <span>Re-run AI</span>
            </button>
          </div>
        }
        canvasClassName="!block select-none touch-none overscroll-none"
        canvasContent={
          <div
            ref={viewportRef}
            onMouseDown={handleViewportMouseDown}
            onMouseMove={handleViewportMouseMove}
            onMouseUp={handleViewportMouseUp}
            onMouseLeave={handleViewportMouseLeave}
            onTouchStart={handleViewportTouchStart}
            onTouchMove={handleViewportTouchMove}
            onTouchEnd={handleViewportTouchEnd}
            onTouchCancel={handleViewportTouchEnd}
            className="relative w-full h-full overflow-hidden select-none touch-none overscroll-none"
            style={{
              cursor: brushCursorCss,
            }}
          >
            {/* Floating Brush & Tool Controls inside Canvas Top */}
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1 px-1.5 py-1 rounded-xl bg-zinc-900/85 text-zinc-100 backdrop-blur-md border border-white/10 shadow-md text-[11px]"
            >
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className="p-1.5 sm:p-1 rounded hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={handleRedo}
                className="p-1.5 sm:p-1 rounded hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              </button>
              <div className="h-3.5 w-[1px] bg-white/15 mx-0.5" />
              {(
                [
                  { id: 'erase', label: 'Erase', icon: Eraser },
                  { id: 'restore', label: 'Restore', icon: Paintbrush },
                  { id: 'wand', label: 'Wand', icon: Wand2 },
                  { id: 'hand', label: 'Pan', icon: Hand },
                ] as const
              ).map((tool) => {
                const Icon = tool.icon;
                const active = activeToolMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveToolMode(tool.id)}
                    className={`inline-flex items-center gap-1 p-1.5 sm:px-1.5 sm:py-0.5 rounded font-medium transition-colors cursor-pointer ${
                      active ? 'bg-[#C84B31] text-white font-semibold' : 'text-zinc-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    <span className="hidden sm:inline">{tool.label}</span>
                  </button>
                );
              })}
            </div>

            {isAiProcessing && (
              <HumanLoadingOverlay
                title="Loading"
                stage={aiStatus}
                percent={aiProgress}
                accentColor="blue"
              />
            )}

            {/* Canvas Transform Wrapper */}
            <div
              className="absolute origin-top-left"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
            >
              <div
                className="relative shadow-2xl rounded-sm overflow-hidden"
                style={{
                  backgroundImage: isDark
                    ? 'linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)'
                    : 'linear-gradient(45deg, #e4e4e7 25%, transparent 25%), linear-gradient(-45deg, #e4e4e7 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e4e4e7 75%), linear-gradient(-45deg, transparent 75%, #e4e4e7 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                  backgroundColor: isDark ? '#18181b' : '#ffffff',
                }}
              >
                <canvas
                  ref={canvasRef}
                  data-free-canvas="true"
                  className={`block pointer-events-none ${showOriginal ? 'opacity-0' : ''}`}
                />
                {showOriginal && (
                  <img
                    src={currentImage.previewUrl}
                    alt="Original"
                    className="absolute inset-0 w-full h-full object-contain block pointer-events-none"
                  />
                )}
              </div>
            </div>

            {/* Viewport Floating Fit & Zoom Controls */}
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              className="absolute bottom-2.5 right-2.5 flex items-center gap-1 z-20"
            >
              <span className="px-1.5 py-0.5 rounded bg-zinc-900/75 text-zinc-200 text-[10px] font-mono backdrop-blur-md">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={handleFitToScreen}
                className="px-1.5 py-0.5 rounded bg-zinc-900/80 hover:bg-zinc-900 text-white text-[10px] font-mono border border-zinc-700 backdrop-blur-md transition-colors cursor-pointer"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={handle100Percent}
                className="px-1.5 py-0.5 rounded bg-zinc-900/80 hover:bg-zinc-900 text-white text-[10px] font-mono border border-zinc-700 backdrop-blur-md transition-colors cursor-pointer"
              >
                1:1
              </button>
            </div>
          </div>
        }
        footerLeft={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsSplitView((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                isSplitView
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                showOriginal
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Original</span>
            </button>
          </div>
        }
        onCopy={handleCopy}
        isCopied={isCopied}
        copyDisabled={!resultBlob}
        onShare={handleShare}
        shareDisabled={!resultBlob}
        rightSummaryCard={
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">Cutout</span>
                <span className="text-zinc-400">→</span>
                <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  {resultBlob ? formatBytes(resultBlob.size) : '...'}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                {exportFormat === 'image/jpeg' ? 'JPG' : exportFormat === 'image/webp' ? 'WEBP' : 'PNG'} · {bgMode.replace('-', ' ')}
              </span>
            </div>
            <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
              Hold Space (Pan) · [ / ] (Size) · Ctrl+Z (Undo)
            </div>
          </>
        }
        hideMobileExportTab
        mobilePanels={[
          {
            id: 'cutout',
            label: 'Cutout',
            content: (
              <div className="space-y-2 py-0.5">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    disabled={isAiProcessing}
                    onClick={() => setEngineMode('ai')}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                      engineMode === 'ai'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    AI Cutout
                  </button>
                  <button
                    type="button"
                    disabled={isAiProcessing}
                    onClick={() => setEngineMode('fast')}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                      engineMode === 'fast'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    Fast Chroma
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'transparent', label: 'Clear' },
                      { id: 'white', label: 'White' },
                      { id: 'passport-blue', label: 'Blue' },
                      { id: 'blur', label: 'Bokeh' },
                      { id: 'gradient-warm', label: 'Warm' },
                      { id: 'custom-color', label: 'Color' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBgMode(m.id)}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                        bgMode === m.id
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => backdropInputRef.current?.click()}
                    className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                      bgMode === 'custom-image'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Photo
                  </button>
                  {bgMode !== 'transparent' && (
                    <button
                      type="button"
                      onClick={() => setDropShadow((v) => !v)}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                        dropShadow
                          ? 'bg-[#C84B31] text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      Shadow
                    </button>
                  )}
                </div>
                {bgMode === 'custom-color' && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      {['#ffffff', '#000000', '#1d4ed8', '#dc2626', '#16a34a', '#f59e0b'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setCustomBgColor(hex)}
                          aria-label={`Select background color ${hex}`}
                          className={`w-6 h-6 rounded-full border cursor-pointer ${
                            customBgColor.toLowerCase() === hex
                              ? 'ring-2 ring-[#C84B31] border-white'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <SafeColorInput
                      value={customBgColor}
                      onChange={setCustomBgColor}
                      className="w-8 h-7 rounded cursor-pointer border border-zinc-200 dark:border-zinc-700"
                    />
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'brush',
            label: 'Brush',
            content: (
              <div className="space-y-1.5">
                <Slider
                  label="Brush Size"
                  min={5}
                  max={120}
                  step={1}
                  value={brushSize}
                  onChange={setBrushSize}
                  unit="px"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Slider
                    label="Softness"
                    min={0}
                    max={10}
                    step={1}
                    value={feather}
                    onChange={setFeather}
                    unit="px"
                  />
                  <Slider
                    label="Edge Shift"
                    min={-5}
                    max={5}
                    step={1}
                    value={shiftEdge}
                    onChange={setShiftEdge}
                    unit="px"
                  />
                </div>
                {activeToolMode === 'wand' && (
                  <Slider
                    label="Wand Tolerance"
                    min={5}
                    max={75}
                    step={1}
                    value={tolerance}
                    onChange={setTolerance}
                    unit="%"
                  />
                )}
              </div>
            ),
          },
          {
            id: 'format',
            label: 'Format',
            content: (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'image/png', label: 'PNG' },
                      { id: 'image/webp', label: 'WEBP' },
                      { id: 'image/jpeg', label: 'JPG' },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setExportFormat(fmt.id)}
                      className={`py-2 rounded-md text-xs font-semibold cursor-pointer ${
                        exportFormat === fmt.id
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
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
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                disabled={isAiProcessing}
                onClick={() => setEngineMode('ai')}
                className={`py-1 px-2 rounded-md text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                  engineMode === 'ai'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                AI Cutout
              </button>
              <button
                type="button"
                disabled={isAiProcessing}
                onClick={() => setEngineMode('fast')}
                className={`py-1 px-2 rounded-md text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                  engineMode === 'fast'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Fast Chroma
              </button>
            </div>

            <div className="space-y-1">
              <Slider
                label="Brush Size"
                min={5}
                max={120}
                step={1}
                value={brushSize}
                onChange={setBrushSize}
                unit="px"
              />
              <div className="grid grid-cols-2 gap-2">
                <Slider
                  label="Softness"
                  min={0}
                  max={10}
                  step={1}
                  value={feather}
                  onChange={setFeather}
                  unit="px"
                />
                <Slider
                  label="Edge Shift"
                  min={-5}
                  max={5}
                  step={1}
                  value={shiftEdge}
                  onChange={setShiftEdge}
                  unit="px"
                />
              </div>
              {activeToolMode === 'wand' && (
                <Slider
                  label="Wand Tolerance"
                  min={5}
                  max={75}
                  step={1}
                  value={tolerance}
                  onChange={setTolerance}
                  unit="%"
                />
              )}
            </div>

            <div className="space-y-1 pt-1 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Background Fill
                </span>
                {bgMode !== 'transparent' && (
                  <button
                    type="button"
                    onClick={() => setDropShadow((v) => !v)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                      dropShadow
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    Shadow {dropShadow ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
              <input
                ref={backdropInputRef}
                type="file"
                accept="image/*"
                onChange={handleBackdropUpload}
                className="hidden"
              />
              <div className="grid grid-cols-4 gap-1 text-[10px]">
                {(
                  [
                    { id: 'transparent', label: 'Clear' },
                    { id: 'white', label: 'White' },
                    { id: 'passport-blue', label: 'Blue' },
                    { id: 'blur', label: 'Bokeh' },
                    { id: 'gradient-warm', label: 'Warm' },
                  ] as const
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setBgMode(bg.id)}
                    className={`py-1 px-1 rounded-md font-semibold text-center transition-colors cursor-pointer truncate ${
                      bgMode === bg.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => backdropInputRef.current?.click()}
                  className={`py-1 px-1 rounded-md font-semibold text-center transition-colors cursor-pointer truncate ${
                    bgMode === 'custom-image'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  Photo
                </button>
                <label className="col-span-2 flex items-center justify-center gap-1 py-1 px-1 rounded-md bg-zinc-100 dark:bg-zinc-800 cursor-pointer">
                  <SafeColorInput
                    aria-label="Custom background color"
                    value={customBgColor}
                    onChange={(next) => {
                      setCustomBgColor(next);
                      setBgMode('custom-color');
                    }}
                    className="w-3.5 h-3.5 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="text-[10px] font-mono text-zinc-600 dark:text-zinc-300">Pick</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800">
              <span className={`text-[11px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Export
              </span>
              <div className="inline-flex rounded-lg bg-zinc-100 dark:bg-zinc-900 p-0.5 border border-zinc-200 dark:border-zinc-800">
                {(
                  [
                    { id: 'image/png', label: 'PNG' },
                    { id: 'image/jpeg', label: 'JPG' },
                    { id: 'image/webp', label: 'WEBP' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                      exportFormat === fmt.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {fmt.label}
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
              disabled={!resultBlob}
              onClick={handleDownload}
              className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>
                Download Cutout ({resultBlob ? formatBytes(resultBlob.size) : 'PNG'})
              </span>
            </button>

            <SendToToolBar
              currentToolId="bg-remover"
              disabled={!resultBlob}
              getFiles={() => {
                if (!resultBlob || !currentImage) return null;
                return [
                  new File([resultBlob], getSuggestedFilename(), {
                    type: resultBlob.type || 'image/png',
                  }),
                ];
              }}
            />
          </>
        }
      />

      <MobileStickyBar
        onDownload={handleDownload}
        disabled={!resultBlob}
        statsLabel={
          resultBlob
            ? `${exportFormat === 'image/jpeg' ? 'JPG' : exportFormat === 'image/webp' ? 'WEBP' : 'PNG'} · ${formatBytes(resultBlob.size)}`
            : 'Ready'
        }
        statsSubLabel={bgMode.replace('-', ' ')}
        downloadLabel="Download Cutout"
      />

      <ImageToolGuideSection toolId="bg-remover" />
    </div>
  );
};

