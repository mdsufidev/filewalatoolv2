'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import {
  FileText,
  Copy,
  Check,
  Download,
  RotateCw,
  Sparkles,
  UploadCloud,
  Loader2,
  Wand2,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { useTheme } from '../../../core/themeContext';
import { CanvasEngine } from '../../../core/engine/CanvasEngine';
import {
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../../utils/memory';

const IMAGE_ACCEPT = 'image/*,.svg,.heic,.heif,.avif,.webp,.bmp,.ico,.gif';

const OCR_LANGUAGES = [
  { code: 'eng', label: 'English' },
  { code: 'hin', label: 'Hindi (हिन्दी)' },
  { code: 'eng+hin', label: 'English + Hindi' },
  { code: 'mar', label: 'Marathi (मराठी)' },
  { code: 'ben', label: 'Bengali (বাংলা)' },
  { code: 'tam', label: 'Tamil (தமிழ்)' },
  { code: 'tel', label: 'Telugu (తెలుగు)' },
  { code: 'guj', label: 'Gujarati (ગુજરાતી)' },
  { code: 'spa', label: 'Spanish (Español)' },
  { code: 'fra', label: 'French (Français)' },
  { code: 'deu', label: 'German (Deutsch)' },
  { code: 'ara', label: 'Arabic (العربية)' },
];

function isValidImageFile(file: File): boolean {
  if (!file || file.size <= 0) return false;
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|avif|heic|heif|svg|bmp|gif|ico)$/i.test(file.name);
}

interface ImageToTextToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const ImageToTextTool: React.FC<ImageToTextToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageElement, setImageElement] = useState<HTMLImageElement | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('extracted-text');
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  // Pre-processing & OCR state
  const [language, setLanguage] = useState<string>('eng');
  const [rotation, setRotation] = useState<number>(0);
  const [enhanceForOcr, setEnhanceForOcr] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanStage, setScanStage] = useState<string>('');
  const [extractedText, setExtractedText] = useState<string>('');
  const [hasExtracted, setHasExtracted] = useState<boolean>(false);
  const [showImageView, setShowImageView] = useState<boolean>(false);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const loadedInitialFileRef = useRef<File | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const scanSeqRef = useRef<number>(0);
  const workerRef = useRef<any>(null);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++scanSeqRef.current;
      if (sourceUrlRef.current) {
        revokeSafeObjectURL(sourceUrlRef.current);
        sourceUrlRef.current = null;
      }
      if (workerRef.current) {
        try {
          void workerRef.current.terminate();
        } catch {
          // ignore
        }
        workerRef.current = null;
      }
    };
  }, []);

  const handleFileSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;

    if (!isValidImageFile(file)) {
      const msg = 'Please select a valid JPG, PNG, WebP, HEIC, or SVG image.';
      setUploadError(msg);
      onNotifyRef.current('Invalid File', msg, 'error');
      return;
    }

    const loadId = ++loadSeqRef.current;
    ++scanSeqRef.current;
    setUploadError(null);
    setIsLoadingFile(true);
    setIsScanning(false);
    setScanProgress(0);
    setExtractedText('');
    setHasExtracted(false);
    setShowImageView(false);
    setConfidence(null);

    CanvasEngine.loadImage(file, { maxDimension: 2200 })
      .then((img) => {
        if (loadId !== loadSeqRef.current) {
          if (img.src.startsWith('blob:')) revokeSafeObjectURL(img.src);
          return;
        }
        if (sourceUrlRef.current && sourceUrlRef.current !== img.src) {
          revokeSafeObjectURL(sourceUrlRef.current);
        }
        sourceUrlRef.current = img.src.startsWith('blob:') ? img.src : null;

        setSourceFile(file);
        setImageElement(img);
        setImageSrc(img.src);
        setRotation(0);
        setCustomFilename(`${file.name.replace(/\.[^/.]+$/, '') || 'image'}-text`);
        onNotifyRef.current('Image Loaded', 'Click Extract Text to scan characters locally.', 'info');
      })
      .catch(() => {
        if (loadId !== loadSeqRef.current) return;
        setUploadError('Could not decode the selected image.');
        onNotifyRef.current('Load Error', 'Could not parse the selected image file.', 'error');
      })
      .finally(() => {
        if (loadId === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      });
  }, []);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            handleFileSelected([file]);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleFileSelected]);

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      handleFileSelected([initialFile]);
    }
  }, [initialFile, handleFileSelected]);

  const buildPreprocessedCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!imageElement) return null;
    const natW = imageElement.naturalWidth || imageElement.width || 1;
    const natH = imageElement.naturalHeight || imageElement.height || 1;
    const isSideways = rotation === 90 || rotation === 270;
    const effW = isSideways ? natH : natW;
    const effH = isSideways ? natW : natH;

    // Upscale small screenshots/photos for sharper Tesseract recognition
    const targetMaxSide = enhanceForOcr ? Math.max(effW, effH, 1600) : Math.max(effW, effH);
    const scale = Math.min(2.5, targetMaxSide / Math.max(effW, effH));
    const outW = Math.max(1, Math.round(effW * scale));
    const outH = Math.max(1, Math.round(effH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(imageElement, (-natW * scale) / 2, (-natH * scale) / 2, natW * scale, natH * scale);
    ctx.restore();

    if (enhanceForOcr) {
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // Gentle high-contrast grayscale boost keeping anti-aliased edges intact
        const boosted = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.35 + 128)));
        d[i] = boosted;
        d[i + 1] = boosted;
        d[i + 2] = boosted;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    return canvas;
  }, [imageElement, rotation, enhanceForOcr]);

  const handleExtractText = useCallback(async () => {
    if (!imageElement || isScanning) return;
    const seq = ++scanSeqRef.current;
    setIsScanning(true);
    setScanProgress(5);
    setScanStage('Preparing image for OCR...');

    const canvas = buildPreprocessedCanvas();
    if (!canvas) {
      setIsScanning(false);
      onNotifyRef.current('OCR Error', 'Could not prepare image canvas.', 'error');
      return;
    }

    try {
      if (workerRef.current) {
        try {
          await workerRef.current.terminate();
        } catch {
          // ignore
        }
        workerRef.current = null;
      }

      setScanProgress(15);
      setScanStage(`Loading ${language.toUpperCase()} OCR model...`);

      const worker = await createWorker(language, 1, {
        logger: (m: { status?: string; progress?: number }) => {
          if (seq !== scanSeqRef.current) return;
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            const pct = Math.min(98, Math.round(30 + m.progress * 68));
            setScanProgress(pct);
            setScanStage('Recognizing characters & lines...');
          } else if (m.status) {
            setScanStage(m.status);
          }
        },
      });

      if (seq !== scanSeqRef.current) {
        await worker.terminate();
        return;
      }
      workerRef.current = worker;

      const { data } = await worker.recognize(canvas);
      if (seq !== scanSeqRef.current) return;

      const cleanText = (data?.text || '').trim();
      const conf = typeof data?.confidence === 'number' ? Math.round(data.confidence) : null;

      setExtractedText(cleanText);
      setHasExtracted(true);
      setShowImageView(false);
      setConfidence(conf);
      setScanProgress(100);
      setScanStage('Extraction complete');

      if (cleanText) {
        onNotifyRef.current(
          'Text Extracted!',
          `Found ${cleanText.split(/\s+/).filter(Boolean).length} words${conf !== null ? ` (${conf}% confidence)` : ''}.`,
          'success'
        );
      } else {
        onNotifyRef.current(
          'No Text Detected',
          'Try rotating the image or switching language.',
          'info'
        );
      }
    } catch (err: unknown) {
      if (seq !== scanSeqRef.current) return;
      const msg = err instanceof Error ? err.message : 'OCR processing failed';
      onNotifyRef.current('OCR Failed', msg, 'error');
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      if (workerRef.current) {
        try {
          await workerRef.current.terminate();
        } catch {
          // ignore
        }
        workerRef.current = null;
      }
      if (seq === scanSeqRef.current) {
        setIsScanning(false);
      }
    }
  }, [imageElement, isScanning, buildPreprocessedCanvas, language]);

  const handleCopyText = useCallback(async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
      onNotifyRef.current('Copied!', 'Extracted text copied to clipboard.', 'success');
    } catch {
      onNotifyRef.current('Copy Failed', 'Clipboard permission denied.', 'error');
    }
  }, [extractedText]);

  const handleDownloadTxt = useCallback(() => {
    if (!extractedText) return;
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    const base = customFilename.trim() || 'extracted-text';
    const filename = base.toLowerCase().endsWith('.txt') ? base : `${base}.txt`;
    triggerFileDownload(blob, filename);
    onNotifyRef.current('Saved TXT', filename, 'success');
  }, [extractedText, customFilename]);

  const handleDownloadDocx = useCallback(async () => {
    if (!extractedText) return;
    try {
      const lines = extractedText.split(/\r?\n/);
      const doc = new Document({
        sections: [
          {
            children: lines.map(
              (line) =>
                new Paragraph({
                  children: [new TextRun({ text: line, size: 22 })],
                })
            ),
          },
        ],
      });
      const blob = await Packer.toBlob(doc);
      const base = customFilename.trim() || 'extracted-text';
      const filename = base.toLowerCase().endsWith('.docx') ? base : `${base}.docx`;
      triggerFileDownload(blob, filename);
      onNotifyRef.current('Saved Word (.docx)', filename, 'success');
    } catch {
      onNotifyRef.current('Export Failed', 'Could not create Word document.', 'error');
    }
  }, [extractedText, customFilename]);

  const handleCleanLineBreaks = useCallback(() => {
    if (!extractedText) return;
    const cleaned = extractedText
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    setExtractedText(cleaned);
    onNotifyRef.current('Formatted', 'Cleaned extra blank spaces and line breaks.', 'info');
  }, [extractedText]);

  const handleResetFile = useCallback(() => {
    ++loadSeqRef.current;
    ++scanSeqRef.current;
    if (sourceUrlRef.current) {
      revokeSafeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = null;
    }
    setSourceFile(null);
    setImageElement(null);
    setImageSrc(null);
    setExtractedText('');
    setHasExtracted(false);
    setShowImageView(false);
    setConfidence(null);
    setIsScanning(false);
    setUploadError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, []);

  const wordCount = extractedText.trim() ? extractedText.trim().split(/\s+/).length : 0;
  const charCount = extractedText.length;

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
        accept={IMAGE_ACCEPT}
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
              Drop image to extract text
            </span>
          </div>
        </div>
      )}

      {!imageElement ? (
        <div className="space-y-4">
          <ImageDropzoneShell
            title="Image to Text Converter (OCR)"
            srSubtitle="Extract editable text from photos, screenshots, books, and documents in English or Hindi 100% locally in your browser."
            ariaLabel="Drop image or screenshot or click to browse"
            accept={IMAGE_ACCEPT}
            isBusy={isLoadingFile}
            errorMessage={uploadError}
            isDark={isDark}
            onFilesSelected={handleFileSelected}
          />
          <ImageToolGuideSection toolId="image-to-text" />
        </div>
      ) : (
        <>
          <WorkbenchHeader
            title="Image to Text (OCR)"
            onReset={handleResetFile}
            onReplace={() => replaceInputRef.current?.click()}
            replaceLabel="Change image"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            thumbnailSrc={imageSrc}
            iconFallback={<FileText className="w-3.5 h-3.5" />}
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={
              <>
                <span>
                  {imageElement.naturalWidth} × {imageElement.naturalHeight} px
                </span>
                {sourceFile && (
                  <>
                    <span>·</span>
                    <span className="font-semibold">{formatBytes(sourceFile.size)}</span>
                  </>
                )}
              </>
            }
            headerAction={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                  title="Rotate image 90° clockwise"
                >
                  <RotateCw className="w-3 h-3 text-zinc-500" />
                  <span>{rotation}°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEnhanceForOcr((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                    enhanceForOcr
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                      : isDark
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-300'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                  }`}
                  title="Upscale & enhance contrast for sharper OCR"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>OCR Boost</span>
                </button>
              </div>
            }
            canvasContent={
              <div className="relative w-full h-full flex items-center justify-center">
                {hasExtracted && !showImageView ? (
                  <textarea
                    value={extractedText}
                    onChange={(e) => setExtractedText(e.target.value)}
                    placeholder="No text detected. Try rotating the image or switching language, then click Re-scan."
                    className={`w-full h-full p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-red-500 select-text font-sans ${
                      isDark
                        ? 'bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600'
                        : 'bg-white border-zinc-200 text-zinc-900 placeholder:text-zinc-400'
                    }`}
                  />
                ) : (
                  <img
                    src={imageSrc || imageElement.src}
                    alt="OCR Input Preview"
                    className={`object-contain rounded-lg shadow-md border border-zinc-200 dark:border-zinc-800 bg-white transition-transform duration-150 ${
                      rotation === 90 || rotation === 270
                        ? 'max-h-[300px] max-w-[300px] sm:max-h-[340px] sm:max-w-[340px]'
                        : 'max-h-full max-w-full'
                    }`}
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      filter: enhanceForOcr ? 'grayscale(100%) contrast(125%)' : 'none',
                    }}
                  />
                )}

                {isScanning && (
                  <div className="absolute inset-0 bg-zinc-950/65 backdrop-blur-xs rounded-xl flex items-center justify-center p-4 z-10">
                    <div className="w-full max-w-xs p-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border border-[#E2E0D8] dark:border-[#2A2A27] space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-100">
                        <span className="flex items-center gap-1.5 truncate">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600 shrink-0" />
                          <span className="truncate">{scanStage || 'Recognizing text...'}</span>
                        </span>
                        <span className="font-mono font-semibold shrink-0">{scanProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-red-600 transition-all duration-200"
                          style={{ width: `${scanProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            }
            footerLeft={
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500">
                {hasExtracted && (
                  <button
                    type="button"
                    onClick={() => setShowImageView((v) => !v)}
                    className={`px-2 py-0.5 rounded-md text-xs font-sans font-medium transition-colors cursor-pointer ${
                      showImageView
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                          : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    {showImageView ? 'Show Text' : 'View Image'}
                  </button>
                )}
                <span>{enhanceForOcr ? 'High-Contrast OCR' : 'Original Colors'}</span>
                {confidence !== null && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {confidence}% confidence
                    </span>
                  </>
                )}
              </div>
            }
            onCopy={extractedText ? () => void handleCopyText() : undefined}
            isCopied={isCopied}
            copyDisabled={!extractedText || isScanning}
            rightSummaryCard={
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2 min-w-0 font-mono text-xs tabular-nums">
                    <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {wordCount} words
                    </span>
                    <span className="text-zinc-400">·</span>
                    <span className="text-zinc-500 dark:text-zinc-400">{charCount} chars</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold shrink-0 ${
                      isScanning
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : hasExtracted && extractedText
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-400'
                            : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {isScanning ? 'Scanning...' : hasExtracted ? 'Extracted' : 'Ready'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  Language: {OCR_LANGUAGES.find((l) => l.code === language)?.label || language}
                </div>
              </>
            }
            rightControls={
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    Text Language
                  </span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    disabled={isScanning}
                    className={`w-full px-2.5 py-2 rounded-xl border text-xs font-medium focus:outline-none cursor-pointer ${
                      isDark
                        ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                    }`}
                  >
                    {OCR_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>

                {hasExtracted ? (
                  <div className="space-y-2 pt-1">
                    {extractedText && (
                      <div className="relative">
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Find word in extracted text..."
                          className={`w-full px-2.5 py-1.5 pr-16 rounded-xl border text-xs focus:outline-none ${
                            isDark
                              ? 'bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder:text-zinc-400'
                          }`}
                        />
                        {searchQuery.trim() && (
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-500">
                            {extractedText.toLowerCase().split(searchQuery.trim().toLowerCase()).length - 1} found
                          </span>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={!extractedText}
                        onClick={handleCleanLineBreaks}
                        className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40 ${
                          isDark
                            ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        Clean Line Breaks
                      </button>
                      <button
                        type="button"
                        disabled={!extractedText}
                        onClick={() => {
                          setExtractedText('');
                          setHasExtracted(false);
                          setShowImageView(false);
                          setConfidence(null);
                        }}
                        className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
                          isDark
                            ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:text-red-500'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-red-600'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear Text</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => void handleExtractText()}
                      className={`w-full py-1.5 px-3 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                        isDark
                          ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                      }`}
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-scan Image</span>
                    </button>
                    {extractedText && (
                      <div className="lg:hidden grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={handleDownloadTxt}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            isDark
                              ? 'border-zinc-800 bg-zinc-950 text-zinc-200'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Save .TXT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadDocx()}
                          className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            isDark
                              ? 'border-zinc-800 bg-zinc-950 text-zinc-200'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Save .DOCX</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed pt-1">
                    Click <strong>Extract Text (OCR)</strong> below. Once scanned, the full editable text will open directly in the main workspace.
                  </p>
                )}
              </div>
            }
            rightActions={
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={hasExtracted && extractedText ? () => void handleCopyText() : () => void handleExtractText()}
                  disabled={isScanning}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isScanning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : hasExtracted && extractedText ? (
                    isCopied ? (
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    ) : (
                      <Copy className="w-4 h-4 stroke-[2.5]" />
                    )
                  ) : (
                    <Sparkles className="w-4 h-4 stroke-[2.5]" />
                  )}
                  <span>
                    {isScanning
                      ? `Extracting (${scanProgress}%)...`
                      : hasExtracted && extractedText
                        ? isCopied
                          ? 'Copied to Clipboard!'
                          : `Copy Text (${wordCount} words)`
                        : 'Extract Text (OCR)'}
                  </span>
                </button>

                {extractedText && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        isDark
                          ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                      }`}
                    >
                      <Download className="w-3 h-3" />
                      <span>Save .TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadDocx()}
                      className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        isDark
                          ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                      }`}
                    >
                      <Download className="w-3 h-3" />
                      <span>Save .DOCX</span>
                    </button>
                  </div>
                )}
              </div>
            }
          />

          <MobileStickyBar
            onDownload={hasExtracted && extractedText ? () => void handleCopyText() : () => void handleExtractText()}
            disabled={isScanning}
            isProcessing={isScanning}
            statsLabel={hasExtracted ? `${wordCount} words` : 'Ready'}
            statsSubLabel={OCR_LANGUAGES.find((l) => l.code === language)?.label || language}
            badge={confidence !== null ? `${confidence}%` : undefined}
            downloadLabel={
              isScanning
                ? `Scanning ${scanProgress}%`
                : hasExtracted && extractedText
                  ? 'Copy Text'
                  : 'Extract Text'
            }
          />

          <div className="pt-2">
            <ImageToolGuideSection toolId="image-to-text" />
          </div>
        </>
      )}
    </div>
  );
};
