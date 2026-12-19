/**
 * NeuralFaceEnhancer.ts
 * 100% Client-Side Studio-Grade Generative Face Restoration Engine.
 *
 * Architecture Highlights:
 * 1. MediaPipe Face Extraction + Smart Canvas Fallback:
 *    Detects facial landmark bounding boxes via MediaPipe BlazeFace (229KB) with
 *    automatic fallback to Canvas skin-tone centroid analysis.
 * 2. Generative Facial Prior Model (GFPGAN v1.4):
 *    Uses quantized ONNX model (GFPGAN Clean Face Prior)
 *    to photorealistically reconstruct human eyes, iris, eyelashes, lips, teeth, and natural skin pores.
 * 3. Offloaded Background Web Worker:
 *    Executes ONNX Runtime Web in a background worker with WebGPU acceleration and CPU WASM fallback,
 *    keeping the main UI thread 100% responsive without browser tab freezes.
 * 4. CacheStorage / IndexedDB Model Persistence:
 *    Downloads the quantized weights once from CDN, caches permanently locally for zero-bandwidth repeats.
 * 5. Seamless Feathered Stitching:
 *    Smoothly composites the restored 512x512 facial patch back into the portrait with zero visible seams.
 */

import { NeuralWorkerClient } from './NeuralWorkerClient';

export const ORT_CDN_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.all.min.js';
export const ORT_WASM_PATH = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';

export type StudioColorGradePreset =
  | 'none'
  | 'dslr-pro'
  | 'studio-clean'
  | 'warm-glow'
  | 'cinematic'
  | 'vivid-pop';

export interface StudioColorPresetMeta {
  id: StudioColorGradePreset;
  label: string;
}

export const STUDIO_COLOR_PRESETS: StudioColorPresetMeta[] = [
  { id: 'dslr-pro', label: 'DSLR' },
  { id: 'studio-clean', label: 'Studio' },
  { id: 'warm-glow', label: 'Warm' },
  { id: 'cinematic', label: 'Cinema' },
  { id: 'vivid-pop', label: 'Vivid' },
  { id: 'none', label: 'Raw AI' },
];

export type NeuralModelKey = 'gfpgan-v14' | 'realesrgan-x4v3' | 'zerodce-lowlight' | 'nafnet-deblur';

export interface AIModelConfig {
  id: NeuralModelKey;
  name: string;
  tagline: string;
  url: string;
  sizeBytes: number;
  inputDim: number;
}

export const AI_MODEL_CONFIGS: Record<NeuralModelKey, AIModelConfig> = {
  'gfpgan-v14': {
    id: 'gfpgan-v14',
    name: 'GFPGAN v1.4 (Clean Face Prior GAN)',
    tagline: 'Quantized w16, photorealistic skin pores, natural eyes, teeth & smile',
    url: 'https://huggingface.co/opiumuseless/gfpgan-v1.4-w16/resolve/main/GFPGANv1.4-w16.onnx',
    sizeBytes: 170289207,
    inputDim: 512,
  },
  'realesrgan-x4v3': {
    id: 'realesrgan-x4v3',
    name: 'Real-ESRGAN General x4v3',
    tagline: 'Tiled 4x full-scene super-resolution for hair, clothes & background',
    url: 'https://huggingface.co/Heliosoph/realesrgan-onnx/resolve/main/realesr-general-x4v3.onnx',
    sizeBytes: 4860000,
    inputDim: 192,
  },
  'zerodce-lowlight': {
    id: 'zerodce-lowlight',
    name: 'Zero-DCE++ Low-Light AI',
    tagline: 'Self-contained 51KB curve estimation AI to recover dark shadow faces',
    url: 'https://huggingface.co/Hawkynt/photomanager-models/resolve/main/zero-dce-pp.onnx',
    sizeBytes: 51927,
    inputDim: 768,
  },
  'nafnet-deblur': {
    id: 'nafnet-deblur',
    name: 'OpenCV NAFNet Deblur',
    tagline: 'Tiled full-scene motion & focus deblurring (Apache-2.0)',
    url: 'https://huggingface.co/opencv/deblurring_nafnet/resolve/main/deblurring_nafnet_2025may.onnx',
    sizeBytes: 91736251,
    inputDim: 256,
  },
};

export const MODEL_CACHE_NAME = 'filewala-neural-models-v1';

export interface FacePatchBox {
  x: number;
  y: number;
  width: number;
  height: number;
  eyeCenterX?: number;
  eyeCenterY?: number;
  eyeDist?: number;
  angleRad?: number;
  hasKeypoints?: boolean;
}

export class NeuralFaceEnhancer {
  private static ortInstance: any = null;
  private static sessions: Map<string, any> = new Map();
  private static workerClient: NeuralWorkerClient | null = null;
  private static mediaPipeDetector: any = null;
  private static mediaPipeLoadingPromise: Promise<any> | null = null;
  private static mediaPipeVisionModule: any = null;
  private static mediaPipeFileset: any = null;
  private static mediaPipeFilesetPromise: Promise<{ visionModule: any; vision: any } | null> | null = null;
  private static selfieSegmenter: any = null;
  private static selfieSegmenterPromise: Promise<any> | null = null;

  public static getWorkerClient(): NeuralWorkerClient | null {
    if (typeof window === 'undefined') return null;
    if (!this.workerClient || !this.workerClient.isAvailable()) {
      this.workerClient = new NeuralWorkerClient();
    }
    return this.workerClient.isAvailable() ? this.workerClient : null;
  }

  public static terminateWorker(): void {
    if (this.workerClient) {
      this.workerClient.terminate();
      this.workerClient = null;
    }
  }

  /**
   * Preloads MediaPipe BlazeFace & ONNX Runtime in background idle time
   * and automatically cleans up deprecated neural models (CodeFormer ~377MB)
   */
  public static preload(): void {
    if (typeof window === 'undefined') return;
    try {
      this.purgeLegacyModels().catch(() => {});
      this.getMediaPipeDetector().catch(() => {});
      this.loadOrt().catch(() => {});
    } catch (e) {
      // ignore
    }
  }

  /**
   * Automatically purges deprecated model weights (e.g. CodeFormer 376.9MB) from
   * CacheStorage to free up user device storage immediately.
   */
  public static async purgeLegacyModels(): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    try {
      const targetCaches = [MODEL_CACHE_NAME, 'filewalatool-face-models-v1'];
      for (const cName of targetCaches) {
        const exists = await caches.has(cName).catch(() => false);
        if (exists) {
          const cache = await caches.open(cName);
          const requests = await cache.keys();
          for (const req of requests) {
            if (req.url.toLowerCase().includes('codeformer')) {
              await cache.delete(req);
              console.info('[NeuralFaceEnhancer] Automatically purged legacy model cache:', req.url);
            }
          }
        }
      }
    } catch {
      // Non-fatal cache sweep failure
    }
  }

  private static isHarmlessMediaPipeLog(args: unknown[]): boolean {
    const text = args.map((a) => String(a ?? '')).join(' ');
    return (
      text.includes('gl_context.cc') ||
      text.includes('OpenGL error checking is disabled') ||
      text.includes('Created TensorFlow Lite XNNPACK delegate') ||
      text.includes('inference_feedback_manager.cc')
    );
  }

  private static async withMutedMediaPipeLogs<T>(fn: () => Promise<T> | T): Promise<T> {
    if (typeof console === 'undefined') return fn();
    const origWarn = console.warn;
    const origError = console.error;
    const origInfo = console.info;
    console.warn = (...args: unknown[]) => {
      if (!this.isHarmlessMediaPipeLog(args)) origWarn.apply(console, args);
    };
    console.error = (...args: unknown[]) => {
      if (!this.isHarmlessMediaPipeLog(args)) origError.apply(console, args);
    };
    console.info = (...args: unknown[]) => {
      if (!this.isHarmlessMediaPipeLog(args)) origInfo.apply(console, args);
    };
    try {
      return await fn();
    } finally {
      console.warn = origWarn;
      console.error = origError;
      console.info = origInfo;
    }
  }

  private static async getMediaPipeVision(): Promise<{ visionModule: any; vision: any } | null> {
    if (this.mediaPipeVisionModule && this.mediaPipeFileset) {
      return { visionModule: this.mediaPipeVisionModule, vision: this.mediaPipeFileset };
    }
    if (typeof window === 'undefined') return null;
    if (this.mediaPipeFilesetPromise) return this.mediaPipeFilesetPromise;

    this.mediaPipeFilesetPromise = (async () => {
      try {
        const dynamicImport = new Function('url', 'return import(url)');
        const visionModule = await dynamicImport(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'
        );
        const vision = await this.withMutedMediaPipeLogs(() =>
          visionModule.FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
          )
        );
        this.mediaPipeVisionModule = visionModule;
        this.mediaPipeFileset = vision;
        return { visionModule, vision };
      } catch (e) {
        console.warn('[NeuralFaceEnhancer] MediaPipe WASM load skipped:', e);
        return null;
      } finally {
        this.mediaPipeFilesetPromise = null;
      }
    })();

    return this.mediaPipeFilesetPromise;
  }

  /**
   * Initializes MediaPipe BlazeFace short range detector via dynamic CDN import (CPU WASM avoids noisy WebGL/OpenGL warnings)
   */
  private static async getMediaPipeDetector(): Promise<any> {
    if (this.mediaPipeDetector) return this.mediaPipeDetector;
    if (typeof window === 'undefined') return null;
    if (this.mediaPipeLoadingPromise) return this.mediaPipeLoadingPromise;

    this.mediaPipeLoadingPromise = (async () => {
      try {
        const loaded = await this.getMediaPipeVision();
        if (!loaded) return null;
        const { visionModule, vision } = loaded;
        const modelAssetPath =
          'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

        this.mediaPipeDetector = await this.withMutedMediaPipeLogs(() =>
          visionModule.FaceDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate: 'CPU' },
            runningMode: 'IMAGE',
            minDetectionConfidence: 0.35,
          })
        );
        return this.mediaPipeDetector;
      } catch (e) {
        console.warn('[NeuralFaceEnhancer] MediaPipe loader skipped, using smart Canvas fallback:', e);
        return null;
      } finally {
        this.mediaPipeLoadingPromise = null;
      }
    })();

    return this.mediaPipeLoadingPromise;
  }

  /**
   * Initializes lightweight ~250KB MediaPipe Selfie Segmenter for instant (<300ms) portrait background removal.
   */
  private static async getSelfieSegmenter(): Promise<any> {
    if (this.selfieSegmenter) return this.selfieSegmenter;
    if (typeof window === 'undefined') return null;
    if (this.selfieSegmenterPromise) return this.selfieSegmenterPromise;

    this.selfieSegmenterPromise = (async () => {
      try {
        const loaded = await this.getMediaPipeVision();
        if (!loaded) return null;
        const { visionModule, vision } = loaded;
        const modelAssetPath =
          'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

        this.selfieSegmenter = await this.withMutedMediaPipeLogs(() =>
          visionModule.ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate: 'CPU' },
            runningMode: 'IMAGE',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          })
        );
        return this.selfieSegmenter;
      } catch (e) {
        console.warn('[NeuralFaceEnhancer] SelfieSegmenter skipped:', e);
        return null;
      } finally {
        this.selfieSegmenterPromise = null;
      }
    })();

    return this.selfieSegmenterPromise;
  }

  /**
   * Ultra-fast portrait segmentation (~250KB TFLite model, 0.2-0.4s) returning a full-size soft alpha mask canvas.
   * Returns null if unavailable or if no portrait subject is detected so caller can fall back to BRIA RMBG-1.4.
   */
  public static async segmentPortraitFast(
    source: HTMLImageElement | HTMLCanvasElement,
    outW?: number,
    outH?: number
  ): Promise<HTMLCanvasElement | null> {
    const srcW = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const srcH = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    const targetW = outW || srcW;
    const targetH = outH || srcH;
    if (!srcW || !srcH || !targetW || !targetH) return null;

    try {
      const segmenter = await this.getSelfieSegmenter();
      if (!segmenter) return null;

      const segResult = await this.withMutedMediaPipeLogs(() => segmenter.segment(source));
      const masks = segResult?.confidenceMasks;
      if (!masks || masks.length === 0) {
        segResult?.close?.();
        return null;
      }

      const mask = masks[masks.length - 1];
      const probs: Float32Array = mask.getAsFloat32Array();
      const mw: number = mask.width || srcW;
      const mh: number = mask.height || srcH;

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = mw;
      rawCanvas.height = mh;
      const rctx = rawCanvas.getContext('2d');
      if (!rctx) {
        mask.close?.();
        segResult?.close?.();
        return null;
      }

      const imgData = rctx.createImageData(mw, mh);
      const d32 = new Uint32Array(imgData.data.buffer);
      let fgCount = 0;

      for (let i = 0; i < probs.length; i++) {
        const p = probs[i];
        if (p > 0.5) fgCount++;
        // Smooth matte ramp trims faint halo around shoulders & hair
        const alpha = p <= 0.2 ? 0 : p >= 0.72 ? 255 : Math.round(((p - 0.2) / 0.52) * 255);
        d32[i] = (alpha << 24) | 0x00ffffff;
      }

      mask.close?.();
      segResult?.close?.();

      const fgRatio = fgCount / Math.max(1, probs.length);
      if (fgRatio < 0.03 || fgRatio > 0.97) {
        rawCanvas.width = 0;
        rawCanvas.height = 0;
        return null;
      }

      rctx.putImageData(imgData, 0, 0);

      const fullMask = document.createElement('canvas');
      fullMask.width = targetW;
      fullMask.height = targetH;
      const fctx = fullMask.getContext('2d');
      if (!fctx) {
        rawCanvas.width = 0;
        rawCanvas.height = 0;
        return null;
      }
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(rawCanvas, 0, 0, targetW, targetH);
      rawCanvas.width = 0;
      rawCanvas.height = 0;
      return fullMask;
    } catch {
      return null;
    }
  }

  /**
   * Detects facial landmark alignment with MediaPipe BlazeFace (or smart Canvas centroid)
   */
  private static parseMediaPipeDetection(
    detection: any,
    w: number,
    h: number
  ): FacePatchBox | null {
    const bb = detection?.boundingBox;
    const kps = detection?.keypoints;

    if (kps && kps.length >= 2 && kps[0] && kps[1]) {
      const eye0X = kps[0].x > 1.0 ? kps[0].x : kps[0].x * w;
      const eye0Y = kps[0].y > 1.0 ? kps[0].y : kps[0].y * h;
      const eye1X = kps[1].x > 1.0 ? kps[1].x : kps[1].x * w;
      const eye1Y = kps[1].y > 1.0 ? kps[1].y : kps[1].y * h;
      const eyeCenterX = (eye0X + eye1X) / 2;
      const eyeCenterY = (eye0Y + eye1Y) / 2;
      const dx = eye1X - eye0X;
      const dy = eye1Y - eye0Y;
      const eyeDist = Math.max(20, Math.hypot(dx, dy));
      const angleRad = Math.atan2(dy, dx);

      const bx = bb ? bb.originX : eyeCenterX - eyeDist * 1.2;
      const by = bb ? bb.originY : eyeCenterY - eyeDist * 0.8;
      const bw = bb ? bb.width : eyeDist * 2.4;
      const bh = bb ? bb.height : eyeDist * 2.8;

      return {
        x: Math.round(bx),
        y: Math.round(by),
        width: Math.round(bw),
        height: Math.round(bh),
        eyeCenterX,
        eyeCenterY,
        eyeDist,
        angleRad,
        hasKeypoints: true,
      };
    }

    if (bb && bb.width > 20 && bb.height > 20) {
      const eyeCenterX = bb.originX + bb.width / 2;
      const eyeCenterY = bb.originY + bb.height * 0.35;
      const eyeDist = Math.max(20, bb.width * 0.38);

      return {
        x: Math.round(bb.originX),
        y: Math.round(bb.originY),
        width: Math.round(bb.width),
        height: Math.round(bb.height),
        eyeCenterX,
        eyeCenterY,
        eyeDist,
        angleRad: 0,
        hasKeypoints: false,
      };
    }

    return null;
  }

  /**
   * Detects all faces in an image (up to maxFaces), sorted largest-first.
   */
  public static async detectAllFaceBoxes(
    source: HTMLImageElement | HTMLCanvasElement,
    maxFaces = 8
  ): Promise<FacePatchBox[]> {
    const w = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const h = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    if (!w || !h) {
      return [this.estimateFaceBoundingBox(source)];
    }

    try {
      const detector = await this.getMediaPipeDetector();
      if (detector) {
        const detections = await this.withMutedMediaPipeLogs(() => detector.detect(source));
        if (detections && detections.detections && detections.detections.length > 0) {
          const parsed = detections.detections
            .map((d: any) => this.parseMediaPipeDetection(d, w, h))
            .filter((b: FacePatchBox | null): b is FacePatchBox => b !== null);

          if (parsed.length > 0) {
            parsed.sort((a: FacePatchBox, b: FacePatchBox) => b.width * b.height - a.width * a.height);
            return parsed.slice(0, maxFaces);
          }
        }

        // Retry on a 25% padded + contrast-boosted canvas for tight-cropped or heavily blurred faces
        const detScale = Math.min(1, 384 / Math.max(w, h));
        const scaledW = Math.max(32, Math.round(w * detScale));
        const scaledH = Math.max(32, Math.round(h * detScale));
        const padX = Math.round(scaledW * 0.25);
        const padY = Math.round(scaledH * 0.25);
        const detCanvas = document.createElement('canvas');
        detCanvas.width = scaledW + padX * 2;
        detCanvas.height = scaledH + padY * 2;
        const dctx = detCanvas.getContext('2d');
        if (dctx) {
          dctx.fillStyle = '#18181b';
          dctx.fillRect(0, 0, detCanvas.width, detCanvas.height);
          dctx.filter = 'contrast(1.25) brightness(1.05)';
          dctx.drawImage(source, padX, padY, scaledW, scaledH);
          dctx.filter = 'none';

          const retryDetections = await this.withMutedMediaPipeLogs(() => detector.detect(detCanvas));
          if (retryDetections && retryDetections.detections && retryDetections.detections.length > 0) {
            const parsedRetry = retryDetections.detections
              .map((d: any) => this.parseMediaPipeDetection(d, detCanvas.width, detCanvas.height))
              .filter((b: FacePatchBox | null): b is FacePatchBox => b !== null)
              .map((b: FacePatchBox) => ({
                ...b,
                x: Math.round((b.x - padX) / detScale),
                y: Math.round((b.y - padY) / detScale),
                width: Math.round(b.width / detScale),
                height: Math.round(b.height / detScale),
                eyeCenterX: b.eyeCenterX !== undefined ? (b.eyeCenterX - padX) / detScale : undefined,
                eyeCenterY: b.eyeCenterY !== undefined ? (b.eyeCenterY - padY) / detScale : undefined,
                eyeDist: b.eyeDist !== undefined ? b.eyeDist / detScale : undefined,
              }));

            if (parsedRetry.length > 0) {
              detCanvas.width = 0;
              detCanvas.height = 0;
              parsedRetry.sort((a: FacePatchBox, b: FacePatchBox) => b.width * b.height - a.width * a.height);
              return parsedRetry.slice(0, maxFaces);
            }
          }
        }
        detCanvas.width = 0;
        detCanvas.height = 0;
      }
    } catch (err) {
      console.warn('[NeuralFaceEnhancer] MediaPipe multi-face detection skipped:', err);
    }

    return [this.estimateFaceBoundingBox(source)];
  }

  public static async detectFaceBox(
    source: HTMLImageElement | HTMLCanvasElement
  ): Promise<FacePatchBox> {
    const boxes = await this.detectAllFaceBoxes(source, 1);
    return boxes[0];
  }

  /**
   * Loads ONNX Runtime Web from CDN dynamically (Zero initial bundle bloat)
   */
  public static async loadOrt(): Promise<any> {
    if (typeof window === 'undefined') return null;
    if ((window as any).ort) {
      this.ortInstance = (window as any).ort;
      return this.ortInstance;
    }

    if (this.ortInstance) return this.ortInstance;

    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${ORT_CDN_URL}"]`);
      if (existing) {
        let elapsed = 0;
        const interval = setInterval(() => {
          elapsed += 50;
          if ((window as any).ort) {
            clearInterval(interval);
            this.ortInstance = (window as any).ort;
            resolve(this.ortInstance);
          } else if (elapsed >= 20000) {
            clearInterval(interval);
            reject(new Error('Timed out waiting for ONNX Runtime Web script'));
          }
        }, 50);
        existing.addEventListener('error', () => {
          clearInterval(interval);
          reject(new Error('Failed to load ONNX Runtime Web script'));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = ORT_CDN_URL;
      script.async = true;
      script.onload = () => {
        const ort = (window as any).ort;
        if (ort) {
          ort.env.wasm.wasmPaths = ORT_WASM_PATH;
          const isIsolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
          ort.env.wasm.numThreads = isIsolated
            ? Math.min(4, typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2)
            : 1;
          ort.env.wasm.proxy = false;
          this.ortInstance = ort;
          resolve(ort);
        } else {
          reject(new Error('Failed to bind window.ort'));
        }
      };
      script.onerror = () => reject(new Error('Failed to load ONNX Runtime Web from CDN'));
      document.head.appendChild(script);
    });
  }

  /**
   * Retrieves model ArrayBuffer from local CacheStorage (permanent client cache)
   * or streams download from CDN with progress tracking.
   */
  public static async getModelBuffer(
    modelUrl: string,
    onProgress?: (percent: number, status: string) => void
  ): Promise<ArrayBuffer> {
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await caches.open(MODEL_CACHE_NAME);
        const cachedRes = await cache.match(modelUrl);
        if (cachedRes) {
          if (onProgress) onProgress(30, 'Loaded AI weights from local cache');
          return await cachedRes.arrayBuffer();
        }

        if (onProgress) onProgress(10, 'Downloading quantized model from CDN...');
        const response = await fetch(modelUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status} fetching model`);

        const contentLength = response.headers.get('content-length');
        const total = contentLength ? parseInt(contentLength, 10) : 0;

        if (!response.body || total === 0) {
          const buffer = await response.arrayBuffer();
          await cache.put(modelUrl, new Response(buffer));
          return buffer;
        }

        const reader = response.body.getReader();
        let received = 0;
        const chunks: Uint8Array[] = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          const pct = Math.min(55, 10 + Math.round((received / total) * 45));
          if (onProgress) {
            const mb = (received / (1024 * 1024)).toFixed(1);
            const totalMb = (total / (1024 * 1024)).toFixed(1);
            onProgress(pct, `Downloading Face Model (${mb} / ${totalMb} MB)...`);
          }
        }

        const combined = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          combined.set(chunk, offset);
          offset += chunk.length;
        }

        const arrayBuffer = combined.buffer;
        await cache.put(modelUrl, new Response(arrayBuffer));
        if (onProgress) onProgress(60, 'Model cached locally');
        return arrayBuffer;
      } catch (err) {
        console.warn('CacheStorage read failed, falling back to direct network fetch:', err);
      }
    }

    const res = await fetch(modelUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching model ${modelUrl}`);
    return await res.arrayBuffer();
  }

  /**
   * Initializes or reuses ONNX InferenceSession with WebGPU -> WASM fallback
   */
  public static async getSession(
    modelKey: NeuralModelKey,
    hasWebGPU: boolean,
    onProgress?: (percent: number, status: string) => void
  ): Promise<any> {
    const config = AI_MODEL_CONFIGS[modelKey];
    const sessionKey = `${modelKey}_${hasWebGPU ? 'gpu' : 'wasm'}`;

    if (this.sessions.has(sessionKey)) {
      return this.sessions.get(sessionKey);
    }

    const ort = await this.loadOrt();
    const modelBuffer = await this.getModelBuffer(config.url, onProgress);

    if (onProgress) {
      onProgress(65, hasWebGPU ? 'Compiling WebGPU AI Shaders...' : 'Initializing WASM Threads...');
    }

    let session: any = null;
    const wasmBackupBuffer = modelBuffer.slice(0);

    if (hasWebGPU) {
      try {
        session = await ort.InferenceSession.create(modelBuffer, {
          executionProviders: ['webgpu', 'wasm'],
          graphOptimizationLevel: 'basic',
        });
      } catch (gpuErr) {
        console.warn('WebGPU execution provider failed, falling back to WASM:', gpuErr);
      }
    }

    if (!session) {
      session = await ort.InferenceSession.create(wasmBackupBuffer, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'basic',
      });
    }

    this.sessions.set(sessionKey, session);
    return session;
  }

  /**
   * Canvas-based connected-component skin cluster localization (Zero-network fallback).
   * Accurately separates the upper head region from neck/arms/background so both close-up selfies
   * and distant portraits estimate true face scale and eye position.
   */
  public static estimateFaceBoundingBox(
    img: HTMLImageElement | HTMLCanvasElement
  ): FacePatchBox {
    const w = 'naturalWidth' in img ? img.naturalWidth || img.width : img.width;
    const h = 'naturalHeight' in img ? img.naturalHeight || img.height : img.height;
    if (!w || !h) {
      return {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        eyeCenterX: 50,
        eyeCenterY: 38,
        eyeDist: 40,
        angleRad: 0,
        hasKeypoints: false,
      };
    }

    const sampleW = Math.min(192, Math.max(32, w));
    const sampleH = Math.max(32, Math.round((h * sampleW) / Math.max(1, w)));
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const headW = Math.round(Math.min(w, h) * 0.55);
      return {
        x: Math.round((w - headW) / 2),
        y: Math.round(h * 0.16),
        width: headW,
        height: headW,
        eyeCenterX: w / 2,
        eyeCenterY: h * 0.38,
        eyeDist: Math.max(16, headW * 0.4),
        angleRad: 0,
        hasKeypoints: false,
      };
    }

    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
    canvas.width = 0;
    canvas.height = 0;

    const totalPixels = sampleW * sampleH;
    const skin = new Uint8Array(totalPixels);

    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        const p = y * sampleW + x;
        const idx = p * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        if (r > 60 && g > 35 && b > 20 && r > g && r > b && r - g >= 10 && r - b >= 15) {
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          if (cb >= 74 && cb <= 132 && cr >= 130 && cr <= 178) {
            skin[p] = 1;
          }
        }
      }
    }

    // Connected-component clustering to isolate the highest-scoring face blob
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    const minArea = Math.max(24, Math.floor(totalPixels * 0.008));

    interface BlobStats {
      area: number;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      sumX: number;
      sumY: number;
      score: number;
    }

    let bestBlob: BlobStats | null = null;

    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        const start = y * sampleW + x;
        if (!skin[start] || visited[start]) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        visited[start] = 1;

        let area = 0;
        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;
        let sumX = 0;
        let sumY = 0;

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % sampleW;
          const cy = (cur / sampleW) | 0;
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          sumX += cx;
          sumY += cy;

          if (cx + 1 < sampleW && skin[cur + 1] && !visited[cur + 1]) {
            visited[cur + 1] = 1;
            queue[tail++] = cur + 1;
          }
          if (cx - 1 >= 0 && skin[cur - 1] && !visited[cur - 1]) {
            visited[cur - 1] = 1;
            queue[tail++] = cur - 1;
          }
          if (cy + 1 < sampleH && skin[cur + sampleW] && !visited[cur + sampleW]) {
            visited[cur + sampleW] = 1;
            queue[tail++] = cur + sampleW;
          }
          if (cy - 1 >= 0 && skin[cur - sampleW] && !visited[cur - sampleW]) {
            visited[cur - sampleW] = 1;
            queue[tail++] = cur - sampleW;
          }
        }

        if (area < minArea) continue;

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        // Skip full-frame warm walls covering > 60% width & > 75% height unless no better candidate
        const normArea = area / totalPixels;
        const cyNorm = sumY / area / sampleH;
        const cxNorm = sumX / area / sampleW;
        const upperBonus = cyNorm <= 0.65 ? 1.4 - cyNorm * 0.6 : 0.4;
        const centerBonus = 1.15 - Math.abs(cxNorm - 0.5) * 0.6;
        const aspect = bw / Math.max(1, bh);
        const shapeBonus = aspect >= 0.45 && aspect <= 1.5 ? 1.25 : 0.6;
        const wallPenalty = normArea > 0.45 ? 0.35 : 1.0;

        const score = Math.sqrt(normArea) * upperBonus * centerBonus * shapeBonus * wallPenalty;
        if (!bestBlob || score > bestBlob.score) {
          bestBlob = { area, minX, maxX, minY, maxY, sumX, sumY, score };
        }
      }
    }

    if (!bestBlob) {
      const headW = Math.round(Math.min(w, h) * 0.55);
      return {
        x: Math.round((w - headW) / 2),
        y: Math.round(h * 0.16),
        width: headW,
        height: headW,
        eyeCenterX: w / 2,
        eyeCenterY: h * 0.38,
        eyeDist: Math.max(16, headW * 0.4),
        angleRad: 0,
        hasKeypoints: false,
      };
    }

    const scaleX = w / sampleW;
    const scaleY = h / sampleH;
    const rawW = (bestBlob.maxX - bestBlob.minX + 1) * scaleX;
    const rawH = (bestBlob.maxY - bestBlob.minY + 1) * scaleY;
    // If skin blob includes connected neck/chest, cap head height relative to head width
    const headH = Math.min(rawH, rawW * 1.4);
    const headW = Math.min(rawW, headH * 1.1);
    const headX = bestBlob.minX * scaleX + (rawW - headW) / 2;
    const headY = bestBlob.minY * scaleY;

    const eyeCenterX = (bestBlob.sumX / bestBlob.area) * scaleX;
    const eyeCenterY = headY + headH * 0.38;
    const eyeDist = Math.max(12, headW * 0.42);

    return {
      x: Math.max(0, Math.round(headX)),
      y: Math.max(0, Math.round(headY)),
      width: Math.round(headW),
      height: Math.round(headH),
      eyeCenterX,
      eyeCenterY,
      eyeDist,
      angleRad: 0,
      hasKeypoints: false,
    };
  }

  /**
   * Executes 100% Client-Side Generative Face Prior Restoration (GFPGAN v1.4)
   * 1. MediaPipe Face Extraction crops the 512x512 face patch (keeps RAM < 100MB).
   * 2. Offloads to background Web Worker using WebGPU / WASM.
   * 3. Seamlessly blends 512x512 photorealistic face back into the portrait.
   */
  public static async restoreFacePatch(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      modelKey?: NeuralModelKey;
      hasWebGPU?: boolean;
      blendStrength?: number; // 0 to 1
      faceBox?: FacePatchBox;
      disableUpscale?: boolean;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    const {
      modelKey = 'gfpgan-v14',
      hasWebGPU = false,
      blendStrength = 1.0,
      disableUpscale = false,
      onProgress,
    } = options;

    const w = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const h = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;

    // 1. Detect face bounding box via MediaPipe (with Canvas fallback)
    if (onProgress) onProgress(5, 'Detecting facial landmarks & eye alignment...');
    const box = options.faceBox || (await this.detectFaceBox(source));
    const config = AI_MODEL_CONFIGS[modelKey];

    // Canonical FFHQ target landmark position (512x512)
    const patchInputDim = 512;
    const targetEyeX = 256.0;
    const targetEyeY = 240.0;
    const targetEyeDist = 126.0;

    const eyeCenterX = box.eyeCenterX ?? (box.x + box.width / 2);
    const eyeCenterY = box.eyeCenterY ?? (box.y + box.height * 0.35);
    const eyeDist = Math.max(20, box.eyeDist ?? (box.width * 0.38));
    const angleRad = box.angleRad ?? 0;

    const scale = targetEyeDist / eyeDist;

    if (onProgress) {
      onProgress(8, 'Aligning facial features to FFHQ canonical prior...');
    }

    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = patchInputDim;
    patchCanvas.height = patchInputDim;
    const pctx = patchCanvas.getContext('2d');
    if (!pctx) throw new Error('Failed to create patch canvas context');

    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = 'high';

    // 1. Fill background with blurred source image so outer margins look natural
    pctx.save();
    pctx.filter = 'blur(20px)';
    pctx.drawImage(source, 0, 0, patchInputDim, patchInputDim);
    pctx.restore();

    // 2. Draw source image aligned to canonical FFHQ coordinates
    pctx.save();
    pctx.translate(targetEyeX, targetEyeY);
    if (Math.abs(angleRad) > 0.03 && Math.abs(angleRad) < 0.6) {
      pctx.rotate(-angleRad);
    }
    pctx.scale(scale, scale);
    pctx.translate(-eyeCenterX, -eyeCenterY);
    pctx.drawImage(source, 0, 0);
    pctx.restore();

    const patchData = pctx.getImageData(0, 0, patchInputDim, patchInputDim).data;
    let restoredPatchCanvas: HTMLCanvasElement | null = null;
    let outPatchW = patchInputDim;
    let outPatchH = patchInputDim;

    // 2. Offload to dedicated Web Worker to keep main UI thread 100% responsive
    const worker = this.getWorkerClient();

    if (worker) {
      try {
        const patchBufferCopy = patchData.buffer.slice(0);
        const res = await worker.restorePatch({
          patchBuffer: patchBufferCopy,
          patchDim: patchInputDim,
          modelKey: modelKey,
          modelUrl: config.url,
          hasWebGPU: hasWebGPU,
          onProgress: onProgress,
        });

        outPatchW = res.width;
        outPatchH = res.height;

        restoredPatchCanvas = document.createElement('canvas');
        restoredPatchCanvas.width = outPatchW;
        restoredPatchCanvas.height = outPatchH;
        const rctx = restoredPatchCanvas.getContext('2d');
        if (rctx) {
          const restoredImgData = new ImageData(
            new Uint8ClampedArray(res.buffer),
            outPatchW,
            outPatchH
          );
          rctx.putImageData(restoredImgData, 0, 0);
        }
      } catch (workerErr) {
        console.warn('[NeuralFaceEnhancer] Worker run failed, attempting in-thread fallback:', workerErr);
        restoredPatchCanvas = null;
      }
    }

    // 3. In-thread fallback if Worker is unavailable or failed
    if (!restoredPatchCanvas) {
      const isMobile =
        typeof navigator !== 'undefined' &&
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      if (isMobile) {
        throw new Error(
          'Mobile memory limit reached for heavy deep neural model. Please use the high-performance Smart AI filters.'
        );
      }
      const planeSize = patchInputDim * patchInputDim;
      const plane2 = planeSize * 2;
      const float32Data = new Float32Array(3 * planeSize);
      const inv1275 = 1.0 / 127.5;

      for (let i = 0; i < planeSize; i++) {
        const idx = i * 4;
        float32Data[i] = patchData[idx] * inv1275 - 1.0;
        float32Data[planeSize + i] = patchData[idx + 1] * inv1275 - 1.0;
        float32Data[plane2 + i] = patchData[idx + 2] * inv1275 - 1.0;
      }

      const session = await this.getSession(modelKey, hasWebGPU, onProgress);
      const ort = this.ortInstance;
      const inputTensor = new ort.Tensor('float32', float32Data, [1, 3, patchInputDim, patchInputDim]);

      if (onProgress) {
        onProgress(75, hasWebGPU ? 'Reconstructing facial prior via WebGPU...' : 'Reconstructing facial prior via WASM CPU...');
      }

      const inputName = session.inputNames[0];
      const outputName = session.outputNames[0];
      const feeds: Record<string, any> = { [inputName]: inputTensor };

      if (session.inputNames.length > 1) {
        for (let k = 1; k < session.inputNames.length; k++) {
          feeds[session.inputNames[k]] = new ort.Tensor('float64', new Float64Array([0.7]), [1]);
        }
      }

      const runWithTensorTypeFallback = async (sess: any, fds: any) => {
        try {
          return await sess.run(fds);
        } catch (err: any) {
          const errMsg = (err && err.message) || String(err);
          if (errMsg.includes('expected: (tensor(double))') || errMsg.includes('expected: (tensor(float))')) {
            const needDouble = errMsg.includes('expected: (tensor(double))');
            for (let k = 1; k < sess.inputNames.length; k++) {
              const name = sess.inputNames[k];
              fds[name] = needDouble
                ? new ort.Tensor('float64', new Float64Array([0.7]), [1])
                : new ort.Tensor('float32', new Float32Array([0.7]), [1]);
            }
            return await sess.run(fds);
          }
          throw err;
        }
      };

      let results: any = null;
      try {
        results = await runWithTensorTypeFallback(session, feeds);
      } catch (gpuErr: any) {
        console.warn('[NeuralFaceEnhancer] WebGPU run failed, falling back to WASM CPU:', gpuErr);
        if (onProgress) {
          onProgress(78, 'WebGPU limit reached, switching to CPU WebAssembly fallback...');
        }
        const wasmSession = await this.getSession(modelKey, false, onProgress);
        results = await runWithTensorTypeFallback(wasmSession, feeds);
      }

      // Intelligently locate the face image tensor among all returned outputs
      let outputTensor: any = null;
      if (results['output']) outputTensor = results['output'];
      else if (results['y']) outputTensor = results['y'];
      else if (results['graph_output_cast_0']) outputTensor = results['graph_output_cast_0'];

      if (!outputTensor) {
        for (const outKey in results) {
          const cand = results[outKey];
          if (cand && cand.data && cand.data.length >= patchInputDim * patchInputDim * 3) {
            outputTensor = cand;
            break;
          }
        }
      }

      if (!outputTensor) {
        outputTensor = results[session.outputNames[0]];
      }

      const outData = outputTensor.data as Float32Array;
      const dims = (outputTensor.dims || []) as number[];

      let isNHWC = false;
      if (dims && dims.length === 4) {
        if (dims[3] === 3) {
          isNHWC = true;
          outPatchH = dims[1];
          outPatchW = dims[2];
        } else if (dims[1] === 3) {
          isNHWC = false;
          outPatchH = dims[2];
          outPatchW = dims[3];
        }
      }

      let minVal = 999999;
      let maxVal = -999999;
      const sampleStep = Math.max(1, Math.floor(outData.length / 4096));
      for (let m = 0; m < outData.length; m += sampleStep) {
        const val = outData[m];
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      }

      const isMinusOne = minVal < -0.15;
      const isZeroOne = !isMinusOne && maxVal <= 2.0;

      const toU8 = (v: number): number => {
        let px: number;
        if (isMinusOne) {
          px = Math.round((v + 1.0) * 127.5);
        } else if (isZeroOne) {
          px = Math.round(v * 255.0);
        } else {
          px = Math.round(v);
        }
        return px < 0 ? 0 : px > 255 ? 255 : px;
      };

      restoredPatchCanvas = document.createElement('canvas');
      restoredPatchCanvas.width = outPatchW;
      restoredPatchCanvas.height = outPatchH;
      const rctx = restoredPatchCanvas.getContext('2d');
      if (!rctx) throw new Error('Failed to create restored patch context');

      const restoredImgData = rctx.createImageData(outPatchW, outPatchH);
      const rPixels = restoredImgData.data;
      const totalPixels = outPatchW * outPatchH;

      const unpackPlanar = (target: Uint8ClampedArray) => {
        const pSize = totalPixels;
        for (let i = 0; i < pSize; i++) {
          const d = i * 4;
          target[d]     = toU8(outData[i]);
          target[d + 1] = toU8(outData[pSize + i]);
          target[d + 2] = toU8(outData[pSize * 2 + i]);
          target[d + 3] = 255;
        }
      };

      const unpackInterleaved = (target: Uint8ClampedArray) => {
        for (let i = 0; i < totalPixels; i++) {
          const s = i * 3;
          const d = i * 4;
          target[d]     = toU8(outData[s]);
          target[d + 1] = toU8(outData[s + 1]);
          target[d + 2] = toU8(outData[s + 2]);
          target[d + 3] = 255;
        }
      };

      const measureStripes = (target: Uint8ClampedArray): number => {
        const sampleYStart = Math.round(outPatchH * 0.35);
        const sampleYEnd = Math.round(outPatchH * 0.65);
        let horizGrad = 0;
        let vertGrad = 0;
        let count = 0;

        for (let y = sampleYStart; y < sampleYEnd; y += 4) {
          for (let x = 64; x < outPatchW - 64; x += 4) {
            const idx = (y * outPatchW + x) * 4;
            const idxRight = (y * outPatchW + (x + 1)) * 4;
            const idxDown = ((y + 1) * outPatchW + x) * 4;

            const lum = 0.299 * target[idx] + 0.587 * target[idx + 1] + 0.114 * target[idx + 2];
            const lumRight = 0.299 * target[idxRight] + 0.587 * target[idxRight + 1] + 0.114 * target[idxRight + 2];
            const lumDown = 0.299 * target[idxDown] + 0.587 * target[idxDown + 1] + 0.114 * target[idxDown + 2];

            horizGrad += Math.abs(lum - lumRight);
            vertGrad += Math.abs(lum - lumDown);
            count++;
          }
        }
        if (count === 0) return 1.0;
        const avgH = horizGrad / count;
        const avgV = vertGrad / count;
        if (avgV < 1.0) return avgH > 10.0 ? 99.0 : 1.0;
        return avgH / avgV;
      };

      if (isNHWC) {
        unpackInterleaved(rPixels);
      } else {
        unpackPlanar(rPixels);
        const stripeRatio = measureStripes(rPixels);
        if (stripeRatio > 3.5) {
          const altPixels = new Uint8ClampedArray(totalPixels * 4);
          unpackInterleaved(altPixels);
          const altRatio = measureStripes(altPixels);
          if (altRatio < stripeRatio) {
            rPixels.set(altPixels);
          }
        }
      }

      rctx.putImageData(restoredImgData, 0, 0);
    }

    if (onProgress) onProgress(95, 'Blending photorealistic face onto portrait...');

    // 4. Construct Final Output Canvas
    const isMobileDevice =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const maxAllowedDim = isMobileDevice ? 2048 : 4096;
    const naturalTargetScale = disableUpscale ? 1 : isMobileDevice ? 1 : 2;
    const targetScale = disableUpscale
      ? 1
      : (Math.max(w, h) * naturalTargetScale > maxAllowedDim)
        ? Math.max(1, maxAllowedDim / Math.max(w, h))
        : naturalTargetScale;

    const finalW = Math.round(w * targetScale);
    const finalH = Math.round(h * targetScale);
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = finalW;
    outputCanvas.height = finalH;
    const octx = outputCanvas.getContext('2d');
    if (!octx) throw new Error('Failed to create final output context');

    // First paint base image with high-quality smoothing
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(source, 0, 0, finalW, finalH);

    // 2. Prepare feathered alpha mask for the restored face patch
    const featherCanvas = document.createElement('canvas');
    featherCanvas.width = outPatchW;
    featherCanvas.height = outPatchH;
    const fctx = featherCanvas.getContext('2d');
    if (fctx) {
      fctx.drawImage(restoredPatchCanvas, 0, 0);

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = outPatchW;
      maskCanvas.height = outPatchH;
      const mctx = maskCanvas.getContext('2d');
      if (mctx) {
        mctx.save();
        mctx.scale(outPatchW / 512, outPatchH / 512);
        // The face in FFHQ 512x512 is centered at (256, 285)
        mctx.translate(targetEyeX, targetEyeY + 45); // (256, 285)
        mctx.scale(1.0, 1.15); // Elliptical human face shape
        const grad = mctx.createRadialGradient(0, 0, 140, 0, 0, 215);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.75, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        mctx.fillStyle = grad;
        mctx.fillRect(-256, -256, 512, 512);
        mctx.restore();

        fctx.globalCompositeOperation = 'destination-in';
        fctx.drawImage(maskCanvas, 0, 0);
        fctx.globalCompositeOperation = 'source-over';
      }
      maskCanvas.width = 0;
      maskCanvas.height = 0;
    }

    // 3. Blend feathered patch back onto outputCanvas using exact inverse affine transform
    octx.save();
    octx.scale(targetScale, targetScale);
    octx.translate(eyeCenterX, eyeCenterY);
    if (Math.abs(angleRad) > 0.03 && Math.abs(angleRad) < 0.6) {
      octx.rotate(angleRad);
    }
    octx.scale(1 / scale, 1 / scale);
    octx.translate(-targetEyeX, -targetEyeY);

    if (outPatchW !== patchInputDim) {
      const patchNormScale = patchInputDim / outPatchW;
      octx.scale(patchNormScale, patchNormScale);
    }

    octx.globalAlpha = Math.max(0, Math.min(1, blendStrength));
    octx.drawImage(featherCanvas, 0, 0);
    octx.restore();

    // Clean up intermediate patch and mask canvases to prevent mobile memory leaks
    try {
      patchCanvas.width = 0;
      patchCanvas.height = 0;
      featherCanvas.width = 0;
      featherCanvas.height = 0;
      if (restoredPatchCanvas) {
        restoredPatchCanvas.width = 0;
        restoredPatchCanvas.height = 0;
      }
    } catch {
      // ignore
    }

    if (onProgress) onProgress(100, 'Studio-Grade Face Restoration Complete!');

    return outputCanvas;
  }

  private static yieldToMainThread(ms = 16): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private static throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      throw new DOMException('AI enhancement cancelled by user', 'AbortError');
    }
  }

  /**
   * Runs Illumination Adaptive Transformer (IAT) ONNX model in the Web Worker
   * and blends shadow recovery back onto full-res image with highlight protection.
   */
  public static async enhanceLowLight(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      hasWebGPU?: boolean;
      maxDim?: number;
      signal?: AbortSignal;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    const { hasWebGPU = false, maxDim = 768, signal, onProgress } = options;
    this.throwIfAborted(signal);

    const config = AI_MODEL_CONFIGS['zerodce-lowlight'];
    const srcW = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const srcH = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    const downScale = Math.max(srcW, srcH) > maxDim ? maxDim / Math.max(srcW, srcH) : 1;
    const workW = Math.max(64, Math.round((srcW * downScale) / 8) * 8);
    const workH = Math.max(64, Math.round((srcH * downScale) / 8) * 8);

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
    if (!wctx) throw new Error('Failed to create Low-Light work canvas');
    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(source, 0, 0, workW, workH);

    const workerClient = this.getWorkerClient();
    if (!workerClient) {
      workCanvas.width = 0;
      workCanvas.height = 0;
      throw new Error('Neural Web Worker is unavailable for Low-Light AI.');
    }

    const liftedCanvas = document.createElement('canvas');
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = srcW;
    outputCanvas.height = srcH;
    const octx = outputCanvas.getContext('2d', { willReadFrequently: true });
    if (!octx) {
      workCanvas.width = 0;
      workCanvas.height = 0;
      throw new Error('Failed to create Low-Light output canvas');
    }

    try {
      if (onProgress) onProgress(10, 'Running Zero-DCE++ Low-Light AI on dark shadows...');
      const imgData = wctx.getImageData(0, 0, workW, workH);
      const patchCopy = new Uint8ClampedArray(imgData.data).buffer;

      const res = await workerClient.restorePatch({
        patchBuffer: patchCopy,
        patchDim: Math.max(workW, workH),
        patchWidth: workW,
        patchHeight: workH,
        modelKey: config.id,
        modelUrl: config.url,
        hasWebGPU,
        inputRange: 'zero_1',
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(10 + Math.round(pct * 0.75), msg);
        },
      });

      this.throwIfAborted(signal);
      if (onProgress) onProgress(90, 'Blending shadow recovery with highlight protection...');

      const outW = res.width || workW;
      const outH = res.height || workH;
      liftedCanvas.width = outW;
      liftedCanvas.height = outH;
      const lctx = liftedCanvas.getContext('2d');
      if (lctx) {
        lctx.putImageData(new ImageData(new Uint8ClampedArray(res.buffer), outW, outH), 0, 0);
      }

      // Draw original full-res base, then draw scaled lifted image to a temp canvas for highlight-safe blend
      octx.drawImage(source, 0, 0, srcW, srcH);
      const baseData = octx.getImageData(0, 0, srcW, srcH);

      const scaledLiftCanvas = document.createElement('canvas');
      scaledLiftCanvas.width = srcW;
      scaledLiftCanvas.height = srcH;
      const slctx = scaledLiftCanvas.getContext('2d', { willReadFrequently: true });
      if (slctx) {
        slctx.imageSmoothingEnabled = true;
        slctx.imageSmoothingQuality = 'high';
        slctx.filter = 'blur(0.6px)';
        slctx.drawImage(liftedCanvas, 0, 0, srcW, srcH);
        slctx.filter = 'none';
        const liftData = slctx.getImageData(0, 0, srcW, srcH).data;
        const dst = baseData.data;

        for (let i = 0; i < dst.length; i += 4) {
          const r = dst[i];
          const g = dst[i + 1];
          const b = dst[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          // Gentle shadow-only lift (max 48% on deep shadows, 0% on well-lit faces/highlights)
          const shadowWeight = lum <= 45 ? 0.48 : lum >= 150 ? 0.0 : 0.48 * (1 - (lum - 45) / 105);
          dst[i] = Math.min(255, Math.round(r + (liftData[i] - r) * shadowWeight));
          dst[i + 1] = Math.min(255, Math.round(g + (liftData[i + 1] - g) * shadowWeight));
          dst[i + 2] = Math.min(255, Math.round(b + (liftData[i + 2] - b) * shadowWeight));
        }

        octx.putImageData(baseData, 0, 0);
      }
      scaledLiftCanvas.width = 0;
      scaledLiftCanvas.height = 0;

      if (onProgress) onProgress(100, 'Low-Light shadow recovery complete!');
      return outputCanvas;
    } catch (err) {
      outputCanvas.width = 0;
      outputCanvas.height = 0;
      throw err;
    } finally {
      workCanvas.width = 0;
      workCanvas.height = 0;
      liftedCanvas.width = 0;
      liftedCanvas.height = 0;
      workerClient.releaseSession(config.id).catch(() => {});
    }
  }

  /**
   * Restores every detected face in a portrait or group photo sequentially with cooperative yields.
   */
  public static async restoreAllFaces(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      modelKey?: NeuralModelKey;
      hasWebGPU?: boolean;
      blendStrength?: number;
      maxFaces?: number;
      disableUpscale?: boolean;
      lowLightBoost?: boolean;
      signal?: AbortSignal;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    const {
      modelKey = 'gfpgan-v14',
      hasWebGPU = false,
      blendStrength = 1.0,
      maxFaces = 8,
      disableUpscale = false,
      lowLightBoost = false,
      signal,
      onProgress,
    } = options;

    this.throwIfAborted(signal);
    let workingInput: HTMLImageElement | HTMLCanvasElement = source;
    let lowLightCanvas: HTMLCanvasElement | null = null;
    if (lowLightBoost) {
      if (onProgress) onProgress(2, 'Recovering dark shadow faces (Zero-DCE++ Low-Light AI)...');
      lowLightCanvas = await this.enhanceLowLight(source, {
        hasWebGPU,
        signal,
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(Math.round(pct * 0.16), msg);
        },
      });
      workingInput = lowLightCanvas;
    }

    if (onProgress) onProgress(lowLightBoost ? 18 : 4, 'Detecting all faces in photo...');

    const origW = 'naturalWidth' in workingInput ? workingInput.naturalWidth || workingInput.width : workingInput.width;
    const boxes = await this.detectAllFaceBoxes(workingInput, maxFaces);
    this.throwIfAborted(signal);

    let currentSource: HTMLImageElement | HTMLCanvasElement = workingInput;
    let currentOutput: HTMLCanvasElement | null = null;

    try {
      for (let i = 0; i < boxes.length; i++) {
        this.throwIfAborted(signal);
        const faceLabel = boxes.length > 1 ? `face ${i + 1} of ${boxes.length}` : 'face';
        const offsetPct = lowLightBoost ? 18 : 0;
        const rangePct = 90 - offsetPct;
        const basePct = offsetPct + Math.round((i / boxes.length) * rangePct);
        const spanPct = Math.round(rangePct / boxes.length);

        const curW =
          'naturalWidth' in currentSource
            ? currentSource.naturalWidth || currentSource.width
            : currentSource.width;
        const coordScale = curW / Math.max(1, origW);
        const rawBox = boxes[i];
        const scaledBox: FacePatchBox =
          coordScale === 1
            ? rawBox
            : {
                ...rawBox,
                x: Math.round(rawBox.x * coordScale),
                y: Math.round(rawBox.y * coordScale),
                width: Math.round(rawBox.width * coordScale),
                height: Math.round(rawBox.height * coordScale),
                eyeCenterX:
                  rawBox.eyeCenterX !== undefined ? rawBox.eyeCenterX * coordScale : undefined,
                eyeCenterY:
                  rawBox.eyeCenterY !== undefined ? rawBox.eyeCenterY * coordScale : undefined,
                eyeDist: rawBox.eyeDist !== undefined ? rawBox.eyeDist * coordScale : undefined,
              };

        const nextCanvas = await this.restoreFacePatch(currentSource, {
          modelKey,
          hasWebGPU,
          blendStrength,
          faceBox: scaledBox,
          disableUpscale: disableUpscale || i > 0,
          onProgress: (pct, stage) => {
            if (onProgress) {
              onProgress(
                Math.min(96, basePct + Math.round((pct / 100) * spanPct)),
                `Restoring ${faceLabel}: ${stage}`
              );
            }
          },
        });

        if (currentOutput && currentOutput !== source) {
          currentOutput.width = 0;
          currentOutput.height = 0;
        }
        currentOutput = nextCanvas;
        currentSource = nextCanvas;

        if (i < boxes.length - 1) {
          await this.yieldToMainThread(16);
        }
      }

      this.throwIfAborted(signal);
      if (!currentOutput) {
        throw new Error('No output canvas produced by restoreAllFaces');
      }

      if (onProgress) onProgress(100, `Restored ${boxes.length} ${boxes.length === 1 ? 'face' : 'faces'}!`);
      return currentOutput;
    } catch (err) {
      if (currentOutput && currentOutput !== source && currentOutput !== lowLightCanvas) {
        currentOutput.width = 0;
        currentOutput.height = 0;
      }
      throw err;
    } finally {
      if (lowLightCanvas) {
        lowLightCanvas.width = 0;
        lowLightCanvas.height = 0;
      }
      const workerClient = this.getWorkerClient();
      if (workerClient) {
        workerClient.releaseSession(modelKey).catch(() => {});
      }
    }
  }

  /**
   * Shared cooperative tiled inference engine for full-scene models (NAFNet Deblur 1x & Real-ESRGAN 4x).
   */
  private static async runTiledSceneModel(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      modelKey: 'nafnet-deblur' | 'realesrgan-x4v3';
      scale: 1 | 4;
      tileSize: number;
      overlap?: number;
      antiPlasticAlpha?: number;
      hasWebGPU?: boolean;
      maxInputDim?: number;
      signal?: AbortSignal;
      stageLabel: string;
      onProgress?: (percent: number, status: string) => void;
    }
  ): Promise<HTMLCanvasElement> {
    const {
      modelKey,
      scale,
      tileSize,
      overlap = 16,
      antiPlasticAlpha = 0,
      hasWebGPU = false,
      signal,
      stageLabel,
      onProgress,
    } = options;
    const isMobileDevice =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const maxInputDim = options.maxInputDim ?? (isMobileDevice ? 768 : 1024);

    this.throwIfAborted(signal);
    const config = AI_MODEL_CONFIGS[modelKey];
    const stride = tileSize - overlap;
    const outTileSize = tileSize * scale;
    const outOverlap = overlap * scale;

    const srcW = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const srcH = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    const downScale = Math.max(srcW, srcH) > maxInputDim ? maxInputDim / Math.max(srcW, srcH) : 1;
    const workW = Math.max(64, Math.round(srcW * downScale));
    const workH = Math.max(64, Math.round(srcH * downScale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const wctx = workCanvas.getContext('2d');
    if (!wctx) throw new Error(`Failed to create ${stageLabel} work canvas`);
    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(source, 0, 0, workW, workH);

    const outW = workW * scale;
    const outH = workH * scale;
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = outW;
    outputCanvas.height = outH;
    const octx = outputCanvas.getContext('2d');
    if (!octx) throw new Error(`Failed to create ${stageLabel} output canvas`);

    const tileInCanvas = document.createElement('canvas');
    tileInCanvas.width = tileSize;
    tileInCanvas.height = tileSize;
    const tictx = tileInCanvas.getContext('2d', { willReadFrequently: true });

    const tileOutCanvas = document.createElement('canvas');
    tileOutCanvas.width = outTileSize;
    tileOutCanvas.height = outTileSize;
    const toctx = tileOutCanvas.getContext('2d');

    const cols = Math.max(1, Math.ceil(Math.max(0, workW - overlap) / stride));
    const rows = Math.max(1, Math.ceil(Math.max(0, workH - overlap) / stride));
    const totalTiles = cols * rows;

    const workerClient = this.getWorkerClient();
    if (!workerClient) {
      throw new Error(`Neural Web Worker is unavailable for ${stageLabel}.`);
    }

    let completedTiles = 0;
    let maxReportedPct = 0;
    const emitProgress = (pct: number, msg: string) => {
      if (!onProgress) return;
      if (pct > maxReportedPct) maxReportedPct = pct;
      onProgress(maxReportedPct, msg);
    };

    try {
      for (let r = 0; r < rows; r++) {
        const sy = Math.min(r * stride, Math.max(0, workH - tileSize));
        for (let c = 0; c < cols; c++) {
          this.throwIfAborted(signal);
          const sx = Math.min(c * stride, Math.max(0, workW - tileSize));
          const copyW = Math.min(tileSize, workW - sx);
          const copyH = Math.min(tileSize, workH - sy);

          if (!tictx || !toctx) continue;
          tictx.clearRect(0, 0, tileSize, tileSize);
          tictx.drawImage(workCanvas, sx, sy, copyW, copyH, 0, 0, copyW, copyH);

          const imgData = tictx.getImageData(0, 0, tileSize, tileSize);
          const patchCopy = new Uint8ClampedArray(imgData.data).buffer;

          const tilePctBase = Math.round((completedTiles / totalTiles) * 95);
          const res = await workerClient.restorePatch({
            patchBuffer: patchCopy,
            patchDim: tileSize,
            modelKey: config.id,
            modelUrl: config.url,
            hasWebGPU,
            inputRange: 'zero_1',
            onProgress: (pct, msg) => {
              if (completedTiles === 0 && pct < 90) {
                emitProgress(Math.max(2, Math.round(pct * 0.2)), msg);
              }
            },
          });

          this.throwIfAborted(signal);

          const outW_tile = res.width || outTileSize;
          const outH_tile = res.height || outTileSize;
          if (tileOutCanvas.width !== outW_tile || tileOutCanvas.height !== outH_tile) {
            tileOutCanvas.width = outW_tile;
            tileOutCanvas.height = outH_tile;
          }

          const outImgData = new ImageData(new Uint8ClampedArray(res.buffer), outW_tile, outH_tile);
          toctx.putImageData(outImgData, 0, 0);

          if (c > 0) {
            toctx.save();
            toctx.globalCompositeOperation = 'destination-in';
            const gX = toctx.createLinearGradient(0, 0, outW_tile, 0);
            const stopX = Math.min(1, outOverlap / Math.max(1, outW_tile));
            gX.addColorStop(0, 'rgba(0,0,0,0)');
            gX.addColorStop(stopX, 'rgba(0,0,0,1)');
            gX.addColorStop(1, 'rgba(0,0,0,1)');
            toctx.fillStyle = gX;
            toctx.fillRect(0, 0, outW_tile, outH_tile);
            toctx.restore();
          }

          if (r > 0) {
            toctx.save();
            toctx.globalCompositeOperation = 'destination-in';
            const gY = toctx.createLinearGradient(0, 0, 0, outH_tile);
            const stopY = Math.min(1, outOverlap / Math.max(1, outH_tile));
            gY.addColorStop(0, 'rgba(0,0,0,0)');
            gY.addColorStop(stopY, 'rgba(0,0,0,1)');
            gY.addColorStop(1, 'rgba(0,0,0,1)');
            toctx.fillStyle = gY;
            toctx.fillRect(0, 0, outW_tile, outH_tile);
            toctx.restore();
          }

          const destX = sx * scale;
          const destY = sy * scale;
          const drawW = copyW * scale;
          const drawH = copyH * scale;
          octx.drawImage(tileOutCanvas, 0, 0, drawW, drawH, destX, destY, drawW, drawH);

          completedTiles++;
          if (onProgress) {
            onProgress(
              Math.min(98, Math.max(tilePctBase, Math.round((completedTiles / totalTiles) * 98))),
              `${stageLabel} tile ${completedTiles}/${totalTiles}...`
            );
          }

          await this.yieldToMainThread(16);
        }
      }

      if (antiPlasticAlpha > 0) {
        octx.save();
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.globalAlpha = antiPlasticAlpha;
        octx.drawImage(workCanvas, 0, 0, outW, outH);
        octx.restore();
      }

      if (onProgress) onProgress(100, `${stageLabel} Complete!`);
      return outputCanvas;
    } catch (err) {
      outputCanvas.width = 0;
      outputCanvas.height = 0;
      throw err;
    } finally {
      workCanvas.width = 0;
      workCanvas.height = 0;
      tileInCanvas.width = 0;
      tileInCanvas.height = 0;
      tileOutCanvas.width = 0;
      tileOutCanvas.height = 0;
      workerClient.releaseSession(config.id).catch(() => {});
    }
  }

  /**
   * Full-scene motion & focus deblurring via OpenCV NAFNet (tiled, cooperative yields).
   */
  public static async deblurWithNafnet(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      hasWebGPU?: boolean;
      maxInputDim?: number;
      signal?: AbortSignal;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    return this.runTiledSceneModel(source, {
      ...options,
      modelKey: 'nafnet-deblur',
      scale: 1,
      tileSize: isMobile ? 192 : 256,
      overlap: 16,
      antiPlasticAlpha: 0.12,
      stageLabel: 'Full-Scene Deblur (NAFNet)',
    });
  }

  /**
   * Tiled Real-ESRGAN x4v3 super-resolution with cooperative main-thread yields.
   */
  public static async upscaleWithRealEsrgan(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      hasWebGPU?: boolean;
      maxInputDim?: number;
      signal?: AbortSignal;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    return this.runTiledSceneModel(source, {
      ...options,
      modelKey: 'realesrgan-x4v3',
      scale: 4,
      tileSize: 192,
      overlap: 16,
      antiPlasticAlpha: 0.38,
      stageLabel: 'Scene 4x Upscale (Real-ESRGAN)',
    });
  }

  /**
   * Studio Ultra Pipeline:
   * Optional Stage 0 (Zero-DCE++ Low-Light) -> Stage 1 (NAFNet Full-Scene Deblur) -> Stage 2 (Real-ESRGAN 4x) -> Stage 3 (Multi-Face GFPGAN v1.4)
   */
  public static async enhanceStudioUltra(
    source: HTMLImageElement | HTMLCanvasElement,
    options: {
      hasWebGPU?: boolean;
      blendStrength?: number;
      maxFaces?: number;
      lowLightBoost?: boolean;
      signal?: AbortSignal;
      onProgress?: (percent: number, status: string) => void;
    } = {}
  ): Promise<HTMLCanvasElement> {
    const {
      hasWebGPU = false,
      blendStrength = 1.0,
      maxFaces = 8,
      lowLightBoost = false,
      signal,
      onProgress,
    } = options;

    this.throwIfAborted(signal);
    let currentInput: HTMLImageElement | HTMLCanvasElement = source;
    let lowLightCanvas: HTMLCanvasElement | null = null;
    let deblurredCanvas: HTMLCanvasElement | null = null;

    if (lowLightBoost) {
      if (onProgress) onProgress(2, 'Recovering dark shadows (Zero-DCE++ Low-Light AI)...');
      lowLightCanvas = await this.enhanceLowLight(source, {
        hasWebGPU,
        signal,
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(Math.round(pct * 0.1), msg);
        },
      });
      currentInput = lowLightCanvas;
    }

    // Stage 1: Full-Scene Deblur (NAFNet)
    const dStart = lowLightBoost ? 10 : 0;
    const dSpan = 0.28;
    try {
      this.throwIfAborted(signal);
      if (onProgress) onProgress(dStart + 2, 'Stage 1/3: Unblurring full picture (OpenCV NAFNet)...');
      deblurredCanvas = await this.deblurWithNafnet(currentInput, {
        hasWebGPU,
        signal,
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(dStart + Math.round(pct * dSpan), `Stage 1/3: ${msg}`);
        },
      });
      currentInput = deblurredCanvas;
    } catch (deblurErr: any) {
      if (deblurErr?.name === 'AbortError') throw deblurErr;
      console.warn('[NeuralFaceEnhancer] NAFNet deblur skipped, continuing with Real-ESRGAN:', deblurErr);
    } finally {
      if (lowLightCanvas) {
        lowLightCanvas.width = 0;
        lowLightCanvas.height = 0;
        lowLightCanvas = null;
      }
    }

    // Stage 2: Tiled Real-ESRGAN 4x Upscale
    const uStart = dStart + 28;
    const uSpan = 0.36;
    if (onProgress) onProgress(uStart + 1, 'Stage 2/3: Upscaling full scene 4x (Real-ESRGAN)...');

    let upscaledCanvas: HTMLCanvasElement;
    try {
      upscaledCanvas = await this.upscaleWithRealEsrgan(currentInput, {
        hasWebGPU,
        signal,
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(uStart + Math.round(pct * uSpan), `Stage 2/3: ${msg}`);
        },
      });
    } finally {
      if (deblurredCanvas) {
        deblurredCanvas.width = 0;
        deblurredCanvas.height = 0;
        deblurredCanvas = null;
      }
    }

    // Stage 3: Multi-Face GFPGAN v1.4
    const fStart = uStart + 36;
    try {
      this.throwIfAborted(signal);
      await this.yieldToMainThread(16);
      if (onProgress) onProgress(fStart, 'Stage 3/3: Restoring all faces with GFPGAN v1.4...');

      const finalCanvas = await this.restoreAllFaces(upscaledCanvas, {
        modelKey: 'gfpgan-v14',
        hasWebGPU,
        blendStrength,
        maxFaces,
        disableUpscale: true,
        signal,
        onProgress: (pct, msg) => {
          if (onProgress) onProgress(fStart + Math.round(pct * ((100 - fStart) / 100)), `Stage 3/3: ${msg}`);
        },
      });

      return finalCanvas;
    } finally {
      upscaledCanvas.width = 0;
      upscaledCanvas.height = 0;
    }
  }

  /**
   * 1-Click Studio & DSLR Color Grading presets applied on top of restored AI output.
   */
  public static applyStudioColorGrade(
    source: HTMLCanvasElement,
    preset: StudioColorGradePreset = 'dslr-pro',
    strength = 1.0
  ): HTMLCanvasElement {
    const w = source.width;
    const h = source.height;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const sctx = source.getContext('2d', { willReadFrequently: true });
    const octx = outCanvas.getContext('2d');
    if (!sctx || !octx || !w || !h) {
      if (octx && w && h) octx.drawImage(source, 0, 0);
      return outCanvas;
    }

    if (preset === 'none' || strength <= 0) {
      octx.drawImage(source, 0, 0);
      return outCanvas;
    }

    const presetConfigs: Record<
      Exclude<StudioColorGradePreset, 'none'>,
      {
        wbMix: number;
        contrast: number;
        vibrance: number;
        brightness: number;
        warmR: number;
        warmG: number;
        warmB: number;
        shadowCoolB: number;
      }
    > = {
      'dslr-pro': {
        wbMix: 0.3,
        contrast: 0.14,
        vibrance: 0.22,
        brightness: 3,
        warmR: 3.5,
        warmG: 1.0,
        warmB: -2.0,
        shadowCoolB: 2.0,
      },
      'studio-clean': {
        wbMix: 0.36,
        contrast: 0.08,
        vibrance: 0.12,
        brightness: 7,
        warmR: 1.5,
        warmG: 1.0,
        warmB: 0,
        shadowCoolB: 0,
      },
      'warm-glow': {
        wbMix: 0.22,
        contrast: 0.1,
        vibrance: 0.2,
        brightness: 4,
        warmR: 9.0,
        warmG: 3.0,
        warmB: -7.0,
        shadowCoolB: 0,
      },
      cinematic: {
        wbMix: 0.25,
        contrast: 0.18,
        vibrance: 0.14,
        brightness: -2,
        warmR: 5.5,
        warmG: 1.0,
        warmB: -3.5,
        shadowCoolB: 7.0,
      },
      'vivid-pop': {
        wbMix: 0.32,
        contrast: 0.16,
        vibrance: 0.3,
        brightness: 5,
        warmR: 3.0,
        warmG: 1.0,
        warmB: -1.5,
        shadowCoolB: 0,
      },
    };

    const cfg = presetConfigs[preset];
    const imgData = sctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const totalPixels = w * h;

    // Sample every 8th pixel for fast white-balance estimation
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 32) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r + g + b > 45 && r + g + b < 720) {
        sumR += r;
        sumG += g;
        sumB += b;
        count++;
      }
    }

    let gainR = 1.0;
    let gainG = 1.0;
    let gainB = 1.0;
    if (count > 32) {
      const avgR = sumR / count;
      const avgG = sumG / count;
      const avgB = sumB / count;
      const gray = (avgR + avgG + avgB) / 3;
      const wbMix = cfg.wbMix * strength;
      const clampGain = (g: number) => Math.max(0.88, Math.min(1.14, g));
      gainR = clampGain(1 + (gray / Math.max(1, avgR) - 1) * wbMix);
      gainG = clampGain(1 + (gray / Math.max(1, avgG) - 1) * wbMix);
      gainB = clampGain(1 + (gray / Math.max(1, avgB) - 1) * wbMix);
    }

    const contrastAmount = cfg.contrast * strength;
    const vibranceAmount = cfg.vibrance * strength;
    const brightOffset = cfg.brightness * strength;

    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      let r = data[p] * gainR + brightOffset;
      let g = data[p + 1] * gainG + brightOffset;
      let b = data[p + 2] * gainB + brightOffset;

      const nr = Math.max(0, Math.min(1, r / 255));
      const ng = Math.max(0, Math.min(1, g / 255));
      const nb = Math.max(0, Math.min(1, b / 255));

      const curve = (v: number) => {
        const s = v - contrastAmount * Math.sin(2 * Math.PI * v) * 0.5;
        return Math.max(0, Math.min(1, s));
      };

      r = curve(nr) * 255;
      g = curve(ng) * 255;
      b = curve(nb) * 255;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const avgC = (r + g + b) / 3;
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const vibFactor = (1 - sat) * vibranceAmount;
      const lumNorm = avgC / 255;
      const shadowWeight = Math.max(0, 1 - lumNorm * 2.2);

      r = r + (r - avgC) * vibFactor + cfg.warmR * strength;
      g = g + (g - avgC) * vibFactor + cfg.warmG * strength;
      b = b + (b - avgC) * vibFactor + cfg.warmB * strength + cfg.shadowCoolB * shadowWeight * strength;

      data[p] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      data[p + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
      data[p + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
    }

    octx.putImageData(imgData, 0, 0);
    return outCanvas;
  }
}
