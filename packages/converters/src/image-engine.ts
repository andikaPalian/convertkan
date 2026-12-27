// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { compressToTargetSize } from '@convertkan/core';
import {
  decodeAvifOffThread,
  decodeHeicOffThread,
  encodeAvifOffThread,
  encodeGifFramesOffThread,
  encodeMozJpegOffThread,
  optimizePngOxiPngOffThread,
} from './wasm-worker-host';
import { clampWatermarkOpacity, watermarkCssColor, type WatermarkOptions } from './watermark';

export interface ImageWatermarkOptions extends WatermarkOptions {
  outputFormat?: Exclude<RasterOutputFormat, 'avif'>;
  quality?: number;
  signal?: AbortSignal;
}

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
  signal?: AbortSignal;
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

async function decodeViaWasmFallback(file: File, signal?: AbortSignal): Promise<DecodedSource | null> {
  signal?.throwIfAborted();
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const { isHeicBytes } = await import('./image-heic');

  if (isHeicBytes(header, file)) {
    const fullBytes = new Uint8Array(await file.arrayBuffer());
    const rgba = await decodeHeicOffThread(fullBytes, signal);
    const source = rgbaToCanvasSource(rgba);
    const previewCanvas = document.createElement('canvas');
    const maxPreviewDim = 1600;
    const previewScale = Math.min(1, maxPreviewDim / Math.max(rgba.width, rgba.height));
    previewCanvas.width = Math.max(1, Math.round(rgba.width * previewScale));
    previewCanvas.height = Math.max(1, Math.round(rgba.height * previewScale));
    try {
      const pCtx = previewCanvas.getContext('2d');
      if (pCtx) {
        source.draw(pCtx, 0, 0, rgba.width, rgba.height, previewCanvas.width, previewCanvas.height);
        const previewBlob = await canvasToBlob(previewCanvas, 'image/jpeg', 0.85).catch(() => undefined);
        source.beforePreviewBlob = previewBlob;
      }
    } finally {
      previewCanvas.width = 0;
      previewCanvas.height = 0;
    }
    return source;
  }

  if (isAvifBytes(header, file)) {
    const fullBytes = new Uint8Array(await file.arrayBuffer());
    const rgba = await decodeAvifOffThread(fullBytes, signal);
    return rgbaToCanvasSource(rgba);
  }

  return null;
}

const MAX_DECODE_DIM = 16_384;
const MAX_DECODE_PIXELS = 64_000_000;

function assertSafeImageDims(width: number, height: number, cleanup: () => void): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_DECODE_DIM ||
    height > MAX_DECODE_DIM ||
    width * height > MAX_DECODE_PIXELS
  ) {
    cleanup();
    throw new Error('Image dimensions exceed safe browser memory limits.');
  }
}

async function decodeImageSource(file: File, signal?: AbortSignal): Promise<DecodedSource> {
  signal?.throwIfAborted();
  const isSvg = file.type === 'image/svg+xml';
  if (!isSvg && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      assertSafeImageDims(bitmap.width, bitmap.height, () => bitmap.close());
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh),
        cleanup: () => bitmap.close(),
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes('safe browser memory limits')) throw err;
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
    assertSafeImageDims(width, height, () => URL.revokeObjectURL(url));
    return {
      width,
      height,
      draw: (ctx, sx, sy, sw, sh, dw, dh) => ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh),
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    if (err instanceof Error && err.message.includes('safe browser memory limits')) throw err;
    const wasmDecoded = await decodeViaWasmFallback(file, signal);
    if (wasmDecoded) {
      assertSafeImageDims(wasmDecoded.width, wasmDecoded.height, () => wasmDecoded.cleanup());
      return wasmDecoded;
    }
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
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted();
  const mime = MIME_BY_FORMAT[outputFormat];
  const q = quality ?? 0.85;

  if (outputFormat === 'avif') {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return encodeAvifOffThread(imageData, Math.round(q * 100), signal);
  }

  if (outputFormat === 'jpg' && codec === 'pro') {
    try {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return await encodeMozJpegOffThread(imageData, Math.round(q * 100), signal);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      return canvasToBlob(canvas, mime, q);
    }
  }

  if (outputFormat === 'png' && codec === 'pro') {
    const rawPng = await canvasToBlob(canvas, mime);
    signal?.throwIfAborted();
    try {
      const bytes = new Uint8Array(await rawPng.arrayBuffer());
      return await optimizePngOxiPngOffThread(bytes, 2, signal);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      return rawPng;
    }
  }

  return canvasToBlob(canvas, mime, outputFormat === 'png' ? undefined : q);
}

export async function convertAndCompressImage(
  file: File,
  options: ImageProcessOptions,
): Promise<ImageProcessResult> {
  options.signal?.throwIfAborted();
  const source = await decodeImageSource(file, options.signal);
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
      const blob = await encodeCanvas(canvas, ctx, options.outputFormat, codec, quality, options.signal);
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
        options.signal?.throwIfAborted();
        const dims = renderAtScale(scale);
        const blob = await encodeCanvas(canvas, ctx, options.outputFormat, codec, undefined, options.signal);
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
      options.signal?.throwIfAborted();
      const dims = renderAtScale(scale);
      const search = await compressToTargetSize(
        (q) => {
          options.signal?.throwIfAborted();
          return encodeCanvas(canvas, ctx, options.outputFormat, codec, q, options.signal);
        },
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

export async function watermarkImage(
  file: File,
  options: ImageWatermarkOptions,
): Promise<ImageProcessResult> {
  options.signal?.throwIfAborted();
  const source = await decodeImageSource(file, options.signal);
  const canvas = document.createElement('canvas');
  try {
    const width = Math.max(16, source.width);
    const height = Math.max(16, source.height);
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    const outputFormat = options.outputFormat ?? 'jpg';
    const quality = Math.min(0.95, Math.max(0.1, options.quality ?? 0.88));

    if (outputFormat === 'jpg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    source.draw(ctx, 0, 0, source.width, source.height, width, height);

    const text = options.text?.trim() ?? '';
    const subtext = options.subtext?.trim() ?? '';
    const primaryText = text || subtext;
    const secondaryText = text && subtext ? subtext : '';

    if (primaryText) {
      const pattern = options.pattern ?? 'tiled';
      const opacity = clampWatermarkOpacity(options.opacity, 0.32);
      const angle = typeof options.angle === 'number' && Number.isFinite(options.angle) ? options.angle : 35;
      const color = options.color ?? 'slate';
      const fillStyle = watermarkCssColor(color, opacity);
      const subFillStyle = watermarkCssColor(color, Math.max(0.05, opacity * 0.9));

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (pattern === 'tiled') {
        const minSide = Math.min(width, height);
        const fontSize = Math.max(14, Math.min(40, Math.round(minSide / 18)));
        const subFontSize = Math.max(10, Math.round(fontSize * 0.72));

        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const primaryWidth = ctx.measureText(primaryText).width;
        ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
        const subWidth = secondaryText ? ctx.measureText(secondaryText).width : 0;

        const stepX = Math.max(Math.max(primaryWidth, subWidth) + fontSize * 2.5, width / 2.2);
        const stepY = Math.max(fontSize * 4.2, height / 4);
        const diagonalSpan = Math.ceil(Math.hypot(width, height));

        ctx.translate(width / 2, height / 2);
        ctx.rotate((-angle * Math.PI) / 180);

        let row = 0;
        for (let y = -diagonalSpan; y <= diagonalSpan; y += stepY) {
          const offsetX = row % 2 === 1 ? stepX / 2 : 0;
          for (let x = -diagonalSpan - offsetX; x <= diagonalSpan; x += stepX) {
            ctx.fillStyle = fillStyle;
            ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
            ctx.fillText(primaryText, x, y);
            if (secondaryText) {
              ctx.fillStyle = subFillStyle;
              ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
              ctx.fillText(secondaryText, x, y + fontSize * 1.15);
            }
          }
          row += 1;
        }
      } else {
        let fontSize = Math.max(18, Math.min(72, Math.round(width / 10)));
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const measured = ctx.measureText(primaryText).width;
        const maxAllowed = width * 0.78;
        if (measured > maxAllowed && measured > 0) {
          fontSize = Math.max(14, Math.floor((fontSize * maxAllowed) / measured));
        }
        const subFontSize = Math.max(12, Math.round(fontSize * 0.58));

        ctx.translate(width / 2, height / 2);
        ctx.rotate((-angle * Math.PI) / 180);

        ctx.fillStyle = fillStyle;
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(primaryText, 0, secondaryText ? -fontSize * 0.35 : 0);

        if (secondaryText) {
          ctx.fillStyle = subFillStyle;
          ctx.font = `600 ${subFontSize}px system-ui, -apple-system, sans-serif`;
          ctx.fillText(secondaryText, 0, fontSize * 0.62);
        }
      }

      ctx.restore();
    }

    const blob = await canvasToBlob(canvas, MIME_BY_FORMAT[outputFormat], quality);
    return {
      blob,
      width,
      height,
      quality,
      metTarget: true,
      originalBytes: file.size,
      outputBytes: blob.size,
      beforePreviewBlob: source.beforePreviewBlob,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    source.cleanup();
  }
}

export interface ImageCropRect {
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
}

export interface ImageEditTransformOptions {
  rotate: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  crop?: ImageCropRect;
  outputFormat: Exclude<RasterOutputFormat, 'avif'>;
  quality?: number;
  signal?: AbortSignal;
}

export async function editImageTransform(
  file: File,
  options: ImageEditTransformOptions,
): Promise<ImageProcessResult> {
  options.signal?.throwIfAborted();
  const source = await decodeImageSource(file, options.signal);
  const crop = options.crop ?? { xPct: 0, yPct: 0, widthPct: 100, heightPct: 100 };
  const sx = Math.max(0, Math.min(source.width - 1, Math.round((crop.xPct / 100) * source.width)));
  const sy = Math.max(0, Math.min(source.height - 1, Math.round((crop.yPct / 100) * source.height)));
  const sw = Math.max(1, Math.min(source.width - sx, Math.round((crop.widthPct / 100) * source.width)));
  const sh = Math.max(1, Math.min(source.height - sy, Math.round((crop.heightPct / 100) * source.height)));

  const swapped = options.rotate === 90 || options.rotate === 270;
  const outWidth = swapped ? sh : sw;
  const outHeight = swapped ? sw : sh;

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    source.cleanup();
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  try {
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = sw;
    cropCanvas.height = sh;
    const cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) throw new Error('Canvas 2D context is unavailable in this browser.');
    source.draw(cropCtx, sx, sy, sw, sh, sw, sh);

    if (options.outputFormat === 'jpg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outWidth, outHeight);
    }
    ctx.save();
    ctx.translate(outWidth / 2, outHeight / 2);
    if (options.rotate !== 0) {
      ctx.rotate((options.rotate * Math.PI) / 180);
    }
    ctx.scale(options.flipHorizontal ? -1 : 1, options.flipVertical ? -1 : 1);
    ctx.drawImage(cropCanvas, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
    cropCanvas.width = 0;
    cropCanvas.height = 0;

    const quality = options.quality ?? 0.9;
    const blob = await canvasToBlob(
      canvas,
      MIME_BY_FORMAT[options.outputFormat],
      options.outputFormat === 'png' ? undefined : quality,
    );

    return {
      blob,
      width: outWidth,
      height: outHeight,
      quality,
      metTarget: true,
      originalBytes: file.size,
      outputBytes: blob.size,
      beforePreviewBlob: source.beforePreviewBlob,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    source.cleanup();
  }
}

export interface ImagesToGifOptions {
  fps?: number;
  maxWidth?: number;
  loop?: boolean;
  backgroundColor?: string;
  signal?: AbortSignal;
}

export async function imagesToGif(
  files: File[],
  options: ImagesToGifOptions = {},
  onProgress?: (progress: number) => void,
): Promise<{ blob: Blob; width: number; height: number; frameCount: number }> {
  if (files.length === 0) {
    throw new Error('Select at least one image to create a GIF.');
  }
  options.signal?.throwIfAborted();

  const fps = Math.max(1, Math.min(20, options.fps ?? 4));
  const delayMs = Math.round(1000 / fps);
  const maxWidth = Math.max(120, Math.min(1024, options.maxWidth ?? 480));
  const bg = options.backgroundColor ?? '#FFFFFF';

  const firstSource = await decodeImageSource(files[0]!, options.signal);
  const scale = firstSource.width > maxWidth ? maxWidth / firstSource.width : 1;
  const width = Math.max(1, Math.round(firstSource.width * scale));
  const height = Math.max(1, Math.round(firstSource.height * scale));
  firstSource.cleanup();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  const frames: Uint8ClampedArray[] = [];

  try {
    for (let i = 0; i < files.length; i += 1) {
      options.signal?.throwIfAborted();
      const source = await decodeImageSource(files[i]!, options.signal);
      try {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);
        const fitScale = Math.min(width / source.width, height / source.height);
        const dw = Math.round(source.width * fitScale);
        const dh = Math.round(source.height * fitScale);
        const dx = Math.round((width - dw) / 2);
        const dy = Math.round((height - dh) / 2);

        const tmp = document.createElement('canvas');
        tmp.width = dw;
        tmp.height = dh;
        const tmpCtx = tmp.getContext('2d');
        if (!tmpCtx) throw new Error('Canvas 2D context is unavailable.');
        source.draw(tmpCtx, 0, 0, source.width, source.height, dw, dh);
        ctx.drawImage(tmp, dx, dy, dw, dh);
        tmp.width = 0;
        tmp.height = 0;

        const rgba = ctx.getImageData(0, 0, width, height).data;
        const copy = new Uint8ClampedArray(rgba.byteLength);
        copy.set(rgba);
        frames.push(copy);
      } finally {
        source.cleanup();
      }
      onProgress?.(Math.round(((i + 1) / files.length) * 50));
    }

    const blob = await encodeGifFramesOffThread(
      frames,
      width,
      height,
      delayMs,
      options.loop === false ? -1 : 0,
      (p) => onProgress?.(50 + Math.round(p * 0.5)),
      options.signal,
    );
    return {
      blob,
      width,
      height,
      frameCount: files.length,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
