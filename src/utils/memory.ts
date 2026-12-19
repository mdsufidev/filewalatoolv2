import { addRecentFile, RecentFileRecord } from './recentFiles';

/**
 * Safe Memory Management & File Utilities for FileWala
 */

// Active blob URLs registry for garbage collection
const activeObjectUrls = new Set<string>();

/**
 * Creates an Object URL and tracks it for safe revocation.
 */
export function createSafeObjectURL(blob: Blob | MediaSource): string {
  const url = URL.createObjectURL(blob);
  activeObjectUrls.add(url);
  return url;
}

/**
 * Explicitly revokes a tracked Object URL to free browser memory immediately.
 */
export function revokeSafeObjectURL(url: string | null | undefined): void {
  if (!url) return;
  try {
    if (typeof URL !== 'undefined' && URL.revokeObjectURL && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  } catch {
    // Ignore already revoked URLs
  }
  activeObjectUrls.delete(url);
}

/**
 * Revokes all currently active Object URLs (e.g. on full reset or app unmount).
 */
export function revokeAllSafeObjectURLs(): void {
  activeObjectUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  });
  activeObjectUrls.clear();
}

/**
 * Formats byte values into human-readable strings (e.g., 2.4 MB, 450 KB).
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0 || isNaN(bytes)) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(dm));
  return `${val} ${sizes[i]}`;
}

/**
 * Validates whether a file is an accepted image format.
 */
export function isValidImageFile(file: File): boolean {
  if (!file || file.size <= 0) return false;
  const acceptedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/bmp',
    'image/svg+xml',
    'image/x-icon',
  ];
  return acceptedTypes.includes(file.type.toLowerCase()) || /\.(jpe?g|png|webp|avif|gif|bmp|svg|ico)$/i.test(file.name);
}

/**
 * Executes the actual browser Blob download and records into Recent Files.
 */
export function executeRawFileDownload(
  blob: Blob,
  filename: string,
  toolMeta?: Partial<RecentFileRecord>
): void {
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

  // Automatically record into local Recent Files history asynchronously
  addRecentFile(blob, filename, toolMeta).catch((err) => {
    console.warn('Failed to add to recent files history', err);
  });
}

/**
 * Downloads a Blob directly with custom filename without sending data to any server.
 * On the user's very first tool download (if not yet rated/prompted), triggers the
 * download immediately and then dispatches a one-time post-download rating prompt.
 */
export function triggerFileDownload(
  blob: Blob,
  filename: string,
  toolMeta?: Partial<RecentFileRecord>
): void {
  executeRawFileDownload(blob, filename, toolMeta);

  if (typeof window !== 'undefined') {
    try {
      const alreadyHandled =
        localStorage.getItem('fwt_has_rated_v1') === '1' ||
        localStorage.getItem('fwt_rating_prompt_shown_v1') === '1';

      const hasModalListener = Boolean(
        (window as unknown as { __fwtRatingModalMounted?: boolean })
          .__fwtRatingModalMounted
      );

      if (!alreadyHandled && hasModalListener) {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('fwt:show-rating-after-download', {
              detail: { filename },
            })
          );
        }, 450);
      }
    } catch {
      // Ignore storage/event errors
    }
  }
}
