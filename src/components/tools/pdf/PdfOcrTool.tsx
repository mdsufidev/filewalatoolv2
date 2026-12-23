'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createWorker } from 'tesseract.js';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import {
  FileText,
  Copy,
  Check,
  Download,
  Sparkles,
  UploadCloud,
  Loader2,
  Wand2,
  Trash2,
  RefreshCw,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { LockedPdfModal } from './LockedPdfModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import { useTheme } from '../../../core/themeContext';
import {
  createSafeObjectURL,
  revokeSafeObjectURL,
  formatBytes,
  triggerFileDownload,
} from '../../../utils/memory';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import {
  inspectPdfSafely,
  unlockPdfWithPassword,
  PdfPasswordError,
} from '../../../utils/pdfUnlock';

ensurePdfWorkerInitialized();

export type ExtractionMode = 'hybrid' | 'ocr-only' | 'digital-only';

export const OCR_LANGUAGES = [
  { code: 'eng', name: 'English' },
  { code: 'hin', name: 'Hindi (हिन्दी)' },
  { code: 'eng+hin', name: 'English + Hindi' },
  { code: 'mar', name: 'Marathi (मराठी)' },
  { code: 'ben', name: 'Bengali (বাংলা)' },
  { code: 'tam', name: 'Tamil (தமிழ்)' },
  { code: 'tel', name: 'Telugu (తెలుగు)' },
  { code: 'guj', name: 'Gujarati (ગુજરાતી)' },
  { code: 'spa', name: 'Spanish (Español)' },
  { code: 'fra', name: 'French (Français)' },
  { code: 'deu', name: 'German (Deutsch)' },
  { code: 'ara', name: 'Arabic (العربية)' },
];

interface PdfOcrToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

function parsePageRange(rangeText: string, maxPages: number): number[] {
  const pages = new Set<number>();
  const parts = rangeText
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (!isNaN(start) && !isNaN(end)) {
        const s = Math.max(1, Math.min(start, end));
        const e = Math.min(maxPages, Math.max(start, end));
        for (let i = s; i <= e; i++) pages.add(i);
      }
    } else {
      const p = parseInt(part, 10);
      if (!isNaN(p) && p >= 1 && p <= maxPages) pages.add(p);
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

function extractDigitalPageText(items: any[]): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;
  let lastHeight = 12;

  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;
    const text = item.str;
    const y = Array.isArray(item.transform) && typeof item.transform[5] === 'number' ? item.transform[5] : null;
    const h = typeof item.height === 'number' && item.height > 0 ? item.height : lastHeight;

    if (lastY !== null && y !== null) {
      const dy = Math.abs(y - lastY);
      if (dy > Math.max(4, h * 0.55)) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        if (dy > Math.max(14, h * 1.65)) lines.push('');
        currentLine = '';
      }
    }

    if (currentLine && text && !currentLine.endsWith(' ') && !text.startsWith(' ')) {
      currentLine += ' ';
    }
    currentLine += text;
    if (y !== null) lastY = y;
    if (h > 0) lastHeight = h;

    if (item.hasEOL) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = '';
      lastY = null;
    }
  }

  if (currentLine.trim()) lines.push(currentLine.trim());
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const PdfOcrTool: React.FC<PdfOcrToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // File & preview state
  const [file, setFile] = useState<File | null>(null);
  const [customFilename, setCustomFilename] = useState<string>('extracted-pdf-text');
  const [pageCount, setPageCount] = useState<number>(1);
  const [fileThumbnailUrl, setFileThumbnailUrl] = useState<string | null>(null);
  const [isScannedDetected, setIsScannedDetected] = useState<boolean | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  // Password-protected PDF unlock modal state
  const [pendingLockedFile, setPendingLockedFile] = useState<File | null>(null);
  const [isUnlockingPdf, setIsUnlockingPdf] = useState<boolean>(false);
  const [unlockModalError, setUnlockModalError] = useState<string | null>(null);

  // Configuration
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('hybrid');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('eng');
  const [enhanceContrast, setEnhanceContrast] = useState<boolean>(true);
  const [pageRangeMode, setPageRangeMode] = useState<'all' | 'custom'>('all');
  const [customRangeText, setCustomRangeText] = useState<string>('1-5');

  // Extraction state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanStage, setScanStage] = useState<string>('');
  const [extractedText, setExtractedText] = useState<string>('');
  const [hasExtracted, setHasExtracted] = useState<boolean>(false);
  const [showPdfView, setShowPdfView] = useState<boolean>(false);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Refs
  const loadedInitialFileRef = useRef<File | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const thumbUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef<number>(0);
  const scanSeqRef = useRef<number>(0);
  const activePageInfoRef = useRef<{ idx: number; total: number; pageNum: number }>({ idx: 0, total: 1, pageNum: 1 });
  const abortRef = useRef<boolean>(false);
  const workerRef = useRef<any>(null);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  thumbUrlRef.current = fileThumbnailUrl;

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++scanSeqRef.current;
      abortRef.current = true;
      if (thumbUrlRef.current) {
        revokeSafeObjectURL(thumbUrlRef.current);
        thumbUrlRef.current = null;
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

  const loadReadyPdf = useCallback(async (readyPdf: File, seq: number, notifyUnlocked = false) => {
    let loadingTask: any = null;
    let pdfDoc: any = null;
    try {
      const arrayBuf = await readyPdf.arrayBuffer();
      loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuf),
        cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
        cMapPacked: true,
      });
      pdfDoc = await loadingTask.promise;
      if (seq !== loadSeqRef.current) return;

      const total = pdfDoc.numPages || 1;
      let thumbUrl: string | null = null;
      let appearsScanned = false;

      if (total > 0) {
        const firstPage = await pdfDoc.getPage(1);
        try {
          const textContent = await firstPage.getTextContent();
          const digitalLen = textContent.items.reduce(
            (acc: number, item: any) =>
              acc + ('str' in item && typeof item.str === 'string' ? item.str.trim().length : 0),
            0
          );
          appearsScanned = digitalLen < 25;

          const viewport = firstPage.getViewport({ scale: 1.0 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(viewport.width));
          canvas.height = Math.max(1, Math.round(viewport.height));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await firstPage.render({ canvasContext: ctx, viewport, canvas } as any).promise;
            const blob = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob(resolve, 'image/jpeg', 0.84)
            );
            if (blob) thumbUrl = createSafeObjectURL(blob);
          }
          canvas.width = 0;
          canvas.height = 0;
        } finally {
          try {
            firstPage.cleanup?.();
          } catch {
            // ignore
          }
        }
      }

      if (seq !== loadSeqRef.current) {
        if (thumbUrl) revokeSafeObjectURL(thumbUrl);
        return;
      }

      if (thumbUrlRef.current) revokeSafeObjectURL(thumbUrlRef.current);
      thumbUrlRef.current = thumbUrl;

      setFile(readyPdf);
      setPageCount(total);
      setCustomRangeText(`1-${Math.min(total, 5)}`);
      setPageRangeMode('all');
      setFileThumbnailUrl(thumbUrl);
      setIsScannedDetected(appearsScanned);
      setCustomFilename(`${readyPdf.name.replace(/\.[^/.]+$/, '') || 'pdf'}-text`);
      setExtractedText('');
      setHasExtracted(false);
      setShowPdfView(false);
      setConfidence(null);

      onNotifyRef.current?.(
        notifyUnlocked ? 'PDF Unlocked Permanently' : 'PDF Loaded',
        `${readyPdf.name} · ${total} page(s) (${appearsScanned ? 'Scanned PDF — OCR ready' : 'Digital Text detected'}).`,
        notifyUnlocked ? 'success' : 'info'
      );
    } finally {
      if (pdfDoc) {
        try {
          await pdfDoc.destroy?.();
          await loadingTask?.destroy?.();
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const handleFileSelected = useCallback(
    async (files: File[]) => {
      const selected = files[0];
      if (!selected) return;

      const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
      if (!isPdf || selected.size <= 0) {
        const msg = 'Please select a valid PDF (.pdf) document.';
        setUploadError(msg);
        onNotifyRef.current?.('Invalid File', msg, 'error');
        return;
      }

      const seq = ++loadSeqRef.current;
      ++scanSeqRef.current;
      abortRef.current = true;
      setUploadError(null);
      setIsLoadingFile(true);
      setUnlockModalError(null);

      try {
        const inspectRes = await inspectPdfSafely(selected);
        if (seq !== loadSeqRef.current) return;

        if (inspectRes.status === 'locked') {
          setPendingLockedFile(selected);
          setIsLoadingFile(false);
          return;
        }

        if (inspectRes.status === 'error') {
          const msg = inspectRes.errorMessage || 'Could not parse this PDF file.';
          setUploadError(msg);
          onNotifyRef.current?.('PDF Error', msg, 'error');
          return;
        }

        await loadReadyPdf(inspectRes.file, seq, inspectRes.file !== selected);
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        const msg = err instanceof Error ? err.message : 'Could not load PDF.';
        setUploadError(msg);
        onNotifyRef.current?.('Load Error', msg, 'error');
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      }
    },
    [loadReadyPdf]
  );

  const handleUnlockLockedPdf = useCallback(
    async (password: string) => {
      if (!pendingLockedFile || isUnlockingPdf) return;
      const seq = ++loadSeqRef.current;
      setIsUnlockingPdf(true);
      setUnlockModalError(null);

      try {
        const unlocked = await unlockPdfWithPassword(pendingLockedFile, password);
        if (seq !== loadSeqRef.current) return;
        setPendingLockedFile(null);
        await loadReadyPdf(unlocked.file, seq, true);
      } catch (err: unknown) {
        if (seq !== loadSeqRef.current) return;
        if (err instanceof PdfPasswordError) {
          setUnlockModalError(err.message);
        } else {
          setUnlockModalError(err instanceof Error ? err.message : 'Could not unlock PDF.');
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setIsUnlockingPdf(false);
        }
      }
    },
    [isUnlockingPdf, loadReadyPdf, pendingLockedFile]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handleFileSelected([initialFile]);
    }
  }, [initialFile, handleFileSelected]);

  const handleExecuteOcr = useCallback(async () => {
    if (!file || isProcessing) return;

    const targetPages =
      pageRangeMode === 'all'
        ? Array.from({ length: pageCount }, (_, i) => i + 1)
        : parsePageRange(customRangeText, pageCount);

    if (targetPages.length === 0) {
      onNotifyRef.current?.('Invalid Page Range', 'Enter valid pages like 1-3, 5.', 'error');
      return;
    }

    const seq = ++scanSeqRef.current;
    abortRef.current = false;
    setIsProcessing(true);
    setScanProgress(5);
    setScanStage('Initializing PDF text engine...');

    let pdfTask: any = null;
    let pdfDoc: any = null;
    let ocrWorker: any = null;

    try {
      const arrayBuf = await file.arrayBuffer();
      if (seq !== scanSeqRef.current) return;

      pdfTask = pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuf),
        cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
        cMapPacked: true,
      });
      pdfDoc = await pdfTask.promise;
      if (seq !== scanSeqRef.current) return;

      const totalTarget = targetPages.length;
      const pageBlocks: string[] = [];
      let confSum = 0;
      let confCount = 0;

      const ensureWorker = async () => {
        if (ocrWorker) return ocrWorker;
        setScanStage(`Loading ${selectedLanguage.toUpperCase()} OCR model...`);
        ocrWorker = await createWorker(selectedLanguage, 1, {
          logger: (m: { status?: string; progress?: number }) => {
            if (seq !== scanSeqRef.current) return;
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              const { idx, total, pageNum } = activePageInfoRef.current;
              const slice = 84 / Math.max(1, total);
              const pct = Math.min(98, Math.round(12 + idx * slice + m.progress * slice));
              setScanProgress(pct);
              setScanStage(`OCR Page ${pageNum} (${idx + 1}/${total}) · ${Math.round(m.progress * 100)}%`);
            }
          },
        });
        workerRef.current = ocrWorker;
        return ocrWorker;
      };

      if (extractionMode === 'ocr-only') {
        await ensureWorker();
      }

      for (let idx = 0; idx < totalTarget; idx++) {
        if (abortRef.current || seq !== scanSeqRef.current) {
          throw new Error('Cancelled by user.');
        }

        const pageNum = targetPages[idx];
        activePageInfoRef.current = { idx, total: totalTarget, pageNum };
        const basePct = Math.round(12 + (idx / totalTarget) * 84);
        setScanProgress(basePct);
        setScanStage(`Reading Page ${pageNum} (${idx + 1}/${totalTarget})...`);

        const page = await pdfDoc.getPage(pageNum);
        try {
          let pageText = '';
          let pageConf = 100;

          if (extractionMode === 'digital-only' || extractionMode === 'hybrid') {
            const textContent = await page.getTextContent();
            const digitalRaw = extractDigitalPageText(textContent.items as any[]);

            if (extractionMode === 'digital-only' || digitalRaw.length >= 25) {
              pageText = digitalRaw;
            }
          }

          if ((pageText.length < 25 && extractionMode === 'hybrid') || extractionMode === 'ocr-only') {
            const worker = await ensureWorker();
            if (abortRef.current || seq !== scanSeqRef.current) {
              throw new Error('Cancelled by user.');
            }

            setScanStage(`OCR scanning Page ${pageNum} (${idx + 1}/${totalTarget})...`);
            const baseVp = page.getViewport({ scale: 1.0 });
            const safeScale = Math.min(2.2, 2600 / Math.max(baseVp.width, baseVp.height, 1));
            const viewport = page.getViewport({ scale: Math.max(1.0, safeScale) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
            if (!ctx) throw new Error('Canvas 2D context unavailable');

            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;

            if (enhanceContrast) {
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const d = imgData.data;
              for (let p = 0; p < d.length; p += 4) {
                const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
                const boosted = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.35 + 128)));
                d[p] = boosted;
                d[p + 1] = boosted;
                d[p + 2] = boosted;
              }
              ctx.putImageData(imgData, 0, 0);
            }

            const ocrRes = await worker.recognize(canvas);
            canvas.width = 0;
            canvas.height = 0;

            pageText = (ocrRes?.data?.text || '').trim();
            pageConf = Math.round(ocrRes?.data?.confidence || 0);
          }

          confSum += pageConf;
          confCount++;

          if (totalTarget > 1) {
            pageBlocks.push(`--- Page ${pageNum} ---\n${pageText}`);
          } else {
            pageBlocks.push(pageText);
          }
        } finally {
          try {
            page.cleanup?.();
          } catch {
            // ignore
          }
        }
      }

      if (seq !== scanSeqRef.current) return;

      const combined = pageBlocks.join('\n\n').trim();
      const avgConf = confCount > 0 ? Math.round(confSum / confCount) : 100;

      setExtractedText(combined);
      setHasExtracted(true);
      setShowPdfView(false);
      setConfidence(avgConf);
      setScanProgress(100);
      setScanStage('Done');

      const words = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
      onNotifyRef.current?.(
        'PDF Text Extracted!',
        `Extracted ${words.toLocaleString()} words across ${totalTarget} page(s).`,
        'success'
      );
    } catch (err: any) {
      if (seq !== scanSeqRef.current) return;
      if (err?.name === 'PasswordException' && file) {
        setPendingLockedFile(file);
        setUnlockModalError(null);
        return;
      }
      if (!abortRef.current) {
        onNotifyRef.current?.('Extraction Failed', err?.message || 'Could not extract PDF text.', 'error');
      }
    } finally {
      if (ocrWorker) {
        try {
          await ocrWorker.terminate();
        } catch {
          // ignore
        }
        workerRef.current = null;
      }
      if (pdfDoc) {
        try {
          await pdfDoc.destroy?.();
          await pdfTask?.destroy?.();
        } catch {
          // ignore
        }
      }
      if (seq === scanSeqRef.current) {
        setIsProcessing(false);
      }
    }
  }, [file, isProcessing, pageRangeMode, pageCount, customRangeText, selectedLanguage, extractionMode, enhanceContrast]);

  const handleCopyText = useCallback(async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
      onNotifyRef.current?.('Copied!', 'Extracted PDF text copied to clipboard.', 'success');
    } catch {
      onNotifyRef.current?.('Copy Failed', 'Clipboard permission denied.', 'error');
    }
  }, [extractedText]);

  const handleDownloadTxt = useCallback(() => {
    if (!extractedText) return;
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    const base = customFilename.trim() || 'extracted-pdf-text';
    const filename = base.toLowerCase().endsWith('.txt') ? base : `${base}.txt`;
    triggerFileDownload(blob, filename);
    onNotifyRef.current?.('Saved TXT', filename, 'success');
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
      const base = customFilename.trim() || 'extracted-pdf-text';
      const filename = base.toLowerCase().endsWith('.docx') ? base : `${base}.docx`;
      triggerFileDownload(blob, filename);
      onNotifyRef.current?.('Saved Word (.docx)', filename, 'success');
    } catch {
      onNotifyRef.current?.('Export Failed', 'Could not export DOCX file.', 'error');
    }
  }, [extractedText, customFilename]);

  const handleCleanLineBreaks = useCallback(() => {
    if (!extractedText) return;
    const cleaned = extractedText
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    setExtractedText(cleaned);
    onNotifyRef.current?.('Formatted', 'Cleaned extra blank spaces and line breaks.', 'info');
  }, [extractedText]);

  const handleReset = useCallback(() => {
    ++loadSeqRef.current;
    ++scanSeqRef.current;
    abortRef.current = true;
    if (thumbUrlRef.current) {
      revokeSafeObjectURL(thumbUrlRef.current);
      thumbUrlRef.current = null;
    }
    setFile(null);
    setFileThumbnailUrl(null);
    setIsScannedDetected(null);
    setExtractedText('');
    setHasExtracted(false);
    setShowPdfView(false);
    setConfidence(null);
    setIsProcessing(false);
    setPendingLockedFile(null);
    setUnlockModalError(null);
    setUploadError(null);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, []);

  const wordCount = extractedText.trim() ? extractedText.trim().split(/\s+/).length : 0;
  const charCount = extractedText.length;

  return (
    <div
      className="relative w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0"
      onDragOver={(e) => {
        if (!file) return;
        if (!e.dataTransfer.types || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!file) return;
        e.preventDefault();
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={(e) => {
        if (!file) return;
        e.preventDefault();
        e.stopPropagation();
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files?.length) {
          void handleFileSelected(Array.from(e.dataTransfer.files));
        }
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFileSelected(Array.from(e.target.files));
          }
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && file && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop PDF to extract text
            </span>
          </div>
        </div>
      )}

      {!file ? (
        <div className="space-y-4">
          <ImageDropzoneShell
            title="PDF to Text Converter (OCR)"
            srSubtitle="Extract editable text from digital and scanned PDFs in English, Hindi, or regional languages 100% locally in your browser."
            ariaLabel="Drop PDF document or click to browse"
            accept=".pdf,application/pdf"
            isBusy={isLoadingFile}
            errorMessage={uploadError}
            isDark={isDark}
            onFilesSelected={(files) => void handleFileSelected(files)}
          />
          <PdfToolGuideSection toolId="pdf-to-text" />
        </div>
      ) : (
        <>
          <WorkbenchHeader
            title="PDF to Text (OCR)"
            onReset={handleReset}
            onReplace={() => replaceInputRef.current?.click()}
            replaceLabel="Change PDF"
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            thumbnailSrc={null}
            iconFallback={<FileText className="w-3.5 h-3.5" />}
            filename={customFilename}
            onFilenameChange={setCustomFilename}
            metaText={
              <>
                <span>PDF · {pageCount} page(s)</span>
                <span>·</span>
                <span className="font-semibold">{formatBytes(file.size)}</span>
              </>
            }
            headerAction={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openPdfInNewTab(file)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                  title="Open full PDF in new tab"
                >
                  <ExternalLink className="w-3 h-3 text-zinc-500" />
                  <span className="hidden sm:inline">New Tab</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEnhanceContrast((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                    enhanceContrast
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                      : isDark
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-300'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                  }`}
                  title="Boost contrast for scanned PDF OCR"
                >
                  <Wand2 className="w-3 h-3" />
                  <span>OCR Boost</span>
                </button>
              </div>
            }
            canvasContent={
              <div className="relative w-full h-full flex items-center justify-center">
                {hasExtracted && !showPdfView ? (
                  <textarea
                    value={extractedText}
                    onChange={(e) => setExtractedText(e.target.value)}
                    placeholder="No text detected. Try switching Extraction Mode to Force OCR or changing language."
                    className={`w-full h-full p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-red-500 select-text font-sans ${
                      isDark
                        ? 'bg-zinc-950 border-zinc-800 text-zinc-100 placeholder:text-zinc-600'
                        : 'bg-white border-zinc-200 text-zinc-900 placeholder:text-zinc-400'
                    }`}
                  />
                ) : fileThumbnailUrl ? (
                  <img
                    src={fileThumbnailUrl}
                    alt="PDF Page 1 Preview"
                    className="max-h-full max-w-full object-contain rounded-lg shadow-md border border-zinc-200 dark:border-zinc-800 bg-white"
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText className="w-12 h-12 mx-auto text-zinc-400 mb-2 opacity-50" />
                    <p className="text-xs text-zinc-500">{pageCount} Page(s) PDF Ready</p>
                  </div>
                )}

                {isProcessing && (
                  <div className="absolute inset-0 bg-zinc-950/65 backdrop-blur-xs rounded-xl flex items-center justify-center p-4 z-10">
                    <div className="w-full max-w-xs p-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border border-[#E2E0D8] dark:border-[#2A2A27] space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-medium text-zinc-800 dark:text-zinc-100">
                        <span className="flex items-center gap-1.5 truncate">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600 shrink-0" />
                          <span className="truncate">{scanStage || 'Extracting text...'}</span>
                        </span>
                        <span className="font-mono font-semibold shrink-0">{scanProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-red-600 transition-all duration-200"
                          style={{ width: `${scanProgress}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          abortRef.current = true;
                        }}
                        className="w-full py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-500 hover:text-red-600 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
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
                    onClick={() => setShowPdfView((v) => !v)}
                    className={`px-2 py-0.5 rounded-md text-xs font-sans font-medium transition-colors cursor-pointer ${
                      showPdfView
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : isDark
                          ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                          : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                    }`}
                  >
                    {showPdfView ? 'Show Text' : 'View PDF'}
                  </button>
                )}
                <span>{isScannedDetected ? 'Scanned PDF' : 'Digital PDF'}</span>
                {confidence !== null && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {confidence}% accuracy
                    </span>
                  </>
                )}
              </div>
            }
            onCopy={extractedText ? () => void handleCopyText() : undefined}
            isCopied={isCopied}
            copyDisabled={!extractedText || isProcessing}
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
                      isProcessing
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : hasExtracted && extractedText
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : isDark
                            ? 'bg-zinc-800 text-zinc-400'
                            : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {isProcessing ? 'Scanning...' : hasExtracted ? 'Extracted' : 'Ready'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                  {pageRangeMode === 'all' ? `All ${pageCount} page(s)` : `Pages: ${customRangeText}`} ·{' '}
                  {OCR_LANGUAGES.find((l) => l.code === selectedLanguage)?.name || selectedLanguage}
                </div>
              </>
            }
            rightControls={
              <div className="space-y-3">
                {/* Extraction Mode */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    Extraction Mode
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'hybrid', label: 'Auto' },
                        { id: 'ocr-only', label: 'Force OCR' },
                        { id: 'digital-only', label: 'Digital' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isProcessing}
                        onClick={() => setExtractionMode(m.id)}
                        className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                          extractionMode === m.id
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                            : isDark
                              ? 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Language Selector */}
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    OCR Language
                  </span>
                  <select
                    value={selectedLanguage}
                    onChange={(e) => setSelectedLanguage(e.target.value)}
                    disabled={isProcessing}
                    className={`w-full px-2.5 py-2 rounded-xl border text-xs font-medium focus:outline-none cursor-pointer ${
                      isDark
                        ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                    }`}
                  >
                    {OCR_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Page Range */}
                {pageCount > 1 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">Pages</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPageRangeMode('all')}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            pageRangeMode === 'all'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'text-zinc-500'
                          }`}
                        >
                          All ({pageCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPageRangeMode('custom')}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            pageRangeMode === 'custom'
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'text-zinc-500'
                          }`}
                        >
                          Custom
                        </button>
                      </div>
                    </div>
                    {pageRangeMode === 'custom' && (
                      <input
                        type="text"
                        value={customRangeText}
                        onChange={(e) => setCustomRangeText(e.target.value)}
                        placeholder="e.g. 1-3, 5"
                        className={`w-full px-2.5 py-1.5 rounded-xl border font-mono text-xs focus:outline-none ${
                          isDark
                            ? 'bg-zinc-950 border-zinc-800 text-white'
                            : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                    )}
                  </div>
                )}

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
                          setShowPdfView(false);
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
                      disabled={isProcessing}
                      onClick={() => void handleExecuteOcr()}
                      className={`w-full py-1.5 px-3 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                        isDark
                          ? 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                      }`}
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-scan PDF</span>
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
                    Click <strong>Extract Text from PDF</strong> below. Once done, the full editable text will open directly in the main workspace.
                  </p>
                )}
              </div>
            }
            rightActions={
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={
                    hasExtracted && extractedText
                      ? () => void handleCopyText()
                      : () => void handleExecuteOcr()
                  }
                  disabled={isProcessing}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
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
                    {isProcessing
                      ? `Extracting (${scanProgress}%)...`
                      : hasExtracted && extractedText
                        ? isCopied
                          ? 'Copied to Clipboard!'
                          : `Copy Text (${wordCount} words)`
                        : 'Extract Text from PDF'}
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
            onDownload={
              hasExtracted && extractedText
                ? () => void handleCopyText()
                : () => void handleExecuteOcr()
            }
            disabled={isProcessing}
            isProcessing={isProcessing}
            statsLabel={hasExtracted ? `${wordCount} words` : `${pageCount} page(s)`}
            statsSubLabel={OCR_LANGUAGES.find((l) => l.code === selectedLanguage)?.name || selectedLanguage}
            badge={confidence !== null ? `${confidence}%` : undefined}
            downloadLabel={
              isProcessing
                ? `Scanning ${scanProgress}%`
                : hasExtracted && extractedText
                  ? 'Copy Text'
                  : 'Extract Text'
            }
          />

          <div className="pt-2">
            <PdfToolGuideSection toolId="pdf-to-text" />
          </div>
        </>
      )}

      <LockedPdfModal
        isOpen={Boolean(pendingLockedFile)}
        fileName={pendingLockedFile?.name || 'Locked Document.pdf'}
        fileSize={pendingLockedFile?.size}
        isDark={isDark}
        isUnlocking={isUnlockingPdf}
        errorMessage={unlockModalError}
        description="Yeh PDF password-protected hai. Password daalte hi PDF permanently unlock ho jayega aur text extraction shuru ho jayega."
        onUnlock={(pw) => void handleUnlockLockedPdf(pw)}
        onRemove={() => {
          setPendingLockedFile(null);
          setUnlockModalError(null);
        }}
        onClose={() => {
          setPendingLockedFile(null);
          setUnlockModalError(null);
        }}
      />
    </div>
  );
};
