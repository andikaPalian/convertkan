// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { FormatId } from '@convertkan/core';
import {
  MediaError,
  audioFormats,
  legacyVideoFormats,
  type MediaCapabilities,
  type MediaErrorCode,
  type MediaFormat,
  type MediaOptions,
  type MediaResult,
} from './media';

export const FFMPEG_CORE_VERSION = '0.12.10';
export const FFMPEG_CORE_WASM_SHA256 =
  '9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7';
export const FFMPEG_CORE_WASM_BYTES = 32_232_419;
export const FFMPEG_WASM_CACHE_NAME = 'convertkan-wasm-v1';
export const DEFAULT_FFMPEG_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm';

export type FfmpegStage = 'downloading' | 'verifying' | 'processing';

const OUTPUT_MIME: Record<MediaFormat, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  gif: 'image/gif',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
};

export function outputMimeForFormat(format: MediaFormat): string {
  return OUTPUT_MIME[format];
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyWasmIntegrity(
  bytes: Uint8Array,
  expectedSha256 = FFMPEG_CORE_WASM_SHA256,
): Promise<void> {
  const actual = await sha256Hex(bytes);
  if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new MediaError('INTEGRITY');
  }
}

export function parseFfmpegDuration(logText: string): number | null {
  const match = logText.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : null;
}

export function requiresFfmpegEngine(
  inputFormat: FormatId | undefined,
  outputFormat: MediaFormat,
  capabilities?: MediaCapabilities,
): boolean {
  if (inputFormat && (legacyVideoFormats as readonly string[]).includes(inputFormat)) {
    return true;
  }
  if (outputFormat === 'flac') {
    return true;
  }
  if (outputFormat === 'mp3' && inputFormat !== 'mp3') {
    return true;
  }
  if (
    inputFormat === 'gif' &&
    capabilities &&
    (!capabilities.imageDecoder || !capabilities.formats[outputFormat])
  ) {
    return true;
  }
  if (capabilities && !capabilities.formats[outputFormat]) {
    const isAudioPassthrough =
      (audioFormats as readonly string[]).includes(outputFormat) && inputFormat === outputFormat;
    if (!isAudioPassthrough) return true;
  }
  return false;
}

export interface BuildFfmpegArgsOptions extends MediaOptions {
  durationSeconds?: number;
  targetVideoBitrate?: number;
  targetAudioBitrate?: number;
}

const CRF_BY_QUALITY = {
  'very-low': '36',
  low: '32',
  medium: '28',
  high: '23',
  'very-high': '18',
} as const;

export function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  options: BuildFfmpegArgsOptions,
): string[] {
  const format = options.outputFormat;
  const args: string[] = ['-protocol_whitelist', 'file'];

  if (options.start !== undefined) {
    if (!Number.isFinite(options.start) || options.start < 0) throw new MediaError('RANGE');
    if (options.start > 0) {
      args.push('-ss', String(options.start));
    }
  }
  args.push('-i', inputPath);

  if (options.end !== undefined) {
    if (!Number.isFinite(options.end) || options.end < 0) throw new MediaError('RANGE');
    const startOffset = options.start && options.start > 0 ? options.start : 0;
    const span = options.end - startOffset;
    if (!Number.isFinite(span) || span <= 0) throw new MediaError('RANGE');
    args.push('-t', String(span));
  }

  // Strip container metadata tags for privacy consistency.
  args.push('-map_metadata', '-1');

  const isAudioOutput = (audioFormats as readonly string[]).includes(format);
  if (isAudioOutput) {
    args.push('-vn');
    const bitrate = options.targetAudioBitrate ?? options.audioBitrate;
    switch (format) {
      case 'mp3':
        args.push('-c:a', 'libmp3lame', '-b:a', bitrate ? `${Math.round(bitrate / 1000)}k` : '192k');
        break;
      case 'flac':
        args.push('-c:a', 'flac');
        break;
      case 'ogg':
        args.push('-c:a', 'libopus', '-b:a', bitrate ? `${Math.round(bitrate / 1000)}k` : '128k');
        break;
      case 'm4a':
        args.push('-c:a', 'aac', '-b:a', bitrate ? `${Math.round(bitrate / 1000)}k` : '128k');
        break;
      case 'aac':
        args.push(
          '-c:a',
          'aac',
          '-b:a',
          bitrate ? `${Math.round(bitrate / 1000)}k` : '128k',
          '-f',
          'adts',
        );
        break;
      case 'wav':
        args.push('-c:a', 'pcm_s16le');
        break;
    }
    args.push(outputPath);
    return args;
  }

  const filters: string[] = [];
  if (options.rotation === 90) {
    filters.push('transpose=1');
  } else if (options.rotation === 180) {
    filters.push('transpose=1,transpose=1');
  } else if (options.rotation === 270) {
    filters.push('transpose=2');
  }

  if (format === 'gif') {
    const fps = Math.min(20, Math.max(1, Math.round(options.gifFps ?? 10)));
    const maxWidth = Math.min(960, Math.max(120, Math.round(options.gifMaxWidth ?? 480)));
    filters.push(
      `fps=${fps}`,
      `scale='min(${maxWidth},iw)':-1:flags=lanczos`,
      'split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
    );
    args.push('-vf', filters.join(','), '-loop', '0', outputPath);
    return args;
  }

  if (options.maxHeight && options.maxHeight > 0) {
    filters.push(`scale=-2:'min(ih,${Math.round(options.maxHeight)})'`);
  }
  filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
  args.push('-vf', filters.join(','));

  const isWebm = format === 'webm';
  if (isWebm) {
    args.push('-c:v', 'libvpx', '-pix_fmt', 'yuv420p');
    if (options.targetVideoBitrate) {
      args.push('-b:v', `${Math.round(options.targetVideoBitrate / 1000)}k`);
    } else {
      args.push('-crf', CRF_BY_QUALITY[options.quality ?? 'medium'], '-b:v', '1M');
    }
  } else {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p');
    if (options.targetVideoBitrate) {
      args.push('-b:v', `${Math.round(options.targetVideoBitrate / 1000)}k`);
    } else {
      args.push('-crf', CRF_BY_QUALITY[options.quality ?? 'medium']);
    }
    if (format === 'mp4' || format === 'mov') {
      args.push('-movflags', '+faststart');
    }
  }

  if (options.mute) {
    args.push('-an');
  } else if (isWebm) {
    const aBps = options.targetAudioBitrate ?? options.audioBitrate ?? 96_000;
    args.push('-c:a', 'libopus', '-b:a', `${Math.round(aBps / 1000)}k`);
  } else {
    const aBps = options.targetAudioBitrate ?? options.audioBitrate ?? 128_000;
    args.push('-c:a', 'aac', '-b:a', `${Math.round(aBps / 1000)}k`);
  }

  args.push(outputPath);
  return args;
}

export async function isFfmpegWasmCached(
  wasmUrl = DEFAULT_FFMPEG_WASM_URL,
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(FFMPEG_WASM_CACHE_NAME);
    return Boolean(await cache.match(wasmUrl));
  } catch {
    return false;
  }
}

export interface FfmpegConvertConfig {
  wasmUrl?: string;
  expectedSha256?: string;
  signal?: AbortSignal;
}

type FfmpegWorkerResponse =
  | { progress: number; stage: FfmpegStage }
  | { result: MediaResult }
  | { errorCode: string; detail?: string };

const KNOWN_ERROR_CODES = new Set<MediaErrorCode>([
  'MEMORY',
  'FORMAT',
  'NO_AUDIO',
  'NO_VIDEO',
  'RANGE',
  'TARGET_TOO_SMALL',
  'UNSUPPORTED_CODEC',
  'UNSUPPORTED_MP3',
  'GIF_DECODE_UNSUPPORTED',
  'INTEGRITY',
  'DOWNLOAD_FAILED',
  'WORKER',
]);

export function convertMediaWithFfmpeg(
  file: File,
  options: MediaOptions,
  onProgress: (progress: number, stage: FfmpegStage) => void,
  config: FfmpegConvertConfig = {},
): Promise<MediaResult> {
  const {
    wasmUrl = DEFAULT_FFMPEG_WASM_URL,
    expectedSha256 = FFMPEG_CORE_WASM_SHA256,
    signal,
  } = config;
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./ffmpeg.worker.ts', import.meta.url), { type: 'module' });
    let settled = false;
    const close = () => {
      signal?.removeEventListener('abort', cancel);
      worker.terminate();
    };
    const cancel = () => {
      if (settled) return;
      settled = true;
      close();
      reject(new DOMException('Canceled', 'AbortError'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<FfmpegWorkerResponse>) => {
      if ('progress' in data) {
        onProgress(data.progress, data.stage);
        return;
      }
      if (settled) return;
      settled = true;
      close();
      if ('result' in data) {
        resolve(data.result);
      } else {
        const code = KNOWN_ERROR_CODES.has(data.errorCode as MediaErrorCode)
          ? (data.errorCode as MediaErrorCode)
          : 'UNSUPPORTED_CODEC';
        reject(new MediaError(code, data.detail));
      }
    };
    worker.onerror = () => {
      if (settled) return;
      settled = true;
      close();
      reject(new MediaError('WORKER'));
    };
    worker.onmessageerror = () => {
      if (settled) return;
      settled = true;
      close();
      reject(new MediaError('WORKER'));
    };
    worker.postMessage({ file, options, wasmUrl, expectedSha256 });
  });
}
