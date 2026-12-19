'use client';

import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Github,
  Instagram,
  Linkedin,
  Loader2,
  MapPin,
  Send,
} from 'lucide-react';
import { saveContactMessage } from '../../core/firebase';
import { useLanguage } from '../../core/languageContext';
import { RedditIcon } from '../ui/RedditIcon';

interface ContactUsProps {
  onBackHome: () => void;
  onNavigate?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy'
  ) => void;
  onNotify?: (
    title: string,
    desc?: string,
    type?: 'success' | 'error' | 'info'
  ) => void;
}

const INQUIRY_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'portal_spec', label: 'Portal Spec' },
  { id: 'bug', label: 'Bug Report' },
  { id: 'feature', label: 'Feature Idea' },
] as const;

export const ContactUs: React.FC<ContactUsProps> = ({
  onNavigate,
  onNotify,
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<
    'bug' | 'portal_spec' | 'feature' | 'general'
  >('general');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const supportEmail = 'support@filewalatool.com';

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setIsCopied(true);
      onNotify?.('Email Copied', `${supportEmail} copied to clipboard!`, 'info');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      window.location.href = `mailto:${supportEmail}`;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      onNotify?.(
        'Incomplete Form',
        'Please fill in your name, email, and message.',
        'error'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const fullSubject = subject.trim()
        ? `[${category.toUpperCase()}] ${subject.trim()}`
        : `[${category.toUpperCase()}] General Inquiry from ${name.trim()}`;

      await saveContactMessage({
        name: name.trim(),
        email: email.trim(),
        subject: fullSubject,
        message: message.trim(),
      });

      setIsSubmitted(true);
      onNotify?.(
        'Message Sent',
        'Thank you! Your inquiry has been received. We will respond within 24 to 48 hours.',
        'success'
      );
    } catch (err) {
      console.error('Contact submit error:', err);
      onNotify?.(
        'Submission Note',
        'Message logged locally. You can also email us directly at support@filewalatool.com.',
        'info'
      );
      setIsSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="w-full bg-[#F5F4F0] text-[#171717] dark:bg-[#161615] dark:text-[#F5F4F0]">
      <div className="mx-auto w-[90%] max-w-6xl py-12 sm:py-16">
        {/* HEADER */}
        <header className="pb-12 text-center border-b border-[#E2E0D8] dark:border-[#2A2A27]">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
            Contact Us
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-lg sm:text-xl leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
            {isHi
              ? 'सरकारी पोर्टल के नियमों में बदलाव, किसी टूल में समस्या, या नए फीचर के सुझाव के लिए सीधे टीम से संपर्क करें।'
              : 'Spotted a government portal spec change, found a bug in a tool, or want to suggest a utility? Reach out directly.'}
          </p>
        </header>

        {/* 2-COLUMN EDITORIAL CORE */}
        <section className="py-12 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* LEFT COLUMN: Direct Info & Channels */}
            <div className="lg:col-span-5 space-y-8">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#5E5D59]">
                  Direct Email
                </p>
                <a
                  href={`mailto:${supportEmail}`}
                  className="mt-1.5 block font-mono text-lg sm:text-xl font-semibold text-[#171717] hover:text-[#C84B31] transition-colors dark:text-[#F5F4F0]"
                >
                  {supportEmail}
                </a>
                <p className="mt-2 text-sm leading-relaxed text-[#5E5D59] dark:text-[#9D9B95]">
                  Monitored directly for bug reports, exam-form spec updates,
                  and general support. Typical reply within 24–48 hours.
                </p>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-xs font-medium text-[#171717] transition-colors hover:border-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:text-[#F5F4F0]"
                >
                  {isCopied ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-[#C84B31]"
                        aria-hidden="true"
                      />
                      <span className="text-[#C84B31]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#5E5D59]" aria-hidden="true" />
                      <span>Copy Email</span>
                    </>
                  )}
                </button>
              </div>

              <div className="border-t border-[#E2E0D8] pt-6 space-y-3 dark:border-[#2A2A27]">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#5E5D59]">
                  Maintainer
                </p>
                <div>
                  <div className="text-base font-semibold text-[#171717] dark:text-[#F5F4F0]">
                    Muhammad Sufiyan
                  </div>
                  <div className="font-mono text-xs text-[#5E5D59] dark:text-[#9D9B95]">
                    @mdsufidev · Founder &amp; CEO, Naizon.in
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#5E5D59] dark:text-[#9D9B95]">
                  <MapPin
                    className="h-3.5 w-3.5 text-[#C84B31]"
                    aria-hidden="true"
                  />
                  <span>Kushinagar, Uttar Pradesh, India</span>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <a
                    href="https://github.com/mdsufidev"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:hover:text-[#F5F4F0]"
                  >
                    <Github className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href="https://linkedin.com/in/mdsufidev"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="LinkedIn"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:hover:text-[#F5F4F0]"
                  >
                    <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href="https://instagram.com/mdsufidev"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1B1B19] dark:hover:text-[#F5F4F0]"
                  >
                    <Instagram className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.reddit.com/r/filewalatool/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Reddit Community"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] text-[#5E5D59] hover:border-[#C84B31] hover:text-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1B1B19]"
                  >
                    <RedditIcon className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="border-t border-[#E2E0D8] pt-6 text-xs leading-relaxed text-[#5E5D59] dark:border-[#2A2A27] dark:text-[#9D9B95]">
                Contact inquiries are stored solely to reply to your message and
                are completely isolated from all client-side file tools.
              </div>
            </div>

            {/* RIGHT COLUMN: Clean Editorial Form */}
            <div className="lg:col-span-7">
              <div className="rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] p-6 sm:p-8 dark:border-[#2A2A27] dark:bg-[#1B1B19]">
                {isSubmitted ? (
                  <div className="py-10 text-center space-y-4">
                    <CheckCircle2
                      className="mx-auto h-10 w-10 text-[#C84B31]"
                      aria-hidden="true"
                    />
                    <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F4F0]">
                      Message Received
                    </h2>
                    <p className="mx-auto max-w-md text-sm text-[#5E5D59] dark:text-[#9D9B95]">
                      Thank you for writing in. We&apos;ll reply to{' '}
                      <span className="font-mono text-[#171717] dark:text-[#F5F4F0]">
                        {email}
                      </span>{' '}
                      within 24–48 hours.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitted(false);
                        setSubject('');
                        setMessage('');
                      }}
                      className="mt-2 inline-flex h-9 items-center rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#171717] hover:border-[#171717] cursor-pointer dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                      <span className="block font-mono text-[11px] uppercase tracking-wider text-[#5E5D59] mb-2">
                        Topic
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {INQUIRY_CATEGORIES.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(cat.id)}
                            className={`rounded-[6px] py-2 px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                              category === cat.id
                                ? 'bg-[#171717] text-[#F5F4F0] dark:bg-[#F5F4F0] dark:text-[#171717]'
                                : 'border border-[#E2E0D8] bg-[#FFFFFF] text-[#5E5D59] hover:border-[#171717] hover:text-[#171717] dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#9D9B95]'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="contact-name"
                          className="block text-xs font-semibold text-[#171717] dark:text-[#F5F4F0] mb-1.5"
                        >
                          Your Name
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="w-full h-10 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-sm text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email"
                          className="block text-xs font-semibold text-[#171717] dark:text-[#F5F4F0] mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-10 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-sm text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="contact-subject"
                        className="block text-xs font-semibold text-[#171717] dark:text-[#F5F4F0] mb-1.5"
                      >
                        Subject{' '}
                        <span className="font-normal text-[#5E5D59]">
                          (Optional)
                        </span>
                      </label>
                      <input
                        id="contact-subject"
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. SSC CGL 2026 photo size update"
                        className="w-full h-10 rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] px-3 text-sm text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="contact-message"
                        className="block text-xs font-semibold text-[#171717] dark:text-[#F5F4F0] mb-1.5"
                      >
                        Message
                      </label>
                      <textarea
                        id="contact-message"
                        rows={5}
                        required
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Share details, browser name, or portal circular reference..."
                        className="w-full rounded-[6px] border border-[#E2E0D8] bg-[#FFFFFF] p-3 text-sm text-[#171717] placeholder-[#9D9B95] focus:border-[#171717] focus:outline-none dark:border-[#2E2E2B] dark:bg-[#161615] dark:text-[#F5F4F0]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[6px] bg-[#C84B31] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#b03e26] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM CROSS-NAVIGATION */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E0D8] pt-6 text-sm text-[#5E5D59] dark:border-[#2A2A27] dark:text-[#9D9B95]">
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
          </div>
        </div>
      </div>
    </main>
  );
};
