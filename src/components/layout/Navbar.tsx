'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  ChevronDown,
  LayoutDashboard,
  Settings,
  LogOut,
} from 'lucide-react';
import { checkIsAdmin } from '../../core/authStorage';
import { UserAvatar } from '../ui/UserAvatar';
import { useTheme } from '../../core/themeContext';
import { useLanguage } from '../../core/languageContext';
import { MasterDetailNavMenu } from '../navigation/MasterDetailNavMenu';

export type MainNavSection =
  | 'image-tools'
  | 'pdf-tools'
  | 'convert'
  | 'document-tools';

export interface NavbarProps {
  activeSection: MainNavSection | null;
  activeToolId?: string;
  onSelectSection: (section: MainNavSection, subToolId?: string) => void;
  onGoHome: () => void;
  currentUser?: any;
  onOpenSignIn?: () => void;
  onSignOut?: () => void;
  onOpenAccountSettings?: () => void;
  onOpenAdmin?: () => void;
  onOpenPrivacyModal?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcutsHelp?: () => void;
  onOpenRecentFiles?: () => void;
  onNavigatePage?: (page: 'about' | 'disclaimer' | 'terms' | 'contact' | 'admin') => void;
}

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
  const isAdmin = Boolean(currentUser && checkIsAdmin(currentUser.email, currentUser.role));
  const { language } = useLanguage();
  const [isMasterNavOpen, setIsMasterNavOpen] = useState(false);
  const [isMenuPinned, setIsMenuPinned] = useState(false);
  const [masterNavCategory, setMasterNavCategory] = useState<MainNavSection>('document-tools');
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const navContainerRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on click-outside or Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        navContainerRef.current &&
        !navContainerRef.current.contains(target)
      ) {
        setIsMasterNavOpen(false);
        setIsMenuPinned(false);
      }
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(target)
      ) {
        setIsUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMasterNavOpen(false);
        setIsMenuPinned(false);
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const openAllToolsOnHover = () => {
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setIsUserMenuOpen(false);
    setMasterNavCategory(activeSection || 'document-tools');
    setIsMasterNavOpen(true);
  };

  const closeAllToolsOnLeave = () => {
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    if (isMenuPinned) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsMasterNavOpen(false);
    }, 260);
  };

  const handleMenuMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  };

  const handleCategoryClick = (section: MainNavSection) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    setIsMasterNavOpen(false);
    setIsMenuPinned(false);
    setIsUserMenuOpen(false);
    onSelectSection(section);
  };

  const handleToggleMenu = () => {
    setIsUserMenuOpen(false);
    setMasterNavCategory(activeSection || 'document-tools');
    setIsMasterNavOpen((prev) => {
      const next = !prev;
      setIsMenuPinned(next);
      return next;
    });
  };

  const handleToggleUserMenu = () => {
    setIsMasterNavOpen(false);
    setIsMenuPinned(false);
    setIsUserMenuOpen((prev) => !prev);
  };

  return (
    <nav
      ref={navContainerRef}
      className="sticky top-0 z-50 w-full transition-colors duration-150 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 text-zinc-900 dark:text-zinc-100 backdrop-blur-sm select-none"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex items-center justify-between h-13 sm:h-14 relative">
        {/* ========================================================= */}
        {/* 1. LEFT: LOGO BRANDMARK ([F] Logo + ileWala TOOL)          */}
        {/* ========================================================= */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setIsMasterNavOpen(false);
            setIsMenuPinned(false);
            setIsUserMenuOpen(false);
            onGoHome();
          }}
          className="flex items-center gap-0.5 sm:gap-1 cursor-pointer shrink-0 select-none group py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100 rounded-md"
          title="FileWala Tool - Free In-Browser File Utilities"
          aria-label="FileWala Tool Home"
        >
          {/* Public Logo Image */}
          <picture className="shrink-0 flex items-center">
            <source srcSet="/logo.webp?v=11" type="image/webp" />
            <img
              src="/logo.png?v=11"
              alt="FileWala Tool Logo"
              width={34}
              height={34}
              draggable={false}
              className="w-7.5 h-7.5 sm:w-9 sm:h-9 object-contain select-none shrink-0 transition-transform duration-150 group-hover:scale-105"
            />
          </picture>

          {/* Typography: FileWala TOOL */}
          <div className="flex items-baseline gap-1 select-none leading-none">
            <span className="font-brand-filewala text-zinc-950 dark:text-white font-extrabold text-lg sm:text-2xl tracking-tight">
              FileWala
            </span>
            <span className="font-brand-tool text-red-600 font-black text-lg sm:text-2xl tracking-normal">
              TOOL
            </span>
          </div>
        </a>

        {/* ========================================================= */}
        {/* 2. CENTER: CLEAN DIRECT HUB LINKS                         */}
        {/* ========================================================= */}
        <div className="hidden lg:flex items-center gap-6 xl:gap-8 h-full">
          {(
            [
              { id: 'document-tools', label: 'Govt & Exam Forms', href: '/document-tools' },
              { id: 'image-tools', label: 'Image Tools', href: '/image-tools' },
              { id: 'pdf-tools', label: 'PDF Tools', href: '/pdf-tools' },
              { id: 'convert', label: 'Converters', href: '/convert-tools' },
            ] as const
          ).map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  handleCategoryClick(item.id);
                }}
                className={`text-sm font-medium transition-colors cursor-pointer py-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100 rounded ${
                  isActive
                    ? 'text-red-600 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* 3. RIGHT: PROFILE & ALL TOOLS MENU                        */}
        {/* ========================================================= */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">

          {/* User Profile / Sign In Option */}
          {currentUser ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={handleToggleUserMenu}
                className="flex items-center gap-1.5 sm:gap-2 py-1 px-1.5 sm:px-2.5 rounded-full sm:rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer text-xs font-semibold text-zinc-800 dark:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100"
                title="Account & Profile Menu"
                aria-label="User Profile Menu"
                aria-expanded={isUserMenuOpen}
              >
                <UserAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.name}
                  size="xs"
                />
                <span className="hidden sm:inline max-w-[100px] truncate">{currentUser.name || 'Account'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
              </button>

              {/* USER PROFILE DROPDOWN (Clean single-line rows) */}
              {isUserMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xl p-1.5 z-50 animate-in fade-in-0 zoom-in-95 duration-150">
                  {/* User Profile Header */}
                  <div className="px-2.5 py-2 rounded-xl flex items-center gap-2.5">
                    <UserAvatar
                      src={currentUser.avatarUrl}
                      name={currentUser.name}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {currentUser.name || 'User'}
                        </p>
                        {isAdmin && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 shrink-0">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {currentUser.email}
                      </p>
                    </div>
                  </div>

                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

                  {/* Actions List */}
                  <div className="space-y-0.5">
                    {isAdmin && onOpenAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenAdmin();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4 text-zinc-500 shrink-0" />
                        <span>Admin Panel</span>
                      </button>
                    )}

                    {onOpenAccountSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenAccountSettings();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-zinc-500 shrink-0" />
                        <span>Account Settings</span>
                      </button>
                    )}
                  </div>

                  {onSignOut && (
                    <>
                      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Sign Out</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="py-1.5 px-3 rounded-md text-xs font-semibold border border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100"
              >
                Sign In
              </button>
            )
          )}

          {/* All Tools Menu: Hover or Click to open All Tools flyout */}
          <div
            className="relative"
            onMouseEnter={openAllToolsOnHover}
            onMouseLeave={closeAllToolsOnLeave}
          >
            <button
              type="button"
              onClick={handleToggleMenu}
              className={`p-1.5 sm:p-2 -mr-1.5 rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-100 ${
                isMasterNavOpen
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="All Tools Menu"
              aria-label="Toggle menu"
              aria-expanded={isMasterNavOpen}
            >
              {isMasterNavOpen ? (
                <X className="w-6 h-6 sm:w-7 sm:h-7" />
              ) : (
                <svg
                  className="w-6 h-6 sm:w-7 sm:h-7"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <line x1="10" y1="17" x2="20" y2="17" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* ALL TOOLS DROPDOWN (Desktop: 2-Card Cascading Flyout, Mobile: Floating Card) */}
        {/* ========================================================= */}
        {isMasterNavOpen && (
          <>
            <div
              className="md:hidden fixed inset-0 top-13 bg-black/25 backdrop-blur-[1px] z-40"
              onClick={() => {
                setIsMasterNavOpen(false);
                setIsMenuPinned(false);
              }}
            />
            <div
              onMouseEnter={handleMenuMouseEnter}
              onMouseLeave={closeAllToolsOnLeave}
              className="absolute top-full left-3 right-3 md:left-auto md:right-6 lg:right-8 pt-2 z-50 animate-in fade-in-0 zoom-in-95 duration-150"
            >
              <MasterDetailNavMenu
                initialCategory={masterNavCategory}
                activeToolId={activeToolId}
                activeSection={activeSection}
                onSelectTool={(section, subToolId) => {
                  setIsMasterNavOpen(false);
                  setIsMenuPinned(false);
                  onSelectSection(section, subToolId);
                }}
                onSelectCategoryHub={(section) => {
                  setIsMasterNavOpen(false);
                  setIsMenuPinned(false);
                  onSelectSection(section);
                }}
                onClose={() => {
                  setIsMasterNavOpen(false);
                  setIsMenuPinned(false);
                }}
              />
            </div>
          </>
        )}
      </div>
    </nav>
  );
};
