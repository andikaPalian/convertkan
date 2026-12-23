// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { FormatId } from '@convertkan/core';

export const videoFormats = ['mp4', 'webm', 'mov', 'mkv'] as const;
export const legacyVideoFormats = ['avi', 'wmv', 'flv', '3gp'] as const;
export const audioFormats = ['m4a', 'aac', 'ogg', 'wav', 'mp3', 'flac'] as const;
export const mediaInputs: FormatId[] = [
  ...videoFormats,
  ...legacyVideoFormats,
  ...audioFormats,
  'gif',
];

export type VideoFormat = (typeof videoFormats)[number];
export type LegacyVideoFormat = (typeof legacyVideoFormats)[number];
export type AudioFormat = (typeof audioFormats)[number];
export type MediaFormat = VideoFormat | AudioFormat | 'gif';
export type MediaQualityPreset = 'very-low' | 'low' | 'medium' | 'high' | 'very-high';

export type MediaErrorCode =
  | 'MEMORY'
  | 'FORMAT'
  | 'NO_AUDIO'
  | 'NO_VIDEO'
  | 'RANGE'
  | 'TARGET_TOO_SMALL'
  | 'UNSUPPORTED_CODEC'
  | 'UNSUPPORTED_MP3'
  | 'GIF_DECODE_UNSUPPORTED'
  | 'INTEGRITY'
  | 'DOWNLOAD_FAILED'
  | 'WORKER';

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

export class MediaError extends Error {
  readonly code: MediaErrorCode;

  constructor(code: MediaErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'MediaError';
    this.code = code;
  }
}

export interface MediaOptions {
  outputFormat: MediaFormat;
  start?: number;
  end?: number;
  rotation?: 0 | 90 | 180 | 270;
  maxHeight?: number;
  quality?: MediaQualityPreset;
  bitrate?: number;
  targetBytes?: number;
  mute?: boolean;
  gifFps?: number;
  gifMaxWidth?: number;
  audioBitrate?: number;
}

export interface MediaMetadata {
  format: FormatId;
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
  width?: number;
  height?: number;
  rotation?: number;
  videoCodec?: string | null;
  audioCodec?: string | null;
  frameCount?: number;
  legacyFallback?: boolean;
}

export interface MediaResult {
  blob: Blob;
  originalBytes: number;
  outputBytes: number;
  metTarget?: boolean;
  durationSeconds: number;
  engine?: 'webcodecs' | 'ffmpeg';
}

export interface MediaCapabilities {
  webCodecsVideo: boolean;
  webCodecsAudio: boolean;
  imageDecoder: boolean;
  formats: Record<MediaFormat, boolean>;
}

export function planTargetBitrates(
  targetBytes: number,
  seconds: number,
  hasAudio: boolean,
): { videoBitrate: number; audioBitrate?: number } {
  if (!Number.isFinite(targetBytes) || targetBytes <= 0 || !Number.isFinite(seconds) || seconds <= 0) {
    throw new MediaError('TARGET_TOO_SMALL');
  }
  const totalBps = Math.floor((targetBytes * 8 * 0.94) / seconds);
  const audioBitrate = hasAudio
    ? totalBps < 300_000
      ? 64_000
      : totalBps < 800_000
        ? 96_000
        : 128_000
    : undefined;
  const videoBps = totalBps - (audioBitrate ?? 0);
  if (!Number.isFinite(videoBps) || videoBps < 64_000) {
    throw new MediaError('TARGET_TOO_SMALL');
  }
  return { videoBitrate: Math.min(videoBps, 50_000_000), audioBitrate };
}

export function videoBitrate(bytes: number, seconds: number, audio: boolean): number {
  return planTargetBitrates(bytes, seconds, audio).videoBitrate;
}

export function mediaRange(
  duration: number,
  options: Pick<MediaOptions, 'start' | 'end'>,
): { start: number; end: number } {
  const start = options.start ?? 0;
  const end = options.end ?? duration;
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    end > duration + 0.05 ||
    start >= duration
  ) {
    throw new MediaError('RANGE');
  }
  return { start, end: Math.min(end, duration) };
}

type WorkerResponse<T> =
  | { progress: number }
  | { result: T }
  | { errorCode: string; detail?: string };

function runMediaWorker<T>(
  payload: unknown,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./media.worker.ts', import.meta.url), { type: 'module' });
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
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse<T>>) => {
      if ('progress' in data) {
        onProgress?.(data.progress);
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
    worker.postMessage(payload);
  });
}

export function convertMedia(
  file: File,
  options: MediaOptions,
  progress: (n: number) => void,
  signal?: AbortSignal,
): Promise<MediaResult> {
  return runMediaWorker<MediaResult>({ type: 'convert', file, options }, progress, signal);
}

export function inspectMedia(file: File, signal?: AbortSignal): Promise<MediaMetadata> {
  return runMediaWorker<MediaMetadata>({ type: 'inspect', file }, undefined, signal);
}

export function getMediaCapabilities(signal?: AbortSignal): Promise<MediaCapabilities> {
  return runMediaWorker<MediaCapabilities>({ type: 'capabilities' }, undefined, signal);
}
