// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { LibHeifModule } from 'libheif-js/libheif-wasm/libheif-bundle.mjs';

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);
const MAX_DECODE_DIM = 16_384;
const MAX_DECODE_PIXELS = 64_000_000;

let libHeifPromise: Promise<LibHeifModule> | null = null;

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

export function isHeicBytes(
  bytes: Uint8Array,
  file?: { name?: string; type?: string },
): boolean {
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const brand = readAscii(bytes, 8, 4).toLowerCase();
    if (brand === 'avif' || brand === 'avis') return false;
    const boxSize =
      ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
    const scanEnd = Math.min(bytes.length, boxSize >= 16 ? boxSize : bytes.length);
    for (let offset = 16; offset + 4 <= scanEnd; offset += 4) {
      const compat = readAscii(bytes, offset, 4).toLowerCase();
      if (compat === 'avif' || compat === 'avis') return false;
    }
    if (HEIC_BRANDS.has(brand)) return true;
  }
  const type = (file?.type ?? '').toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || type === 'image/heic-sequence' || type === 'image/heif-sequence') {
    return true;
  }
  const name = (file?.name ?? '').toLowerCase();
  return name.endsWith('.heic') || name.endsWith('.heif');
}

async function loadLibHeif(): Promise<LibHeifModule> {
  if (!libHeifPromise) {
    const promise = (async () => {
      const mod = await import('libheif-js/libheif-wasm/libheif-bundle.mjs');
      const instance = await mod.default();
      return instance;
    })();
    libHeifPromise = promise;
    promise.catch(() => {
      if (libHeifPromise === promise) libHeifPromise = null;
    });
  }
  return libHeifPromise;
}

export async function decodeHeicToRgba(
  bytes: Uint8Array,
): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const libheif = await loadLibHeif();
  const decoder = new libheif.HeifDecoder();
  let images: ReturnType<typeof decoder.decode> = [];

  try {
    images = decoder.decode(bytes);
    if (!images || images.length === 0) {
      throw new Error('HEIC/HEIF file contains no decodable image frames.');
    }

    const image = images[0]!;
    const width = image.get_width();
    const height = image.get_height();
    if (!width || !height) {
      throw new Error('HEIC/HEIF image has invalid dimensions.');
    }
    if (width > MAX_DECODE_DIM || height > MAX_DECODE_DIM || width * height > MAX_DECODE_PIXELS) {
      throw new Error('HEIC/HEIF image dimensions exceed safe browser memory limits.');
    }

    const data = new Uint8ClampedArray(width * height * 4);
    await new Promise<void>((resolve, reject) => {
      image.display({ data, width, height }, (displayData) => {
        if (!displayData) {
          reject(new Error('libheif-js failed to render HEIC pixel data.'));
          return;
        }
        resolve();
      });
    });

    return { width, height, data };
  } finally {
    for (const img of images) {
      try {
        img.free();
      } catch {
        // Ignore heap cleanup errors.
      }
    }
    try {
      decoder.free?.();
    } catch {
      // Ignore heap cleanup errors.
    }
  }
}
