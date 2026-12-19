'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Plus,
} from 'lucide-react';
import {
  ABOUT_FAQS,
  ARCHITECTURE_PILLARS,
  EXAM_DOCUMENT_STANDARDS,
  MILESTONES_ROADMAP,
  NEURAL_MODEL_PIPELINES,
  PRIVACY_LIMITATIONS,
  PRODUCT_SUITES_DIRECTORY,
  SHOW_OPEN_CONTRIBUTOR_SLOT,
  TEAM_MEMBERS,
} from './aboutData';

interface AboutUsProps {
  onBackHome: () => void;
  onNavigate?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy'
  ) => void;
}

export const AboutUs: React.FC<AboutUsProps> = ({
  onBackHome,
  onNavigate,
}) => {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const visibleMembers = TEAM_MEMBERS.filter(
    (member) =>
      member.isActive &&
      (!member.isContributorSlot || SHOW_OPEN_CONTRIBUTOR_SLOT)
  );

  const handleCopyEmail = async () => {
    const email = 'support@filewalatool.com';
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <main className="w-full bg-[#F5F4F0] text-[#171717] dark:bg-[#161615] dark:text-[#F5F4F0]">
      <div className="mx-auto w-[90%] max-w-6xl py-12 sm:py-16">
        <article className="w-full">
          {/* HEADER */}
          <header className="pb-14 text-center border-b border-[#E2E0D8] dark:border-[#2A2A27]">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              About FileWalaTool
            </h1>
            <p className="mx-auto mt-4 max-w-4xl text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Local-first browser utilities for Indian exam forms, PDFs, and
              everyday images—built under{' '}
              <a
                href="https://naizon.in"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
              >
                Naizon.in
              </a>
              .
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
                <ArrowUpRight className="h-4 w-4 text-[#5E5D59]" aria-hidden="true" />
              </a>
            </div>
          </header>

          {/* 1. OUR STORY (iLovePDF-inspired Centered Editorial Prose) */}
          <section
            id="our-story"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Our Story
            </h2>

            <div className="mx-auto mt-9 max-w-5xl space-y-6 text-lg sm:text-xl leading-[1.8] text-[#5E5D59] dark:text-[#B5B3AC]">
              <p>
                The FileWalaTool team is here to make everyday image, PDF, and
                document workflows effortless. Whether you are removing a photo
                background, restoring a blurry portrait, merging multi-page
                PDFs, or formatting an exam photo, your time shouldn&apos;t be
                wasted on slow cloud queues or rejected uploads.
              </p>

              <p>
                Born in Kushinagar, Uttar Pradesh under{' '}
                <a
                  href="https://naizon.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Naizon.in
                </a>
                , our goal has always been to offer a{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  free
                </strong>
                ,{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  private
                </strong>
                , and{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  top-quality
                </strong>{' '}
                set of utilities that is{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  easy
                </strong>{' '}
                to use without handing personal photos or IDs to cyber cafes or
                remote upload servers.
              </p>

              <p>
                That is why we run real{' '}
                <strong className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  in-browser neural models
                </strong>{' '}
                — including{' '}
                <Link
                  href="/bg-remover"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Background Removal (RMBG-1.4)
                </Link>
                ,{' '}
                <Link
                  href="/face-enhancer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  AI Face Enhancement (GFPGAN &amp; Real-ESRGAN)
                </Link>
                , and{' '}
                <Link
                  href="/image-to-text"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Tesseract OCR
                </Link>{' '}
                — alongside our{' '}
                <Link
                  href="/pdf-tools"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  PDF Suite
                </Link>
                ,{' '}
                <Link
                  href="/convert-tools"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Format Converters
                </Link>
                , and{' '}
                <Link
                  href="/document-tools"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Govt &amp; Exam Form Presets
                </Link>
                .
              </p>

              <p>
                Every task—from neural portrait upscaling to shrinking a PDF
                under 100 KB—executes locally inside your browser memory with
                zero watermarks and zero server uploads.
              </p>
            </div>
          </section>

          {/* 2. HOW LOCAL PROCESSING WORKS */}
          <section
            id="architecture"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              How Local Processing Works
            </h2>
            <p className="mx-auto mt-4 max-w-4xl text-center text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Instead of sending your documents to a remote server queue,
              FileWalaTool executes every operation inside your browser&apos;s
              own memory.
            </p>

            <div className="mx-auto mt-9 max-w-5xl divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
              {ARCHITECTURE_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-8"
                >
                  <div className="sm:w-64 shrink-0">
                    <h3 className="text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F4F0]">
                      {pillar.title}
                    </h3>
                    <span className="font-mono text-xs text-[#C84B31]">
                      {pillar.runtime}
                    </span>
                  </div>
                  <p className="text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                    {pillar.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* In-Browser Neural Model Pipelines */}
            <div className="mx-auto mt-10 max-w-5xl">
              <h3 className="text-center text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#171717] dark:text-[#F5F4F0]">
                Neural Models Running Inside Your Browser
              </h3>
              <p className="mx-auto mt-2 max-w-3xl text-center text-base leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                Our AI tools run quantized ONNX and WebAssembly models via
                WebGPU/WASM Workers so portraits and IDs stay on your device.
              </p>

              <div className="mt-6 divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
                {NEURAL_MODEL_PIPELINES.map((item) => (
                  <Link
                    key={item.toolName}
                    href={item.href}
                    className="group py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-8 no-underline"
                  >
                    <div className="sm:w-64 shrink-0">
                      <div className="text-base sm:text-lg font-semibold text-[#171717] group-hover:text-[#C84B31] transition-colors dark:text-[#F5F4F0]">
                        {item.toolName}
                      </div>
                      <span className="font-mono text-xs text-[#C84B31]">
                        {item.models}
                      </span>
                    </div>
                    <p className="text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                      {item.detail}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* 3. EXAM & DOCUMENT STANDARDS */}
          <section
            id="standards"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Exam &amp; Document Standards
            </h2>
            <p className="mx-auto mt-4 max-w-4xl text-center text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Calibrated presets for major Indian portals. Always verify the
              latest official circular for your specific exam cycle.
            </p>

            <div className="mx-auto mt-9 max-w-5xl divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
              {EXAM_DOCUMENT_STANDARDS.map((spec) => (
                <Link
                  key={spec.portal}
                  href={spec.href}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-5 no-underline"
                >
                  <div className="min-w-0">
                    <div className="text-base sm:text-lg font-semibold text-[#171717] group-hover:text-[#C84B31] transition-colors dark:text-[#F5F4F0]">
                      {spec.portal}
                    </div>
                    <div className="text-sm sm:text-[15px] leading-relaxed text-[#5E5D59] dark:text-[#9D9B95]">
                      {spec.notes}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-left sm:text-right font-mono text-xs sm:text-[13px] tabular-nums text-[#5E5D59] dark:text-[#9D9B95]">
                      <div className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                        {spec.fileLimit}
                      </div>
                      <div>{spec.dimensions}</div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 text-[#5E5D59] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#C84B31]"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* 4. PRODUCT SUITES DIRECTORY */}
          <section
            id="suites"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Product Suites
            </h2>
            <p className="mx-auto mt-4 max-w-4xl text-center text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Four focused utility suites built for speed, accuracy, and
              zero-upload privacy.
            </p>

            <div className="mx-auto mt-9 max-w-5xl space-y-7">
              {PRODUCT_SUITES_DIRECTORY.map((suite) => (
                <div
                  key={suite.id}
                  className="border-b border-[#E2E0D8] pb-6 last:border-b-0 last:pb-0 dark:border-[#2A2A27]"
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <Link
                      href={suite.hubHref}
                      className="text-lg sm:text-xl font-bold text-[#171717] hover:text-[#C84B31] transition-colors dark:text-[#F5F4F0]"
                    >
                      {suite.name}
                    </Link>
                    <Link
                      href={suite.hubHref}
                      className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#C84B31] hover:underline shrink-0"
                    >
                      <span>Open hub</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="mt-1.5 text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                    {suite.scope}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {suite.spokes.map((spoke) => (
                      <Link
                        key={spoke.href}
                        href={spoke.href}
                        className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                      >
                        {spoke.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. PRIVACY BOUNDARIES & HONEST TRADE-OFFS */}
          <section
            id="privacy-limits"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Privacy &amp; Honest Trade-offs
            </h2>
            <p className="mx-auto mt-4 max-w-4xl text-center text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Running everything in browser memory gives you complete file
              privacy—along with clear technical boundaries we document openly.
            </p>

            <div className="mx-auto mt-9 max-w-5xl space-y-6">
              {PRIVACY_LIMITATIONS.map((item) => (
                <div key={item.title}>
                  <h3 className="text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F4F0]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 6. THE TEAM (SCALABLE DATA-DRIVEN GRID) */}
          <section
            id="team"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              The Team
            </h2>
            <p className="mx-auto mt-4 max-w-3xl text-center text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Founder-led engineering collective under Naizon.in, working with
              remote collaborators.
            </p>

            <div
              className={`mt-10 grid gap-6 sm:gap-8 ${
                visibleMembers.length === 1
                  ? 'grid-cols-1 max-w-xs mx-auto'
                  : 'grid-cols-2 md:grid-cols-4'
              }`}
            >
              {visibleMembers.map((member) => {
                const isSlot = Boolean(member.isContributorSlot);

                const cardBody = (
                  <div className="group flex flex-col items-center text-center">
                    <div className="relative h-24 w-24 sm:h-28 sm:w-28">
                      {isSlot ? (
                        <div className="flex h-full w-full items-center justify-center rounded-full border border-dashed border-[#C9C6BC] bg-[#FAF9F6] text-[#5E5D59] group-hover:border-[#C84B31] group-hover:text-[#C84B31] dark:border-[#3A3A36] dark:bg-[#1B1B19]">
                          <Plus className="h-5 w-5" aria-hidden="true" />
                        </div>
                      ) : (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          width={112}
                          height={112}
                          draggable={false}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/logo.webp';
                          }}
                          className="h-full w-full rounded-full border border-[#E2E0D8] bg-white object-cover grayscale transition-all duration-200 group-hover:grayscale-0 dark:border-[#2E2E2B]"
                        />
                      )}

                      {(member.badgeIconOrLogoUrl || member.badgeLabel) &&
                        !isSlot && (
                          <span
                            title={member.badgeLabel || member.role}
                            className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#F5F4F0] bg-white dark:border-[#161615] dark:bg-[#1B1B19]"
                          >
                            {member.badgeIconOrLogoUrl ? (
                              <img
                                src={member.badgeIconOrLogoUrl}
                                alt={member.badgeLabel || 'Badge'}
                                width={16}
                                height={16}
                                draggable={false}
                                className="h-4 w-4 rounded-full object-cover"
                              />
                            ) : (
                              <span className="h-2.5 w-2.5 rounded-full bg-[#C84B31]" />
                            )}
                          </span>
                        )}
                    </div>

                    <h3 className="mt-4 text-[15px] font-semibold text-[#171717] group-hover:text-[#C84B31] transition-colors dark:text-[#F5F4F0]">
                      {member.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5E5D59] dark:text-[#9D9B95]">
                      {member.role}
                    </p>
                    {member.handle && (
                      <p className="mt-0.5 font-mono text-[11px] text-[#7C7A74]">
                        {member.handle}
                      </p>
                    )}
                  </div>
                );

                if (member.profileUrl) {
                  return (
                    <a
                      key={member.id}
                      href={member.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-[6px] p-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] no-underline"
                    >
                      {cardBody}
                    </a>
                  );
                }

                return (
                  <div key={member.id} className="p-1">
                    {cardBody}
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-sm text-[#5E5D59] dark:text-[#9D9B95]">
              <a
                href="https://github.com/mdsufidev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
              >
                GitHub
              </a>
              <a
                href="https://linkedin.com/in/mdsufidev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
              >
                LinkedIn
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-1.5 font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                title="Copy support@filewalatool.com"
              >
                {copiedEmail ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <span>support@filewalatool.com</span>
                )}
              </button>
            </div>
          </section>

          {/* 7. MILESTONES & ROADMAP */}
          <section
            id="milestones"
            className="scroll-mt-24 py-14 sm:py-16 border-b border-[#E2E0D8] dark:border-[#2A2A27]"
          >
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Milestones &amp; Roadmap
            </h2>

            <div className="mx-auto mt-9 max-w-5xl divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
              {MILESTONES_ROADMAP.map((item) => (
                <div
                  key={item.title}
                  className="py-5 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-8"
                >
                  <div className="sm:w-32 shrink-0 flex items-center gap-2 font-mono text-xs sm:text-sm tabular-nums">
                    <span className="font-semibold text-[#171717] dark:text-[#F5F4F0]">
                      {item.period}
                    </span>
                    <span
                      className={
                        item.status === 'Planned'
                          ? 'text-[#C84B31]'
                          : 'text-[#5E5D59] dark:text-[#9D9B95]'
                      }
                    >
                      {item.status}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F4F0]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 8. FAQ & ENTITY COLOPHON */}
          <section id="faq-colophon" className="scroll-mt-24 pt-14 sm:pt-16">
            <h2 className="text-center text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Frequently Asked Questions
            </h2>

            <div className="mx-auto mt-9 max-w-5xl divide-y divide-[#E2E0D8] border-y border-[#E2E0D8] dark:divide-[#2A2A27] dark:border-[#2A2A27]">
              {ABOUT_FAQS.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-base sm:text-lg font-semibold text-[#171717] dark:text-[#F5F4F0] [&::-webkit-details-marker]:hidden">
                    <span>{faq.question}</span>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-[#5E5D59] transition-transform duration-150 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 text-base sm:text-[17px] leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>

            <div className="mx-auto mt-10 max-w-5xl flex flex-wrap items-center justify-between gap-4 text-sm text-[#5E5D59] dark:text-[#9D9B95]">
              <span>
                Published by{' '}
                <a
                  href="https://naizon.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#C84B31] underline underline-offset-4 hover:text-[#171717] dark:hover:text-[#F5F4F0]"
                >
                  Naizon.in
                </a>{' '}
                · Kushinagar, Uttar Pradesh, India
              </span>

              <div className="flex items-center gap-4">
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
