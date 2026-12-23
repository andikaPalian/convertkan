// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { compressToTargetSize } from '@convertkan/core';
import { decodeAvifToRgba, encodeAvif, encodeMozJpeg, optimizePngOxiPng } from './image-codecs';
import { decodeHeicToRgba, isHeicBytes } from './image-heic';

export type RasterOutputFormat = 'jpg' | 'png' | 'webp' | 'avif';
export type ImageCodecMode = 'pro' | 'fast';

export interface ImageProcessOptions {
  outputFormat: RasterOutputFormat;
  codec?: ImageCodecMode;
  quality?: number;
  targetBytes?: number;
  maxWidth?: number;
  maxHeight?: number;
  aspectRatio?: string;
  backgroundColor?: string;
}

export interface ImageProcessResult {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  metTarget: boolean;
  originalBytes: number;
  outputBytes: number;
  beforePreviewBlob?: Blob;
}

const MIME_BY_FORMAT: Record<RasterOutputFormat, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

function parseAspectRatio(ratio?: string): number | null {
  if (!ratio) return null;
  const parts = ratio.split(':').map(Number);
  const w = parts[0];
  const h = parts[1];
  if (!w || !h || w <= 0 || h <= 0) return null;
  return w / h;
}

function isAvifBytes(bytes: Uint8Array, file?: { name?: string; type?: string }): boolean {
  if (bytes.length >= 12) {
    const ftyp = String.fromCharCode(bytes[4] ?? 0, bytes[5] ?? 0, bytes[6] ?? 0, bytes[7] ?? 0);
    const brand = String.fromCharCode(
      bytes[8] ?? 0,
      bytes[9] ?? 0,
      bytes[10] ?? 0,
      bytes[11] ?? 0,
    ).toLowerCase();
    if (ftyp === 'ftyp' && (brand === 'avif' || brand === 'avis')) return true;
  }
  const type = (file?.type ?? '').toLowerCase();
  if (type === 'image/avif') return true;
  return (file?.name ?? '').toLowerCase().endsWith('.avif');
}

interface DecodedSource {
  width: number;
  height: number;
  draw: (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dw: number,
    dh: number,
  ) => void;
  cleanup: () => void;
  beforePreviewBlob?: Blob;
}

function rgbaToCanvasSource(
  rgba: { width: number; height: number; data: Uint8ClampedArray },
  beforePreviewBlob?: Blob,
): DecodedSource {
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = rgba.width;
  srcCanvas.height = rgba.height;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }
  const copy = new Uint8ClampedArray(rgba.data.byteLength);
  copy.set(rgba.data);
  srcCtx.putImageData(new ImageData(copy, rgba.width, rgba.height), 0, 0);

  return {
    width: rgba.width,
    height: rgba.height,
    beforePreviewBlob,
    draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, dw, dh),
    cleanup: () => {
      srcCanvas.width = 0;
      srcCanvas.height = 0;
    },
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${mime}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      quality,
    );
  });
}

async function decodeViaWasmFallback(file: File): Promise<DecodedSource | null> {
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());

  if (isHeicBytes(header, file)) {
    const fullBytes = new Uint8Array(await file.arrayBuffer());
    const rgba = await decodeHeicToRgba(fullBytes);
    const source = rgbaToCanvasSource(rgba);
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = rgba.width;
    previewCanvas.height = rgba.height;
    const pCtx = previewCanvas.getContext('2d');
    if (pCtx) {
      source.draw(pCtx, 0, 0, rgba.width, rgba.height, rgba.width, rgba.height);
      const previewBlob = await canvasToBlob(previewCanvas, 'image/jpeg', 0.85).catch(() => undefined);
      source.beforePreviewBlob = previewBlob;
      previewCanvas.width = 0;
      previewCanvas.height = 0;
    }
    return source;
  }

  if (isAvifBytes(header, file)) {
    const fullBytes = new Uint8Array(await file.arrayBuffer());
    const rgba = await decodeAvifToRgba(fullBytes);
    return rgbaToCanvasSource(rgba);
  }

  return null;
}

async function decodeImageSource(file: File): Promise<DecodedSource> {
  const isSvg = file.type === 'image/svg+xml';
  if (!isSvg && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Try HTMLImageElement or WASM decoders below.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Native browser decode failed.'));
      el.src = url;
    });
    const width = img.naturalWidth || 1200;
    const height = img.naturalHeight || 1200;
    return {
      width,
      height,
      draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh),
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    const wasmDecoded = await decodeViaWasmFallback(file);
    if (wasmDecoded) return wasmDecoded;
    throw new Error('Could not decode this image format locally in this browser.');
  }
}

function computeCropAndSize(
  srcW: number,
  srcH: number,
  options: ImageProcessOptions,
  scaleFactor = 1,
): { sx: number; sy: number; sw: number; sh: number; dw: number; dh: number } {
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  const targetRatio = parseAspectRatio(options.aspectRatio);
  if (targetRatio) {
    const currentRatio = srcW / srcH;
    if (currentRatio > targetRatio) {
      sw = Math.round(srcH * targetRatio);
      sx = Math.round((srcW - sw) / 2);
    } else if (currentRatio < targetRatio) {
      sh = Math.round(srcW / targetRatio);
      sy = Math.round((srcH - sh) / 2);
    }
  }

  let dw = sw;
  let dh = sh;

  if (options.maxWidth && dw > options.maxWidth) {
    dh = Math.round((dh * options.maxWidth) / dw);
    dw = options.maxWidth;
  }
  if (options.maxHeight && dh > options.maxHeight) {
    dw = Math.round((dw * options.maxHeight) / dh);
    dh = options.maxHeight;
  }

  dw = Math.max(16, Math.round(dw * scaleFactor));
  dh = Math.max(16, Math.round(dh * scaleFactor));

  return { sx, sy, sw, sh, dw, dh };
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  outputFormat: RasterOutputFormat,
  codec: ImageCodecMode,
  quality?: number,
): Promise<Blob> {
  const mime = MIME_BY_FORMAT[outputFormat];
  const q = quality ?? 0.85;

  if (outputFormat === 'avif') {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return encodeAvif(imageData, Math.round(q * 100));
  }

  if (outputFormat === 'jpg' && codec === 'pro') {
    try {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return await encodeMozJpeg(imageData, Math.round(q * 100));
    } catch {
      return canvasToBlob(canvas, mime, q);
    }
  }

  if (outputFormat === 'png' && codec === 'pro') {
    const rawPng = await canvasToBlob(canvas, mime);
    try {
      const bytes = new Uint8Array(await rawPng.arrayBuffer());
      return await optimizePngOxiPng(bytes, 2);
    } catch {
      return rawPng;
    }
  }

  return canvasToBlob(canvas, mime, outputFormat === 'png' ? undefined : q);
}

export async function convertAndCompressImage(
  file: File,
  options: ImageProcessOptions,
): Promise<ImageProcessResult> {
  const source = await decodeImageSource(file);
  const codec: ImageCodecMode = options.codec ?? 'pro';
  const bg = options.backgroundColor ?? '#FFFFFF';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    source.cleanup();
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  const renderAtScale = (scale: number) => {
    const rect = computeCropAndSize(source.width, source.height, options, scale);
    canvas.width = rect.dw;
    canvas.height = rect.dh;
    if (options.outputFormat === 'jpg') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, rect.dw, rect.dh);
    } else {
      ctx.clearRect(0, 0, rect.dw, rect.dh);
    }
    source.draw(ctx, rect.sx, rect.sy, rect.sw, rect.sh, rect.dw, rect.dh);
    return { width: rect.dw, height: rect.dh };
  };

  try {
    if (!options.targetBytes) {
      const dims = renderAtScale(1);
      const quality = options.quality ?? 0.85;
      const blob = await encodeCanvas(canvas, ctx, options.outputFormat, codec, quality);
      return {
        blob,
        width: dims.width,
        height: dims.height,
        quality,
        metTarget: true,
        originalBytes: file.size,
        outputBytes: blob.size,
        beforePreviewBlob: source.beforePreviewBlob,
      };
    }

    // PNG has no lossy quality slider; downscale if targetBytes is requested.
    if (options.outputFormat === 'png') {
      let scale = 1;
      let bestBlob: Blob | null = null;
      let bestDims = { width: source.width, height: source.height };
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const dims = renderAtScale(scale);
        const blob = await encodeCanvas(canvas, ctx, options.outputFormat, codec);
        bestBlob = blob;
        bestDims = dims;
        if (blob.size <= options.targetBytes) {
          return {
            blob,
            width: dims.width,
            height: dims.height,
            quality: 1,
            metTarget: true,
            originalBytes: file.size,
            outputBytes: blob.size,
            beforePreviewBlob: source.beforePreviewBlob,
          };
        }
        scale *= 0.78;
      }
      return {
        blob: bestBlob!,
        width: bestDims.width,
        height: bestDims.height,
        quality: 1,
        metTarget: false,
        originalBytes: file.size,
        outputBytes: bestBlob!.size,
        beforePreviewBlob: source.beforePreviewBlob,
      };
    }

    // Lossy JPG / WebP / AVIF: binary search quality first, then downscale if needed.
    let scale = 1;
    let bestResult: ImageProcessResult | null = null;

    for (let step = 0; step < 5; step += 1) {
      const dims = renderAtScale(scale);
      const search = await compressToTargetSize(
        (q) => encodeCanvas(canvas, ctx, options.outputFormat, codec, q),
        {
          targetBytes: options.targetBytes,
          minQuality: 0.1,
          maxQuality: 0.95,
          maxIterations: 7,
        },
      );
      const current: ImageProcessResult = {
        blob: search.blob,
        width: dims.width,
        height: dims.height,
        quality: search.quality,
        metTarget: search.metTarget,
        originalBytes: file.size,
        outputBytes: search.blob.size,
        beforePreviewBlob: source.beforePreviewBlob,
      };
      if (!bestResult || current.outputBytes < bestResult.outputBytes) {
        bestResult = current;
      }
      if (search.metTarget) {
        return current;
      }
      scale *= 0.8;
    }

    return bestResult!;
  } finally {
    source.cleanup();
  }
}
