'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  Download,
  RotateCcw,
  Sliders,
  Eye,
  Zap,
  ZoomIn,
  ZoomOut,
  Columns,
  Wand2,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { ComparisonSlider } from '../../ui/ComparisonSlider';
import { HumanLoadingOverlay } from '../../ui/HumanLoadingOverlay';
import { useTheme } from '../../../core/themeContext';
import { useImageUpload } from '../../../hooks/useImageUpload';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { triggerFileDownload, formatBytes } from '../../../utils/memory';
import { copyImageToClipboard, shareFileOrBlob } from '../../../utils/clipboardAndShare';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { SendToToolBar } from '../common/SendToToolBar';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import {
  FaceEnhancerEngine,
  FaceEnhanceSettings,
  DEFAULT_ENHANCE_SETTINGS,
  FACE_ENHANCER_PRESETS,
  FacePreset,
} from '../../../core/engine/FaceEnhancerEngine';
import { FaceEnhanceWorkerClient } from '../../../core/engine/FaceEnhanceWorkerClient';
import { NeuralFaceEnhancer, AI_MODEL_CONFIGS, NeuralModelKey } from '../../../core/engine/NeuralFaceEnhancer';

const PHOTO_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif';

interface FaceEnhancerToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFiles?: File[] | null;
}

type OutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';
type ViewMode = 'split' | 'side-by-side' | 'enhanced-only';

export const FaceEnhancerTool: React.FC<FaceEnhancerToolProps> = ({ onNotify, initialFiles }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { currentImage, isLoading: isImageLoading, loadFile, reset: resetImage } = useImageUpload();

  // Hardware acceleration status
  const [hasWebGPU, setHasWebGPU] = useState<boolean | null>(null);

  // Engine Mode
  const [activeEngineMode, setActiveEngineMode] = useState<'neural' | 'sliders'>('neural');
  const [aiPipelineMode, setAiPipelineMode] = useState<'face-only' | 'studio-ultra'>('face-only');
  const [lowLightBoost, setLowLightBoost] = useState<boolean>(false);
  const [neuralModelKey, setNeuralModelKey] = useState<NeuralModelKey>('gfpgan-v14');
  const [neuralBlendStrength, setNeuralBlendStrength] = useState<number>(78);
  const abortControllerRef = useRef<AbortController | null>(null);
  const enhanceRunIdRef = useRef<number>(0);
  // Settings & Presets
  const [settings, setSettings] = useState<FaceEnhanceSettings>(DEFAULT_ENHANCE_SETTINGS);
  const [activePresetId, setActivePresetId] = useState<string>('original');
  const [upscaleFactor, setUpscaleFactor] = useState<1 | 2 | 4>(1);
  const [showAdvancedSliders, setShowAdvancedSliders] = useState<boolean>(false);

  // Export settings
  const [exportFormat, setExportFormat] = useState<OutputFormat>('image/jpeg');
  const [exportQuality, setExportQuality] = useState<number>(92); // 70 to 100

  // View state
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [hasEnhancedOutput, setHasEnhancedOutput] = useState<boolean>(false);
  const [isHoldingOriginal, setIsHoldingOriginal] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  // Processing & Worker state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStage, setProgressStage] = useState<string>('');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [enhancedDimensions, setEnhancedDimensions] = useState<{ width: number; height: number } | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const workerClientRef = useRef<FaceEnhanceWorkerClient | null>(null);

  useEffect(() => {
    if (currentImage) {
      const rawName = currentImage.file?.name || currentImage.name || 'enhanced_portrait';
      setCustomFilename(rawName.replace(/\.[^/.]+$/, ''));
    } else {
      setCustomFilename('');
    }
  }, [currentImage]);
  const debounceTimerRef = useRef<any>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const isInitialLoadRef = useRef<boolean>(true);
  const neuralRestoredCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastProcessedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedInitialFilesRef = useRef<File[] | null>(null);
  const [hasNeuralRestoration, setHasNeuralRestoration] = useState<boolean>(false);

  // Check WebGPU availability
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

  // Initialize Worker client on mount with idle pre-loading
  useEffect(() => {
    workerClientRef.current = new FaceEnhanceWorkerClient();
    NeuralFaceEnhancer.preload();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (workerClientRef.current) {
        workerClientRef.current.terminate();
        workerClientRef.current = null;
      }
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      if (neuralRestoredCanvasRef.current) {
        neuralRestoredCanvasRef.current.width = 0;
        neuralRestoredCanvasRef.current.height = 0;
        neuralRestoredCanvasRef.current = null;
      }
      if (lastProcessedCanvasRef.current) {
        lastProcessedCanvasRef.current.width = 0;
        lastProcessedCanvasRef.current.height = 0;
        lastProcessedCanvasRef.current = null;
      }
      NeuralFaceEnhancer.terminateWorker();
    };
  }, []);

  // Global Keyboard Shortcuts for Zoom: '=' / '+' to Zoom In, '-' / '_' to Zoom Out, '0' / '/' to Reset
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd' || e.code === 'Equal') {
        e.preventDefault();
        setZoomLevel((prev) => Math.min(3, +(prev + 0.25).toFixed(2)));
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' || e.code === 'Minus') {
        e.preventDefault();
        setZoomLevel((prev) => Math.max(1, +(prev - 0.25).toFixed(2)));
      } else if (e.key === '0' || e.key === '/' || e.code === 'Slash' || e.code === 'Numpad0') {
        e.preventDefault();
        setZoomLevel(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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
              onNotify('Image Pasted', 'Loaded photo from clipboard', 'info');
              return;
            }
          }
        }
      }
      const files = e.clipboardData?.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        e.preventDefault();
        loadFile(files[0]);
        onNotify('Image Pasted', 'Loaded photo from clipboard', 'info');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile, onNotify]);

  // When a new image is loaded or cleared, abort stale runs and free previous canvases
  useEffect(() => {
    enhanceRunIdRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (neuralRestoredCanvasRef.current) {
      neuralRestoredCanvasRef.current.width = 0;
      neuralRestoredCanvasRef.current.height = 0;
      neuralRestoredCanvasRef.current = null;
    }
    if (lastProcessedCanvasRef.current) {
      lastProcessedCanvasRef.current.width = 0;
      lastProcessedCanvasRef.current.height = 0;
      lastProcessedCanvasRef.current = null;
    }
    setHasNeuralRestoration(false);

    if (!currentImage) {
      setPreviewSrc(null);
      setOriginalSrc(null);
      setProcessedBlob(null);
      setEnhancedDimensions(null);
      setHasEnhancedOutput(false);
      isInitialLoadRef.current = true;
      return;
    }

    isInitialLoadRef.current = false;
    const img = currentImage.imageElement;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    // Show clean original image without auto-tuning or split slider until user runs AI Restore or adjusts sliders
    setOriginalSrc(currentImage.previewUrl);
    setPreviewSrc(currentImage.previewUrl);
    setProcessedBlob(currentImage.file);
    setEnhancedDimensions({ width: w, height: h });
    setUpscaleFactor(1);
    setHasEnhancedOutput(false);
    setActivePresetId('original');
    setSettings(DEFAULT_ENHANCE_SETTINGS);
  }, [currentImage]);

  // Execute Face Enhancement pipeline (Always preserves neural face restoration if active)
  const runEnhancement = useCallback(
    async (
      targetSettings: FaceEnhanceSettings,
      targetUpscale: 1 | 2 | 4,
      overrideSourceCanvas?: HTMLCanvasElement | null
    ) => {
      if (!currentImage) return;
      const runId = ++enhanceRunIdRef.current;

      setIsProcessing(true);
      setProgressPercent(5);
      setProgressStage('Preparing canvas...');

      try {
        const baseCanvas = overrideSourceCanvas !== undefined
          ? overrideSourceCanvas
          : neuralRestoredCanvasRef.current;

        const img = currentImage.imageElement;
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;

        const isMobile =
          typeof navigator !== 'undefined' &&
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
        const maxWorkingDim = isMobile ? 1600 : 2560;

        let sourceW: number;
        let sourceH: number;
        let effectiveScale = targetUpscale;

        const canvas = document.createElement('canvas');

        if (baseCanvas) {
          const baseScale = Math.max(1, Math.round(baseCanvas.width / origW));
          if (targetUpscale > baseScale) {
            effectiveScale = Math.round(targetUpscale / baseScale) as 1 | 2 | 4;
            sourceW = baseCanvas.width;
            sourceH = baseCanvas.height;
            canvas.width = sourceW;
            canvas.height = sourceH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) throw new Error('Could not create canvas context');
            ctx.drawImage(baseCanvas, 0, 0);
          } else if (targetUpscale === baseScale) {
            effectiveScale = 1;
            sourceW = baseCanvas.width;
            sourceH = baseCanvas.height;
            canvas.width = sourceW;
            canvas.height = sourceH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) throw new Error('Could not create canvas context');
            ctx.drawImage(baseCanvas, 0, 0);
          } else {
            effectiveScale = 1;
            sourceW = origW * targetUpscale;
            sourceH = origH * targetUpscale;
            canvas.width = sourceW;
            canvas.height = sourceH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) throw new Error('Could not create canvas context');
            ctx.drawImage(baseCanvas, 0, 0, sourceW, sourceH);
          }
        } else {
          sourceW = origW;
          sourceH = origH;
          if (origW > maxWorkingDim || origH > maxWorkingDim) {
            const ratio = maxWorkingDim / Math.max(origW, origH);
            sourceW = Math.round(origW * ratio);
            sourceH = Math.round(origH * ratio);
          }

          // Mobile guard: prevent super-resolution memory blowups on camera images
          const maxAllowedUpscaledPixels = isMobile ? 2400 * 2400 : 4096 * 4096;
          if (sourceW * effectiveScale * (sourceH * effectiveScale) > maxAllowedUpscaledPixels) {
            effectiveScale = 1;
          }

          canvas.width = sourceW;
          canvas.height = sourceH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('Could not create canvas context');
          ctx.drawImage(img, 0, 0, sourceW, sourceH);
        }

        const sourceImageData = canvas.getContext('2d')!.getImageData(0, 0, sourceW, sourceH);

        // When neural face is active, clamp deblur to max 25 so it doesn't over-deconvolve an already crisp AI face
        const sanitizedSettings = baseCanvas
          ? { ...targetSettings, deblur: Math.min(25, targetSettings.deblur) }
          : targetSettings;

        let finalImageData: ImageData;

        const runMainThreadFallback = (srcCanvas: HTMLCanvasElement): ImageData => {
          setProgressStage('Processing on main thread...');
          const enhancedCanvas = FaceEnhancerEngine.processImage(srcCanvas, sanitizedSettings);
          let outW = enhancedCanvas.width;
          let outH = enhancedCanvas.height;
          if (effectiveScale > 1) {
            const upCanvas = document.createElement('canvas');
            upCanvas.width = outW * effectiveScale;
            upCanvas.height = outH * effectiveScale;
            const uctx = upCanvas.getContext('2d');
            if (uctx) {
              uctx.imageSmoothingEnabled = true;
              uctx.imageSmoothingQuality = 'high';
              uctx.drawImage(enhancedCanvas, 0, 0, upCanvas.width, upCanvas.height);
              outW = upCanvas.width;
              outH = upCanvas.height;
              const data = uctx.getImageData(0, 0, outW, outH);
              upCanvas.width = 0;
              upCanvas.height = 0;
              enhancedCanvas.width = 0;
              enhancedCanvas.height = 0;
              return data;
            }
            upCanvas.width = 0;
            upCanvas.height = 0;
          }
          const ectx = enhancedCanvas.getContext('2d');
          const data = ectx!.getImageData(0, 0, outW, outH);
          enhancedCanvas.width = 0;
          enhancedCanvas.height = 0;
          return data;
        };

        // If worker is available, run off-main-thread; otherwise fall back to main thread
        if (workerClientRef.current?.isAvailable()) {
          try {
            finalImageData = await workerClientRef.current.process(
              sourceImageData,
              sanitizedSettings,
              effectiveScale,
              (pct, stage) => {
                if (enhanceRunIdRef.current === runId) {
                  setProgressPercent(pct);
                  setProgressStage(stage);
                }
              }
            );
          } catch {
            finalImageData = runMainThreadFallback(canvas);
          }
        } else {
          finalImageData = runMainThreadFallback(canvas);
        }

        canvas.width = 0;
        canvas.height = 0;

        if (enhanceRunIdRef.current !== runId) return;

        // Render final result to canvas
        const outputCanvas = document.createElement('canvas');
        outputCanvas.width = finalImageData.width;
        outputCanvas.height = finalImageData.height;
        const outCtx = outputCanvas.getContext('2d');
        if (outCtx) {
          outCtx.putImageData(finalImageData, 0, 0);
        }

        if (
          lastProcessedCanvasRef.current &&
          lastProcessedCanvasRef.current !== neuralRestoredCanvasRef.current
        ) {
          lastProcessedCanvasRef.current.width = 0;
          lastProcessedCanvasRef.current.height = 0;
        }
        lastProcessedCanvasRef.current = outputCanvas;
        setEnhancedDimensions({ width: finalImageData.width, height: finalImageData.height });

        // Convert to Blob
        outputCanvas.toBlob(
          (blob) => {
            if (enhanceRunIdRef.current !== runId) return;
            if (blob) {
              if (activeBlobUrlRef.current) {
                URL.revokeObjectURL(activeBlobUrlRef.current);
              }
              const url = URL.createObjectURL(blob);
              activeBlobUrlRef.current = url;
              setPreviewSrc(url);
              setProcessedBlob(blob);
              setHasEnhancedOutput(true);
            } else {
              onNotify('Export Error', 'Could not encode enhanced image.', 'error');
            }
            setIsProcessing(false);
          },
          exportFormat,
          exportQuality / 100
        );
      } catch (err: any) {
        if (enhanceRunIdRef.current !== runId) return;
        console.error('Enhancement pipeline error:', err);
        setIsProcessing(false);
        onNotify('Enhancement Error', err?.message || 'Failed to enhance image.', 'error');
      }
    },
    [currentImage, exportFormat, exportQuality, onNotify]
  );

  // Instant re-encode when changing format or quality without re-running heavy filters
  const reencodeExportBlob = useCallback(
    (targetFormat: OutputFormat, targetQuality: number) => {
      const existingCanvas = lastProcessedCanvasRef.current;
      let tempCanvas: HTMLCanvasElement | null = null;
      let targetCanvas = existingCanvas;

      if (!targetCanvas && currentImage?.imageElement) {
        const img = currentImage.imageElement;
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        tempCanvas = document.createElement('canvas');
        tempCanvas.width = w;
        tempCanvas.height = h;
        const tctx = tempCanvas.getContext('2d');
        if (tctx) {
          if (targetFormat === 'image/jpeg') {
            tctx.fillStyle = '#ffffff';
            tctx.fillRect(0, 0, w, h);
          }
          tctx.drawImage(img, 0, 0, w, h);
        }
        targetCanvas = tempCanvas;
      }

      if (!targetCanvas) return;
      targetCanvas.toBlob(
        (blob) => {
          if (tempCanvas) {
            tempCanvas.width = 0;
            tempCanvas.height = 0;
          }
          if (blob) {
            if (activeBlobUrlRef.current) {
              URL.revokeObjectURL(activeBlobUrlRef.current);
            }
            const url = URL.createObjectURL(blob);
            activeBlobUrlRef.current = url;
            setPreviewSrc(url);
            setProcessedBlob(blob);
          }
        },
        targetFormat,
        targetQuality / 100
      );
    },
    [currentImage]
  );

  const handleCancelNeuralRestoration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // Studio-Grade Deep Neural Face Restoration
  const runNeuralRestoration = useCallback(async () => {
    if (!currentImage) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setProgressPercent(5);
    setProgressStage(
      aiPipelineMode === 'studio-ultra'
        ? 'Initializing Studio Ultra (Real-ESRGAN + GFPGAN)...'
        : 'Initializing Multi-Face AI Engine...'
    );

    let progressTimer: ReturnType<typeof setInterval> | null = null;
    let currentPct = 5;

    const stopProgressTimer = () => {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
    };

    try {
      const img = currentImage.imageElement;
      let lastReportedPct = -1;
      const reportProgress = (val: number) => {
        const rounded = Math.round(val);
        if (rounded !== lastReportedPct) {
          lastReportedPct = rounded;
          setProgressPercent(rounded);
        }
      };

      const onProgress = (pct: number, stage: string) => {
        setProgressStage(stage);
        currentPct = Math.max(currentPct, pct);
        reportProgress(currentPct);
        if (aiPipelineMode === 'face-only' && pct >= 70 && !progressTimer) {
          progressTimer = setInterval(() => {
            if (currentPct < 96) {
              currentPct += (96.5 - currentPct) * 0.04;
              reportProgress(currentPct);
            }
          }, 250);
        }
      };

      const restoredCanvas =
        aiPipelineMode === 'studio-ultra'
          ? await NeuralFaceEnhancer.enhanceStudioUltra(img, {
              hasWebGPU: !!hasWebGPU,
              blendStrength: neuralBlendStrength / 100,
              lowLightBoost,
              signal: controller.signal,
              onProgress,
            })
          : await NeuralFaceEnhancer.restoreAllFaces(img, {
              modelKey: neuralModelKey,
              hasWebGPU: !!hasWebGPU,
              blendStrength: neuralBlendStrength / 100,
              lowLightBoost,
              signal: controller.signal,
              onProgress,
            });

      stopProgressTimer();
      setProgressPercent(98);
      setProgressStage('Finishing Studio-Grade enhancement...');

      // Persist restored canvas as active working base so other tools/sliders build on it!
      neuralRestoredCanvasRef.current = restoredCanvas;
      lastProcessedCanvasRef.current = restoredCanvas;
      setHasNeuralRestoration(true);

      setEnhancedDimensions({ width: restoredCanvas.width, height: restoredCanvas.height });
      const origW = img.naturalWidth || img.width || 1;
      const detectedScale = Math.max(1, Math.min(4, Math.round(restoredCanvas.width / origW))) as 1 | 2 | 4;
      setUpscaleFactor(detectedScale);

      // Set clean, balanced retouch defaults so face stays natural and doesn't get harsh halos
      const neuralRetouchSettings: FaceEnhanceSettings = {
        deblur: 0,
        clarity: 15,
        smooth: 25,
        sharpness: 20,
        glow: 15,
        warmth: 0,
        brightness: 0,
        contrast: 5,
        eyeTeethClarity: 20,
        monochrome: false,
      };
      setSettings(neuralRetouchSettings);
      setActivePresetId('ai-restored');

      restoredCanvas.toBlob(
        (blob) => {
          if (blob) {
            if (activeBlobUrlRef.current) {
              URL.revokeObjectURL(activeBlobUrlRef.current);
            }
            const url = URL.createObjectURL(blob);
            activeBlobUrlRef.current = url;
            setPreviewSrc(url);
            setProcessedBlob(blob);
            setHasEnhancedOutput(true);
          }
          abortControllerRef.current = null;
          setIsProcessing(false);
          onNotify(
            aiPipelineMode === 'studio-ultra' ? 'Studio Ultra Complete!' : 'Faces Restored!',
            aiPipelineMode === 'studio-ultra'
              ? '4x scene super-resolution + multi-face GFPGAN locked as working base'
              : 'All detected faces restored cleanly and locked as working base',
            'success'
          );
        },
        exportFormat,
        exportQuality / 100
      );
    } catch (err: any) {
      stopProgressTimer();
      abortControllerRef.current = null;
      if (err?.name === 'AbortError') {
        setIsProcessing(false);
        setProgressStage('');
        onNotify('Cancelled', 'AI enhancement was cancelled.', 'info');
        return;
      }
      console.error('Neural restoration failed:', err);
      setIsProcessing(false);
      onNotify('AI Notice', 'Switched to high-performance local engine: ' + (err.message || ''), 'info');
      runEnhancement(settings, upscaleFactor);
    }
  }, [
    aiPipelineMode,
    lowLightBoost,
    currentImage,
    neuralModelKey,
    hasWebGPU,
    neuralBlendStrength,
    exportFormat,
    exportQuality,
    onNotify,
    runEnhancement,
    settings,
    upscaleFactor,
  ]);

  // Debounced auto-run when sliders or upscale change
  const scheduleEnhancement = useCallback(
    (newSettings: FaceEnhanceSettings, newUpscale: 1 | 2 | 4) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      const delay = isInitialLoadRef.current ? 240 : 150;
      debounceTimerRef.current = setTimeout(() => {
        isInitialLoadRef.current = false;
        runEnhancement(newSettings, newUpscale);
      }, delay);
    },
    [runEnhancement]
  );

  // Handle setting slider changes
  const updateSetting = (key: keyof FaceEnhanceSettings, val: number | boolean) => {
    setActivePresetId('custom');
    const updated = { ...settings, [key]: val };
    setSettings(updated);
    scheduleEnhancement(updated, upscaleFactor);
  };

  // Handle preset selection
  const applyPreset = (presetId: string, overrideScale?: 1 | 2 | 4) => {
    const preset = FACE_ENHANCER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setSettings(preset.settings);
    scheduleEnhancement(preset.settings, overrideScale ?? upscaleFactor);
  };

  // Reset sliders to default
  const handleResetSettings = () => {
    if (neuralRestoredCanvasRef.current) {
      const resetSettings: FaceEnhanceSettings = {
        deblur: 0,
        clarity: 15,
        smooth: 25,
        sharpness: 20,
        glow: 15,
        warmth: 0,
        brightness: 0,
        contrast: 5,
        eyeTeethClarity: 20,
        monochrome: false,
      };
      setActivePresetId('ai-restored');
      setSettings(resetSettings);
      scheduleEnhancement(resetSettings, upscaleFactor);
    } else {
      setActivePresetId('smart-auto');
      setSettings(DEFAULT_ENHANCE_SETTINGS);
      scheduleEnhancement(DEFAULT_ENHANCE_SETTINGS, upscaleFactor);
    }
  };

  // Revert back to original raw image (removes AI face restoration & enhancement)
  const handleRevertToOriginal = () => {
    if (neuralRestoredCanvasRef.current) {
      neuralRestoredCanvasRef.current.width = 0;
      neuralRestoredCanvasRef.current.height = 0;
      neuralRestoredCanvasRef.current = null;
    }
    setHasNeuralRestoration(false);
    setHasEnhancedOutput(false);
    setActivePresetId('original');
    setSettings(DEFAULT_ENHANCE_SETTINGS);
    setUpscaleFactor(1);
    if (currentImage) {
      const w = currentImage.imageElement.naturalWidth || currentImage.width;
      const h = currentImage.imageElement.naturalHeight || currentImage.height;
      setPreviewSrc(currentImage.previewUrl);
      setProcessedBlob(currentImage.file);
      setEnhancedDimensions({ width: w, height: h });
    }
    onNotify('Reverted to Original', 'Showing clean original photo', 'info');
  };

  // Handle upscale factor change
  const handleUpscaleChange = (factor: 1 | 2 | 4) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setUpscaleFactor(factor);
    runEnhancement(settings, factor);
  };

  const getSuggestedFilename = useCallback(() => {
    const rawName = currentImage?.file?.name || currentImage?.name || 'enhanced_portrait';
    const fallbackBase = rawName.replace(/\.[^/.]+$/, '');
    const rawCustom = customFilename.trim();
    const cleanBase = (rawCustom || fallbackBase).replace(/[\\/:*?"<>|]/g, '-');
    const ext = exportFormat === 'image/jpeg' ? 'jpg' : exportFormat === 'image/png' ? 'png' : 'webp';
    const upscaleSuffix = upscaleFactor > 1 ? `_${upscaleFactor}x_HD` : '_enhanced';
    return rawCustom && rawCustom !== fallbackBase ? `${cleanBase}.${ext}` : `${cleanBase}${upscaleSuffix}.${ext}`;
  }, [currentImage, customFilename, exportFormat, upscaleFactor]);

  // Download enhanced image
  const handleDownload = () => {
    if (!processedBlob || !currentImage) return;
    const ext = exportFormat === 'image/jpeg' ? 'jpg' : exportFormat === 'image/png' ? 'png' : 'webp';
    triggerFileDownload(processedBlob, getSuggestedFilename());
    onNotify('Download Started', `Saved as high-res ${ext.toUpperCase()}`, 'success');
  };

  // Copy to clipboard
  const handleCopy = async () => {
    if (!processedBlob) return;
    const res = await copyImageToClipboard(processedBlob);
    if (res.success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } else {
      onNotify('Clipboard Error', res.error || 'Please use Direct Download instead', 'error');
    }
  };

  // Share
  const handleShare = async () => {
    if (!processedBlob || !currentImage) return;
    const res = await shareFileOrBlob({
      blob: processedBlob,
      filename: getSuggestedFilename(),
      title: 'Enhanced Face Portrait',
      text: 'Enhanced with FileWala AI Face Enhancer',
    });
    if (res.shared) {
      onNotify('Shared Successfully', '', 'success');
    }
  };

  // Reset to original settings
  const handleReset = () => {
    setUpscaleFactor(2);
    setZoomLevel(1);
    applyPreset('samsung-ai', 2);
    onNotify('Settings Reset', 'Restored to Studio Vivid AI defaults', 'info');
  };

  if (!currentImage) {
    return (
      <ImageDropzoneShell
        title="Face Enhancer & Photo Retouch"
        srSubtitle="Instant in-browser portrait enhancement, skin smoothing & eye clarity with zero server uploads."
        ariaLabel="Upload portrait photo to enhance"
        accept={PHOTO_ACCEPT}
        isDark={isDark}
        isBusy={isImageLoading}
        busyFilename={isImageLoading ? 'Reading portrait file...' : null}
        onFilesSelected={(files) => {
          if (files.length > 0) loadFile(files[0]);
        }}
      >
        <ImageToolGuideSection toolId="face-enhancer" />
      </ImageDropzoneShell>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-16 lg:pb-0">
      <input
        ref={replaceInputRef}
        type="file"
        accept={PHOTO_ACCEPT}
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
        title="AI Face Enhancer"
        onReset={resetImage}
        onReplace={() => replaceInputRef.current?.click()}
        replaceLabel="Change image"
      />

      <ImageWorkbenchFrame
        isDark={isDark}
        thumbnailSrc={originalSrc}
        filename={customFilename}
        onFilenameChange={setCustomFilename}
        metaText={
          <>
            <span>{enhancedDimensions ? `${enhancedDimensions.width} × ${enhancedDimensions.height}` : `${currentImage.width} × ${currentImage.height}`} px</span>
            <span>·</span>
            <span className={`font-semibold ${hasEnhancedOutput ? 'text-rose-500' : 'text-zinc-500 dark:text-zinc-400'}`}>
              {!hasEnhancedOutput
                ? 'Original'
                : hasNeuralRestoration
                  ? aiPipelineMode === 'studio-ultra'
                    ? 'Studio Ultra 4K'
                    : 'Face AI'
                  : settings.samsungVivid
                    ? 'Studio Vivid AI'
                    : 'Natural AI'}
            </span>
          </>
        }
        headerAction={
          hasEnhancedOutput ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onMouseDown={() => setIsHoldingOriginal(true)}
                onMouseUp={() => setIsHoldingOriginal(false)}
                onTouchStart={() => setIsHoldingOriginal(true)}
                onTouchEnd={() => setIsHoldingOriginal(false)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition select-none ${
                  isHoldingOriginal
                    ? 'bg-red-600 text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                }`}
                title="Press and hold to see raw image"
              >
                <Eye className="w-3 h-3" />
                <span className="hidden sm:inline">Hold Raw</span>
              </button>

              <div className="flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`px-1.5 py-0.5 rounded text-xs font-medium cursor-pointer transition ${
                    viewMode === 'split' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                  title="Split Comparison Slider"
                >
                  <Columns className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('enhanced-only')}
                  className={`px-1.5 py-0.5 rounded text-xs font-medium cursor-pointer transition ${
                    viewMode === 'enhanced-only' ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                  title="Enhanced Only"
                >
                  <Sparkles className="w-3 h-3" />
                </button>
              </div>
            </div>
          ) : null
        }
        canvasContent={
          <>
            {isProcessing && (
              <HumanLoadingOverlay
                title="Loading"
                stage={progressStage}
                percent={progressPercent}
                accentColor="rose"
              />
            )}

            <div
              className="w-full h-full flex items-center justify-center overflow-hidden transition-transform duration-100 ease-out"
              style={{
                transform: `scale(${zoomLevel})`,
                transformOrigin: 'center center',
              }}
            >
              {isHoldingOriginal && originalSrc ? (
                <img
                  src={originalSrc}
                  alt="Original Raw"
                  className="max-h-full w-auto max-w-full object-contain select-none"
                />
              ) : hasEnhancedOutput && viewMode === 'split' && originalSrc && previewSrc ? (
                <ComparisonSlider
                  originalSrc={originalSrc}
                  processedSrc={previewSrc}
                  originalLabel="Original"
                  processedLabel={`Enhanced (${upscaleFactor}x)`}
                  maxHeightClass="max-h-full"
                />
              ) : previewSrc ? (
                <img
                  src={previewSrc}
                  alt={hasEnhancedOutput ? 'AI Enhanced Portrait' : 'Original Portrait'}
                  className="max-h-full w-auto max-w-full object-contain select-none"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-400">
                  <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                  <span className="text-xs">Initializing AI Engine...</span>
                </div>
              )}
            </div>
          </>
        }
        footerLeft={
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-[260px] sm:max-w-[400px]">
            <div className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
              <button
                type="button"
                onClick={() => setZoomLevel((prev) => Math.max(1, +(prev - 0.25).toFixed(2)))}
                className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(1)}
                className="px-1 text-[10px] font-mono text-zinc-600 dark:text-zinc-300 cursor-pointer"
                title="Reset Zoom"
              >
                {Math.round(zoomLevel * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((prev) => Math.min(3, +(prev + 0.25).toFixed(2)))}
                className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
            {FACE_ENHANCER_PRESETS.slice(0, 5).map((p) => {
              const isActive = activePresetId === p.id;
              const shortName =
                p.id === 'samsung-ai' ? 'Studio Vivid' :
                p.id === 'unblur-focus' ? 'Unblur' :
                p.id === 'smart-auto' ? 'Auto' :
                p.id === 'studio-glamour' ? 'Glamour' :
                p.id === 'passport-id' ? 'Passport' : p.name;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  {shortName}
                </button>
              );
            })}
          </div>
        }
        onCopy={handleCopy}
        isCopied={isCopied}
        copyDisabled={!processedBlob || isProcessing}
        onShare={handleShare}
        shareDisabled={!processedBlob || isProcessing}
        rightSummaryCard={
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {currentImage.width}×{currentImage.height}
                </span>
                <span className="text-zinc-400">→</span>
                <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  {enhancedDimensions ? `${enhancedDimensions.width}×${enhancedDimensions.height}` : `${currentImage.width}×${currentImage.height}`}
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                {processedBlob ? formatBytes(processedBlob.size) : '...'} · {upscaleFactor}x
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
              <span>{hasNeuralRestoration ? 'GFPGAN v1.4 Active' : 'Enhancement Ready'}</span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            </div>
          </>
        }
        hideMobileExportTab
        mobilePanels={[
          {
            id: 'engine',
            label: 'AI Mode',
            content: (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-900">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setAiPipelineMode('face-only')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium ${
                      aiPipelineMode === 'face-only'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Face AI (Fast)
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setAiPipelineMode('studio-ultra')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium ${
                      aiPipelineMode === 'studio-ultra'
                        ? 'bg-white dark:bg-zinc-800 text-purple-600 dark:text-purple-400 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Studio Ultra (4K)
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Upscale</span>
                  <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
                    {([1, 2, 4] as const).map((factor) => (
                      <button
                        key={factor}
                        type="button"
                        onClick={() => handleUpscaleChange(factor)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          upscaleFactor === factor
                            ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                            : 'text-zinc-500'
                        }`}
                      >
                        {factor}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={runNeuralRestoration}
                    disabled={isProcessing}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {aiPipelineMode === 'studio-ultra' ? 'Running Studio Ultra...' : 'Restoring Faces...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {hasNeuralRestoration
                            ? 'Re-run AI Pass'
                            : aiPipelineMode === 'studio-ultra'
                              ? 'Run Studio Ultra'
                              : 'Restore All Faces'}
                        </span>
                      </>
                    )}
                  </button>
                  {isProcessing && (
                    <button
                      type="button"
                      onClick={handleCancelNeuralRestoration}
                      className="py-2 px-2.5 rounded-lg text-xs font-medium border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  {!isProcessing && hasNeuralRestoration && (
                    <button
                      type="button"
                      onClick={handleRevertToOriginal}
                      className="py-2 px-2.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                    >
                      Revert
                    </button>
                  )}
                </div>
              </div>
            ),
          },
          {
            id: 'enhance',
            label: 'Enhance',
            content: (
              <div className="space-y-2 py-0.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSetting('samsungVivid', !settings.samsungVivid)}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                      settings.samsungVivid
                        ? 'bg-red-600 text-white'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Vivid: {settings.samsungVivid ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setLowLightBoost((v) => !v)}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                      lowLightBoost
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Low-Light: {lowLightBoost ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Deblur</span>
                      <span className="font-mono">{settings.deblur}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.deblur}
                      onChange={(e) => updateSetting('deblur', Number(e.target.value))}
                      className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Clarity</span>
                      <span className="font-mono">{settings.clarity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.clarity}
                      onChange={(e) => updateSetting('clarity', Number(e.target.value))}
                      className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Smooth</span>
                      <span className="font-mono">{settings.smooth}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.smooth}
                      onChange={(e) => updateSetting('smooth', Number(e.target.value))}
                      className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Eye/Teeth</span>
                      <span className="font-mono">{settings.eyeTeethClarity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.eyeTeethClarity}
                      onChange={(e) => updateSetting('eyeTeethClarity', Number(e.target.value))}
                      className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'format',
            label: 'Format',
            content: (
              <div className="space-y-2 py-0.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['image/jpeg', 'image/png', 'image/webp'] as OutputFormat[]).map((fmt) => {
                    const label = fmt === 'image/jpeg' ? 'JPG' : fmt === 'image/png' ? 'PNG' : 'WEBP';
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setExportFormat(fmt);
                          reencodeExportBlob(fmt, exportQuality);
                        }}
                        className={`py-2 rounded-md text-xs font-semibold cursor-pointer ${
                          exportFormat === fmt
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customFilename}
                    onChange={(e) => setCustomFilename(e.target.value)}
                    aria-label="Output filename"
                    placeholder="Output filename"
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-md text-xs font-medium border ${
                      isDark ? 'bg-zinc-850 border-zinc-750 text-white' : 'bg-white border-zinc-200 text-zinc-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 shrink-0 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            ),
          },
        ]}
        rightControls={
          <>
            {/* Scale 1x / 2x / 4x */}
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Upscale
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
                {([1, 2, 4] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => handleUpscaleChange(factor)}
                    className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                      upscaleFactor === factor
                        ? isDark ? 'bg-zinc-700 text-white' : 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {factor}x
                  </button>
                ))}
              </div>
            </div>

            {/* Vivid Engine Switch */}
            <div className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between">
              <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>Studio Vivid Colors</span>
              </div>
              <button
                type="button"
                onClick={() => updateSetting('samsungVivid', !settings.samsungVivid)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  settings.samsungVivid
                    ? 'bg-red-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {settings.samsungVivid ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Neural Face Restoration */}
            <div className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                  <Wand2 className="w-3 h-3 text-purple-500" />
                  <span>Neural AI Engine</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  {aiPipelineMode === 'studio-ultra' ? 'NAFNet + Real-ESRGAN + GFPGAN' : 'Multi-Face GFPGAN'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-900">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setAiPipelineMode('face-only')}
                  className={`py-1 px-2 rounded-md text-[11px] font-medium transition cursor-pointer disabled:opacity-60 ${
                    aiPipelineMode === 'face-only'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Face AI (Fast)
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setAiPipelineMode('studio-ultra')}
                  className={`py-1 px-2 rounded-md text-[11px] font-medium transition cursor-pointer disabled:opacity-60 ${
                    aiPipelineMode === 'studio-ultra'
                      ? 'bg-white dark:bg-zinc-800 text-purple-600 dark:text-purple-400 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Studio Ultra (4K)
                </button>
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                  Dark / Low-Light AI (Shadow Fix)
                </span>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setLowLightBoost((v) => !v)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                    lowLightBoost
                      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {lowLightBoost ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={runNeuralRestoration}
                  disabled={isProcessing}
                  className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {aiPipelineMode === 'studio-ultra' ? 'Running Studio Ultra...' : 'Restoring Faces...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {hasNeuralRestoration
                          ? 'Re-run AI Pass'
                          : aiPipelineMode === 'studio-ultra'
                            ? 'Run Studio Ultra'
                            : 'Restore All Faces'}
                      </span>
                    </>
                  )}
                </button>
                {isProcessing && (
                  <button
                    type="button"
                    onClick={handleCancelNeuralRestoration}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    title="Cancel AI processing"
                  >
                    Cancel
                  </button>
                )}
                {!isProcessing && hasNeuralRestoration && (
                  <button
                    type="button"
                    onClick={handleRevertToOriginal}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    title="Revert Neural AI face pass"
                  >
                    Revert
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Fine Sliders */}
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-50/50 dark:bg-zinc-950/50">
              <button
                type="button"
                onClick={() => setShowAdvancedSliders(!showAdvancedSliders)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5 font-semibold text-[11px]">
                  <Sliders className="w-3 h-3 text-zinc-500" />
                  <span>Tune Sliders</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvancedSliders ? 'rotate-180' : ''}`} />
              </button>

              {showAdvancedSliders && (
                <div className="p-2 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Deblur</span>
                      <span className="font-mono">{settings.deblur}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.deblur}
                      onChange={(e) => updateSetting('deblur', Number(e.target.value))}
                      className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Clarity</span>
                      <span className="font-mono">{settings.clarity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.clarity}
                      onChange={(e) => updateSetting('clarity', Number(e.target.value))}
                      className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Smooth</span>
                      <span className="font-mono">{settings.smooth}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.smooth}
                      onChange={(e) => updateSetting('smooth', Number(e.target.value))}
                      className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Eye/Teeth</span>
                      <span className="font-mono">{settings.eyeTeethClarity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.eyeTeethClarity}
                      onChange={(e) => updateSetting('eyeTeethClarity', Number(e.target.value))}
                      className="w-full h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Format Row */}
            <div className="grid grid-cols-3 gap-1.5">
              {(['image/jpeg', 'image/png', 'image/webp'] as OutputFormat[]).map((fmt) => {
                const label = fmt === 'image/jpeg' ? 'JPG' : fmt === 'image/png' ? 'PNG' : 'WEBP';
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setExportFormat(fmt);
                      reencodeExportBlob(fmt, exportQuality);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportFormat === fmt
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark ? 'bg-zinc-850 text-zinc-400 hover:text-white' : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </>
        }
        rightActions={
          <>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!processedBlob || isProcessing}
              className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>
                Download ({upscaleFactor}x{processedBlob ? ` · ${formatBytes(processedBlob.size)}` : ''})
              </span>
            </button>

            <SendToToolBar
              currentToolId="face-enhancer"
              targets={['compressor', 'resizer', 'cropper', 'bg-remover', 'image-to-pdf', 'gov-compressor']}
              disabled={!processedBlob || isProcessing}
              getFiles={() => {
                if (!processedBlob || !currentImage) return null;
                return [
                  new File([processedBlob], getSuggestedFilename(), {
                    type: processedBlob.type || exportFormat,
                  }),
                ];
              }}
            />
          </>
        }
      />

      <MobileStickyBar
        onDownload={handleDownload}
        disabled={!processedBlob || isProcessing}
        isProcessing={isProcessing}
        statsLabel={processedBlob ? `${upscaleFactor}x · ${formatBytes(processedBlob.size)}` : 'Processing...'}
        statsSubLabel={exportFormat.replace('image/', '').toUpperCase()}
        downloadLabel={`Download (${upscaleFactor}x)`}
      />

      <ImageToolGuideSection toolId="face-enhancer" />
    </div>
  );
};
