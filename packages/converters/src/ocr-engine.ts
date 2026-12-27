// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { Block, Lang } from 'tesseract.js';
import { sha256Hex } from './media-ffmpeg';
import { buildSearchablePdf, type OcrPageInput, type OcrWordBox } from './ocr-pdf';

export type OcrLangCode = 'eng' | 'ind';
export type OcrLanguage = 'eng' | 'ind' | 'eng+ind';
export type OcrOutputFormat = 'searchable-pdf' | 'txt';
export type OcrStage =
  | 'downloading-model'
  | 'verifying-model'
  | 'loading-engine'
  | 'recognizing'
  | 'building-pdf';

export interface OcrOptions {
  language: OcrLanguage;
  outputFormat: OcrOutputFormat;
  ocrAssetBase?: string;
  langBaseUrl?: string;
  maxPages?: number;
  signal?: AbortSignal;
}

export interface OcrResult {
  blob: Blob;
  text: string;
  outputFormat: OcrOutputFormat;
  pageCount: number;
  wordCount: number;
  confidence: number;
}

export const OCR_MODEL_CACHE_NAME = 'convertkan-ocr-v1';
export const DEFAULT_OCR_DATA_BASE_URL = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data';
export const DEFAULT_OCR_ASSET_BASE = '/ocr';
export const DEFAULT_MAX_OCR_PAGES = 40;

// Official @tesseract.js-data@1.0.0 4.0.0_best_int models (Apache-2.0).
export const OCR_MODELS: Record<OcrLangCode, { version: string; bytes: number; sha256: string }> = {
  eng: {
    version: '1.0.0',
    bytes: 2_952_873,
    sha256: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
  },
  ind: {
    version: '1.0.0',
    bytes: 1_194_182,
    sha256: 'a8896d2f584a5baae73d658b86b765acc7b15b7ba05e014f62b1a2a23b699a91',
  },
};

export function parseOcrLangCodes(language: OcrLanguage): OcrLangCode[] {
  if (language === 'eng+ind') return ['eng', 'ind'];
  return [language];
}

export function resolveOcrModelUrl(code: OcrLangCode, baseUrl?: string): string {
  const cleanBase = (baseUrl || DEFAULT_OCR_DATA_BASE_URL).trim().replace(/\/+$/, '');
  const meta = OCR_MODELS[code];
  if (cleanBase.includes('@tesseract.js-data')) {
    return `${cleanBase}/${code}@${meta.version}/4.0.0_best_int/${code}.traineddata.gz`;
  }
  return `${cleanBase}/${code}.traineddata.gz`;
}

export function estimateOcrModelBytes(language: OcrLanguage): number {
  return parseOcrLangCodes(language).reduce((sum, code) => sum + OCR_MODELS[code].bytes, 0);
}

export async function verifyOcrModelIntegrity(
  bytes: Uint8Array,
  expectedSha256: string,
): Promise<void> {
  const actual = await sha256Hex(bytes);
  if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error('OCR language model failed SHA-256 integrity verification.');
  }
}

export async function isOcrModelCached(
  language: OcrLanguage,
  baseUrl?: string,
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(OCR_MODEL_CACHE_NAME);
    const codes = parseOcrLangCodes(language);
    for (const code of codes) {
      const hit = await cache.match(resolveOcrModelUrl(code, baseUrl));
      if (!hit) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchVerifiedOcrModel(
  code: OcrLangCode,
  baseUrl?: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const url = resolveOcrModelUrl(code, baseUrl);
  const expectedSha256 = OCR_MODELS[code].sha256;

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(OCR_MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        const bytes = new Uint8Array(await cached.arrayBuffer());
        try {
          await verifyOcrModelIntegrity(bytes, expectedSha256);
          return bytes;
        } catch {
          await cache.delete(url).catch(() => false);
        }
      }
    } catch {
      // Fall through to fresh download if cache read/verify fails.
    }
  }

  const response = await fetch(url, { signal, mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`Failed to download OCR model (${code}): HTTP ${response.status}`);
  }
  const maxBytes = OCR_MODELS[code].bytes + 256 * 1024;
  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`OCR language model (${code}) exceeded expected size limit.`);
      }
      chunks.push(value);
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new Error(`OCR language model (${code}) exceeded expected size limit.`);
    }
  }
  await verifyOcrModelIntegrity(bytes, expectedSha256);

  if (typeof caches !== 'undefined') {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const cache = await caches.open(OCR_MODEL_CACHE_NAME);
      await cache.put(
        url,
        new Response(copy.buffer, {
          status: 200,
          headers: { 'Content-Type': 'application/gzip' },
        }),
      );
    } catch {
      // Ignore CacheStorage quota errors; verified bytes are still returned.
    }
  }

  return bytes;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('OCR cancelled by user.');
    err.name = 'AbortError';
    throw err;
  }
}

function isPdfInput(file: File): boolean {
  if (file.type.toLowerCase() === 'application/pdf') return true;
  return file.name.toLowerCase().endsWith('.pdf');
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.88): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to render page image for OCR.'));
          return;
        }
        void blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      'image/jpeg',
      quality,
    );
  });
}

async function renderPdfPagesForOcr(
  file: File,
  maxPages: number,
  signal?: AbortSignal,
): Promise<Array<Omit<OcrPageInput, 'words'>>> {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;
  try {
    const count = Math.min(doc.numPages, Math.max(1, maxPages));
    if (doc.numPages > maxPages) {
      throw new Error(
        `PDF has ${doc.numPages} pages (OCR limit is ${maxPages} pages per run for browser memory safety). Split the PDF first.`,
      );
    }

    const pages: Array<Omit<OcrPageInput, 'words'>> = [];
    for (let i = 1; i <= count; i += 1) {
      throwIfAborted(signal);
      const page = await doc.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      let ocrScale = 2.0;
      const maxDim = Math.max(baseViewport.width * ocrScale, baseViewport.height * ocrScale);
      if (maxDim > 2400) {
        ocrScale *= 2400 / maxDim;
      }
      const area = baseViewport.width * ocrScale * baseViewport.height * ocrScale;
      if (area > 12_000_000) {
        ocrScale *= Math.sqrt(12_000_000 / area);
      }
      const viewport = page.getViewport({ scale: ocrScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        const imageBytes = await canvasToJpegBytes(canvas, 0.86);
        pages.push({
          imageBytes,
          imageMime: 'image/jpeg',
          widthPx: canvas.width,
          heightPx: canvas.height,
          pageWidthPt: baseViewport.width,
          pageHeightPt: baseViewport.height,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    return pages;
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

async function renderImageForOcr(file: File): Promise<Array<Omit<OcrPageInput, 'words'>>> {
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const { decodeHeicToRgba, isHeicBytes } = await import('./image-heic');

  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');

    if (isHeicBytes(header, file)) {
      const rgba = await decodeHeicToRgba(new Uint8Array(await file.arrayBuffer()));
      canvas.width = Math.max(1, rgba.width);
      canvas.height = Math.max(1, rgba.height);
      const copy = new Uint8ClampedArray(rgba.data.byteLength);
      copy.set(rgba.data);
      ctx.putImageData(new ImageData(copy, rgba.width, rgba.height), 0, 0);
    } else {
      const bitmap = await createImageBitmap(file);
      try {
        canvas.width = Math.max(1, bitmap.width);
        canvas.height = Math.max(1, bitmap.height);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0);
      } finally {
        bitmap.close();
      }
    }

    const imageBytes = await canvasToJpegBytes(canvas, 0.9);
    return [
      {
        imageBytes,
        imageMime: 'image/jpeg',
        widthPx: canvas.width,
        heightPx: canvas.height,
      },
    ];
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function extractWordBoxes(blocks: Block[] | null | undefined): OcrWordBox[] {
  const words: OcrWordBox[] = [];
  if (!blocks) return words;
  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const word of line.words ?? []) {
          const text = word.text?.trim();
          if (!text || !word.bbox) continue;
          words.push({ text, bbox: word.bbox });
        }
      }
    }
  }
  return words;
}

export async function runOcr(
  file: File,
  options: OcrOptions,
  onProgress?: (progress: number, stage: OcrStage) => void,
): Promise<OcrResult> {
  throwIfAborted(options.signal);
  const codes = parseOcrLangCodes(options.language);
  const maxPages = options.maxPages ?? DEFAULT_MAX_OCR_PAGES;
  const assetBase = (options.ocrAssetBase || DEFAULT_OCR_ASSET_BASE).replace(/\/+$/, '');

  onProgress?.(5, 'downloading-model');
  const langEntries: Lang[] = [];
  for (let i = 0; i < codes.length; i += 1) {
    throwIfAborted(options.signal);
    const code = codes[i]!;
    onProgress?.(5 + Math.round((i / codes.length) * 15), 'downloading-model');
    const data = await fetchVerifiedOcrModel(code, options.langBaseUrl, options.signal);
    onProgress?.(12 + Math.round(((i + 1) / codes.length) * 10), 'verifying-model');
    langEntries.push({ code, data });
  }

  throwIfAborted(options.signal);
  onProgress?.(25, 'loading-engine');

  const rawPages = isPdfInput(file)
    ? await renderPdfPagesForOcr(file, maxPages, options.signal)
    : await renderImageForOcr(file);

  let currentPageIndex = 0;
  let totalPageCount = Math.max(1, rawPages.length);

  throwIfAborted(options.signal);
  const { createWorker, OEM } = await import('tesseract.js');
  const worker = await createWorker(langEntries, OEM.LSTM_ONLY, {
    workerPath: `${assetBase}/worker.min.js`,
    corePath: assetBase,
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
    logger: (msg) => {
      if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
        const clamped = Math.max(0, Math.min(1, msg.progress));
        const mapped = 30 + Math.round(((currentPageIndex + clamped) / totalPageCount) * 58);
        onProgress?.(Math.min(89, mapped), 'recognizing');
      }
    },
  });

  const abortListener = () => {
    void worker.terminate();
  };
  options.signal?.addEventListener('abort', abortListener, { once: true });

  try {
    const pagesWithWords: OcrPageInput[] = [];
    const texts: string[] = [];
    let totalConfidence = 0;
    let totalWords = 0;
    totalPageCount = Math.max(1, rawPages.length);

    for (let i = 0; i < rawPages.length; i += 1) {
      throwIfAborted(options.signal);
      currentPageIndex = i;
      const page = rawPages[i]!;
      const imgBlob = new Blob([page.imageBytes.buffer.slice(page.imageBytes.byteOffset, page.imageBytes.byteOffset + page.imageBytes.byteLength) as ArrayBuffer], {
        type: page.imageMime,
      });

      const pageBase = 30 + Math.round((i / totalPageCount) * 58);
      onProgress?.(pageBase, 'recognizing');

      let result: Awaited<ReturnType<typeof worker.recognize>>;
      try {
        result = await worker.recognize(imgBlob, {}, { text: true, blocks: true });
      } catch (err) {
        if (options.signal?.aborted) {
          throwIfAborted(options.signal);
        }
        throw err;
      }
      const pageText = (result.data.text ?? '').trim();
      const words = extractWordBoxes(result.data.blocks);
      texts.push(pageText);
      totalWords += words.length || (pageText ? pageText.split(/\s+/).length : 0);
      totalConfidence += Number.isFinite(result.data.confidence) ? result.data.confidence : 0;

      pagesWithWords.push({
        ...page,
        words,
      });
    }

    throwIfAborted(options.signal);
    const fullText = texts.filter(Boolean).join('\n\n---\n\n');
    const avgConfidence = rawPages.length > 0 ? Math.round(totalConfidence / rawPages.length) : 0;

    onProgress?.(92, 'building-pdf');
    const blob =
      options.outputFormat === 'txt'
        ? new Blob([fullText], { type: 'text/plain;charset=utf-8' })
        : await buildSearchablePdf(pagesWithWords, { stripMetadata: true });

    onProgress?.(100, 'building-pdf');
    return {
      blob,
      text: fullText,
      outputFormat: options.outputFormat,
      pageCount: rawPages.length,
      wordCount: totalWords,
      confidence: avgConfidence,
    };
  } finally {
    options.signal?.removeEventListener('abort', abortListener);
    await worker.terminate().catch(() => {});
  }
}
