import { PDFDocument } from 'pdf-lib';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../core/pdfWorker';

export class PdfPasswordError extends Error {
  code: 'required' | 'incorrect';
  constructor(code: 'required' | 'incorrect', message: string) {
    super(message);
    this.name = 'PdfPasswordError';
    this.code = code;
  }
}

export interface PdfInspectResult {
  status: 'ready' | 'locked' | 'error';
  file: File;
  pageCount: number | null;
  thumbnailUrl?: string;
  errorMessage?: string;
}

export interface PdfUnlockResult {
  file: File;
  pageCount: number;
  thumbnailUrl?: string;
}

async function renderFirstPageThumb(pdf: any): Promise<string | undefined> {
  try {
    const page = await pdf.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const targetW = 72;
    const scale = targetW / Math.max(1, baseVp.width);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    let url: string | undefined;
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      url = canvas.toDataURL('image/jpeg', 0.72);
    }
    canvas.width = 0;
    canvas.height = 0;
    return url;
  } catch {
    return undefined;
  }
}

async function rebuildUnencryptedPdf(pdf: any, originalName: string): Promise<PdfUnlockResult> {
  const outDoc = await PDFDocument.create();
  const totalPages = pdf.numPages;
  let thumbnailUrl: string | undefined;

  for (let i = 1; i <= totalPages; i++) {
    const page = await pdf.getPage(i);
    const origVp = page.getViewport({ scale: 1 });
    const maxSide = Math.max(origVp.width, origVp.height, 1);
    const renderScale = Math.min(2.0, 2200 / maxSide);
    const renderVp = page.getViewport({ scale: Math.max(1.0, renderScale) });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderVp.width));
    canvas.height = Math.max(1, Math.round(renderVp.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas }).promise;

    if (i === 1) {
      const thumbCanvas = document.createElement('canvas');
      const tw = 72;
      const th = Math.max(1, Math.round((canvas.height / canvas.width) * tw));
      thumbCanvas.width = tw;
      thumbCanvas.height = th;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) {
        tCtx.drawImage(canvas, 0, 0, tw, th);
        thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
      }
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
    }

    const imgBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!imgBlob) throw new Error(`Failed to render page ${i} while unlocking`);

    const imgBytes = await imgBlob.arrayBuffer();
    const embedded = await outDoc.embedJpg(imgBytes);
    const newPage = outDoc.addPage([origVp.width, origVp.height]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: origVp.width,
      height: origVp.height,
    });
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  const unlockedFile = new File([outBytes as unknown as BlobPart], originalName, {
    type: 'application/pdf',
  });
  return { file: unlockedFile, pageCount: totalPages, thumbnailUrl };
}

/**
 * Inspects a PDF file without logging expected encryption errors.
 * Automatically converts owner-locked PDFs (no user password) into clean unlocked PDFs,
 * and flags user-password-protected PDFs as `status: 'locked'`.
 */
export async function inspectPdfSafely(file: File): Promise<PdfInspectResult> {
  ensurePdfWorkerInitialized();
  try {
    const buffer = await file.arrayBuffer();
    let pdfLibDoc: PDFDocument | null = null;
    let isPdfLibEncrypted = false;

    try {
      pdfLibDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/encrypted|password/i.test(msg)) {
        isPdfLibEncrypted = true;
      } else {
        return {
          status: 'error',
          file,
          pageCount: null,
          errorMessage: 'Corrupted or unreadable PDF file.',
        };
      }
    }

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
      cMapPacked: true,
    });

    try {
      const pdf = await loadingTask.promise;
      if (isPdfLibEncrypted) {
        // Owner-password only (opens cleanly without user password): rebuild unencrypted copy silently
        const unlocked = await rebuildUnencryptedPdf(pdf, file.name);
        await loadingTask.destroy();
        return {
          status: 'ready',
          file: unlocked.file,
          pageCount: unlocked.pageCount,
          thumbnailUrl: unlocked.thumbnailUrl,
        };
      }

      const thumbnailUrl = await renderFirstPageThumb(pdf);
      const pageCount = pdfLibDoc?.getPageCount() ?? pdf.numPages;
      await loadingTask.destroy();
      return {
        status: 'ready',
        file,
        pageCount,
        thumbnailUrl,
      };
    } catch (err: any) {
      try {
        await loadingTask.destroy();
      } catch {
        // ignore
      }
      if (err?.name === 'PasswordException') {
        return {
          status: 'locked',
          file,
          pageCount: null,
          errorMessage: 'Password protected — click Unlock to enter password.',
        };
      }
      if (pdfLibDoc) {
        return {
          status: 'ready',
          file,
          pageCount: pdfLibDoc.getPageCount(),
        };
      }
      return {
        status: 'error',
        file,
        pageCount: null,
        errorMessage: 'Could not read this PDF document.',
      };
    }
  } catch {
    return {
      status: 'error',
      file,
      pageCount: null,
      errorMessage: 'Corrupted or unreadable PDF file.',
    };
  }
}

/**
 * Unlocks a user-password-protected PDF in-memory and produces an unencrypted File.
 */
export async function unlockPdfWithPassword(
  file: File,
  password: string
): Promise<PdfUnlockResult> {
  ensurePdfWorkerInitialized();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    password,
    cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
    cMapPacked: true,
  });

  try {
    const pdf = await loadingTask.promise;
    const result = await rebuildUnencryptedPdf(pdf, file.name);
    await loadingTask.destroy();
    return result;
  } catch (err: any) {
    try {
      await loadingTask.destroy();
    } catch {
      // ignore
    }
    if (err?.name === 'PasswordException') {
      throw new PdfPasswordError(
        err?.code === 2 ? 'incorrect' : 'required',
        err?.code === 2
          ? 'Incorrect password. Please check and try again.'
          : 'This PDF requires a password to unlock.'
      );
    }
    throw new Error(err?.message || 'Failed to unlock PDF document.');
  }
}
