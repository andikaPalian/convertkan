// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  decodeAvifToRgba,
  decodeHeicToRgba,
  encodeAvif,
  encodeMozJpeg,
  isHeicBytes,
  optimizePngOxiPng,
} from '../src';

const require = createRequire(import.meta.url);

function makeRgbaGradient(width: number, height: number): {
  width: number;
  height: number;
  data: Uint8ClampedArray;
} {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      data[idx] = Math.round((x / width) * 255);
      data[idx + 1] = Math.round((y / height) * 255);
      data[idx + 2] = ((x * 7 + y * 13) % 256);
      data[idx + 3] = 255;
    }
  }
  return { width, height, data };
}

// 1x1 PNG (valid minimal PNG)
const TINY_PNG_BYTES = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

describe('Pro image WASM codecs (single-thread)', () => {
  it('encodes JPEG with MozJPEG and produces smaller output at lower quality', async () => {
    const wasmBinary = readFileSync(require.resolve('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'));
    const img = makeRgbaGradient(32, 32);

    const high = await encodeMozJpeg(img, 90, { wasmBinary });
    const low = await encodeMozJpeg(img, 20, { wasmBinary });
    const highBytes = new Uint8Array(await high.arrayBuffer());
    const lowBytes = new Uint8Array(await low.arrayBuffer());

    expect(high.type).toBe('image/jpeg');
    expect(highBytes[0]).toBe(0xff);
    expect(highBytes[1]).toBe(0xd8);
    expect(highBytes[2]).toBe(0xff);
    expect(lowBytes.byteLength).toBeLessThan(highBytes.byteLength);
  });

  it('optimizes PNG losslessly with OxiPNG', async () => {
    const wasmBinary = readFileSync(
      require.resolve('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'),
    );
    const out = await optimizePngOxiPng(TINY_PNG_BYTES, 2, { wasmBinary });
    const bytes = new Uint8Array(await out.arrayBuffer());

    expect(out.type).toBe('image/png');
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(bytes.byteLength).toBeLessThanOrEqual(TINY_PNG_BYTES.byteLength);
  });

  it('round-trips AVIF encode and decode preserving dimensions', async () => {
    const encWasm = readFileSync(require.resolve('@jsquash/avif/codec/enc/avif_enc.wasm'));
    const decWasm = readFileSync(require.resolve('@jsquash/avif/codec/dec/avif_dec.wasm'));
    const img = makeRgbaGradient(24, 16);

    const encoded = await encodeAvif(img, 60, { wasmBinary: encWasm });
    const encodedBytes = new Uint8Array(await encoded.arrayBuffer());

    expect(encoded.type).toBe('image/avif');
    expect(String.fromCharCode(...encodedBytes.slice(4, 8))).toBe('ftyp');

    const decoded = await decodeAvifToRgba(encodedBytes, { wasmBinary: decWasm });
    expect(decoded.width).toBe(24);
    expect(decoded.height).toBe(16);
    expect(decoded.data.byteLength).toBe(24 * 16 * 4);
  });

  it('detects HEIC headers and loads libheif-js cleanly', async () => {
    const fakeHeic = new TextEncoder().encode('\0\0\0\x18ftypheic\0\0\0\0mif1heic');
    const fakePng = TINY_PNG_BYTES;

    expect(isHeicBytes(fakeHeic)).toBe(true);
    expect(isHeicBytes(fakePng, { name: 'photo.png', type: 'image/png' })).toBe(false);
    expect(isHeicBytes(new Uint8Array([0, 1, 2]), { name: 'iphone.HEIC' })).toBe(true);

    await expect(decodeHeicToRgba(fakeHeic)).rejects.toThrow(/HEIC|decod|frame/i);
  });
});
