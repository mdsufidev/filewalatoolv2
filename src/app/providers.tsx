'use client';

import React from 'react';
import { ThemeProvider } from '@/core/themeContext';
import { LanguageProvider } from '@/core/languageContext';
import { ToastProvider } from '@/core/toastContext';
import { FileTransferProvider } from '@/core/fileTransferContext';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <FileTransferProvider>
            {children}
          </FileTransferProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
