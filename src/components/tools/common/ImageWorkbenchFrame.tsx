'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Copy, Share2 } from 'lucide-react';
import { isShareSupported } from '../../../utils/clipboardAndShare';

export interface MobileWorkbenchPanel {
  id: string;
  label: string;
  content: React.ReactNode;
}

interface ImageWorkbenchFrameProps {
  isDark: boolean;
  /** Editable output base filename (without extension) */
  filename?: string;
  onFilenameChange?: (next: string) => void;
  readOnlyFilename?: string;
  /** Subtitle line under filename, e.g. "1920 × 1080 px · 420 KB" */
  metaText: React.ReactNode;
  /** Small thumbnail or tool icon in left header */
  thumbnailSrc?: string | null;
  iconFallback?: React.ReactNode;
  /** Optional button on right side of left card header (e.g. Reset Crop / Re-run AI) */
  headerAction?: React.ReactNode;
  /** Main canvas stage (rendered inside fixed lg:h-[430px] dot-grid box) */
  canvasContent: React.ReactNode;
  /** Optional extra className for the canvas container */
  canvasClassName?: string;
  /** Optional left-side footer element (e.g. Preview / Compare toggle) */
  footerLeft?: React.ReactNode;
  /** Built-in Copy & Share action helpers */
  onCopy?: () => void;
  isCopied?: boolean;
  copyDisabled?: boolean;
  onShare?: () => void;
  shareDisabled?: boolean;
  /** Optional custom right footer elements instead of/in addition to Copy & Share */
  footerRightExtra?: React.ReactNode;
  /** Optional top compact summary card in Right Column (Card 1) */
  rightSummaryCard?: React.ReactNode;
  /** Main scrollable controls inside Right Card 2 */
  rightControls: React.ReactNode;
  /** Optional 1-row mobile tab panels to eliminate scrolling on multi-control tools */
  mobilePanels?: MobileWorkbenchPanel[];
  /** Hide the duplicate Export tab on mobile when MobileStickyBar already handles download */
  hideMobileExportTab?: boolean;
  /** Pinned bottom CTA + SendToToolBar inside Right Card 2 */
  rightActions: React.ReactNode;
}

/**
 * Shared 2-column image workbench:
 * - Desktop (lg+): Locked lg:h-[550px] 2-column layout (unchanged).
 * - Mobile (<1024px): Normal-flow ~100dvh editor with large preview stage + 2-tab docked controls.
 */
export const ImageWorkbenchFrame: React.FC<ImageWorkbenchFrameProps> = ({
  isDark,
  filename,
  onFilenameChange,
  readOnlyFilename,
  metaText,
  thumbnailSrc,
  iconFallback,
  headerAction,
  canvasContent,
  canvasClassName = '',
  footerLeft,
  onCopy,
  isCopied = false,
  copyDisabled = false,
  onShare,
  shareDisabled = false,
  footerRightExtra,
  rightSummaryCard,
  rightControls,
  mobilePanels,
  hideMobileExportTab = false,
  rightActions,
}) => {
  const showShare = Boolean(onShare && isShareSupported());
  const [mobileDockTab, setMobileDockTab] = useState<string>(
    mobilePanels && mobilePanels.length > 0 ? mobilePanels[0].id : 'controls'
  );
  const mobileStageRef = useRef<HTMLDivElement>(null);
  const desktopStageRef = useRef<HTMLDivElement>(null);
  const [mobileStageSize, setMobileStageSize] = useState<{ w: number; h: number } | null>(null);
  const [desktopStageSize, setDesktopStageSize] = useState<{ w: number; h: number } | null>(null);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const observeEl = (
      el: HTMLDivElement | null,
      setter: React.Dispatch<React.SetStateAction<{ w: number; h: number } | null>>
    ) => {
      if (!el) return undefined;
      const update = () => {
        const w = Math.max(0, el.clientWidth - 8);
        const h = Math.max(0, el.clientHeight - 8);
        if (w > 0 && h > 0) {
          setter((prev) =>
            prev && Math.abs(prev.w - w) <= 2 && Math.abs(prev.h - h) <= 2 ? prev : { w, h }
          );
        }
      };
      update();
      if (typeof ResizeObserver === 'undefined') return undefined;
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    };

    const cleanupMobile = isMobileViewport
      ? observeEl(mobileStageRef.current, setMobileStageSize)
      : undefined;
    const cleanupDesktop = !isMobileViewport
      ? observeEl(desktopStageRef.current, setDesktopStageSize)
      : undefined;
    return () => {
      cleanupMobile?.();
      cleanupDesktop?.();
    };
  }, [isMobileViewport]);

  return (
    <>
      {/* =========================================================
          MOBILE NO-SCROLL VIEWPORT EDITOR (< 1024px ONLY)
          Normal flow so scrolling down reveals SEO guide & Footer
      ========================================================= */}
      {isMobileViewport ? (
      <div className="lg:hidden flex flex-col gap-2 pb-1">
        {/* Locked-Height Live Preview Stage (svh prevents scroll jitter when browser bars hide/show) */}
        <div className="h-[46svh] min-h-[260px] max-h-[360px] shrink-0 border rounded-[6px] p-2 flex flex-col justify-between gap-1 overflow-hidden bg-[#FAF9F6] border-[#E2E0D8] dark:bg-[#1B1B19] dark:border-[#2A2A27]">
          {/* Compact 1-Line Header */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1 flex items-center gap-2">
              {thumbnailSrc ? (
                <img
                  src={thumbnailSrc}
                  alt="Source thumbnail"
                  className="w-6 h-6 rounded-[4px] object-cover border border-[#E2E0D8] dark:border-[#2E2E2B] shrink-0"
                />
              ) : iconFallback ? (
                <div className="w-6 h-6 rounded-[4px] flex items-center justify-center border bg-[#F5F4F0] border-[#E2E0D8] text-[#5E5D59] dark:bg-[#161615] dark:border-[#2E2E2B] shrink-0">
                  {iconFallback}
                </div>
              ) : null}

              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  {filename !== undefined ? filename || 'Untitled' : readOnlyFilename}
                </p>
                <div className="flex items-center gap-1 text-[10px] font-mono truncate text-[#5E5D59] dark:text-[#9D9B95]">
                  {metaText}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {headerAction}
              {onCopy && (
                <button
                  type="button"
                  onClick={onCopy}
                  disabled={copyDisabled}
                  aria-label="Copy image"
                  className="inline-flex h-7 items-center gap-1 px-2 rounded-[4px] border border-[#E2E0D8] bg-[#FFFFFF] text-[11px] font-medium text-[#171717] disabled:opacity-40 dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                >
                  <Copy className="w-3 h-3 text-[#5E5D59]" />
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
              {showShare && (
                <button
                  type="button"
                  onClick={onShare}
                  disabled={shareDisabled}
                  aria-label="Share image"
                  className="inline-flex h-7 items-center gap-1 px-2 rounded-[4px] border border-[#E2E0D8] bg-[#FFFFFF] text-[11px] font-medium text-[#171717] disabled:opacity-40 dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                >
                  <Share2 className="w-3 h-3 text-[#5E5D59]" />
                </button>
              )}
            </div>
          </div>

          {/* Full-Height Canvas Stage */}
          <div
            ref={mobileStageRef}
            className={`relative flex-1 min-h-0 rounded-[6px] overflow-hidden bg-[#F5F4F0] dark:bg-[#161615] border border-[#E2E0D8] dark:border-[#2A2A27] ${canvasClassName}`}
            style={{
              backgroundImage: isDark
                ? 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)'
                : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
              backgroundSize: '16px 16px',
              ...(mobileStageSize
                ? ({
                    '--fwt-stage-w': `${mobileStageSize.w}px`,
                    '--fwt-stage-h': `${mobileStageSize.h}px`,
                  } as React.CSSProperties)
                : {}),
            }}
          >
            <div
              className={`absolute inset-0 flex items-center justify-center p-1 ${
                mobileStageSize
                  ? '[&_img.object-contain]:max-w-[var(--fwt-stage-w)] [&_img.object-contain]:max-h-[var(--fwt-stage-h)] [&_canvas:not([data-free-canvas])]:max-w-[var(--fwt-stage-w)] [&_canvas:not([data-free-canvas])]:max-h-[var(--fwt-stage-h)] [&_canvas:not([data-free-canvas])]:object-contain'
                  : ''
              }`}
            >
              {canvasContent}
            </div>
          </div>

          {(footerLeft || footerRightExtra) && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">{footerLeft}</div>
              <div className="flex items-center gap-1.5 shrink-0">{footerRightExtra}</div>
            </div>
          )}
        </div>

        {/* Docked Mobile Controls / Export Panel */}
        <div className="shrink-0 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] p-2.5 space-y-2 dark:border-[#2A2A27] dark:bg-[#1B1B19]">
          {mobilePanels && mobilePanels.length > 0 ? (
            <>
              <div
                className="grid gap-1 rounded-[6px] border border-[#E2E0D8] bg-[#F5F4F0] p-0.5 dark:border-[#2E2E2B] dark:bg-[#161615]"
                style={{
                  gridTemplateColumns: `repeat(${mobilePanels.length + (hideMobileExportTab ? 0 : 1)}, minmax(0, 1fr))`,
                }}
              >
                {mobilePanels.map((panel) => {
                  const active =
                    mobileDockTab === panel.id ||
                    (!mobilePanels.some((p) => p.id === mobileDockTab) &&
                      (hideMobileExportTab || mobileDockTab !== 'export') &&
                      panel.id === mobilePanels[0].id);
                  return (
                    <button
                      key={panel.id}
                      type="button"
                      onClick={() => setMobileDockTab(panel.id)}
                      className={`py-1.5 px-1 rounded-[4px] text-[11px] font-semibold truncate transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#171717] border border-[#E2E0D8] dark:bg-[#242421] dark:text-[#F5F4F0] dark:border-[#3A3A36]'
                          : 'text-[#5E5D59] dark:text-[#9D9B95]'
                      }`}
                    >
                      {panel.label}
                    </button>
                  );
                })}
                {!hideMobileExportTab && (
                  <button
                    type="button"
                    onClick={() => setMobileDockTab('export')}
                    className={`py-1.5 px-1 rounded-[4px] text-[11px] font-semibold truncate transition-colors ${
                      mobileDockTab === 'export'
                        ? 'bg-[#FFFFFF] text-[#171717] border border-[#E2E0D8] dark:bg-[#242421] dark:text-[#F5F4F0] dark:border-[#3A3A36]'
                        : 'text-[#5E5D59] dark:text-[#9D9B95]'
                    }`}
                  >
                    Export
                  </button>
                )}
              </div>

              <div className="pt-0.5 space-y-1.5">
                {!hideMobileExportTab && mobileDockTab === 'export' ? (
                  <div className="space-y-2.5">
                    {onFilenameChange && (
                      <input
                        type="text"
                        value={filename ?? ''}
                        onChange={(e) => onFilenameChange(e.target.value)}
                        aria-label="Output filename"
                        placeholder="Filename"
                        className="w-full px-2.5 py-1.5 rounded-[6px] text-xs font-medium border border-[#E2E0D8] bg-[#FFFFFF] text-[#171717] dark:bg-[#161615] dark:border-[#2E2E2B] dark:text-[#F5F4F0]"
                      />
                    )}
                    {rightSummaryCard && (
                      <div className="p-2.5 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] dark:border-[#2E2E2B] dark:bg-[#161615]">
                        {rightSummaryCard}
                      </div>
                    )}
                    <div className="space-y-1.5">{rightActions}</div>
                  </div>
                ) : (
                  (mobilePanels.find((p) => p.id === mobileDockTab) || mobilePanels[0]).content
                )}
              </div>
            </>
          ) : hideMobileExportTab ? (
            <div className="space-y-2.5">
              {rightControls}
              {onFilenameChange && (
                <input
                  type="text"
                  value={filename ?? ''}
                  onChange={(e) => onFilenameChange(e.target.value)}
                  aria-label="Output filename"
                  placeholder="Output filename"
                  className="w-full px-2.5 py-1.5 rounded-[6px] text-xs font-medium border border-[#E2E0D8] bg-[#FFFFFF] text-[#171717] dark:bg-[#161615] dark:border-[#2E2E2B] dark:text-[#F5F4F0]"
                />
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-[6px] border border-[#E2E0D8] bg-[#F5F4F0] p-0.5 dark:border-[#2E2E2B] dark:bg-[#161615]">
                <button
                  type="button"
                  onClick={() => setMobileDockTab('controls')}
                  className={`py-1.5 rounded-[4px] text-xs font-semibold transition-colors ${
                    mobileDockTab !== 'export'
                      ? 'bg-[#FFFFFF] text-[#171717] border border-[#E2E0D8] dark:bg-[#242421] dark:text-[#F5F4F0] dark:border-[#3A3A36]'
                      : 'text-[#5E5D59] dark:text-[#9D9B95]'
                  }`}
                >
                  Edit Controls
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDockTab('export')}
                  className={`py-1.5 rounded-[4px] text-xs font-semibold transition-colors ${
                    mobileDockTab === 'export'
                      ? 'bg-[#FFFFFF] text-[#171717] border border-[#E2E0D8] dark:bg-[#242421] dark:text-[#F5F4F0] dark:border-[#3A3A36]'
                      : 'text-[#5E5D59] dark:text-[#9D9B95]'
                  }`}
                >
                  Summary &amp; Export
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-0.5 space-y-2.5">
                {mobileDockTab !== 'export' ? (
                  rightControls
                ) : (
                  <div className="space-y-2.5">
                    {onFilenameChange && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={filename ?? ''}
                          onChange={(e) => onFilenameChange(e.target.value)}
                          aria-label="Output filename"
                          placeholder="Filename"
                          className="w-full px-2.5 py-1.5 rounded-[6px] text-xs font-medium border border-[#E2E0D8] bg-[#FFFFFF] text-[#171717] dark:bg-[#161615] dark:border-[#2E2E2B] dark:text-[#F5F4F0]"
                        />
                      </div>
                    )}
                    {rightSummaryCard && (
                      <div className="p-2.5 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] dark:border-[#2E2E2B] dark:bg-[#161615]">
                        {rightSummaryCard}
                      </div>
                    )}
                    <div className="space-y-1.5">{rightActions}</div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      ) : (
      /* =========================================================
          DESKTOP 2-COLUMN WORKBENCH (lg: UNCHANGED)
      ========================================================= */
      <div className="hidden lg:grid lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Fixed-Height lg:h-[550px] Canvas Card */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col">
          <div
            className="border rounded-[6px] p-3.5 flex flex-col justify-between space-y-2 lg:h-[510px] xl:h-[545px] transition-colors relative overflow-hidden bg-[#FAF9F6] border-[#E2E0D8] dark:bg-[#1B1B19] dark:border-[#2A2A27]"
          >
            {/* Left Card Header Row */}
            <div className="flex items-center justify-between gap-3 px-0.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className="w-7 h-7 rounded-[6px] overflow-hidden shrink-0 flex items-center justify-center border bg-[#F5F4F0] border-[#E2E0D8] text-[#5E5D59] dark:bg-[#161615] dark:border-[#2E2E2B] dark:text-[#9D9B95]"
                >
                  {thumbnailSrc ? (
                    <img
                      src={thumbnailSrc}
                      alt="Source thumbnail"
                      className="w-full h-full object-cover select-none"
                    />
                  ) : (
                    iconFallback
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {onFilenameChange ? (
                    <div className="flex items-center gap-1 max-w-xs sm:max-w-sm">
                      <input
                        type="text"
                        value={filename ?? ''}
                        onChange={(e) => onFilenameChange(e.target.value)}
                        aria-label="Output picture filename"
                        placeholder="Image name"
                        className={`w-full min-w-0 px-1.5 py-0.5 rounded-md text-xs font-semibold border transition-colors focus:outline-none ${
                          isDark
                            ? 'bg-transparent border-transparent hover:border-zinc-700 focus:border-red-500 focus:bg-zinc-950 text-zinc-100'
                            : 'bg-transparent border-transparent hover:border-zinc-300 focus:border-red-500 focus:bg-zinc-50 text-zinc-900'
                        }`}
                      />
                      <Pencil className="w-3 h-3 text-zinc-400 shrink-0 pointer-events-none" />
                    </div>
                  ) : (
                    <div
                      className={`px-1.5 py-0.5 text-xs font-semibold truncate max-w-xs sm:max-w-sm ${
                        isDark ? 'text-zinc-100' : 'text-zinc-900'
                      }`}
                    >
                      {readOnlyFilename}
                    </div>
                  )}

                  <div
                    className={`flex items-center gap-1 px-1.5 text-[11px] font-mono truncate ${
                      isDark ? 'text-zinc-400' : 'text-zinc-500'
                    }`}
                  >
                    {metaText}
                  </div>
                </div>
              </div>

              {headerAction && <div className="shrink-0">{headerAction}</div>}
            </div>

            {/* Locked Dot-Grid Preview Canvas Area (lg:h-[395px] xl:h-[425px]) */}
            <div
              ref={desktopStageRef}
              className={`relative rounded-[6px] overflow-hidden bg-[#F5F4F0] dark:bg-[#161615] lg:h-[395px] xl:h-[425px] shrink-0 flex items-center justify-center border border-[#E2E0D8] dark:border-[#2A2A27] ${
                desktopStageSize
                  ? '[&_img.object-contain]:max-w-[var(--fwt-stage-w)] [&_img.object-contain]:max-h-[var(--fwt-stage-h)] [&_canvas:not([data-free-canvas])]:max-w-[var(--fwt-stage-w)] [&_canvas:not([data-free-canvas])]:max-h-[var(--fwt-stage-h)] [&_canvas:not([data-free-canvas])]:object-contain'
                  : ''
              } ${canvasClassName}`}
              style={{
                backgroundImage: isDark
                  ? 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)'
                  : 'radial-gradient(circle, rgba(0,0,0,0.07) 1px, transparent 1px)',
                backgroundSize: '16px 16px',
                ...(desktopStageSize
                  ? ({
                      '--fwt-stage-w': `${desktopStageSize.w}px`,
                      '--fwt-stage-h': `${desktopStageSize.h}px`,
                    } as React.CSSProperties)
                  : {}),
              }}
            >
              {canvasContent}
            </div>

            {/* Compact Footer Action Row */}
            <div className="flex flex-wrap items-center justify-between text-xs text-zinc-500 px-0.5 pt-0.5 gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">{footerLeft}</div>

              <div className="flex items-center gap-1.5 shrink-0">
                {footerRightExtra}
                {onCopy && (
                  <button
                    type="button"
                    onClick={onCopy}
                    disabled={copyDisabled}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#171717] hover:border-[#171717] text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                  >
                    <Copy className="w-3 h-3 text-[#5E5D59]" />
                    <span>{isCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                )}

                {showShare && (
                  <button
                    type="button"
                    onClick={onShare}
                    disabled={shareDisabled}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#171717] hover:border-[#171717] text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                  >
                    <Share2 className="w-3 h-3 text-[#5E5D59]" />
                    <span>Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Fixed-Height Toolbar & Actions */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-2.5 lg:h-[510px] xl:h-[545px]">
          {rightSummaryCard && (
            <div className="p-3 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] space-y-2 transition-colors shrink-0 dark:border-[#2A2A27] dark:bg-[#1B1B19]">
              {rightSummaryCard}
            </div>
          )}

          <div className="p-3.5 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] flex-1 flex flex-col justify-between gap-2 min-h-0 transition-colors dark:border-[#2A2A27] dark:bg-[#1B1B19]">
            <div className="space-y-2.5 overflow-y-auto no-scrollbar pr-0.5">
              {rightControls}
            </div>

            <div className="pt-1.5 space-y-1.5 shrink-0">{rightActions}</div>
          </div>
        </div>
      </div>
      )}
    </>
  );
};
