'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { ALL_TOOLS, type ToolItem } from '../../core/toolsData';
import { checkIsAdmin } from '../../core/authStorage';
import { useTheme } from '../../core/themeContext';
import { getCategoryRouteUrl, getToolRouteUrl } from '../../core/urlRoutes';
import { UserAvatar } from '../ui/UserAvatar';

export type MainNavSection =
  | 'image-tools'
  | 'pdf-tools'
  | 'convert'
  | 'document-tools';

export interface NavbarUser {
  email?: string;
  name?: string;
  avatarUrl?: string;
  role?: string;
}

export interface NavbarProps {
  activeSection: MainNavSection | null;
  activeToolId?: string;
  onSelectSection: (section: MainNavSection, subToolId?: string) => void;
  onGoHome: () => void;
  currentUser?: NavbarUser | null;
  onOpenSignIn?: () => void;
  onSignOut?: () => void;
  onOpenAccountSettings?: () => void;
  onOpenAdmin?: () => void;
  onOpenPrivacyModal?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcutsHelp?: () => void;
  onOpenRecentFiles?: () => void;
  onNavigatePage?: (
    page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'admin'
  ) => void;
}

interface NavCategoryDef {
  id: MainNavSection;
  label: string;
}

const NAV_CATEGORIES: readonly NavCategoryDef[] = [
  { id: 'document-tools', label: 'Exam Forms' },
  { id: 'image-tools', label: 'Images' },
  { id: 'pdf-tools', label: 'PDF' },
  { id: 'convert', label: 'Converters' },
] as const;

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  activeToolId,
  onSelectSection,
  onGoHome,
  currentUser,
  onOpenSignIn,
  onSignOut,
  onOpenAccountSettings,
  onOpenAdmin,
  onOpenCommandPalette,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [localDark, setLocalDark] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<MainNavSection | null>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const navContainerRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDark = theme === 'dark' || localDark;
  const isAdmin = Boolean(
    currentUser && checkIsAdmin(currentUser.email || '', currentUser.role)
  );

  const toolsBySection = useMemo(() => {
    const map: Record<MainNavSection, ToolItem[]> = {
      'document-tools': [],
      'image-tools': [],
      'pdf-tools': [],
      convert: [],
    };
    for (const tool of ALL_TOOLS) {
      if (tool.category in map) {
        map[tool.category as MainNavSection].push(tool);
      }
    }
    return map;
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setLocalDark(document.documentElement.classList.contains('dark'));
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) {
        clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  const clearHoverTimer = useCallback(() => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const handleCategoryMouseEnter = useCallback(
    (categoryId: MainNavSection) => {
      clearHoverTimer();
      setIsUserMenuOpen(false);
      setOpenDropdown(categoryId);
    },
    [clearHoverTimer]
  );

  const handleCategoryMouseLeave = useCallback(() => {
    clearHoverTimer();
    hoverCloseTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 120);
  }, [clearHoverTimer]);

  const handleToggleTheme = useCallback(() => {
    toggleTheme();
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      const nextDark = !root.classList.contains('dark');
      root.classList.toggle('dark', nextDark);
      root.classList.toggle('light', !nextDark);
      setLocalDark(nextDark);
    }
  }, [toggleTheme]);

  // Subtle translucent surface only after scrolling
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 4);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    if (!openDropdown && !isUserMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        openDropdown &&
        navContainerRef.current &&
        !navContainerRef.current.contains(target)
      ) {
        setOpenDropdown(null);
      }
      if (
        isUserMenuOpen &&
        userMenuRef.current &&
        !userMenuRef.current.contains(target)
      ) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [openDropdown, isUserMenuOpen]);

  // Global keyboard shortcuts: `/` or `Cmd/Ctrl+K` opens search; `Esc` closes drawers/popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openDropdown) {
          setOpenDropdown(null);
          return;
        }
        if (isUserMenuOpen) {
          setIsUserMenuOpen(false);
          return;
        }
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isTypingTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenDropdown(null);
        setIsUserMenuOpen(false);
        setMobileMenuOpen(false);
        onOpenCommandPalette?.();
        return;
      }

      if (
        e.key === '/' &&
        !isTypingTarget &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setOpenDropdown(null);
        setIsUserMenuOpen(false);
        setMobileMenuOpen(false);
        onOpenCommandPalette?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [openDropdown, isUserMenuOpen, mobileMenuOpen, onOpenCommandPalette]);

  // Lock body scroll & move focus into mobile drawer when opened
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    mobileCloseBtnRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const handleSelectTool = useCallback(
    (e: React.MouseEvent, section: MainNavSection, subToolId?: string) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      clearHoverTimer();
      setOpenDropdown(null);
      setIsUserMenuOpen(false);
      setMobileMenuOpen(false);
      onSelectSection(section, subToolId);
    },
    [clearHoverTimer, onSelectSection]
  );

  const handleGoHome = useCallback(
    (e: React.MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      clearHoverTimer();
      setOpenDropdown(null);
      setIsUserMenuOpen(false);
      setMobileMenuOpen(false);
      onGoHome();
    },
    [clearHoverTimer, onGoHome]
  );

  return (
    <>
      <header
        ref={navContainerRef}
        className={`sticky top-0 z-40 w-full border-b border-[#E2E0D8] dark:border-[#2A2A27] transition-colors duration-150 ${
          isScrolled
            ? 'bg-[#F5F4F0]/90 dark:bg-[#161615]/90 backdrop-blur-sm'
            : 'bg-[#F5F4F0] dark:bg-[#161615]'
        }`}
      >
        <div className="mx-auto flex h-16 sm:h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1 (Left): Brand Logo + FileWalaTool Wordmark + Spec Badge */}
          <div className="flex shrink-0 items-center gap-2.5">
            <a
              href="/"
              onClick={handleGoHome}
              title="FileWala Tool - Free In-Browser File Utilities"
              aria-label="FileWala Tool Home"
              className="group flex items-center gap-2 cursor-pointer shrink-0 select-none py-1 rounded-[6px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31]"
            >
              <picture className="shrink-0 flex items-center">
                <source srcSet="/logo.webp?v=11" type="image/webp" />
                <img
                  src="/logo.png?v=11"
                  alt="FileWalaTool Logo"
                  width={32}
                  height={32}
                  draggable={false}
                  className="w-7 h-7 sm:w-8 sm:h-8 object-contain select-none shrink-0 transition-transform duration-150 group-hover:scale-105"
                />
              </picture>

              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[18px] sm:text-[19px] font-bold tracking-[-0.035em] text-[#171717] dark:text-[#F5F4F0]">
                  FileWala
                </span>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[1px] bg-[#D5D2C8] dark:bg-[#3A3A36]"
                />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C84B31]">
                  TOOL
                </span>
              </span>
            </a>
          </div>

          {/* Zone 2 (Center / Left-adjacent): 4 Editorial Category Links (Hover + Click) */}
          <nav
            aria-label="Primary categories"
            className="hidden md:flex flex-1 items-center gap-1 pl-2 lg:pl-4"
          >
            {NAV_CATEGORIES.map((category) => {
              const isActive = activeSection === category.id;
              const isOpen = openDropdown === category.id;
              const popoverId = `nav-popover-${category.id}`;
              const items = toolsBySection[category.id] || [];

              return (
                <div
                  key={category.id}
                  className="relative"
                  onMouseEnter={() => handleCategoryMouseEnter(category.id)}
                  onMouseLeave={handleCategoryMouseLeave}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    aria-controls={popoverId}
                    onClick={() =>
                      setOpenDropdown((prev) =>
                        prev === category.id ? null : category.id
                      )
                    }
                    className={`relative flex h-16 sm:h-[68px] items-center gap-1.5 whitespace-nowrap px-3 lg:px-3.5 text-[15px] lg:text-[16px] font-bold tracking-[-0.015em] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] ${
                      isActive || isOpen
                        ? 'text-[#171717] dark:text-[#F5F4F0]'
                        : 'text-[#5E5D59] hover:text-[#171717] dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]'
                    }`}
                  >
                    <span>{category.label}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 text-[#5E5D59] transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#C84B31]' : ''
                      }`}
                    />
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[2px] bg-[#C84B31]"
                      />
                    )}
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full -mt-1 pt-1 z-50">
                      <div
                        id={popoverId}
                        role="menu"
                        aria-label={`${category.label} tools`}
                        className={`rounded-lg border border-[#D6D3C9] bg-[#FFFFFF] py-1 shadow-xl shadow-black/[0.08] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:shadow-black/50 ${
                          items.length > 7 ? 'w-[470px]' : 'w-72'
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-[#E2E0D8] px-3 py-1.5 dark:border-[#2E2E2B]">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5E5D59] dark:text-[#9D9B95]">
                            {category.label}
                          </span>
                          <a
                            href={getCategoryRouteUrl(category.id)}
                            onClick={(e) => handleSelectTool(e, category.id)}
                            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#C84B31] hover:underline"
                          >
                            View all
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>

                        <ul
                          className={`max-h-[65vh] overflow-y-auto ${
                            items.length > 7
                              ? 'grid grid-cols-2 gap-x-1 gap-y-0.5 p-1.5'
                              : 'space-y-0.5 p-1.5'
                          }`}
                        >
                          {items.map((tool) => {
                            const isCurrentTool = activeToolId === tool.id;
                            return (
                              <li key={tool.id} role="none">
                                <a
                                  role="menuitem"
                                  href={getToolRouteUrl(
                                    tool.actionSection as MainNavSection,
                                    tool.subToolId
                                  )}
                                  onClick={(e) =>
                                    handleSelectTool(
                                      e,
                                      tool.actionSection as MainNavSection,
                                      tool.subToolId
                                    )
                                  }
                                  className={`group/item flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13.5px] font-medium tracking-[-0.01em] transition-colors ${
                                    isCurrentTool
                                      ? 'bg-[#F5F4F0] font-semibold text-[#171717] dark:bg-[#2A2A27] dark:text-[#F5F4F0]'
                                      : 'text-[#3A3936] hover:bg-[#F5F4F0] hover:text-[#171717] dark:text-[#C5C3BC] dark:hover:bg-[#2A2A27] dark:hover:text-[#F5F4F0]'
                                  }`}
                                >
                                  <span className="truncate">{tool.name}</span>
                                  {isCurrentTool ? (
                                    <span
                                      aria-hidden="true"
                                      className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C84B31]"
                                    />
                                  ) : (
                                    <ArrowUpRight
                                      className="ml-2 h-3.5 w-3.5 shrink-0 text-[#5E5D59] opacity-0 transition-opacity duration-150 group-hover/item:opacity-100"
                                      aria-hidden="true"
                                    />
                                  )}
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Zone 3 (Right): Search + Theme Toggle + Login / Account */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop Inline Search Trigger */}
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(null);
                setIsUserMenuOpen(false);
                onOpenCommandPalette?.();
              }}
              aria-label="Search tools (Cmd+K or /)"
              className="hidden md:inline-flex h-8 items-center gap-2 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 text-[13px] tracking-[-0.01em] text-[#5E5D59] transition-colors hover:border-[#C9C6BC] hover:text-[#171717] cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#9D9B95] dark:hover:border-[#44443F] dark:hover:text-[#F5F4F0]"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Search tools</span>
              <kbd className="ml-1 rounded-[4px] border border-[#E2E0D8] bg-[#F5F4F0] px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-[#5E5D59] dark:border-[#32322E] dark:bg-[#161615] dark:text-[#9D9B95]">
                ⌘K
              </kbd>
            </button>

            {/* Mobile Search Icon Button */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCommandPalette?.();
              }}
              aria-label="Search tools"
              className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] transition-colors hover:border-[#C9C6BC] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#F5F4F0]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Desktop 32x32 Theme Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#5E5D59] transition-colors hover:border-[#C9C6BC] hover:text-[#171717] cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#9D9B95] dark:hover:text-[#F5F4F0]"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Login / User Account Menu */}
            {currentUser ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    setIsUserMenuOpen((prev) => !prev);
                  }}
                  aria-label="User account menu"
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-2 text-[13px] font-medium text-[#171717] transition-colors hover:border-[#C9C6BC] cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#F5F4F0]"
                >
                  <UserAvatar
                    src={currentUser.avatarUrl}
                    name={currentUser.name}
                    size="xs"
                  />
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {currentUser.name || 'Account'}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#5E5D59] transition-transform duration-150 ${
                      isUserMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isUserMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account options"
                    className="absolute right-0 top-full mt-1.5 w-60 rounded-[6px] border border-[#E2E0D8] bg-[#F5F4F0] py-1.5 z-50 dark:border-[#2E2E2B] dark:bg-[#1B1B19]"
                  >
                    <div className="flex items-center gap-2.5 border-b border-[#E2E0D8] px-3 py-2 dark:border-[#2E2E2B]">
                      <UserAvatar
                        src={currentUser.avatarUrl}
                        name={currentUser.name}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[13.5px] font-semibold text-[#171717] dark:text-[#F5F4F0]">
                            {currentUser.name || 'User'}
                          </p>
                          {isAdmin && (
                            <span className="shrink-0 rounded-[4px] border border-[#E2E0D8] px-1 py-0.5 font-mono text-[9px] font-medium uppercase text-[#5E5D59] dark:border-[#2E2E2B] dark:text-[#9D9B95]">
                              Admin
                            </span>
                          )}
                        </div>
                        {currentUser.email && (
                          <p className="truncate text-[11.5px] text-[#5E5D59] dark:text-[#9D9B95]">
                            {currentUser.email}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="py-1">
                      {isAdmin && onOpenAdmin && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            onOpenAdmin();
                          }}
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13.5px] font-medium text-[#171717] hover:bg-[#EAE8E1] dark:text-[#F5F4F0] dark:hover:bg-[#262623] cursor-pointer"
                        >
                          <LayoutDashboard
                            className="h-4 w-4 text-[#5E5D59]"
                            aria-hidden="true"
                          />
                          <span>Admin Panel</span>
                        </button>
                      )}

                      {onOpenAccountSettings && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            onOpenAccountSettings();
                          }}
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13.5px] font-medium text-[#171717] hover:bg-[#EAE8E1] dark:text-[#F5F4F0] dark:hover:bg-[#262623] cursor-pointer"
                        >
                          <Settings
                            className="h-4 w-4 text-[#5E5D59]"
                            aria-hidden="true"
                          />
                          <span>Account Settings</span>
                        </button>
                      )}

                      {onSignOut && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            onSignOut();
                          }}
                          className="flex w-full items-center gap-2.5 border-t border-[#E2E0D8] px-3 py-2 mt-1 text-left text-[13.5px] font-medium text-[#C84B31] hover:bg-[#EAE8E1] dark:border-[#2E2E2B] dark:hover:bg-[#262623] cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          <span>Sign Out</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              onOpenSignIn && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown(null);
                    onOpenSignIn();
                  }}
                  className="inline-flex h-8 items-center justify-center rounded-[6px] border border-[#171717] bg-[#171717] px-3 text-[13px] font-semibold tracking-[-0.01em] text-[#F5F4F0] transition-colors hover:bg-[#2E2E2B] cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#F5F4F0] dark:bg-[#F5F4F0] dark:text-[#171717] dark:hover:bg-[#E2E0D8]"
                >
                  Sign In
                </button>
              )
            )}

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation index"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] transition-colors hover:border-[#C9C6BC] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#F5F4F0]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Full-Height Index Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Tool index navigation"
          className="fixed inset-0 z-50 flex flex-col bg-[#F5F4F0] text-[#171717] dark:bg-[#161615] dark:text-[#F5F4F0] md:hidden"
        >
          {/* Drawer Header */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E2E0D8] px-4 dark:border-[#2A2A27]">
            <div className="flex items-center gap-2 select-none">
              <picture className="shrink-0 flex items-center">
                <source srcSet="/logo.webp?v=11" type="image/webp" />
                <img
                  src="/logo.png?v=11"
                  alt="FileWalaTool Logo"
                  width={28}
                  height={28}
                  draggable={false}
                  className="w-7 h-7 object-contain select-none shrink-0"
                />
              </picture>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="text-[17px] font-bold tracking-[-0.035em] text-[#171717] dark:text-[#F5F4F0]">
                  FileWala
                </span>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[1px] bg-[#D5D2C8] dark:bg-[#3A3A36]"
                />
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#C84B31]">
                  TOOL
                </span>
              </span>
            </div>

            <button
              ref={mobileCloseBtnRef}
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation index"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] text-[#171717] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C84B31] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#F5F4F0]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Drawer Scrollable Index */}
          <div className="flex-1 overflow-y-auto px-4 py-5">
            <div className="space-y-6">
              {NAV_CATEGORIES.map((category) => {
                const items = toolsBySection[category.id] || [];

                return (
                  <section
                    key={category.id}
                    aria-labelledby={`mob-cat-${category.id}`}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-[#E2E0D8] pb-1.5 dark:border-[#2A2A27]">
                      <h2
                        id={`mob-cat-${category.id}`}
                        className="text-[15px] font-bold tracking-[-0.01em] text-[#171717] dark:text-[#F5F4F0]"
                      >
                        {category.label}
                      </h2>
                      <a
                        href={getCategoryRouteUrl(category.id)}
                        onClick={(e) => handleSelectTool(e, category.id)}
                        className="text-[12.5px] font-semibold text-[#C84B31] hover:underline"
                      >
                        View all
                      </a>
                    </div>

                    <ul className="grid grid-cols-1 divide-y divide-[#E2E0D8]/60 dark:divide-[#2A2A27]/60">
                      {items.map((tool) => {
                        const isCurrentTool = activeToolId === tool.id;
                        return (
                          <li key={tool.id}>
                            <a
                              href={getToolRouteUrl(
                                tool.actionSection as MainNavSection,
                                tool.subToolId
                              )}
                              onClick={(e) =>
                                handleSelectTool(
                                  e,
                                  tool.actionSection as MainNavSection,
                                  tool.subToolId
                                )
                              }
                              className={`flex items-center justify-between py-2.5 text-[15px] font-medium tracking-[-0.01em] ${
                                isCurrentTool
                                  ? 'font-semibold text-[#C84B31]'
                                  : 'text-[#171717] dark:text-[#E7E5DF]'
                              }`}
                            >
                              <span>{tool.name}</span>
                              <ArrowUpRight
                                className="h-4 w-4 text-[#5E5D59] dark:text-[#9D9B95]"
                                aria-hidden="true"
                              />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E2E0D8] px-4 py-3 dark:border-[#2A2A27]">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5E5D59] dark:text-[#9D9B95]">
              Naizon.in · Client-Side
            </span>

            <div className="flex items-center gap-2">
              {!currentUser && onOpenSignIn && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSignIn();
                  }}
                  className="inline-flex h-8 items-center rounded-[6px] border border-[#171717] bg-[#171717] px-3 text-[12px] font-semibold text-[#F5F4F0] dark:border-[#F5F4F0] dark:bg-[#F5F4F0] dark:text-[#171717]"
                >
                  Sign In
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#E2E0D8] bg-[#FAF9F6] px-2.5 text-[12px] font-medium text-[#171717] dark:border-[#2E2E2B] dark:bg-[#1E1E1C] dark:text-[#F5F4F0]"
              >
                {isDark ? (
                  <>
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
