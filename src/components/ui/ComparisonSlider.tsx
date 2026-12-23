'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTheme } from '../../core/themeContext';

interface ComparisonSliderProps {
  originalSrc: string;
  processedSrc: string;
  originalLabel?: string;
  processedLabel?: string;
  className?: string;
  maxHeightClass?: string;
}

export const ComparisonSlider: React.FC<ComparisonSliderProps> = ({
  originalSrc,
  processedSrc,
  originalLabel = 'Original',
  processedLabel = 'Compressed',
  className = '',
  maxHeightClass,
}) => {
  const [position, setPosition] = useState<number>(50); // percentage 0-100
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef<boolean>(false);
  const [stageBounds, setStageBounds] = useState<{ w: number; h: number } | null>(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.max(0, el.clientWidth - 4);
      const h = Math.max(0, el.clientHeight - 4);
      if (w > 0 && h > 0) {
        setStageBounds((prev) =>
          prev && Math.abs(prev.w - w) <= 2 && Math.abs(prev.h - h) <= 2 ? prev : { w, h }
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updatePosition = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = clientX - rect.left;
    const clampedPercent = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setPosition(clampedPercent);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDragging.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging.current) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging.current) {
      isDragging.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setPosition((prev) => Math.max(0, prev - 5));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setPosition((prev) => Math.min(100, prev + 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setPosition(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setPosition(100);
    }
  };

  // Strip w-full from incoming className so the slider container shrink-wraps to the exact image dimensions
  const cleanClassName = className.replace(/\bw-full\b/g, '').trim();

  return (
    <div ref={wrapperRef} className="w-full h-full flex items-center justify-center p-0.5 select-none overflow-hidden">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Image comparison before and after slider"
        aria-valuenow={Math.round(position)}
        aria-valuemin={0}
        aria-valuemax={100}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative inline-flex items-center justify-center max-w-full max-h-full overflow-hidden rounded-xl border transition-colors cursor-ew-resize select-none shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
          isDark
            ? 'border-zinc-800 bg-zinc-950/90'
            : 'border-zinc-200 bg-zinc-50'
        } ${cleanClassName}`}
        style={{ touchAction: 'pan-y' }}
      >
        {/* Base Image (Original) - Automatically scales to fill full width or full height of stage without cropping */}
        <img
          src={originalSrc}
          alt={originalLabel}
          draggable={false}
          style={
            stageBounds
              ? { maxWidth: `${stageBounds.w}px`, maxHeight: `${stageBounds.h}px` }
              : undefined
          }
          className={`block ${maxHeightClass || 'max-h-[500px]'} w-auto h-auto max-w-full object-contain pointer-events-none select-none mx-auto`}
        />

        {/* Foreground Image (Processed / Compressed) - Stretches to match original frame, clipped right of divider */}
        <img
          src={processedSrc}
          alt={processedLabel}
          draggable={false}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none mx-auto"
          style={{
            clipPath: `inset(0 0 0 ${position}%)`,
            WebkitClipPath: `inset(0 0 0 ${position}%)`,
          }}
        />

        {/* Vertical Divider Line (Clean 1.5px Minimalist Line) */}
        <div
          className="absolute top-0 bottom-0 w-[1.5px] bg-white drop-shadow-[0_0_2px_rgba(0,0,0,0.6)] z-20 pointer-events-none"
          style={{ left: `${position}%` }}
        >
          {/* Circular Drag Handle (Refined 24px UI/UX Designer Knob) */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white dark:bg-zinc-900 shadow-sm border border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 pointer-events-none transition-transform">
            <svg className="w-3 h-3 text-zinc-700 dark:text-zinc-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="m9 18-6-6 6-6M15 6l6 6-6 6" />
            </svg>
          </div>
        </div>

        {/* Clean Glassmorphic Floating Labels */}
        <div className="absolute bottom-2.5 left-2.5 z-20 pointer-events-none">
          <span className="text-[10px] font-semibold uppercase tracking-wider backdrop-blur-xs px-2 py-0.5 rounded-md shadow-2xs border border-white/10 bg-black/60 text-white/90">
            {originalLabel}
          </span>
        </div>

        <div className="absolute bottom-2.5 right-2.5 z-20 pointer-events-none">
          <span className="text-[10px] font-semibold uppercase tracking-wider backdrop-blur-xs px-2 py-0.5 rounded-md shadow-2xs border border-white/10 bg-black/60 text-white/90">
            {processedLabel}
          </span>
        </div>
      </div>
    </div>
  );
};
