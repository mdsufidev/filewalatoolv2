'use client';

import React from 'react';
import { ThemeProvider } from '@/core/themeContext';
import { LanguageProvider } from '@/core/languageContext';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}
