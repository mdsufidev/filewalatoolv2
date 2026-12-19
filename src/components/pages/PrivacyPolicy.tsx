'use client';

import React from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../core/languageContext';

interface PrivacyPolicyProps {
  onBackHome: () => void;
  onNavigate?: (page: 'about' | 'disclaimer' | 'terms' | 'contact') => void;
}

export const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({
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
              Privacy Policy
            </h1>
            <p className="mx-auto mt-4 max-w-4xl text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              {isHi
                ? 'FileWalaTool पर आपकी निजता किसी वादे पर नहीं, बल्कि हमारे आर्किटेक्चर पर आधारित है। आपकी फ़ाइलें, फ़ोटो, हस्ताक्षर और पीडीएफ दस्तावेज़ कभी किसी सर्वर पर अपलोड नहीं होते।'
                : 'FileWalaTool is built around a simple premise: what never leaves your device can never be leaked. All document, PDF, image, and AI operations execute locally in your browser RAM.'}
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

          {/* SECTION 1: ZERO-UPLOAD ARCHITECTURE */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Zero-Upload Architecture
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                Traditional online converters require uploading sensitive files
                such as UPSC photos, PAN cards, Aadhaar certificates, and
                handwritten signatures to remote cloud buckets.{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  FileWalaTool does not operate file upload servers.
                </strong>
              </p>
              <p>
                When you select or drop a file, your browser reads the binary
                stream into local memory (
                <code className="font-mono text-sm px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]">
                  ArrayBuffer
                </code>{' '}
                /{' '}
                <code className="font-mono text-sm px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]">
                  Blob
                </code>
                ). Scaling, DPI embedding, PDF assembly, OCR, and ONNX neural
                inference take place strictly inside your browser sandbox.
              </p>
              <p>
                You can verify this anytime by opening Browser DevTools (
                <kbd className="font-mono text-sm px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]">
                  F12
                </kbd>
                ) → Network tab and watching for outgoing{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Fetch/XHR
                </strong>{' '}
                requests—you will observe{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  0 outgoing payload bytes
                </strong>{' '}
                containing your files.
              </p>
            </div>
          </section>

          {/* SECTION 2: DPDP ACT 2023 & BIOMETRIC SAFETY */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              DPDP Act 2023 &amp; Biometric Safety
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                Aligned with India&apos;s{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Digital Personal Data Protection (DPDP) Act, 2023
                </strong>{' '}
                and GDPR principles of Data Protection by Design, FileWalaTool
                never collects, stores, or indexes your document data on any
                server.
              </p>
              <p>
                OCR text recognition, facial crop landmarks, and neural
                background removal run purely in volatile browser RAM. User
                photographs, signatures, and PDFs are{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  never logged or used to train AI models
                </strong>
                . Closing the tab or clicking Reset immediately revokes object
                URLs and releases memory.
              </p>
            </div>
          </section>

          {/* SECTION 3: OPERATIONAL DATA & CONTACT INQUIRIES */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Operational Data &amp; Inquiries
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Local Storage Preferences:
                </strong>{' '}
                Interface preferences (such as language or consent state) stay
                strictly inside your browser&apos;s{' '}
                <code className="font-mono text-sm px-1.5 py-0.5 rounded-[4px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]">
                  localStorage
                </code>{' '}
                and never leave your device.
              </p>
              <p>
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Contact Form &amp; Optional Auth:
                </strong>{' '}
                If you voluntarily submit the Contact Us form, your message is
                transmitted over HTTPS to Google Firebase Firestore solely so our
                team can reply (and purged on a 30-day schedule). Optional
                sign-in is handled directly by Google Firebase Auth. Both are
                completely isolated from all file-processing tools.
              </p>
            </div>
          </section>

          {/* SECTION 4: GOOGLE ADSENSE & COOKIES */}
          <section className="py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Advertising &amp; Cookie Controls
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                To keep every utility 100% free without paywalls, FileWalaTool
                partners with Google AdSense. Third-party vendors including
                Google may use cookies to serve ads based on prior visits to
                this or other websites. Advertising scripts run strictly in
                standard page sandboxes and{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  never access your local files, canvases, or PDF buffers
                </strong>
                .
              </p>
              <p>
                You can opt out of personalized advertising anytime via{' '}
                <a
                  href="https://adssettings.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Google Ads Settings
                </a>
                ,{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  AboutAds.info
                </a>
                ,{' '}
                <a
                  href="https://www.networkadvertising.org/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  NAI Opt-Out
                </a>
                , or your browser&apos;s built-in cookie controls.
              </p>
            </div>
          </section>

          {/* SECTION 5: PRIVACY INQUIRIES */}
          <section className="pt-14 sm:pt-16">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Privacy Inquiries
            </h2>

            <div className="mx-auto mt-9 max-w-5xl text-center text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                Questions or security disclosures can be sent directly to{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  Muhammad Sufiyan (@mdsufidev)
                </strong>{' '}
                at{' '}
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
                  onClick={() => onNavigate?.('terms')}
                  className="hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Terms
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
