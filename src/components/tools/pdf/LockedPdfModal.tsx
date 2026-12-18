'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Lock, Unlock, Eye, EyeOff, Trash2, Loader2, X, AlertCircle } from 'lucide-react';
import { formatBytes } from '../../../utils/memory';

interface LockedPdfModalProps {
  isOpen: boolean;
  fileName: string;
  fileSize?: number;
  queuePosition?: number;
  totalLocked?: number;
  isDark?: boolean;
  isUnlocking?: boolean;
  errorMessage?: string | null;
  description?: string;
  onUnlock: (password: string) => void;
  onRemove: () => void;
  onRemoveAll?: () => void;
  onClose?: () => void;
}

export const LockedPdfModal: React.FC<LockedPdfModalProps> = ({
  isOpen,
  fileName,
  fileSize,
  queuePosition = 1,
  totalLocked = 1,
  isDark = false,
  isUnlocking = false,
  errorMessage,
  description = 'Yeh PDF password-protected hai. Aage proceed karne ke liye password daal kar unlock karein ya is file ko queue se remove karein.',
  onUnlock,
  onRemove,
  onRemoveAll,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPassword(false);
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen, fileName]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || isUnlocking) return;
    onUnlock(password);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={() => {
          if (!isUnlocking && onClose) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="locked-pdf-modal-title"
        className={`relative z-10 w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${
          isDark
            ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
            : 'bg-white border-zinc-200 text-zinc-900'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 id="locked-pdf-modal-title" className="text-sm sm:text-base font-bold">
                  Password-Protected PDF
                </h3>
                {totalLocked > 1 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-500 shrink-0">
                    {queuePosition} of {totalLocked}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5" title={fileName}>
                {fileName}
                {fileSize ? ` · ${formatBytes(fileSize)}` : ''}
              </p>
            </div>
          </div>

          {onClose && !isUnlocking && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {description}
        </p>

        {errorMessage && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <input
              ref={inputRef}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PDF password..."
              disabled={isUnlocking}
              autoComplete="off"
              className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl text-xs sm:text-sm border focus:outline-none focus:ring-2 focus:ring-red-500/60 ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-500'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="submit"
              disabled={!password || isUnlocking}
              className="flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUnlocking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Unlocking PDF...</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Unlock PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isUnlocking}
              onClick={onRemove}
              className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'border-zinc-700 bg-zinc-800 text-rose-400 hover:bg-zinc-750'
                  : 'border-zinc-200 bg-zinc-50 text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>

          {totalLocked > 1 && onRemoveAll && (
            <div className="text-center pt-0.5">
              <button
                type="button"
                disabled={isUnlocking}
                onClick={onRemoveAll}
                className="text-[11px] font-medium text-zinc-500 hover:text-rose-500 underline-offset-2 hover:underline cursor-pointer"
              >
                Remove all {totalLocked} locked PDFs
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
