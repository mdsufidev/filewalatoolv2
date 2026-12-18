'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  FileText,
  Minimize2,
  Download,
  UploadCloud,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  AlertCircle,
  Eye,
  ShieldCheck,
  Zap,
  Loader2,
  X,
  ExternalLink,
  RefreshCw,
  Split,
  Plus,
  Trash2,
  Target,
  Type,
  Archive,
  Layers,
} from 'lucide-react';
import { formatBytes, triggerFileDownload } from '../../../utils/memory';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import {
  inspectPdfSafely,
  unlockPdfWithPassword,
  PdfPasswordError,
} from '../../../utils/pdfUnlock';
import {
  compressSinglePdf,
  type CompressionPreset,
  type CompressionStrategy,
  type CompressPdfEngineResult,
} from '../../../utils/compressPdfEngine';
import { useTheme } from '../../../core/themeContext';
import { Dropzone } from '../../ui/Dropzone';
import { PdfPreviewModal } from './PdfPreviewModal';
import { LockedPdfModal } from './LockedPdfModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SendToToolBar } from '../common/SendToToolBar';

export type { CompressionPreset, CompressionStrategy };

interface PresetMeta {
  id: CompressionPreset;
  title: string;
  badge: string;
  description: string;
  estimatedReduction: string;
}

const PRESETS: Record<CompressionPreset, PresetMeta> = {
  extreme: {
    id: 'extreme',
    title: 'Extreme Compression',
    badge: 'Smallest Size (Up to 85%)',
    description: 'Best for strict portal limits, email attachments, and WhatsApp sharing.',
    estimatedReduction: '~60% - 85% Smaller',
  },
  recommended: {
    id: 'recommended',
    title: 'Recommended / Balanced',
    badge: 'Most Popular',
    description: 'Optimal clarity & substantial size savings. Preserves crisp text whenever possible.',
    estimatedReduction: '~40% - 65% Smaller',
  },
  low: {
    id: 'low',
    title: 'Low Compression',
    badge: 'Highest Quality',
    description: 'Minimal loss to keep maximum fine detail, diagrams, and print sharpness.',
    estimatedReduction: '~15% - 40% Smaller',
  },
  custom: {
    id: 'custom',
    title: 'Target Size (KB)',
    badge: 'Exact Fit',
    description: 'Automatically fits each PDF under your chosen KB limit (e.g. 100 KB, 200 KB).',
    estimatedReduction: 'Custom Target',
  },
};

const QUICK_TARGET_KBS = [100, 200, 500, 1024];

export interface CompressedItemOutput extends CompressPdfEngineResult {
  url: string;
  filename: string;
  preset: CompressionPreset;
  strategy: CompressionStrategy;
}

export interface PdfCompressQueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number | null;
  thumbnailUrl?: string;
  result?: CompressedItemOutput;
}

interface LockedPdfEntry {
  id: string;
  file: File;
  name: string;
  size: number;
}

interface CompressPdfToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const CompressPdfTool: React.FC<CompressPdfToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Queue state (supports 1 PDF rich studio OR multi-PDF batch compression + ZIP)
  const [items, setItems] = useState<PdfCompressQueueItem[]>([]);
  const [lockedQueue, setLockedQueue] = useState<LockedPdfEntry[]>([]);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  // Settings
  const [selectedPreset, setSelectedPreset] = useState<CompressionPreset>('recommended');
  const [strategy, setStrategy] = useState<CompressionStrategy>('smart');
  const [targetKb, setTargetKb] = useState<number>(200);
  const [stripMetadata, setStripMetadata] = useState<boolean>(true);

  // Processing state
  const [isCompressing, setIsCompressing] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Preview Modal state
  const [previewTargetId, setPreviewTargetId] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewModalMode, setPreviewModalMode] = useState<'single' | 'compare'>('single');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const loadedInitialFileRef = useRef<File | null>(null);

  const registerTrackedUrl = useCallback((url: string) => {
    activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedUrl = useCallback((url: string | null | undefined) => {
    if (url && activeUrlsRef.current.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      activeUrlsRef.current.delete(url);
    }
  }, []);

  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      urls.clear();
    };
  }, []);

  const clearQueueResults = useCallback(
    (list: PdfCompressQueueItem[]) => {
      for (const item of list) {
        if (item.result?.url) revokeTrackedUrl(item.result.url);
        if (item.thumbnailUrl) revokeTrackedUrl(item.thumbnailUrl);
      }
    },
    [revokeTrackedUrl]
  );

  const handleReset = useCallback(() => {
    clearQueueResults(items);
    setItems([]);
    setLockedQueue([]);
    setUnlockError(null);
    setErrorMessage(null);
    setProgressState(null);
    setPreviewTargetId(null);
    setIsPreviewOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [items, clearQueueResults]);

  // Add 1 or more PDFs cleanly using `inspectPdfSafely` (never swallows encrypted errors into corrupt runs!)
  const handleAddFiles = useCallback(
    async (fileList: FileList | File[], replaceExisting = false) => {
      setErrorMessage(null);
      const rawFiles = Array.from(fileList);
      if (rawFiles.length === 0) return;

      const MAX_SIZE_BYTES = 250 * 1024 * 1024;
      const validFiles: File[] = [];
      for (const f of rawFiles) {
        const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
          setErrorMessage(`Skipped "${f.name}": Only PDF (.pdf) files are supported.`);
          continue;
        }
        if (f.size <= 0) {
          setErrorMessage(`Skipped "${f.name}": File is empty (0 bytes).`);
          continue;
        }
        if (f.size > MAX_SIZE_BYTES) {
          setErrorMessage(`Skipped "${f.name}": Exceeds 250 MB browser limit.`);
          continue;
        }
        validFiles.push(f);
      }

      if (validFiles.length === 0) return;

      setIsValidating(true);
      await new Promise((r) => setTimeout(r, 0));

      const readyItems: PdfCompressQueueItem[] = [];
      const newlyLocked: LockedPdfEntry[] = [];

      for (const f of validFiles) {
        const inspected = await inspectPdfSafely(f);
        const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        if (inspected.status === 'ready') {
          if (inspected.thumbnailUrl) registerTrackedUrl(inspected.thumbnailUrl);
          readyItems.push({
            id: uid,
            file: inspected.file,
            name: inspected.file.name,
            size: inspected.file.size,
            pageCount: inspected.pageCount,
            thumbnailUrl: inspected.thumbnailUrl,
          });
        } else if (inspected.status === 'locked') {
          newlyLocked.push({
            id: uid,
            file: inspected.file,
            name: inspected.file.name,
            size: inspected.file.size,
          });
        } else {
          setErrorMessage(inspected.errorMessage || `Could not inspect "${f.name}".`);
        }
      }

      if (readyItems.length > 0) {
        setItems((prev) => {
          if (replaceExisting) {
            clearQueueResults(prev);
            return readyItems;
          }
          // Invalidate previous compressed outputs cleanly when appending new files if desired, or keep intact
          return [...prev, ...readyItems];
        });
        onNotify?.(
          readyItems.length === 1 ? 'PDF Ready' : `${readyItems.length} PDFs Added`,
          readyItems.length === 1
            ? `${readyItems[0].name} (${readyItems[0].pageCount || '?'} pages) ready to compress.`
            : 'Choose preset or Target KB and compress all in browser.',
          'success'
        );
      }

      if (newlyLocked.length > 0) {
        setLockedQueue((prev) => [...prev, ...newlyLocked]);
      }

      setIsValidating(false);
    },
    [clearQueueResults, onNotify]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handleAddFiles([initialFile], true);
    }
  }, [initialFile, handleAddFiles]);

  // Unlock 1-by-1 password-protected PDFs via LockedPdfModal
  const currentLocked = lockedQueue[0] || null;

  const handleUnlockCurrent = async (password: string) => {
    if (!currentLocked) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const unlocked = await unlockPdfWithPassword(currentLocked.file, password);
      const newItem: PdfCompressQueueItem = {
        id: currentLocked.id,
        file: unlocked.file,
        name: unlocked.file.name,
        size: unlocked.file.size,
        pageCount: unlocked.pageCount,
        thumbnailUrl: unlocked.thumbnailUrl,
      };
      setItems((prev) => [...prev, newItem]);
      setLockedQueue((prev) => prev.slice(1));
      onNotify?.('PDF Unlocked', `${currentLocked.name} is ready for compression.`, 'success');
    } catch (err) {
      if (err instanceof PdfPasswordError) {
        setUnlockError(err.message);
      } else {
        setUnlockError('Unable to unlock this PDF.');
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleRemoveLocked = () => {
    setUnlockError(null);
    setLockedQueue((prev) => prev.slice(1));
  };

  const handleRemoveAllLocked = () => {
    setUnlockError(null);
    setLockedQueue([]);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const victim = prev.find((i) => i.id === id);
      if (victim?.result?.url) revokeTrackedUrl(victim.result.url);
      if (victim?.thumbnailUrl) revokeTrackedUrl(victim.thumbnailUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  // Sample PDF generator for 1-click evaluation
  const handleLoadSamplePdf = useCallback(async () => {
    try {
      setIsValidating(true);
      const sampleDoc = await PDFDocument.create();
      const helvetica = await sampleDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBold = await sampleDoc.embedFont(StandardFonts.HelveticaBold);

      const p1 = sampleDoc.addPage([595.28, 841.89]);
      p1.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.06, 0.09, 0.16) });
      p1.drawText('Sample Document: Annual Performance Report', {
        x: 50,
        y: 740,
        size: 22,
        font: helveticaBold,
        color: rgb(1, 1, 1),
      });
      p1.drawText('Vector Typography & Structured Report Layout', {
        x: 50,
        y: 705,
        size: 13,
        font: helvetica,
        color: rgb(0.38, 0.65, 0.98),
      });
      for (let j = 0; j < 14; j++) {
        p1.drawRectangle({
          x: 50,
          y: 650 - j * 38,
          width: 495,
          height: 28,
          color: j % 2 === 0 ? rgb(0.1, 0.14, 0.22) : rgb(0.08, 0.11, 0.18),
        });
        p1.drawText(`Metric Section ${j + 1}: Revenue Streams, Client Assets & Global Allocations`, {
          x: 65,
          y: 658 - j * 38,
          size: 9.5,
          font: helvetica,
          color: rgb(0.85, 0.88, 0.92),
        });
      }

      const p2 = sampleDoc.addPage([595.28, 841.89]);
      p2.drawText('Quarterly Regional Breakdown', {
        x: 50,
        y: 750,
        size: 18,
        font: helveticaBold,
        color: rgb(0.1, 0.2, 0.4),
      });
      p2.drawText('Ready for client-side compression testing directly in browser.', {
        x: 50,
        y: 720,
        size: 11,
        font: helvetica,
        color: rgb(0.4, 0.45, 0.55),
      });

      const sampleBytes = await sampleDoc.save();
      const sampleFile = new File(
        [new Blob([sampleBytes as unknown as BlobPart], { type: 'application/pdf' })],
        'sample-performance-report.pdf',
        { type: 'application/pdf' }
      );
      await handleAddFiles([sampleFile], true);
    } catch (err: any) {
      onNotify?.('Sample Generation Failed', err?.message, 'error');
    } finally {
      setIsValidating(false);
    }
  }, [handleAddFiles, onNotify]);

  // Execute Compression for 1 or all queued PDFs (supports fresh compress + instant re-compress!)
  const handleExecuteCompress = useCallback(
    async (overridePreset?: CompressionPreset) => {
      if (items.length === 0 || isCompressing) return;

      const activePreset = overridePreset || selectedPreset;
      if (overridePreset) setSelectedPreset(overridePreset);

      setIsCompressing(true);
      setErrorMessage(null);
      const totalFiles = items.length;
      const updatedItems = [...items];

      try {
        for (let idx = 0; idx < updatedItems.length; idx++) {
          const item = updatedItems[idx];
          const res = await compressSinglePdf(
            item.file,
            {
              preset: activePreset,
              strategy,
              targetKb: activePreset === 'custom' ? Math.max(20, targetKb || 200) : undefined,
              stripMetadata,
            },
            (p) => {
              const overallPct = Math.round(((idx + p.percent / 100) / totalFiles) * 100);
              setProgressState({
                percent: Math.min(99, overallPct),
                stage:
                  totalFiles > 1
                    ? `[${idx + 1}/${totalFiles}] ${item.name}: ${p.stage}`
                    : p.stage,
              });
            }
          );

          if (item.result?.url) revokeTrackedUrl(item.result.url);
          const url = registerTrackedUrl(URL.createObjectURL(res.blob));
          const baseName = item.name.replace(/\.[^/.]+$/, '');
          const compressedFilename = `${baseName}-compressed.pdf`;

          updatedItems[idx] = {
            ...item,
            result: {
              ...res,
              url,
              filename: compressedFilename,
              preset: activePreset,
              strategy,
            },
          };
          setItems([...updatedItems]);
        }

        const totalOrig = updatedItems.reduce((a, b) => a + b.size, 0);
        const totalComp = updatedItems.reduce(
          (a, b) => a + (b.result?.compressedSize ?? b.size),
          0
        );
        const totalSaved = Math.max(0, totalOrig - totalComp);
        const pct = totalOrig > 0 ? Math.max(0, Math.round((totalSaved / totalOrig) * 100)) : 0;

        onNotify?.(
          totalFiles === 1
            ? 'PDF Compressed!'
            : `Compressed ${totalFiles} PDFs!`,
          pct > 0
            ? `Saved ${formatBytes(totalSaved)} (${pct}% smaller) in browser.`
            : 'Optimized to smallest safe stream size without losing fidelity.',
          pct > 0 ? 'success' : 'info'
        );
      } catch (err: any) {
        console.error('Compression error:', err);
        setErrorMessage(err?.message || 'An error occurred during client-side compression.');
        onNotify?.('Compression Failed', err?.message || 'Could not compress PDF.', 'error');
      } finally {
        setIsCompressing(false);
        setProgressState(null);
      }
    },
    [
      items,
      isCompressing,
      selectedPreset,
      strategy,
      targetKb,
      stripMetadata,
      revokeTrackedUrl,
      registerTrackedUrl,
      onNotify,
    ]
  );

  const handleDownloadSingle = useCallback(
    (item: PdfCompressQueueItem) => {
      if (!item.result) return;
      triggerFileDownload(item.result.blob, item.result.filename);
      onNotify?.(
        'Download Started',
        `Saved ${item.result.filename} (${formatBytes(item.result.compressedSize)})`,
        'success'
      );
    },
    [onNotify]
  );

  const handleDownloadAllZip = useCallback(async () => {
    const doneItems = items.filter((i) => i.result);
    if (doneItems.length === 0) return;

    if (doneItems.length === 1) {
      handleDownloadSingle(doneItems[0]);
      return;
    }

    setIsZipping(true);
    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();
      for (const item of doneItems) {
        if (!item.result) continue;
        let fname = item.result.filename;
        let dup = 2;
        while (usedNames.has(fname)) {
          fname = item.result.filename.replace(/\.pdf$/i, ` (${dup}).pdf`);
          dup++;
        }
        usedNames.add(fname);
        zip.file(fname, item.result.blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerFileDownload(zipBlob, `compressed-pdfs-${doneItems.length}.zip`);
      onNotify?.(
        'Batch ZIP Ready',
        `Bundled ${doneItems.length} compressed PDFs (${formatBytes(zipBlob.size)}).`,
        'success'
      );
    } catch (err: any) {
      onNotify?.('ZIP Creation Failed', err?.message || 'Could not bundle ZIP.', 'error');
    } finally {
      setIsZipping(false);
    }
  }, [items, handleDownloadSingle, onNotify]);

  // Derived aggregates
  const isEmpty = items.length === 0;
  const isSingleMode = items.length === 1;
  const singleItem = isSingleMode ? items[0] : null;
  const allCompressed = items.length > 0 && items.every((i) => Boolean(i.result));

  const batchTotals = useMemo(() => {
    const orig = items.reduce((sum, i) => sum + i.size, 0);
    const comp = items.reduce((sum, i) => sum + (i.result?.compressedSize ?? i.size), 0);
    const saved = Math.max(0, orig - comp);
    const pct = orig > 0 ? Math.max(0, Math.round((saved / orig) * 100)) : 0;
    return { orig, comp, saved, pct };
  }, [items]);

  const activePreviewItem = useMemo(() => {
    if (!previewTargetId) return items[0] || null;
    return items.find((i) => i.id === previewTargetId) || items[0] || null;
  }, [items, previewTargetId]);

  // Keyboard shortcuts (excluding interactive buttons/links so Tab+Enter clicks normally!)
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        setSelectedPreset('extreme');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        setSelectedPreset('recommended');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        setSelectedPreset('low');
        return;
      }
      if (e.key === '4') {
        e.preventDefault();
        setSelectedPreset('custom');
        return;
      }

      if (items.length === 0) return;

      if (e.key === 'd' || e.key === 'D' || ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S'))) {
        e.preventDefault();
        if (allCompressed) {
          void handleDownloadAllZip();
        } else {
          void handleExecuteCompress();
        }
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [items.length, allCompressed, handleDownloadAllZip, handleExecuteCompress]);

  return (
    <div
      className={`w-full mx-auto animate-in fade-in duration-200 select-none ${
        isEmpty ? 'max-w-6xl space-y-3 sm:space-y-3.5' : 'max-w-7xl space-y-6 pb-16 lg:pb-0'
      }`}
    >
      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleAddFiles(e.target.files, false);
            e.target.value = '';
          }
        }}
      />

      {/* Tool Header */}
      {isEmpty ? (
        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Compress PDF Files
          </h1>
          <p className="sr-only">
            Shrink single or batch PDFs cleanly with selectable-text hybrid compression and custom Target KB limits.
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Minimize2 className="w-3.5 h-3.5 text-emerald-500" />
              Compress PDF Files
            </h1>
            <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline-block">
              100% In-Browser · Hybrid Text-Safe Engine
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['extreme', 'recommended', 'low', 'custom'] as CompressionPreset[]).map((pKey, idx) => {
              const p = PRESETS[pKey];
              const isSelected = selectedPreset === pKey;
              return (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => setSelectedPreset(pKey)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer flex items-center gap-1 ${
                    isSelected
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <kbd className="opacity-70">{idx + 1}</kbd>
                  <span>{p.title.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs sm:text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="p-1 rounded-md hover:bg-rose-500/20 text-rose-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* EMPTY UPLOAD DROPZONE */}
      {isEmpty ? (
        <div className="space-y-4">
          <Dropzone
            onFilesSelected={(files) => {
              if (files.length > 0) void handleAddFiles(files, true);
            }}
            accept="application/pdf,.pdf"
            multiple
            title="Select or drop PDF file(s) to compress"
            description="Single PDF ya Batch ZIP · Text-Safe Hybrid & Target KB (100KB / 200KB)"
          />

          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => void handleLoadSamplePdf()}
              disabled={isValidating}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Try with a Sample PDF</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SINGLE PDF SUCCESS DASHBOARD */}
          {isSingleMode && singleItem?.result && (
            <div
              className={`p-5 sm:p-7 rounded-xl border space-y-5 ${
                isDark
                  ? 'bg-zinc-900 border-zinc-800 text-white'
                  : 'bg-white border-zinc-200 text-zinc-900'
              }`}
            >
              <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-semibold truncate">
                      {singleItem.result.filename}
                    </h3>
                    <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                      {singleItem.result.methodSummary} ·{' '}
                      <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                        {singleItem.result.processingTimeMs}ms
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {singleItem.result.keptSelectableText && (
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-blue-500/10 border-blue-500/30 text-blue-500 dark:text-blue-400 flex items-center gap-1">
                      <Type className="w-3 h-3" />
                      Text Preserved ✓
                    </span>
                  )}
                  {singleItem.result.targetMet === true && (
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Target className="w-3 h-3" />
                      Target Met ✓
                    </span>
                  )}
                  {singleItem.result.targetMet === false && (
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400">
                      Smallest Possible Size
                    </span>
                  )}
                  <span
                    className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full border ${
                      isDark
                        ? 'bg-zinc-800 border-zinc-700 text-emerald-400'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    {singleItem.result.savingsPercentage > 0
                      ? `-${singleItem.result.savingsPercentage}% Smaller`
                      : 'Already Optimized'}
                  </span>
                </div>
              </div>

              {/* 4-Column Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-3.5 rounded-lg border ${isDark ? 'bg-zinc-950/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
                  <div className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Original Size</div>
                  <div className="text-lg font-bold font-mono mt-0.5 text-zinc-700 dark:text-zinc-300">
                    {formatBytes(singleItem.result.originalSize)}
                  </div>
                </div>
                <div className={`p-3.5 rounded-lg border ${isDark ? 'bg-zinc-950/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
                  <div className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Compressed Size</div>
                  <div className="text-lg font-bold font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                    {formatBytes(singleItem.result.compressedSize)}
                  </div>
                </div>
                <div className={`p-3.5 rounded-lg border ${isDark ? 'bg-zinc-950/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
                  <div className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Reduction</div>
                  <div className="text-lg font-bold font-mono mt-0.5 text-zinc-900 dark:text-zinc-100">
                    {singleItem.result.savingsPercentage}% Saved
                  </div>
                </div>
                <div className={`p-3.5 rounded-lg border ${isDark ? 'bg-zinc-950/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
                  <div className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Total Pages</div>
                  <div className="text-lg font-bold font-mono mt-0.5 text-zinc-900 dark:text-zinc-100">
                    {singleItem.result.pageCount} Pages
                  </div>
                </div>
              </div>

              {/* Action CTAs */}
              <div className="flex flex-col sm:flex-row items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(singleItem)}
                  className="w-full sm:flex-1 py-2.5 px-5 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF ({formatBytes(singleItem.result.compressedSize)})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewTargetId(singleItem.id);
                    setPreviewModalMode('compare');
                    setIsPreviewOpen(true);
                  }}
                  className={`w-full sm:w-auto py-2.5 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                  }`}
                >
                  <Split className="w-4 h-4" />
                  <span>Compare Before & After</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewTargetId(singleItem.id);
                    setPreviewModalMode('single');
                    setIsPreviewOpen(true);
                  }}
                  className={`w-full sm:w-auto py-2.5 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </button>

                <button
                  type="button"
                  onClick={() => openPdfInNewTab(singleItem.result?.url)}
                  title="Open Full-Size PDF in New Tab"
                  className={`w-full sm:w-auto py-2.5 px-3.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                  }`}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>New Tab</span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className={`w-full sm:w-auto py-2.5 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>New File</span>
                </button>
              </div>

              <SendToToolBar
                currentToolId="compress-pdf"
                mode="pdf"
                getFiles={() =>
                  singleItem.result
                    ? [new File([singleItem.result.blob], singleItem.result.filename, { type: 'application/pdf' })]
                    : null
                }
              />
            </div>
          )}

          {/* BATCH SUMMARY BANNER (WHEN 2+ PDFs ARE PROCESSED) */}
          {!isSingleMode && allCompressed && (
            <div
              className={`p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDark ? 'bg-zinc-900 border-zinc-800 text-white' : 'bg-white border-zinc-200 text-zinc-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold">
                    {items.length} PDFs Compressed · {formatBytes(batchTotals.orig)} →{' '}
                    <span className="text-emerald-500 font-mono">{formatBytes(batchTotals.comp)}</span>
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Saved {formatBytes(batchTotals.saved)} total ({batchTotals.pct}% smaller)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleDownloadAllZip()}
                  disabled={isZipping}
                  className="py-2 px-4 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isZipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
                  <span>Download All ZIP</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className={`py-2 px-3 rounded-xl text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                    isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700' : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* WORKSPACE: QUEUED PDF CARD(S) + SETTINGS + RE-COMPRESS */}
          <div
            className={`p-5 sm:p-6 rounded-xl border space-y-5 ${
              isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
            }`}
          >
            {/* File List Header */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-zinc-500" />
                <span className="text-xs sm:text-sm font-semibold">
                  {items.length === 1 ? 'Selected Document' : `Queued Documents (${items.length})`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isCompressing}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-50 ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add More PDFs</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isCompressing}
                  className={`p-1.5 rounded-lg border cursor-pointer disabled:opacity-50 ${
                    isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-300' : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-600'
                  }`}
                  title="Clear all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* File Queue Items */}
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-0.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isDark ? 'bg-zinc-950/70 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        className="w-10 h-12 object-cover rounded border border-zinc-200 dark:border-zinc-700 bg-white shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-12 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-zinc-500" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className={`text-xs sm:text-sm font-semibold truncate ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                        {item.name}
                      </h4>
                      <div className="text-[11px] text-zinc-500 flex items-center gap-2 flex-wrap mt-0.5">
                        <span className="font-mono">{formatBytes(item.size)}</span>
                        <span>·</span>
                        <span>{item.pageCount !== null ? `${item.pageCount} pages` : 'Reading...'}</span>
                        {item.result && (
                          <>
                            <span>→</span>
                            <span className="font-mono font-bold text-emerald-500">
                              {formatBytes(item.result.compressedSize)}
                              {item.result.savingsPercentage > 0 ? ` (-${item.result.savingsPercentage}%)` : ''}
                            </span>
                            {item.result.keptSelectableText && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 text-[10px] font-mono">
                                Text Kept
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTargetId(item.id);
                        setPreviewModalMode(item.result ? 'compare' : 'single');
                        setIsPreviewOpen(true);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPdfInNewTab(item.result?.url || item.file)}
                      title="Open Full-Size PDF in New Tab"
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        isDark ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200' : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-800'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">New Tab</span>
                    </button>

                    {item.result && (
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      disabled={isCompressing}
                      aria-label={`Remove ${item.name}`}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-rose-500 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* COMPRESSION PRESETS (Includes Target KB!) */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className={`text-xs sm:text-sm font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                  {allCompressed ? 'Want a Different Compression Level? Re-Compress Instantly:' : 'Select Compression Level'}
                </label>
                <span className="text-[11px] font-mono text-zinc-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Never inflates output
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(['extreme', 'recommended', 'low', 'custom'] as CompressionPreset[]).map((pKey) => {
                  const p = PRESETS[pKey];
                  const active = selectedPreset === pKey;
                  return (
                    <button
                      key={pKey}
                      type="button"
                      onClick={() => setSelectedPreset(pKey)}
                      disabled={isCompressing}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        active
                          ? 'bg-red-500/5 border-red-500 ring-1 ring-red-500/40'
                          : isDark
                            ? 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700'
                            : 'bg-zinc-50 border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className={`text-xs font-bold ${active ? 'text-red-500' : isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                            {p.title}
                          </span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${active ? 'bg-red-600 text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'}`}>
                            {p.badge.split(' ')[0]}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {p.description}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono mt-2.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                        {p.estimatedReduction}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* CUSTOM TARGET KB BAR */}
              {selectedPreset === 'custom' && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <Target className="w-4 h-4 text-red-500 shrink-0" />
                    <span>Target Maximum File Size:</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {QUICK_TARGET_KBS.map((kb) => (
                      <button
                        key={kb}
                        type="button"
                        onClick={() => setTargetKb(kb)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                          targetKb === kb
                            ? 'bg-red-600 text-white border-red-600 font-semibold'
                            : isDark
                              ? 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                              : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}
                      </button>
                    ))}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={20}
                        max={25000}
                        value={targetKb}
                        onChange={(e) => setTargetKb(Math.max(20, Number(e.target.value) || 20))}
                        aria-label="Target KB"
                        className={`w-20 px-2.5 py-1 rounded-lg text-xs font-mono border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                          isDark ? 'bg-zinc-900 border-zinc-700 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      />
                      <span className="text-xs font-mono text-zinc-500">KB</span>
                    </div>
                  </div>
                </div>
              )}

              {/* ENGINE METHOD & METADATA STRIP */}
              {selectedPreset !== 'custom' && (
                <div
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    isDark ? 'bg-zinc-950/50 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-mono text-zinc-500 mr-1">Engine Mode:</span>
                    {(
                      [
                        { id: 'smart', label: 'Smart Hybrid (Recommended)' },
                        { id: 'text-safe', label: 'Keep Selectable Text' },
                        { id: 'flatten', label: 'Flatten Scans (Max Shrink)' },
                      ] as Array<{ id: CompressionStrategy; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setStrategy(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          strategy === m.id
                            ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-semibold'
                            : isDark
                              ? 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                              : 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={stripMetadata}
                      onChange={(e) => setStripMetadata(e.target.checked)}
                      className="rounded accent-red-600 cursor-pointer"
                    />
                    <span>Strip bloat metadata</span>
                  </label>
                </div>
              )}
            </div>

            {/* PROGRESS BAR */}
            {isCompressing && progressState && (
              <div
                className={`p-4 rounded-xl border space-y-2.5 ${
                  isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium flex items-center gap-2">
                    <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
                    {progressState.stage}
                  </span>
                  <span className="font-mono font-bold text-emerald-500">{progressState.percent}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-150 rounded-full"
                    style={{ width: `${progressState.percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* PRIMARY EXECUTE / RE-COMPRESS BUTTON */}
            <button
              type="button"
              onClick={() => void handleExecuteCompress()}
              disabled={isCompressing || isValidating}
              className="w-full py-3 px-6 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCompressing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Compressing in Browser...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  <span>
                    {allCompressed
                      ? items.length > 1
                        ? `Re-Compress All ${items.length} PDFs`
                        : 'Re-Compress PDF with Current Settings'
                      : items.length > 1
                        ? `Compress All ${items.length} PDFs Now`
                        : 'Compress PDF Now'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Floating Mobile Sticky Action Bar */}
      {items.length > 0 && (
        <MobileStickyBar
          onDownload={
            allCompressed
              ? () => void handleDownloadAllZip()
              : () => void handleExecuteCompress()
          }
          disabled={isCompressing || isZipping}
          isProcessing={isCompressing || isZipping}
          statsLabel={
            allCompressed
              ? formatBytes(batchTotals.comp)
              : items.length === 1
                ? items[0].name
                : `${items.length} PDFs queued`
          }
          statsSubLabel={
            allCompressed
              ? `${batchTotals.pct}% smaller total`
              : formatBytes(batchTotals.orig)
          }
          badge={allCompressed && batchTotals.pct > 0 ? `-${batchTotals.pct}%` : undefined}
          downloadLabel={
            allCompressed
              ? items.length > 1
                ? `Download ZIP (${formatBytes(batchTotals.comp)})`
                : `Download (${formatBytes(batchTotals.comp)})`
              : items.length > 1
                ? `Compress ${items.length} PDFs`
                : 'Compress PDF'
          }
        />
      )}

      {/* Password-Protected PDF 1-by-1 Unlock Modal */}
      <LockedPdfModal
        isOpen={Boolean(currentLocked)}
        fileName={currentLocked?.name || ''}
        fileSize={currentLocked?.size}
        queuePosition={1}
        totalLocked={lockedQueue.length}
        isDark={isDark}
        isUnlocking={isUnlocking}
        errorMessage={unlockError}
        description="Yeh PDF password-protected hai. Compress karne ke liye password daal kar unlock karein ya is file ko remove karein."
        onUnlock={handleUnlockCurrent}
        onRemove={handleRemoveLocked}
        onRemoveAll={lockedQueue.length > 1 ? handleRemoveAllLocked : undefined}
        onClose={handleRemoveLocked}
      />

      {/* Built-in PDF Preview & Before/After Comparison Modal */}
      {activePreviewItem && (
        <PdfPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          isDark={isDark}
          title={
            previewModalMode === 'compare' && activePreviewItem.result
              ? 'Before & After Quality Comparison'
              : activePreviewItem.result
                ? 'Compressed PDF Preview'
                : 'Original PDF Preview'
          }
          file={activePreviewItem.result?.url || activePreviewItem.file}
          fileName={activePreviewItem.result?.filename || activePreviewItem.name}
          fileSize={activePreviewItem.result?.compressedSize ?? activePreviewItem.size}
          originalFile={activePreviewItem.result ? activePreviewItem.file : null}
          originalFileName={activePreviewItem.name}
          originalFileSize={activePreviewItem.size}
          processedFile={activePreviewItem.result?.url || null}
          processedFileName={activePreviewItem.result?.filename || 'Compressed.pdf'}
          processedFileSize={activePreviewItem.result?.compressedSize || 0}
          onDownload={
            activePreviewItem.result ? () => handleDownloadSingle(activePreviewItem) : undefined
          }
          downloadLabel={
            activePreviewItem.result
              ? `Download (${formatBytes(activePreviewItem.result.compressedSize)})`
              : undefined
          }
        />
      )}

      {/* Educational & Technical Guide */}
      <PdfToolGuideSection toolId="compress-pdf" />
    </div>
  );
};
