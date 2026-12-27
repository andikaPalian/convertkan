// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees, rgb } from 'pdf-lib';
import { compressToTargetSize, detectFormat } from '@convertkan/core';
import {
  buildDocxFromBlocks,
  markdownToBlocks,
  sanitizePdfText,
  textPagesToMarkdown,
  type StructuredPdfPage,
} from './doc-pdf-engine';
import { convertAndCompressImage, type RasterOutputFormat } from './image-engine';
import {
  compressPdfGhostscriptOffThread,
  optimizePdfBalancedOffThread,
} from './wasm-worker-host';
import {
  WATERMARK_RGB,
  clampWatermarkOpacity,
  sanitizePdfWatermarkText,
  type WatermarkOptions,
} from './watermark';

const DEFAULT_MAX_STRONG_COMPRESS_PAGES = 40;

export interface PagePlanItem {
  pageIndex: number;
  rotationDelta?: 0 | 90 | 180 | 270;
}

export interface PdfThumbnailItem {
  pageIndex: number;
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export interface PageNumberOptions {
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right';
  format: 'n' | 'n-of-total';
  startAt?: number;
  fontSize?: number;
}

export function parsePageRange(expr: string, pageCount: number): number[] {
  const trimmed = expr.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') {
    return Array.from({ length: pageCount }, (_, i) => i);
  }
  const indices = new Set<number>();
  const parts = trimmed.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end > pageCount || start > end) {
        throw new Error(`Invalid page range "${part}" (document has ${pageCount} pages).`);
      }
      for (let p = start; p <= end; p += 1) {
        indices.add(p - 1);
      }
      continue;
    }
    if (/^\d+$/.test(part)) {
      const page = Number(part);
      if (page < 1 || page > pageCount) {
        throw new Error(`Page ${page} is out of bounds (document has ${pageCount} pages).`);
      }
      indices.add(page - 1);
      continue;
    }
    throw new Error(`Invalid page token "${part}". Use format like "1-3, 5".`);
  }
  if (indices.size === 0) {
    throw new Error('No pages selected.');
  }
  return Array.from(indices).sort((a, b) => a - b);
}

function toPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function mergePdfs(files: Array<Blob & { name?: string }>): Promise<Blob> {
  if (files.length === 0) throw new Error('Select at least one PDF file.');
  const merged = await PDFDocument.create();
  for (const file of files) {
    const src = await PDFDocument.load(await file.arrayBuffer());
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  return toPdfBlob(await merged.save({ useObjectStreams: true }));
}

export async function splitPdf(
  file: Blob & { name?: string },
  mode: 'range' | 'each',
  rangeExpr?: string,
): Promise<Array<{ name: string; blob: Blob }>> {
  const baseName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const src = await PDFDocument.load(await file.arrayBuffer());
  const total = src.getPageCount();

  if (mode === 'each') {
    const results: Array<{ name: string; blob: Blob }> = [];
    for (let i = 0; i < total; i += 1) {
      const doc = await PDFDocument.create();
      const [page] = await doc.copyPages(src, [i]);
      if (page) doc.addPage(page);
      results.push({
        name: `${baseName}-page-${i + 1}.pdf`,
        blob: toPdfBlob(await doc.save({ useObjectStreams: true })),
      });
    }
    return results;
  }

  const indices = parsePageRange(rangeExpr ?? 'all', total);
  const doc = await PDFDocument.create();
  const pages = await doc.copyPages(src, indices);
  for (const page of pages) {
    doc.addPage(page);
  }
  return [
    {
      name: `${baseName}-split.pdf`,
      blob: toPdfBlob(await doc.save({ useObjectStreams: true })),
    },
  ];
}

export async function organizePdfPages(
  file: Blob,
  plan: PagePlanItem[],
): Promise<Blob> {
  if (plan.length === 0) {
    throw new Error('Keep at least one page in the document.');
  }
  const src = await PDFDocument.load(await file.arrayBuffer());
  const pageCount = src.getPageCount();
  const out = await PDFDocument.create();

  for (const item of plan) {
    if (item.pageIndex < 0 || item.pageIndex >= pageCount) {
      throw new Error(`Invalid page index: ${item.pageIndex + 1}`);
    }
    const [copied] = await out.copyPages(src, [item.pageIndex]);
    if (copied) {
      const delta = item.rotationDelta ?? 0;
      if (delta !== 0) {
        copied.setRotation(degrees((copied.getRotation().angle + delta) % 360));
      }
      out.addPage(copied);
    }
  }
  return toPdfBlob(await out.save({ useObjectStreams: true }));
}

export async function rotatePdf(
  file: Blob,
  angle: 90 | 180 | 270,
): Promise<Blob> {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  for (const page of doc.getPages()) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + angle) % 360));
  }
  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

export interface CleanPdfMetadataResult {
  blob: Blob;
  removedFields: string[];
  hadXmp: boolean;
  pages: number;
}

/**
 * Strips legacy /Info metadata fields, timestamps, and XMP /Metadata stream
 * while returning a summary of what was removed.
 */
export async function cleanPdfMetadata(file: Blob): Promise<CleanPdfMetadataResult> {
  const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const removedFields: string[] = [];
  const standardInfoKeys = new Set([
    '/Title',
    '/Author',
    '/Subject',
    '/Keywords',
    '/Creator',
    '/Producer',
    '/CreationDate',
    '/ModDate',
  ]);

  if (doc.getTitle()?.trim()) removedFields.push('Title');
  if (doc.getAuthor()?.trim()) removedFields.push('Author');
  if (doc.getSubject()?.trim()) removedFields.push('Subject');
  const keywords = doc.getKeywords();
  if (keywords && keywords.trim().length > 0) removedFields.push('Keywords');
  if (doc.getCreator()?.trim()) removedFields.push('Creator');
  if (doc.getProducer()?.trim()) removedFields.push('Producer');

  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookup(infoRef);
    if (infoDict instanceof PDFDict) {
      if (infoDict.has(PDFName.of('CreationDate'))) removedFields.push('CreationDate');
      if (infoDict.has(PDFName.of('ModDate'))) removedFields.push('ModDate');
      const hasCustomKeys = infoDict
        .entries()
        .some(([key]) => !standardInfoKeys.has(key.toString()));
      if (hasCustomKeys) removedFields.push('Custom Info');
    }
  }

  const hadXmp = doc.catalog.has(PDFName.of('Metadata'));
  if (hadXmp) removedFields.push('XMP Metadata');
  let hasPieceInfo = doc.catalog.has(PDFName.of('PieceInfo'));
  let hasPageXmp = false;
  for (const page of doc.getPages()) {
    if (page.node.has(PDFName.of('Metadata'))) hasPageXmp = true;
    if (page.node.has(PDFName.of('PieceInfo'))) hasPieceInfo = true;
  }
  if (hasPageXmp) removedFields.push('Page XMP Metadata');
  if (hasPieceInfo) removedFields.push('PieceInfo');

  stripPdfMetadata(doc);
  return {
    blob: toPdfBlob(await doc.save({ useObjectStreams: true })),
    removedFields,
    hadXmp: hadXmp || hasPageXmp,
    pages: doc.getPageCount(),
  };
}

/**
 * Clears legacy /Info metadata fields (including custom keys and timestamps),
 * /PieceInfo, and catalog/page XMP /Metadata streams.
 */
export function stripPdfMetadata(doc: PDFDocument): void {
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookup(infoRef);
    if (infoDict instanceof PDFDict) {
      for (const [key] of infoDict.entries()) {
        infoDict.delete(key);
      }
    }
    delete doc.context.trailerInfo.Info;
  }
  doc.catalog.delete(PDFName.of('Metadata'));
  doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of('Metadata'));
    page.node.delete(PDFName.of('PieceInfo'));
  }
}

/**
 * Strips EXIF/XMP (APP1), APP12, IPTC (APP13), and comment (COM) segments from JPEG bytes.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }
  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;

  while (pos + 1 < bytes.byteLength) {
    if (bytes[pos] !== 0xff) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    // Skip repeated 0xFF fill bytes per ITU-T T.81 before reading the marker byte.
    let markerPos = pos + 1;
    while (markerPos < bytes.byteLength && bytes[markerPos] === 0xff) {
      markerPos += 1;
    }
    if (markerPos >= bytes.byteLength) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const marker = bytes[markerPos]!;
    if (marker === 0xda || marker === 0xd9) {
      // SOS (Start of Scan) or EOI: preserve the rest verbatim.
      chunks.push(bytes.subarray(pos));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(bytes.subarray(pos, markerPos + 1));
      pos = markerPos + 1;
      continue;
    }
    if (markerPos + 2 >= bytes.byteLength) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const length = (bytes[markerPos + 1]! << 8) | bytes[markerPos + 2]!;
    const segEnd = markerPos + 1 + length;
    if (length < 2 || segEnd > bytes.byteLength) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const isMetadata = marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe;
    if (!isMetadata) {
      chunks.push(bytes.subarray(pos, segEnd));
    }
    pos = segEnd;
  }

  let total = 0;
  for (const chunk of chunks) total += chunk.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

const PNG_META_CHUNKS = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);

/**
 * Strips EXIF and textual metadata chunks from PNG bytes while preserving image data.
 */
export function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (
    bytes.byteLength < 12 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return bytes;
  }
  const chunks: Uint8Array[] = [bytes.subarray(0, 8)];
  let pos = 8;

  while (pos + 12 <= bytes.byteLength) {
    const length =
      ((bytes[pos]! << 24) |
        (bytes[pos + 1]! << 16) |
        (bytes[pos + 2]! << 8) |
        bytes[pos + 3]!) >>>
      0;
    const chunkEnd = pos + 12 + length;
    if (chunkEnd > bytes.byteLength) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const type = String.fromCharCode(
      bytes[pos + 4]!,
      bytes[pos + 5]!,
      bytes[pos + 6]!,
      bytes[pos + 7]!,
    );
    if (!PNG_META_CHUNKS.has(type)) {
      chunks.push(bytes.subarray(pos, chunkEnd));
    }
    pos = chunkEnd;
    if (type === 'IEND') break;
  }

  let total = 0;
  for (const chunk of chunks) total += chunk.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Maps visual page coordinates (vx, vy, vAngle) on a possibly rotated PDF page
 * back into unrotated PDF user-space coordinates so watermarks, page numbers,
 * and signatures stay upright in the expected corner on /Rotate 90/180/270 pages.
 */
export function mapVisualToPdfCoords(
  rawW: number,
  rawH: number,
  pageRotation: number,
  vx: number,
  vy: number,
  vAngle = 0,
): { x: number; y: number; rotate: number; visW: number; visH: number } {
  const rot = ((Math.round(pageRotation) % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const visW = swapped ? rawH : rawW;
  const visH = swapped ? rawW : rawH;
  if (rot === 90) {
    return { x: rawW - vy, y: vx, rotate: (vAngle + 90) % 360, visW, visH };
  }
  if (rot === 180) {
    return { x: rawW - vx, y: rawH - vy, rotate: (vAngle + 180) % 360, visW, visH };
  }
  if (rot === 270) {
    return { x: vy, y: rawH - vx, rotate: (vAngle + 270) % 360, visW, visH };
  }
  return { x: vx, y: vy, rotate: vAngle, visW, visH };
}

export async function watermarkPdf(
  file: Blob,
  options: WatermarkOptions,
): Promise<Blob> {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const text = sanitizePdfWatermarkText(options.text);
  const subtext = sanitizePdfWatermarkText(options.subtext);
  const opacity = clampWatermarkOpacity(options.opacity, 0.25);
  const pattern = options.pattern ?? 'diagonal';
  const angle = typeof options.angle === 'number' && Number.isFinite(options.angle) ? options.angle : 35;
  const [r, g, b] = WATERMARK_RGB[options.color ?? 'slate'] ?? WATERMARK_RGB.slate;
  const color = rgb(r, g, b);

  if (text || subtext) {
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const subFont = await doc.embedFont(StandardFonts.Helvetica);

    for (const page of doc.getPages()) {
      const { width: rawW, height: rawH } = page.getSize();
      const pageRot = page.getRotation().angle;
      const { visW: width, visH: height } = mapVisualToPdfCoords(rawW, rawH, pageRot, 0, 0);
      const primaryText = text || subtext;
      const secondaryText = text && subtext ? subtext : '';

      if (pattern === 'tiled') {
        const fontSize = Math.max(11, Math.min(20, width / 30));
        const subFontSize = Math.max(9, fontSize * 0.72);
        const textWidth = font.widthOfTextAtSize(primaryText, fontSize);
        const subWidth = secondaryText ? subFont.widthOfTextAtSize(secondaryText, subFontSize) : 0;
        const maxLabelWidth = Math.max(textWidth, subWidth);
        const stepX = Math.max(maxLabelWidth + 72, width / 2.2);
        const stepY = Math.max(fontSize * 4.5, 110);

        let row = 0;
        for (let y = -height * 0.1; y <= height * 1.1; y += stepY) {
          const offsetX = row % 2 === 1 ? stepX / 2 : 0;
          for (let x = -width * 0.2 - offsetX; x <= width * 1.1; x += stepX) {
            const p = mapVisualToPdfCoords(rawW, rawH, pageRot, x, y, angle);
            page.drawText(primaryText, {
              x: p.x,
              y: p.y,
              size: fontSize,
              font,
              color,
              opacity,
              rotate: degrees(p.rotate),
            });
            if (secondaryText) {
              const sp = mapVisualToPdfCoords(
                rawW,
                rawH,
                pageRot,
                x + fontSize * 0.6,
                y - fontSize * 1.15,
                angle,
              );
              page.drawText(secondaryText, {
                x: sp.x,
                y: sp.y,
                size: subFontSize,
                font: subFont,
                color,
                opacity: Math.max(0.05, opacity * 0.9),
                rotate: degrees(sp.rotate),
              });
            }
          }
          row += 1;
        }
      } else {
        const fontSize = Math.max(16, Math.min(48, width / 12));
        const textWidth = font.widthOfTextAtSize(primaryText, fontSize);
        const centerX = Math.max(24, (width - textWidth * 0.7) / 2);
        const centerY = height / 2;
        const p = mapVisualToPdfCoords(rawW, rawH, pageRot, centerX, centerY, angle);

        page.drawText(primaryText, {
          x: p.x,
          y: p.y,
          size: fontSize,
          font,
          color,
          opacity,
          rotate: degrees(p.rotate),
        });
        if (secondaryText) {
          const subFontSize = Math.max(11, fontSize * 0.62);
          const subWidth = subFont.widthOfTextAtSize(secondaryText, subFontSize);
          const sp = mapVisualToPdfCoords(
            rawW,
            rawH,
            pageRot,
            Math.max(24, (width - subWidth * 0.7) / 2),
            centerY - fontSize * 1.1,
            angle,
          );
          page.drawText(secondaryText, {
            x: sp.x,
            y: sp.y,
            size: subFontSize,
            font: subFont,
            color,
            opacity: Math.max(0.05, opacity * 0.9),
            rotate: degrees(sp.rotate),
          });
        }
      }
    }
  }

  if (options.stripMetadata) {
    stripPdfMetadata(doc);
  }

  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

export async function addPageNumbersToPdf(
  file: Blob,
  options: PageNumberOptions,
): Promise<Blob> {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const startAt = options.startAt ?? 1;
  const fontSize = options.fontSize ?? 11;
  const margin = 24;

  for (let i = 0; i < total; i += 1) {
    const page = pages[i]!;
    const { width: rawW, height: rawH } = page.getSize();
    const pageRot = page.getRotation().angle;
    const { visW: width, visH: height } = mapVisualToPdfCoords(rawW, rawH, pageRot, 0, 0);
    const num = startAt + i;
    const label = options.format === 'n-of-total' ? `${num} / ${startAt + total - 1}` : String(num);
    const textWidth = font.widthOfTextAtSize(label, fontSize);

    let x = (width - textWidth) / 2;
    let y = margin;
    if (options.position === 'bottom-right') {
      x = width - textWidth - margin;
    } else if (options.position === 'bottom-left') {
      x = margin;
    } else if (options.position === 'top-right') {
      x = width - textWidth - margin;
      y = height - margin - fontSize;
    }

    const mapped = mapVisualToPdfCoords(rawW, rawH, pageRot, x, y, 0);
    page.drawText(label, {
      x: mapped.x,
      y: mapped.y,
      size: fontSize,
      font,
      color: rgb(0.25, 0.25, 0.25),
      rotate: degrees(mapped.rotate),
    });
  }

  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

export async function imagesToPdf(files: File[], signal?: AbortSignal): Promise<Blob> {
  if (files.length === 0) throw new Error('Select at least one image.');
  signal?.throwIfAborted();
  const doc = await PDFDocument.create();

  for (const file of files) {
    signal?.throwIfAborted();
    const detected = await detectFormat(file);
    let imageBytes: Uint8Array;
    const isPng = detected.id === 'png';
    const isJpg = detected.id === 'jpg';

    if (isPng) {
      imageBytes = stripPngMetadata(new Uint8Array(await file.arrayBuffer()));
    } else if (isJpg) {
      if (typeof document !== 'undefined') {
        const converted = await convertAndCompressImage(file, {
          outputFormat: 'jpg',
          quality: 0.92,
          signal,
        });
        imageBytes = new Uint8Array(await converted.blob.arrayBuffer());
      } else {
        imageBytes = stripJpegMetadata(new Uint8Array(await file.arrayBuffer()));
      }
    } else {
      const converted = await convertAndCompressImage(file, {
        outputFormat: 'jpg',
        quality: 0.9,
        signal,
      });
      imageBytes = new Uint8Array(await converted.blob.arrayBuffer());
    }

    const embedded = isPng ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(embedded.width, embedded.height));
    const width = Math.round(embedded.width * scale);
    const height = Math.round(embedded.height * scale);
    const page = doc.addPage([width, height]);
    page.drawImage(embedded, { x: 0, y: 0, width, height });
  }

  stripPdfMetadata(doc);
  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

let pdfJsPrewarmed = false;
let pdfJsWorkerBlobUrl: string | null = null;
let pdfJsWorkerBlobPromise: Promise<string> | null = null;

async function resolvePdfJsWorkerSrc(): Promise<string> {
  const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  if (
    typeof window === 'undefined' ||
    typeof fetch !== 'function' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return workerUrl;
  }
  if (pdfJsWorkerBlobUrl) return pdfJsWorkerBlobUrl;
  if (!pdfJsWorkerBlobPromise) {
    pdfJsWorkerBlobPromise = fetch(workerUrl)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch PDF.js worker (${res.status})`);
        }
        const blob = new Blob([await res.arrayBuffer()], { type: 'text/javascript' });
        pdfJsWorkerBlobUrl = URL.createObjectURL(blob);
        return pdfJsWorkerBlobUrl;
      })
      .catch((err) => {
        pdfJsWorkerBlobPromise = null;
        throw err;
      });
  }
  return pdfJsWorkerBlobPromise;
}

async function loadPdfJs() {
  const [pdfjsLib, workerSrc] = await Promise.all([
    import('pdfjs-dist'),
    resolvePdfJsWorkerSrc(),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
  return pdfjsLib;
}

export async function prewarmPdfJs(): Promise<void> {
  if (
    pdfJsPrewarmed ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.onLine
  ) {
    return;
  }
  await loadPdfJs();
  pdfJsPrewarmed = true;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Failed to encode ${mime}`))),
      mime,
      quality,
    );
  });
}

export async function renderPdfThumbnails(
  file: Blob,
  scale = 0.35,
  options?: { signal?: AbortSignal; maxPages?: number },
): Promise<PdfThumbnailItem[]> {
  options?.signal?.throwIfAborted();
  const maxPages = options?.maxPages ?? 150;
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const items: PdfThumbnailItem[] = [];

  try {
    if (pdf.numPages > maxPages) {
      throw new Error(
        `PDF has ${pdf.numPages} pages (thumbnail limit is ${maxPages} pages for browser memory safety). Split the PDF first.`,
      );
    }
    for (let i = 1; i <= pdf.numPages; i += 1) {
      options?.signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      let viewport = page.getViewport({ scale });
      const maxDim = Math.max(viewport.width, viewport.height);
      if (maxDim > 1024) {
        viewport = page.getViewport({ scale: scale * (1024 / maxDim) });
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        items.push({
          pageIndex: i - 1,
          pageNumber: i,
          dataUrl: canvas.toDataURL('image/jpeg', 0.72),
          width: canvas.width,
          height: canvas.height,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    return items;
  } finally {
    await loadingTask.destroy();
  }
}

export interface PdfPreviewSession {
  readonly numPages: number;
  renderPage(
    pageIndex: number | 'last',
    scale?: number,
    rotationDelta?: 0 | 90 | 180 | 270,
  ): Promise<string>;
  destroy(): Promise<void>;
}

export async function openPdfPreviewSession(file: Blob): Promise<PdfPreviewSession> {
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  return {
    numPages: pdf.numPages,
    async renderPage(
      pageIndex: number | 'last',
      scale = 1.75,
      rotationDelta: 0 | 90 | 180 | 270 = 0,
    ): Promise<string> {
      const resolvedIndex = pageIndex === 'last' ? Math.max(0, pdf.numPages - 1) : pageIndex;
      if (resolvedIndex < 0 || resolvedIndex >= pdf.numPages) {
        throw new Error(`Invalid PDF page index: ${resolvedIndex}`);
      }
      const page = await pdf.getPage(resolvedIndex + 1);
      const rotation = (page.rotate + rotationDelta) % 360;
      let viewport = page.getViewport({ scale, rotation });
      const maxDim = Math.max(viewport.width, viewport.height);
      if (maxDim > 2048) {
        viewport = page.getViewport({ scale: scale * (2048 / maxDim), rotation });
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        return canvas.toDataURL('image/jpeg', 0.92);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
    async destroy(): Promise<void> {
      await loadingTask.destroy();
    },
  };
}

export async function renderPdfPagePreview(
  file: Blob,
  pageIndex: number | 'last',
  scale = 1.75,
  rotationDelta: 0 | 90 | 180 | 270 = 0,
): Promise<string> {
  const session = await openPdfPreviewSession(file);
  try {
    return await session.renderPage(pageIndex, scale, rotationDelta);
  } finally {
    await session.destroy();
  }
}

export async function extractPdfText(
  file: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<{ text: string; pages: number }> {
  signal?.throwIfAborted();
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const sections: string[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i += 1) {
      signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const lines = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter((s) => s.length > 0)
        .join(' ');
      sections.push(`--- Page ${i} ---\n${lines}`);
      onProgress?.(Math.round((i / pdf.numPages) * 100));
    }

    return { text: sections.join('\n\n'), pages: pdf.numPages };
  } finally {
    await loadingTask.destroy();
  }
}

export async function pdfToImages(
  file: Blob & { name?: string },
  options: {
    format: Exclude<RasterOutputFormat, 'avif'>;
    scale?: number;
    quality?: number;
    signal?: AbortSignal;
  },
  onProgress?: (progress: number) => void,
): Promise<Array<{ name: string; blob: Blob }>> {
  options.signal?.throwIfAborted();
  const pdfjsLib = await loadPdfJs();
  const baseName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const scale = options.scale ?? 1.5;
  const maxPages = 200;
  const mime =
    options.format === 'png'
      ? 'image/png'
      : options.format === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

  const results: Array<{ name: string; blob: Blob }> = [];
  try {
    if (pdf.numPages > maxPages) {
      throw new Error(
        `PDF has ${pdf.numPages} pages (image export limit is ${maxPages} pages for browser memory safety). Split the PDF first.`,
      );
    }
    for (let i = 1; i <= pdf.numPages; i += 1) {
      options.signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      let viewport = page.getViewport({ scale });
      const maxDim = Math.max(viewport.width, viewport.height);
      if (maxDim > 4096) {
        viewport = page.getViewport({ scale: scale * (4096 / maxDim) });
      }
      const area = viewport.width * viewport.height;
      if (area > 16_777_216) {
        viewport = page.getViewport({
          scale: Math.sqrt(16_777_216 / area) * viewport.scale,
        });
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable.');
        if (options.format === 'jpg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const blob = await canvasToBlobAsync(
          canvas,
          mime,
          options.format === 'png' ? undefined : (options.quality ?? 0.85),
        );
        results.push({
          name: `${baseName}-page-${i}.${options.format}`,
          blob,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
      onProgress?.(Math.round((i / pdf.numPages) * 100));
    }
    return results;
  } finally {
    await loadingTask.destroy();
  }
}

export async function compressPdf(
  file: Blob & { name?: string },
  options: { mode: 'vector' | 'balanced' | 'strong'; targetBytes?: number; signal?: AbortSignal },
  onProgress?: (progress: number) => void,
): Promise<{ blob: Blob; metTarget: boolean; pages: number }> {
  options.signal?.throwIfAborted();

  if (options.mode === 'vector') {
    const gsResult = await compressPdfGhostscriptOffThread(
      file,
      { preset: 'ebook', targetBytes: options.targetBytes },
      onProgress,
      options.signal,
    );
    return {
      blob: gsResult.blob,
      metTarget: gsResult.metTarget,
      pages: gsResult.pages,
    };
  }

  const { blob: optimizedBlob, pages, originalBytes: originalSize } =
    await optimizePdfBalancedOffThread(file, options.signal);
  onProgress?.(20);

  if (
    options.mode === 'balanced' &&
    (!options.targetBytes || optimizedBlob.size <= options.targetBytes)
  ) {
    onProgress?.(100);
    return {
      blob: optimizedBlob.size < originalSize ? optimizedBlob : file,
      metTarget: !options.targetBytes || optimizedBlob.size <= options.targetBytes,
      pages,
    };
  }

  if (pages > DEFAULT_MAX_STRONG_COMPRESS_PAGES) {
    throw new Error(
      `PDF has ${pages} pages. For browser safety during strong raster compression, please split it into chunks of ${DEFAULT_MAX_STRONG_COMPRESS_PAGES} pages or fewer first.`,
    );
  }

  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: originalBytes });
  const pdf = await loadingTask.promise;
  const target = options.targetBytes ?? Math.round(originalBytes.byteLength * 0.55);

  const renderPagesAtScale = async (scale: number) => {
    const rendered: Array<{ canvas: HTMLCanvasElement; width: number; height: number }> = [];
    try {
      for (let i = 1; i <= pdf.numPages; i += 1) {
        options.signal?.throwIfAborted();
        const page = await pdf.getPage(i);
        let viewport = page.getViewport({ scale });
        const maxDim = Math.max(viewport.width, viewport.height);
        if (maxDim > 1800) {
          viewport = page.getViewport({ scale: scale * (1800 / maxDim) });
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          canvas.width = 0;
          canvas.height = 0;
          throw new Error('Canvas 2D context is unavailable.');
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        rendered.push({ canvas, width: viewport.width, height: viewport.height });
      }
      return rendered;
    } catch (err) {
      for (const rp of rendered) {
        rp.canvas.width = 0;
        rp.canvas.height = 0;
      }
      throw err;
    }
  };

  let scale = 1.25;
  let bestResult: { blob: Blob; metTarget: boolean } | null = null;

  try {
    for (let step = 0; step < 3; step += 1) {
      options.signal?.throwIfAborted();
      const renderedPages = await renderPagesAtScale(scale);
      onProgress?.(35 + step * 20);

      let search: Awaited<ReturnType<typeof compressToTargetSize>>;
      try {
        const buildPdfAtQuality = async (quality: number): Promise<Blob> => {
          options.signal?.throwIfAborted();
          const out = await PDFDocument.create();
          for (const rp of renderedPages) {
            options.signal?.throwIfAborted();
            const jpgBlob = await canvasToBlobAsync(rp.canvas, 'image/jpeg', quality);
            const img = await out.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
            const page = out.addPage([rp.width, rp.height]);
            page.drawImage(img, { x: 0, y: 0, width: rp.width, height: rp.height });
          }
          stripPdfMetadata(out);
          return toPdfBlob(await out.save({ useObjectStreams: true }));
        };

        search = await compressToTargetSize(buildPdfAtQuality, {
          targetBytes: target,
          minQuality: 0.25,
          maxQuality: 0.85,
          maxIterations: 5,
        });
      } finally {
        for (const rp of renderedPages) {
          rp.canvas.width = 0;
          rp.canvas.height = 0;
        }
      }

      if (!bestResult || search.blob.size < bestResult.blob.size) {
        bestResult = { blob: search.blob, metTarget: search.metTarget };
      }
      if (search.metTarget) {
        onProgress?.(100);
        return { blob: search.blob, metTarget: true, pages };
      }
      scale *= 0.78;
    }

    onProgress?.(100);
    return {
      blob: bestResult!.blob,
      metTarget: bestResult!.metTarget,
      pages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface PdfVisualSignOptions {
  signaturePngBytes: Uint8Array;
  pageTarget: 'last' | 'first' | 'all' | number;
  position: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'center';
  widthRatio?: number;
  dateText?: string;
}

export async function signPdfVisual(
  file: Blob,
  options: PdfVisualSignOptions,
): Promise<Blob> {
  if (!options.signaturePngBytes || options.signaturePngBytes.byteLength === 0) {
    throw new Error('Draw or upload a signature image first.');
  }
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const pages = doc.getPages();
  if (pages.length === 0) {
    throw new Error('This PDF has no pages.');
  }

  const signatureImg = await doc.embedPng(options.signaturePngBytes);
  const dateLabel = options.dateText ? sanitizePdfText(options.dateText).trim() : '';
  const dateFont = dateLabel ? await doc.embedFont(StandardFonts.Helvetica) : undefined;
  const widthRatio = Math.max(0.12, Math.min(0.55, options.widthRatio ?? 0.28));

  const targetIndices: number[] = [];
  if (options.pageTarget === 'all') {
    for (let i = 0; i < pages.length; i += 1) targetIndices.push(i);
  } else if (options.pageTarget === 'first') {
    targetIndices.push(0);
  } else if (options.pageTarget === 'last') {
    targetIndices.push(pages.length - 1);
  } else {
    const idx = Math.max(0, Math.min(pages.length - 1, Math.floor(options.pageTarget) - 1));
    targetIndices.push(idx);
  }

  for (const idx of targetIndices) {
    const page = pages[idx]!;
    const { width: rawW, height: rawH } = page.getSize();
    const pageRot = page.getRotation().angle;
    const { visW: width, visH: height } = mapVisualToPdfCoords(rawW, rawH, pageRot, 0, 0);
    const sigWidth = width * widthRatio;
    const scale = sigWidth / Math.max(1, signatureImg.width);
    const sigHeight = Math.min(height * 0.28, signatureImg.height * scale);
    const finalWidth = sigHeight * (signatureImg.width / Math.max(1, signatureImg.height));
    const marginX = 36;
    const marginY = dateLabel ? 48 : 32;

    let x = width - finalWidth - marginX;
    let y = marginY;
    if (options.position === 'bottom-left') {
      x = marginX;
    } else if (options.position === 'bottom-center') {
      x = (width - finalWidth) / 2;
    } else if (options.position === 'center') {
      x = (width - finalWidth) / 2;
      y = (height - sigHeight) / 2;
    }

    const mapped = mapVisualToPdfCoords(rawW, rawH, pageRot, x, y, 0);
    page.drawImage(signatureImg, {
      x: mapped.x,
      y: mapped.y,
      width: finalWidth,
      height: sigHeight,
      rotate: degrees(mapped.rotate),
    });

    if (dateLabel && dateFont) {
      const dm = mapVisualToPdfCoords(rawW, rawH, pageRot, x, Math.max(12, y - 14), 0);
      page.drawText(dateLabel, {
        x: dm.x,
        y: dm.y,
        size: 9.5,
        font: dateFont,
        color: rgb(0.2, 0.2, 0.22),
        rotate: degrees(dm.rotate),
      });
    }
  }

  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

export async function extractPdfStructuredPages(
  file: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<StructuredPdfPage[]> {
  signal?.throwIfAborted();
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages: StructuredPdfPage[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i += 1) {
      signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const rows = new Map<number, Array<{ x: number; text: string; size: number }>>();

      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const transform = item.transform as number[];
        const x = transform[4] ?? 0;
        const y = transform[5] ?? 0;
        const size = Math.max(6, Math.hypot(transform[0] ?? 0, transform[1] ?? 0) || item.height || 11);
        const yKey = Math.round(y / 3) * 3;
        const list = rows.get(yKey) ?? [];
        list.push({ x, text: item.str, size });
        rows.set(yKey, list);
      }

      const sortedRows = Array.from(rows.entries()).sort((a, b) => b[0] - a[0]);
      const lines = sortedRows.map(([, items]) => {
        items.sort((a, b) => a.x - b.x);
        const text = items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
        const maxSize = items.reduce((max, it) => Math.max(max, it.size), 0);
        return { text, fontSize: maxSize };
      });

      pages.push({ pageNumber: i, lines });
      onProgress?.(Math.round((i / pdf.numPages) * 100));
    }

    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

export async function pdfToMarkdown(
  file: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<{ markdown: string; pages: number; blob: Blob }> {
  const pages = await extractPdfStructuredPages(file, onProgress, signal);
  const markdown = textPagesToMarkdown(pages);
  return {
    markdown,
    pages: pages.length,
    blob: new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
  };
}

export async function pdfToDocx(
  file: Blob,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; pages: number; wordCount: number; markdownPreview: string }> {
  const md = await pdfToMarkdown(file, onProgress, signal);
  const blocks = markdownToBlocks(md.markdown);
  const blob = buildDocxFromBlocks(blocks);
  const wordCount = md.markdown.trim() ? md.markdown.trim().split(/\s+/).length : 0;
  return {
    blob,
    pages: md.pages,
    wordCount,
    markdownPreview: md.markdown,
  };
}
