'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  Download,
  FileText,
  Loader2,
  AlertCircle,
  RefreshCw,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Printer,
  PanelLeft,
  Search,
  X,
  ArrowUp,
  ArrowDown,
  ScanLine,
  MoveHorizontal,
  ExternalLink,
} from 'lucide-react';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../../../core/pdfWorker';
import { openPdfInNewTab } from '../../../utils/openPdfInNewTab';
import { PdfPageView } from './PdfPageView';

export interface PdfViewerProps {
  /** The PDF file source: File, Blob, object URL, or Uint8Array */
  file: File | Blob | string | Uint8Array | null;
  fileName?: string;
  fileSize?: number;
  badgeLabel?: string;
  badgeColor?: 'blue' | 'emerald' | 'amber' | 'purple' | 'slate';
  isDark?: boolean;
  maxHeight?: string;
  showToolbar?: boolean;
  className?: string;
  onDownload?: () => void;
  onPageChange?: (page: number, totalPages: number) => void;
  externalPage?: number;
  /** Capture keyboard shortcuts like Ctrl+F even when focus isn't inside viewer */
  captureShortcuts?: boolean;
}

type FitMode = 'auto' | 'width' | 'page' | 'custom';

interface PageDim {
  width: number;
  height: number;
}

interface SearchMatch {
  page: number;
  occurrenceOnPage: number;
}

const ZOOM_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5];

export const PdfViewer: React.FC<PdfViewerProps> = ({
  file,
  fileName = 'Document.pdf',
  fileSize,
  badgeLabel,
  badgeColor = 'blue',
  isDark = true,
  maxHeight = '72vh',
  showToolbar = true,
  className = '',
  onDownload,
  onPageChange,
  externalPage,
  captureShortcuts = false,
}) => {
  const [docId, setDocId] = useState<number>(0);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageDims, setPageDims] = useState<PageDim[]>([]);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');

  const [fitMode, setFitMode] = useState<FitMode>('auto');
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [showZoomMenu, setShowZoomMenu] = useState<boolean>(false);
  const [rotation, setRotation] = useState<number>(0);

  const [showThumbs, setShowThumbs] = useState<boolean>(false);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [thumbLimit, setThumbLimit] = useState<number>(20);

  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [visiblePages, setVisiblePages] = useState<Set<number>>(() => new Set([1, 2]));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 760,
    height: 540,
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const zoomMenuRef = useRef<HTMLDivElement>(null);
  const thumbItemRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const pageElsRef = useRef<Record<number, HTMLDivElement | null>>({});
  const pdfDocRef = useRef<any>(null);
  const loadingTaskRef = useRef<any>(null);
  const loadSeqRef = useRef<number>(0);
  const thumbSeqRef = useRef<number>(0);
  const searchSeqRef = useRef<number>(0);
  const usedPasswordRef = useRef<boolean>(false);
  const pageTextSpansRef = useRef<Map<number, string[]>>(new Map());
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  // Measure scrollable viewport accurately (responds to sidebar toggles, split panels, resize)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setContainerSize((prev) =>
          Math.abs(prev.width - w) > 2 || Math.abs(prev.height - h) > 2
            ? { width: w, height: h }
            : prev
        );
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [Boolean(file)]);

  // Load PDF document + progressive page dimensions
  const loadDocument = useCallback(async (password?: string) => {
    const seq = ++loadSeqRef.current;
    ++thumbSeqRef.current;
    ++searchSeqRef.current;

    if (loadingTaskRef.current) {
      try {
        loadingTaskRef.current.destroy();
      } catch {
        // ignore
      }
      loadingTaskRef.current = null;
    }

    if (pdfDocRef.current) {
      try {
        pdfDocRef.current.destroy();
      } catch {
        // ignore
      }
      pdfDocRef.current = null;
    }

    pageTextSpansRef.current = new Map();
    setSearchMatches([]);
    setActiveMatchIdx(0);
    setThumbnails({});
    setThumbLimit(20);
    setPageDims([]);

    if (!file) {
      setIsLoading(false);
      setNumPages(null);
      setNeedsPassword(false);
      setPasswordError(null);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    if (!password) {
      usedPasswordRef.current = false;
      setNeedsPassword(false);
      setPasswordError(null);
      setPasswordInput('');
    }
    ensurePdfWorkerInitialized();

    try {
      let data: Uint8Array | undefined;
      let url: string | undefined;

      if (file instanceof Uint8Array) {
        data = file;
      } else if (file && typeof file === 'object' && 'arrayBuffer' in file) {
        const arrayBuf = await (file as Blob).arrayBuffer();
        data = new Uint8Array(arrayBuf);
      } else if (typeof file === 'string') {
        url = file;
      }

      if (seq !== loadSeqRef.current) return;

      const loadingTask = pdfjsLib.getDocument({
        data,
        url,
        password,
        cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
        cMapPacked: true,
      });
      loadingTaskRef.current = loadingTask;

      const doc = await loadingTask.promise;
      if (seq !== loadSeqRef.current) {
        try {
          (doc as any).destroy?.();
        } catch {
          // ignore
        }
        return;
      }

      loadingTaskRef.current = null;
      pdfDocRef.current = doc;
      if (password) usedPasswordRef.current = true;
      setNeedsPassword(false);
      setPasswordError(null);

      const firstPage = await doc.getPage(1);
      if (seq !== loadSeqRef.current) return;
      const vp1 = firstPage.getViewport({ scale: 1 });
      const fallbackDim: PageDim = { width: vp1.width, height: vp1.height };

      const total = doc.numPages;
      const initialDims = new Array<PageDim>(total).fill(fallbackDim);
      setPageDims(initialDims);
      setNumPages(total);
      setPageNumber(1);
      setVisiblePages(new Set([1, 2]));
      setDocId((id) => id + 1);
      setIsLoading(false);
      onPageChangeRef.current?.(1, total);

      // Populate exact dimensions for multi-page PDFs (mixed portrait/landscape support)
      if (total > 1) {
        void (async () => {
          const updated = [...initialDims];
          let changed = false;
          for (let p = 2; p <= total; p++) {
            if (seq !== loadSeqRef.current) return;
            try {
              const pg = await doc.getPage(p);
              const vp = pg.getViewport({ scale: 1 });
              if (
                Math.abs(vp.width - fallbackDim.width) > 0.5 ||
                Math.abs(vp.height - fallbackDim.height) > 0.5
              ) {
                updated[p - 1] = { width: vp.width, height: vp.height };
                changed = true;
              }
            } catch {
              // ignore individual page metadata read failure
            }
            if (p % 15 === 0 && changed && seq === loadSeqRef.current) {
              setPageDims([...updated]);
              changed = false;
            }
          }
          if (changed && seq === loadSeqRef.current) {
            setPageDims([...updated]);
          }
        })();
      }
    } catch (err: any) {
      if (seq !== loadSeqRef.current) return;
      loadingTaskRef.current = null;
      pdfDocRef.current = null;
      setIsLoading(false);
      if (err?.name === 'PasswordException') {
        setNeedsPassword(true);
        setPasswordError(err?.code === 2 ? 'Incorrect password. Please try again.' : null);
        return;
      }
      console.warn('PDF preview load warning:', err?.message || err);
      setLoadError(err?.message || 'Unable to render PDF document preview.');
    }
  }, [file]);

  useEffect(() => {
    void loadDocument();
  }, [loadDocument]);

  useEffect(() => {
    return () => {
      ++loadSeqRef.current;
      ++thumbSeqRef.current;
      ++searchSeqRef.current;
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      if (loadingTaskRef.current) {
        try {
          loadingTaskRef.current.destroy();
        } catch {
          // ignore
        }
        loadingTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        try {
          pdfDocRef.current.destroy();
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }
    };
  }, []);

  // Compute Chrome-proportional scale for any page dimension
  const getPageScale = useCallback(
    (baseDim: PageDim): number => {
      const isRotated = rotation === 90 || rotation === 270;
      const rotW = isRotated ? baseDim.height : baseDim.width;
      const rotH = isRotated ? baseDim.width : baseDim.height;

      const availW = Math.max(220, containerSize.width - 48);
      const availH = Math.max(220, containerSize.height - 36);

      if (fitMode === 'width') {
        return Math.max(0.25, availW / rotW);
      }
      if (fitMode === 'page') {
        return Math.max(0.25, Math.min(availW / rotW, availH / rotH));
      }
      // Baseline 100% ("auto" / Chrome-comfortable width): fits mobile cleanly, capped at ~860px desktop
      const baselineScale = Math.max(0.25, Math.min(availW / rotW, 860 / rotW));
      return fitMode === 'auto' ? baselineScale : Math.max(0.25, baselineScale * zoomScale);
    },
    [containerSize.width, containerSize.height, fitMode, zoomScale, rotation]
  );

  // Current effective display percentage relative to natural readable baseline
  const displayZoomPercent = useMemo(() => {
    if (pageDims.length === 0) return Math.round(zoomScale * 100);
    const dim = pageDims[Math.max(0, pageNumber - 1)] || pageDims[0];
    const isRotated = rotation === 90 || rotation === 270;
    const rotW = isRotated ? dim.height : dim.width;
    const availW = Math.max(220, containerSize.width - 48);
    const baselineScale = Math.max(0.25, Math.min(availW / rotW, 860 / rotW));
    const currentScale = getPageScale(dim);
    return Math.round((currentScale / baselineScale) * 100);
  }, [pageDims, pageNumber, rotation, containerSize.width, zoomScale, getPageScale]);

  // Smooth zoom helpers that preserve relative ratio when stepping from fit-width / fit-page
  const applyRelativeZoom = useCallback(
    (nextRatio: number) => {
      const clamped = Math.min(3.5, Math.max(0.35, Math.round(nextRatio * 100) / 100));
      setFitMode('custom');
      setZoomScale(clamped);
    },
    []
  );

  const handleZoomIn = useCallback(() => {
    const currentRatio = displayZoomPercent / 100;
    applyRelativeZoom(currentRatio + 0.15);
  }, [displayZoomPercent, applyRelativeZoom]);

  const handleZoomOut = useCallback(() => {
    const currentRatio = displayZoomPercent / 100;
    applyRelativeZoom(currentRatio - 0.15);
  }, [displayZoomPercent, applyRelativeZoom]);

  // IntersectionObserver for smooth virtualized rendering (zero flash)
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !numPages || needsPassword || loadError) return;

    const io = new IntersectionObserver(
      (entries) => {
        setVisiblePages((prev) => {
          const next = new Set(prev);
          let mutated = false;
          for (const entry of entries) {
            const pg = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (!pg) continue;
            if (entry.isIntersecting) {
              if (!next.has(pg)) {
                next.add(pg);
                mutated = true;
              }
            } else if (next.has(pg)) {
              next.delete(pg);
              mutated = true;
            }
          }
          return mutated ? next : prev;
        });
      },
      {
        root,
        rootMargin: '550px 0px',
        threshold: 0,
      }
    );

    for (let p = 1; p <= numPages; p++) {
      const el = pageElsRef.current[p];
      if (el) io.observe(el);
    }

    return () => io.disconnect();
  }, [numPages, docId, needsPassword, loadError]);

  const registerPageEl = useCallback((pg: number, el: HTMLDivElement | null) => {
    pageElsRef.current[pg] = el;
  }, []);

  // Scroll cleanly to target page
  const scrollToPage = useCallback(
    (targetPage: number, notifyParent = true) => {
      if (!numPages || targetPage < 1 || targetPage > numPages) return;
      const el = pageElsRef.current[targetPage];
      const container = containerRef.current;
      setPageNumber(targetPage);
      setVisiblePages((prev) => {
        const next = new Set(prev);
        for (let p = Math.max(1, targetPage - 1); p <= Math.min(numPages, targetPage + 1); p++) {
          next.add(p);
        }
        return next;
      });
      if (notifyParent) {
        onPageChangeRef.current?.(targetPage, numPages);
      }

      if (el && container) {
        isProgrammaticScrollRef.current = true;
        if (programmaticTimerRef.current) {
          window.clearTimeout(programmaticTimerRef.current);
        }
        const topOffset = el.offsetTop - 16;
        container.scrollTo({
          top: Math.max(0, topOffset),
          behavior: 'smooth',
        });
        programmaticTimerRef.current = window.setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 420);
      }
    },
    [numPages]
  );

  // Sync externalPage cleanly without scroll loop (used in Side-by-Side Comparison)
  useEffect(() => {
    if (externalPage && numPages && externalPage >= 1 && externalPage <= numPages && externalPage !== pageNumber) {
      scrollToPage(externalPage, false);
    }
  }, [externalPage, numPages, pageNumber, scrollToPage]);

  // Auto-update current page badge while user continuously scrolls
  const handleContainerScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current || !numPages || numPages <= 1) return;
    const container = containerRef.current;
    if (!container) return;

    const focusY = container.scrollTop + container.clientHeight * 0.38;
    let bestPage = pageNumber;
    let bestDist = Infinity;

    for (let p = 1; p <= numPages; p++) {
      const el = pageElsRef.current[p];
      if (!el) continue;
      const center = el.offsetTop + el.offsetHeight * 0.5;
      const dist = Math.abs(center - focusY);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = p;
      }
    }

    if (bestPage !== pageNumber) {
      setPageNumber(bestPage);
      onPageChangeRef.current?.(bestPage, numPages);
    }
  }, [numPages, pageNumber]);

  // Ctrl/Cmd + MouseWheel zoom inside PDF viewport (like Chrome PDF Viewer)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 0.12 : -0.12;
        applyRelativeZoom(displayZoomPercent / 100 + step);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [displayZoomPercent, applyRelativeZoom]);

  // Lazy-render sidebar thumbnails when Thumbnail Rail is opened
  useEffect(() => {
    if (!showThumbs || !pdfDocRef.current || !numPages) return;
    const seq = ++thumbSeqRef.current;
    const doc = pdfDocRef.current;
    const maxToRender = Math.min(numPages, thumbLimit);

    const generateThumbs = async () => {
      for (let pg = 1; pg <= maxToRender; pg++) {
        if (seq !== thumbSeqRef.current) return;
        if (thumbnails[pg]) continue;
        try {
          const p = await doc.getPage(pg);
          if (seq !== thumbSeqRef.current) return;
          const baseVp = p.getViewport({ scale: 1 });
          const sc = 92 / Math.max(1, baseVp.width);
          const vp = p.getViewport({ scale: sc });
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            await p.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
            const url = c.toDataURL('image/jpeg', 0.72);
            if (seq === thumbSeqRef.current) {
              setThumbnails((prev) => ({ ...prev, [pg]: url }));
            }
          }
          c.width = 0;
          c.height = 0;
        } catch {
          // non-blocking thumbnail error
        }
      }
    };
    void generateThumbs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showThumbs, numPages, thumbLimit, docId]);

  // Auto-keep active page thumbnail visible in sidebar
  useEffect(() => {
    if (!showThumbs) return;
    const btn = thumbItemRefs.current[pageNumber];
    if (btn) {
      btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [showThumbs, pageNumber]);

  // Full-document text search (Chrome Ctrl+F style)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    const doc = pdfDocRef.current;
    if (!showSearch || !trimmed || !doc || !numPages) {
      setSearchMatches([]);
      setActiveMatchIdx(0);
      setIsSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    const needle = trimmed.toLowerCase();
    setIsSearching(true);

    const timer = window.setTimeout(async () => {
      const found: SearchMatch[] = [];
      for (let pg = 1; pg <= numPages; pg++) {
        if (seq !== searchSeqRef.current) return;
        try {
          let spans = pageTextSpansRef.current.get(pg);
          if (!spans) {
            const p = await doc.getPage(pg);
            if (seq !== searchSeqRef.current) return;
            const tc = await p.getTextContent();
            spans = (tc.items || []).map((it: any) => String(it?.str || ''));
            pageTextSpansRef.current.set(pg, spans);
          }

          let occ = 0;
          for (const raw of spans) {
            const lower = raw.toLowerCase();
            let pos = lower.indexOf(needle);
            while (pos !== -1) {
              found.push({ page: pg, occurrenceOnPage: occ });
              occ++;
              pos = lower.indexOf(needle, pos + needle.length);
            }
          }
        } catch {
          // ignore search error on corrupt page
        }
      }

      if (seq !== searchSeqRef.current) return;
      setSearchMatches(found);
      setActiveMatchIdx(0);
      setIsSearching(false);
      if (found.length > 0) {
        scrollToPage(found[0].page);
      }
    }, 160);

    return () => {
      window.clearTimeout(timer);
      ++searchSeqRef.current;
    };
  }, [searchQuery, showSearch, numPages, docId, scrollToPage]);

  const jumpToSearchMatch = useCallback(
    (delta: number) => {
      if (searchMatches.length === 0) return;
      const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
      setActiveMatchIdx(nextIdx);
      scrollToPage(searchMatches[nextIdx].page);
    },
    [searchMatches, activeMatchIdx, scrollToPage]
  );

  // Close zoom menu on outside click
  useEffect(() => {
    if (!showZoomMenu) return;
    const onDown = (e: MouseEvent) => {
      if (zoomMenuRef.current && !zoomMenuRef.current.contains(e.target as Node)) {
        setShowZoomMenu(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [showZoomMenu]);

  const commitPageInput = () => {
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && numPages && parsed >= 1 && parsed <= numPages) {
      scrollToPage(parsed);
    } else {
      setPageInput(String(pageNumber));
    }
  };

  // Vector print for unencrypted PDFs; clean rendered pages print for password-unlocked PDFs
  const handlePrintPdf = useCallback(async () => {
    const doc = pdfDocRef.current;
    if (!doc || !numPages) return;

    let objectUrlToRevoke: string | null = null;
    let printSrc: string | null = null;

    if (!usedPasswordRef.current && !needsPassword) {
      if (typeof file === 'string') {
        printSrc = file;
      } else if (file instanceof Blob) {
        objectUrlToRevoke = URL.createObjectURL(file);
        printSrc = objectUrlToRevoke;
      } else if (file instanceof Uint8Array) {
        objectUrlToRevoke = URL.createObjectURL(
          new Blob([file as unknown as BlobPart], { type: 'application/pdf' })
        );
        printSrc = objectUrlToRevoke;
      }
    }

    if (printSrc) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = printSrc;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
        setTimeout(() => {
          iframe.remove();
          if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
        }, 60000);
      };
      document.body.appendChild(iframe);
      return;
    }

    // Fallback for password-unlocked PDFs: render crisp raster sheets into hidden print frame
    setIsPrinting(true);
    try {
      const limit = Math.min(numPages, 40);
      const imgs: string[] = [];
      for (let pg = 1; pg <= limit; pg++) {
        const p = await doc.getPage(pg);
        const vp = p.getViewport({ scale: 1.8, rotation });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        const ctx = c.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, c.width, c.height);
          await p.render({ canvasContext: ctx, viewport: vp, canvas: c } as any).promise;
          imgs.push(c.toDataURL('image/png'));
        }
        c.width = 0;
        c.height = 0;
      }
      const win = window.open('', '_blank', 'width=900,height=1000');
      if (win) {
        win.document.write(
          `<html><head><title>${fileName}</title><style>@page{margin:0;}body{margin:0;background:#fff;}img{display:block;width:100%;height:auto;page-break-after:always;}</style></head><body>${imgs
            .map((src) => `<img src="${src}" />`)
            .join('')}<script>window.onload=function(){setTimeout(function(){window.print();},120);};</script></body></html>`
        );
        win.document.close();
      }
    } finally {
      setIsPrinting(false);
    }
  }, [file, fileName, needsPassword, numPages, rotation]);

  const toggleFullscreen = () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      wrapperRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Keyboard shortcuts: Ctrl+F, Ctrl+ +/-/0, PageUp/PageDown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isFocusedInside = Boolean(wrapperRef.current?.contains(document.activeElement));
      if (!captureShortcuts && !isFullscreen && !isFocusedInside) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearch(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        handleZoomIn();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault();
        handleZoomOut();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        setFitMode('auto');
        setZoomScale(1.0);
        return;
      }

      if (e.key === 'Escape' && showSearch) {
        e.stopPropagation();
        setShowSearch(false);
        return;
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'PageUp') {
        e.preventDefault();
        scrollToPage(Math.max(1, pageNumber - 1));
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        scrollToPage(Math.min(numPages || 1, pageNumber + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    captureShortcuts,
    isFullscreen,
    showSearch,
    pageNumber,
    numPages,
    handleZoomIn,
    handleZoomOut,
    scrollToPage,
  ]);

  const activeMatch = searchMatches[activeMatchIdx] || null;

  const badgeColorClasses = {
    blue: isDark ? 'bg-blue-500/10 text-blue-400 border-blue-500/30' : 'bg-blue-50 text-blue-700 border-blue-200',
    emerald: isDark ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: isDark ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200',
    purple: isDark ? 'bg-purple-500/10 text-purple-400 border-purple-500/30' : 'bg-purple-50 text-purple-700 border-purple-200',
    slate: isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-300',
  }[badgeColor];

  const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return null;
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  if (!file) {
    return (
      <div
        className={`p-12 text-center rounded-lg border flex flex-col items-center justify-center gap-3 ${
          isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-500'
        } ${className}`}
      >
        <FileText className="w-8 h-8 opacity-40 text-zinc-400" />
        <p className="text-sm font-medium">No PDF file selected for preview</p>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      tabIndex={-1}
      className={`relative flex flex-col rounded-lg border overflow-hidden outline-none transition-colors ${
        isDark ? 'bg-[#2b2d31] border-zinc-800 text-zinc-200' : 'bg-zinc-200/80 border-zinc-300 text-zinc-800'
      } ${isFullscreen ? 'fixed inset-0 z-50 rounded-none border-none' : ''} ${className}`}
    >
      {/* CHROME-GRADE UNIFIED TOOLBAR */}
      {showToolbar && (
        <div
          className={`px-2.5 sm:px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 z-20 shrink-0 select-none ${
            isDark ? 'bg-[#1f2023] border-zinc-800' : 'bg-white border-zinc-200'
          }`}
        >
          {/* Left: Sidebar Toggle + Doc Name */}
          <div className="flex items-center gap-2 min-w-0">
            {numPages && numPages > 1 && (
              <button
                type="button"
                onClick={() => setShowThumbs((v) => !v)}
                title="Toggle Page Thumbnails"
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  showThumbs
                    ? 'bg-red-600 text-white border-red-600'
                    : isDark
                      ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}

            <div className="hidden lg:flex items-center gap-2 min-w-0 max-w-[230px]">
              <span className={`text-xs font-semibold truncate ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                {fileName}
              </span>
              {badgeLabel && (
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${badgeColorClasses}`}>
                  {badgeLabel}
                </span>
              )}
              {fileSize && (
                <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                  {formatFileSize(fileSize)}
                </span>
              )}
            </div>
          </div>

          {/* Center-Left: Page Jumper */}
          <div
            className={`flex items-center rounded-lg border px-1 py-0.5 ${
              isDark ? 'bg-zinc-900 border-zinc-700/80' : 'bg-zinc-50 border-zinc-200'
            }`}
          >
            <button
              type="button"
              onClick={() => scrollToPage(pageNumber - 1)}
              disabled={pageNumber <= 1}
              title="Previous Page"
              className="p-1 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <div className="px-1 text-xs font-mono flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Current page number"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={commitPageInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPageInput();
                  }
                }}
                className={`w-8 text-center rounded py-0.5 text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-red-500 ${
                  isDark ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900 border border-zinc-200'
                }`}
              />
              <span className="text-zinc-500">/</span>
              <span className="text-zinc-400 pr-0.5">{numPages || '–'}</span>
            </div>
            <button
              type="button"
              onClick={() => scrollToPage(pageNumber + 1)}
              disabled={!numPages || pageNumber >= numPages}
              title="Next Page"
              className="p-1 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Center-Right: Chrome-style Zoom Presets + Fit Toggle + Rotate */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <div
              ref={zoomMenuRef}
              className={`relative flex items-center rounded-lg border px-0.5 py-0.5 ${
                isDark ? 'bg-zinc-900 border-zinc-700/80' : 'bg-zinc-50 border-zinc-200'
              }`}
            >
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={displayZoomPercent <= 35}
                title="Zoom Out (Ctrl + -)"
                className="p-1 sm:p-1.5 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowZoomMenu((v) => !v)}
                title="Zoom Presets"
                className={`px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs font-mono font-semibold rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer ${
                  isDark ? 'text-zinc-200' : 'text-zinc-800'
                }`}
              >
                {displayZoomPercent}%
              </button>

              <button
                type="button"
                onClick={handleZoomIn}
                disabled={displayZoomPercent >= 350}
                title="Zoom In (Ctrl + +)"
                className="p-1 sm:p-1.5 rounded disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              {showZoomMenu && (
                <div
                  className={`absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-36 rounded-lg border shadow-xl py-1 z-30 text-xs ${
                    isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFitMode('width');
                      setShowZoomMenu(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center justify-between ${
                      fitMode === 'width' ? 'font-bold text-red-500' : ''
                    }`}
                  >
                    <span>Fit to Width</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFitMode('page');
                      setShowZoomMenu(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center justify-between ${
                      fitMode === 'page' ? 'font-bold text-red-500' : ''
                    }`}
                  >
                    <span>Fit to Page</span>
                  </button>
                  <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                  {ZOOM_PRESETS.map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => {
                        applyRelativeZoom(z);
                        setShowZoomMenu(false);
                      }}
                      className={`w-full text-left px-3 py-1 font-mono hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer ${
                        fitMode === 'custom' && Math.abs(zoomScale - z) < 0.02
                          ? 'font-bold text-red-500'
                          : ''
                      }`}
                    >
                      {Math.round(z * 100)}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Fit Width ↔ Fit Page Quick Toggle (exact Chrome button) */}
            <button
              type="button"
              onClick={() => setFitMode((m) => (m === 'page' ? 'width' : 'page'))}
              title={fitMode === 'page' ? 'Fit to Width' : 'Fit to Page'}
              className={`hidden sm:flex p-1.5 rounded-lg border transition-colors cursor-pointer ${
                fitMode === 'page' || fitMode === 'width'
                  ? isDark
                    ? 'bg-zinc-800 border-zinc-600 text-white'
                    : 'bg-zinc-200 border-zinc-300 text-zinc-900'
                  : isDark
                    ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              {fitMode === 'page' ? (
                <MoveHorizontal className="w-4 h-4" />
              ) : (
                <ScanLine className="w-4 h-4" />
              )}
            </button>

            {/* Rotate 90° */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Rotate 90° clockwise"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Find (Ctrl+F), Print, Download, Fullscreen */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowSearch((prev) => {
                  const next = !prev;
                  if (next) requestAnimationFrame(() => searchInputRef.current?.focus());
                  return next;
                });
              }}
              disabled={!numPages || needsPassword}
              title="Find in Document (Ctrl+F)"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-30 ${
                showSearch
                  ? 'bg-red-600 text-white border-red-600'
                  : isDark
                    ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => void handlePrintPdf()}
              disabled={!numPages || needsPassword || isPrinting}
              title="Print Document"
              className={`hidden sm:flex p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-30 ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
            </button>

            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                title="Download PDF"
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-blue-600/20 border-blue-500/40 text-blue-400 hover:bg-blue-600/30'
                    : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                }`}
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => openPdfInNewTab(file)}
              disabled={!file || isLoading}
              title="Open Full-Size in New Tab"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-30 ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <ExternalLink className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700/80 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* FLOATING CHROME-STYLE FIND BAR (Ctrl+F) */}
      {showSearch && !needsPassword && (
        <div
          className={`px-3 py-1.5 border-b flex items-center justify-end gap-2 z-20 shrink-0 ${
            isDark ? 'bg-[#1a1b1e] border-zinc-800' : 'bg-zinc-50 border-zinc-200'
          }`}
        >
          <div className="relative flex items-center flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToSearchMatch(e.shiftKey ? -1 : 1);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setShowSearch(false);
                }
              }}
              placeholder="Find in PDF..."
              className={`w-full pl-8 pr-16 py-1 rounded-md text-xs border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-500'
                  : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400'
              }`}
            />
            <span className="absolute right-2 text-[10px] font-mono text-zinc-400">
              {isSearching
                ? '…'
                : searchQuery.trim()
                  ? searchMatches.length > 0
                    ? `${activeMatchIdx + 1}/${searchMatches.length}`
                    : '0/0'
                  : ''}
            </span>
          </div>

          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => jumpToSearchMatch(-1)}
            title="Previous match (Shift+Enter)"
            className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => jumpToSearchMatch(1)}
            title="Next match (Enter)"
            className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            title="Close search (Esc)"
            className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* WORKSPACE BODY (Collapsible Thumbnail Rail + Smooth Continuous Virtualized Viewport) */}
      <div
        className="relative flex-1 flex overflow-hidden"
        style={{
          minHeight: '300px',
          maxHeight: isFullscreen ? 'calc(100vh - 48px)' : maxHeight,
        }}
      >
        {/* Collapsible Thumbnail Rail */}
        {showThumbs && numPages && numPages > 1 && !needsPassword && (
          <div
            className={`w-28 sm:w-32 shrink-0 border-r overflow-y-auto p-2 space-y-2 select-none ${
              isDark ? 'bg-[#1f2023] border-zinc-800' : 'bg-zinc-100 border-zinc-200'
            }`}
          >
            {Array.from({ length: Math.min(numPages, thumbLimit) }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                ref={(el) => {
                  thumbItemRefs.current[pg] = el;
                }}
                type="button"
                onClick={() => scrollToPage(pg)}
                className={`w-full p-1 rounded-md border transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  pageNumber === pg
                    ? 'border-red-500 ring-1 ring-red-500 bg-red-500/10'
                    : isDark
                      ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/80'
                      : 'border-zinc-200 hover:border-zinc-300 bg-white'
                }`}
              >
                {thumbnails[pg] ? (
                  <img
                    src={thumbnails[pg]}
                    alt={`Page ${pg}`}
                    className="w-full h-auto rounded-xs object-contain bg-white"
                  />
                ) : (
                  <div className="w-full aspect-[3/4] rounded-xs bg-zinc-200/40 dark:bg-zinc-800 flex items-center justify-center text-[10px] font-mono text-zinc-400">
                    {pg}
                  </div>
                )}
                <span
                  className={`text-[10px] font-mono font-semibold ${
                    pageNumber === pg ? 'text-red-500' : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {pg}
                </span>
              </button>
            ))}
            {numPages > thumbLimit && (
              <button
                type="button"
                onClick={() => setThumbLimit((l) => l + 24)}
                className="w-full py-1.5 rounded-md text-[10px] font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Load more ({numPages - thumbLimit})
              </button>
            )}
          </div>
        )}

        {/* Continuous Scrollable Document Canvas Container */}
        <div
          ref={containerRef}
          onScroll={handleContainerScroll}
          className={`relative flex-1 overflow-auto p-3 sm:p-6 ${
            isDark ? 'bg-[#2b2d31]' : 'bg-[#e5e7eb]'
          }`}
        >
          {/* Initial Document Open Loader (never flashes on page scroll or zoom!) */}
          {isLoading && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-3">
              <div className="w-9 h-9 rounded-md bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center justify-center shadow-md">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-300">
                Opening PDF...
              </p>
            </div>
          )}

          {/* Encrypted PDF Password Gate */}
          {needsPassword && !isLoading && (
            <div className="h-full min-h-[260px] flex items-center justify-center">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!passwordInput) return;
                  void loadDocument(passwordInput);
                }}
                className={`p-5 rounded-2xl border max-w-xs w-full text-center space-y-3 shadow-lg ${
                  isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Password Required</h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate" title={fileName}>
                    {fileName}
                  </p>
                </div>
                {passwordError && (
                  <p className="text-[11px] text-rose-500 font-medium">{passwordError}</p>
                )}
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter PDF password..."
                    autoComplete="off"
                    className={`w-full pl-3 pr-9 py-2 rounded-lg text-xs border focus:outline-none focus:ring-1 focus:ring-red-500 ${
                      isDark
                        ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-500'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={!passwordInput}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock Preview</span>
                </button>
              </form>
            </div>
          )}

          {/* Error Fallback */}
          {loadError && !needsPassword && !isLoading && (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center p-6 text-center max-w-sm mx-auto space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500" />
              <h4 className="text-sm font-semibold text-rose-400">Failed to render preview</h4>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadDocument()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Virtualized Continuous Stack of Selectable PDF Page Sheets */}
          {!isLoading && !needsPassword && !loadError && numPages && (
            <div className="flex flex-col items-center gap-4 min-w-full w-fit mx-auto">
              {pageDims.map((baseDim, idx) => {
                const pg = idx + 1;
                const sc = getPageScale(baseDim);
                const isRotated = rotation === 90 || rotation === 270;
                const w = (isRotated ? baseDim.height : baseDim.width) * sc;
                const h = (isRotated ? baseDim.width : baseDim.height) * sc;
                const isVisible =
                  visiblePages.has(pg) || Math.abs(pg - pageNumber) <= 1;

                const activeOcc =
                  activeMatch && activeMatch.page === pg
                    ? activeMatch.occurrenceOnPage
                    : -1;

                return (
                  <PdfPageView
                    key={`${docId}-${pg}`}
                    doc={pdfDocRef.current}
                    docId={docId}
                    pageNumber={pg}
                    displayWidth={w}
                    displayHeight={h}
                    computedScale={sc}
                    rotation={rotation}
                    isVisible={isVisible}
                    searchQuery={showSearch ? searchQuery : ''}
                    activeMatchOccurrence={activeOcc}
                    isDark={isDark}
                    onRegisterEl={registerPageEl}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Subtle Floating Page Pill (helpful for multi-page continuous scroll) */}
        {!isLoading && !needsPassword && !loadError && numPages && numPages > 1 && (
          <div className="pointer-events-none absolute bottom-3 right-4 z-10 px-2.5 py-1 rounded-full bg-zinc-900/80 text-white text-[11px] font-mono shadow-md backdrop-blur-xs">
            {pageNumber} / {numPages}
          </div>
        )}
      </div>
    </div>
  );
};
