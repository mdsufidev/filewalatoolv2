const activeTabBlobUrls = new Set<string>();
let cleanupRegistered = false;

function registerUnloadCleanup(): void {
  if (cleanupRegistered || typeof window === 'undefined') return;
  cleanupRegistered = true;
  window.addEventListener('beforeunload', () => {
    for (const url of activeTabBlobUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    activeTabBlobUrls.clear();
  });
}

/**
 * Resolves a PDF source into a browser-viewable URL (`application/pdf` MIME)
 * and opens it full-size in a new browser tab synchronously inside the click gesture.
 */
export function openPdfInNewTab(
  source: File | Blob | string | Uint8Array | null | undefined
): boolean {
  if (typeof window === 'undefined' || !source) return false;

  let targetUrl: string | null = null;

  if (typeof source === 'string') {
    targetUrl = source;
  } else if (source instanceof Blob) {
    const pdfBlob =
      source.type === 'application/pdf'
        ? source
        : new Blob([source], { type: 'application/pdf' });
    targetUrl = URL.createObjectURL(pdfBlob);
    activeTabBlobUrls.add(targetUrl);
    registerUnloadCleanup();
  } else if (source instanceof Uint8Array) {
    const pdfBlob = new Blob([source as unknown as BlobPart], {
      type: 'application/pdf',
    });
    targetUrl = URL.createObjectURL(pdfBlob);
    activeTabBlobUrls.add(targetUrl);
    registerUnloadCleanup();
  }

  if (!targetUrl) return false;

  const popup = window.open(targetUrl, '_blank');
  if (popup) {
    try {
      popup.opener = null;
    } catch {
      // ignore cross-origin restrictions
    }
    return true;
  }

  // Fallback anchor click if popup reference is restricted
  const a = document.createElement('a');
  a.href = targetUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
