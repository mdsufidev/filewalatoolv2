'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Wand2,
  Check,
  RotateCcw,
  Palette,
  Loader2,
  Zap,
} from 'lucide-react';
import { FaceEnhancerEngine, DEFAULT_ENHANCE_SETTINGS } from '../../../core/engine/FaceEnhancerEngine';
import { NeuralFaceEnhancer } from '../../../core/engine/NeuralFaceEnhancer';
import { BriaRmbgWorkerClient } from '../../../core/engine/BriaRmbgWorkerClient';

export interface CyberCafeColorOption {
  id: string;
  name: string;
  color: string;
  label: string;
  borderClass?: string;
}

export const CYBER_CAFE_COLORS: CyberCafeColorOption[] = [
  { id: 'transparent', name: 'Transparent', color: 'transparent', label: 'Transparent Cutout (PNG)', borderClass: 'border-zinc-300 dark:border-zinc-600' },
  { id: 'white', name: 'Govt White', color: '#ffffff', label: 'White (Official Standard)', borderClass: 'border-zinc-300 dark:border-zinc-600' },
  { id: 'cyber-blue', name: 'Cyber Blue', color: '#0096ff', label: 'Sky Blue (CSC Standard)', borderClass: 'border-blue-400' },
  { id: 'soft-blue', name: 'Soft Blue', color: '#bfe4ff', label: 'Pastel Blue', borderClass: 'border-sky-300' },
  { id: 'light-gray', name: 'Visa Gray', color: '#e5e7eb', label: 'Light Gray', borderClass: 'border-zinc-400' },
  { id: 'studio-red', name: 'Studio Maroon', color: '#7f1d1d', label: 'Maroon', borderClass: 'border-red-900' },
];

/**
 * High-speed fallback perimeter chroma-flood segmentation
 * Guarantees 100% instant cutout even if device is offline or HuggingFace ONNX weights fail to download.
 */
function generateFastMaskFallback(
  img: HTMLImageElement,
  w: number,
  h: number
): HTMLCanvasElement {
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext('2d');
  if (!mctx) return mask;

  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  const tctx = temp.getContext('2d');
  if (!tctx) return mask;
  tctx.drawImage(img, 0, 0, w, h);
  const srcData = tctx.getImageData(0, 0, w, h).data;
  temp.width = 0;
  temp.height = 0;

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

  const visited = new Uint8Array(w * h);
  const tol = 28;
  const maxDist = (tol / 100) * 441.67;
  const maxDistSq = maxDist * maxDist;

  for (const [sx, sy] of seedPoints) {
    const startIdx = (sy * w + sx) * 4;
    const targetR = srcData[startIdx];
    const targetG = srcData[startIdx + 1];
    const targetB = srcData[startIdx + 2];

    const queueX: number[] = [sx];
    const queueY: number[] = [sy];
    visited[sy * w + sx] = 1;

    let head = 0;
    while (head < queueX.length && head < 350000) {
      const x = queueX[head];
      const y = queueY[head];
      head++;

      const idx = (y * w + x) * 4;
      maskData[idx] = 0;
      maskData[idx + 1] = 0;
      maskData[idx + 2] = 0;
      maskData[idx + 3] = 0;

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
              queueX.push(nx);
              queueY.push(ny);
            }
          }
        }
      }
    }
  }

  mctx.putImageData(maskImgData, 0, 0);
  return mask;
}

interface CyberCafeAiStudioProps {
  rawImage: HTMLImageElement | null;
  onProcessedImage: (processedImg: HTMLImageElement | null) => void;
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  onProcessingChange?: (isProcessing: boolean, stage?: string, percent?: number) => void;
  maxWorkingDimension?: number;
  fastStudioMode?: boolean;
  className?: string;
}

export const CyberCafeAiStudio: React.FC<CyberCafeAiStudioProps> = ({
  rawImage,
  onProcessedImage,
  onNotify,
  onProcessingChange,
  maxWorkingDimension,
  fastStudioMode = false,
  className = '',
}) => {
  const [isFaceEnhanceActive, setIsFaceEnhanceActive] = useState<boolean>(false);
  const [isBgRemoved, setIsBgRemoved] = useState<boolean>(false);
  const [selectedBgColor, setSelectedBgColor] = useState<string>('transparent');
  const [customColor, setCustomColor] = useState<string>('#0096ff');
  const [isCustomColorActive, setIsCustomColorActive] = useState<boolean>(false);

  // Processing state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [hasWebGPU, setHasWebGPU] = useState<boolean | null>(null);

  // Cached alpha mask and neural face canvases (enables 0ms instant color switching)
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceEnhancedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rmbgWorkerRef = useRef<BriaRmbgWorkerClient | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const compositeSeqRef = useRef<number>(0);

  // Detect WebGPU lazily on demand (avoid downloading heavy 44MB AI weights on page mount)
  const ensureWebGPUChecked = useCallback(async (): Promise<boolean> => {
    if (hasWebGPU !== null) return hasWebGPU;
    let supported = false;
    if (typeof window !== 'undefined' && 'navigator' in window && 'gpu' in navigator && (navigator as any).gpu) {
      try {
        const adapter = await (navigator as any).gpu.requestAdapter();
        supported = !!adapter;
      } catch {
        supported = false;
      }
    }
    setHasWebGPU(supported);
    return supported;
  }, [hasWebGPU]);

  // Pre-warm RMBG session ONLY if the 44MB model is already cached locally (zero network download)
  useEffect(() => {
    let cancelled = false;
    async function warmupIfCached() {
      if (typeof window === 'undefined' || !('caches' in window)) return;
      try {
        const cache = await caches.open('filewala-rmbg-cache-v1');
        const hit =
          (await cache.match('https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx')) ||
          (await cache.match('https://hf-mirror.com/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx'));
        if (!hit || cancelled) return;
        const gpu = await ensureWebGPUChecked();
        if (cancelled) return;
        if (!rmbgWorkerRef.current) {
          rmbgWorkerRef.current = new BriaRmbgWorkerClient();
        }
        rmbgWorkerRef.current.warmup(gpu);
      } catch {
        // ignore cache probe errors
      }
    }
    void warmupIfCached();
    return () => {
      cancelled = true;
    };
  }, [ensureWebGPUChecked]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      rmbgWorkerRef.current?.terminate();
      rmbgWorkerRef.current = null;
    };
  }, []);

  // When a new image is loaded into the parent tool, reset local state
  useEffect(() => {
    ++compositeSeqRef.current;
    if (maskCanvasRef.current) {
      maskCanvasRef.current.width = 0;
      maskCanvasRef.current.height = 0;
      maskCanvasRef.current = null;
    }
    if (faceEnhancedCanvasRef.current) {
      faceEnhancedCanvasRef.current.width = 0;
      faceEnhancedCanvasRef.current.height = 0;
      faceEnhancedCanvasRef.current = null;
    }
    setIsFaceEnhanceActive(false);
    setIsBgRemoved(false);
    setSelectedBgColor('transparent');
    setIsCustomColorActive(false);
  }, [rawImage]);

  // Master Compositor: combines Face Enhancement + Background Cutout + Cyber Cafe Color
  const compositeAndEmit = useCallback(
    async (
      targetFaceEnhance: boolean,
      targetBgRemoved: boolean,
      targetColor: string
    ) => {
      if (!rawImage) return;
      const seq = ++compositeSeqRef.current;

      // If both AI tools are turned off, revert directly to original raw image
      if (!targetFaceEnhance && !targetBgRemoved) {
        onProcessedImage(null);
        setIsProcessing(false);
        onProcessingChange?.(false);
        return;
      }

      setIsProcessing(true);
      setProcessingStage('Compositing studio photo...');
      onProcessingChange?.(true, 'Compositing studio photo...', 10);
      let tempFallbackCanvas: HTMLCanvasElement | null = null;

      try {
        const natW = rawImage.naturalWidth || rawImage.width;
        const natH = rawImage.naturalHeight || rawImage.height;
        const scale =
          maxWorkingDimension && Math.max(natW, natH) > maxWorkingDimension
            ? maxWorkingDimension / Math.max(natW, natH)
            : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const gpuReady = await ensureWebGPUChecked();

        // Step 1: Base Subject Canvas (GFPGAN Neural Prior AI)
        let workingSubjectCanvas: HTMLCanvasElement;

        if (targetFaceEnhance) {
          if (!faceEnhancedCanvasRef.current) {
            setProcessingStage('AI Neural Model: Detecting face & landmarks...');
            onProcessingChange?.(true, 'AI Neural Model: Detecting face & landmarks...', 25);

            try {
              // 1. Run true Generative Facial Prior Neural AI (GFPGAN ONNX Model)
              const aiRestoredCanvas = await NeuralFaceEnhancer.restoreFacePatch(rawImage, {
                modelKey: 'gfpgan-v14',
                hasWebGPU: gpuReady,
                blendStrength: 1.0,
                onProgress: (pct, stage) => {
                  const stageText = `${stage} (${Math.round(pct)}%)`;
                  setProcessingStage(stageText);
                  onProcessingChange?.(true, stageText, pct);
                },
              });

              // 2. Exact dimension normalization to preserve portal pixel-alignment
              const exactCanvas = document.createElement('canvas');
              exactCanvas.width = w;
              exactCanvas.height = h;
              const ectx = exactCanvas.getContext('2d');
              if (!ectx) throw new Error('Failed to create exact canvas context');
              ectx.imageSmoothingEnabled = true;
              ectx.imageSmoothingQuality = 'high';
              ectx.drawImage(aiRestoredCanvas, 0, 0, w, h);
              aiRestoredCanvas.width = 0;
              aiRestoredCanvas.height = 0;

              // 3. Studio Finish on AI Subject: natural clarity (no artificial colorization tint)
              faceEnhancedCanvasRef.current = FaceEnhancerEngine.processImage(exactCanvas, {
                ...DEFAULT_ENHANCE_SETTINGS,
                deblur: 0, // already restored by GFPGAN deep neural network
                clarity: 20,
                smooth: 20,
                sharpness: 20,
                glow: 10,
                warmth: 2,
                brightness: 4,
                contrast: 8,
                eyeTeethClarity: 25,
                samsungVivid: true,
              });
              exactCanvas.width = 0;
              exactCanvas.height = 0;
            } catch (neuralErr: any) {
              console.warn('Neural face enhancer fallback to frequency engine:', neuralErr);
              const temp = document.createElement('canvas');
              temp.width = w;
              temp.height = h;
              const tctx = temp.getContext('2d');
              if (!tctx) throw new Error('Failed to create canvas context');
              tctx.imageSmoothingEnabled = true;
              tctx.imageSmoothingQuality = 'high';
              tctx.drawImage(rawImage, 0, 0, w, h);

              faceEnhancedCanvasRef.current = FaceEnhancerEngine.processImage(temp, {
                ...DEFAULT_ENHANCE_SETTINGS,
                deblur: 65,
                clarity: 50,
                smooth: 30,
                sharpness: 55,
                glow: 15,
                warmth: 4,
                brightness: 8,
                contrast: 14,
                eyeTeethClarity: 35,
                samsungVivid: true,
              });
              temp.width = 0;
              temp.height = 0;
            }
          }
          workingSubjectCanvas = faceEnhancedCanvasRef.current;
        } else {
          const temp = document.createElement('canvas');
          temp.width = w;
          temp.height = h;
          const tctx = temp.getContext('2d');
          if (tctx) {
            tctx.imageSmoothingEnabled = true;
            tctx.imageSmoothingQuality = 'high';
            tctx.drawImage(rawImage, 0, 0, w, h);
          }
          workingSubjectCanvas = temp;
          tempFallbackCanvas = temp;
        }

        // Step 2: Background Removal & Color Fill
        const finalCanvas = document.createElement('canvas');
        finalCanvas.width = w;
        finalCanvas.height = h;
        const fctx = finalCanvas.getContext('2d');
        if (!fctx) throw new Error('Canvas 2D context error');

        if (targetBgRemoved) {
          // Check if we need to compute the alpha cutout mask using BRIA RMBG-1.4 neural model
          if (!maskCanvasRef.current) {
            setProcessingStage('AI Removing background with BRIA RMBG-1.4...');
            onProcessingChange?.(true, 'AI Removing background...', 50);
            try {
              if (!rmbgWorkerRef.current) {
                rmbgWorkerRef.current = new BriaRmbgWorkerClient();
              }

              const INPUT_SIZE = 1024;
              const tempSmall = document.createElement('canvas');
              tempSmall.width = INPUT_SIZE;
              tempSmall.height = INPUT_SIZE;
              const sctx = tempSmall.getContext('2d');
              if (!sctx) throw new Error('Small canvas error');
              sctx.imageSmoothingEnabled = true;
              sctx.imageSmoothingQuality = 'high';
              sctx.drawImage(rawImage, 0, 0, INPUT_SIZE, INPUT_SIZE);
              const imgData = sctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
              tempSmall.width = 0;
              tempSmall.height = 0;

              const res = await rmbgWorkerRef.current.removeBackground({
                imageBuffer: imgData.data.buffer,
                hasWebGPU: gpuReady,
                onProgress: (pct, stage) => {
                  setProcessingStage(stage);
                  onProcessingChange?.(true, stage, pct);
                },
              });

              // Clean 32-bit hardware upsampling back to original resolution (0 artifacts, sub-millisecond)
              const lowResMaskCanvas = document.createElement('canvas');
              lowResMaskCanvas.width = INPUT_SIZE;
              lowResMaskCanvas.height = INPUT_SIZE;
              const lctx = lowResMaskCanvas.getContext('2d');
              if (!lctx) throw new Error('Mask canvas context error');

              const lowResImgData = lctx.createImageData(INPUT_SIZE, INPUT_SIZE);
              const lData32 = new Uint32Array(lowResImgData.data.buffer);
              const alphaArray = new Uint8Array(res.alphaBuffer);
              const totalPixels = INPUT_SIZE * INPUT_SIZE;

              for (let i = 0; i < totalPixels; i++) {
                lData32[i] = (alphaArray[i] << 24) | 0x00ffffff;
              }
              lctx.putImageData(lowResImgData, 0, 0);

              const fullMask = document.createElement('canvas');
              fullMask.width = w;
              fullMask.height = h;
              const fmctx = fullMask.getContext('2d');
              if (!fmctx) throw new Error('Full mask context error');
              fmctx.imageSmoothingEnabled = true;
              fmctx.imageSmoothingQuality = 'high';
              fmctx.drawImage(lowResMaskCanvas, 0, 0, w, h);
              lowResMaskCanvas.width = 0;
              lowResMaskCanvas.height = 0;

              maskCanvasRef.current = fullMask;
            } catch (rmbgErr: any) {
              console.warn('[CyberCafeStudio] RMBG worker failed, running edge fallback:', rmbgErr);
              setProcessingStage('Running fast edge cutout fallback...');
              onProcessingChange?.(true, 'Running fast edge cutout fallback...', 85);
              maskCanvasRef.current = generateFastMaskFallback(rawImage, w, h);
            }
          }

          // Generate isolated transparent cutout of the subject
          const cutout = document.createElement('canvas');
          cutout.width = w;
          cutout.height = h;
          const cctx = cutout.getContext('2d');
          if (!cctx) throw new Error('Cutout error');
          cctx.drawImage(workingSubjectCanvas, 0, 0);
          cctx.globalCompositeOperation = 'destination-in';
          cctx.drawImage(maskCanvasRef.current, 0, 0);

          // Render onto finalCanvas with chosen background color
          fctx.clearRect(0, 0, w, h);
          if (targetColor && targetColor !== 'transparent') {
            fctx.fillStyle = targetColor;
            fctx.fillRect(0, 0, w, h);
          }
          fctx.drawImage(cutout, 0, 0);
          cutout.width = 0;
          cutout.height = 0;
        } else {
          // Background removal OFF: render workingSubjectCanvas directly with natural background
          fctx.clearRect(0, 0, w, h);
          fctx.drawImage(workingSubjectCanvas, 0, 0);
        }

        // Convert to high-performance Blob URL & load as HTMLImageElement
        finalCanvas.toBlob(
          (blob) => {
            finalCanvas.width = 0;
            finalCanvas.height = 0;
            if (tempFallbackCanvas) {
              tempFallbackCanvas.width = 0;
              tempFallbackCanvas.height = 0;
            }
            if (seq !== compositeSeqRef.current) return;
            if (!blob) {
              setIsProcessing(false);
              onProcessingChange?.(false);
              return;
            }
            const blobUrl = URL.createObjectURL(blob);

            const processedImg = new Image();
            processedImg.onload = () => {
              if (seq !== compositeSeqRef.current) {
                URL.revokeObjectURL(blobUrl);
                return;
              }
              const prevUrl = activeBlobUrlRef.current;
              activeBlobUrlRef.current = blobUrl;
              onProcessedImage(processedImg);
              if (prevUrl && prevUrl !== blobUrl) {
                URL.revokeObjectURL(prevUrl);
              }
              setIsProcessing(false);
              onProcessingChange?.(false);
            };
            processedImg.onerror = () => {
              URL.revokeObjectURL(blobUrl);
              if (seq !== compositeSeqRef.current) return;
              setIsProcessing(false);
              onProcessingChange?.(false);
              onNotify('Preview Decode Failed', 'Could not decode composited image.', 'error');
            };
            processedImg.src = blobUrl;
          },
          'image/png'
        );
      } catch (err: any) {
        if (tempFallbackCanvas) {
          (tempFallbackCanvas as HTMLCanvasElement).width = 0;
          (tempFallbackCanvas as HTMLCanvasElement).height = 0;
        }
        if (seq !== compositeSeqRef.current) return;
        console.error('CyberCafe Studio processing failed:', err);
        setIsProcessing(false);
        onProcessingChange?.(false);
        onNotify('AI Notice', err?.message || 'Processing fallback used', 'info');
      }
    },
    [rawImage, maxWorkingDimension, fastStudioMode, ensureWebGPUChecked, onProcessedImage, onNotify, onProcessingChange]
  );

  // Toggle Face Enhancer
  const handleToggleFaceEnhance = () => {
    const nextState = !isFaceEnhanceActive;
    setIsFaceEnhanceActive(nextState);
    const activeColor = isCustomColorActive ? customColor : selectedBgColor;
    compositeAndEmit(nextState, isBgRemoved, activeColor);
    onNotify(
      nextState ? 'AI Face Restore ON' : 'AI Face Restore OFF',
      nextState
        ? 'GFPGAN neural model reconstructing eyes, lips, skin & facial clarity'
        : 'Reverted to natural raw photo',
      'success'
    );
  };

  // Toggle BG Remover
  const handleToggleBgRemover = () => {
    const nextState = !isBgRemoved;
    setIsBgRemoved(nextState);
    const activeColor = isCustomColorActive ? customColor : selectedBgColor;
    compositeAndEmit(isFaceEnhanceActive, nextState, activeColor);
    onNotify(
      nextState ? '🪄 AI Background Removed' : 'Original Background Restored',
      nextState ? 'Choose Transparent, Govt White, or Cyber Blue' : 'Original background active',
      'info'
    );
  };

  // Select Cyber Cafe Preset Color
  const handleSelectColor = (colorHex: string) => {
    setSelectedBgColor(colorHex);
    setIsCustomColorActive(false);
    if (!isBgRemoved) {
      setIsBgRemoved(true);
      compositeAndEmit(isFaceEnhanceActive, true, colorHex);
    } else {
      compositeAndEmit(isFaceEnhanceActive, true, colorHex);
    }
  };

  // Custom Color Change
  const handleCustomColorChange = (colorHex: string) => {
    setCustomColor(colorHex);
    setIsCustomColorActive(true);
    if (!isBgRemoved) {
      setIsBgRemoved(true);
      compositeAndEmit(isFaceEnhanceActive, true, colorHex);
    } else {
      compositeAndEmit(isFaceEnhanceActive, true, colorHex);
    }
  };

  // Reset all Studio Modifications
  const handleResetAll = () => {
    setIsFaceEnhanceActive(false);
    setIsBgRemoved(false);
    setSelectedBgColor('transparent');
    setIsCustomColorActive(false);
    maskCanvasRef.current = null;
    faceEnhancedCanvasRef.current = null;
    onProcessedImage(null);
    onNotify('Studio AI Reset', 'Restored original raw photo', 'info');
  };

  if (!rawImage) return null;

  const activeColor = isCustomColorActive ? customColor : selectedBgColor;

  return (
    <div
      className={`rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-2.5 space-y-2.5 select-none ${className}`}
    >
      {/* Studio Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-md bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center text-white dark:text-zinc-900 shrink-0">
            <Zap className="w-3 h-3" />
          </div>
          <span className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            Background &amp; AI Retouch
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isProcessing && (
            <div className="flex items-center gap-1 text-[10px] text-zinc-500">
              <Loader2 className="w-3 h-3 animate-spin text-red-600" />
              <span className="truncate max-w-[130px] sm:max-w-[160px] font-mono text-[9px]">
                {processingStage}
              </span>
            </div>
          )}

          {(isFaceEnhanceActive || isBgRemoved) && (
            <button
              type="button"
              onClick={handleResetAll}
              disabled={isProcessing}
              className="px-2 py-0.5 rounded text-[10px] text-zinc-500 hover:text-red-600 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition cursor-pointer flex items-center gap-1"
              title="Reset AI Retouch to Raw"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 1-Click AI Studio Buttons Row */}
      <div className="grid grid-cols-2 gap-1.5">
        {/* 1. AI Face Enhancer Toggle */}
        <button
          type="button"
          onClick={handleToggleFaceEnhance}
          disabled={isProcessing}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
            isFaceEnhanceActive
              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
              : 'bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
          }`}
          title="Restore eyes, lips, teeth & facial clarity"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Face Enhance</span>
        </button>

        {/* 2. AI BG Remover Toggle */}
        <button
          type="button"
          onClick={handleToggleBgRemover}
          disabled={isProcessing}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
            isBgRemoved
              ? 'bg-red-600 text-white border-red-600'
              : 'bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
          }`}
          title="Remove background and apply solid passport backdrop"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{isBgRemoved ? 'BG Removed' : 'Remove BG'}</span>
        </button>
      </div>

      {/* Background Color Selector */}
      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Palette className="w-3 h-3 text-zinc-400" />
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
            Backdrop Color
          </span>
        </div>

        {/* Color Swatch Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {CYBER_CAFE_COLORS.map((c) => {
            const isSelected = isBgRemoved && activeColor.toLowerCase() === c.color.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectColor(c.color)}
                disabled={isProcessing}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium transition cursor-pointer border ${
                  isSelected
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-2xs font-semibold'
                    : 'bg-zinc-50 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100'
                }`}
                title={c.label}
              >
                {c.color === 'transparent' ? (
                  <span className="w-2.5 h-2.5 rounded-full border border-zinc-400 dark:border-zinc-500 bg-[linear-gradient(45deg,#bbb_25%,transparent_25%),linear-gradient(-45deg,#bbb_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#bbb_75%),linear-gradient(-45deg,transparent_75%,#bbb_75%)] bg-[size:4px_4px] bg-[position:0_0,0_2px,2px_-2px,-2px_0] shrink-0" />
                ) : (
                  <span
                    className={`w-2.5 h-2.5 rounded-full border shrink-0 ${c.borderClass || 'border-zinc-300'}`}
                    style={{ backgroundColor: c.color }}
                  />
                )}
                <span>{c.name}</span>
                {isSelected && <Check className="w-2.5 h-2.5 shrink-0" />}
              </button>
            );
          })}

          {/* Custom Color Picker Input */}
          <label
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium transition cursor-pointer border ${
              isCustomColorActive && isBgRemoved
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-2xs font-semibold'
                : 'bg-zinc-50 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100'
            }`}
            title="Custom Background Color"
          >
            <input
              type="color"
              value={customColor}
              onChange={(e) => handleCustomColorChange(e.target.value)}
              className="w-2.5 h-2.5 rounded-full cursor-pointer appearance-none border-0 p-0"
            />
            <span>Custom</span>
          </label>
        </div>
      </div>
    </div>
  );
};
