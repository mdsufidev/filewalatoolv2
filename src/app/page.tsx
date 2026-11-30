'use client';

import React from 'react';
import { useLanguage } from '@/core/languageContext';

export default function Home() {
  const { t } = useLanguage();

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8 text-center">
      <div className="flex items-center gap-1.5 text-3xl font-black mb-4">
        <span className="font-brand-filewala tracking-tight text-[#e11d2a]">FileWala</span>
        <span className="font-brand-tool tracking-wide text-zinc-900 dark:text-white">TOOL</span>
      </div>
      <h1 className="text-xl md:text-2xl font-bold text-zinc-800 dark:text-zinc-200 mb-2">
        {t('app.tagline')}
      </h1>
      <p className="text-zinc-500 text-sm max-w-md">
        Next.js 15 Foundation is active! Proceeding to Phase 2 (Global UI & Navigation).
      </p>
    </main>
  );
}
