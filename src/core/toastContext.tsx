'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { ToastContainer, ToastMessage } from '@/components/ui/Toast';

interface ToastContextValue {
  toasts: ToastMessage[];
  showToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  onNotify: (title: string, description?: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timersRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = Date.now().toString() + Math.random().toString(36).slice(2, 6);
      setToasts((prev) => [...prev.slice(-1), { id, type, title, description }]);

      // Auto-dismiss after 3.5 seconds
      const timer = setTimeout(() => {
        dismissToast(id);
      }, 3500);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const onNotify = useCallback(
    (title: string, description?: string, type: 'success' | 'error' | 'info' = 'info') => {
      showToast(type, title, description);
    },
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, showToast, onNotify, dismissToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
