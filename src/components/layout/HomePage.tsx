'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  ShieldCheck,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  Clock,
  ChevronDown,
} from 'lucide-react';
import {
  ALL_TOOLS,
  CATEGORIES_CONFIG,
  ToolCategory,
  searchTools,
} from '../../core/toolsData';
import { useTheme } from '../../core/themeContext';
import { useLanguage } from '../../core/languageContext';
import { useFileTransfer } from '../../core/fileTransferContext';
import { revokeAllSafeObjectURLs } from '../../utils/memory';
import { clearRecentFiles, clearPendingReProcess } from '../../utils/recentFiles';
import { getCategoryRouteUrl } from '../../core/urlRoutes';
import { ToolCategoryFilter } from '../tools/ToolCategoryFilter';
import { ToolGrid } from '../tools/ToolGrid';
import { GovtToolsSeoGuide } from '../seo/GovtToolsSeoGuide';
import { CategoryHubGuide } from '../seo/CategoryHubGuide';
import { AppRatingBand } from './AppRatingBand';

interface HomePageProps {
  selectedCategory?: ToolCategory;
  onSelectCategory?: (category: ToolCategory) => void;
  onLaunchTool: (
    section: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools',
    subToolId: string
  ) => void;
  onOpenPrivacyModal?: () => void;
  onOpenCommandPalette?: () => void;
  onNavigatePage?: (page: 'about' | 'disclaimer' | 'terms' | 'contact') => void;
  currentPath?: string;
}

export const HomePage: React.FC<HomePageProps> = ({
  selectedCategory = 'all',
  onSelectCategory,
  onLaunchTool,
  onOpenCommandPalette,
  onNavigatePage,
  currentPath,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ToolCategory>(selectedCategory || 'all');
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { tToolName, tToolDesc, language } = useLanguage();

  const { setPendingFiles, setActiveWorkingImage } = useFileTransfer();

  // Clear all in-memory and locally cached files whenever user returns to Home Page
  useEffect(() => {
    const clearAll = () => {
      setPendingFiles(null);
      setActiveWorkingImage(null);
      revokeAllSafeObjectURLs();
      clearRecentFiles();
      clearPendingReProcess();
    };
    clearAll();

    const onGoHome = () => {
      setActiveCategory('all');
      setSearchQuery('');
      clearAll();
      try {
        window.history.replaceState(null, '', '/');
      } catch { }
    };

    window.addEventListener('fwt:go-home', onGoHome);
    return () => window.removeEventListener('fwt:go-home', onGoHome);
  }, [setPendingFiles, setActiveWorkingImage]);

  // Synchronize internal category state with external prop changes
  useEffect(() => {
    if (selectedCategory) {
      setActiveCategory(selectedCategory);
    }
  }, [selectedCategory]);

  // Instant 0ms category switch: updates state + URL bar without unmounting or scroll jump
  const handleCategoryChange = (cat: ToolCategory) => {
    setActiveCategory(cat);
    try {
      const newUrl = cat === 'all' ? '/' : getCategoryRouteUrl(cat);
      window.history.replaceState(null, '', newUrl);
    } catch { }
    onSelectCategory?.(cat);
  };

  // Friendly time-aware greeting (computed client-side after mount to prevent SSR/hydration mismatch)
  const [clientHour, setClientHour] = useState<number | null>(null);
  useEffect(() => {
    setClientHour(new Date().getHours());
  }, []);

  const greeting = useMemo(() => {
    if (clientHour === null) {
      return language === 'hi' ? 'नमस्ते' : 'Welcome';
    }
    if (language === 'hi') {
      if (clientHour < 12) return 'सुप्रभात';
      if (clientHour < 17) return 'नमस्ते';
      return 'शुभ संध्या';
    } else {
      if (clientHour < 12) return 'Good morning';
      if (clientHour < 17) return 'Good afternoon';
      return 'Good evening';
    }
  }, [language, clientHour]);

  const isToolsDirectory = currentPath?.replace(/\/$/, '') === '/tools';

  const heroContent = useMemo(() => {
    if (isToolsDirectory) {
      return {
        tag: language === 'hi' ? 'फ़ाइलवाला टूल्स डायरेक्टरी' : 'All Tools Directory · Client-Side Suite',
        title: language === 'hi' ? (
          <>
            फ़ाइलवाला टूल्स डायरेक्टरी — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">सभी मुफ़्त टूल्स</span>
          </>
        ) : (
          <>
            All File &amp; Image Tools <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">Directory</span>
          </>
        ),
        desc: language === 'hi'
          ? 'सभी इमेज ऑप्टिमाइज़र, PDF टूल्स, फॉर्मेट कन्वर्टर और सरकारी फॉर्म फोटो रिसाइज़र का पूरा इंडेक्स। शून्य सर्वर अपलोड।'
          : 'Complete searchable catalog of client-side file tools. Zero server uploads.',
      };
    }

    if (activeCategory === 'image-tools') {
      return {
        tag: language === 'hi' ? 'इमेज ऑप्टिमाइज़र व क्रिएटिव सुइट' : 'Image Optimizers & Creative Suite',
        title: language === 'hi' ? (
          <>
            मुफ़्त ऑनलाइन इमेज टूल्स — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">फोटो कंप्रेसर व रिसाइज़र</span>
          </>
        ) : (
          <>
            Free In-Browser Image Tools &amp; <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">Photo Optimizers</span>
          </>
        ),
        desc: language === 'hi'
          ? 'फोटो का साइज़ (KB) कम करें, पिक्सल बदलें, क्रॉप करें और वाटरमार्क लगाएं — 100% ऑन-डिवाइस प्राइवेसी।'
          : 'Compress image size, resize pixel dimensions, crop, and convert photos directly in your browser with zero cloud uploads.',
      };
    }

    if (activeCategory === 'pdf-tools') {
      return {
        tag: language === 'hi' ? 'PDF दस्तावेज़ टूल्स' : 'PDF Document Utilities',
        title: language === 'hi' ? (
          <>
            प्राइवेट ऑनलाइन PDF टूल्स — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">मर्ज, कंप्रेस व कन्वर्ट</span>
          </>
        ) : (
          <>
            Private In-Browser PDF Tools &amp; <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">Document Utilities</span>
          </>
        ),
        desc: language === 'hi'
          ? 'PDF फाइलों को जोड़ें, कंप्रेस करें, स्प्लिट करें और रोटेट करें — संवेदनशील दस्तावेज़ आपके डिवाइस में ही सुरक्षित रहते हैं।'
          : 'Merge, compress, split, rotate, and convert PDFs directly in your browser with zero server uploads.',
      };
    }

    if (activeCategory === 'convert') {
      return {
        tag: language === 'hi' ? 'इमेज फॉर्मेट कन्वर्टर' : 'Image Format Converters & Codecs',
        title: language === 'hi' ? (
          <>
            फास्ट इमेज फॉर्मेट कन्वर्टर — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">WebP, PNG, JPG व HEIC</span>
          </>
        ) : (
          <>
            Fast Client-Side Format Converters — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">HEIC, WebP, PNG &amp; JPG</span>
          </>
        ),
        desc: language === 'hi'
          ? 'iPhone (HEIC) फोटो, WebP, PNG, JPG और AVIF को बिना किसी सीमा के तुरंत कन्वर्ट करें। 100% क्लाइंट-साइड।'
          : 'Convert between HEIC/iPhone, WebP, JPG, PNG, and AVIF formats instantly in your browser without uploading to any server.',
      };
    }

    if (activeCategory === 'document-tools') {
      return {
        tag: language === 'hi' ? 'सरकारी फॉर्म्स व परीक्षा टूल्स' : 'Govt & Exam Portal Compliance',
        title: language === 'hi' ? (
          <>
            सरकारी फॉर्म फोटो व साइन रिसाइज़र — <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">UPSC, SSC व पैन कार्ड</span>
          </>
        ) : (
          <>
            Indian Government Document &amp; <span className="text-zinc-950 dark:text-white underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-4">Photo Resizer Suite</span>
          </>
        ),
        desc: language === 'hi'
          ? 'UPSC (नाम व तारीख स्टैम्प), SSC, पैन कार्ड और पासपोर्ट सेवा के लिए सही 200 DPI और 20KB-50KB साइज़ में फोटो-साइन तैयार करें।'
          : 'Format exam photos and signatures to official Indian government portal standards (Protean NSDL, UTIITSL, Passport Seva, UPSC, SSC).',
      };
    }

    // Default: Home Page ('/')
    return {
      tag: `${greeting} · ${language === 'hi' ? '100% प्राइवेट व क्लाइंट-साइड सुइट' : '100% Private Client-Side Suite'}`,
      title: language === 'hi' ? (
        <>
          मुफ़्त ऑनलाइन फ़ाइल व इमेज टूल्स
        </>
      ) : (
        <>
          Free Online File &amp; Image Tools
        </>
      ),
      desc: language === 'hi'
        ? 'फ़ोटो और फाइलों को कंप्रेस, कन्वर्ट, रिसाइज़ और मैनेज करें — एक ही जगह पर।'
        : 'Compress, convert, resize and manage your files in one place.',
    };
  }, [isToolsDirectory, activeCategory, language, greeting]);

  // Detect macOS for keyboard shortcut hints (⌘K vs Ctrl+K)
  const isMac = useMemo(() => {
    return typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent);
  }, []);

  // Filter and rank tools using canonical search algorithm
  // When user actively types a query, search globally across all categories
  // so a query like "upsc" or "compress" always finds the tool regardless of the currently clicked tab!
  const isSearching = searchQuery.trim().length > 0;
  const filteredTools = useMemo(() => {
    return searchTools(
      ALL_TOOLS,
      searchQuery,
      isSearching ? 'all' : activeCategory
    );
  }, [activeCategory, searchQuery, isSearching]);

  const activeCategoryMeta = useMemo(() => {
    return CATEGORIES_CONFIG.find((c) => c.id === activeCategory) || CATEGORIES_CONFIG[0];
  }, [activeCategory]);

  return (
    <div className="w-full flex flex-col items-center bg-[#F5F4F0] dark:bg-[#161615] text-[#171717] dark:text-[#F5F4F0]">
      {/* =========================================================================
          HERO SECTION (Editorial Index Utility Hero)
      ========================================================================= */}
      <section className="relative w-full border-b border-[#E2E0D8] dark:border-[#2A2A27] h-[308px] sm:h-[320px] flex items-center overflow-hidden">
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center w-full">
          {/* Mono Spec Eyebrow */}
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#5E5D59] dark:text-[#9D9B95] mb-3 truncate">
            {heroContent.tag}
          </p>

          {/* Fixed-height Headline & Subtitle container so switching categories never shifts tools below */}
          <div className="h-[136px] sm:h-[144px] flex flex-col items-center justify-center overflow-hidden">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#171717] dark:text-[#F5F4F0] leading-tight">
              {heroContent.title}
            </h1>

            <p className="mt-2.5 text-sm sm:text-[15px] text-[#5E5D59] dark:text-[#9D9B95] max-w-2xl mx-auto leading-relaxed">
              {heroContent.desc}
            </p>
          </div>

          {/* Clean & Crisp 6px Editorial Search Bar */}
          <div className="max-w-xl mx-auto mt-5">
            <div
              className={`relative flex items-center h-11 rounded-[6px] px-3.5 border transition-colors ${isDark
                ? 'bg-[#1E1E1C] border-[#2E2E2B] focus-within:border-[#9D9B95]'
                : 'bg-[#FAF9F6] border-[#E2E0D8] focus-within:border-[#171717]'
                }`}
            >
              <Search className="w-4 h-4 shrink-0 mr-2.5 text-[#5E5D59]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchQuery('');
                }}
                placeholder={
                  language === 'hi'
                    ? 'टूल्स खोजें...'
                    : 'Search tools...'
                }
                className="w-full bg-transparent text-sm focus:outline-none text-[#171717] dark:text-[#F5F4F0] placeholder-[#5E5D59] dark:placeholder-[#9D9B95] font-normal"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 rounded-[4px] text-[#5E5D59] hover:text-[#171717] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd
                  onClick={() => onOpenCommandPalette?.()}
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#5E5D59] dark:text-[#9D9B95] bg-[#F5F4F0] dark:bg-[#161615] border border-[#E2E0D8] dark:border-[#32322E] rounded-[4px] select-none cursor-pointer hover:text-[#171717] dark:hover:text-[#F5F4F0] hover:border-[#C9C6BC] transition-colors shrink-0"
                  title={`Quick Command Palette (${isMac ? '⌘K' : 'Ctrl + K'})`}
                >
                  {isMac ? '⌘K' : 'Ctrl K'}
                </kbd>
              )}
            </div>

            {searchQuery && (
              <div className="flex items-center justify-between text-xs mt-2 px-1 text-[#5E5D59] font-mono">
                <span>
                  {filteredTools.length} tools matching "{searchQuery}"
                  {selectedCategory !== 'all' && ' (across all categories)'}
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="underline hover:text-[#171717] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            )}
          </div>

          {/* Calm, Integrated Trust Metadata */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-[#5E5D59] dark:text-[#9D9B95]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C84B31]" />
              <span>{language === 'hi' ? '100% ऑन-डिवाइस (नो क्लाउड)' : 'Zero Cloud Uploads'}</span>
            </span>
            <span className="text-[#E2E0D8] dark:text-[#2A2A27] hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#5E5D59] dark:text-[#9D9B95]" />
              <span>{language === 'hi' ? 'सिर्फ 2 सेकंड में तैयार' : '2-Second Execution'}</span>
            </span>
            <span className="text-[#E2E0D8] dark:text-[#2A2A27] hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5E5D59] dark:text-[#9D9B95]" />
              <span>{language === 'hi' ? '100% फॉर्म मंज़ूर' : 'Portal Compliant'}</span>
            </span>
          </div>
        </div>
      </section>

      {/* =========================================================
          CATEGORY NAVIGATION (Clean Segmented Tab Strip)
      ========================================================= */}
      <section className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-4 mb-6">
        <ToolCategoryFilter
          selectedCategory={activeCategory}
          onSelectCategory={handleCategoryChange}
        />
      </section>

      {/* =========================================================
          TOOL CARDS CATALOG
      ========================================================= */}
      <section className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 mb-16">
        {/* Case 1: Search Query active */}
        {searchQuery ? (
          <div>
            {filteredTools.length === 0 ? (
              <div
                className={`text-center py-16 px-4 rounded-[6px] max-w-md mx-auto border ${isDark
                  ? 'bg-[#1B1B19] border-[#2A2A27]'
                  : 'bg-[#FAF9F6] border-[#E2E0D8]'
                  }`}
              >
                <Filter className="w-8 h-8 mx-auto mb-3 text-[#5E5D59]" />
                <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F4F0]">
                  {language === 'hi' ? `"${searchQuery}" के लिए कोई टूल नहीं मिला` : `No tools found for "${searchQuery}"`}
                </h3>
                <p className="text-xs mt-1 text-[#5E5D59] dark:text-[#9D9B95]">
                  {language === 'hi'
                    ? 'जैसे: "UPSC", "SSC", "compress", "PDF merge", या "20kb" खोजें।'
                    : 'Try searching for "compress", "resize", "pdf", "heic", or "upsc".'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    handleCategoryChange('all');
                  }}
                  className="mt-4 px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[#171717] text-[#F5F4F0] dark:bg-[#F5F4F0] dark:text-[#171717] cursor-pointer transition-colors"
                >
                  {language === 'hi' ? 'सभी टूल्स देखें' : 'Show All Tools'}
                </button>
              </div>
            ) : (
              <ToolGrid
                tools={filteredTools}
                onLaunch={onLaunchTool}
                tToolName={tToolName}
                tToolDesc={tToolDesc}
              />
            )}
          </div>
        ) : (
          /* Unified Clean Tool Grid for All and Category Views - Zero Layout Shift */
          <div>
            {/* Category Semantic Heading (Preserved for Google SEO, zero visual shift) */}
            {activeCategory !== 'all' && (
              <h2 className="sr-only">
                {activeCategoryMeta.name} — {activeCategoryMeta.description}
              </h2>
            )}

            <ToolGrid
              tools={filteredTools}
              onLaunch={onLaunchTool}
              tToolName={tToolName}
              tToolDesc={tToolDesc}
            />

            {/* If Document Tools (Govt & Exam) is selected, show authoritative Portal SEO Matrix & FAQs (Collapsible) */}
            {activeCategory === 'document-tools' && (
              <details className="group mt-12 pt-6 border-t border-[#E2E0D8] dark:border-[#2A2A27] transition-all">
                <summary className="flex items-center justify-between p-4 rounded-[6px] border border-[#E2E0D8] dark:border-[#2A2A27] bg-[#FAF9F6] dark:bg-[#1B1B19] cursor-pointer list-none hover:border-[#171717] dark:hover:border-[#5E5D59] transition-colors select-none [&::-webkit-details-marker]:hidden">
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-1 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#F5F4F0] dark:bg-[#161615] text-[#C84B31] font-mono text-[11px] font-semibold">
                      SPEC
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F4F0]">
                        {language === 'hi' ? 'सरकारी पोर्टल दिशानिर्देश व परीक्षा मानक' : 'Official Government Portal Guidelines & Exam Specifications'}
                      </h3>
                      <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] font-mono">
                        {language === 'hi' ? 'विस्तृत दिशानिर्देश देखने के लिए क्लिक करें' : 'Click to expand official guidelines and portal matrices'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#5E5D59] transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <GovtToolsSeoGuide
                  onSelectTool={onLaunchTool}
                  className="mt-6 pt-2"
                />
              </details>
            )}

            {/* Category Hub Educational Guides & FAQs (Collapsible) */}
            {(activeCategory === 'image-tools' || activeCategory === 'pdf-tools' || activeCategory === 'convert') && (
              <details className="group mt-12 pt-6 border-t border-[#E2E0D8] dark:border-[#2A2A27] transition-all">
                <summary className="flex items-center justify-between p-4 rounded-[6px] border border-[#E2E0D8] dark:border-[#2A2A27] bg-[#FAF9F6] dark:bg-[#1B1B19] cursor-pointer list-none hover:border-[#171717] dark:hover:border-[#5E5D59] transition-colors select-none [&::-webkit-details-marker]:hidden">
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-1 rounded-[4px] border border-[#E2E0D8] dark:border-[#2E2E2B] bg-[#F5F4F0] dark:bg-[#161615] text-[#C84B31] font-mono text-[11px] font-semibold">
                      DOCS
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#171717] dark:text-[#F5F4F0]">
                        {language === 'hi' ? 'तकनीकी जानकारी व दिशानिर्देश' : 'Technical Specifications & Educational Guide'}
                      </h3>
                      <p className="text-xs text-[#5E5D59] dark:text-[#9D9B95] font-mono">
                        {language === 'hi' ? 'विस्तृत जानकारी देखने के लिए क्लिक करें' : 'Click to expand technical architecture and specs'}
                      </p>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#5E5D59] transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <CategoryHubGuide
                  categoryId={activeCategory}
                  onLaunchTool={onLaunchTool}
                  className="mt-6 pt-2"
                />
              </details>
            )}
          </div>
        )}
      </section>

      {/* Community Ratings & Admin-Curated Top 5 Rotating Reviews */}
      <AppRatingBand />

      {/* =========================================================
          CREATOR & BRAND TRUST STRIP (Minimal, Compact & Clean)
      ========================================================= */}
      <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 select-none border-t border-[#E2E0D8] dark:border-[#2A2A27]">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5E5D59] dark:text-[#9D9B95]">
          <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
            <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 ring-1 ring-zinc-200 dark:ring-zinc-700 bg-zinc-100 dark:bg-zinc-800">
              <img
                src="/founder-muhammad-sufiyan.webp"
                alt="Muhamd Sufiyan"
                draggable={false}
                className="w-full h-full object-cover select-none"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = "/logo.webp";
                }}
              />
            </div>
            <span className="font-medium text-zinc-800 dark:text-zinc-200">Muhamd Sufiyan</span>
            <span className="font-mono text-zinc-400">(@mdsufidev)</span>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Founder &amp; CEO of</span>
              <a
                href="https://naizon.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-zinc-900 dark:text-zinc-100 hover:text-red-600 transition-colors no-underline"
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
            </span>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>
            <span>Kushinagar, UP</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Reddit */}
            <a
              href="https://www.reddit.com/r/filewalatool/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-500 hover:text-[#FF4500] dark:text-zinc-400 dark:hover:text-[#FF4500] transition-colors"
              title="Reddit Community (r/filewalatool)"
              aria-label="Reddit Community (r/filewalatool)"
            >
              Reddit
            </a>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>

            {/* LinkedIn */}
            <a
              href="https://linkedin.com/in/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-500 hover:text-[#0A66C2] dark:text-zinc-400 dark:hover:text-[#0A66C2] transition-colors"
              title="LinkedIn (@mdsufidev)"
              aria-label="LinkedIn profile"
            >
              LinkedIn
            </a>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>

            {/* Instagram */}
            <a
              href="https://instagram.com/mdsufidev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-500 hover:text-[#ee2a7b] dark:text-zinc-400 dark:hover:text-[#ee2a7b] transition-colors"
              title="Instagram (@mdsufidev)"
              aria-label="Instagram profile"
            >
              Instagram
            </a>
            <span className="text-zinc-300 dark:text-zinc-700">•</span>

            {/* About Navigation */}
            <a
              href="/about"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onNavigatePage?.('about');
              }}
              className="font-medium text-zinc-800 dark:text-zinc-200 hover:underline flex items-center gap-1"
            >
              About
              <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Semantic SEO Keywords & Indexation (Hidden from visual UI to keep interface spotless, 100% indexed by Search Bots) */}
        <div className="sr-only">
          <h2>100% Private In-Browser File Utilities & Indian Government Form Photo Resizer</h2>
          <p>
            FileWala Tool is a fast, 100% client-side web utility suite. Resize photos and signatures for UPSC, SSC, PAN Card (Protean NSDL, UTIITSL),
            Passport Seva, merge PDF, split PDF, compress PDF, convert image formats (HEIC, WebP, PNG, JPG, AVIF), compress images to 20KB, 50KB, 100KB,
            and edit documents with zero cloud uploads. All processing executes securely in your local browser memory.
          </p>
        </div>
      </section>
    </div>
  );
};
