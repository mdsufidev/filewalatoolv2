'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';

const CONSENT_STORAGE_KEY = 'filewala_policy_consent_v1';
const LEGAL_READ_PATHS = ['/privacy', '/terms', '/disclaimer'];

export function PolicyConsentBanner() {
  const pathname = usePathname();
  const [needsConsent, setNeedsConsent] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        setNeedsConsent(true);
        return;
      }
      const parsed = JSON.parse(saved);
      if (parsed?.choice !== 'accepted') {
        setNeedsConsent(true);
      }
    } catch {
      setNeedsConsent(true);
    }
  }, []);

  const handleAccept = () => {
    try {
      window.localStorage.setItem(
        CONSENT_STORAGE_KEY,
        JSON.stringify({ choice: 'accepted', updatedAt: Date.now() })
      );
    } catch {
      // Ignore storage write errors
    }
    setNeedsConsent(false);
  };

  if (!needsConsent) return null;

  // Allow users to read Privacy/Terms pages without blocking scroll
  const isReadingLegalPage = LEGAL_READ_PATHS.some((p) => pathname?.startsWith(p));

  return (
    <>
      {!isReadingLegalPage && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-[2px]"
        />
      )}

      <aside
        role="dialog"
        aria-modal={!isReadingLegalPage}
        aria-label="Terms and Privacy Acceptance"
        className="fixed bottom-0 left-0 right-0 z-50 w-full border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-[0_-10px_40px_rgba(0,0,0,0.18)]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="mt-0.5 sm:mt-0 p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-0.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
              <p className="font-semibold text-zinc-900 dark:text-white">
                100% Client-Side Privacy &amp; Terms Required
              </p>
              <p className="leading-relaxed">
                Your files never leave your browser. We use essential storage for preferences &amp; analytics. By continuing, you accept our{' '}
                <Link
                  href="/privacy"
                  className="underline font-semibold text-zinc-900 dark:text-white hover:text-red-600 dark:hover:text-red-400"
                >
                  Privacy Policy
                </Link>{' '}
                &amp;{' '}
                <Link
                  href="/terms"
                  className="underline font-semibold text-zinc-900 dark:text-white hover:text-red-600 dark:hover:text-red-400"
                >
                  Terms &amp; Conditions
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleAccept}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white shadow-sm transition cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Accept &amp; Continue</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
