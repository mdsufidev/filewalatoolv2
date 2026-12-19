'use client';

import React from 'react';
import {
  ArrowUpRight,
  Cpu,
  Github,
  Globe,
  Instagram,
  Keyboard,
  Linkedin,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { RedditIcon } from '../ui/RedditIcon';
import { MainNavSection } from './Navbar';

export interface FooterProps {
  onSelectSection: (section: MainNavSection, subToolId?: string) => void;
  onGoHome?: () => void;
  onOpenShortcutsHelp?: () => void;
  onNavigatePage?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'privacy'
  ) => void;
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
    <>
      {/* Minimalist Monochrome Trust Band (Anchored above dark footer) */}
      <section
        aria-label="Security and privacy architecture"
        className="relative z-20 bg-[#F5F4F0] border-t border-[#E2E0D8] py-14 sm:py-16 select-none dark:bg-[#161615] dark:border-[#2A2A27]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          {/* Detailed Editorial Trust Copy */}
          <div className="max-w-4xl mx-auto text-center space-y-3">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0]">
              Built for Privacy. Engineered for Browser Speed.
            </h2>
            <p className="text-base sm:text-lg leading-[1.75] text-[#5E5D59] dark:text-[#9D9B95]">
              Every image compression, PDF merge, exam-form resize, and neural AI
              enhancement runs inside your own browser&apos;s RAM over
              encrypted TLS 1.3 HTTPS. Your personal photos, signatures, and
              identity documents are never uploaded to any remote server.
            </p>
          </div>

          {/* Monochrome Seals Centered Below */}
          <div className="mt-11 grid grid-cols-2 md:grid-cols-4 gap-8 sm:gap-12 items-center justify-items-center">
            {/* Seal 1: SSL / TLS 1.3 */}
            <div className="w-full max-w-[185px] md:w-auto md:max-w-none flex items-center gap-3 text-[#5E5D59] hover:text-[#171717] transition-colors dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]">
              <Lock className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 stroke-[1.6]" aria-hidden="true" />
              <div className="leading-none">
                <div className="text-lg sm:text-xl font-extrabold tracking-tight uppercase">
                  SECURE
                </div>
                <div className="mt-1 text-[10.5px] sm:text-xs font-semibold tracking-wider uppercase opacity-80">
                  SSL ENCRYPTION
                </div>
              </div>
            </div>

            {/* Seal 2: Zero Server Upload */}
            <div className="w-full max-w-[185px] md:w-auto md:max-w-none flex items-center gap-3 text-[#5E5D59] hover:text-[#171717] transition-colors dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]">
              <Globe className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 stroke-[1.6]" aria-hidden="true" />
              <div className="leading-none">
                <div className="text-lg sm:text-xl font-extrabold tracking-tight uppercase">
                  0 UPLOAD
                </div>
                <div className="mt-1 text-[10.5px] sm:text-xs font-semibold tracking-wider uppercase opacity-80">
                  CLIENT-SIDE RAM
                </div>
              </div>
            </div>

            {/* Seal 3: DPDP Act 2023 */}
            <div className="w-full max-w-[185px] md:w-auto md:max-w-none flex items-center gap-3 text-[#5E5D59] hover:text-[#171717] transition-colors dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]">
              <ShieldCheck className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 stroke-[1.6]" aria-hidden="true" />
              <div className="leading-none">
                <div className="text-lg sm:text-xl font-extrabold tracking-tight uppercase">
                  DPDP 2023
                </div>
                <div className="mt-1 text-[10.5px] sm:text-xs font-semibold tracking-wider uppercase opacity-80">
                  PRIVACY BY DESIGN
                </div>
              </div>
            </div>

            {/* Seal 4: Local WASM & ONNX */}
            <div className="w-full max-w-[185px] md:w-auto md:max-w-none flex items-center gap-3 text-[#5E5D59] hover:text-[#171717] transition-colors dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]">
              <Cpu className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 stroke-[1.6]" aria-hidden="true" />
              <div className="leading-none">
                <div className="text-lg sm:text-xl font-extrabold tracking-tight uppercase">
                  LOCAL AI
                </div>
                <div className="mt-1 text-[10.5px] sm:text-xs font-semibold tracking-wider uppercase opacity-80">
                  WASM · ONNX ENGINE
                </div>
              </div>
            </div>
          </div>

          <div className="mt-9 text-center">
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick(e, () => onNavigatePage?.('privacy'))}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5D59] underline decoration-[#D6D3C9] underline-offset-4 hover:text-[#C84B31] hover:decoration-[#C84B31] transition-colors dark:text-[#9D9B95] dark:decoration-[#2E2E2B]"
            >
              <span>How zero-upload processing works</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <footer className="relative z-20 bg-[#141413] text-[#9D9B95] border-t border-[#2A2A27] pt-12 pb-8 sm:pt-14 sm:pb-10 select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Grid: Balanced 4-Column Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 mb-10">
          {/* COLUMN 1: Brand & Identity */}
          <div className="md:col-span-5 lg:col-span-5 space-y-5">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, onGoHome)}
              className="flex items-center gap-2 cursor-pointer select-none group w-fit focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] rounded-[6px]"
              title="FileWala Tool Home"
              aria-label="FileWala Tool Home"
            >
              <picture className="shrink-0 flex items-center">
                <source srcSet="/logo.webp?v=11" type="image/webp" />
                <img
                  src="/logo.png?v=11"
                  alt="FileWalaTool Logo"
                  width={34}
                  height={34}
                  draggable={false}
                  className="w-8 h-8 object-contain select-none shrink-0"
                />
              </picture>

              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[19px] font-bold tracking-[-0.035em] text-[#F5F4F0]">
                  FileWala
                </span>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[1px] bg-[#3A3A36]"
                />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C84B31]">
                  TOOL
                </span>
              </span>
            </a>

            <p className="text-xs leading-relaxed text-[#9D9B95] max-w-sm">
              Private, fast, and 100% in-browser file utilities. Your sensitive
              documents and photos are processed locally and never touch any
              server.
            </p>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] font-mono text-[11px] text-[#E7E5DF]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C84B31] shrink-0" />
              <span>100% Client-Side · Zero Server Uploads</span>
            </div>
          </div>

          {/* COLUMN 2: Tool Categories */}
          <div className="md:col-span-2 lg:col-span-2 space-y-4">
            <h4 className="font-mono font-semibold uppercase tracking-widest text-[11px] text-[#F5F4F0]">
              Tools
            </h4>
            <ul className="space-y-3 text-xs">
              <li>
                <a
                  href="/image-tools"
                  onClick={(e) =>
                    handleLinkClick(e, () => onSelectSection('image-tools'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Image Tools</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pdf-tools"
                  onClick={(e) =>
                    handleLinkClick(e, () => onSelectSection('pdf-tools'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>PDF Tools</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/document-tools"
                  onClick={(e) =>
                    handleLinkClick(e, () => onSelectSection('document-tools'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Govt &amp; Exam Forms</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/convert-tools"
                  onClick={(e) =>
                    handleLinkClick(e, () => onSelectSection('convert'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Format Converter</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
            </ul>
          </div>

          {/* COLUMN 3: Important Pages */}
          <div className="md:col-span-3 lg:col-span-3 space-y-4">
            <h4 className="font-mono font-semibold uppercase tracking-widest text-[11px] text-[#F5F4F0]">
              Important Pages
            </h4>
            <ul className="space-y-3 text-xs">
              <li>
                <a
                  href="/about"
                  onClick={(e) =>
                    handleLinkClick(e, () => onNavigatePage?.('about'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>About Us</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) =>
                    handleLinkClick(e, () => onNavigatePage?.('contact'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Contact Us</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/privacy"
                  onClick={(e) =>
                    handleLinkClick(e, () => onNavigatePage?.('privacy'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Privacy Policy</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) =>
                    handleLinkClick(e, () => onNavigatePage?.('terms'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Terms &amp; Conditions</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/disclaimer"
                  onClick={(e) =>
                    handleLinkClick(e, () => onNavigatePage?.('disclaimer'))
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Disclaimer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
            </ul>
          </div>

          {/* COLUMN 4: Popular Direct Tools */}
          <div className="md:col-span-2 lg:col-span-2 space-y-4">
            <h4 className="font-mono font-semibold uppercase tracking-widest text-[11px] text-[#F5F4F0]">
              Popular
            </h4>
            <ul className="space-y-3 text-xs">
              <li>
                <a
                  href="/upsc-photo-maker"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('document-tools', 'upsc-photo-maker')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>UPSC Photo</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pan-photo-resize"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('document-tools', 'pan-photo-resize')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>PAN Resizer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/bg-remover"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('image-tools', 'bg-remover')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>BG Remover</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/face-enhancer"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('image-tools', 'face-enhancer')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Face Enhancer</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/image-to-text"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('image-tools', 'image-to-text')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>Image to Text</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
              <li>
                <a
                  href="/pdf-to-text"
                  onClick={(e) =>
                    handleLinkClick(e, () =>
                      onSelectSection('pdf-tools', 'pdf-to-text')
                    )
                  }
                  className="transition-colors duration-150 cursor-pointer flex items-center justify-between group text-[#9D9B95] hover:text-[#F5F4F0]"
                >
                  <span>PDF to Text</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5E5D59] group-hover:text-[#C84B31] transition-colors" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* BOTTOM BAR */}
        <div className="pt-6 border-t border-[#2A2A27] flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-8 text-xs text-[#7C7A74]">
          <p>© 2024–{new Date().getFullYear()} FileWalaTool. All rights reserved.</p>

          <a
            href="https://naizon.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-xs text-[#9D9B95] hover:text-[#F5F4F0] transition-colors no-underline"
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
            <span className="text-[#F5F4F0] font-semibold tracking-wide">
              Naizon
            </span>
          </a>

          <div className="flex items-center gap-2">
            {onOpenShortcutsHelp && (
              <button
                type="button"
                onClick={onOpenShortcutsHelp}
                className="hidden md:inline-flex items-center gap-2 px-2.5 h-8 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] text-[#9D9B95] hover:text-[#F5F4F0] hover:border-[#44443F] text-xs transition-colors cursor-pointer mr-1"
                title="Keyboard Shortcuts (?)"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Shortcuts</span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] bg-[#141413] border border-[#2A2A27] text-[#9D9B95]">
                  ?
                </kbd>
              </button>
            )}

            <a
              href="https://linkedin.com/in/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] text-[#9D9B95] hover:text-[#F5F4F0] hover:border-[#44443F] flex items-center justify-center transition-colors cursor-pointer"
              title="LinkedIn"
              aria-label="LinkedIn profile"
            >
              <Linkedin className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://instagram.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] text-[#9D9B95] hover:text-[#F5F4F0] hover:border-[#44443F] flex items-center justify-center transition-colors cursor-pointer"
              title="Instagram"
              aria-label="Instagram profile"
            >
              <Instagram className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://github.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] text-[#9D9B95] hover:text-[#F5F4F0] hover:border-[#44443F] flex items-center justify-center transition-colors cursor-pointer"
              title="GitHub"
              aria-label="GitHub profile"
            >
              <Github className="w-3.5 h-3.5" />
            </a>

            <a
              href="https://www.reddit.com/r/filewalatool/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-[6px] border border-[#2A2A27] bg-[#1B1B19] text-[#9D9B95] hover:text-[#C84B31] hover:border-[#C84B31]/50 flex items-center justify-center transition-colors cursor-pointer"
              title="Reddit Community (r/filewalatool)"
              aria-label="Reddit Community (r/filewalatool)"
            >
              <RedditIcon className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
    </>
  );
};
