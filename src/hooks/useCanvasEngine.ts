import { useState, useCallback, useEffect, useRef } from 'react';
import {
  CanvasEngine,
  ResizeOptions,
  CompressOptions,
  ImageFormat,
  CropRect,
  RotateFlipOptions,
  FilterOptions,
  WatermarkOptions,
} from '../core/engine/CanvasEngine';
import { createSafeObjectURL, revokeSafeObjectURL } from '../utils/memory';

export interface ProcessedResult {
  blob: Blob;
  url: string;
  sizeBytes: number;
  width: number;
  height: number;
  format: string;
  savedBytes?: number;
  savedPercentage?: number;
}

export function useCanvasEngine() {
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<ProcessedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taskSeqRef = useRef<number>(0);
  const activeUrlRef = useRef<string | null>(null);

  const commitResult = useCallback((seq: number, newResult: ProcessedResult): ProcessedResult | null => {
    if (seq !== taskSeqRef.current) {
      revokeSafeObjectURL(newResult.url);
      return null;
    }
    if (activeUrlRef.current && activeUrlRef.current !== newResult.url) {
      revokeSafeObjectURL(activeUrlRef.current);
    }
    activeUrlRef.current = newResult.url;
    setResult(newResult);
    return newResult;
  }, []);

  const clearResult = useCallback(() => {
    ++taskSeqRef.current;
    if (activeUrlRef.current) {
      revokeSafeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setResult(null);
    setError(null);
  }, []);

  const processResize = useCallback(
    async (
      img: HTMLImageElement,
      options: ResizeOptions,
      originalSize?: number
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.resize(img, options);
        const url = createSafeObjectURL(blob);
        const savedBytes = originalSize ? originalSize - blob.size : undefined;
        const savedPercentage =
          originalSize && originalSize > 0
            ? Math.round(((originalSize - blob.size) / originalSize) * 100)
            : undefined;

        let outW = Math.max(1, Math.round(options.width));
        let outH = Math.max(1, Math.round(options.height));
        if (options.maintainAspectRatio !== false && (options.fitMode || 'stretch') === 'stretch' && img.naturalHeight > 0) {
          const ratio = img.naturalWidth / img.naturalHeight;
          if (outW / outH > ratio) {
            outW = Math.round(outH * ratio);
          } else {
            outH = Math.round(outW / ratio);
          }
        }
        const clamped = CanvasEngine.clampDimensions(outW, outH);

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: clamped.width,
          height: clamped.height,
          format: options.format || 'image/jpeg',
          savedBytes,
          savedPercentage,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Resize operation failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processCompress = useCallback(
    async (
      img: HTMLImageElement,
      options: CompressOptions,
      originalSize: number
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.compress(img, options);
        const url = createSafeObjectURL(blob);
        const savedBytes = originalSize - blob.size;
        const savedPercentage = originalSize > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: options.maxWidth ? Math.min(img.naturalWidth, options.maxWidth) : img.naturalWidth,
          height: options.maxHeight ? Math.min(img.naturalHeight, options.maxHeight) : img.naturalHeight,
          format: options.format || 'image/jpeg',
          savedBytes,
          savedPercentage,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Compression operation failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processConvert = useCallback(
    async (
      img: HTMLImageElement,
      targetFormat: ImageFormat,
      quality: number,
      originalSize?: number
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.convertFormat(img, targetFormat, quality);
        const url = createSafeObjectURL(blob);
        const savedBytes = originalSize ? originalSize - blob.size : undefined;
        const savedPercentage =
          originalSize && originalSize > 0
            ? Math.round(((originalSize - blob.size) / originalSize) * 100)
            : undefined;

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          format: targetFormat,
          savedBytes,
          savedPercentage,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Conversion failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processCrop = useCallback(
    async (
      img: HTMLImageElement,
      cropRect: CropRect,
      format: ImageFormat = 'image/png'
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.crop(img, cropRect, format);
        const url = createSafeObjectURL(blob);
        const clamped = CanvasEngine.clampDimensions(cropRect.width, cropRect.height);

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: clamped.width,
          height: clamped.height,
          format,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Cropping failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processRotateFlip = useCallback(
    async (
      img: HTMLImageElement,
      options: RotateFlipOptions,
      format: ImageFormat = 'image/png'
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.rotateAndFlip(img, options, format);
        const url = createSafeObjectURL(blob);
        const isQuarter = options.angle % 180 !== 0;

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: isQuarter ? img.naturalHeight : img.naturalWidth,
          height: isQuarter ? img.naturalWidth : img.naturalHeight,
          format,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Rotate/flip failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processFilters = useCallback(
    async (
      img: HTMLImageElement,
      filters: FilterOptions,
      format: ImageFormat = 'image/png'
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.applyFilters(img, filters, format);
        const url = createSafeObjectURL(blob);

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          format,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Filter application failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  const processWatermark = useCallback(
    async (
      img: HTMLImageElement,
      watermark: WatermarkOptions,
      format: ImageFormat = 'image/png'
    ): Promise<ProcessedResult | null> => {
      const seq = ++taskSeqRef.current;
      setIsProcessing(true);
      setError(null);
      try {
        const blob = await CanvasEngine.addWatermark(img, watermark, format);
        const url = createSafeObjectURL(blob);

        return commitResult(seq, {
          blob,
          url,
          sizeBytes: blob.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          format,
        });
      } catch (err: any) {
        if (seq === taskSeqRef.current) {
          setError(err?.message || 'Watermark failed');
        }
        return null;
      } finally {
        if (seq === taskSeqRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [commitResult]
  );

  // Clean up only on unmount
  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        revokeSafeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
    };
  }, []);

  return {
    isProcessing,
    result,
    error,
    clearResult,
    processResize,
    processCompress,
    processConvert,
    processCrop,
    processRotateFlip,
    processFilters,
    processWatermark,
  };
}
