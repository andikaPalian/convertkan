// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { RgbaImageInput } from './image-codecs';
import type { GhostscriptPreset } from './pdf-ghostscript';
import type {
  CleanPdfMetadataResult,
  PageNumberOptions,
  PagePlanItem,
  PdfVisualSignOptions,
} from './pdf-engine';
import type { WatermarkOptions } from './watermark';
import type { PdfWasmWorkerRequest } from './pdf-wasm.worker';

const IMAGE_WORKER_IDLE_MS = 30_000;
const OFFLINE_ENGINE_ERROR =
  'This tool’s local engine is not cached for offline use yet. Connect to the internet briefly once, then try again.';

function workerLoadError(onlineMessage: string): Error {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new Error(OFFLINE_ENGINE_ERROR);
  }
  return new Error(onlineMessage);
}

interface ImageWorkerResponse<T> {
  id: number;
  progress?: number;
  result?: T;
  error?: string;
}

interface PdfWorkerResponse<T> {
  progress?: number;
  result?: T;
  error?: string;
}

function createAbortError(): DOMException {
  return new DOMException('Canceled', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

function canUseBrowserWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof window !== 'undefined';
}

function cloneToOwnedUint8(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function cloneToOwnedClamped(bytes: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const copy = new Uint8ClampedArray(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function runPdfWasmJob<T>(
  payload: PdfWasmWorkerRequest,
  options?: { onProgress?: (progress: number) => void; signal?: AbortSignal },
): Promise<T> {
  const signal = options?.signal;
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const worker = new Worker(new URL('./pdf-wasm.worker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;

    const close = () => {
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      close();
      reject(createAbortError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = ({ data }: MessageEvent<PdfWorkerResponse<T>>) => {
      if (typeof data.progress === 'number') {
        options?.onProgress?.(data.progress);
        return;
      }
      if (settled) return;
      settled = true;
      close();
      if ('error' in data && data.error !== undefined) {
        reject(new Error(data.error));
      } else {
        resolve(data.result as T);
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      close();
      reject(workerLoadError('PDF worker failed. Reload and try again.'));
    };

    worker.onmessageerror = () => {
      if (settled) return;
      settled = true;
      close();
      reject(new Error('PDF worker message error. Reload and try again.'));
    };

    worker.postMessage(payload);
  });
}

let imageWorker: Worker | null = null;
let imageWorkerIdleTimer: ReturnType<typeof setTimeout> | null = null;
let imageWorkerNextId = 1;
let imageJobChain: Promise<void> = Promise.resolve();

export function terminateImageWasmWorker(): void {
  if (imageWorkerIdleTimer) {
    clearTimeout(imageWorkerIdleTimer);
    imageWorkerIdleTimer = null;
  }
  if (imageWorker) {
    imageWorker.terminate();
    imageWorker = null;
  }
}

function scheduleImageWorkerIdleCleanup(): void {
  if (imageWorkerIdleTimer) {
    clearTimeout(imageWorkerIdleTimer);
  }
  imageWorkerIdleTimer = setTimeout(() => {
    terminateImageWasmWorker();
  }, IMAGE_WORKER_IDLE_MS);
}

function runImageWasmJob<T>(
  payload: Record<string, unknown>,
  transfer: Transferable[],
  options?: { onProgress?: (progress: number) => void; signal?: AbortSignal },
): Promise<T> {
  const signal = options?.signal;

  const execute = (): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(createAbortError());
        return;
      }

      if (imageWorkerIdleTimer) {
        clearTimeout(imageWorkerIdleTimer);
        imageWorkerIdleTimer = null;
      }

      const worker =
        imageWorker ??
        (imageWorker = new Worker(new URL('./image-wasm.worker.ts', import.meta.url), {
          type: 'module',
        }));

      const id = imageWorkerNextId;
      imageWorkerNextId += 1;
      let settled = false;

      const detach = () => {
        signal?.removeEventListener('abort', onAbort);
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        detach();
        terminateImageWasmWorker();
        reject(createAbortError());
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = ({ data }: MessageEvent<ImageWorkerResponse<T>>) => {
        if (data.id !== id) return;
        if (typeof data.progress === 'number') {
          options?.onProgress?.(data.progress);
          return;
        }
        if (settled) return;
        settled = true;
        detach();
        scheduleImageWorkerIdleCleanup();
        if ('error' in data && data.error !== undefined) {
          reject(new Error(data.error));
        } else {
          resolve(data.result as T);
        }
      };

      worker.onerror = () => {
        if (settled) return;
        settled = true;
        detach();
        terminateImageWasmWorker();
        reject(workerLoadError('Image codec worker failed. Reload and try again.'));
      };

      worker.onmessageerror = () => {
        if (settled) return;
        settled = true;
        detach();
        terminateImageWasmWorker();
        reject(new Error('Image codec worker message error. Reload and try again.'));
      };

      worker.postMessage({ ...payload, id }, transfer);
    });

  const jobPromise = imageJobChain.then(execute, execute);
  imageJobChain = jobPromise.then(
    () => undefined,
    () => undefined,
  );
  return jobPromise;
}

export async function encodeMozJpegOffThread(
  imageData: RgbaImageInput,
  quality: number,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { encodeMozJpeg } = await import('./image-codecs');
    return encodeMozJpeg(imageData, quality);
  }
  const owned = cloneToOwnedClamped(imageData.data);
  return runImageWasmJob<Blob>(
    {
      type: 'mozjpeg-encode',
      data: owned,
      width: imageData.width,
      height: imageData.height,
      quality,
    },
    [owned.buffer],
    { signal },
  );
}

export async function optimizePngOxiPngOffThread(
  pngBytes: Uint8Array,
  level = 2,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { optimizePngOxiPng } = await import('./image-codecs');
    return optimizePngOxiPng(pngBytes, level);
  }
  const owned = cloneToOwnedUint8(pngBytes);
  return runImageWasmJob<Blob>(
    {
      type: 'oxipng-optimize',
      pngBytes: owned,
      level,
    },
    [owned.buffer],
    { signal },
  );
}

export async function encodeAvifOffThread(
  imageData: RgbaImageInput,
  quality: number,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { encodeAvif } = await import('./image-codecs');
    return encodeAvif(imageData, quality);
  }
  const owned = cloneToOwnedClamped(imageData.data);
  return runImageWasmJob<Blob>(
    {
      type: 'avif-encode',
      data: owned,
      width: imageData.width,
      height: imageData.height,
      quality,
    },
    [owned.buffer],
    { signal },
  );
}

export async function decodeAvifOffThread(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { decodeAvifToRgba } = await import('./image-codecs');
    return decodeAvifToRgba(bytes);
  }
  const owned = cloneToOwnedUint8(bytes);
  return runImageWasmJob<{ width: number; height: number; data: Uint8ClampedArray }>(
    {
      type: 'avif-decode',
      bytes: owned,
    },
    [owned.buffer],
    { signal },
  );
}

export async function decodeHeicOffThread(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { decodeHeicToRgba } = await import('./image-heic');
    return decodeHeicToRgba(bytes);
  }
  const owned = cloneToOwnedUint8(bytes);
  return runImageWasmJob<{ width: number; height: number; data: Uint8ClampedArray }>(
    {
      type: 'heic-decode',
      bytes: owned,
    },
    [owned.buffer],
    { signal },
  );
}

export async function encodeGifFramesOffThread(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  delayMs: number,
  repeat: number,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const gifencMod = await import('gifenc');
    const gifencDefault = gifencMod.default;
    const gifenc =
      typeof gifencMod.GIFEncoder === 'function'
        ? gifencMod
        : gifencDefault && typeof gifencDefault === 'object' && 'GIFEncoder' in gifencDefault
          ? gifencDefault
          : gifencMod;
    const { GIFEncoder, quantize, applyPalette } = gifenc;
    const gif = GIFEncoder();

    for (let i = 0; i < frames.length; i += 1) {
      throwIfAborted(signal);
      const rgba = frames[i]!;
      const palette = quantize(rgba, 256);
      const index = applyPalette(rgba, palette);
      gif.writeFrame(index, width, height, { palette, delay: delayMs, repeat });
      onProgress?.(Math.round(((i + 1) / frames.length) * 100));
    }

    gif.finish();
    const bytes = gif.bytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Blob([copy.buffer], { type: 'image/gif' });
  }

  const ownedFrames = frames.map(cloneToOwnedClamped);
  return runImageWasmJob<Blob>(
    {
      type: 'gif-encode',
      frames: ownedFrames,
      width,
      height,
      delayMs,
      repeat,
    },
    ownedFrames.map((frame) => frame.buffer),
    { onProgress, signal },
  );
}

export async function compressPdfGhostscriptOffThread(
  file: Blob,
  options: { preset?: GhostscriptPreset; targetBytes?: number },
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; metTarget: boolean; presetUsed: GhostscriptPreset; pages: number }> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const [{ compressPdfWithGhostscript }, { PDFDocument }, { stripPdfMetadata }] =
      await Promise.all([
        import('./pdf-ghostscript'),
        import('pdf-lib'),
        import('./pdf-engine'),
      ]);
    const inputBytes = new Uint8Array(await file.arrayBuffer());
    const srcDoc = await PDFDocument.load(inputBytes);
    const pages = srcDoc.getPageCount();
    const gsResult = await compressPdfWithGhostscript(file, options, onProgress);
    let finalBlob = gsResult.blob;
    try {
      const gsDoc = await PDFDocument.load(await gsResult.blob.arrayBuffer());
      stripPdfMetadata(gsDoc);
      const strippedBytes = await gsDoc.save({ useObjectStreams: true });
      const copy = new Uint8Array(strippedBytes.byteLength);
      copy.set(strippedBytes);
      const strippedBlob = new Blob([copy.buffer], { type: 'application/pdf' });
      if (
        !options.targetBytes ||
        strippedBlob.size <= options.targetBytes ||
        strippedBlob.size <= gsResult.blob.size
      ) {
        finalBlob = strippedBlob;
      }
    } catch {
      // Keep Ghostscript output if re-saving fails on a rare PDF structure.
    }
    return {
      blob: finalBlob,
      metTarget: !options.targetBytes || finalBlob.size <= options.targetBytes,
      presetUsed: gsResult.presetUsed,
      pages,
    };
  }
  return runPdfWasmJob(
    { type: 'ghostscript-compress', file, options },
    { onProgress, signal },
  );
}

export async function optimizePdfBalancedOffThread(
  file: Blob,
  signal?: AbortSignal,
): Promise<{ blob: Blob; pages: number; originalBytes: number }> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const [{ PDFDocument }, { stripPdfMetadata }] = await Promise.all([
      import('pdf-lib'),
      import('./pdf-engine'),
    ]);
    const originalBytes = new Uint8Array(await file.arrayBuffer());
    const srcDoc = await PDFDocument.load(originalBytes);
    const pages = srcDoc.getPageCount();
    stripPdfMetadata(srcDoc);
    const optimizedBytes = await srcDoc.save({ useObjectStreams: true });
    const copy = new Uint8Array(optimizedBytes.byteLength);
    copy.set(optimizedBytes);
    return {
      blob: new Blob([copy.buffer], { type: 'application/pdf' }),
      pages,
      originalBytes: originalBytes.byteLength,
    };
  }
  return runPdfWasmJob({ type: 'pdf-balanced-optimize', file }, { signal });
}

export async function protectPdfOffThread(
  file: Blob,
  options: { userPassword: string; ownerPassword?: string },
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { protectPdf } = await import('./pdf-qpdf');
    return protectPdf(file, options);
  }
  return runPdfWasmJob<Blob>({ type: 'qpdf-protect', file, options }, { signal });
}

export async function unlockPdfOffThread(
  file: Blob,
  password: string,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { unlockPdf } = await import('./pdf-qpdf');
    return unlockPdf(file, password);
  }
  return runPdfWasmJob<Blob>({ type: 'qpdf-unlock', file, password }, { signal });
}

export async function mergePdfsOffThread(
  files: Array<Blob & { name?: string }>,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { mergePdfs } = await import('./pdf-engine');
    return mergePdfs(files);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-merge', files }, { signal });
}

export async function splitPdfOffThread(
  file: Blob & { name?: string },
  mode: 'range' | 'each',
  rangeExpr?: string,
  signal?: AbortSignal,
): Promise<Array<{ name: string; blob: Blob }>> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { splitPdf } = await import('./pdf-engine');
    return splitPdf(file, mode, rangeExpr);
  }
  return runPdfWasmJob<Array<{ name: string; blob: Blob }>>(
    { type: 'pdf-split', file, name: file.name, mode, rangeExpr },
    { signal },
  );
}

export async function organizePdfPagesOffThread(
  file: Blob,
  plan: PagePlanItem[],
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { organizePdfPages } = await import('./pdf-engine');
    return organizePdfPages(file, plan);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-organize', file, plan }, { signal });
}

export async function rotatePdfOffThread(
  file: Blob,
  angle: 90 | 180 | 270,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { rotatePdf } = await import('./pdf-engine');
    return rotatePdf(file, angle);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-rotate', file, angle }, { signal });
}

export async function watermarkPdfOffThread(
  file: Blob,
  options: WatermarkOptions,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { watermarkPdf } = await import('./pdf-engine');
    return watermarkPdf(file, options);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-watermark', file, options }, { signal });
}

export async function addPageNumbersOffThread(
  file: Blob,
  options: PageNumberOptions,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { addPageNumbersToPdf } = await import('./pdf-engine');
    return addPageNumbersToPdf(file, options);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-page-numbers', file, options }, { signal });
}

export async function signPdfVisualOffThread(
  file: Blob,
  options: PdfVisualSignOptions,
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { signPdfVisual } = await import('./pdf-engine');
    return signPdfVisual(file, options);
  }
  return runPdfWasmJob<Blob>({ type: 'pdf-sign', file, options }, { signal });
}

export async function cleanPdfMetadataOffThread(
  file: Blob,
  signal?: AbortSignal,
): Promise<CleanPdfMetadataResult> {
  throwIfAborted(signal);
  if (!canUseBrowserWorker()) {
    const { cleanPdfMetadata } = await import('./pdf-engine');
    return cleanPdfMetadata(file);
  }
  return runPdfWasmJob<CleanPdfMetadataResult>({ type: 'pdf-clean-metadata', file }, { signal });
}
