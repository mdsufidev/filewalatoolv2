'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  RotateCw,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
  UploadCloud,
  FlipHorizontal2,
  Sparkles,
  ScanFace,
  SlidersHorizontal,
  LayoutGrid,
  Image as ImageIcon,
} from 'lucide-react';
import { ImageDropzoneShell } from './common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from './common/ImageWorkbenchFrame';
import { WorkbenchHeader } from './common/WorkbenchHeader';
import { MobileStickyBar } from './common/MobileStickyBar';
import { SendToToolBar } from './common/SendToToolBar';
import { useTheme } from '../../core/themeContext';
import { CanvasEngine } from '../../core/engine/CanvasEngine';
import { NeuralFaceEnhancer } from '../../core/engine/NeuralFaceEnhancer';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../utils/memory';
import {
  compressCanvasToPortalSpecs,
  readJpegDpi,
} from '../../utils/jpegDpi';
import {
  copyImageToClipboard,
  shareFileOrBlob,
} from '../../utils/clipboardAndShare';
import { GovToolGuideSection } from './gov/GovToolGuideSection';
import { CyberCafeAiStudio } from './gov/CyberCafeAiStudio';
import { HumanLoadingOverlay } from '../ui/HumanLoadingOverlay';

export type PhotoPortalPreset = 'protean-197x276' | 'utiitsl-213x213' | 'custom';

interface PhotoPresetConfig {
  id: PhotoPortalPreset;
  name: string;
  portal: string;
  width: number;
  height: number;
  minKb: number;
  maxKb: number;
  dpi: number;
}

const PHOTO_PRESETS: Record<PhotoPortalPreset, PhotoPresetConfig> = {
  'protean-197x276': {
    id: 'protean-197x276',
    name: 'Protean (NSDL) Standard',
    portal: 'Protean / NSDL Portal',
    width: 197,
    height: 276,
    minKb: 20,
    maxKb: 50,
    dpi: 200,
  },
  'utiitsl-213x213': {
    id: 'utiitsl-213x213',
    name: 'UTIITSL Standard',
    portal: 'UTIITSL Government Portal',
    width: 213,
    height: 213,
    minKb: 15,
    maxKb: 30,
    dpi: 300,
  },
  custom: {
    id: 'custom',
    name: 'Custom Dimensions',
    portal: 'Custom Portal Requirements',
    width: 197,
    height: 276,
    minKb: 20,
    maxKb: 50,
    dpi: 200,
  },
};

const PHOTO_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif';

function isValidImageFile(file: File): boolean {
  if (!file || file.size <= 0) return false;
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|avif|heic|heif|svg|bmp|gif|ico)$/i.test(file.name);
}

interface PanPhotoResizerProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const PanPhotoResizer: React.FC<PanPhotoResizerProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Selected preset & safe clamped custom config
  const [selectedPreset, setSelectedPreset] = useState<PhotoPortalPreset>('protean-197x276');
  const [customW, setCustomW] = useState<number>(197);
  const [customH, setCustomH] = useState<number>(276);
  const [customMinKb, setCustomMinKb] = useState<number>(20);
  const [customMaxKb, setCustomMaxKb] = useState<number>(50);
  const [customDpi, setCustomDpi] = useState<number>(200);
  // String drafts prevent annoying jumps to min value while typing/backspacing custom fields
  const [draftCustom, setDraftCustom] = useState({
    w: '197',
    h: '276',
    minKb: '20',
    maxKb: '50',
    dpi: '200',
  });
  const [activeTab, setActiveTab] = useState<'portal' | 'background' | 'tone'>('portal');
  const [aiStudioMounted, setAiStudioMounted] = useState<boolean>(false);
  const [isAutoFraming, setIsAutoFraming] = useState<boolean>(false);

  const activeConfig = PHOTO_PRESETS[selectedPreset];
  const targetWidth =
    selectedPreset === 'custom' ? Math.max(32, Math.min(2400, customW || 197)) : activeConfig.width;
  const targetHeight =
    selectedPreset === 'custom' ? Math.max(32, Math.min(2400, customH || 276)) : activeConfig.height;
  const targetMinKb =
    selectedPreset === 'custom' ? Math.max(5, Math.min(2000, customMinKb || 5)) : activeConfig.minKb;
  const targetMaxKb =
    selectedPreset === 'custom'
      ? Math.max(targetMinKb, Math.min(2500, customMaxKb || targetMinKb))
      : activeConfig.maxKb;
  const targetDpi =
    selectedPreset === 'custom' ? Math.max(72, Math.min(600, customDpi || 200)) : activeConfig.dpi;
  const cropAspectRatio = targetWidth / Math.max(1, targetHeight);

  // Image source state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('pan-photo');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [rawImageElement, setRawImageElement] = useState<HTMLImageElement | null>(null);
  const [imageNaturalSize, setImageNaturalSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  const [studioProcessing, setStudioProcessing] = useState<boolean>(false);
  const [studioStage, setStudioStage] = useState<string>('');
  const [studioProgress, setStudioProgress] = useState<number>(0);
  const [croppedAiImg, setCroppedAiImg] = useState<HTMLImageElement | null>(null);
  const [isCropLockedForAi, setIsCropLockedForAi] = useState<boolean>(false);
  const [hasAiEdits, setHasAiEdits] = useState<boolean>(false);
  const [isCompilingCrop, setIsCompilingCrop] = useState<boolean>(false);

  const croppedAiUrlRef = useRef<string | null>(null);
  const compileSeqRef = useRef<number>(0);
  const preLockStateRef = useRef<{
    pan: { x: number; y: number };
    zoom: number;
    rotation: number;
    flipH: boolean;
    natSize: { width: number; height: number };
  } | null>(null);

  const handleStudioProcessedImage = useCallback(
    (processedImg: HTMLImageElement | null) => {
      if (processedImg) {
        setHasAiEdits(true);
        setImageElement(processedImg);
        setImageSrc(processedImg.src);
      } else {
        setHasAiEdits(false);
        const fallbackImg = croppedAiImg || rawImageElement;
        if (fallbackImg) {
          setImageElement(fallbackImg);
          setImageSrc(fallbackImg.src);
        }
      }
    },
    [croppedAiImg, rawImageElement]
  );

  // Interactive Viewport State
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showCompressedPreview, setShowCompressedPreview] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLiveSyncing, setIsLiveSyncing] = useState<boolean>(false);

  // Viewport Box Dimensions (strictly proportional to targetWidth / targetHeight)
  const isMobileBox = typeof window !== 'undefined' && window.innerWidth < 1024;
  const BOX_MAX_W = isMobileBox ? 210 : 260;
  const BOX_MAX_H = isMobileBox ? 210 : 320;
  let boxW = BOX_MAX_W;
  let boxH = Math.round(boxW / cropAspectRatio);
  if (boxH > BOX_MAX_H) {
    boxH = BOX_MAX_H;
    boxW = Math.max(1, Math.round(boxH * cropAspectRatio));
  }

  // Rotation-aware cover dimensions so Zoom = 1 ALWAYS fills the crop box even at 90°/270°
  const isSideways = rotation === 90 || rotation === 270;
  const effNatW = isSideways ? imageNaturalSize.height : imageNaturalSize.width;
  const effNatH = isSideways ? imageNaturalSize.width : imageNaturalSize.height;
  let baseW = boxW;
  let baseH = boxH;
  if (imageNaturalSize.width > 0 && imageNaturalSize.height > 0 && effNatW > 0 && effNatH > 0) {
    const coverScale = Math.max(boxW / effNatW, boxH / effNatH);
    baseW = Math.round(imageNaturalSize.width * coverScale);
    baseH = Math.round(imageNaturalSize.height * coverScale);
  }

  // Processing & Results State
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [verifiedDpi, setVerifiedDpi] = useState<number | null>(null);
  const [resultSizeBytes, setResultSizeBytes] = useState<number>(0);

  // Refs
  const loadedInitialFileRef = useRef<File | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const resultUrlRef = useRef<string | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const processSeqRef = useRef<number>(0);
  const dragStartRef = useRef<{ x: number; y: number; initialPanX: number; initialPanY: number }>({
    x: 0,
    y: 0,
    initialPanX: 0,
    initialPanY: 0,
  });
  const livePanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafDragRef = useRef<number | null>(null);
  const dimLayerRef = useRef<HTMLDivElement | null>(null);
  const cropLayerRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number }>({ dist: 0, zoom: 1 });
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    livePanRef.current = pan;
  }, [pan]);

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++compileSeqRef.current;
      ++processSeqRef.current;
      if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
      if (resultUrlRef.current) {
        revokeSafeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
      if (sourceUrlRef.current) {
        revokeSafeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
      if (croppedAiUrlRef.current) {
        revokeSafeObjectURL(croppedAiUrlRef.current);
        croppedAiUrlRef.current = null;
      }
    };
  }, []);

  // Load selected image file (supports HEIC/AVIF/WebP/PNG/JPG cleanly)
  const handleFileSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;

    if (!isValidImageFile(file)) {
      const msg = 'Please upload a valid JPG, PNG, WebP, or HEIC photo.';
      setUploadError(msg);
      onNotifyRef.current('Invalid File', msg, 'error');
      return;
    }

    const loadId = ++loadSeqRef.current;
    ++compileSeqRef.current;
    setUploadError(null);
    setIsLoadingFile(true);

    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (croppedAiUrlRef.current) {
      revokeSafeObjectURL(croppedAiUrlRef.current);
      croppedAiUrlRef.current = null;
    }
    setCroppedAiImg(null);
    setIsCropLockedForAi(false);
    setHasAiEdits(false);
    preLockStateRef.current = null;
    setResultUrl(null);
    setResultBlob(null);
    setShowCompressedPreview(false);

    // Downscale massive phone photos (12MP-48MP) once on decode to max 1400px so framing & filters stay instant
    CanvasEngine.loadImage(file, { maxDimension: 1400 })
      .then((img) => {
        if (loadId !== loadSeqRef.current) {
          if (img.src.startsWith('blob:')) revokeSafeObjectURL(img.src);
          return;
        }
        if (sourceUrlRef.current && sourceUrlRef.current !== img.src) {
          revokeSafeObjectURL(sourceUrlRef.current);
        }
        sourceUrlRef.current = img.src.startsWith('blob:') ? img.src : null;

        setImageNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
        setImageElement(img);
        setRawImageElement(img);
        setImageSrc(img.src);
        setSourceFile(file);
        setCustomFilename(`${file.name.replace(/\.[^/.]+$/, '') || 'pan'}-photo`);
        setZoom(1);
        livePanRef.current = { x: 0, y: 0 };
        setPan({ x: 0, y: 0 });
        setRotation(0);
        setFlipH(false);
        setBrightness(100);
        setContrast(100);
        setActiveTab('portal');
        onNotifyRef.current(
          'Photo Loaded',
          `${file.name} (${formatBytes(file.size)}) ready for framing.`,
          'info'
        );
      })
      .catch(() => {
        if (loadId !== loadSeqRef.current) return;
        setUploadError('Could not decode the selected image file.');
        onNotifyRef.current('Error Loading Image', 'Could not parse the selected image.', 'error');
      })
      .finally(() => {
        if (loadId === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      });
  }, []);

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      handleFileSelected([initialFile]);
    }
  }, [initialFile, handleFileSelected]);

  const handleCenter = useCallback(() => {
    livePanRef.current = { x: 0, y: 0 };
    setPan({ x: 0, y: 0 });
  }, []);
  const nudge = useCallback((dx: number, dy: number) => {
    setPan((p) => {
      const next = { x: p.x + dx, y: p.y + dy };
      livePanRef.current = next;
      return next;
    });
  }, []);
  const rotateCW = useCallback(() => setRotation((prev) => (prev + 90) % 360), []);
  const toggleFlipH = useCallback(() => setFlipH((prev) => !prev), []);

  // Unlock cropped AI image and restore raw uncropped photo + previous framing
  const handleUnlockRawCrop = useCallback(() => {
    ++compileSeqRef.current;
    if (croppedAiUrlRef.current) {
      revokeSafeObjectURL(croppedAiUrlRef.current);
      croppedAiUrlRef.current = null;
    }
    setCroppedAiImg(null);
    setIsCropLockedForAi(false);
    setHasAiEdits(false);
    if (rawImageElement) {
      setImageElement(rawImageElement);
      setImageSrc(rawImageElement.src);
      const saved = preLockStateRef.current;
      if (saved) {
        setImageNaturalSize(saved.natSize);
        setZoom(saved.zoom);
        livePanRef.current = { ...saved.pan };
        setPan({ ...saved.pan });
        setRotation(saved.rotation);
        setFlipH(saved.flipH);
      } else {
        setImageNaturalSize({
          width: rawImageElement.naturalWidth,
          height: rawImageElement.naturalHeight,
        });
      }
    }
    preLockStateRef.current = null;
  }, [rawImageElement]);

  // Compile currently framed crop at 3x PAN dimensions so White BG & Face Enhance run 3-5x faster
  const compileCurrentCropForAi = useCallback(async () => {
    if (!rawImageElement || isCropLockedForAi) return;
    const seq = ++compileSeqRef.current;
    setIsCompilingCrop(true);

    try {
      const rawW = rawImageElement.naturalWidth || rawImageElement.width || 1;
      const rawH = rawImageElement.naturalHeight || rawImageElement.height || 1;
      const savedPan = { ...livePanRef.current };
      const savedZoom = zoom;
      const savedRot = rotation;
      const savedFlip = flipH;

      const rawSideways = savedRot === 90 || savedRot === 270;
      const rawEffW = rawSideways ? rawH : rawW;
      const rawEffH = rawSideways ? rawW : rawH;
      const rawCoverScale = Math.max(boxW / rawEffW, boxH / rawEffH);
      const rawBaseW = Math.round(rawW * rawCoverScale);
      const rawBaseH = Math.round(rawH * rawCoverScale);

      // Supersampled 3x portrait crop (e.g. 591x828 for Protean, 639x639 for UTIITSL, max 900px)
      const compileScale = Math.min(3, 900 / Math.max(targetWidth, targetHeight, 1));
      const compileW = Math.max(targetWidth, Math.round(targetWidth * Math.max(1, compileScale)));
      const compileH = Math.max(targetHeight, Math.round(targetHeight * Math.max(1, compileScale)));

      const canvas = document.createElement('canvas');
      canvas.width = compileW;
      canvas.height = compileH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, compileW, compileH);

      const scale = compileW / boxW;
      ctx.save();
      ctx.translate(compileW / 2, compileH / 2);
      ctx.translate(savedPan.x * scale, savedPan.y * scale);
      ctx.rotate((savedRot * Math.PI) / 180);
      ctx.scale(savedZoom * (savedFlip ? -1 : 1), savedZoom);
      const drawW = rawBaseW * scale;
      const drawH = rawBaseH * scale;
      ctx.drawImage(rawImageElement, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const cropBlob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to compile crop preview'))),
          'image/png'
        );
      });
      canvas.width = 0;
      canvas.height = 0;

      if (seq !== compileSeqRef.current) return;

      const url = createSafeObjectURL(cropBlob);
      const croppedImg = new Image();
      await new Promise<void>((resolve, reject) => {
        croppedImg.onload = () => resolve();
        croppedImg.onerror = () => {
          revokeSafeObjectURL(url);
          reject(new Error('Failed to load compiled crop image'));
        };
        croppedImg.src = url;
      });

      if (seq !== compileSeqRef.current) {
        revokeSafeObjectURL(url);
        return;
      }

      if (croppedAiUrlRef.current) {
        revokeSafeObjectURL(croppedAiUrlRef.current);
      }
      croppedAiUrlRef.current = url;

      preLockStateRef.current = {
        pan: savedPan,
        zoom: savedZoom,
        rotation: savedRot,
        flipH: savedFlip,
        natSize: { width: rawW, height: rawH },
      };

      setCroppedAiImg(croppedImg);
      setIsCropLockedForAi(true);
      setHasAiEdits(false);
      setImageNaturalSize({ width: compileW, height: compileH });
      setImageElement(croppedImg);
      setImageSrc(url);
      setZoom(1);
      livePanRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
      setRotation(0);
      setFlipH(false);
    } catch {
      // Non-fatal fallback: AI studio still works cleanly with raw image
    } finally {
      if (seq === compileSeqRef.current) {
        setIsCompilingCrop(false);
      }
    }
  }, [rawImageElement, isCropLockedForAi, zoom, rotation, flipH, boxW, boxH, targetWidth, targetHeight]);

  // 1-Click Auto Face Detection & PAN Oval Alignment (orientation & zoom-range aware)
  const handleAutoFitFace = useCallback(async () => {
    const sourceImg = isCropLockedForAi ? imageElement : (rawImageElement || imageElement);
    if (!sourceImg || isAutoFraming) return;
    setIsAutoFraming(true);
    try {
      const natW = sourceImg.naturalWidth || sourceImg.width || 1;
      const natH = sourceImg.naturalHeight || sourceImg.height || 1;
      const effW = isSideways ? natH : natW;
      const effH = isSideways ? natW : natH;

      // Render oriented preview canvas so detection matches user's current rotation & horizontal flip
      const detectCanvas = document.createElement('canvas');
      const detScale = Math.min(1, 800 / Math.max(effW, effH));
      const detW = Math.max(32, Math.round(effW * detScale));
      const detH = Math.max(32, Math.round(effH * detScale));
      detectCanvas.width = detW;
      detectCanvas.height = detH;
      const dctx = detectCanvas.getContext('2d');
      if (dctx) {
        dctx.save();
        dctx.translate(detW / 2, detH / 2);
        dctx.rotate((rotation * Math.PI) / 180);
        dctx.scale(flipH ? -1 : 1, 1);
        const drawW = natW * detScale;
        const drawH = natH * detScale;
        dctx.drawImage(sourceImg, -drawW / 2, -drawH / 2, drawW, drawH);
        dctx.restore();
      }

      let fallbackTimer: number | null = null;
      let box: ReturnType<typeof NeuralFaceEnhancer.estimateFaceBoundingBox>;
      try {
        box = await Promise.race([
          NeuralFaceEnhancer.detectFaceBox(detectCanvas),
          new Promise<ReturnType<typeof NeuralFaceEnhancer.estimateFaceBoundingBox>>((resolve) => {
            fallbackTimer = window.setTimeout(() => {
              if (detectCanvas.width > 0 && detectCanvas.height > 0) {
                resolve(NeuralFaceEnhancer.estimateFaceBoundingBox(detectCanvas));
              } else {
                resolve({
                  x: 0,
                  y: 0,
                  width: detW,
                  height: detH,
                  eyeCenterX: detW / 2,
                  eyeCenterY: detH * 0.38,
                  eyeDist: Math.max(16, detW * 0.4),
                  angleRad: 0,
                  hasKeypoints: false,
                });
              }
            }, 5500);
          }),
        ]);
      } finally {
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
        }
        detectCanvas.width = 0;
        detectCanvas.height = 0;
      }

      // Scale detected coordinates cleanly back to effective (rotated) image pixel space
      const eyeCX = ((box.eyeCenterX ?? box.x + box.width / 2) / detW) * effW;
      const eyeCY = ((box.eyeCenterY ?? box.y + box.height * 0.38) / detH) * effH;
      const eyeDistPx = ((box.eyeDist ?? box.width * 0.4) / detW) * effW;
      const faceWPx = (box.width / detW) * effW;
      const faceHPx = (box.height / detH) * effH;

      const scaleCover = Math.max(boxW / effW, boxH / effH);
      let rawZoom: number;
      if (box.hasKeypoints && eyeDistPx > 4) {
        // Inter-pupillary distance spans ~23.5% of PAN frame width (head oval = ~58% width)
        rawZoom = (boxW * 0.235) / (eyeDistPx * scaleCover);
      } else {
        const zoomByW = faceWPx > 4 ? (boxW * 0.5) / (faceWPx * scaleCover) : 1.15;
        const zoomByH = faceHPx > 4 ? (boxH * 0.52) / (faceHPx * scaleCover) : 1.15;
        rawZoom = Math.min(zoomByW, zoomByH);
      }
      const nextZoom = Math.min(3.0, Math.max(0.75, parseFloat(rawZoom.toFixed(2))));

      const effCoverW = effW * scaleCover;
      const effCoverH = effH * scaleCover;
      const relX = (eyeCX / effW - 0.5) * effCoverW;
      const relY = (eyeCY / effH - 0.5) * effCoverH;

      // Align eye midpoint horizontally at 0 and vertically to eye-line (37% from top = -0.13 * boxH)
      let nextX = Math.round(-relX * nextZoom);
      let nextY = Math.round(-0.13 * boxH - relY * nextZoom);

      if (nextZoom >= 1) {
        const maxPanX = Math.max(0, Math.round((effCoverW * nextZoom - boxW) / 2));
        const maxPanY = Math.max(0, Math.round((effCoverH * nextZoom - boxH) / 2));
        nextX = Math.max(-maxPanX, Math.min(maxPanX, nextX));
        nextY = Math.max(-maxPanY, Math.min(maxPanY, nextY));
      }

      setZoom(nextZoom);
      livePanRef.current = { x: nextX, y: nextY };
      setPan({ x: nextX, y: nextY });
      setShowCompressedPreview(false);
      onNotifyRef.current(
        'Face Auto-Aligned',
        box.hasKeypoints
          ? 'Aligned eyes & head cleanly inside PAN oval guide.'
          : 'Centered detected face cluster inside PAN oval.',
        'success'
      );
    } catch {
      onNotifyRef.current('Auto-Align Skipped', 'Drag or zoom manually to frame the face.', 'info');
    } finally {
      setIsAutoFraming(false);
    }
  }, [isCropLockedForAi, rawImageElement, imageElement, isAutoFraming, isSideways, rotation, flipH, boxW, boxH]);

  const applyTransformToDom = useCallback(
    (nx: number, ny: number) => {
      const transform = `translate(${nx}px, ${ny}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`;
      if (dimLayerRef.current) dimLayerRef.current.style.transform = transform;
      if (cropLayerRef.current) cropLayerRef.current.style.transform = transform;
    },
    [rotation, zoom, flipH]
  );

  // Clipboard Paste (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            handleFileSelected([f]);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleFileSelected]);

  // Pointer Drag Handlers — updates DOM transforms at 60 FPS without re-rendering React tree mid-drag
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageElement || showCompressedPreview) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      initialPanX: livePanRef.current.x,
      initialPanY: livePanRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const nx = Math.round(dragStartRef.current.initialPanX + dx);
    const ny = Math.round(dragStartRef.current.initialPanY + dy);
    livePanRef.current = { x: nx, y: ny };
    if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
    rafDragRef.current = requestAnimationFrame(() => {
      applyTransformToDom(nx, ny);
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (rafDragRef.current !== null) {
      cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = null;
    }
    setIsDragging(false);
    setPan({ ...livePanRef.current });
  };

  // Native Wheel Zoom inside crop viewport
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el || showCompressedPreview) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((prev) => Math.min(3.5, Math.max(0.6, parseFloat((prev + delta).toFixed(2)))));
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [imageSrc, imageElement, showCompressedPreview]);

  // Touch pinch/pan handlers (zero React re-renders during single-finger pan)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (showCompressedPreview) return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = {
        x: t.clientX,
        y: t.clientY,
        initialPanX: livePanRef.current.x,
        initialPanY: livePanRef.current.y,
      };
    } else if (e.touches.length === 2) {
      setIsDragging(false);
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartRef.current = { dist, zoom };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (showCompressedPreview) return;
    if (e.touches.length === 1 && isDragging) {
      const t = e.touches[0];
      const nx = Math.round(dragStartRef.current.initialPanX + (t.clientX - dragStartRef.current.x));
      const ny = Math.round(dragStartRef.current.initialPanY + (t.clientY - dragStartRef.current.y));
      livePanRef.current = { x: nx, y: ny };
      if (rafDragRef.current !== null) cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = requestAnimationFrame(() => {
        applyTransformToDom(nx, ny);
      });
    } else if (e.touches.length === 2 && pinchStartRef.current.dist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / pinchStartRef.current.dist;
      setZoom(Math.min(4, Math.max(0.6, parseFloat((pinchStartRef.current.zoom * ratio).toFixed(2)))));
    }
  };

  const handleTouchEnd = () => {
    if (rafDragRef.current !== null) {
      cancelAnimationFrame(rafDragRef.current);
      rafDragRef.current = null;
    }
    if (isDragging) {
      setPan({ ...livePanRef.current });
    }
    setIsDragging(false);
    pinchStartRef.current = { dist: 0, zoom: 1 };
  };

  // Race-Condition-Safe Canvas Export + JFIF Binary Compression
  const handleProcessPhoto = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!imageElement) return;
      const seq = ++processSeqRef.current;

      if (options?.silent) setIsLiveSyncing(true);
      else setIsProcessing(true);

      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not initialize canvas context');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        const scale = targetWidth / boxW;
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;

        ctx.save();
        ctx.translate(targetWidth / 2, targetHeight / 2);
        ctx.translate(pan.x * scale, pan.y * scale);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(zoom * (flipH ? -1 : 1), zoom);
        const drawW = baseW * scale;
        const drawH = baseH * scale;
        ctx.drawImage(imageElement, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
        ctx.filter = 'none';

        const compressionResult = await compressCanvasToPortalSpecs(canvas, {
          minKb: targetMinKb,
          maxKb: targetMaxKb,
          dpi: targetDpi,
        });
        canvas.width = 0;
        canvas.height = 0;

        if (seq !== processSeqRef.current) return;

        const dpiInfo = await readJpegDpi(compressionResult.blob);
        if (seq !== processSeqRef.current) return;
        const verified = dpiInfo ? dpiInfo.dpiX : targetDpi;

        const outUrl = createSafeObjectURL(compressionResult.blob);
        if (resultUrlRef.current) revokeSafeObjectURL(resultUrlRef.current);
        resultUrlRef.current = outUrl;

        setResultBlob(compressionResult.blob);
        setResultUrl(outUrl);
        setResultSizeBytes(compressionResult.sizeBytes);
        setVerifiedDpi(verified);

        if (!options?.silent) {
          onNotifyRef.current(
            'Compliant Photo Ready!',
            `Size: ${formatBytes(compressionResult.sizeBytes)} · ${targetWidth}×${targetHeight} px · ${verified} DPI`,
            'success'
          );
        }
      } catch (err: any) {
        if (seq === processSeqRef.current && !options?.silent) {
          onNotifyRef.current('Processing Error', err?.message || 'Could not resize photo', 'error');
        }
      } finally {
        if (seq === processSeqRef.current) {
          setIsProcessing(false);
          setIsLiveSyncing(false);
        }
      }
    },
    [
      imageElement,
      targetWidth,
      targetHeight,
      boxW,
      brightness,
      contrast,
      pan.x,
      pan.y,
      rotation,
      flipH,
      zoom,
      baseW,
      baseH,
      targetMinKb,
      targetMaxKb,
      targetDpi,
    ]
  );

  // Live Portal Validation sync — pauses during active pointer drag so framing stays 60 FPS
  useEffect(() => {
    if (!imageElement || isDragging) return;
    const timer = window.setTimeout(() => {
      void handleProcessPhoto({ silent: true });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [imageElement, isDragging, handleProcessPhoto]);

  const handleDownload = useCallback(() => {
    if (!resultBlob) return;
    const cleanName = customFilename.trim() || (sourceFile ? sourceFile.name.replace(/\.[^/.]+$/, '') : 'pan-photo');
    const filename = cleanName.toLowerCase().endsWith('.jpg') ? cleanName : `${cleanName}.jpg`;
    triggerFileDownload(resultBlob, filename);
    onNotifyRef.current('Download Started', `Saved ${filename}`, 'success');
  }, [resultBlob, customFilename, sourceFile]);

  const handleCopyImage = useCallback(async () => {
    if (!resultBlob) return;
    const res = await copyImageToClipboard(resultBlob, { width: targetWidth, height: targetHeight });
    if (res.success) {
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
      onNotifyRef.current('Copied to Clipboard', 'PAN compliant photo copied.', 'success');
    } else {
      onNotifyRef.current('Copy Failed', res.error || 'Clipboard copy unsupported.', 'error');
    }
  }, [resultBlob, targetWidth, targetHeight]);

  const handleShareImage = useCallback(async () => {
    if (!resultBlob) return;
    const cleanName = sourceFile ? sourceFile.name.replace(/\.[^/.]+$/, '') : 'pan-photo';
    const filename = `${cleanName}-${targetWidth}x${targetHeight}.jpg`;
    const shared = await shareFileOrBlob({
      blob: resultBlob,
      filename,
      title: 'PAN Card Photo',
      text: `PAN Photo (${targetWidth}×${targetHeight}px, ${formatBytes(resultSizeBytes)})`,
    });
    if (shared.shared) {
      onNotifyRef.current('Shared Successfully', '', 'success');
    }
  }, [resultBlob, sourceFile, targetWidth, targetHeight, resultSizeBytes]);

  const handleResetFile = useCallback(() => {
    ++loadSeqRef.current;
    ++compileSeqRef.current;
    ++processSeqRef.current;
    if (resultUrlRef.current) {
      revokeSafeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    if (sourceUrlRef.current) {
      revokeSafeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = null;
    }
    if (croppedAiUrlRef.current) {
      revokeSafeObjectURL(croppedAiUrlRef.current);
      croppedAiUrlRef.current = null;
    }
    setCroppedAiImg(null);
    setIsCropLockedForAi(false);
    setHasAiEdits(false);
    preLockStateRef.current = null;
    setResultUrl(null);
    setResultBlob(null);
    setImageElement(null);
    setRawImageElement(null);
    setImageSrc(null);
    setSourceFile(null);
    setShowCompressedPreview(false);
    setActiveTab('portal');
    setUploadError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, []);

  // Strict Real Portal Compliance Checks
  const isSizeCompliant =
    Boolean(resultBlob) &&
    resultSizeBytes >= targetMinKb * 1024 &&
    resultSizeBytes <= targetMaxKb * 1024;
  const isDpiCompliant =
    Boolean(resultBlob) && Math.abs((verifiedDpi || targetDpi) - targetDpi) <= 1;
  const isAllCompliant = isSizeCompliant && isDpiCompliant;

  // Global Keyboard Shortcuts (safely skips inputs, buttons, and links!)
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        tag === 'a' ||
        el?.isContentEditable
      ) {
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        setSelectedPreset('protean-197x276');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        setSelectedPreset('utiitsl-213x213');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        setSelectedPreset('custom');
        return;
      }

      if (!imageElement) return;

      if (e.key === 'd' || e.key === 'D' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        if (resultBlob) handleDownload();
        return;
      }
      if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && resultBlob) {
        e.preventDefault();
        void handleCopyImage();
        return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        rotateCW();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleFlipH();
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowGuides((prev) => !prev);
        return;
      }

      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudge(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudge(step, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudge(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudge(0, step);
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        setZoom((prev) => Math.min(3.5, parseFloat((prev + 0.08).toFixed(2))));
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        setZoom((prev) => Math.max(0.6, parseFloat((prev - 0.08).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [imageElement, resultBlob, handleDownload, handleCopyImage, rotateCW, toggleFlipH, nudge]);

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!imageElement) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!imageElement) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!imageElement) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files?.length) {
          handleFileSelected(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept={PHOTO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleFileSelected(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && imageElement && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop photo to replace
            </span>
          </div>
        </div>
      )}

      {!imageElement ? (
        <div className="space-y-4">
          <ImageDropzoneShell
            title="PAN Photo Resizer & DPI Formatter"
            srSubtitle="Crop, resize, and align photos with exact NSDL & UTIITSL dimensions, 20–50 KB size, and 200/300 DPI."
            ariaLabel="Drop photo or click to browse"
            accept={PHOTO_ACCEPT}
            isBusy={isLoadingFile}
            errorMessage={uploadError}
            isDark={isDark}
            onFilesSelected={handleFileSelected}
          />
          <GovToolGuideSection toolId="pan-photo-resize" />
        </div>
      ) : (
        <>
          <WorkbenchHeader
            title="PAN Photo Resizer"
            onReset={handleResetFile}
            onReplace={() => replaceInputRef.current?.click()}
            replaceLabel="Change image"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            thumbnailSrc={imageSrc}
            iconFallback={<ImageIcon className="w-3.5 h-3.5" />}
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={
              <>
                <span>{targetWidth} × {targetHeight} px</span>
                <span>·</span>
                <span>{targetDpi} DPI</span>
                {sourceFile && (
                  <>
                    <span>·</span>
                    <span className="font-semibold">{formatBytes(sourceFile.size)}</span>
                  </>
                )}
              </>
            }
            headerAction={
              <button
                type="button"
                onClick={handleAutoFitFace}
                disabled={isAutoFraming}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border disabled:opacity-50 ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
                title="Auto-center face inside PAN frame"
              >
                <ScanFace className="w-3 h-3 text-zinc-500" />
                <span>{isAutoFraming ? 'Aligning...' : 'Auto Face'}</span>
              </button>
            }
            canvasClassName="p-0"
            canvasContent={
              <div
                ref={canvasContainerRef}
                tabIndex={0}
                className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none focus:outline-none touch-none ${
                  showCompressedPreview ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                }`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                {/* Clean spotlight outer context layer */}
                {!showCompressedPreview && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
                    <div
                      ref={dimLayerRef}
                      className="flex items-center justify-center origin-center"
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`,
                        transformOrigin: 'center center',
                        filter: `brightness(${brightness}%) contrast(${contrast}%)`,
                        transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                      }}
                    >
                      <img
                        src={imageSrc || imageElement.src}
                        alt=""
                        aria-hidden="true"
                        className="max-w-none pointer-events-none select-none"
                        style={{ width: `${baseW}px`, height: `${baseH}px` }}
                        draggable={false}
                      />
                    </div>
                    <div className="absolute inset-0 bg-zinc-950/60" />
                  </div>
                )}

                {/* Pure crop frame with zero floating badges or noisy overlays */}
                <div
                  ref={viewportRef}
                  className="relative overflow-hidden border-2 border-white rounded-xs shadow-2xl bg-white dark:bg-zinc-900 pointer-events-none"
                  style={{ width: `${boxW}px`, height: `${boxH}px` }}
                >
                  {studioProcessing && (
                    <HumanLoadingOverlay
                      stage={studioStage}
                      percent={studioProgress}
                      accentColor="rose"
                    />
                  )}

                  {showCompressedPreview && resultUrl ? (
                    <img
                      src={resultUrl}
                      alt="Final compressed PAN photo"
                      className="w-full h-full object-contain pointer-events-none select-none"
                      draggable={false}
                    />
                  ) : (
                    <div
                      ref={cropLayerRef}
                      className="absolute inset-0 flex items-center justify-center origin-center pointer-events-none"
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom * (flipH ? -1 : 1)}, ${zoom})`,
                        transformOrigin: 'center center',
                        filter: `brightness(${brightness}%) contrast(${contrast}%)`,
                        transition: isDragging ? 'none' : 'transform 0.05s ease-out',
                      }}
                    >
                      <img
                        src={imageSrc || imageElement.src}
                        alt="PAN Photo Crop Preview"
                        className="max-w-none pointer-events-none select-none"
                        style={{ width: `${baseW}px`, height: `${baseH}px` }}
                        draggable={false}
                      />
                    </div>
                  )}

                  {showGuides && !showCompressedPreview && (
                    <div className="absolute inset-0 pointer-events-none">
                      <div className="absolute left-1/2 -translate-x-1/2 top-[11%] w-[58%] h-[56%] rounded-full border border-dashed border-white/60 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
                      <div className="absolute top-[37%] left-[15%] right-[15%] border-t border-dotted border-white/45" />
                    </div>
                  )}
                </div>
              </div>
            }
            footerLeft={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!resultUrl}
                  onClick={() => setShowCompressedPreview((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    showCompressedPreview
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>{showCompressedPreview ? 'Edit Crop' : 'Preview Output'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuides((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? isDark
                        ? 'bg-zinc-800 text-zinc-200'
                        : 'bg-zinc-100 text-zinc-800'
                      : isDark
                        ? 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
                        : 'bg-zinc-50 text-zinc-400 hover:text-zinc-700'
                  }`}
                  title={showGuides ? 'Hide oval guide [G]' : 'Show oval guide [G]'}
                >
                  {showGuides ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>Guide</span>
                </button>
              </div>
            }
            onCopy={() => void handleCopyImage()}
            isCopied={isCopied}
            copyDisabled={!resultBlob || isProcessing}
            onShare={() => void handleShareImage()}
            shareDisabled={!resultBlob || isProcessing}
            rightSummaryCard={
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {sourceFile ? formatBytes(sourceFile.size) : '...'}
                    </span>
                    <span className="text-zinc-400">→</span>
                    <span
                      className={`text-sm font-bold ${
                        isAllCompliant
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isDark
                            ? 'text-zinc-100'
                            : 'text-zinc-900'
                      }`}
                    >
                      {resultBlob ? formatBytes(resultSizeBytes) : '...'}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold shrink-0 ${
                      !resultBlob || isLiveSyncing
                        ? isDark
                          ? 'bg-zinc-800 text-zinc-400'
                          : 'bg-zinc-100 text-zinc-500'
                        : isAllCompliant
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {!resultBlob || isLiveSyncing
                      ? 'Syncing...'
                      : isAllCompliant
                        ? 'PASS'
                        : 'Adjust'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {targetWidth}×{targetHeight} px · {verifiedDpi || targetDpi} DPI · Limit {targetMinKb}–{targetMaxKb} KB
                </div>
              </>
            }
            rightControls={
              <>
                {/* Monochrome 3-Tab Switcher matching app design system */}
                <div
                  className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${
                    isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100/80 border-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('portal');
                      if (isCropLockedForAi && !hasAiEdits) {
                        handleUnlockRawCrop();
                      }
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'portal'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>Portal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiStudioMounted(true);
                      setActiveTab('background');
                      if (!isCropLockedForAi) {
                        void compileCurrentCropForAi();
                      }
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'background'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>White BG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tone')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      activeTab === 'tone'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Tone</span>
                  </button>
                </div>

                {/* TAB 1: Portal Presets & Framing Controls */}
                {activeTab === 'portal' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(Object.keys(PHOTO_PRESETS) as PhotoPortalPreset[]).map((key) => {
                        const preset = PHOTO_PRESETS[key];
                        const active = selectedPreset === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedPreset(key)}
                            className={`py-2 px-2 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                : isDark
                                  ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-300'
                            }`}
                          >
                            <div className="text-[11px] font-semibold leading-tight truncate">
                              {key === 'custom'
                                ? 'Custom'
                                : key.startsWith('protean')
                                  ? 'NSDL / Protean'
                                  : 'UTIITSL'}
                            </div>
                            <div
                              className={`text-[9px] font-mono mt-0.5 truncate ${
                                active ? 'opacity-80' : 'text-zinc-500'
                              }`}
                            >
                              {key === 'custom'
                                ? 'Own Specs'
                                : `${preset.width}×${preset.height} · ${preset.minKb}-${preset.maxKb}KB`}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {selectedPreset === 'custom' && (
                      <div
                        className={`p-2.5 rounded-xl border grid grid-cols-3 gap-2 text-[11px] ${
                          isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                        }`}
                      >
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">Width (px)</span>
                          <input
                            type="number"
                            min={32}
                            max={2400}
                            value={draftCustom.w}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, w: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 32) {
                                setCustomW(Math.min(2400, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(32, Math.min(2400, Math.round(Number(draftCustom.w) || 197)));
                              setCustomW(clamped);
                              setDraftCustom((d) => ({ ...d, w: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">Height (px)</span>
                          <input
                            type="number"
                            min={32}
                            max={2400}
                            value={draftCustom.h}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, h: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 32) {
                                setCustomH(Math.min(2400, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(32, Math.min(2400, Math.round(Number(draftCustom.h) || 276)));
                              setCustomH(clamped);
                              setDraftCustom((d) => ({ ...d, h: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">DPI</span>
                          <input
                            type="number"
                            min={72}
                            max={600}
                            value={draftCustom.dpi}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, dpi: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 72) {
                                setCustomDpi(Math.min(600, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(72, Math.min(600, Math.round(Number(draftCustom.dpi) || 200)));
                              setCustomDpi(clamped);
                              setDraftCustom((d) => ({ ...d, dpi: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-zinc-500">Min KB</span>
                          <input
                            type="number"
                            min={5}
                            max={2000}
                            value={draftCustom.minKb}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, minKb: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 5) {
                                setCustomMinKb(Math.min(2000, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(5, Math.min(2000, Math.round(Number(draftCustom.minKb) || 20)));
                              setCustomMinKb(clamped);
                              setDraftCustom((d) => ({ ...d, minKb: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5 col-span-2">
                          <span className="text-[10px] text-zinc-500">Max KB</span>
                          <input
                            type="number"
                            min={5}
                            max={2500}
                            value={draftCustom.maxKb}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftCustom((d) => ({ ...d, maxKb: val }));
                              const num = Number(val);
                              if (val !== '' && Number.isFinite(num) && num >= 5) {
                                setCustomMaxKb(Math.min(2500, Math.round(num)));
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(
                                customMinKb,
                                Math.min(2500, Math.round(Number(draftCustom.maxKb) || 50))
                              );
                              setCustomMaxKb(clamped);
                              setDraftCustom((d) => ({ ...d, maxKb: String(clamped) }));
                            }}
                            className={`w-full px-2 py-1 rounded border font-mono text-xs ${
                              isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </label>
                      </div>
                    )}

                    {/* Clean Zoom Control */}
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-zinc-600 dark:text-zinc-400">
                          Zoom ({Math.round(zoom * 100)}%)
                        </span>
                        <div className="flex items-center gap-1">
                          {[
                            { label: 'Fit', val: 1 },
                            { label: '125%', val: 1.25 },
                            { label: '150%', val: 1.5 },
                          ].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => setZoom(p.val)}
                              className={`px-1.5 py-0.5 text-[10px] font-mono rounded transition-colors cursor-pointer ${
                                Math.abs(zoom - p.val) < 0.05
                                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-semibold'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setZoom((prev) => Math.max(0.6, parseFloat((prev - 0.1).toFixed(2))))}
                          className="w-6 h-6 rounded flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                          title="Zoom Out [-]"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="range"
                          min="0.6"
                          max="3.5"
                          step="0.05"
                          value={zoom}
                          aria-label="Photo zoom"
                          onChange={(e) => setZoom(parseFloat(e.target.value))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                        <button
                          type="button"
                          onClick={() => setZoom((prev) => Math.min(3.5, parseFloat((prev + 0.1).toFixed(2))))}
                          className="w-6 h-6 rounded flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                          title="Zoom In [= or +]"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isCropLockedForAi && hasAiEdits && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px]">
                        <span className="text-zinc-500 dark:text-zinc-400 truncate">
                          Using cropped AI photo
                        </span>
                        <button
                          type="button"
                          onClick={handleUnlockRawCrop}
                          className="font-semibold text-red-600 hover:underline shrink-0 cursor-pointer"
                        >
                          Re-crop Original
                        </button>
                      </div>
                    )}

                    {/* Orientation & Frame Actions */}
                    <div className="grid grid-cols-5 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRotation((prev) => (prev - 90 + 360) % 360)}
                        className="py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                        title="Rotate -90°"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={rotateCW}
                        className="py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                        title="Rotate +90° [T]"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleFlipH}
                        className={`py-1.5 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                          flipH
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900'
                        }`}
                        title="Flip Horizontal [H]"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCenter}
                        className="col-span-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Reset position and zoom"
                      >
                        Center
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2: White / Blue BG & AI Retouch (Runs on tightly cropped 3x portrait for 3-5x speedup) */}
                {aiStudioMounted && (
                  <div className={activeTab === 'background' ? 'space-y-2' : 'hidden'}>
                    {isCompilingCrop ? (
                      <div className="py-6 text-center text-xs text-zinc-500 font-mono">
                        Preparing cropped portrait for fast AI...
                      </div>
                    ) : (
                      <CyberCafeAiStudio
                        rawImage={croppedAiImg || rawImageElement}
                        maxWorkingDimension={900}
                        fastStudioMode={true}
                        onProcessedImage={handleStudioProcessedImage}
                        onNotify={onNotify}
                        onProcessingChange={(processing, stage, pct) => {
                          setStudioProcessing(processing);
                          if (stage) setStudioStage(stage);
                          if (typeof pct === 'number') setStudioProgress(pct);
                        }}
                      />
                    )}
                    {isCropLockedForAi && (
                      <button
                        type="button"
                        onClick={() => {
                          handleUnlockRawCrop();
                          setActiveTab('portal');
                        }}
                        className="w-full py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer transition-colors"
                      >
                        Re-crop Original Photo
                      </button>
                    )}
                  </div>
                )}

                {/* TAB 3: Light & Tone Adjustments */}
                {activeTab === 'tone' && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-2.5 text-[11px]">
                      <div>
                        <div className="flex justify-between text-zinc-500 dark:text-zinc-400 mb-1">
                          <span>Brightness</span>
                          <span className="font-mono">{brightness}%</span>
                        </div>
                        <input
                          type="range"
                          min="70"
                          max="140"
                          step="2"
                          value={brightness}
                          onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-zinc-500 dark:text-zinc-400 mb-1">
                          <span>Contrast</span>
                          <span className="font-mono">{contrast}%</span>
                        </div>
                        <input
                          type="range"
                          min="70"
                          max="140"
                          step="2"
                          value={contrast}
                          onChange={(e) => setContrast(parseInt(e.target.value, 10))}
                          className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setBrightness(108);
                          setContrast(108);
                        }}
                        className="py-1.5 px-2.5 rounded-xl text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white cursor-pointer transition-colors"
                      >
                        Studio Light Boost
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBrightness(100);
                          setContrast(100);
                        }}
                        className="py-1.5 px-2.5 rounded-xl text-[11px] font-medium bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-750 text-zinc-700 dark:text-zinc-300 cursor-pointer transition-colors"
                      >
                        Reset Tone
                      </button>
                    </div>
                  </div>
                )}
              </>
            }
            rightActions={
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!resultBlob || isProcessing}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>
                    {resultBlob
                      ? `Download Photo (${formatBytes(resultSizeBytes)})`
                      : 'Preparing Photo...'}
                  </span>
                </button>

                {resultBlob && (
                  <SendToToolBar
                    currentToolId="pan-photo-resize"
                    targets={['compressor', 'resizer', 'image-to-pdf', 'gov-compressor']}
                    getFiles={() => [
                      new File(
                        [resultBlob],
                        `${customFilename.trim() || 'pan-photo'}.jpg`,
                        { type: 'image/jpeg' }
                      ),
                    ]}
                  />
                )}
              </>
            }
          />

          <MobileStickyBar
            onDownload={handleDownload}
            disabled={!resultBlob || isProcessing}
            isProcessing={isProcessing || isLiveSyncing}
            statsLabel={resultBlob ? formatBytes(resultSizeBytes) : `${targetWidth}×${targetHeight}px`}
            statsSubLabel={`${targetWidth}×${targetHeight}px · ${verifiedDpi || targetDpi} DPI`}
            badge={isAllCompliant ? 'PASS' : undefined}
            downloadLabel={
              resultBlob ? `Download (${formatBytes(resultSizeBytes)})` : 'Formatting...'
            }
          />

          <div className="pt-2">
            <GovToolGuideSection toolId="pan-photo-resize" />
          </div>
        </>
      )}
    </div>
  );
};
