'use client';

import React from 'react';
import { ArrowUpRight, ShieldCheck, Keyboard, Linkedin, Instagram, Github } from 'lucide-react';
import { RedditIcon } from '../ui/RedditIcon';
import { MainNavSection } from './Navbar';

export interface FooterProps {
  onSelectSection: (section: MainNavSection, subToolId?: string) => void;
  onGoHome?: () => void;
  onOpenShortcutsHelp?: () => void;
  onNavigatePage?: (page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy') => void;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectSection,
  onGoHome,
  onOpenShortcutsHelp,
  onNavigatePage,
}) => {
  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    action?: () => void
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    action?.();
  };

  return (
    <footer className="relative z-20 bg-zinc-950 text-zinc-400 border-t border-zinc-800/80 pt-14 pb-10 sm:pt-16 sm:pb-12 mt-16 sm:mt-20 select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Grid: Balanced 4-Column Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 mb-12">
          
          {/* COLUMN 1: Brand & Identity (Exact Navbar Logo, Chota Text, Generous Spacing) */}
          <div className="md:col-span-5 lg:col-span-5 space-y-6">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, onGoHome)}
              className="flex items-center gap-1 sm:gap-1.5 cursor-pointer select-none group w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 rounded-md"
              title="FileWala Tool Home"
              aria-label="FileWala Tool Home"
            >
              {/* Public Logo Image */}
              <picture className="shrink-0 flex items-center">
                <source srcSet="/logo.webp?v=11" type="image/webp" />
                <img
                  src="/logo.png?v=11"
                  alt="FileWala Tool Logo"
                  width={38}
                  height={38}
                  draggable={false}
                  className="w-9 h-9 sm:w-10 sm:h-10 object-contain select-none shrink-0 transition-transform duration-150 group-hover:scale-105"
                />
              </picture>

              {/* Typography: FileWala TOOL (Matches Navbar) */}
              <div className="flex items-baseline gap-1 select-none leading-none">
                <span className="font-brand-filewala text-white font-extrabold text-2xl sm:text-3xl tracking-tight">
                  FileWala
                </span>
                <span className="font-brand-tool text-red-600 font-black text-2xl sm:text-3xl tracking-normal">
                  TOOL
                </span>
              </div>
            </a>

            <p className="text-xs leading-relaxed text-zinc-400 max-w-sm">
              Private, fast, and 100% in-browser file utilities. Your sensitive documents and photos are processed locally and never touch any server.
            </p>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 text-[11px] font-mono text-zinc-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>100% Client-Side · Zero Server Uploads</span>
            </div>
          </div>

          {/* COLUMN 2: Tool Categories (Chota Text, Distanced Links) */}
          <div className="md:col-span-2 lg:col-span-2 space-y-5">
            <h4 className="font-semibold uppercase tracking-widest text-[11px] font-mono text-zinc-300">
              Tools
            </h4>
            <ul className="space-y-4 text-xs">
              <li>
                <a
                  href="/image-tools"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('image-tools'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Image Tools</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pdf-tools"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('pdf-tools'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">PDF Tools</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/document-tools"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('document-tools'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Govt &amp; Exam Forms</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/convert-tools"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('convert'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Format Converter</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
            </ul>
          </div>

          {/* COLUMN 3: Pages & Legal (Chota Text, Distanced Links) */}
          <div className="md:col-span-3 lg:col-span-3 space-y-5">
            <h4 className="font-semibold uppercase tracking-widest text-[11px] font-mono text-zinc-300">
              Important Pages
            </h4>
            <ul className="space-y-4 text-xs">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('about'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">About Us</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('contact'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Contact Us</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('privacy'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Privacy Policy</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('terms'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Terms &amp; Conditions</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/disclaimer"
                  onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('disclaimer'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Disclaimer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
            </ul>
          </div>

          {/* COLUMN 4: Popular Direct Tools */}
          <div className="md:col-span-2 lg:col-span-2 space-y-5">
            <h4 className="font-semibold uppercase tracking-widest text-[11px] font-mono text-zinc-300">
              Popular
            </h4>
            <ul className="space-y-4 text-xs">
              <li>
                <a
                  href="/upsc-photo-maker"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('document-tools', 'upsc-photo-maker'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">UPSC Photo</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pan-photo-resize"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('document-tools', 'pan-photo-resize'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">PAN Resizer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/bg-remover"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('image-tools', 'bg-remover'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">BG Remover</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/face-enhancer"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('image-tools', 'face-enhancer'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Face Enhancer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/image-to-text"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('image-tools', 'image-to-text'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">Image to Text</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pdf-to-text"
                  onClick={(e) => handleLinkClick(e, () => onSelectSection('pdf-tools', 'pdf-to-text'))}
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-zinc-400 hover:text-white"
                >
                  <span className="group-hover:translate-x-0.5 transition-transform duration-150">PDF to Text</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* BOTTOM BAR: Distanced, Chota Text, High Contrast */}
        <div className="pt-8 border-t border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-8 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} FileWala TOOL. All rights reserved.</p>

          <a
            href="https://naizon.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors no-underline"
            title="Naizon.in"
          >
            <span>A product by</span>
            <img
              src="/naizon-logo.png"
              alt="Naizon Logo"
              width={18}
              height={18}
              draggable={false}
              className="w-4.5 h-4.5 rounded-full object-cover shrink-0"
            />
            <span className="text-zinc-100 font-semibold tracking-wide">Naizon</span>
          </a>

          <div className="flex items-center gap-3">
            {onOpenShortcutsHelp && (
              <button
                type="button"
                onClick={onOpenShortcutsHelp}
                className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white text-xs transition-colors cursor-pointer mr-1"
                title="Keyboard Shortcuts (?)"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Shortcuts</span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-400">?</kbd>
              </button>
            )}

            <a
              href="https://linkedin.com/in/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
              title="LinkedIn"
              aria-label="LinkedIn profile"
            >
              <Linkedin className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://instagram.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
              title="Instagram"
              aria-label="Instagram profile"
            >
              <Instagram className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://github.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700 flex items-center justify-center transition-colors cursor-pointer"
              title="GitHub"
              aria-label="GitHub profile"
            >
              <Github className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://www.reddit.com/r/filewalatool/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-orange-400 hover:border-orange-500/40 flex items-center justify-center transition-colors cursor-pointer"
              title="Reddit Community (r/filewalatool)"
              aria-label="Reddit Community (r/filewalatool)"
            >
              <RedditIcon className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
