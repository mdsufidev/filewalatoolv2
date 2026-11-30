'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  ChevronDown,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Zap,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../../core/themeContext';
import { useLanguage } from '../../../core/languageContext';
import { GOV_TOOLS_CONTENT, GovToolContentData } from '../../../core/govToolsContent';

interface GovToolGuideSectionProps {
  toolId: string;
}

export const GovToolGuideSection: React.FC<GovToolGuideSectionProps> = ({ toolId }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { language } = useLanguage();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  const data: GovToolContentData | undefined = GOV_TOOLS_CONTENT[toolId];
  if (!data) return null;

  return (
    <section className="w-full max-w-7xl mx-auto space-y-8 select-none pt-8 mt-6 border-t border-zinc-200 dark:border-zinc-800">
      {/* ========================================================= */}
      {/* 1. COMPACT OVERVIEW & STEPS */}
      {/* ========================================================= */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            <span>How to Use {data.toolName} in 4 Simple Steps</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {data.whatItDoes}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {data.steps.map((step, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex flex-col items-start space-y-2 select-none"
            >
              <div className="w-6 h-6 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                0{idx + 1}
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {step.title}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. VERIFIED OFFICIAL REQUIREMENTS & TECHNICAL SPECS (Collapsible) */}
      {/* ========================================================= */}
      <details className="group rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 overflow-hidden transition-all duration-200">
        <summary className="flex items-center justify-between p-4 sm:p-5 cursor-pointer list-none hover:bg-zinc-100/60 dark:hover:bg-zinc-850/60 transition-colors select-none [&::-webkit-details-marker]:hidden">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                <span>Official Portal Guidelines &amp; Dimension Specifications</span>
              </h3>
              <p className="text-xs text-zinc-500 font-mono mt-0.5">
                Verified 2026 Guidelines ({data.officialMatrix.length} Portal{data.officialMatrix.length > 1 ? 's' : ''}) • Click to expand full matrix
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0">
            <span className="hidden sm:inline group-open:hidden">View Specifications</span>
            <span className="hidden sm:group-open:inline">Hide Specifications</span>
            <ChevronDown className="w-4 h-4 transition-transform duration-200 group-open:rotate-180" />
          </div>
        </summary>

        <div className="p-4 sm:p-6 pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-6">
          {data.recommendationNotice && (
            <div className="flex items-start gap-2.5 pl-3 border-l-2 border-blue-500/80 py-1 text-xs text-zinc-700 dark:text-zinc-300">
              <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{data.recommendationNotice}</p>
            </div>
          )}

          {/* Applicable Portals Badges */}
          <div className="flex flex-wrap gap-2">
            {data.targetAudience.map((audience, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              >
                <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>{audience}</span>
              </span>
            ))}
          </div>

          {/* Matrix Grid */}
          <div className={`grid grid-cols-1 ${data.officialMatrix.length > 1 ? 'lg:grid-cols-2' : ''} gap-4`}>
            {data.officialMatrix.map((matrix, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border space-y-3 transition-colors duration-150 ${
                  isDark
                    ? 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                    : 'bg-white border-zinc-200 hover:border-zinc-300 shadow-xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                      {matrix.portalName}
                    </h4>
                    <div className="text-[11px] text-zinc-500 font-mono">
                      {matrix.applicableForms}
                    </div>
                  </div>

                  <a
                    href={matrix.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open official portal for ${matrix.portalName}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 text-blue-600 dark:text-blue-400 hover:text-blue-700 transition-colors select-none"
                  >
                    <span>Official Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                  <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200/60 dark:border-zinc-800/60">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Dimensions</span>
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">{matrix.dimensions}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200/60 dark:border-zinc-800/60">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">File Size</span>
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">{matrix.fileSizeRange}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200/60 dark:border-zinc-800/60">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Format</span>
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">{matrix.format}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200/60 dark:border-zinc-800/60">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">Resolution</span>
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 block">{matrix.dpi}</span>
                  </div>
                </div>

                <div className="text-[11px] text-zinc-500 pt-1 flex items-start gap-1.5">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">Official Rule:</span>
                  <span>{matrix.specialRules}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Rejection Traps & Fixes */}
          <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
              Common Form Rejection Traps &amp; How We Prevent Them
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {data.commonMistakes.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 text-xs space-y-1.5"
                >
                  <h5 className="font-semibold text-zinc-900 dark:text-zinc-100">{item.title}</h5>
                  <p className="text-zinc-500 dark:text-zinc-400 text-[11px]"><strong className="text-rose-500">Trap: </strong>{item.mistake}</p>
                  <p className="text-emerald-700 dark:text-emerald-400 text-[11px]"><strong className="text-emerald-600">Fix: </strong>{item.fix}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </details>

      {/* ========================================================= */}
      {/* 3. CLEAN COMPACT FAQS (100% Preserved for Google FAQ Schema) */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-zinc-500" />
          <span>Frequently Asked Questions</span>
        </h2>

        <div className="space-y-2">
          {data.faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <details
                key={idx}
                open={isOpen}
                onToggle={(e) => {
                  const isNowOpen = e.currentTarget.open;
                  if (isNowOpen) {
                    setOpenFaqIndex(idx);
                  } else if (openFaqIndex === idx) {
                    setOpenFaqIndex(null);
                  }
                }}
                className={`group rounded-xl border transition-colors ${
                  isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
              >
                <summary className="w-full p-3.5 text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-4 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-850/50 transition-colors list-none [&::-webkit-details-marker]:hidden select-none">
                  <span className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>{faq.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-zinc-900 dark:text-white' : ''
                    }`}
                  />
                </summary>
                <div
                  className={`px-3.5 pb-3.5 text-xs leading-relaxed border-t ${
                    isDark ? 'text-zinc-400 border-zinc-800' : 'text-zinc-600 border-zinc-100'
                  }`}
                >
                  {faq.answer}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
};
