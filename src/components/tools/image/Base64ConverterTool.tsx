'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Copy, Check, FileCode } from 'lucide-react';
import { ImageToolGuideSection } from './ImageToolGuideSection';
import { ImageDropzoneShell } from '../common/ImageDropzoneShell';
import { ImageWorkbenchFrame } from '../common/ImageWorkbenchFrame';
import { WorkbenchHeader } from '../common/WorkbenchHeader';
import { MobileStickyBar } from '../common/MobileStickyBar';
import { formatBytes } from '../../../utils/memory';
import { useTheme } from '../../../core/themeContext';

export const Base64ConverterTool: React.FC<{
  onNotify: (title: string, desc?: string, type?: 'success' | 'error' | 'info') => void;
  initialFile?: File | null;
}> = ({ onNotify, initialFile }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [file, setFile] = useState<File | null>(null);
  const [base64String, setBase64String] = useState<string>('');
  const [format, setFormat] = useState<'raw' | 'data-uri' | 'html' | 'css' | 'markdown'>('data-uri');
  const [copied, setCopied] = useState<boolean>(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialRef = useRef<File | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  const handleFile = useCallback((f: File) => {
    setFile(f);
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setBase64String(result);
      onNotify('Base64 Encoded!', `Processed ${f.name}`, 'success');
    };
    reader.readAsDataURL(f);
  }, [onNotify]);

  useEffect(() => {
    if (initialFile && initialFile !== loadedInitialRef.current) {
      loadedInitialRef.current = initialFile;
      handleFile(initialFile);
    }
  }, [initialFile, handleFile]);

  const getFormattedOutput = useCallback(() => {
    if (!base64String) return '';
    const rawData = base64String.split(',')[1] || '';

    switch (format) {
      case 'raw':
        return rawData;
      case 'data-uri':
        return base64String;
      case 'html':
        return `<img src="${base64String}" alt="${file?.name || 'image'}" />`;
      case 'css':
        return `background-image: url("${base64String}");`;
      case 'markdown':
        return `![${file?.name || 'image'}](${base64String})`;
    }
  }, [base64String, format, file?.name]);

  const handleCopy = useCallback(() => {
    const text = getFormattedOutput();
    if (!text) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopied(true);
          if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
          copyTimeoutRef.current = setTimeout(() => setCopied(false), 2000);
          onNotify('Copied to Clipboard!', `${format.toUpperCase()} snippet copied.`, 'success');
        })
        .catch((err) => {
          onNotify('Copy Failed', err?.message || 'Clipboard access blocked by browser.', 'error');
        });
    } else {
      onNotify('Copy Failed', 'Clipboard API not supported in this browser.', 'error');
    }
  }, [getFormattedOutput, format, onNotify]);

  const handleReset = useCallback(() => {
    setFile(null);
    setBase64String('');
  }, []);

  // Global Keyboard Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'n' || e.key === 'N' || e.key === 'Escape') {
        if (file) {
          e.preventDefault();
          handleReset();
          onNotify('Reset', 'Cleared workspace.', 'info');
          return;
        }
      }

      if (e.key === 'c' || e.key === 'C' || e.key === 'Enter') {
        if (base64String) {
          e.preventDefault();
          handleCopy();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, base64String, handleCopy, handleReset, onNotify]);

  const outputText = getFormattedOutput();
  const base64Length = outputText.length;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2 sm:space-y-2.5 animate-in fade-in duration-200 select-none pb-20 lg:pb-0">
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
      />

      {!file ? (
        <ImageDropzoneShell
          title="Image to Base64 Converter"
          srSubtitle="Convert image files into Base64 strings, Data URIs, HTML tags, or CSS embed snippets with zero server upload."
          ariaLabel="Drop image or click to browse"
          accept="image/*"
          isDark={isDark}
          onFilesSelected={(files) => {
            if (files[0]) handleFile(files[0]);
          }}
        />
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          <WorkbenchHeader
            title="Image to Base64"
            onReset={handleReset}
            onReplace={() => replaceInputRef.current?.click()}
          />

          <ImageWorkbenchFrame
            isDark={isDark}
            readOnlyFilename={file.name}
            metaText={`${formatBytes(file.size)} · ~${formatBytes(base64Length)} payload`}
            thumbnailSrc={base64String || null}
            iconFallback={<FileCode className="w-3.5 h-3.5" />}
            headerAction={
              <span className="text-[11px] font-mono font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 shrink-0">
                {formatBytes(file.size)}
              </span>
            }
            canvasContent={
              base64String ? (
                <img
                  src={base64String}
                  alt={file.name}
                  className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                />
              ) : null
            }
            footerLeft={
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                {formatBytes(base64Length)} Base64 payload ({format})
              </span>
            }
            rightSummaryCard={
              <div
                className={`p-3 rounded-2xl border shrink-0 transition-colors ${
                  isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
              >
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Source</span>
                    <span className={`font-mono font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                      {formatBytes(file.size)}
                    </span>
                  </div>
                  <div>
                    <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Format</span>
                    <span className="font-mono font-semibold uppercase text-blue-500">{format}</span>
                  </div>
                  <div>
                    <span className={`block text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Payload</span>
                    <span className="font-mono font-bold text-emerald-500">{formatBytes(base64Length)}</span>
                  </div>
                </div>
              </div>
            }
            rightControls={
              <div className="space-y-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Output Format
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">~{formatBytes(base64Length)}</span>
                </div>

                {/* Format Selector Pills */}
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'data-uri', label: 'Data URI' },
                    { id: 'html', label: 'HTML <img>' },
                    { id: 'css', label: 'CSS url()' },
                    { id: 'markdown', label: 'Markdown' },
                    { id: 'raw', label: 'Raw Base64' },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setFormat(fmt.id as any)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center truncate ${
                        format === fmt.id
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>

                {/* Text Area */}
                <div className="relative pt-1">
                  <textarea
                    readOnly
                    rows={7}
                    value={outputText}
                    className="w-full h-[180px] p-2.5 font-mono text-[11px] bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-750 text-zinc-900 dark:text-zinc-100 rounded-xl focus:outline-none select-all leading-relaxed resize-none"
                  />
                </div>
              </div>
            }
            rightActions={
              <button
                type="button"
                onClick={handleCopy}
                disabled={!outputText}
                className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                {copied ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Copy className="w-4 h-4 stroke-[2.5]" />}
                <span>{copied ? 'Copied to Clipboard!' : 'Copy Snippet Code'}</span>
              </button>
            }
          />

          <MobileStickyBar
            onDownload={handleCopy}
            disabled={!outputText}
            statsLabel={formatBytes(base64Length)}
            statsSubLabel={format}
            downloadLabel={copied ? 'Copied!' : 'Copy Code'}
          />
        </div>
      )}
      <div className="pt-2">
        <ImageToolGuideSection toolId="image-to-base64" />
      </div>
    </div>
  );
};

