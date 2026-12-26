// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import {
  BufferTarget,
  Conversion,
  Input,
  Output,
  WAVE,
  WavOutputFormat,
} from 'mediabunny';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { detectFormatFromBytes, findConversionRoute } from '@convertkan/core';
import {
  MediaError,
  createDefaultRegistry,
  mediaRange,
  planTargetBitrates,
  videoBitrate,
} from '../src';

function buildSineWav(durationSec = 1.0, sampleRate = 8000): Uint8Array {
  const sampleCount = Math.round(durationSec * sampleRate);
  const dataBytes = sampleCount * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    view.setInt16(44 + i * 2, sample, true);
  }
  return new Uint8Array(buf);
}

describe('media helpers', () => {
  it('plans video and audio bitrates for target sizes', () => {
    const noAudio = planTargetBitrates(1_000_000, 10, false);
    expect(noAudio.audioBitrate).toBeUndefined();
    expect(noAudio.videoBitrate).toBe(752_000);
    expect(videoBitrate(1_000_000, 10, false)).toBe(752_000);

    const mediumAudio = planTargetBitrates(1_000_000, 10, true);
    expect(mediumAudio.audioBitrate).toBe(96_000);
    expect(mediumAudio.videoBitrate).toBe(656_000);

    const tightAudio = planTargetBitrates(300_000, 10, true);
    expect(tightAudio.audioBitrate).toBe(64_000);
    expect(tightAudio.videoBitrate).toBe(161_600);

    const highAudio = planTargetBitrates(5_000_000, 10, true);
    expect(highAudio.audioBitrate).toBe(128_000);

    expect(() => planTargetBitrates(50_000, 30, true)).toThrowError(MediaError);
    expect(() => planTargetBitrates(1_000_000, 0, false)).toThrowError(MediaError);
    expect(() => planTargetBitrates(1_000_000, Number.NaN, false)).toThrowError(MediaError);
  });

  it('validates and clamps trim ranges', () => {
    expect(mediaRange(10, {})).toEqual({ start: 0, end: 10 });
    expect(mediaRange(10, { start: 1.5, end: 4.5 })).toEqual({ start: 1.5, end: 4.5 });
    expect(mediaRange(10, { start: 0, end: 10.03 })).toEqual({ start: 0, end: 10 });

    expect(() => mediaRange(0, {})).toThrowError(MediaError);
    expect(() => mediaRange(10, { start: -1, end: 2 })).toThrowError(MediaError);
    expect(() => mediaRange(10, { start: 5, end: 5 })).toThrowError(MediaError);
    expect(() => mediaRange(10, { start: 1, end: 11 })).toThrowError(MediaError);
    expect(() => mediaRange(10, { start: 10, end: 10.02 })).toThrowError(MediaError);
  });
});

describe('Mediabunny & gifenc Node round-trips', () => {
  it('trims a PCM WAV file using Mediabunny Conversion', async () => {
    const wavBytes = buildSineWav(1.0, 8000);
    const { BufferSource } = await import('mediabunny');
    const input = new Input({ source: new BufferSource(wavBytes), formats: [WAVE] });
    try {
      const target = new BufferTarget();
      const output = new Output({ format: new WavOutputFormat(), target });
      const conversion = await Conversion.init({
        input,
        output,
        tracks: 'primary',
        showWarnings: false,
        trim: { start: 0.1, end: 0.5 },
        audio: { codec: 'pcm-s16' },
      });
      expect(conversion.isValid).toBe(true);
      await conversion.execute();
      const out = new Uint8Array(target.buffer!);
      expect(detectFormatFromBytes(out, 'out.wav').id).toBe('wav');
      expect(out.byteLength).toBeGreaterThan(44);
      expect(out.byteLength).toBeLessThan(wavBytes.byteLength);
    } finally {
      input.dispose();
    }
  });

  it('encodes multi-frame GIF bytes detected as gif by magic bytes', () => {
    const width = 16;
    const height = 16;
    const gif = GIFEncoder();
    for (let frame = 0; frame < 3; frame += 1) {
      const pixels = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i += 1) {
        pixels[i * 4] = frame * 80;
        pixels[i * 4 + 1] = 120;
        pixels[i * 4 + 2] = 200;
        pixels[i * 4 + 3] = 255;
      }
      const palette = quantize(pixels, 16);
      gif.writeFrame(applyPalette(pixels, palette), width, height, {
        palette,
        delay: 100,
        repeat: 0,
      });
    }
    gif.finish();
    const bytes = new Uint8Array(gif.bytes());
    expect(new TextDecoder('ascii').decode(bytes.subarray(0, 6))).toBe('GIF89a');
    expect(detectFormatFromBytes(bytes, 'anim.bin')).toMatchObject({
      id: 'gif',
      confidence: 'magic',
    });
  });

  it('resolves gifenc named exports when default export is a function', async () => {
    const gifencMod = await import('gifenc');
    const esmShaped = {
      ...gifencMod,
      default: gifencMod.GIFEncoder,
    };
    const esmDefault = esmShaped.default;
    const resolved =
      typeof esmShaped.GIFEncoder === 'function'
        ? esmShaped
        : esmDefault && typeof esmDefault === 'object' && 'GIFEncoder' in esmDefault
          ? esmDefault
          : esmShaped;

    expect(typeof resolved.GIFEncoder).toBe('function');
    expect(typeof resolved.quantize).toBe('function');
    expect(typeof resolved.applyPalette).toBe('function');

    const gif = resolved.GIFEncoder();
    const pixels = new Uint8ClampedArray([255, 0, 0, 255]);
    const palette = resolved.quantize(pixels, 2);
    gif.writeFrame(resolved.applyPalette(pixels, palette), 1, 1, {
      palette,
      delay: 100,
      repeat: 0,
    });
    gif.finish();
    expect(new TextDecoder('ascii').decode(new Uint8Array(gif.bytes()).subarray(0, 6))).toBe(
      'GIF89a',
    );
  });
});

describe('Phase 2A default registry routes', () => {
  it('registers video, GIF and audio routes without changing HEIC -> PDF', () => {
    const registry = createDefaultRegistry();
    expect(findConversionRoute(registry, 'mov', 'mp4')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, 'mp4', 'webm')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, 'mp4', 'gif')?.steps[0]?.converterId).toBe('media.video-to-gif');
    expect(findConversionRoute(registry, 'gif', 'mp4')?.steps[0]?.converterId).toBe('media.gif-to-video');
    expect(findConversionRoute(registry, 'mp4', 'wav')?.steps[0]?.converterId).toBe('media.audio');
    expect(findConversionRoute(registry, 'flac', 'wav')?.steps[0]?.converterId).toBe('media.audio');
    expect(findConversionRoute(registry, 'webm', 'ogg')?.steps[0]?.converterId).toBe('media.audio');
    expect(
      findConversionRoute(registry, 'heic', 'pdf')?.steps.map((s) => s.converterId),
    ).toEqual(['image.heic-to-raster', 'image.to-pdf']);
  });
});
