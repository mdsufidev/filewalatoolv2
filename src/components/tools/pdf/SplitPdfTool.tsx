'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PDFDocument } from 'pdf-lib';
import { pdfjsLib, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import JSZip from 'jszip';
import {
  Scissors,
  FileText,
  Download,
  Archive,
  CheckCircle2,
  AlertCircle,
  Eye,
  Trash2,
  RefreshCw,
  Layers,
  Sparkles,
  Check,
  Split,
  FileCheck,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { Button } from '../../ui/Button';
import { Dropzone } from '../../ui/Dropzone';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import { SendToToolBar } from '../common/SendToToolBar';
import {
  formatBytes,
  triggerFileDownload,
  createSafeObjectURL,
  revokeSafeObjectURL,
} from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';

export type SplitMode = 'range' | 'extract-all' | 'custom-select';

interface PageThumbnail {
  pageNum: number; // 1-indexed
  dataUrl: string;
  width: number;
  height: number;
  selected: boolean;
}

interface SplitPdfToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const SplitPdfTool: React.FC<SplitPdfToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [file, setFile] = useState<File | null>(null);
  const loadedInitialFileRef = useRef<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [splitMode, setSplitMode] = useState<SplitMode>('range');
  const [rangeInput, setRangeInput] = useState<string>('1-2');
  const [pages, setPages] = useState<PageThumbnail[]>([]);
  const [isLoadingThumbnails, setIsLoadingThumbnails] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(0);

  // Download outputs
  const [extractedPdfBlob, setExtractedPdfBlob] = useState<Blob | null>(null);
  const [extractedZipBlob, setExtractedZipBlob] = useState<Blob | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);

  // Parse page range string into a sorted unique list of 0-indexed page numbers
  const parsedPageIndices = useMemo(() => {
    if (!totalPages) return [];
    if (splitMode === 'custom-select') {
      return pages.filter((p) => p.selected).map((p) => p.pageNum - 1);
    }
    if (splitMode === 'extract-all') {
      return Array.from({ length: totalPages }, (_, i) => i);
    }

    // Range string parsing: e.g. "1-3, 5, 8-10"
    const indices = new Set<number>();
    const segments = rangeInput.split(',');

    for (const seg of segments) {
      const trimmed = seg.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [startStr, endStr] = trimmed.split('-');
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);
        if (!isNaN(start) && !isNaN(end)) {
          const minP = Math.min(start, end);
          const maxP = Math.max(start, end);
          for (let p = Math.max(1, minP); p <= Math.min(totalPages, maxP); p++) {
            indices.add(p - 1);
          }
        }
      } else {
        const single = parseInt(trimmed, 10);
        if (!isNaN(single) && single >= 1 && single <= totalPages) {
          indices.add(single - 1);
        }
      }
    }

    return Array.from(indices).sort((a, b) => a - b);
  }, [totalPages, splitMode, pages, rangeInput]);

  // Load and generate low-res thumbnails client-side
  const handlePdfLoaded = async (uploadedFile: File) => {
    setFile(uploadedFile);
    setExtractedPdfBlob(null);
    setExtractedZipBlob(null);
    setIsLoadingThumbnails(true);
    setLoadingProgress(5);

    let inspectPdf: any = null;
    try {
      const buffer = await uploadedFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      inspectPdf = pdf;
      const count = pdf.numPages;
      setTotalPages(count);
      setRangeInput(count === 1 ? '1' : `1-${Math.min(3, count)}`);

      const thumbList: PageThumbnail[] = [];
      const renderCount = Math.min(count, 40); // Cap initial thumbnail rendering for instant responsiveness

      for (let i = 1; i <= renderCount; i++) {
        setLoadingProgress(10 + Math.round((i / renderCount) * 85));
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.35 }); // Lightweight preview thumbnail

        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          await page.render({
            canvasContext: ctx,
            viewport,
            canvas: canvas as any,
          } as any).promise;
          thumbList.push({
            pageNum: i,
            dataUrl: canvas.toDataURL('image/jpeg', 0.7),
            width: viewport.width,
            height: viewport.height,
            selected: i <= Math.min(3, count),
          });
          canvas.width = 0;
          canvas.height = 0;
        }
      }

      // If document has more pages than 40, add placeholders
      for (let i = renderCount + 1; i <= count; i++) {
        thumbList.push({
          pageNum: i,
          dataUrl: '',
          width: 150,
          height: 200,
          selected: false,
        });
      }

      setPages(thumbList);
      onNotify('PDF Loaded', `Detected ${count} pages. Choose pages to extract.`, 'info');
    } catch (err: any) {
      console.error('Split PDF load error:', err);
      onNotify('Load Error', err?.message || 'Could not parse PDF.', 'error');
    } finally {
      if (inspectPdf) {
        try {
          inspectPdf.destroy();
        } catch {
          // ignore
        }
      }
      setIsLoadingThumbnails(false);
      setLoadingProgress(100);
    }
  };

  // Accept initialFile passed from pipeline or global drop
  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handlePdfLoaded(initialFile);
    }
  });

  // Toggle selection on a card
  const togglePageSelection = (pageNum: number) => {
    setPages((prev) =>
      prev.map((p) => (p.pageNum === pageNum ? { ...p, selected: !p.selected } : p))
    );
  };

  const selectAllPages = (selectAll: boolean) => {
    setPages((prev) => prev.map((p) => ({ ...p, selected: selectAll })));
  };

  // Execute extraction (single combined PDF or ZIP package)
  const handleExecuteSplit = async (asZip: boolean = false) => {
    if (!file || parsedPageIndices.length === 0) {
      onNotify('No Pages Selected', 'Please specify at least one page to extract.', 'error');
      return;
    }

    setIsProcessing(true);
    setProcessProgress(10);

    try {
      const buffer = await file.arrayBuffer();
      const sourcePdf = await PDFDocument.load(buffer, { ignoreEncryption: true });

      if (asZip || splitMode === 'extract-all') {
        // Create ZIP archive containing each extracted page as an individual PDF
        const zip = new JSZip();
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        const total = parsedPageIndices.length;

        for (let i = 0; i < total; i++) {
          setProcessProgress(15 + Math.round(((i + 1) / total) * 80));
          const pageIndex = parsedPageIndices[i];
          const singleDoc = await PDFDocument.create();
          const [copiedPage] = await singleDoc.copyPages(sourcePdf, [pageIndex]);
          singleDoc.addPage(copiedPage);

          const singleBytes = await singleDoc.save();
          const padNum = String(pageIndex + 1).padStart(3, '0');
          zip.file(`${baseName}-page-${padNum}.pdf`, singleBytes);
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setExtractedZipBlob(zipBlob);
        const zipName = `${baseName}-split-pages.zip`;
        triggerFileDownload(zipBlob, zipName);
        onNotify('ZIP Downloaded', `Extracted ${total} pages into ${zipName}`, 'success');
      } else {
        // Create single combined PDF with selected pages
        const newDoc = await PDFDocument.create();
        const copied = await newDoc.copyPages(sourcePdf, parsedPageIndices);
        copied.forEach((p) => newDoc.addPage(p));

        setProcessProgress(90);
        const newPdfBytes = await newDoc.save();
        const blob = new Blob([newPdfBytes as unknown as BlobPart], { type: 'application/pdf' });
        setExtractedPdfBlob(blob);

        const outName = `${file.name.replace(/\.[^/.]+$/, '')}-extracted.pdf`;
        triggerFileDownload(blob, outName);
        onNotify('PDF Extracted', `Saved ${parsedPageIndices.length} pages as ${outName}`, 'success');
      }
    } catch (err: any) {
      console.error('Split error:', err);
      onNotify('Extraction Failed', err?.message || 'Error extracting pages.', 'error');
    } finally {
      setIsProcessing(false);
      setProcessProgress(100);
    }
  };

  const handleReset = () => {
    setFile(null);
    setTotalPages(0);
    setPages([]);
    setExtractedPdfBlob(null);
    setExtractedZipBlob(null);
  };

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (!file) return;

      if (e.key === 'n' || e.key === 'N' || e.key === 'Escape') {
        e.preventDefault();
        handleReset();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        handleExecuteSplit(false);
        return;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, handleExecuteSplit]);

  return (
    <div
      className={`w-full max-w-6xl mx-auto animate-in fade-in duration-200 select-none ${
        !file ? 'space-y-3 sm:space-y-3.5' : 'space-y-2 sm:space-y-2.5'
      }`}
    >
      {/* Header */}
      {!file ? (
        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Split PDF &amp; Extract Pages
          </h1>
          <p className="sr-only">
            Extract custom page ranges or split multi-page PDF files locally in your browser.
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 py-0.5">
          <div className="flex items-center gap-2">
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-rose-500" />
              Split PDF &amp; Extract Pages
            </h1>
            <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline-block">
              Extract custom ranges or single pages
            </span>
          </div>
          {file && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleReset} className="text-xs py-1 px-2.5 h-auto">
                <span>Change PDF</span>
              </Button>
              <button
                onClick={() => handleExecuteSplit(false)}
                disabled={isProcessing}
                className="py-1.5 px-3.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Extract {parsedPageIndices.length} Page{parsedPageIndices.length > 1 ? 's' : ''}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Direct Clean Dropzone */}
      {!file ? (
        <div className="max-w-[700px] mx-auto">
          <Dropzone
            onFilesSelected={(files) => handlePdfLoaded(files[0])}
            accept="application/pdf,.pdf"
            title="Drop PDF here or browse"
            description="Drag & drop or click to browse. Supports multi-page documents."
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active File Header */}
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  isDark ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-rose-100 text-rose-600'
                }`}
              >
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                  {file.name}
                </h4>
                <div className="flex items-center gap-3 text-xs text-zinc-500 mt-0.5">
                  <span>{totalPages} Total Pages</span>
                  <span>•</span>
                  <span>{formatBytes(file.size)}</span>
                  <span>•</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    {parsedPageIndices.length} Selected to Extract
                  </span>
                </div>
              </div>
            </div>

            {/* Split Mode Selector */}
            <div className={`flex items-center gap-1.5 p-1 rounded-xl border ${isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100 border-zinc-200'}`}>
              <button
                onClick={() => setSplitMode('range')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  splitMode === 'range'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Range Syntax
              </button>
              <button
                onClick={() => setSplitMode('custom-select')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  splitMode === 'custom-select'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Select via Grid
              </button>
              <button
                onClick={() => setSplitMode('extract-all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  splitMode === 'extract-all'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Split All Pages (ZIP)
              </button>
            </div>
          </div>

          {/* Mode Configuration Bar */}
          {splitMode === 'range' && (
            <div
              className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
              }`}
            >
              <div className="space-y-1">
                <label className={`text-xs font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                  Enter Page Numbers or Ranges (e.g. 1-3, 5, 8-10)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    placeholder={`e.g. 1-${Math.min(2, totalPages)}`}
                    className={`text-xs rounded-lg px-3 py-2 border w-64 focus:outline-none focus:ring-1 focus:ring-red-500 font-mono ${
                      isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  />
                  <span className="text-[11px] text-zinc-500">
                    Max: {totalPages} pages
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleExecuteSplit(true)}
                  isLoading={isProcessing}
                  leftIcon={<Archive className="w-3.5 h-3.5" />}
                  className="text-xs"
                >
                  Download as ZIP
                </Button>
                <button
                  type="button"
                  onClick={() => handleExecuteSplit(false)}
                  disabled={isProcessing}
                  className="py-1.5 px-3.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Extract to Single PDF</span>
                </button>
              </div>
            </div>
          )}

          {splitMode === 'custom-select' && (
            <div className="flex items-center justify-between px-1">
              <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Click any page card to toggle selection ({parsedPageIndices.length} of {totalPages} selected)
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => selectAllPages(true)}
                  className="text-xs text-zinc-700 dark:text-zinc-300 font-medium hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-zinc-500">•</span>
                <button
                  onClick={() => selectAllPages(false)}
                  className="text-xs text-zinc-500 hover:underline cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
            </div>
          )}

          {splitMode === 'extract-all' && (
            <div
              className={`p-4 rounded-xl border flex items-center justify-between ${
                isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-200' : 'bg-zinc-50 border-zinc-200 text-zinc-900'
              }`}
            >
              <div className="text-xs">
                Each of the <strong>{totalPages}</strong> pages will be saved as an independent single-page PDF and archived into a single .ZIP file.
              </div>
              <button
                type="button"
                onClick={() => handleExecuteSplit(true)}
                disabled={isProcessing}
                className="py-1.5 px-3.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Extract All {totalPages} Pages (ZIP)</span>
              </button>
            </div>
          )}

          {/* Processing Progress Bar */}
          {isProcessing && (
            <div
              className={`p-4 rounded-xl border ${
                isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-red-500" /> Extracting pages client-side...
                </span>
                <span className="font-mono text-zinc-600 dark:text-zinc-400">{processProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-all duration-300 rounded-full"
                  style={{ width: `${processProgress}%` }}
                />
              </div>
            </div>
          )}

          {extractedPdfBlob && !isProcessing && (
            <div className={`p-3 rounded-xl border ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}>
              <SendToToolBar
                currentToolId="split-pdf"
                mode="pdf"
                getFiles={() => [
                  new File([extractedPdfBlob], `${file.name.replace(/\.[^/.]+$/, '')}-extracted.pdf`, {
                    type: 'application/pdf',
                  }),
                ]}
              />
            </div>
          )}

          {/* Interactive Page Thumbnails Grid */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                Document Page Grid ({totalPages} Pages)
              </span>
              {isLoadingThumbnails && (
                <span className="text-xs text-zinc-500 flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Rendering page previews ({loadingProgress}%)...
                </span>
              )}
            </div>

            <div className="max-h-[220px] sm:max-h-[260px] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-2.5">
              {pages.map((p) => {
                const isSelected = parsedPageIndices.includes(p.pageNum - 1);
                return (
                  <div
                    key={p.pageNum}
                    onClick={() => {
                      if (splitMode === 'custom-select') {
                        togglePageSelection(p.pageNum);
                      }
                    }}
                    className={`relative rounded-xl border p-2 flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? isDark
                          ? 'bg-zinc-800/80 border-red-500 shadow-xs ring-1 ring-red-500/40'
                          : 'bg-red-50/40 border-red-500 shadow-xs ring-1 ring-red-500/40'
                        : isDark
                        ? 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700 opacity-60'
                        : 'bg-white border-zinc-200 hover:border-zinc-300 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5 px-0.5">
                      <span className="text-[10px] font-mono font-bold text-zinc-400">
                        Page {p.pageNum}
                      </span>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] ${
                          isSelected
                            ? 'bg-red-600 text-white'
                            : isDark
                            ? 'bg-zinc-800 text-transparent border border-zinc-700'
                            : 'bg-zinc-200 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </div>
                    </div>

                    <div className={`relative aspect-3/4 rounded-lg overflow-hidden flex items-center justify-center border ${isDark ? 'bg-zinc-950 border-zinc-800/60' : 'bg-zinc-100 border-zinc-200'}`}>
                      {p.dataUrl ? (
                        <img
                          src={p.dataUrl}
                          alt={`Page ${p.pageNum}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <div className="text-zinc-500 text-xs font-mono">
                          Page {p.pageNum}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Educational & Technical Guide Section */}
      <PdfToolGuideSection toolId="split-pdf" />

      {/* Preview Modal */}
      {previewModalOpen && previewBlob && (
        <PdfPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          file={previewBlob}
          title="Extracted PDF Preview"
        />
      )}
    </div>
  );
};
