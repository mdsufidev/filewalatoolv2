'use client';

import React from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../core/languageContext';

interface DisclaimerProps {
  onBackHome: () => void;
  onNavigate?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy'
  ) => void;
}

export const Disclaimer: React.FC<DisclaimerProps> = ({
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
              Privacy &amp; Compliance Disclaimer
            </h1>
            <p className="mx-auto mt-4 max-w-4xl text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              {isHi
                ? 'FileWalaTool एक स्वतंत्र, गैर-सरकारी वेब टूलकिट है। यह किसी भी सरकारी विभाग या आयोग से संबद्ध नहीं है और 100% आपके ब्राउज़र में काम करता है।'
                : 'FileWalaTool is an independent, non-governmental utility built under Naizon.in to help applicants and everyday users format compliant files locally inside their browser.'}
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

          {/* SECTION 1: NON-AFFILIATION */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Government Non-Affiliation
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  FileWalaTool is not affiliated with, authorized by, endorsed
                  by, or officially connected with the Government of India, any
                  State Government, or any examination commission.
                </strong>
              </p>
              <p>
                Specifically, FileWalaTool has no official relationship with{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  UPSC
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  SSC
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Protean (NSDL e-Gov)
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  UTIITSL
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Passport Seva (MEA)
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  EPFO
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  NTA
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  IBPS / RRB
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  UIDAI / DigiLocker
                </strong>
                , or any State PSC / Police Recruitment Board.
              </p>
              <p>
                All portal names, exam titles, and trademarks are referenced
                strictly to identify published dimensional and file-size
                guidelines under <em>Nominative Fair Use</em>.
              </p>
            </div>
          </section>

          {/* SECTION 2: UTILITY PURPOSE */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Formatting Utility Purpose Only
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                FileWalaTool does not submit forms, issue identity documents,
                register exam applications, or process government transactions on
                your behalf.
              </p>
              <p>
                The platform functions solely as a browser-based workstation to
                help you crop images, calibrate pixel dimensions (such as
                213×213 px for UTIITSL or 197×276 px for NSDL), compress files to
                20–50 KB limits, add Name and Date strips, and merge or split
                PDFs before you manually upload them to official portals.
              </p>
            </div>
          </section>

          {/* SECTION 3: CLIENT-SIDE GUARANTEE */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              100% Client-Side Processing
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  No user photos, signatures, certificates, or identity proofs
                  are ever uploaded, transmitted, or stored on our servers.
                </strong>
              </p>
              <p>
                All operations execute in volatile browser RAM using HTML5
                Canvas, WebAssembly, and client-side ONNX models. You can verify
                zero outgoing file uploads anytime in your browser&apos;s Network
                inspector (<kbd className="font-mono text-sm px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]">F12</kbd>).
              </p>
            </div>
          </section>

          {/* SECTION 4: CANDIDATE VERIFICATION & LIABILITY */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Verification &amp; Limitation of Liability
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                Recruitment boards periodically revise their photo dimensions,
                DPI rules, and live-capture mandates. Candidates are solely
                responsible for checking generated files against the official
                exam notification—including facial clarity, name spelling, Date
                of Photograph (DOP), and exact KB size—prior to final submission.
              </p>
              <p>
                In no event shall FileWalaTool, Naizon.in, its founder (
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Muhammad Sufiyan / @mdsufidev
                </strong>
                ), or contributors be liable for rejected applications, missed
                portal deadlines, device memory crashes on oversized inputs, or
                incidental damages arising from file conversion.
              </p>
            </div>
          </section>

          {/* SECTION 5: SPEC UPDATES & OPEN SOURCE ATTRIBUTIONS */}
          <section className="pt-14 sm:pt-16">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Spec Updates &amp; Attributions
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                If an Indian government portal updates its photo or signature
                limits, write to{' '}
                <a
                  href="mailto:support@filewalatool.com"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  support@filewalatool.com
                </a>{' '}
                so we can calibrate our presets promptly.
              </p>
              <p>
                Client-side pipelines credit open-source projects including ONNX
                Runtime Web (MIT), MediaPipe (Apache 2.0), BRIA RMBG-1.4,
                GFPGAN v1.4 (Apache 2.0), Real-ESRGAN (BSD-3-Clause),
                Zero-DCE++, pdf-lib (MIT), PDF.js (Apache 2.0), and Tesseract.js
                (Apache 2.0).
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
                  onClick={() => onNavigate?.('terms')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Terms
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
