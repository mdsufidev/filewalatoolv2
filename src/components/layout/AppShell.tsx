'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Navbar, MainNavSection } from './Navbar';
import { Footer } from './Footer';
import { ToastContainer, ToastMessage } from '../ui/Toast';
import { GlobalDropOverlay } from '../navigation/GlobalDropOverlay';
import { ToolSelectorModal } from '../navigation/ToolSelectorModal';
import { CommandPalette } from '../navigation/CommandPalette';
import { PostDownloadRatingModal } from './PostDownloadRatingModal';
import { ShortcutsHelpModal } from '../navigation/ShortcutsHelpModal';
import { SignInModal, UserProfile } from '../auth/SignInModal';
import { ResetPasswordModal } from '../auth/ResetPasswordModal';
import { AccountSettingsModal } from '../auth/AccountSettingsModal';
import { PrivacyModal } from './PrivacyModal';
import { PolicyConsentBanner } from './PolicyConsentBanner';
import { useGlobalShortcuts } from '../../hooks/useGlobalShortcuts';
import { useGlobalFileDrop } from '../../hooks/useGlobalFileDrop';
import { getStoredAuthUser, saveStoredAuthUser, clearStoredAuthUser, AuthUserProfile } from '../../core/authStorage';
import { getToolRouteUrl, getCategoryRouteUrl, resolveRouteFromUrl } from '../../core/urlRoutes';
import { DetectedToolTarget, DetectedFileSummary } from '../../utils/fileTypeDetector';
import { useLanguage } from '../../core/languageContext';
import { useToast } from '../../core/toastContext';
import { useFileTransfer } from '../../core/fileTransferContext';

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language } = useLanguage();

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [signInInitialEmail, setSignInInitialEmail] = useState('');
  const [resetPasswordOobCode, setResetPasswordOobCode] = useState<string | null>(null);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);
  const { showToast } = useToast();
  const { setPendingFiles, setActiveWorkingImage } = useFileTransfer();
  const [toolSelectorData, setToolSelectorData] = useState<{
    files: File[];
    summary: DetectedFileSummary;
  } | null>(null);

  // Initialize stored user on mount
  useEffect(() => {
    const stored = getStoredAuthUser();
    if (stored) {
      setCurrentUser(stored as UserProfile);
    }
  }, []);

  // Determine active section and whether user is inside a specific tool route
  const isOnToolPage = useMemo<boolean>(() => {
    if (!pathname || pathname === '/') return false;
    return Boolean(resolveRouteFromUrl(pathname).activeTool);
  }, [pathname]);

  const activeSection = useMemo<MainNavSection | null>(() => {
    if (!pathname || pathname === '/') return null;
    if (pathname.startsWith('/image-tools')) return 'image-tools';
    if (pathname.startsWith('/pdf-tools')) return 'pdf-tools';
    if (pathname.startsWith('/convert') || pathname.startsWith('/convert-tools')) return 'convert';
    if (pathname.startsWith('/document-tools')) return 'document-tools';

    const resolved = resolveRouteFromUrl(pathname);
    if (resolved.activeTool) {
      return resolved.activeTool.section;
    }
    return null;
  }, [pathname]);

  // Clear carried converter working image whenever user leaves tool routes or switches out of converters
  useEffect(() => {
    if (!isOnToolPage || activeSection !== 'convert') {
      setActiveWorkingImage(null);
    }
  }, [isOnToolPage, activeSection, setActiveWorkingImage]);

  // Handlers for navigation
  const handleSelectSection = useCallback((section: MainNavSection, subToolId?: string) => {
    if (subToolId) {
      const url = getToolRouteUrl(section, subToolId);
      router.push(url);
    } else {
      const catUrl = getCategoryRouteUrl(section);
      router.push(catUrl);
    }
  }, [router]);

  const handleGoHome = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fwt:go-home'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    router.push('/');
  }, [router]);

  const handleSignOut = useCallback(() => {
    clearStoredAuthUser();
    setCurrentUser(null);
    showToast(
      'info',
      language === 'hi' ? 'साइन आउट किया गया' : 'Signed Out',
      language === 'hi' ? 'आप सुरक्षित रूप से साइन आउट हो गए हैं।' : 'You have been safely signed out.'
    );
  }, [showToast, language]);

  const handleLaunchTarget = useCallback((target: DetectedToolTarget, files: File[]) => {
    setToolSelectorData(null);
    setPendingFiles(files);
    const url = getToolRouteUrl(target.section, target.subToolId);
    router.push(url);
  }, [router, setPendingFiles]);

  // Global File Drop Setup (disabled inside individual tool workspaces so local drops never hijack)
  const handleFilesDropped = useCallback((files: File[], summary: DetectedFileSummary) => {
    setToolSelectorData({ files, summary });
  }, []);

  const isAnyModalOpen = Boolean(
    isSignInModalOpen ||
    isAccountSettingsOpen ||
    isPrivacyModalOpen ||
    isCommandPaletteOpen ||
    isShortcutsHelpOpen ||
    toolSelectorData !== null
  );

  const { isDragging, detectedSummary, droppedFiles, cancelDrop } = useGlobalFileDrop({
    onFilesDropped: handleFilesDropped,
    disabled: isAnyModalOpen || isOnToolPage,
  });

  // Global Keyboard Shortcuts
  useGlobalShortcuts({
    onOpenSearch: () => setIsCommandPaletteOpen(true),
    onExitActiveTool: handleGoHome,
    onGoHome: handleGoHome,
    onSelectCategory: (cat) => handleSelectSection(cat),
    onOpenHelp: () => setIsShortcutsHelpOpen(true),
    isModalOpen: isAnyModalOpen,
    hasActiveTool: Boolean(activeSection),
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F4F0] text-[#171717] dark:bg-[#161615] dark:text-[#F5F4F0]">
      <Navbar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onGoHome={handleGoHome}
        currentUser={currentUser}
        onOpenSignIn={() => setIsSignInModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenAccountSettings={() => setIsAccountSettingsOpen(true)}
        onOpenAdmin={() => router.push('/admin')}
        onOpenPrivacyModal={() => setIsPrivacyModalOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenShortcutsHelp={() => setIsShortcutsHelpOpen(true)}
        onNavigatePage={(page) => router.push(`/${page}`)}
      />

      <div className="flex-1">
        {children}
      </div>

      <Footer
        onSelectSection={handleSelectSection}
        onGoHome={handleGoHome}
        onOpenShortcutsHelp={() => setIsShortcutsHelpOpen(true)}
        onNavigatePage={(page) => router.push(`/${page}`)}
      />

      {/* Global Modals */}
      <GlobalDropOverlay
        isVisible={isDragging}
        detectedSummary={detectedSummary}
        droppedFiles={droppedFiles}
        onSelectAndLaunch={handleLaunchTarget}
        onCancel={cancelDrop}
      />

      <ToolSelectorModal
        isOpen={toolSelectorData !== null}
        files={toolSelectorData?.files || null}
        summary={toolSelectorData?.summary || null}
        onSelectTool={handleLaunchTarget}
        onClose={() => setToolSelectorData(null)}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectTool={(section, subToolId) => {
          setIsCommandPaletteOpen(false);
          handleSelectSection(section, subToolId);
        }}
      />

      <PostDownloadRatingModal />

      <ShortcutsHelpModal
        isOpen={isShortcutsHelpOpen}
        onClose={() => setIsShortcutsHelpOpen(false)}
      />

      <SignInModal
        isOpen={isSignInModalOpen}
        initialEmail={signInInitialEmail}
        onClose={() => {
          setIsSignInModalOpen(false);
          setSignInInitialEmail('');
        }}
        onSuccess={(user) => {
          setIsSignInModalOpen(false);
          if (user) {
            saveStoredAuthUser(user as unknown as AuthUserProfile);
            setCurrentUser(user);
            showToast(
              'success',
              language === 'hi' ? 'सफलतापूर्वक साइन इन हुआ' : 'Signed In Successfully',
              `Welcome back, ${user.name || user.email}!`
            );
          }
        }}
      />

      {resetPasswordOobCode && (
        <ResetPasswordModal
          isOpen={true}
          oobCode={resetPasswordOobCode}
          onClose={() => setResetPasswordOobCode(null)}
          onSuccess={() => {
            setResetPasswordOobCode(null);
            showToast(
              'success',
              language === 'hi' ? 'पासवर्ड रीसेट हुआ' : 'Password Reset',
              language === 'hi' ? 'अब आप नए पासवर्ड से लॉगिन कर सकते हैं।' : 'You can now sign in with your new password.'
            );
            setIsSignInModalOpen(true);
          }}
        />
      )}

      {currentUser && (
        <AccountSettingsModal
          isOpen={isAccountSettingsOpen}
          currentUser={currentUser}
          onClose={() => setIsAccountSettingsOpen(false)}
          onSignOut={() => {
            setIsAccountSettingsOpen(false);
            handleSignOut();
          }}
          onUserUpdated={(updated) => {
            saveStoredAuthUser(updated as unknown as AuthUserProfile);
            setCurrentUser(updated);
            showToast('success', language === 'hi' ? 'प्रोफ़ाइल अपडेट हुई' : 'Profile Updated');
          }}
        />
      )}

      <PrivacyModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />

      <PolicyConsentBanner />
    </div>
  );
}
