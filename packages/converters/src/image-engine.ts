// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { compressToTargetSize } from '@convertkan/core';

export type RasterOutputFormat = 'jpg' | 'png' | 'webp';

export interface ImageProcessOptions {
  outputFormat: RasterOutputFormat;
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
}

const MIME_BY_FORMAT: Record<RasterOutputFormat, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function parseAspectRatio(ratio?: string): number | null {
  if (!ratio) return null;
  const parts = ratio.split(':').map(Number);
  const w = parts[0];
  const h = parts[1];
  if (!w || !h || w <= 0 || h <= 0) return null;
  return w / h;
}

async function decodeImageSource(
  file: Blob,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number) => void; cleanup: () => void }> {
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
      // Fallback to HTMLImageElement below for formats like SVG or browser quirks.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            'Browser could not decode this image format. For HEIC on non-Safari browsers, try converting to JPG on device or wait for the Phase 1B libheif-js engine.',
          ),
        );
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
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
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

export async function convertAndCompressImage(
  file: File,
  options: ImageProcessOptions,
): Promise<ImageProcessResult> {
  const source = await decodeImageSource(file);
  const mime = MIME_BY_FORMAT[options.outputFormat];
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
      const blob = await canvasToBlob(canvas, mime, options.outputFormat === 'png' ? undefined : quality);
      return {
        blob,
        width: dims.width,
        height: dims.height,
        quality,
        metTarget: true,
        originalBytes: file.size,
        outputBytes: blob.size,
      };
    }

    // PNG has no lossy quality slider; downscale if targetBytes is requested.
    if (options.outputFormat === 'png') {
      let scale = 1;
      let bestBlob: Blob | null = null;
      let bestDims = { width: source.width, height: source.height };
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const dims = renderAtScale(scale);
        const blob = await canvasToBlob(canvas, mime);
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
      };
    }

    // Lossy JPG / WebP: binary search quality first, then downscale if needed.
    let scale = 1;
    let bestResult: ImageProcessResult | null = null;

    for (let step = 0; step < 5; step += 1) {
      const dims = renderAtScale(scale);
      const search = await compressToTargetSize(
        (q) => canvasToBlob(canvas, mime, q),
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
