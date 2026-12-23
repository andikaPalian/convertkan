// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { compressToTargetSize } from '@convertkan/core';
import { convertAndCompressImage, type RasterOutputFormat } from './image-engine';

const DEFAULT_ZIP_SAFE_LIMIT_MAX_PAGES = 40;

export function pdfHasDigitalSignature(bytes: Uint8Array): boolean {
  const sample = new TextDecoder('latin1').decode(bytes);
  const hasByteRange = sample.includes('/ByteRange');
  const hasSigMarker =
    sample.includes('/SubFilter') ||
    sample.includes('/adbe.pkcs7') ||
    sample.includes('/ETSI.CAdES');
  return hasByteRange && hasSigMarker;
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
  const saved = await merged.save({ useObjectStreams: true });
  return toPdfBlob(saved);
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

export async function watermarkPdf(
  file: Blob,
  options: { text?: string; opacity?: number; stripMetadata?: boolean },
): Promise<Blob> {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const text = options.text?.trim() ?? '';
  const opacity = Math.min(0.9, Math.max(0.05, options.opacity ?? 0.25));

  if (text) {
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      const fontSize = Math.max(16, Math.min(48, width / 12));
      const textWidth = font.widthOfTextAtSize(text, fontSize);
      page.drawText(text, {
        x: Math.max(24, (width - textWidth * 0.7) / 2),
        y: height / 2,
        size: fontSize,
        font,
        color: rgb(0.45, 0.45, 0.45),
        opacity,
        rotate: degrees(35),
      });
    }
  }

  if (options.stripMetadata) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setProducer('');
    doc.setCreator('');
  }

  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

export async function imagesToPdf(files: File[]): Promise<Blob> {
  if (files.length === 0) throw new Error('Select at least one image.');
  const doc = await PDFDocument.create();

  for (const file of files) {
    const lowerType = file.type.toLowerCase();
    const lowerName = file.name.toLowerCase();
    let imageBytes: Uint8Array;
    let isPng = lowerType === 'image/png' || lowerName.endsWith('.png');
    let isJpg =
      lowerType === 'image/jpeg' ||
      lowerType === 'image/jpg' ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg');

    if (!isPng && !isJpg) {
      const converted = await convertAndCompressImage(file, {
        outputFormat: 'jpg',
        quality: 0.9,
      });
      imageBytes = new Uint8Array(await converted.blob.arrayBuffer());
      isJpg = true;
      isPng = false;
    } else {
      imageBytes = new Uint8Array(await file.arrayBuffer());
    }

    const embedded = isPng ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(embedded.width, embedded.height));
    const width = Math.round(embedded.width * scale);
    const height = Math.round(embedded.height * scale);
    const page = doc.addPage([width, height]);
    page.drawImage(embedded, { x: 0, y: 0, width, height });
  }

  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}

async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();
  return pdfjsLib;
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

export async function pdfToImages(
  file: Blob & { name?: string },
  options: { format: RasterOutputFormat; scale?: number; quality?: number },
  onProgress?: (progress: number) => void,
): Promise<Array<{ name: string; blob: Blob }>> {
  const pdfjsLib = await loadPdfJs();
  const baseName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const scale = options.scale ?? 1.5;
  const mime =
    options.format === 'png'
      ? 'image/png'
      : options.format === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

  const results: Array<{ name: string; blob: Blob }> = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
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
    onProgress?.(Math.round((i / pdf.numPages) * 100));
  }
  return results;
}

export async function compressPdf(
  file: Blob & { name?: string },
  options: { mode: 'balanced' | 'strong'; targetBytes?: number },
  onProgress?: (progress: number) => void,
): Promise<{ blob: Blob; metTarget: boolean; pages: number }> {
  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const srcDoc = await PDFDocument.load(originalBytes);
  const pages = srcDoc.getPageCount();

  // First try lossless object-stream re-serialization via pdf-lib.
  srcDoc.setTitle('');
  srcDoc.setAuthor('');
  srcDoc.setProducer('');
  srcDoc.setCreator('');
  const optimizedBytes = await srcDoc.save({ useObjectStreams: true });
  const optimizedBlob = toPdfBlob(optimizedBytes);
  onProgress?.(20);

  if (
    options.mode === 'balanced' &&
    (!options.targetBytes || optimizedBlob.size <= options.targetBytes)
  ) {
    onProgress?.(100);
    return {
      blob: optimizedBlob.size < originalBytes.byteLength ? optimizedBlob : toPdfBlob(originalBytes),
      metTarget: !options.targetBytes || optimizedBlob.size <= options.targetBytes,
      pages,
    };
  }

  // Strong / target-size raster compression via pdfjs-dist + jpeg binary search.
  if (pages > DEFAULT_ZIP_SAFE_LIMIT_MAX_PAGES) {
    throw new Error(
      `PDF has ${pages} pages. For browser safety during strong raster compression, please split it into chunks of ${DEFAULT_ZIP_SAFE_LIMIT_MAX_PAGES} pages or fewer first.`,
    );
  }

  const pdfjsLib = await loadPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: originalBytes }).promise;
  const target = options.targetBytes ?? Math.round(originalBytes.byteLength * 0.55);

  const renderPagesAtScale = async (scale: number) => {
    const rendered: Array<{ canvas: HTMLCanvasElement; width: number; height: number }> = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      rendered.push({ canvas, width: viewport.width, height: viewport.height });
    }
    return rendered;
  };

  let scale = 1.25;
  let bestResult: { blob: Blob; metTarget: boolean } | null = null;

  for (let step = 0; step < 3; step += 1) {
    const renderedPages = await renderPagesAtScale(scale);
    onProgress?.(35 + step * 20);

    const buildPdfAtQuality = async (quality: number): Promise<Blob> => {
      const out = await PDFDocument.create();
      for (const rp of renderedPages) {
        const jpgBlob = await canvasToBlobAsync(rp.canvas, 'image/jpeg', quality);
        const img = await out.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
        const page = out.addPage([rp.width, rp.height]);
        page.drawImage(img, { x: 0, y: 0, width: rp.width, height: rp.height });
      }
      return toPdfBlob(await out.save({ useObjectStreams: true }));
    };

    const search = await compressToTargetSize(buildPdfAtQuality, {
      targetBytes: target,
      minQuality: 0.25,
      maxQuality: 0.85,
      maxIterations: 5,
    });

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
}
