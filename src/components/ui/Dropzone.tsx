'use client';

import React from 'react';
import {
  UniversalDropzone,
  parseAcceptStringToFormats,
} from './UniversalDropzone';
import { useLanguage } from '../../core/languageContext';

export interface DropzoneProps {
  onFilesSelected: (files: File[]) => void;
  multiple?: boolean;
  accept?: string;
  className?: string;
  compact?: boolean;
  title?: string;
  description?: string;
  isLoading?: boolean;
}

export const Dropzone: React.FC<DropzoneProps> = ({
  onFilesSelected,
  multiple = false,
  accept = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,image/svg+xml',
  className = '',
  title = 'Drag & drop image here',
  isLoading = false,
}) => {
  const { language } = useLanguage();
  const formats = parseAcceptStringToFormats(accept);

  const defaultTitle =
    language === 'hi'
      ? 'यहाँ फ़ाइल छोड़ें या चुनें'
      : 'Drop files here';
  const displayTitle =
    title === 'Drag & drop image here' ? defaultTitle : title;

  return (
    <div className={`w-full max-w-4xl mx-auto ${className}`}>
      <UniversalDropzone
        title={displayTitle}
        accept={formats}
        multiple={multiple}
        isLoading={isLoading}
        onFilesSelected={onFilesSelected}
      />
    </div>
  );
};
