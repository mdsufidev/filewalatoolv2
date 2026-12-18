import { useState, useEffect, useCallback, useRef } from 'react';
import { createSafeObjectURL, revokeSafeObjectURL } from '../utils/memory';
import { CanvasEngine } from '../core/engine/CanvasEngine';
import { useFileTransfer } from '../core/fileTransferContext';

export interface LoadedImageMeta {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  sizeBytes: number;
  format: string;
  name: string;
  imageElement: HTMLImageElement;
}

export function useImageUpload() {
  const { setActiveWorkingImage } = useFileTransfer();
  const [currentImage, setCurrentImage] = useState<LoadedImageMeta | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const activeUrlRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    ++loadSeqRef.current;
    if (activeUrlRef.current) {
      revokeSafeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setActiveWorkingImage(null);
    setCurrentImage(null);
    setError(null);
    setIsLoading(false);
  }, [setActiveWorkingImage]);

  const loadFile = useCallback(async (file: File) => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setError(null);

    // Yield to the event loop so the browser renders the loading state before heavy image decoding
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (seq !== loadSeqRef.current) return;

    try {
      const img = await CanvasEngine.loadImage(file);
      const url = img.src && img.src.startsWith('blob:') ? img.src : createSafeObjectURL(file);

      if (seq !== loadSeqRef.current) {
        revokeSafeObjectURL(url);
        return;
      }

      if (activeUrlRef.current && activeUrlRef.current !== url) {
        revokeSafeObjectURL(activeUrlRef.current);
      }
      activeUrlRef.current = url;
      setActiveWorkingImage([file]);

      setCurrentImage({
        file,
        previewUrl: url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        aspectRatio: img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1,
        sizeBytes: file.size,
        format: file.type || 'image/jpeg',
        name: file.name,
        imageElement: img,
      });
    } catch (err: any) {
      if (seq === loadSeqRef.current) {
        setError(err?.message || 'Failed to load image');
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [setActiveWorkingImage]);

  // Cleanup only on unmount
  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        revokeSafeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
    };
  }, []);

  return {
    currentImage,
    isLoading,
    error,
    loadFile,
    reset,
  };
}
