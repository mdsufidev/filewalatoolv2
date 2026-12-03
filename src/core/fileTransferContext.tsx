'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

interface FileTransferContextValue {
  setPendingFiles: (files: File[] | null) => void;
  consumePendingFiles: () => File[] | null;
}

const FileTransferContext = createContext<FileTransferContextValue | undefined>(undefined);

/**
 * In-memory file transfer store for passing dropped files across tool routes
 * without serialization or page reload loss.
 */
export const FileTransferProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pendingFilesRef = useRef<File[] | null>(null);
  const [, setVersion] = useState(0);

  const setPendingFiles = useCallback((files: File[] | null) => {
    pendingFilesRef.current = files && files.length > 0 ? files : null;
    setVersion((v) => v + 1);
  }, []);

  const consumePendingFiles = useCallback(() => {
    const files = pendingFilesRef.current;
    pendingFilesRef.current = null;
    return files;
  }, []);

  return (
    <FileTransferContext.Provider value={{ setPendingFiles, consumePendingFiles }}>
      {children}
    </FileTransferContext.Provider>
  );
};

export const useFileTransfer = () => {
  const ctx = useContext(FileTransferContext);
  if (!ctx) {
    throw new Error('useFileTransfer must be used within a FileTransferProvider');
  }
  return ctx;
};
