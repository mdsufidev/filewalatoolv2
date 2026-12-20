'use client';

import React, { useState, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { AppErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { useToast } from '@/core/toastContext';
import { useFileTransfer } from '@/core/fileTransferContext';
import { ALL_TOOLS } from '@/core/toolsData';
import type { OptimizerToolId } from '@/components/tools/ImageToolsWrapper';
import type { PdfToolId } from '@/components/tools/PdfTools';
import type { ConverterToolId } from '@/components/tools/FormatConverterSuite';
import type { GovDocumentToolId } from '@/components/tools/DocumentTools';

// Dynamically import heavy tool suites with ssr: false to prevent Node.js DOM / Web Worker execution
const ImageToolsWrapper = dynamic(
  () => import('@/components/tools/ImageToolsWrapper').then((m) => m.ImageToolsWrapper),
  {
    ssr: false,
    loading: () => <ToolLoadingFallback name="Image Tool Suite" />,
  }
);

const PdfTools = dynamic(
  () => import('@/components/tools/PdfTools').then((m) => m.PdfTools),
  {
    ssr: false,
    loading: () => <ToolLoadingFallback name="PDF Processing Suite" />,
  }
);

const FormatConverterSuite = dynamic(
  () => import('@/components/tools/FormatConverterSuite').then((m) => m.FormatConverterSuite),
  {
    ssr: false,
    loading: () => <ToolLoadingFallback name="Format Converter Suite" />,
  }
);

const DocumentTools = dynamic(
  () => import('@/components/tools/DocumentTools').then((m) => m.DocumentTools),
  {
    ssr: false,
    loading: () => <ToolLoadingFallback name="Gov Document Resizer" />,
  }
);

function ToolLoadingFallback({ name }: { name: string }) {
  return (
    <div
      aria-label={`Loading ${name}`}
      className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-3.5 select-none animate-pulse"
    >
      {/* Title Skeleton */}
      <div className="text-center max-w-xl mx-auto pt-1 flex flex-col items-center gap-2">
        <div className="h-7 sm:h-8 w-56 rounded-lg bg-[#E2E0D8]/80 dark:bg-[#2A2A27]" />
        <div className="h-4 w-80 max-w-full rounded-md bg-[#E2E0D8]/50 dark:bg-[#2A2A27]/60" />
      </div>

      {/* Exact Dropzone Size Skeleton (Zero Layout Shift) */}
      <div className="w-full max-w-4xl mx-auto">
        <div className="rounded-xl p-2.5 sm:p-3 bg-[#16A34A]/20 dark:bg-[#15803D]/25">
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#16A34A]/35 h-[300px] sm:h-[340px] lg:h-[365px] p-5 gap-3.5">
            <div className="h-11 sm:h-12 w-56 rounded-lg bg-[#FACC15]/45 dark:bg-[#FACC15]/30" />
            <div className="h-3.5 w-64 max-w-full rounded bg-[#16A34A]/25 dark:bg-white/10" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface ToolWorkspaceProps {
  section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools';
  subToolId: string;
  initialFiles?: File[] | null;
  defaultTargetKb?: number;
  customTitle?: string;
  canonicalPath?: string;
  onNotify?: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
}

export function ToolWorkspace({
  section,
  subToolId,
  initialFiles = null,
  defaultTargetKb,
  customTitle,
  canonicalPath,
  onNotify,
}: ToolWorkspaceProps) {
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(initialFiles);
  const [isMounted, setIsMounted] = useState(false);
  const { onNotify: contextNotify } = useToast();
  const { consumePendingFiles, getActiveWorkingImage, setActiveWorkingImage } = useFileTransfer();
  const baseNotify = onNotify || contextNotify;
  const notify = useCallback(
    (title: string, desc?: string, type: 'success' | 'error' | 'info' = 'info') => {
      // Suppress redundant info/success toasts inside active tools; surface genuine errors only
      if (type !== 'error') return;
      baseNotify(title, desc, type);
    },
    [baseNotify]
  );
  const matchedTool = ALL_TOOLS.find((t) => t.subToolId === subToolId || t.id === subToolId);

  useEffect(() => {
    setIsMounted(true);
    if (!initialFiles) {
      const transferred = consumePendingFiles();
      if (transferred && transferred.length > 0) {
        setPendingFiles(transferred);
      } else if (section === 'convert') {
        // Carry active converter image only when switching directly between format converters
        const activeImage = getActiveWorkingImage();
        if (activeImage && activeImage.length > 0) {
          setPendingFiles(activeImage);
        }
      } else {
        // Visiting non-converter tools directly should start with a fresh empty dropzone
        setActiveWorkingImage(null);
      }
    }
  }, [consumePendingFiles, getActiveWorkingImage, setActiveWorkingImage, initialFiles, section]);

  const handleClearFiles = useCallback(() => {
    setPendingFiles(null);
  }, []);

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5">
      <Breadcrumbs
        section={section}
        subToolId={subToolId}
        customTitle={customTitle}
        canonicalPath={canonicalPath}
      />
      {!isMounted && (
        <h1 className="sr-only">
          {customTitle || matchedTool?.name || subToolId.replace(/-/g, ' ')}
        </h1>
      )}
      <AppErrorBoundary fallbackTitle="Tool Engine Error">
        {section === 'image-tools' && (
          <ImageToolsWrapper
            initialTool={subToolId as OptimizerToolId}
            initialFiles={pendingFiles}
            defaultTargetKb={defaultTargetKb}
            customTitle={customTitle}
            onClearPendingFiles={handleClearFiles}
            onNotify={notify}
          />
        )}

        {section === 'pdf-tools' && (
          <PdfTools
            initialTab={subToolId as PdfToolId}
            initialFiles={pendingFiles}
            onClearPendingFiles={handleClearFiles}
            onNotify={notify}
          />
        )}

        {section === 'convert' && (
          <FormatConverterSuite
            initialToolId={subToolId as ConverterToolId}
            initialFiles={pendingFiles}
            onClearPendingFiles={handleClearFiles}
            onNotify={notify}
          />
        )}

        {section === 'document-tools' && (
          <DocumentTools
            initialTab={subToolId as GovDocumentToolId}
            initialFiles={pendingFiles}
            defaultTargetKb={defaultTargetKb}
            customTitle={customTitle}
            onClearPendingFiles={handleClearFiles}
            onNotify={notify}
          />
        )}
      </AppErrorBoundary>
    </div>
  );
}
