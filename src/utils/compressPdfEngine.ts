import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';
import { pdfjsLib, PDFJS_VERSION, ensurePdfWorkerInitialized } from '../core/pdfWorker';

export type CompressionPreset = 'extreme' | 'recommended' | 'low' | 'custom';
export type CompressionStrategy = 'smart' | 'text-safe' | 'flatten';

export interface CompressPdfOptions {
  preset: CompressionPreset;
  strategy: CompressionStrategy;
  targetKb?: number;
  stripMetadata?: boolean;
}

export interface CompressPdfProgress {
  percent: number;
  stage: string;
}

export interface CompressPdfEngineResult {
  blob: Blob;
  originalSize: number;
  compressedSize: number;
  savedBytes: number;
  savingsPercentage: number;
  pageCount: number;
  processingTimeMs: number;
  keptSelectableText: boolean;
  targetMet: boolean | null;
  methodSummary: string;
  firstPagePreviewBlob: Blob | null;
}

interface PresetTuning {
  flattenMaxSidePx: number;
  flattenScale: number;
  flattenQuality: number;
  imageMaxSidePx: number;
  imageQuality: number;
}

const PRESET_TUNING: Record<Exclude<CompressionPreset, 'custom'>, PresetTuning> = {
  extreme: {
    flattenMaxSidePx: 1180,
    flattenScale: 1.05,
    flattenQuality: 0.48,
    imageMaxSidePx: 980,
    imageQuality: 0.52,
  },
  recommended: {
    flattenMaxSidePx: 1580,
    flattenScale: 1.35,
    flattenQuality: 0.72,
    imageMaxSidePx: 1380,
    imageQuality: 0.72,
  },
  low: {
    flattenMaxSidePx: 2050,
    flattenScale: 1.8,
    flattenQuality: 0.88,
    imageMaxSidePx: 1850,
    imageQuality: 0.86,
  },
};

function stripPdfMetadata(doc: PDFDocument): void {
  try {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
    doc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // non-fatal metadata strip skip
  }
}

async function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Uint8Array | null> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality)
  );
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Recompresses embedded Image XObjects in-place inside a parsed PDFDocument
 * while keeping 100% of vector fonts, selectable text, links, and forms intact.
 * Skips transparency masks (`SMask`/`ImageMask`) and non-RGB/Gray color spaces cleanly.
 */
async function recompressEmbeddedImagesInPlace(
  doc: PDFDocument,
  maxSidePx: number,
  jpegQuality: number
): Promise<number> {
  let replacedCount = 0;
  const objects = doc.context.enumerateIndirectObjects();

  for (const [ref, obj] of objects) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    if (dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;

    // Never touch masks, alpha channels, or indexed/CMYK images
    if (
      dict.has(PDFName.of('ImageMask')) ||
      dict.has(PDFName.of('Mask')) ||
      dict.has(PDFName.of('SMask')) ||
      dict.has(PDFName.of('DecodeParms')) ||
      dict.has(PDFName.of('Decode'))
    ) {
      continue;
    }

    const wObj = dict.get(PDFName.of('Width'));
    const hObj = dict.get(PDFName.of('Height'));
    const width = wObj instanceof PDFNumber ? wObj.asNumber() : 0;
    const height = hObj instanceof PDFNumber ? hObj.asNumber() : 0;
    if (width < 64 || height < 64) continue;

    const bpcObj = dict.get(PDFName.of('BitsPerComponent'));
    const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
    if (bpc !== 8) continue;

    const cs = dict.get(PDFName.of('ColorSpace'));
    const isRgb = cs === PDFName.of('DeviceRGB');
    const isGray = cs === PDFName.of('DeviceGray');
    if (!isRgb && !isGray) continue;

    const filter = dict.get(PDFName.of('Filter'));
    const origStreamLen = obj.contents.length;
    if (origStreamLen < 8192) continue;

    try {
      let srcCanvas: HTMLCanvasElement | null = null;

      if (filter === PDFName.of('DCTDecode')) {
        const jpgBlob = new Blob([obj.contents as unknown as BlobPart], { type: 'image/jpeg' });
        const bmp = await createImageBitmap(jpgBlob);
        try {
          const longSide = Math.max(bmp.width, bmp.height);
          const ratio = longSide > maxSidePx ? maxSidePx / longSide : 1;
          const tw = Math.max(1, Math.round(bmp.width * ratio));
          const th = Math.max(1, Math.round(bmp.height * ratio));
          srcCanvas = document.createElement('canvas');
          srcCanvas.width = tw;
          srcCanvas.height = th;
          const ctx = srcCanvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, tw, th);
            ctx.drawImage(bmp, 0, 0, tw, th);
          }
        } finally {
          bmp.close();
        }
      } else if (filter === PDFName.of('FlateDecode')) {
        const decoded = decodePDFRawStream(obj).decode();
        const channels = isRgb ? 3 : 1;
        if (decoded.length !== width * height * channels) {
          continue;
        }
        const rgba = new Uint8ClampedArray(width * height * 4);
        if (channels === 3) {
          for (let s = 0, d = 0; s < decoded.length; s += 3, d += 4) {
            rgba[d] = decoded[s];
            rgba[d + 1] = decoded[s + 1];
            rgba[d + 2] = decoded[s + 2];
            rgba[d + 3] = 255;
          }
        } else {
          for (let s = 0, d = 0; s < decoded.length; s++, d += 4) {
            const v = decoded[s];
            rgba[d] = v;
            rgba[d + 1] = v;
            rgba[d + 2] = v;
            rgba[d + 3] = 255;
          }
        }

        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = width;
        rawCanvas.height = height;
        const rCtx = rawCanvas.getContext('2d', { alpha: false });
        if (!rCtx) {
          rawCanvas.width = 0;
          rawCanvas.height = 0;
          continue;
        }
        rCtx.putImageData(new ImageData(rgba, width, height), 0, 0);

        const longSide = Math.max(width, height);
        if (longSide > maxSidePx) {
          const ratio = maxSidePx / longSide;
          const tw = Math.max(1, Math.round(width * ratio));
          const th = Math.max(1, Math.round(height * ratio));
          srcCanvas = document.createElement('canvas');
          srcCanvas.width = tw;
          srcCanvas.height = th;
          const sCtx = srcCanvas.getContext('2d', { alpha: false });
          if (sCtx) {
            sCtx.drawImage(rawCanvas, 0, 0, tw, th);
          }
          rawCanvas.width = 0;
          rawCanvas.height = 0;
        } else {
          srcCanvas = rawCanvas;
        }
      }

      if (!srcCanvas) continue;
      const targetW = srcCanvas.width;
      const targetH = srcCanvas.height;
      const newBytes = await canvasToJpegBytes(srcCanvas, jpegQuality);
      srcCanvas.width = 0;
      srcCanvas.height = 0;

      if (newBytes && newBytes.length < origStreamLen * 0.94) {
        const newDict = doc.context.obj({
          Type: PDFName.of('XObject'),
          Subtype: PDFName.of('Image'),
          Width: PDFNumber.of(targetW),
          Height: PDFNumber.of(targetH),
          ColorSpace: PDFName.of('DeviceRGB'),
          BitsPerComponent: PDFNumber.of(8),
          Filter: PDFName.of('DCTDecode'),
          Length: PDFNumber.of(newBytes.length),
        });
        const newStream = PDFRawStream.of(newDict, newBytes);
        doc.context.assign(ref, newStream);
        replacedCount++;
      }
    } catch {
      // keep untouched image stream on edge-case parse issue
    }
  }

  return replacedCount;
}

/**
 * Renders every PDF page cleanly into capped-resolution JPEG sheets inside a fresh PDF.
 */
async function renderFlattenedPdf(
  pdfDoc: any,
  preferredScale: number,
  maxSidePx: number,
  jpegQuality: number,
  onPageProgress?: (pageIdx: number, total: number) => void
): Promise<{ blob: Blob; firstPagePreviewBlob: Blob | null }> {
  const numPages: number = pdfDoc.numPages;
  const outDoc = await PDFDocument.create();
  let firstPagePreviewBlob: Blob | null = null;

  for (let i = 1; i <= numPages; i++) {
    onPageProgress?.(i, numPages);
    const page = await pdfDoc.getPage(i);
    const baseVp = page.getViewport({ scale: 1.0 });
    const baseLong = Math.max(baseVp.width, baseVp.height, 1);
    const clampedScale = Math.min(preferredScale, maxSidePx / baseLong);
    const renderVp = page.getViewport({ scale: Math.max(0.45, clampedScale) });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderVp.width));
    canvas.height = Math.max(1, Math.round(renderVp.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context creation failed in browser');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderVp, canvas } as any).promise;

    const pageBlob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to encode page ${i}`))),
        'image/jpeg',
        jpegQuality
      );
    });

    if (i === 1) {
      firstPagePreviewBlob = pageBlob;
    }

    const jpgBytes = await pageBlob.arrayBuffer();
    const embedded = await outDoc.embedJpg(jpgBytes);
    const pdfPage = outDoc.addPage([baseVp.width, baseVp.height]);
    pdfPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: baseVp.width,
      height: baseVp.height,
    });

    try {
      page.cleanup?.();
    } catch {
      // ignore
    }
    canvas.width = 0;
    canvas.height = 0;
  }

  const outBytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    blob: new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' }),
    firstPagePreviewBlob,
  };
}

/**
 * Adaptive binary-search compression engine targeting `targetBytes` cleanly.
 */
async function compressToTargetSize(
  pdfDoc: any,
  targetBytes: number,
  onProgress?: (p: CompressPdfProgress) => void
): Promise<{ blob: Blob; firstPagePreviewBlob: Blob | null; targetMet: boolean }> {
  const numPages: number = pdfDoc.numPages || 1;
  // Estimate sensible starting resolution based on per-page budget
  const kbPerPage = targetBytes / 1024 / Math.max(1, numPages);
  const scaleTiers =
    kbPerPage < 45
      ? [
          { scale: 1.05, maxSide: 1050 },
          { scale: 0.85, maxSide: 840 },
          { scale: 0.68, maxSide: 680 },
        ]
      : [
          { scale: 1.45, maxSide: 1480 },
          { scale: 1.1, maxSide: 1120 },
          { scale: 0.82, maxSide: 820 },
        ];

  let bestFittingBlob: Blob | null = null;
  let bestFittingPreview: Blob | null = null;
  let smallestOverallBlob: Blob | null = null;
  let smallestOverallPreview: Blob | null = null;

  for (let tierIdx = 0; tierIdx < scaleTiers.length; tierIdx++) {
    const tier = scaleTiers[tierIdx];
    let lo = 0.24;
    let hi = 0.88;

    for (let step = 0; step < 3; step++) {
      const q = Math.round(((lo + hi) / 2) * 100) / 100;
      const pct = Math.min(92, 22 + tierIdx * 24 + step * 7);
      onProgress?.({
        percent: pct,
        stage: `Fitting target size (Pass ${tierIdx * 3 + step + 1})...`,
      });

      const attempt = await renderFlattenedPdf(pdfDoc, tier.scale, tier.maxSide, q);
      if (!smallestOverallBlob || attempt.blob.size < smallestOverallBlob.size) {
        smallestOverallBlob = attempt.blob;
        smallestOverallPreview = attempt.firstPagePreviewBlob;
      }

      if (attempt.blob.size <= targetBytes) {
        if (!bestFittingBlob || attempt.blob.size > bestFittingBlob.size) {
          bestFittingBlob = attempt.blob;
          bestFittingPreview = attempt.firstPagePreviewBlob;
        }
        // Within 92% of target: already crisp & tight!
        if (attempt.blob.size >= targetBytes * 0.88) {
          return { blob: bestFittingBlob, firstPagePreviewBlob: bestFittingPreview, targetMet: true };
        }
        lo = q + 0.02;
      } else {
        hi = q - 0.02;
      }
      if (lo > hi) break;
    }

    if (bestFittingBlob) {
      return { blob: bestFittingBlob, firstPagePreviewBlob: bestFittingPreview, targetMet: true };
    }
  }

  return {
    blob: smallestOverallBlob!,
    firstPagePreviewBlob: smallestOverallPreview,
    targetMet: Boolean(smallestOverallBlob && smallestOverallBlob.size <= targetBytes),
  };
}

export async function compressSinglePdf(
  file: File,
  options: CompressPdfOptions,
  onProgress?: (progress: CompressPdfProgress) => void
): Promise<CompressPdfEngineResult> {
  ensurePdfWorkerInitialized();
  const startTime = performance.now();
  const originalSize = file.size;
  const stripMeta = options.stripMetadata !== false;

  onProgress?.({ percent: 8, stage: 'Analyzing PDF structure & image streams...' });
  const arrayBuffer = await file.arrayBuffer();

  // Pass 1 & 2 (Unencrypted Lossless & Embedded Image Recompression)
  const tuning = PRESET_TUNING[options.preset === 'custom' ? 'recommended' : options.preset];
  let structuralBlob: Blob | null = null;
  let hybridBlob: Blob | null = null;
  let replacedImagesCount = 0;

  try {
    const cleanDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: false });
    if (stripMeta) stripPdfMetadata(cleanDoc);

    const deflatedBytes = await cleanDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });
    structuralBlob = new Blob([deflatedBytes as unknown as BlobPart], { type: 'application/pdf' });

    if (options.strategy !== 'flatten') {
      onProgress?.({ percent: 24, stage: 'Recompressing embedded photos (preserving vector text)...' });
      replacedImagesCount = await recompressEmbeddedImagesInPlace(
        cleanDoc,
        tuning.imageMaxSidePx,
        tuning.imageQuality
      );
      if (replacedImagesCount > 0) {
        const hybridBytes = await cleanDoc.save({
          useObjectStreams: true,
          addDefaultPage: false,
        });
        hybridBlob = new Blob([hybridBytes as unknown as BlobPart], { type: 'application/pdf' });
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (/encrypted|password/i.test(msg)) {
      throw new Error('PDF is encrypted. Please unlock it first before compressing.');
    }
  }

  const bestLosslessOrHybrid =
    hybridBlob && (!structuralBlob || hybridBlob.size < structuralBlob.size)
      ? hybridBlob
      : structuralBlob;

  // Open via PDF.js for page count, preview thumbnail, target KB or flatten pass
  onProgress?.({ percent: 36, stage: 'Parsing pages in PDF engine...' });
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer.slice(0)),
    cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
    cMapPacked: true,
  });
  const pdfDoc = await loadingTask.promise;
  const numPages: number = pdfDoc.numPages;

  let firstPagePreviewBlob: Blob | null = null;
  let finalBlob: Blob | null = null;
  let keptSelectableText = true;
  let targetMet: boolean | null = null;
  let methodSummary = 'Lossless stream optimization';

  try {
    const targetBytes =
      options.preset === 'custom' && options.targetKb && options.targetKb > 0
        ? options.targetKb * 1024
        : null;

    if (targetBytes) {
      // Check if lossless/hybrid already satisfies target KB cleanly!
      if (bestLosslessOrHybrid && bestLosslessOrHybrid.size <= targetBytes) {
        finalBlob = bestLosslessOrHybrid;
        targetMet = true;
        keptSelectableText = true;
        methodSummary =
          replacedImagesCount > 0
            ? `Text-Safe Hybrid (${replacedImagesCount} image${replacedImagesCount > 1 ? 's' : ''} optimized)`
            : 'Lossless text-safe stream optimization';
      } else {
        const fitted = await compressToTargetSize(pdfDoc, targetBytes, onProgress);
        finalBlob = fitted.blob;
        firstPagePreviewBlob = fitted.firstPagePreviewBlob;
        targetMet = fitted.targetMet;
        keptSelectableText = false;
        methodSummary = `Target ${options.targetKb} KB Adaptive Fit`;
      }
    } else if (options.strategy === 'text-safe') {
      finalBlob =
        bestLosslessOrHybrid && bestLosslessOrHybrid.size < originalSize
          ? bestLosslessOrHybrid
          : new Blob([arrayBuffer], { type: 'application/pdf' });
      keptSelectableText = true;
      methodSummary =
        replacedImagesCount > 0
          ? `Text-Safe Hybrid (${replacedImagesCount} embedded image${replacedImagesCount > 1 ? 's' : ''} shrunk)`
          : 'Lossless metadata & stream compression';
    } else if (
      options.strategy === 'smart' &&
      bestLosslessOrHybrid &&
      bestLosslessOrHybrid.size <= originalSize * (options.preset === 'extreme' ? 0.55 : 0.78)
    ) {
      // Smart Hybrid already cut substantial weight while keeping vector text 100% crisp!
      finalBlob = bestLosslessOrHybrid;
      keptSelectableText = true;
      methodSummary =
        replacedImagesCount > 0
          ? `Smart Hybrid (${replacedImagesCount} photo${replacedImagesCount > 1 ? 's' : ''} shrunk · Text preserved)`
          : 'Smart Lossless (Text preserved)';
    } else {
      // Run capped-DPI flatten pass & pick smaller between flatten and hybrid
      const flattened = await renderFlattenedPdf(
        pdfDoc,
        tuning.flattenScale,
        tuning.flattenMaxSidePx,
        tuning.flattenQuality,
        (idx, total) => {
          const pct = Math.round(40 + ((idx - 1) / Math.max(1, total)) * 52);
          onProgress?.({
            percent: pct,
            stage: `Compressing page ${idx} of ${total}...`,
          });
        }
      );
      firstPagePreviewBlob = flattened.firstPagePreviewBlob;

      if (bestLosslessOrHybrid && bestLosslessOrHybrid.size <= flattened.blob.size) {
        finalBlob = bestLosslessOrHybrid;
        keptSelectableText = true;
        methodSummary = 'Smart Lossless (Best size & text preserved)';
      } else {
        finalBlob = flattened.blob;
        keptSelectableText = false;
        methodSummary =
          options.strategy === 'flatten' ? 'Flatten Scan Compression' : 'Adaptive Page Compression';
      }
    }

    // Never-inflate safety net (unless strictly hitting an even smaller custom target)
    if (!finalBlob || (finalBlob.size >= originalSize && (!targetBytes || finalBlob.size > targetBytes))) {
      if (bestLosslessOrHybrid && bestLosslessOrHybrid.size < originalSize) {
        finalBlob = bestLosslessOrHybrid;
        keptSelectableText = true;
        methodSummary = 'Lossless stream optimization';
      } else {
        finalBlob = new Blob([arrayBuffer], { type: 'application/pdf' });
        keptSelectableText = true;
        methodSummary = 'Already maximally compressed';
      }
    }
  } finally {
    try {
      await (pdfDoc as any).destroy?.();
      await loadingTask.destroy?.();
    } catch {
      // ignore
    }
  }

  onProgress?.({ percent: 98, stage: 'Finalizing compressed PDF...' });

  const processingTimeMs = Math.max(1, Math.round(performance.now() - startTime));
  const compressedSize = finalBlob.size;
  const savedBytes = Math.max(0, originalSize - compressedSize);
  const savingsPercentage =
    originalSize > 0
      ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
      : 0;

  return {
    blob: finalBlob,
    originalSize,
    compressedSize,
    savedBytes,
    savingsPercentage,
    pageCount: numPages,
    processingTimeMs,
    keptSelectableText,
    targetMet,
    methodSummary,
    firstPagePreviewBlob,
  };
}
