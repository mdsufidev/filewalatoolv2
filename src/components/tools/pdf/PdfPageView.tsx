'use client';

import React, { useEffect, useRef } from 'react';
import { pdfjsLib } from '../../../core/pdfWorker';

export interface PdfPageViewProps {
  doc: any;
  docId: number;
  pageNumber: number;
  displayWidth: number;
  displayHeight: number;
  computedScale: number;
  rotation: number;
  isVisible: boolean;
  searchQuery: string;
  activeMatchOccurrence: number; // 0-based occurrence on this page, or -1
  isDark: boolean;
  onRegisterEl: (pageNumber: number, el: HTMLDivElement | null) => void;
}

/**
 * Renders one PDF page sheet inside the continuous scrollable viewport.
 * Uses offscreen atomic canvas swap + PDF.js TextLayer for Chrome-like
 * crisp zooming (zero flash) and native text selection / search highlighting.
 */
export const PdfPageView: React.FC<PdfPageViewProps> = ({
  doc,
  docId,
  pageNumber,
  displayWidth,
  displayHeight,
  computedScale,
  rotation,
  isVisible,
  searchQuery,
  activeMatchOccurrence,
  isDark,
  onRegisterEl,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef<number>(0);
  const renderTaskRef = useRef<any>(null);
  const textLayerInstanceRef = useRef<any>(null);
  const originalSpanTextsRef = useRef<WeakMap<HTMLSpanElement, string>>(new WeakMap());
  const renderedKeyRef = useRef<string>('');
  const applySearchHighlightsRef = useRef<() => void>(() => {});

  const setRef = (el: HTMLDivElement | null) => {
    hostRef.current = el;
    onRegisterEl(pageNumber, el);
  };

  // Helper to apply/clear search highlights in rendered textLayer spans
  const applySearchHighlights = React.useCallback(() => {
    const tl = textLayerRef.current;
    if (!tl) return;

    const spans = Array.from(tl.querySelectorAll('span')) as HTMLSpanElement[];
    const trimmed = searchQuery.trim();
    const needle = trimmed.toLowerCase();
    let seenOnPage = 0;

    for (const span of spans) {
      if (span.getAttribute('role') === 'img') continue;

      let raw = originalSpanTextsRef.current.get(span);
      if (raw === undefined) {
        raw = span.textContent || '';
        originalSpanTextsRef.current.set(span, raw);
      }

      if (!needle) {
        if (span.querySelector('mark')) {
          span.textContent = raw;
        }
        continue;
      }

      const lower = raw.toLowerCase();
      let idx = lower.indexOf(needle);
      if (idx === -1) {
        if (span.querySelector('mark')) {
          span.textContent = raw;
        }
        continue;
      }

      const frag = document.createDocumentFragment();
      let cursor = 0;
      while (idx !== -1) {
        if (idx > cursor) {
          frag.appendChild(document.createTextNode(raw.slice(cursor, idx)));
        }
        const mark = document.createElement('mark');
        const isCurrentActive = activeMatchOccurrence >= 0 && seenOnPage === activeMatchOccurrence;
        mark.className = isCurrentActive ? 'pdf-search-match pdf-search-match-active' : 'pdf-search-match';
        mark.textContent = raw.slice(idx, idx + needle.length);
        frag.appendChild(mark);
        seenOnPage++;
        cursor = idx + needle.length;
        idx = lower.indexOf(needle, cursor);
      }
      if (cursor < raw.length) {
        frag.appendChild(document.createTextNode(raw.slice(cursor)));
      }
      span.replaceChildren(frag);
    }

    if (needle && activeMatchOccurrence >= 0) {
      const activeMark = tl.querySelector('.pdf-search-match-active');
      if (activeMark) {
        activeMark.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      }
    }
  }, [searchQuery, activeMatchOccurrence]);

  // Re-run highlights instantly when query/active occurrence changes without re-rendering canvas
  applySearchHighlightsRef.current = applySearchHighlights;
  useEffect(() => {
    applySearchHighlights();
  }, [applySearchHighlights]);

  // Render canvas + TextLayer when visible, and reclaim offscreen memory when scrolled far away
  useEffect(() => {
    if (!isVisible || !doc || displayWidth <= 0 || displayHeight <= 0) {
      if (!isVisible && canvasRef.current && renderedKeyRef.current) {
        // Release heavy backing canvas when far outside viewport
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }
        if (textLayerInstanceRef.current) {
          try {
            textLayerInstanceRef.current.cancel();
          } catch {
            // ignore
          }
          textLayerInstanceRef.current = null;
        }
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
        if (textLayerRef.current) {
          textLayerRef.current.replaceChildren();
        }
        originalSpanTextsRef.current = new WeakMap();
        renderedKeyRef.current = '';
      }
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetKey = `${docId}:${pageNumber}:${computedScale.toFixed(3)}:${rotation}:${dpr.toFixed(2)}`;
    if (renderedKeyRef.current === targetKey) {
      return;
    }

    const seq = ++seqRef.current;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (textLayerInstanceRef.current) {
        try {
          textLayerInstanceRef.current.cancel();
        } catch {
          // ignore
        }
        textLayerInstanceRef.current = null;
      }

      try {
        const page = await doc.getPage(pageNumber);
        if (seq !== seqRef.current) return;

        const viewport = page.getViewport({
          scale: computedScale,
          rotation: ((page.rotate || 0) + rotation) % 360,
        });
        const pixelW = Math.max(1, Math.round(viewport.width * dpr));
        const pixelH = Math.max(1, Math.round(viewport.height * dpr));

        // Render into offscreen canvas so existing page stays sharp (zero white flicker on zoom!)
        const offscreen = document.createElement('canvas');
        offscreen.width = pixelW;
        offscreen.height = pixelH;
        const offCtx = offscreen.getContext('2d', { alpha: false });
        if (!offCtx) return;

        offCtx.fillStyle = '#FFFFFF';
        offCtx.fillRect(0, 0, pixelW, pixelH);
        offCtx.scale(dpr, dpr);

        const task = page.render({
          canvasContext: offCtx,
          viewport,
          canvas: offscreen,
        } as any);
        renderTaskRef.current = task;
        await task.promise;
        if (seq !== seqRef.current) {
          offscreen.width = 0;
          offscreen.height = 0;
          return;
        }
        renderTaskRef.current = null;

        const targetCanvas = canvasRef.current;
        if (targetCanvas) {
          targetCanvas.width = pixelW;
          targetCanvas.height = pixelH;
          const dstCtx = targetCanvas.getContext('2d', { alpha: false });
          if (dstCtx) {
            dstCtx.drawImage(offscreen, 0, 0);
          }
        }
        offscreen.width = 0;
        offscreen.height = 0;

        // Build crisp selectable TextLayer on top
        const tlHost = textLayerRef.current;
        if (tlHost) {
          tlHost.replaceChildren();
          tlHost.style.setProperty('--total-scale-factor', String(viewport.scale));
          originalSpanTextsRef.current = new WeakMap();

          const textStream = page.streamTextContent();
          const TextLayerCtor = (pdfjsLib as any).TextLayer;
          if (TextLayerCtor) {
            const tl = new TextLayerCtor({
              textContentSource: textStream,
              container: tlHost,
              viewport,
            });
            textLayerInstanceRef.current = tl;
            await tl.render();
            if (seq !== seqRef.current) return;
            textLayerInstanceRef.current = null;
            applySearchHighlightsRef.current();
          }
        }

        renderedKeyRef.current = targetKey;
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException' || err?.name === 'AbortException') {
          return;
        }
        if (seq === seqRef.current) {
          console.warn(`PDF page ${pageNumber} render warning:`, err?.message || err);
        }
      }
    };

    void render();

    return () => {
      seqRef.current++;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (textLayerInstanceRef.current) {
        try {
          textLayerInstanceRef.current.cancel();
        } catch {
          // ignore
        }
        textLayerInstanceRef.current = null;
      }
    };
  }, [
    doc,
    docId,
    pageNumber,
    computedScale,
    rotation,
    displayWidth,
    displayHeight,
    isVisible,
  ]);

  return (
    <div
      ref={setRef}
      data-page-number={pageNumber}
      style={{
        width: `${Math.max(1, Math.round(displayWidth))}px`,
        height: `${Math.max(1, Math.round(displayHeight))}px`,
      }}
      className={`relative bg-white shrink-0 overflow-hidden transition-[width,height] duration-75 ${
        isDark
          ? 'shadow-[0_6px_28px_rgba(0,0,0,0.55)] ring-1 ring-white/10'
          : 'shadow-[0_4px_20px_rgba(15,23,42,0.14)] ring-1 ring-black/10'
      }`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div ref={textLayerRef} className="textLayer" />
    </div>
  );
};
