'use client';

import React, { useEffect, useRef } from 'react';

interface SafeColorInputProps {
  value: string;
  onChange: (nextColor: string) => void;
  className?: string;
  'aria-label'?: string;
}

/**
 * Throttled uncontrolled wrapper around `<input type="color">` to prevent
 * React 19 + Chromium native color-picker drags from hitting Maximum update depth.
 */
export const SafeColorInput: React.FC<SafeColorInputProps> = ({
  value,
  onChange,
  className = 'w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0',
  'aria-label': ariaLabel = 'Color picker',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const rafRef = useRef<number | null>(null);
  const latestPendingRef = useRef<string>(value);
  const lastCommittedRef = useRef<string>(value.toLowerCase());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const normalized = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
    lastCommittedRef.current = normalized.toLowerCase();
    if (inputRef.current && inputRef.current.value.toLowerCase() !== normalized.toLowerCase()) {
      inputRef.current.value = normalized;
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scheduleCommit = (next: string) => {
    latestPendingRef.current = next;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const pending = latestPendingRef.current;
      if (pending.toLowerCase() !== lastCommittedRef.current) {
        lastCommittedRef.current = pending.toLowerCase();
        onChangeRef.current(pending);
      }
    });
  };

  return (
    <input
      ref={inputRef}
      type="color"
      aria-label={ariaLabel}
      defaultValue={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
      onChange={(e) => scheduleCommit(e.target.value)}
      className={className}
    />
  );
};
