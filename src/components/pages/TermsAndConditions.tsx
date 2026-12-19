'use client';

import React from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../core/languageContext';

interface TermsAndConditionsProps {
  onBackHome: () => void;
  onNavigate?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy'
  ) => void;
}

export const TermsAndConditions: React.FC<TermsAndConditionsProps> = ({
  onBackHome,
  onNavigate,
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  return (
    <main className="w-full bg-[#F5F4F0] text-[#171717] dark:bg-[#161615] dark:text-[#F5F4F0]">
      <div className="mx-auto w-[90%] max-w-6xl py-12 sm:py-16">
        <article className="w-full">
          {/* HEADER */}
          <header className="pb-14 text-center border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Terms &amp; Conditions
            </h1>
            <p className="mx-auto mt-4 max-w-4xl text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              {isHi
                ? 'FileWalaTool का उपयोग करने से पहले कृपया इन नियमों और शर्तों को पढ़ें। हमारी सभी सेवाएं 100% ब्राउज़र प्रोसेसिंग पर काम करती हैं।'
                : 'These Terms and Conditions govern your access to and use of FileWalaTool.com and its client-side image, PDF, and exam-form utilities.'}
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-[#171717] px-5 text-sm font-semibold text-[#F5F4F0] transition-colors hover:bg-[#C84B31] cursor-pointer dark:bg-[#F5F4F0] dark:text-[#171717]"
              >
                <span>Explore Tools</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href="https://naizon.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-4 text-sm font-semibold text-[#171717] transition-colors hover:border-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]"
              >
                <span>Naizon.in</span>
                <ArrowUpRight
                  className="h-4 w-4 text-[#5E5D59]"
                  aria-hidden="true"
                />
              </a>
            </div>
          </header>

          {/* SECTION 1: ACCEPTANCE & RUNTIME */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Acceptance &amp; Local Runtime
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                By using FileWalaTool, you agree to these Terms and Conditions
                and our{' '}
                <button
                  type="button"
                  onClick={() => onNavigate?.('privacy')}
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Privacy Policy
                </button>
                . These terms apply to individual applicants, students, cyber
                café operators, and institutional users alike.
              </p>
              <p>
                FileWalaTool operates within your browser&apos;s local runtime
                using HTML5 Canvas, WebAssembly, and client-side AI workers. We
                do not transmit or store your processed files on remote servers;
                processing speed and large-file capacity depend on your
                device&apos;s local CPU, GPU, and RAM.
              </p>
            </div>
          </section>

          {/* SECTION 2: OWNERSHIP & PERMITTED USE */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              User Ownership &amp; Permitted Use
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  You retain 100% ownership and copyright over every photo,
                  signature, ID, and PDF you process.
                </strong>{' '}
                FileWalaTool claims zero rights or licenses over your files. The
                FileWalaTool brand, UI, and codebase remain the intellectual
                property of{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Muhammad Sufiyan (@mdsufidev) / Naizon.in
                </strong>
                .
              </p>
              <p>
                You agree to use the service strictly for lawful purposes and
                must not fabricate counterfeit identity credentials, infringe
                third-party copyrights, or attempt to inject malicious payloads.
              </p>
            </div>
          </section>

          {/* SECTION 3: VERIFICATION DUTY & LIABILITY */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Portal Verification &amp; Liability
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                Recruitment boards (UPSC, SSC, NSDL, UTIITSL, Passport Seva) may
                revise file dimensions, DPI, or KB limits without notice.{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  It remains the user&apos;s sole responsibility to verify the
                  downloaded file
                </strong>{' '}
                against the official circular before submitting.
              </p>
              <p>
                The service is provided &ldquo;AS IS&rdquo; without warranties.
                Always keep backups of original files. Neither FileWalaTool,
                Naizon.in, nor Muhammad Sufiyan shall be liable for form
                rejections, missed deadlines, local browser crashes, or
                incidental damages.
              </p>
            </div>
          </section>

          {/* SECTION 4: GOVERNING LAW & UPDATES */}
          <section className="pt-14 sm:pt-16">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Governing Law &amp; Legal Inquiries
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                These Terms and Conditions are governed by the laws of the
                Republic of India, with exclusive jurisdiction in the courts of{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Kushinagar, Uttar Pradesh, India
                </strong>
                . We may update these terms at any time; continued use
                constitutes acceptance of the revised terms.
              </p>
              <p>
                For legal inquiries, write to{' '}
                <a
                  href="mailto:support@filewalatool.com"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  support@filewalatool.com
                </a>
                .
              </p>
            </div>

            <div className="mx-auto mt-10 max-w-5xl flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E0D8] pt-6 text-sm text-[#5E5D59] dark:border-[#2A2A27] dark:text-[#9D9B95]">
              <span>
                © 2024–{new Date().getFullYear()} FileWalaTool · Naizon.in ·
                Kushinagar, UP
              </span>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onNavigate?.('privacy')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Privacy
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('disclaimer')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Disclaimer
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('about')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  About
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('contact')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Contact
                </button>
              </div>
            </div>
          </section>
        </article>
      </div>
    </main>
  );
};
