'use client';

/**
 * Client-side Dropbox file chooser & downloader using the official Dropbox Chooser Drop-in.
 * Uses ONLY the public Dropbox App Key (no App Secret or personal token in client code).
 */

export const DROPBOX_APP_KEY =
  process.env.NEXT_PUBLIC_DROPBOX_APP_KEY || '6vsi93wtfjhu1b3';

export interface DropboxChosenFile {
  id: string;
  name: string;
  link: string;
  bytes: number;
  icon: string;
  thumbnailLink?: string;
}

interface DropboxChooseOptions {
  success: (files: DropboxChosenFile[]) => void;
  cancel?: () => void;
  linkType?: 'preview' | 'direct';
  multiselect?: boolean;
  extensions?: string[];
  folderselect?: boolean;
}

declare global {
  interface Window {
    Dropbox?: {
      choose: (options: DropboxChooseOptions) => void;
    };
  }
}

let dropboxLoadPromise: Promise<void> | null = null;

function loadDropboxChooserScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Dropbox Chooser requires a browser environment.'));
  }
  if (window.Dropbox?.choose) {
    return Promise.resolve();
  }
  if (dropboxLoadPromise) {
    return dropboxLoadPromise;
  }

  dropboxLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById('dropboxjs') as HTMLScriptElement | null;
    if (existing) {
      if (window.Dropbox?.choose) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Dropbox Chooser script.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.id = 'dropboxjs';
    script.type = 'text/javascript';
    script.src = 'https://www.dropbox.com/static/api/2/dropins.js';
    script.setAttribute('data-app-key', DROPBOX_APP_KEY);
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      dropboxLoadPromise = null;
      reject(new Error('Could not load Dropbox Chooser.'));
    };
    document.head.appendChild(script);
  });

  return dropboxLoadPromise;
}

export async function pickAndDownloadDropboxFiles(options: {
  multiple?: boolean;
  extensions?: string[];
}): Promise<File[]> {
  await loadDropboxChooserScript();

  if (!window.Dropbox?.choose) {
    throw new Error('Dropbox Chooser is unavailable.');
  }

  const chosen = await new Promise<DropboxChosenFile[]>((resolve, reject) => {
    try {
      window.Dropbox!.choose({
        linkType: 'direct',
        multiselect: Boolean(options.multiple),
        extensions:
          options.extensions && options.extensions.length > 0
            ? options.extensions
            : undefined,
        folderselect: false,
        success: (files) => resolve(files || []),
        cancel: () => resolve([]),
      });
    } catch (err) {
      reject(
        err instanceof Error ? err : new Error('Failed to open Dropbox Chooser.')
      );
    }
  });

  if (chosen.length === 0) {
    return [];
  }

  const downloaded = await Promise.all(
    chosen.map(async (item) => {
      const response = await fetch(item.link);
      if (!response.ok) {
        throw new Error(`Failed to download "${item.name}" from Dropbox.`);
      }
      const blob = await response.blob();
      return new File([blob], item.name, {
        type: blob.type || 'application/octet-stream',
        lastModified: Date.now(),
      });
    })
  );

  return downloaded;
}
