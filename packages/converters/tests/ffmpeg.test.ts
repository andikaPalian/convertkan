// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectFormatFromBytes, findConversionRoute } from '@convertkan/core';
import {
  FFMPEG_CORE_WASM_SHA256,
  MediaError,
  buildFfmpegArgs,
  createDefaultRegistry,
  parseFfmpegDuration,
  requiresFfmpegEngine,
  sha256Hex,
  verifyWasmIntegrity,
  type MediaCapabilities,
} from '../src';
import { runFfmpegDirect } from '../src/ffmpeg-runner';

const FFMPEG_WASM_PATH = resolve(
  __dirname,
  '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
);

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

const fullCaps: MediaCapabilities = {
  webCodecsVideo: true,
  webCodecsAudio: true,
  imageDecoder: true,
  formats: {
    mp4: true,
    webm: true,
    mov: true,
    mkv: true,
    gif: true,
    m4a: true,
    aac: true,
    ogg: true,
    wav: true,
    mp3: false,
    flac: false,
  },
};

describe('ffmpeg.wasm helpers & integrity verification', () => {
  it('verifies SHA-256 integrity and rejects tampered bytes', async () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    const digest = await sha256Hex(payload);
    await expect(verifyWasmIntegrity(payload, digest)).resolves.toBeUndefined();

    const tampered = new Uint8Array([1, 2, 3, 5]);
    await expect(verifyWasmIntegrity(tampered, digest)).rejects.toMatchObject({
      name: 'MediaError',
      code: 'INTEGRITY',
    });
  });

  it('parses FFmpeg duration logs cleanly', () => {
    expect(parseFfmpegDuration('Duration: 00:01:23.45, start: 0.000000')).toBeCloseTo(83.45, 2);
    expect(parseFfmpegDuration('Duration: N/A, bitrate: N/A')).toBeNull();
  });

  it('routes legacy formats, FLAC, and unsupported WebCodecs targets to ffmpeg.wasm', () => {
    expect(requiresFfmpegEngine('avi', 'mp4', fullCaps)).toBe(true);
    expect(requiresFfmpegEngine('wmv', 'mp4', fullCaps)).toBe(true);
    expect(requiresFfmpegEngine('flv', 'webm', fullCaps)).toBe(true);
    expect(requiresFfmpegEngine('3gp', 'mp4', fullCaps)).toBe(true);
    expect(requiresFfmpegEngine('wav', 'flac', fullCaps)).toBe(true);
    expect(requiresFfmpegEngine('wav', 'mp3', fullCaps)).toBe(true);
    expect(
      requiresFfmpegEngine('wav', 'mp3', {
        ...fullCaps,
        formats: { ...fullCaps.formats, mp3: true },
      }),
    ).toBe(true);
    expect(requiresFfmpegEngine('mp3', 'mp3', fullCaps)).toBe(false);
    expect(requiresFfmpegEngine('mp4', 'webm', fullCaps)).toBe(false);
    expect(
      requiresFfmpegEngine('gif', 'mp4', { ...fullCaps, imageDecoder: false }),
    ).toBe(true);
    expect(
      requiresFfmpegEngine('mp4', 'mp4', {
        ...fullCaps,
        formats: { ...fullCaps.formats, mp4: false },
      }),
    ).toBe(true);
  });

  it('builds safe ffmpeg arguments with protocol whitelist and metadata stripping', () => {
    const mp3Args = buildFfmpegArgs('in.wav', 'out.mp3', {
      outputFormat: 'mp3',
      audioBitrate: 128_000,
    });
    expect(mp3Args.slice(0, 2)).toEqual(['-protocol_whitelist', 'file']);
    expect(mp3Args).toContain('-map_metadata');
    expect(mp3Args).toContain('libmp3lame');

    const flacArgs = buildFfmpegArgs('in.wav', 'out.flac', { outputFormat: 'flac' });
    expect(flacArgs).toContain('flac');

    const oggArgs = buildFfmpegArgs('in.wav', 'out.ogg', { outputFormat: 'ogg' });
    expect(oggArgs).toContain('libopus');

    const videoArgs = buildFfmpegArgs('in.avi', 'out.mp4', {
      outputFormat: 'mp4',
      start: 1,
      end: 5,
      rotation: 90,
      maxHeight: 720,
      targetVideoBitrate: 500_000,
      targetAudioBitrate: 96_000,
    });
    expect(videoArgs).toContain('-ss');
    expect(videoArgs).toContain('-t');
    expect(videoArgs).toContain('libx264');
    expect(videoArgs.join(' ')).toContain('transpose=1');
    expect(videoArgs.join(' ')).toContain('min(ih,720)');

    const gifArgs = buildFfmpegArgs('in.avi', 'out.gif', {
      outputFormat: 'gif',
      gifFps: 10,
      gifMaxWidth: 320,
    });
    expect(gifArgs.join(' ')).toContain('palettegen');

    expect(() =>
      buildFfmpegArgs('in.wav', 'out.wav', { outputFormat: 'wav', start: 4, end: 2 }),
    ).toThrowError(MediaError);
  });
});

describe('real @ffmpeg/core@0.12.10 Node transcodes', () => {
  it('matches the pinned SHA-256 hash and encodes WAV -> MP3 and WAV -> FLAC', async () => {
    // esm/ffmpeg-core.js assumes worker global `self.location.href`
    const globalObj = globalThis as { self?: { location: { href: string } } };
    const hadSelf = 'self' in globalObj;
    if (!hadSelf) {
      globalObj.self = { location: { href: 'file:///ffmpeg-core.js' } };
    }
    try {
      const wasmBinary = new Uint8Array(readFileSync(FFMPEG_WASM_PATH));
      expect(await sha256Hex(wasmBinary)).toBe(FFMPEG_CORE_WASM_SHA256);

      const wav = buildSineWav(1.0, 8000);
      const mp3Res = await runFfmpegDirect(wav, 'wav', { outputFormat: 'mp3' }, wasmBinary);
      expect(mp3Res.engine).toBe('ffmpeg');
      const mp3Bytes = new Uint8Array(await mp3Res.blob.arrayBuffer());
      expect(detectFormatFromBytes(mp3Bytes, 'out.bin').id).toBe('mp3');

      const flacRes = await runFfmpegDirect(wav, 'wav', { outputFormat: 'flac' }, wasmBinary);
      expect(flacRes.engine).toBe('ffmpeg');
      const flacBytes = new Uint8Array(await flacRes.blob.arrayBuffer());
      expect(detectFormatFromBytes(flacBytes, 'out.bin').id).toBe('flac');
    } finally {
      if (!hadSelf) {
        delete globalObj.self;
      }
    }
  });
});

describe('Phase 2B default registry routes', () => {
  it('routes legacy video formats, MP3, and FLAC via media registry adapters', () => {
    const registry = createDefaultRegistry();
    expect(findConversionRoute(registry, 'avi', 'mp4')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, 'wmv', 'mp4')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, 'flv', 'webm')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, '3gp', 'mp4')?.steps[0]?.converterId).toBe('media.video');
    expect(findConversionRoute(registry, 'wav', 'mp3')?.steps[0]?.converterId).toBe('media.audio');
    expect(findConversionRoute(registry, 'wav', 'flac')?.steps[0]?.converterId).toBe('media.audio');
  });
});
