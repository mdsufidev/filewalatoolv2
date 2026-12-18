/**
 * JPEG DPI Metadata & Government Portal Size Constraint Utilities
 * FileWala Tool - 100% Client-Side Pure Browser Processing
 */

/**
 * Embeds JFIF APP0 DPI metadata (200 DPI or 300 DPI) into a JPEG Blob.
 */
export async function embedJpegDpi(blob: Blob, dpi: number = 200): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // Validate SOI marker (0xFF, 0xD8)
  if (bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) {
    return blob; // Not a standard JPEG
  }

  // Scan for existing APP0 JFIF marker anywhere in the header stream
  let offset = 2;
  while (offset < bytes.length - 4) {
    if (bytes[offset] !== 0xFF) break;
    const marker = bytes[offset + 1];

    if (marker === 0xE0) {
      if (
        bytes[offset + 4] === 0x4A && // J
        bytes[offset + 5] === 0x46 && // F
        bytes[offset + 6] === 0x49 && // I
        bytes[offset + 7] === 0x46 && // F
        bytes[offset + 8] === 0x00    // \0
      ) {
        bytes[offset + 11] = 1; // Units: 1 = dots per inch (DPI)
        bytes[offset + 12] = (dpi >> 8) & 0xFF; // Xdensity high
        bytes[offset + 13] = dpi & 0xFF;        // Xdensity low
        bytes[offset + 14] = (dpi >> 8) & 0xFF; // Ydensity high
        bytes[offset + 15] = dpi & 0xFF;        // Ydensity low
        return new Blob([bytes], { type: 'image/jpeg' });
      }
      const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
      offset += 2 + len;
    } else if (marker === 0xDA || marker === 0xD9) {
      break;
    } else {
      const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (len < 2) break;
      offset += 2 + len;
    }
  }

  // If no APP0 JFIF found, construct and insert a 18-byte JFIF segment right after SOI
  const jfifSegment = new Uint8Array([
    0xFF, 0xE0, // APP0 marker
    0x00, 0x10, // Length = 16 bytes (excluding marker)
    0x4A, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // Version 1.01
    0x01,       // Units: 1 = DPI
    (dpi >> 8) & 0xFF, dpi & 0xFF, // Xdensity
    (dpi >> 8) & 0xFF, dpi & 0xFF, // Ydensity
    0x00, 0x00  // Xthumbnail = 0, Ythumbnail = 0
  ]);

  const output = new Uint8Array(bytes.length + jfifSegment.length);
  // Copy SOI (first 2 bytes)
  output.set(bytes.subarray(0, 2), 0);
  // Insert APP0 segment
  output.set(jfifSegment, 2);
  // Copy remainder of original JPEG
  output.set(bytes.subarray(2), 2 + jfifSegment.length);

  return new Blob([output], { type: 'image/jpeg' });
}

/**
 * Reads embedded DPI and JFIF headers from a JPEG Blob.
 */
export async function readJpegDpi(
  blob: Blob
): Promise<{ dpiX: number; dpiY: number; unit: 'DPI' | 'DPC' | 'None'; hasJfif: boolean } | null> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (bytes.length < 18 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) {
      return null;
    }

    let offset = 2;
    while (offset < bytes.length - 4) {
      if (bytes[offset] !== 0xFF) break;
      const marker = bytes[offset + 1];

      // Found APP0
      if (marker === 0xE0) {
        const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
        if (
          bytes[offset + 4] === 0x4A && // J
          bytes[offset + 5] === 0x46 && // F
          bytes[offset + 6] === 0x49 && // I
          bytes[offset + 7] === 0x46 && // F
          bytes[offset + 8] === 0x00    // \0
        ) {
          const unitCode = bytes[offset + 11];
          const dpiX = (bytes[offset + 12] << 8) | bytes[offset + 13];
          const dpiY = (bytes[offset + 14] << 8) | bytes[offset + 15];
          const unit = unitCode === 1 ? 'DPI' : unitCode === 2 ? 'DPC' : 'None';
          return { dpiX, dpiY, unit, hasJfif: true };
        }
        offset += 2 + length;
      } else if (marker === 0xDA) {
        // Start of scan - stop parsing headers
        break;
      } else {
        const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
        offset += 2 + length;
      }
    }
  } catch {
    // Non-blocking parse error
  }
  return null;
}

/**
 * Safely adds standard JPEG Comment padding (0xFF, 0xFE) to bring
 * a JPEG file size up to a required portal minimum (e.g., minimum 20 KB).
 */
export async function padJpegToMinBytes(blob: Blob, minBytes: number): Promise<Blob> {
  if (blob.size >= minBytes) return blob;

  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  let neededPadding = minBytes - bytes.length;
  // COM segment overhead: 2 bytes marker (0xFF, 0xFE) + 2 bytes length = 4 bytes
  if (neededPadding <= 4) return blob;

  // Build array of COM segments if padding exceeds max 16-bit segment limit (65534 bytes)
  const segments: Uint8Array[] = [];
  const maxSegmentBytes = 65534;

  while (neededPadding >= 4) {
    const segTotalBytes = Math.min(maxSegmentBytes, neededPadding);
    const segmentLengthField = segTotalBytes - 2;
    const payloadLength = segTotalBytes - 4;

    const seg = new Uint8Array(segTotalBytes);
    seg[0] = 0xFF;
    seg[1] = 0xFE; // COM marker
    seg[2] = (segmentLengthField >> 8) & 0xFF;
    seg[3] = segmentLengthField & 0xFF;

    const prefix = 'PAN_PORTAL_SAFE_PAD:';
    for (let i = 0; i < prefix.length && i < payloadLength; i++) {
      seg[4 + i] = prefix.charCodeAt(i);
    }
    for (let i = prefix.length; i < payloadLength; i++) {
      seg[4 + i] = 0x20; // fill with spaces
    }

    segments.push(seg);
    neededPadding -= segTotalBytes;
  }

  const totalSegmentsLength = segments.reduce((acc, s) => acc + s.length, 0);

  let insertPos = 2;
  // If bytes[2] and bytes[3] are APP0 (0xFF, 0xE0), insert COM after APP0 so JFIF strictly stays directly after SOI
  if (bytes.length > 5 && bytes[2] === 0xFF && bytes[3] === 0xE0) {
    const app0Length = (bytes[4] << 8) | bytes[5];
    const candidatePos = 4 + app0Length;
    if (candidatePos <= bytes.length) {
      insertPos = candidatePos;
    }
  }

  // Insert all COM segments right after APP0 (or SOI if no APP0)
  const output = new Uint8Array(bytes.length + totalSegmentsLength);
  output.set(bytes.subarray(0, insertPos), 0);

  let currentOffset = insertPos;
  for (const seg of segments) {
    output.set(seg, currentOffset);
    currentOffset += seg.length;
  }

  output.set(bytes.subarray(insertPos), currentOffset);

  return new Blob([output], { type: 'image/jpeg' });
}

/**
 * Optimizes an HTML Canvas element to hit an exact KB range and embeds DPI.
 * Perfect for Protean (NSDL) and UTIITSL government portal upload compliance.
 */
export async function compressCanvasToPortalSpecs(
  canvas: HTMLCanvasElement,
  options: {
    minKb?: number;
    maxKb: number;
    dpi: number;
  }
): Promise<{
  blob: Blob;
  sizeBytes: number;
  sizeKb: number;
  quality: number;
  isCompliant: boolean;
}> {
  const minBytes = (options.minKb || 0) * 1024;
  const maxBytes = options.maxKb * 1024;
  const targetDpi = options.dpi || 200;
  // Reserve 24 bytes so appending JFIF APP0 DPI metadata once at the end stays within maxBytes.
  const searchMaxBytes = Math.max(256, maxBytes - 24);

  const encodeJpeg = (sourceCanvas: HTMLCanvasElement, q: number): Promise<Blob> =>
    new Promise((resolve) =>
      sourceCanvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', q)
    );

  let bestRawBlob: Blob | null = null;
  let bestQuality = 0.94;

  // Fast path: small portal photos (e.g. 197x276) often fit under maxBytes at 94% quality on the first pass.
  const highQualityBlob = await encodeJpeg(canvas, 0.94);
  if (highQualityBlob.size <= searchMaxBytes) {
    bestRawBlob = highQualityBlob;
    bestQuality = 0.94;
  } else {
    // Binary search JPEG quality without copying buffers for DPI on every candidate
    let low = 0.35;
    let high = 0.92;

    for (let i = 0; i < 6; i++) {
      const mid = (low + high) / 2;
      const rawBlob = await encodeJpeg(canvas, mid);

      if (rawBlob.size <= searchMaxBytes) {
        bestRawBlob = rawBlob;
        bestQuality = mid;
        low = mid;
        if ((searchMaxBytes - rawBlob.size) / searchMaxBytes < 0.05) {
          break;
        }
      } else {
        high = mid;
      }
    }

    // If still too large, force lowest quality floor
    if (!bestRawBlob || bestRawBlob.size > searchMaxBytes) {
      bestRawBlob = await encodeJpeg(canvas, 0.25);
      bestQuality = 0.25;
    }
  }

  // Adaptive downscaling only when quality floor alone cannot satisfy strict maxBytes
  let currentCanvas: HTMLCanvasElement = canvas;
  let downscalePasses = 0;
  while (
    bestRawBlob &&
    bestRawBlob.size > searchMaxBytes &&
    downscalePasses < 4 &&
    currentCanvas.width > 80 &&
    currentCanvas.height > 80
  ) {
    downscalePasses++;
    const scaleRatio = Math.sqrt(searchMaxBytes / bestRawBlob.size) * 0.95;
    const newW = Math.max(60, Math.round(currentCanvas.width * scaleRatio));
    const newH = Math.max(60, Math.round(currentCanvas.height * scaleRatio));
    const scaledCanvas = document.createElement('canvas');
    scaledCanvas.width = newW;
    scaledCanvas.height = newH;
    const scaledCtx = scaledCanvas.getContext('2d');
    if (!scaledCtx) break;
    scaledCtx.fillStyle = '#FFFFFF';
    scaledCtx.fillRect(0, 0, newW, newH);
    scaledCtx.drawImage(currentCanvas, 0, 0, newW, newH);
    if (currentCanvas !== canvas) {
      currentCanvas.width = 0;
      currentCanvas.height = 0;
    }
    currentCanvas = scaledCanvas;

    bestRawBlob = await encodeJpeg(currentCanvas, 0.65);
    bestQuality = 0.65;
  }

  if (currentCanvas !== canvas) {
    currentCanvas.width = 0;
    currentCanvas.height = 0;
  }

  // Embed JFIF DPI metadata once on the winning JPEG blob
  let bestBlob = await embedJpegDpi(bestRawBlob, targetDpi);

  // Guard against rare cases where metadata insertion pushes a tight fit slightly above maxBytes
  if (bestBlob.size > maxBytes && bestQuality > 0.25) {
    const fallbackRaw = await encodeJpeg(canvas, Math.max(0.25, bestQuality - 0.08));
    bestBlob = await embedJpegDpi(fallbackRaw, targetDpi);
  }

  // If minKb is specified and file is below minimum, pad it safely
  if (minBytes > 0 && bestBlob.size < minBytes) {
    const safeMax = Math.max(minBytes, maxBytes - 128);
    const targetPaddedBytes = Math.min(safeMax, Math.max(minBytes, minBytes + 1024));
    bestBlob = await padJpegToMinBytes(bestBlob, targetPaddedBytes);
  }

  const finalSizeBytes = bestBlob.size;
  const finalSizeKb = Math.round((finalSizeBytes / 1024) * 10) / 10;
  const isCompliant =
    finalSizeBytes <= maxBytes && (minBytes === 0 || finalSizeBytes >= minBytes);

  return {
    blob: bestBlob,
    sizeBytes: finalSizeBytes,
    sizeKb: finalSizeKb,
    quality: Math.round(bestQuality * 100) / 100,
    isCompliant,
  };
}
