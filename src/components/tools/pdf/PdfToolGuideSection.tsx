'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Zap,
  HelpCircle,
  ChevronDown,
  Lightbulb,
  CheckCircle2,
  Cpu,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useTheme } from '../../../core/themeContext';
import { useLanguage } from '../../../core/languageContext';
import { PDF_TOOLS_CONTENT, PdfToolContentData } from '../../../core/pdfToolsContent';

export interface GuideStep {
  step: number;
  title: string;
  description: string;
  icon?: React.ReactNode;
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface GuideTip {
  title: string;
  description: string;
}

export interface PdfToolGuideSectionProps {
  toolId?: string;
  toolName?: string;
  tagline?: string;
  steps?: GuideStep[];
  tips?: GuideTip[];
  faqs?: GuideFaq[];
  privacyNotes?: string[];
}

export const PdfToolGuideSection: React.FC<PdfToolGuideSectionProps> = ({
  toolId,
  toolName: customToolName,
  tagline: customTagline,
  steps: customSteps,
  tips: customTips = [],
  faqs: customFaqs,
  privacyNotes: customPrivacyNotes,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  // Resolve content from centralized PDF_TOOLS_CONTENT
  const contentData: PdfToolContentData | undefined = toolId ? PDF_TOOLS_CONTENT[toolId] : undefined;

  const toolName = contentData?.toolName || customToolName || 'PDF Utility';
  const steps: GuideStep[] = contentData
    ? contentData.steps.map((s) => ({ step: s.step, title: s.title, description: s.desc }))
    : customSteps || [];
  const tips: GuideTip[] = contentData
    ? contentData.proTips.map((t) => ({ title: t.title, description: t.desc }))
    : customTips;
  const faqs: GuideFaq[] = contentData ? contentData.faqs : customFaqs || [];

  return (
    <div className="w-full max-w-7xl mx-auto mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-8 animate-in fade-in duration-300 select-none">
      {/* ========================================================= */}
      {/* 1. COMPACT OVERVIEW & STEPS */}
      {/* ========================================================= */}
      {steps.length > 0 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>How to Use {toolName} in 3 Simple Steps</span>
            </h2>
            {contentData?.whatItDoes && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {contentData.whatItDoes}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {steps.map((s, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex flex-col items-start space-y-2 select-none"
              >
                <div className="w-6 h-6 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  0{s.step}
                </div>
                <h3 className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {s.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                  {s.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. TECHNICAL SPECIFICATIONS & PRO TIPS (Collapsible) */}
      {/* ========================================================= */}
      {contentData && (
        <details className="group rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 overflow-hidden transition-all duration-200">
          <summary className="flex items-center justify-between p-4 sm:p-5 cursor-pointer list-none hover:bg-zinc-100/60 dark:hover:bg-zinc-850/60 transition-colors select-none [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs">
                <Cpu className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                  <span>Technical PDF Architecture, Standards &amp; Pro Tips</span>
                </h3>
                <p className="text-xs text-zinc-500 font-mono mt-0.5">
                  Library: {contentData.technicalSpecs.library} • Click to expand technical details
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0">
              <span className="hidden sm:inline group-open:hidden">View Details</span>
              <span className="hidden sm:group-open:inline">Hide Details</span>
              <ChevronDown className="w-4 h-4 transition-transform duration-200 group-open:rotate-180" />
            </div>
          </summary>

          <div className="p-4 sm:p-6 pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-6">
            {/* Tech Specs Table */}
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono text-[11px] uppercase tracking-wider text-zinc-500 border-zinc-200 dark:border-zinc-800">
                    <th className="py-2 px-3 font-semibold">Parameter</th>
                    <th className="py-2 px-3 font-semibold">Implementation Specification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60 text-zinc-700 dark:text-zinc-300">
                  <tr>
                    <td className="py-2 px-3 font-mono font-medium text-zinc-500">Processing Library</td>
                    <td className="py-2 px-3 font-medium">{contentData.technicalSpecs.library}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-mono font-medium text-zinc-500">Standards</td>
                    <td className="py-2 px-3">{contentData.technicalSpecs.standards}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-mono font-medium text-zinc-500">Execution Mode</td>
                    <td className="py-2 px-3 flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{contentData.technicalSpecs.processingMode}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Pro Tips */}
            {tips.length > 0 && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                  <span>Practical Optimization Pro Tips</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {tips.map((tip, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 text-xs space-y-1"
                    >
                      <h5 className="font-semibold text-zinc-900 dark:text-zinc-100">{tip.title}</h5>
                      <p className="text-zinc-500 dark:text-zinc-400 text-[11px] leading-relaxed">{tip.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Common Mistakes */}
            {contentData.commonMistakes.length > 0 && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                  <span>Common Mistakes &amp; Fixes</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {contentData.commonMistakes.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 text-xs space-y-1"
                    >
                      <h5 className="font-semibold text-rose-600 dark:text-rose-400">{m.title}</h5>
                      <p className="text-zinc-500 text-[11px]"><strong className="text-zinc-700 dark:text-zinc-300">Mistake: </strong>{m.mistake}</p>
                      <p className="text-emerald-700 dark:text-emerald-400 text-[11px]"><strong className="text-emerald-600">Solution: </strong>{m.fix}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </details>
      )}

      {/* ========================================================= */}
      {/* 3. CLEAN COMPACT FAQS (100% Consistent with Schema.org) */}
      {/* ========================================================= */}
      {faqs.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-zinc-500" />
            <span>Frequently Asked Questions</span>
          </h2>

          <div className="space-y-2">
            {faqs.map((faq, idx) => {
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
      )}
    </div>
  );
};
