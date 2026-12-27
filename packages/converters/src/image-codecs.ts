// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { EncodeOptions as MozJpegEncodeOptions } from '@jsquash/jpeg/codec/enc/mozjpeg_enc.js';
import type { EncodeOptions as AvifEncodeOptions } from '@jsquash/avif/codec/enc/avif_enc.js';

export interface RgbaImageInput {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface CodecInitOptions {
  wasmBinary?: ArrayBuffer | Uint8Array;
  wasmUrl?: string;
}

const MOZJPEG_DEFAULT_OPTIONS: MozJpegEncodeOptions = {
  quality: 75,
  baseline: false,
  arithmetic: false,
  progressive: true,
  optimize_coding: true,
  smoothing: 0,
  color_space: 3, // YCbCr
  quant_table: 3,
  trellis_multipass: false,
  trellis_opt_zero: false,
  trellis_opt_table: false,
  trellis_loops: 1,
  auto_subsample: true,
  chroma_subsample: 2,
  separate_chroma_quality: false,
  chroma_quality: 75,
};

const AVIF_DEFAULT_OPTIONS: AvifEncodeOptions = {
  quality: 50,
  qualityAlpha: -1,
  denoiseLevel: 0,
  tileColsLog2: 0,
  tileRowsLog2: 0,
  speed: 6,
  subsample: 1,
  chromaDeltaQ: false,
  sharpness: 0,
  tune: 0, // AVIFTune.auto
  enableSharpYUV: false,
  bitDepth: 8,
};

function resolveWorkerAssetUrl(url: string): string {
  return typeof self !== 'undefined' && self.location
    ? new URL(url, self.location.href).href
    : url;
}

function toArrayBuffer(binary: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (binary instanceof Uint8Array) {
    const copy = new Uint8Array(binary.byteLength);
    copy.set(binary);
    return copy.buffer;
  }
  return binary;
}

function buildEmscriptenOptions(wasmUrl?: string, wasmBinary?: ArrayBuffer | Uint8Array) {
  if (wasmBinary) {
    const buffer = toArrayBuffer(wasmBinary);
    return {
      instantiateWasm: (
        imports: WebAssembly.Imports,
        receiveInstance: (instance: WebAssembly.Instance) => void,
      ) => {
        void WebAssembly.instantiate(buffer, imports).then((result) => {
          const instance = (
            'instance' in result ? result.instance : result
          ) as WebAssembly.Instance;
          receiveInstance(instance);
        });
        return {};
      },
    };
  }
  return wasmUrl ? { locateFile: () => wasmUrl } : {};
}

function toBlob(bytes: Uint8Array | ArrayBuffer, type: string): Blob {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return new Blob([copy.buffer], { type });
}

type MozJpegModule = Awaited<ReturnType<(typeof import('@jsquash/jpeg/codec/enc/mozjpeg_enc.js'))['default']>>;
type AvifEncModule = Awaited<ReturnType<(typeof import('@jsquash/avif/codec/enc/avif_enc.js'))['default']>>;
type AvifDecModule = Awaited<ReturnType<(typeof import('@jsquash/avif/codec/dec/avif_dec.js'))['default']>>;
type OxiPngModule = typeof import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js');

let mozJpegPromise: Promise<MozJpegModule> | null = null;
let oxiPngPromise: Promise<OxiPngModule> | null = null;
let avifEncPromise: Promise<AvifEncModule> | null = null;
let avifDecPromise: Promise<AvifDecModule> | null = null;

async function loadMozJpeg(options?: CodecInitOptions): Promise<MozJpegModule> {
  if (options?.wasmBinary || options?.wasmUrl) {
    const factory = (await import('@jsquash/jpeg/codec/enc/mozjpeg_enc.js')).default;
    return factory({ noInitialRun: true, ...buildEmscriptenOptions(options.wasmUrl, options.wasmBinary) });
  }
  if (!mozJpegPromise) {
    const promise = (async () => {
      const [{ default: factory }, { default: wasmUrl }] = await Promise.all([
        import('@jsquash/jpeg/codec/enc/mozjpeg_enc.js'),
        import('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url'),
      ]);
      return factory({ noInitialRun: true, locateFile: () => resolveWorkerAssetUrl(wasmUrl) });
    })();
    mozJpegPromise = promise;
    promise.catch(() => {
      if (mozJpegPromise === promise) mozJpegPromise = null;
    });
  }
  return mozJpegPromise;
}

async function loadOxiPng(options?: CodecInitOptions): Promise<OxiPngModule> {
  if (options?.wasmBinary || options?.wasmUrl) {
    const mod = await import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js');
    const source = options.wasmBinary ? toArrayBuffer(options.wasmBinary) : options.wasmUrl;
    await mod.default(source);
    return mod;
  }
  if (!oxiPngPromise) {
    const promise = (async () => {
      const [mod, { default: wasmUrl }] = await Promise.all([
        import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js'),
        import('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url'),
      ]);
      await mod.default(resolveWorkerAssetUrl(wasmUrl));
      return mod;
    })();
    oxiPngPromise = promise;
    promise.catch(() => {
      if (oxiPngPromise === promise) oxiPngPromise = null;
    });
  }
  return oxiPngPromise;
}

async function loadAvifEnc(options?: CodecInitOptions): Promise<AvifEncModule> {
  if (options?.wasmBinary || options?.wasmUrl) {
    const factory = (await import('@jsquash/avif/codec/enc/avif_enc.js')).default;
    return factory({ noInitialRun: true, ...buildEmscriptenOptions(options.wasmUrl, options.wasmBinary) });
  }
  if (!avifEncPromise) {
    const promise = (async () => {
      const [{ default: factory }, { default: wasmUrl }] = await Promise.all([
        import('@jsquash/avif/codec/enc/avif_enc.js'),
        import('@jsquash/avif/codec/enc/avif_enc.wasm?url'),
      ]);
      return factory({ noInitialRun: true, locateFile: () => resolveWorkerAssetUrl(wasmUrl) });
    })();
    avifEncPromise = promise;
    promise.catch(() => {
      if (avifEncPromise === promise) avifEncPromise = null;
    });
  }
  return avifEncPromise;
}

async function loadAvifDec(options?: CodecInitOptions): Promise<AvifDecModule> {
  if (options?.wasmBinary || options?.wasmUrl) {
    const factory = (await import('@jsquash/avif/codec/dec/avif_dec.js')).default;
    return factory({ noInitialRun: true, ...buildEmscriptenOptions(options.wasmUrl, options.wasmBinary) });
  }
  if (!avifDecPromise) {
    const promise = (async () => {
      const [{ default: factory }, { default: wasmUrl }] = await Promise.all([
        import('@jsquash/avif/codec/dec/avif_dec.js'),
        import('@jsquash/avif/codec/dec/avif_dec.wasm?url'),
      ]);
      return factory({ noInitialRun: true, locateFile: () => resolveWorkerAssetUrl(wasmUrl) });
    })();
    avifDecPromise = promise;
    promise.catch(() => {
      if (avifDecPromise === promise) avifDecPromise = null;
    });
  }
  return avifDecPromise;
}

export async function encodeMozJpeg(
  imageData: RgbaImageInput,
  quality: number,
  initOptions?: CodecInitOptions,
): Promise<Blob> {
  const mod = await loadMozJpeg(initOptions);
  const clamped = Math.max(1, Math.min(100, Math.round(quality)));
  const view = mod.encode(imageData.data, imageData.width, imageData.height, {
    ...MOZJPEG_DEFAULT_OPTIONS,
    quality: clamped,
    chroma_quality: clamped,
  });
  if (!view) {
    throw new Error('MozJPEG encoding failed.');
  }
  return toBlob(view, 'image/jpeg');
}

export async function optimizePngOxiPng(
  pngBytes: Uint8Array,
  level = 2,
  initOptions?: CodecInitOptions,
): Promise<Blob> {
  const mod = await loadOxiPng(initOptions);
  const clampedLevel = Math.max(0, Math.min(6, Math.round(level)));
  const optimized = mod.optimise(pngBytes, clampedLevel, false, false);
  const output = optimized.byteLength < pngBytes.byteLength ? optimized : pngBytes;
  return toBlob(output, 'image/png');
}

export async function encodeAvif(
  imageData: RgbaImageInput,
  quality: number,
  initOptions?: CodecInitOptions,
): Promise<Blob> {
  const mod = await loadAvifEnc(initOptions);
  const clamped = Math.max(1, Math.min(100, Math.round(quality)));
  const view = mod.encode(
    new Uint8Array(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength),
    imageData.width,
    imageData.height,
    {
      ...AVIF_DEFAULT_OPTIONS,
      quality: clamped,
    },
  );
  if (!view) {
    throw new Error('AVIF encoding failed.');
  }
  return toBlob(view, 'image/avif');
}

const MAX_DECODE_DIM = 16_384;
const MAX_DECODE_PIXELS = 64_000_000;

export async function decodeAvifToRgba(
  bytes: Uint8Array,
  initOptions?: CodecInitOptions,
): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const mod = await loadAvifDec(initOptions);
  const result = mod.decode(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    8,
  );
  if (!result) {
    throw new Error('AVIF decoding failed.');
  }
  if (
    !result.width ||
    !result.height ||
    result.width > MAX_DECODE_DIM ||
    result.height > MAX_DECODE_DIM ||
    result.width * result.height > MAX_DECODE_PIXELS
  ) {
    throw new Error('AVIF image dimensions exceed safe browser memory limits.');
  }
  return {
    width: result.width,
    height: result.height,
    data: result.data,
  };
}
