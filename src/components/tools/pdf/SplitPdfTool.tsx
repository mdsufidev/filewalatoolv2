'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Scissors,
  Download,
  Archive,
  Eye,
  UploadCloud,
  ExternalLink,
  Grid2X2,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Check,
  Loader2,
  FileText,
} from 'lucide-react';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { SendToToolBar } from '../common/SendToToolBar';
import { LockedPdfModal } from './LockedPdfModal';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import { formatBytes, triggerFileDownload } from '../../../utils/memory';
import {
  inspectPdfSafely,
  unlockPdfWithPassword,
  PdfPasswordError,
} from '../../../utils/pdfUnlock';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import { useTheme } from '../../../core/themeContext';

export type SplitMode = 'custom-select' | 'range' | 'every-n' | 'extract-all';

interface SplitPdfToolProps {
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const SplitPdfTool: React.FC<SplitPdfToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Source Document State
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [docReadyId, setDocReadyId] = useState<number>(0);
  const [customFilename, setCustomFilename] = useState<string>('extracted');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);

  // Encrypted PDF Unlock Modal State
  const [lockedFile, setLockedFile] = useState<File | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);

  // Studio Modes & Controls
  const [activeTab, setActiveTab] = useState<'mode' | 'output'>('mode');
  const [splitMode, setSplitMode] = useState<SplitMode>('custom-select');
  const [outputAsZip, setOutputAsZip] = useState<boolean>(false);
  const [rangeInput, setRangeInput] = useState<string>('1-3');
  const [everyN, setEveryN] = useState<number>(2);
  const [selectedSet, setSelectedSet] = useState<Set<number>>(() => new Set([1]));

  // Left Canvas View (Visual Grid <-> High-DPI Page Inspect)
  const [viewMode, setViewMode] = useState<'grid' | 'inspect'>('grid');
  const [inspectPage, setInspectPage] = useState<number>(1);
  const [inspectUrl, setInspectUrl] = useState<string | null>(null);
  const [gridThumbs, setGridThumbs] = useState<Record<number, string>>({});
  const [thumbLimit, setThumbLimit] = useState<number>(24);

  // Processing & Outputs
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processProgress, setProcessProgress] = useState<number>(0);
  const [extractedPdfBlob, setExtractedPdfBlob] = useState<Blob | null>(null);
  const [extractedZipBlob, setExtractedZipBlob] = useState<Blob | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState<boolean>(false);
  const [previewSourceMode, setPreviewSourceMode] = useState<'source' | 'result'>('result');

  // Refs
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialFileRef = useRef<File | null>(null);
  const pdfDocRef = useRef<any>(null);
  const loadingTaskRef = useRef<any>(null);
  const loadSeqRef = useRef<number>(0);
  const thumbSeqRef = useRef<number>(0);
  const inspectSeqRef = useRef<number>(0);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const destroyPdfDoc = useCallback(() => {
    ++loadSeqRef.current;
    ++thumbSeqRef.current;
    ++inspectSeqRef.current;
    if (pdfDocRef.current) {
      try {
        (pdfDocRef.current as any).destroy?.();
      } catch {
        // ignore
      }
      pdfDocRef.current = null;
    }
    if (loadingTaskRef.current) {
      try {
        loadingTaskRef.current.destroy?.();
      } catch {
        // ignore
      }
      loadingTaskRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => destroyPdfDoc();
  }, [destroyPdfDoc]);

  // Compute sorted 0-indexed page indices targeted for extraction
  const parsedPageIndices = useMemo(() => {
    if (!totalPages) return [];
    if (splitMode === 'extract-all' || splitMode === 'every-n') {
      return Array.from({ length: totalPages }, (_, i) => i);
    }
    if (splitMode === 'custom-select') {
      return Array.from(selectedSet)
        .filter((p) => p >= 1 && p <= totalPages)
        .sort((a, b) => a - b)
        .map((p) => p - 1);
    }

    // Range syntax: e.g. "1-3, 5, 8-10"
    const indices = new Set<number>();
    for (const token of rangeInput.split(/[,;\s]+/)) {
      const trimmed = token.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [aStr, bStr] = trimmed.split('-');
        const a = parseInt(aStr, 10);
        const b = parseInt(bStr, 10);
        if (!isNaN(a) && !isNaN(b)) {
          const from = Math.max(1, Math.min(a, b));
          const to = Math.min(totalPages, Math.max(a, b));
          for (let p = from; p <= to; p++) indices.add(p - 1);
        }
      } else {
        const single = parseInt(trimmed, 10);
        if (!isNaN(single) && single >= 1 && single <= totalPages) {
          indices.add(single - 1);
        }
      }
    }
    return Array.from(indices).sort((a, b) => a - b);
  }, [totalPages, splitMode, selectedSet, rangeInput]);

  // Activate a clean unencrypted PDF into workspace
  const activateReadyPdf = useCallback(
    async (readyFile: File, count: number | null, thumbUrl?: string) => {
      destroyPdfDoc();
      const seq = ++loadSeqRef.current;
      ensurePdfWorkerInitialized();

      const base = readyFile.name.replace(/\.[^/.]+$/, '');
      setFile(readyFile);
      setCustomFilename(`${base}-split`);
      setTotalPages(count || 0);
      setInspectPage(1);
      setInspectUrl(null);
      setViewMode('grid');
      setGridThumbs(thumbUrl ? { 1: thumbUrl } : {});
      setThumbLimit(24);
      setExtractedPdfBlob(null);
      setExtractedZipBlob(null);
      setUploadError(null);

      const defaultEnd = Math.min(3, count || 1);
      setRangeInput(count === 1 ? '1' : `1-${defaultEnd}`);
      const initialSel = new Set<number>();
      for (let i = 1; i <= defaultEnd; i++) initialSel.add(i);
      setSelectedSet(initialSel);

      try {
        const buffer = await readyFile.arrayBuffer();
        if (seq !== loadSeqRef.current) return;
        const task = pdfjsLib.getDocument({
          data: new Uint8Array(buffer),
          cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
          cMapPacked: true,
        });
        loadingTaskRef.current = task;
        const pdf = await task.promise;
        if (seq !== loadSeqRef.current) {
          try {
            (pdf as any).destroy?.();
          } catch {
            // ignore
          }
          return;
        }
        loadingTaskRef.current = null;
        pdfDocRef.current = pdf;
        const pagesTotal = pdf.numPages;
        setTotalPages(pagesTotal);
        if (!count) {
          const endPg = Math.min(3, pagesTotal);
          setRangeInput(pagesTotal === 1 ? '1' : `1-${endPg}`);
          const s = new Set<number>();
          for (let i = 1; i <= endPg; i++) s.add(i);
          setSelectedSet(s);
        }
        setDocReadyId((id) => id + 1);
      } catch (err: any) {
        if (seq === loadSeqRef.current) {
          setUploadError(err?.message || 'Could not inspect PDF pages.');
        }
      }
    },
    [destroyPdfDoc]
  );

  // Unified Upload Handler via `inspectPdfSafely`
  const handleFileSelected = useCallback(
    async (incoming: File) => {
      if (!incoming) return;
      const isPdf =
        incoming.type === 'application/pdf' || incoming.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        const msg = 'Please select a valid PDF document (.pdf).';
        setUploadError(msg);
        onNotifyRef.current?.('Invalid File', msg, 'error');
        return;
      }
      if (incoming.size <= 0) {
        setUploadError('The selected PDF file is empty (0 bytes).');
        return;
      }

      setUploadError(null);
      setIsAnalyzing(true);
      await new Promise((r) => setTimeout(r, 0));

      try {
        const inspected = await inspectPdfSafely(incoming);
        if (inspected.status === 'ready') {
          await activateReadyPdf(inspected.file, inspected.pageCount, inspected.thumbnailUrl);
          onNotifyRef.current?.(
            'PDF Loaded',
            `${inspected.file.name} (${inspected.pageCount || '?'} pages) ready to split.`,
            'success'
          );
        } else if (inspected.status === 'locked') {
          setLockedFile(inspected.file);
          setUnlockError(null);
        } else {
          setUploadError(inspected.errorMessage || 'Unable to parse PDF file.');
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [activateReadyPdf]
  );

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handleFileSelected(initialFile);
    }
  }, [initialFile, handleFileSelected]);

  const handleUnlockPdf = async (password: string) => {
    if (!lockedFile) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const unlocked = await unlockPdfWithPassword(lockedFile, password);
      setLockedFile(null);
      await activateReadyPdf(unlocked.file, unlocked.pageCount, unlocked.thumbnailUrl);
      onNotifyRef.current?.('PDF Unlocked', `${unlocked.file.name} ready to split.`, 'success');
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

  // Lazy-render Grid thumbnails cleanly with solid white paper fill & load-more support
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!doc || !totalPages) return;
    const seq = ++thumbSeqRef.current;
    const limit = Math.min(totalPages, thumbLimit);

    const run = async () => {
      for (let pg = 1; pg <= limit; pg++) {
        if (seq !== thumbSeqRef.current) return;
        if (gridThumbs[pg]) continue;
        try {
          const page = await doc.getPage(pg);
          if (seq !== thumbSeqRef.current) return;
          const baseVp = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: 150 / Math.max(1, baseVp.width) });
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          const ctx = c.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
            const dataUrl = c.toDataURL('image/jpeg', 0.72);
            if (seq === thumbSeqRef.current) {
              setGridThumbs((prev) => ({ ...prev, [pg]: dataUrl }));
            }
          }
          c.width = 0;
          c.height = 0;
          try {
            page.cleanup?.();
          } catch {
            // ignore
          }
        } catch {
          // non-fatal thumbnail warning
        }
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalPages, thumbLimit, docReadyId]);

  // High-DPI single-page preview when Inspecting inside 430px stage
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (viewMode !== 'inspect' || !doc || !totalPages || inspectPage < 1 || inspectPage > totalPages) {
      return;
    }
    const seq = ++inspectSeqRef.current;

    const renderInspect = async () => {
      try {
        const page = await doc.getPage(inspectPage);
        if (seq !== inspectSeqRef.current) return;
        const baseVp = page.getViewport({ scale: 1 });
        const sc = Math.min(2.0, 1400 / Math.max(baseVp.width, baseVp.height, 1));
        const vp = page.getViewport({ scale: Math.max(0.8, sc) });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vp.width));
        c.height = Math.max(1, Math.round(vp.height));
        const ctx = c.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
          const url = c.toDataURL('image/jpeg', 0.88);
          if (seq === inspectSeqRef.current) {
            setInspectUrl(url);
          }
        }
        c.width = 0;
        c.height = 0;
        try {
          page.cleanup?.();
        } catch {
          // ignore
        }
      } catch {
        // ignore inspect failure
      }
    };
    void renderInspect();
  }, [viewMode, inspectPage, totalPages, docReadyId]);

  // Quick Selection Helpers
  const togglePageSelection = (pg: number) => {
    setExtractedPdfBlob(null);
    setExtractedZipBlob(null);
    if (splitMode !== 'custom-select') {
      const next = new Set<number>();
      for (const idx of parsedPageIndices) next.add(idx + 1);
      if (next.has(pg)) next.delete(pg);
      else next.add(pg);
      setSplitMode('custom-select');
      setSelectedSet(next);
      return;
    }
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(pg)) next.delete(pg);
      else next.add(pg);
      return next;
    });
  };

  const applyQuickPreset = (kind: 'all' | 'none' | 'odd' | 'even') => {
    setExtractedPdfBlob(null);
    setExtractedZipBlob(null);
    setSplitMode('custom-select');
    const next = new Set<number>();
    if (kind === 'all') {
      for (let i = 1; i <= totalPages; i++) next.add(i);
    } else if (kind === 'odd') {
      for (let i = 1; i <= totalPages; i += 2) next.add(i);
    } else if (kind === 'even') {
      for (let i = 2; i <= totalPages; i += 2) next.add(i);
    }
    setSelectedSet(next);
  };

  const resolvedBaseName = useMemo(() => {
    const clean = (customFilename || 'extracted').trim().replace(/\.pdf$/i, '');
    return clean || 'extracted';
  }, [customFilename]);

  const willDownloadZip =
    splitMode === 'extract-all' || splitMode === 'every-n' || outputAsZip;

  // Execute Split / Extract Operation
  const handleExecuteSplit = useCallback(async () => {
    if (!file || parsedPageIndices.length === 0) {
      onNotifyRef.current?.(
        'No Pages Selected',
        'Please select at least one page to extract.',
        'error'
      );
      return;
    }

    setIsProcessing(true);
    setProcessProgress(10);
    setUploadError(null);

    try {
      const buffer = await file.arrayBuffer();
      const sourcePdf = await PDFDocument.load(buffer, { ignoreEncryption: false });

      if (splitMode === 'every-n') {
        const chunk = Math.max(1, everyN || 1);
        const totalChunks = Math.ceil(totalPages / chunk);
        const zip = new JSZip();

        for (let c = 0; c < totalChunks; c++) {
          setProcessProgress(15 + Math.round(((c + 1) / totalChunks) * 78));
          const startIdx = c * chunk;
          const endIdx = Math.min(totalPages, startIdx + chunk);
          const idxs: number[] = [];
          for (let i = startIdx; i < endIdx; i++) idxs.push(i);

          const partDoc = await PDFDocument.create();
          const copied = await partDoc.copyPages(sourcePdf, idxs);
          copied.forEach((p) => partDoc.addPage(p));
          const partBytes = await partDoc.save({ useObjectStreams: true });
          const label =
            idxs.length === 1
              ? `page-${String(startIdx + 1).padStart(2, '0')}`
              : `pages-${startIdx + 1}-to-${endIdx}`;
          zip.file(`${resolvedBaseName}-${label}.pdf`, partBytes);
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setExtractedZipBlob(zipBlob);
        setExtractedPdfBlob(null);
        triggerFileDownload(zipBlob, `${resolvedBaseName}-parts.zip`);
        onNotifyRef.current?.(
          'Split Complete!',
          `Created ${totalChunks} PDF files (${formatBytes(zipBlob.size)} ZIP).`,
          'success'
        );
      } else if (splitMode === 'extract-all' || outputAsZip) {
        const zip = new JSZip();
        const total = parsedPageIndices.length;

        for (let i = 0; i < total; i++) {
          setProcessProgress(15 + Math.round(((i + 1) / total) * 78));
          const pageIndex = parsedPageIndices[i];
          const singleDoc = await PDFDocument.create();
          const [copiedPage] = await singleDoc.copyPages(sourcePdf, [pageIndex]);
          singleDoc.addPage(copiedPage);
          const singleBytes = await singleDoc.save({ useObjectStreams: true });
          zip.file(
            `${resolvedBaseName}-page-${String(pageIndex + 1).padStart(3, '0')}.pdf`,
            singleBytes
          );
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setExtractedZipBlob(zipBlob);
        setExtractedPdfBlob(null);
        triggerFileDownload(zipBlob, `${resolvedBaseName}-pages.zip`);
        onNotifyRef.current?.(
          'ZIP Downloaded!',
          `Split ${total} pages into individual PDFs.`,
          'success'
        );
      } else {
        const newDoc = await PDFDocument.create();
        const copied = await newDoc.copyPages(sourcePdf, parsedPageIndices);
        copied.forEach((p) => newDoc.addPage(p));
        setProcessProgress(90);
        const bytes = await newDoc.save({ useObjectStreams: true });
        const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
        setExtractedPdfBlob(blob);
        setExtractedZipBlob(null);
        triggerFileDownload(blob, `${resolvedBaseName}.pdf`);
        onNotifyRef.current?.(
          'PDF Extracted!',
          `Saved ${parsedPageIndices.length} page(s) (${formatBytes(blob.size)}).`,
          'success'
        );
      }
    } catch (err: any) {
      const msg = err?.message || 'Could not extract pages from this PDF.';
      setUploadError(msg);
      onNotifyRef.current?.('Extraction Failed', msg, 'error');
    } finally {
      setIsProcessing(false);
      setProcessProgress(100);
    }
  }, [file, parsedPageIndices, splitMode, everyN, totalPages, outputAsZip, resolvedBaseName]);

  const handleReset = useCallback(() => {
    destroyPdfDoc();
    setFile(null);
    setTotalPages(0);
    setGridThumbs({});
    setInspectUrl(null);
    setSelectedSet(new Set([1]));
    setExtractedPdfBlob(null);
    setExtractedZipBlob(null);
    setUploadError(null);
    setPreviewModalOpen(false);
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  }, [destroyPdfDoc]);

  const handleGetSendFiles = useCallback(async () => {
    if (extractedPdfBlob) {
      return [
        new File([extractedPdfBlob], `${resolvedBaseName}.pdf`, { type: 'application/pdf' }),
      ];
    }
    if (!file || parsedPageIndices.length === 0) return null;
    try {
      const buffer = await file.arrayBuffer();
      const sourcePdf = await PDFDocument.load(buffer, { ignoreEncryption: false });
      const newDoc = await PDFDocument.create();
      const copied = await newDoc.copyPages(sourcePdf, parsedPageIndices);
      copied.forEach((p) => newDoc.addPage(p));
      const bytes = await newDoc.save({ useObjectStreams: true });
      return [
        new File([bytes as unknown as BlobPart], `${resolvedBaseName}.pdf`, {
          type: 'application/pdf',
        }),
      ];
    } catch {
      return null;
    }
  }, [extractedPdfBlob, file, parsedPageIndices, resolvedBaseName]);

  // Keyboard navigation inside inspect mode (excluding interactive inputs/buttons)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
        return;
      }
      if (!file || previewModalOpen || viewMode !== 'inspect') return;
      if (e.key === 'ArrowLeft' && inspectPage > 1) {
        e.preventDefault();
        setInspectPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'ArrowRight' && inspectPage < totalPages) {
        e.preventDefault();
        setInspectPage((p) => Math.min(totalPages, p + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, previewModalOpen, viewMode, inspectPage, totalPages]);

  const isInspectSelected = parsedPageIndices.includes(inspectPage - 1);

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
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFileSelected(f);
      }}
    >
      <input
        ref={replaceInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileSelected(f);
          e.target.value = '';
        }}
      />

      {isWorkspaceDragOver && file && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-[6px] bg-[#FAF9F6] dark:bg-[#1B1B19] border-2 border-dashed border-[#C84B31] flex items-center gap-3">
            <UploadCloud className="w-6 h-6 text-red-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop PDF to replace
            </span>
          </div>
        </div>
      )}

      {!file ? (
        <ImageDropzoneShell
          title="Split PDF & Extract Pages"
          srSubtitle="Extract custom page ranges or split multi-page PDF files locally in your browser."
          ariaLabel="Drop PDF or click to browse"
          dropHeadline="Drop PDF or click to browse"
          accept="application/pdf,.pdf"
          isBusy={isAnalyzing}
          errorMessage={uploadError}
          isDark={isDark}
          onFilesSelected={(files) => {
            if (files[0]) void handleFileSelected(files[0]);
          }}
        />
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {/* EXACT SAME WORKBENCH HEADER AS IMAGE TOOLS */}
          <WorkbenchHeader
            title="Split PDF & Extract Pages"
            onReset={handleReset}
            onReplace={() => replaceInputRef.current?.click()}
          />

          {uploadError && (
            <div className="p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center justify-between gap-2">
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="font-mono px-1.5 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* EXACT SAME 2-COLUMN ZERO-SCROLL WORKBENCH FRAME */}
          <ImageWorkbenchFrame
            isDark={isDark}
            hideMobileExportTab
            filename={customFilename}
            onFilenameChange={(next) => {
              setCustomFilename(next);
              setExtractedPdfBlob(null);
              setExtractedZipBlob(null);
            }}
            metaText={`${totalPages} pages · ${formatBytes(file.size)}${
              extractedPdfBlob
                ? ` · Output ${formatBytes(extractedPdfBlob.size)}`
                : extractedZipBlob
                  ? ` · ZIP ${formatBytes(extractedZipBlob.size)}`
                  : ''
            }`}
            thumbnailSrc={gridThumbs[1]}
            iconFallback={<FileText className="w-4 h-4" />}
            headerAction={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewSourceMode(extractedPdfBlob ? 'result' : 'source');
                    setPreviewModalOpen(true);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>{extractedPdfBlob ? 'Preview Result' : 'Preview PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPdfInNewTab(extractedPdfBlob || file)}
                  title="Open Full-Size PDF in New Tab"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span className="hidden sm:inline">New Tab</span>
                </button>
              </div>
            }
            canvasContent={
              viewMode === 'grid' ? (
                <div className="w-full h-full overflow-y-auto p-3">
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                    {Array.from(
                      { length: Math.min(totalPages, thumbLimit) },
                      (_, i) => i + 1
                    ).map((pg) => {
                      const isSelected = parsedPageIndices.includes(pg - 1);
                      return (
                        <div
                          key={pg}
                          onClick={() => togglePageSelection(pg)}
                          className={`group relative rounded-xl border p-1.5 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                            isSelected
                              ? 'border-red-500 ring-1 ring-red-500 bg-red-500/5'
                              : isDark
                                ? 'border-zinc-800 bg-zinc-900/70 opacity-50 hover:opacity-85'
                                : 'border-zinc-200 bg-white opacity-60 hover:opacity-95'
                          }`}
                        >
                          {/* Check badge */}
                          <span
                            className={`absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-md flex items-center justify-center border ${
                              isSelected
                                ? 'bg-red-600 border-red-600 text-white'
                                : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-300 dark:border-zinc-700 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>

                          {/* Quick zoom inspect icon */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectPage(pg);
                              setViewMode('inspect');
                            }}
                            title={`Inspect Page ${pg}`}
                            className="absolute top-1.5 left-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-zinc-900/80 text-white cursor-pointer"
                          >
                            <Maximize2 className="w-2.5 h-2.5" />
                          </button>

                          <div className="w-full aspect-[3/4] rounded overflow-hidden bg-white flex items-center justify-center">
                            {gridThumbs[pg] ? (
                              <img
                                src={gridThumbs[pg]}
                                alt={`Page ${pg}`}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[11px] font-mono text-zinc-400">{pg}</span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-zinc-600 dark:text-zinc-300">
                            Pg {pg}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {totalPages > thumbLimit && (
                    <div className="pt-3 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setThumbLimit((l) => l + 24)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        Load More Pages ({totalPages - thumbLimit} remaining)
                      </button>
                    </div>
                  )}

                  {isProcessing && (
                    <div className="fixed lg:absolute inset-0 z-20 bg-zinc-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                      <p className="text-xs font-semibold text-white">
                        Splitting PDF Pages ({processProgress}%)...
                      </p>
                      <div className="w-full max-w-xs h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-red-600 transition-all duration-150"
                          style={{ width: `${processProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative w-full h-full flex items-center justify-center p-3">
                  <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-zinc-900/75 text-white backdrop-blur-xs">
                    Page {inspectPage} / {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => togglePageSelection(inspectPage)}
                    className={`absolute top-2.5 right-2.5 z-10 px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      isInspectSelected
                        ? 'bg-red-600 text-white'
                        : 'bg-zinc-900/80 text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{isInspectSelected ? 'Selected' : 'Select Page'}</span>
                  </button>

                  {inspectUrl ? (
                    <img
                      src={inspectUrl}
                      alt={`Page ${inspectPage}`}
                      className="max-h-full max-w-full object-contain rounded shadow-md bg-white"
                    />
                  ) : (
                    <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
                  )}
                </div>
              )
            }
            footerLeft={
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'grid' ? 'inspect' : 'grid'))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === 'inspect'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : isDark
                        ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  {viewMode === 'inspect' ? (
                    <>
                      <Grid2X2 className="w-3 h-3" />
                      <span>All Pages ({totalPages})</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3 h-3" />
                      <span>Inspect Page</span>
                    </>
                  )}
                </button>

                {viewMode === 'inspect' && totalPages > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-1 py-0.5">
                    <button
                      type="button"
                      disabled={inspectPage <= 1}
                      onClick={() => setInspectPage((p) => Math.max(1, p - 1))}
                      className="p-0.5 rounded disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono px-1">
                      {inspectPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={inspectPage >= totalPages}
                      onClick={() => setInspectPage((p) => Math.min(totalPages, p + 1))}
                      className="p-0.5 rounded disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            }
            footerRightExtra={
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyQuickPreset('all')}
                  className={`px-2 py-0.5 rounded-md text-xs font-medium cursor-pointer ${
                    isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset('none')}
                  className={`px-2 py-0.5 rounded-md text-xs font-medium cursor-pointer ${
                    isDark ? 'bg-zinc-800 text-zinc-300 hover:text-white' : 'bg-zinc-100 text-zinc-700 hover:text-zinc-900'
                  }`}
                >
                  Clear
                </button>
              </div>
            }
            rightSummaryCard={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0 font-mono text-xs tabular-nums truncate">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {totalPages} Pg ({formatBytes(file.size)})
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {parsedPageIndices.length} Selected
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 shrink-0">
                  {willDownloadZip ? 'ZIP' : 'Single PDF'}
                </span>
              </div>
            }
            rightControls={
              <div className="space-y-2.5">
                {/* 2-Tab Controls Switch (Mode | Output) */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    Split Options
                  </span>
                  <div
                    className={`inline-flex p-0.5 rounded-lg text-xs border ${
                      isDark ? 'bg-zinc-800 border-zinc-700/60' : 'bg-zinc-100 border-zinc-200/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTab('mode')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'mode'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('output')}
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        activeTab === 'output'
                          ? isDark
                            ? 'bg-zinc-700 text-white shadow-2xs'
                            : 'bg-white text-zinc-900 shadow-2xs'
                          : isDark
                            ? 'text-zinc-400 hover:text-white'
                            : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      Output
                    </button>
                  </div>
                </div>

                {activeTab === 'mode' ? (
                  <div className="space-y-2.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    {/* 4 Split Modes */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'custom-select', label: 'Pick via Grid' },
                          { id: 'range', label: 'Page Range' },
                          { id: 'every-n', label: 'Every N Pages' },
                          { id: 'extract-all', label: 'Split All (ZIP)' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSplitMode(m.id);
                            setExtractedPdfBlob(null);
                            setExtractedZipBlob(null);
                            if (m.id === 'custom-select') setViewMode('grid');
                          }}
                          className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            splitMode === m.id
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                              : isDark
                                ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white hover:bg-zinc-800'
                                : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {splitMode === 'custom-select' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'odd', label: 'Odd' },
                              { id: 'even', label: 'Even' },
                              { id: 'none', label: 'None' },
                            ] as const
                          ).map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyQuickPreset(preset.id)}
                              className={`py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                                isDark
                                  ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-zinc-500">
                          Click any page card on the left grid to include or exclude it.
                        </p>
                      </div>
                    )}

                    {splitMode === 'range' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-zinc-500">Ranges (e.g. 1-3, 5)</span>
                          <span className="font-mono text-emerald-500 font-semibold">
                            {parsedPageIndices.length} selected
                          </span>
                        </div>
                        <input
                          type="text"
                          value={rangeInput}
                          onChange={(e) => {
                            setRangeInput(e.target.value);
                            setExtractedPdfBlob(null);
                            setExtractedZipBlob(null);
                          }}
                          placeholder={`1-${Math.min(3, totalPages)}`}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-mono border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                            isDark
                              ? 'bg-zinc-950 border-zinc-800 text-white'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                          }`}
                        />
                      </div>
                    )}

                    {splitMode === 'every-n' && (
                      <div className="space-y-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium">Pages per PDF chunk:</span>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, totalPages)}
                            value={everyN}
                            onChange={(e) =>
                              setEveryN(Math.max(1, Math.min(totalPages, Number(e.target.value) || 1)))
                            }
                            className={`w-16 px-2 py-1 rounded text-xs font-mono text-center border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                              isDark
                                ? 'bg-zinc-900 border-zinc-700 text-white'
                                : 'bg-white border-zinc-300 text-zinc-900'
                            }`}
                          />
                        </div>
                        <p className="text-[11px] font-mono text-emerald-500">
                          Will bundle {Math.ceil(totalPages / Math.max(1, everyN))} separate PDFs in ZIP.
                        </p>
                      </div>
                    )}

                    {splitMode === 'extract-all' && (
                      <p className="text-[11px] text-zinc-500 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800">
                        Saves each of the <strong>{totalPages}</strong> pages as an independent single-page PDF inside a ZIP file.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                    <span className={`block text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Package As
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={splitMode === 'extract-all' || splitMode === 'every-n'}
                        onClick={() => setOutputAsZip(false)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                          !willDownloadZip
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                            : isDark
                              ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white'
                              : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950'
                        }`}
                      >
                        Single Combined PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutputAsZip(true)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          willDownloadZip
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                            : isDark
                              ? 'border border-zinc-800 bg-zinc-850 text-zinc-400 hover:text-white'
                              : 'border border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-950'
                        }`}
                      >
                        Individual PDFs (ZIP)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            }
            rightActions={
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isProcessing || parsedPageIndices.length === 0}
                  onClick={() => void handleExecuteSplit()}
                  className="w-full py-2.5 px-4 rounded-[6px] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer bg-[#C84B31] hover:bg-[#b03e26] text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting ({processProgress}%)...</span>
                    </>
                  ) : willDownloadZip ? (
                    <>
                      <Archive className="w-4 h-4" />
                      <span>
                        {splitMode === 'every-n'
                          ? `Split Every ${everyN} Pg (ZIP)`
                          : `Extract ${parsedPageIndices.length} PDF(s) as ZIP`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Extract {parsedPageIndices.length} Page(s) PDF</span>
                    </>
                  )}
                </button>

                <SendToToolBar
                  currentToolId="split-pdf"
                  mode="pdf"
                  targets={['compress-pdf', 'merge-pdf', 'rotate-pdf', 'pdf-to-jpg']}
                  disabled={isProcessing || parsedPageIndices.length === 0}
                  getFiles={handleGetSendFiles}
                />
              </div>
            }
          />
        </div>
      )}

      {/* Mobile Sticky Action Bar */}
      {file && (
        <MobileStickyBar
          onDownload={() => void handleExecuteSplit()}
          disabled={isProcessing || parsedPageIndices.length === 0}
          isProcessing={isProcessing}
          statsLabel={`${parsedPageIndices.length} of ${totalPages} selected`}
          statsSubLabel={willDownloadZip ? 'ZIP Archive' : 'Combined PDF'}
          downloadLabel={
            willDownloadZip ? 'Extract ZIP' : `Extract ${parsedPageIndices.length} Pg PDF`
          }
        />
      )}

      {/* Educational Guide */}
      <PdfToolGuideSection toolId="split-pdf" />

      {/* Password-Protected PDF Unlock Modal */}
      <LockedPdfModal
        isOpen={Boolean(lockedFile)}
        fileName={lockedFile?.name || ''}
        fileSize={lockedFile?.size}
        isDark={isDark}
        isUnlocking={isUnlocking}
        errorMessage={unlockError}
        description="Yeh PDF password-protected hai. Pages extract karne ke liye password daal kar unlock karein."
        onUnlock={handleUnlockPdf}
        onRemove={() => {
          setLockedFile(null);
          setUnlockError(null);
        }}
        onClose={() => {
          setLockedFile(null);
          setUnlockError(null);
        }}
      />

      {/* Built-in PDF Preview Modal (Supports Source PDF or Extracted PDF!) */}
      {previewModalOpen && (
        <PdfPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          file={
            previewSourceMode === 'result' && extractedPdfBlob
              ? extractedPdfBlob
              : file
          }
          title={
            previewSourceMode === 'result' && extractedPdfBlob
              ? 'Extracted PDF Preview'
              : 'Source PDF Preview'
          }
          fileName={
            previewSourceMode === 'result' && extractedPdfBlob
              ? `${resolvedBaseName}.pdf`
              : file?.name || 'Document.pdf'
          }
          fileSize={
            previewSourceMode === 'result' && extractedPdfBlob
              ? extractedPdfBlob.size
              : file?.size || 0
          }
          isDark={isDark}
          onDownload={
            extractedPdfBlob
              ? () => triggerFileDownload(extractedPdfBlob, `${resolvedBaseName}.pdf`)
              : undefined
          }
        />
      )}
    </div>
  );
};
