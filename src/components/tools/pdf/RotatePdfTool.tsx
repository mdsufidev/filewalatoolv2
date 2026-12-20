'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import { pdfjsLib, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import {
  RotateCw,
  RotateCcw,
  FileText,
  Download,
  Eye,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sliders,
  Sparkles,
  Maximize2,
  Layers,
  ArrowRight,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import { Button } from '../../ui/Button';
import { Dropzone } from '../../ui/Dropzone';
import { PdfPreviewModal } from './PdfPreviewModal';
import { PdfToolGuideSection } from './PdfToolGuideSection';
import { SendToToolBar } from '../common/SendToToolBar';
import {
  formatBytes,
  triggerFileDownload,
} from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';

interface RotatePageItem {
  pageNum: number; // 1-indexed
  dataUrl: string;
  originalRotation: number; // in degrees
  currentRotation: number; // in degrees (cumulative)
}

interface RotatePdfToolProps {
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}

export const RotatePdfTool: React.FC<RotatePdfToolProps> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [file, setFile] = useState<File | null>(null);
  const loadedInitialFileRef = useRef<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [pages, setPages] = useState<RotatePageItem[]>([]);
  const [isLoadingPages, setIsLoadingPages] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(0);
  const [rotatedPdfBlob, setRotatedPdfBlob] = useState<Blob | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  // Accept initialFile passed from pipeline or global drop
  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialFileRef.current) {
      loadedInitialFileRef.current = initialFile;
      void handlePdfLoaded(initialFile);
    }
  }, [initialFile]);

  // Number of pages modified
  const modifiedCount = useMemo(() => {
    return pages.filter((p) => p.currentRotation !== p.originalRotation).length;
  }, [pages]);

  // Load PDF and render thumbnails
  const handlePdfLoaded = async (uploadedFile: File) => {
    setFile(uploadedFile);
    setRotatedPdfBlob(null);
    setIsLoadingPages(true);
    setLoadingProgress(5);

    let inspectPdf: any = null;
    try {
      const buffer = await uploadedFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      inspectPdf = pdf;
      const count = pdf.numPages;
      setTotalPages(count);

      // Also read original rotation angle from pdf-lib
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const docPages = pdfDoc.getPages();

      const pageItems: RotatePageItem[] = [];
      const renderCount = Math.min(count, 50);

      for (let i = 1; i <= renderCount; i++) {
        setLoadingProgress(10 + Math.round((i / renderCount) * 85));
        const page = await pdf.getPage(i);
        const origAngle = (((docPages[i - 1]?.getRotation().angle || 0) % 360) + 360) % 360;

        const viewport = page.getViewport({ scale: 0.35 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({
            canvasContext: ctx,
            viewport,
            canvas: canvas as any,
          } as any).promise;
          pageItems.push({
            pageNum: i,
            dataUrl: canvas.toDataURL('image/jpeg', 0.75),
            originalRotation: origAngle,
            currentRotation: origAngle,
          });
          canvas.width = 0;
          canvas.height = 0;
        }
        try {
          page.cleanup?.();
        } catch {
          // ignore
        }
      }

      for (let i = renderCount + 1; i <= count; i++) {
        const origAngle = (((docPages[i - 1]?.getRotation().angle || 0) % 360) + 360) % 360;
        pageItems.push({
          pageNum: i,
          dataUrl: '',
          originalRotation: origAngle,
          currentRotation: origAngle,
        });
      }

      setPages(pageItems);
      onNotify('PDF Loaded', `Loaded ${count} pages for visual rotation.`, 'info');
    } catch (err: any) {
      console.error('Rotate PDF load error:', err);
      onNotify('Error Loading PDF', err?.message || 'Could not parse PDF.', 'error');
    } finally {
      if (inspectPdf) {
        try {
          inspectPdf.destroy();
        } catch {
          // ignore
        }
      }
      setIsLoadingPages(false);
      setLoadingProgress(100);
    }
  };

  // Rotate a single page
  const rotateSinglePage = (pageNum: number, direction: 'cw' | 'ccw') => {
    const delta = direction === 'cw' ? 90 : -90;
    setRotatedPdfBlob(null);
    setPages((prev) =>
      prev.map((p) => {
        if (p.pageNum !== pageNum) return p;
        const next = (p.currentRotation + delta + 360) % 360;
        return { ...p, currentRotation: next };
      })
    );
  };

  // Batch rotate all pages
  const rotateAllPages = (direction: 'cw' | 'ccw') => {
    const delta = direction === 'cw' ? 90 : -90;
    setRotatedPdfBlob(null);
    setPages((prev) =>
      prev.map((p) => {
        const next = (p.currentRotation + delta + 360) % 360;
        return { ...p, currentRotation: next };
      })
    );
  };

  // Reset all rotations back to original
  const resetAllRotations = () => {
    setRotatedPdfBlob(null);
    setPages((prev) =>
      prev.map((p) => ({ ...p, currentRotation: p.originalRotation }))
    );
  };

  // Save the re-oriented PDF client-side
  const handleSaveRotatedPdf = async () => {
    if (!file) return;

    setIsSaving(true);
    setSaveProgress(20);

    try {
      const buffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const docPages = pdfDoc.getPages();

      pages.forEach((p, idx) => {
        if (docPages[idx]) {
          docPages[idx].setRotation(degrees(p.currentRotation));
        }
      });

      setSaveProgress(75);
      const newPdfBytes = await pdfDoc.save();
      const blob = new Blob([newPdfBytes as unknown as BlobPart], { type: 'application/pdf' });
      setRotatedPdfBlob(blob);
      setSaveProgress(100);

      const outName = `${file.name.replace(/\.[^/.]+$/, '')}-rotated.pdf`;
      triggerFileDownload(blob, outName);
      onNotify('PDF Saved!', `Successfully re-oriented PDF document.`, 'success');
    } catch (err: any) {
      console.error('Rotate save error:', err);
      onNotify('Save Failed', err?.message || 'Error saving rotated PDF.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setTotalPages(0);
    setPages([]);
    setRotatedPdfBlob(null);
  };

  // Global Keyboard Shortcuts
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

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateAllPages('cw');
        return;
      }

      if (e.key === 'Enter') {
        if (!isSaving && !isLoadingPages && pages.length > 0) {
          e.preventDefault();
          handleSaveRotatedPdf();
        }
        return;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, isSaving, isLoadingPages, pages.length, rotateAllPages, handleSaveRotatedPdf]);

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
            Rotate PDF Pages
          </h1>
          <p className="sr-only">
            Permanently reorient individual or all PDF pages directly in your browser.
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 py-0.5">
          <div className="flex items-center gap-2">
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <RotateCw className="w-3.5 h-3.5 text-purple-500" />
              Rotate PDF Pages
            </h1>
            <span className="text-[10px] font-mono text-zinc-400 hidden sm:inline-block">
              Permanently reorient PDF pages
            </span>
          </div>
          {file && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleReset} className="text-xs py-1 px-2.5 h-auto">
                <span>Change PDF</span>
              </Button>
              <button
                onClick={handleSaveRotatedPdf}
                disabled={isSaving || isLoadingPages || pages.length === 0}
                className="py-1.5 px-3.5 rounded-[6px] text-xs font-semibold bg-[#C84B31] hover:bg-[#b03e26] text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Save Rotated PDF</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Direct Clean Dropzone */}
      {!file ? (
        <div className="max-w-4xl mx-auto">
          <Dropzone
            onFilesSelected={(files) => handlePdfLoaded(files[0])}
            accept="application/pdf,.pdf"
            title="Drop PDF here or browse"
            description="Drag & drop or click to browse. Fix orientation 100% in browser RAM."
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active File Header & Global Rotation Controls */}
          <div
            className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  isDark ? 'bg-zinc-800 text-zinc-300 border border-zinc-700' : 'bg-zinc-100 text-zinc-700'
                }`}
              >
                <RotateCw className="w-5 h-5" />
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
                  <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                    {modifiedCount} Page{modifiedCount === 1 ? '' : 's'} Reoriented
                  </span>
                </div>
              </div>
            </div>

            {/* Global Rotation Actions */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => rotateAllPages('ccw')}
                className="text-xs"
                title="Rotate all pages 90° counter-clockwise"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Rotate All CCW
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => rotateAllPages('cw')}
                className="text-xs"
                title="Rotate all pages 90° clockwise"
              >
                <RotateCw className="w-3.5 h-3.5 mr-1.5" /> Rotate All CW
              </Button>
              {modifiedCount > 0 && (
                <button
                  onClick={resetAllRotations}
                  className="text-xs text-rose-500 hover:underline cursor-pointer ml-1"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Saving Progress Bar */}
          {isSaving && (
            <div
              className={`p-4 rounded-xl border ${
                isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-red-500" /> Saving new page orientation metadata...
                </span>
                <span className="font-mono text-zinc-600 dark:text-zinc-400">{saveProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-all duration-300 rounded-full"
                  style={{ width: `${saveProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Rotated PDF Ready CTA */}
          {rotatedPdfBlob && !isSaving && (
            <div
              className={`p-4 rounded-xl border space-y-3 animate-in fade-in ${
                isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div>
                    <h4 className="text-sm font-semibold">Rotated PDF Ready ({formatBytes(rotatedPdfBlob.size)})</h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Orientation metadata updated losslessly for {totalPages} pages.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewModalOpen(true)}
                    className="text-xs"
                  >
                    <Eye className="w-3.5 h-3.5 mr-1.5" /> Preview PDF
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openPdfInNewTab(rotatedPdfBlob)}
                    title="Open Full-Size PDF in New Tab"
                    className="text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> New Tab
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      const outName = `${file.name.replace(/\.[^/.]+$/, '')}-rotated.pdf`;
                      triggerFileDownload(rotatedPdfBlob, outName);
                    }}
                    className="text-xs bg-[#C84B31] hover:bg-[#b03e26] text-white cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 mr-1.5" /> Download PDF
                  </Button>
                </div>
              </div>

              <SendToToolBar
                currentToolId="rotate-pdf"
                mode="pdf"
                getFiles={() => [
                  new File([rotatedPdfBlob], `${file.name.replace(/\.[^/.]+$/, '')}-rotated.pdf`, {
                    type: 'application/pdf',
                  }),
                ]}
              />
            </div>
          )}

          {/* Visual Page Thumbnails Grid with Rotation Indicators */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                Interactive Page Grid ({totalPages} Pages)
              </span>
              {isLoadingPages && (
                <span className="text-xs text-zinc-500 flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Rendering page previews ({loadingProgress}%)...
                </span>
              )}
            </div>

            <div className="max-h-[220px] sm:max-h-[260px] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
              {pages.map((p) => {
                const rotationDelta = (p.currentRotation - p.originalRotation + 360) % 360;
                const isModified = rotationDelta !== 0;

                return (
                  <div
                    key={p.pageNum}
                    className={`relative rounded-xl border p-2 flex flex-col justify-between transition-all ${
                      isModified
                        ? isDark
                          ? 'bg-zinc-800/80 border-red-500/80 shadow-xs'
                          : 'bg-red-50/40 border-red-400 shadow-xs'
                        : isDark
                        ? 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                        : 'bg-white border-zinc-200 hover:border-zinc-300 shadow-xs'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between mb-1.5 px-0.5">
                      <span className="text-[10px] font-mono font-bold text-zinc-400">
                        Page {p.pageNum}
                      </span>
                      {isModified ? (
                        <span className="text-[10px] font-mono font-bold text-red-500 px-1 py-0.2 rounded bg-red-500/10 border border-red-500/20">
                          +{rotationDelta}°
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-500 font-mono">
                          {p.currentRotation}°
                        </span>
                      )}
                    </div>

                    {/* Thumbnail with CSS Transform */}
                    <div className={`relative aspect-3/4 rounded-lg overflow-hidden flex items-center justify-center border ${isDark ? 'bg-zinc-950 border-zinc-800/60' : 'bg-zinc-100 border-zinc-200'}`}>
                      {p.dataUrl ? (
                        <img
                          src={p.dataUrl}
                          alt={`Page ${p.pageNum}`}
                          style={{
                            transform: `rotate(${rotationDelta}deg)`,
                          }}
                          className={`object-contain transition-transform duration-300 ${
                            rotationDelta % 180 !== 0 ? 'max-h-[72%] max-w-[72%]' : 'max-h-full max-w-full'
                          }`}
                        />
                      ) : (
                        <div className="text-zinc-500 text-xs font-mono">
                          Page {p.pageNum}
                        </div>
                      )}
                    </div>

                    {/* Individual Rotation Controls */}
                    <div className={`mt-2 pt-2 border-t flex items-center justify-between ${isDark ? 'border-zinc-800/60' : 'border-zinc-200'}`}>
                      <button
                        onClick={() => rotateSinglePage(p.pageNum, 'ccw')}
                        className={`px-2 py-1 rounded transition-colors text-[10px] flex items-center gap-1 cursor-pointer ${
                          isDark
                            ? 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                            : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                        }`}
                        title="Rotate 90° CCW"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>90° CCW</span>
                      </button>

                      <button
                        onClick={() => rotateSinglePage(p.pageNum, 'cw')}
                        className={`px-2 py-1 rounded transition-colors text-[10px] flex items-center gap-1 cursor-pointer font-semibold ${
                          isDark
                            ? 'text-zinc-200 hover:text-white hover:bg-zinc-800'
                            : 'text-zinc-800 hover:text-zinc-950 hover:bg-zinc-100'
                        }`}
                        title="Rotate 90° CW"
                      >
                        <span>90° CW</span>
                        <RotateCw className="w-3 h-3" />
                      </button>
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
      <PdfToolGuideSection toolId="rotate-pdf" />

      {/* Built-in Preview Modal */}
      {previewModalOpen && rotatedPdfBlob && (
        <PdfPreviewModal
          isOpen={previewModalOpen}
          onClose={() => setPreviewModalOpen(false)}
          file={rotatedPdfBlob}
          title="Rotated PDF Preview"
        />
      )}
    </div>
  );
};
