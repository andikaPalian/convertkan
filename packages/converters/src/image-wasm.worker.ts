// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export type ImageWasmWorkerRequest =
  | {
      id: number;
      type: 'mozjpeg-encode';
      data: Uint8ClampedArray;
      width: number;
      height: number;
      quality: number;
    }
  | {
      id: number;
      type: 'oxipng-optimize';
      pngBytes: Uint8Array;
      level: number;
    }
  | {
      id: number;
      type: 'avif-encode';
      data: Uint8ClampedArray;
      width: number;
      height: number;
      quality: number;
    }
  | {
      id: number;
      type: 'avif-decode';
      bytes: Uint8Array;
    }
  | {
      id: number;
      type: 'heic-decode';
      bytes: Uint8Array;
    }
  | {
      id: number;
      type: 'gif-encode';
      frames: Uint8ClampedArray[];
      width: number;
      height: number;
      delayMs: number;
      repeat: number;
    };

function toOwnedClamped(data: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const copy = new Uint8ClampedArray(data.byteLength);
  copy.set(data);
  return copy;
}

self.onmessage = async (event: MessageEvent<ImageWasmWorkerRequest>) => {
  const req = event.data;
  const { id } = req;
  try {
    switch (req.type) {
      case 'mozjpeg-encode': {
        const { encodeMozJpeg } = await import('./image-codecs');
        const blob = await encodeMozJpeg(
          { data: req.data, width: req.width, height: req.height },
          req.quality,
        );
        self.postMessage({ id, result: blob });
        return;
      }

      case 'oxipng-optimize': {
        const { optimizePngOxiPng } = await import('./image-codecs');
        const blob = await optimizePngOxiPng(req.pngBytes, req.level);
        self.postMessage({ id, result: blob });
        return;
      }

      case 'avif-encode': {
        const { encodeAvif } = await import('./image-codecs');
        const blob = await encodeAvif(
          { data: req.data, width: req.width, height: req.height },
          req.quality,
        );
        self.postMessage({ id, result: blob });
        return;
      }

      case 'avif-decode': {
        const { decodeAvifToRgba } = await import('./image-codecs');
        const decoded = await decodeAvifToRgba(req.bytes);
        const owned = toOwnedClamped(decoded.data);
        (self as unknown as Worker).postMessage(
          { id, result: { width: decoded.width, height: decoded.height, data: owned } },
          [owned.buffer],
        );
        return;
      }

      case 'heic-decode': {
        const { decodeHeicToRgba } = await import('./image-heic');
        const decoded = await decodeHeicToRgba(req.bytes);
        const owned = toOwnedClamped(decoded.data);
        (self as unknown as Worker).postMessage(
          { id, result: { width: decoded.width, height: decoded.height, data: owned } },
          [owned.buffer],
        );
        return;
      }

      case 'gif-encode': {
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

        for (let i = 0; i < req.frames.length; i += 1) {
          const rgba = req.frames[i]!;
          const palette = quantize(rgba, 256);
          const index = applyPalette(rgba, palette);
          gif.writeFrame(index, req.width, req.height, {
            palette,
            delay: req.delayMs,
            repeat: req.repeat,
          });
          self.postMessage({
            id,
            progress: Math.round(((i + 1) / req.frames.length) * 100),
          });
        }

        gif.finish();
        const bytes = gif.bytes();
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        self.postMessage({
          id,
          result: new Blob([copy.buffer], { type: 'image/gif' }),
        });
        return;
      }
    }
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
