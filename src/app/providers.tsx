'use client';

import React from 'react';
import { ThemeProvider } from '@/core/themeContext';
import { LanguageProvider } from '@/core/languageContext';
import { ToastProvider } from '@/core/toastContext';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          {children}
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
