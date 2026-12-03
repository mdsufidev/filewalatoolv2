import { useEffect } from 'react';

interface ShortcutHandlers {
  onOpenSearch: () => void;
  onExitActiveTool: () => void;
  onGoHome: () => void;
  onToggleTheme?: () => void;
  onSelectCategory?: (category: 'image-tools' | 'pdf-tools' | 'convert' | 'document-tools') => void;
  onOpenHelp?: () => void;
  isModalOpen?: boolean;
  hasActiveTool?: boolean;
}

/**
 * Checks if the user is currently typing in an editable field
 * (input, textarea, select, contentEditable)
 */
function isEditableElement(element: EventTarget | null): boolean {
  if (!element || !(element instanceof HTMLElement)) return false;
  const tagName = element.tagName.toUpperCase();
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    element.isContentEditable ||
    element.getAttribute('role') === 'textbox'
  );
}

export function useGlobalShortcuts({
  onOpenSearch,
  onExitActiveTool,
  onGoHome,
  onToggleTheme,
  onSelectCategory,
  onOpenHelp,
  isModalOpen = false,
  hasActiveTool = false,
}: ShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isTargetEditable = isEditableElement(event.target);
      const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.userAgent);
      const isCmdOrCtrl = isMac ? event.metaKey : event.ctrlKey;

      // 1. GLOBAL CMD+K or CTRL+K -> Search / Command Palette
      if (isCmdOrCtrl && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        event.stopPropagation();
        onOpenSearch();
        return;
      }

      // 2. ESCAPE KEY -> Blur editable input only; never unexpectedly exit an active tool
      if (event.key === 'Escape' || event.key === 'Esc') {
        if (isTargetEditable && event.target instanceof HTMLElement) {
          event.target.blur();
        }
        return;
      }

      // If user is actively typing in an input or a modal is currently open, skip shortcuts
      if (isTargetEditable || isModalOpen) {
        return;
      }

      // 3. '?' (Shift + /) -> Open Keyboard Shortcuts Cheat Sheet
      if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        if (onOpenHelp) onOpenHelp();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onOpenSearch,
    onExitActiveTool,
    onGoHome,
    onToggleTheme,
    onSelectCategory,
    onOpenHelp,
    isModalOpen,
    hasActiveTool,
  ]);
}
