'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, Mail } from 'lucide-react';
import { useLanguage } from '../../core/languageContext';

interface AboutUsProps {
  onBackHome: () => void;
  onNavigate?: (page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy') => void;
}

export const AboutUs: React.FC<AboutUsProps> = ({ onBackHome, onNavigate }) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const categories = [
    {
      href: '/document-tools',
      name: isHi ? 'सरकारी फॉर्म और परीक्षा टूल्स' : 'Govt & Exam Form Tools',
      detail: 'PAN (NSDL & UTIITSL), UPSC Name & DOP, SSC, Passport Seva, KB Resizer',
    },
    {
      href: '/pdf-tools',
      name: isHi ? 'PDF टूल्स' : 'PDF Tools',
      detail: isHi
        ? 'पासवर्ड हटाएं, मर्ज, स्प्लिट, कंप्रेस (<100 KB), PDF ↔ JPG, PDF to Text'
        : 'Unlock password PDFs, merge, split, compress cleanly, PDF ↔ JPG, PDF to Text',
    },
    {
      href: '/image-tools',
      name: isHi ? 'इमेज टूल्स' : 'Image Tools',
      detail: isHi
        ? 'कंप्रेस, रीसाइज़, क्रॉप/रोटेट, BG रिमूवर, फेस एन्हांसर, Image to Text'
        : 'Compress, resize, crop & rotate, BG remover, face enhancer, Image to Text',
    },
    {
      href: '/convert-tools',
      name: isHi ? 'फ़ॉर्मेट कन्वर्टर' : 'Format Converters',
      detail: 'HEIC, WebP, AVIF, SVG ↔ JPG / PNG',
    },
  ];

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12 min-h-[65vh] select-none">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isHi ? 'होम' : 'Home'}</span>
        </button>

        <a
          href="https://naizon.in"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors no-underline"
        >
          <span>A product by</span>
          <img
            src="/naizon-logo.png"
            alt="Naizon.in"
            width={16}
            height={16}
            draggable={false}
            className="w-4 h-4 rounded-full object-cover shrink-0"
          />
          <span className="font-semibold text-zinc-950 dark:text-zinc-100">Naizon.in</span>
        </a>
      </div>

      {/* Editorial Hero */}
      <header className="space-y-6 border-b border-zinc-200 dark:border-zinc-800 pb-10">
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-tight">
            {isHi ? 'FileWala Tool के बारे में' : 'About FileWala Tool'}
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
            {isHi
              ? 'Naizon.in द्वारा निर्मित, सरकारी फॉर्म, PDF और इमेज के लिए तेज़, मुफ़्त और 100% ब्राउज़र-आधारित टूल्स—जहाँ आपकी फ़ाइलें कभी किसी सर्वर पर अपलोड नहीं होतीं।'
              : 'Built by Naizon.in — fast, free document, PDF, and image utilities engineered to run entirely inside your browser with zero server uploads.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors no-underline"
          >
            <span>{isHi ? 'सभी टूल्स देखें' : 'Explore All Tools'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <a
            href="https://naizon.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors no-underline"
          >
            <img
              src="/naizon-logo.png"
              alt="Naizon.in"
              width={16}
              height={16}
              draggable={false}
              className="w-4 h-4 rounded-full object-cover shrink-0"
            />
            <span>Naizon.in</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
          </a>
        </div>
      </header>

      {/* Leadership & Company */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 border-b border-zinc-200 dark:border-zinc-800 pb-10">
        <div className="md:col-span-4 space-y-1">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isHi ? 'नेतृत्व और कंपनी' : 'Leadership & Company'}
          </h2>
          <p className="text-xs text-zinc-500">
            {isHi ? 'Naizon.in का एक उत्पाद' : 'Operated by Naizon.in'}
          </p>
        </div>

        <div className="md:col-span-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src="/founder-muhammad-sufiyan.webp"
                alt="Muhamd Sufiyan - Founder & CEO of Naizon.in"
                width={64}
                height={64}
                draggable={false}
                className="w-16 h-16 rounded-full object-cover ring-1 ring-zinc-200 dark:ring-zinc-800 bg-zinc-100 dark:bg-zinc-900 shrink-0"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src =
                    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 160'%3E%3Crect width='160' height='160' fill='%2318181b'/%3E%3Ccircle cx='80' cy='60' r='32' fill='%2371717a'/%3E%3Cpath d='M30 140c0-28 22-45 50-45s50 17 50 45z' fill='%2352525b'/%3E%3Ctext x='80' y='152' text-anchor='middle' fill='%23e4e4e7' font-size='12' font-family='sans-serif' font-weight='bold'%3Emdsufidev%3C/text%3E%3C/svg%3E";
                }}
              />
              <div>
                <div className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  Muhamd Sufiyan{' '}
                  <span className="font-mono text-xs font-normal text-zinc-500">(@mdsufidev)</span>
                </div>
                <div className="text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span>Founder &amp; CEO of</span>
                  <a
                    href="https://naizon.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-zinc-950 dark:text-white hover:text-red-600 transition-colors no-underline"
                  >
                    <img
                      src="/naizon-logo.png"
                      alt="Naizon.in"
                      width={16}
                      height={16}
                      draggable={false}
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                    <span>Naizon.in</span>
                  </a>
                </div>
                <div className="text-xs text-zinc-500 flex items-center gap-1 mt-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>Kushinagar, Uttar Pradesh, India</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <a
              href="https://naizon.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              <span>Naizon.in</span>
              <ArrowUpRight className="w-3 h-3" />
            </a>
            <a
              href="https://github.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              GitHub
            </a>
            <a
              href="https://linkedin.com/in/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              LinkedIn
            </a>
            <a
              href="https://instagram.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              Instagram
            </a>
            <a
              href="https://www.reddit.com/r/filewalatool/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              Reddit
            </a>
            <a
              href="mailto:support@filewalatool.com"
              className="inline-flex items-center gap-1 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
            >
              <Mail className="w-3 h-3" />
              <span>Email</span>
            </a>
          </div>
        </div>
      </section>

      {/* The Story */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 border-b border-zinc-200 dark:border-zinc-800 pb-10">
        <div className="md:col-span-4">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isHi ? 'शुरुआत कैसे हुई' : 'Why We Built It'}
          </h2>
        </div>
        <div className="md:col-span-8 space-y-4 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <p>
            {isHi
              ? 'छोटे शहरों और गाँवों में आज भी छात्र UPSC, SSC, PAN या Passport का फॉर्म भरते समय सिर्फ 2 KB ज्यादा साइज या गलत DPI की वजह से परेशान होते हैं, और एक फोटो रिसाइज़ कराने के लिए साइबर कैफ़े जाना पड़ता है।'
              : 'When students and applicants fill out UPSC, SSC, PAN, or Passport forms, portals reject photos over a 2 KB difference or a missing DPI header. People end up visiting cyber cafés just to shrink one image or unlock a marksheet PDF.'}
          </p>
          <p>
            {isHi
              ? 'बाकी ऑनलाइन वेबसाइट्स आधार कार्ड, फोटो और सिग्नेचर अपने सर्वर पर अपलोड कर लेती हैं। Naizon.in ने FileWala इसी समस्या को हल करने के लिए बनाया—ताकि पूरा काम सीधे आपके ब्राउज़र में हो, बिना अपलोड और बिना किसी शुल्क के।'
              : 'Most online converters upload sensitive Aadhaar cards, photos, and signatures to remote servers. At Naizon.in, we built FileWala so every resize, crop, PDF unlock, OCR scan, and compression happens directly on your phone or laptop—no uploads, no sign-ups, and no fees.'}
          </p>
        </div>
      </section>

      {/* Hairline Tool Index */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 border-b border-zinc-200 dark:border-zinc-800 pb-10">
        <div className="md:col-span-4 space-y-1">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isHi ? 'मुख्य टूल्स' : 'Product Suites'}
          </h2>
          <p className="text-xs text-zinc-500">
            {isHi ? 'किसी भी सेक्शन पर क्लिक करें।' : 'Pick a category to start.'}
          </p>
        </div>

        <div className="md:col-span-8 divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-b border-zinc-200 dark:border-zinc-800">
          {categories.map((cat) => (
            <Link
              key={cat.href}
              href={cat.href}
              className="group py-3.5 flex items-center justify-between gap-4 no-underline hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 px-2 -mx-2 rounded-lg transition-colors"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-zinc-950 dark:text-zinc-100 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                  {cat.name}
                </div>
                <div className="text-xs text-zinc-500 truncate mt-0.5">{cat.detail}</div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-red-600 shrink-0 transition-colors" />
            </Link>
          ))}
        </div>
      </section>

      {/* Privacy Guarantee */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
        <div className="md:col-span-4">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {isHi ? 'प्राइवेसी गारंटी' : 'Privacy Guarantee'}
          </h2>
        </div>
        <div className="md:col-span-8 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <p>
            {isHi
              ? 'आप कोई भी फ़ाइल चुनते हैं तो वह इंटरनेट पर कहीं नहीं जाती। पूरा काम आपके ब्राउज़र की मेमोरी में होता है—आप इंटरनेट बंद करके भी टूल्स चलाकर देख सकते हैं।'
              : 'Every photo or PDF you open stays strictly inside your browser memory. You can even disconnect your internet after opening a tool and it will keep working.'}
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="pt-6 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <img
            src="/naizon-logo.png"
            alt="Naizon.in"
            width={14}
            height={14}
            draggable={false}
            className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
          />
          <span>FileWala Tool · A product by Naizon.in</span>
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate?.('privacy')}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            Privacy
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('terms')}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            Terms
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('disclaimer')}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            Disclaimer
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.('contact')}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            Contact
          </button>
        </div>
      </footer>
    </div>
  );
};
