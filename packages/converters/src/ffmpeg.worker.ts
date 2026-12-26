// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { assessDeviceMemory, detectFormat } from '@convertkan/core';
import { MediaError, mediaInputs, type MediaOptions } from './media';
import {
  FFMPEG_CORE_WASM_BYTES,
  FFMPEG_WASM_CACHE_NAME,
  verifyWasmIntegrity,
  type FfmpegStage,
} from './media-ffmpeg';
import { runFfmpegDirect } from './ffmpeg-runner';

interface FfmpegWorkerRequest {
  file: File;
  options: MediaOptions;
  wasmUrl: string;
  expectedSha256: string;
}

const emitProgress = (progress: number, stage: FfmpegStage) => {
  self.postMessage({ progress: Math.max(0, Math.min(100, Math.round(progress))), stage });
};

async function fetchAndVerifyWasm(wasmUrl: string, expectedSha256: string): Promise<Uint8Array> {
  const cache = typeof caches !== 'undefined' ? await caches.open(FFMPEG_WASM_CACHE_NAME).catch(() => null) : null;

  if (cache) {
    const cached = await cache.match(wasmUrl).catch(() => undefined);
    if (cached) {
      emitProgress(0, 'verifying');
      const cachedBytes = new Uint8Array(await cached.arrayBuffer());
      try {
        await verifyWasmIntegrity(cachedBytes, expectedSha256);
        emitProgress(100, 'verifying');
        return cachedBytes;
      } catch {
        // Cached entry failed integrity check; purge it and re-fetch once.
        await cache.delete(wasmUrl).catch(() => false);
      }
    }
  }

  let response: Response;
  try {
    response = await fetch(wasmUrl, { mode: 'cors', credentials: 'omit' });
  } catch (err) {
    throw new MediaError('DOWNLOAD_FAILED', err instanceof Error ? err.message : String(err));
  }
  if (!response.ok) {
    throw new MediaError('DOWNLOAD_FAILED', `HTTP ${response.status}`);
  }

  const total = Number(response.headers.get('content-length')) || FFMPEG_CORE_WASM_BYTES;
  const maxWasmBytes = FFMPEG_CORE_WASM_BYTES + 1024 * 1024;
  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxWasmBytes) {
        await reader.cancel().catch(() => {});
        throw new MediaError('DOWNLOAD_FAILED', 'WASM payload exceeded expected size limit.');
      }
      chunks.push(value);
      if (total > 0) {
        emitProgress(Math.min(99, (received / total) * 100), 'downloading');
      }
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
  }

  emitProgress(0, 'verifying');
  // Never cache unverified bytes.
  await verifyWasmIntegrity(bytes, expectedSha256);
  emitProgress(100, 'verifying');

  if (cache) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await cache
      .put(wasmUrl, new Response(copy.buffer, { headers: { 'Content-Type': 'application/wasm' } }))
      .catch(() => {});
  }

  return bytes;
}

self.onmessage = async ({ data }: MessageEvent<FfmpegWorkerRequest>) => {
  try {
    const { file, options, wasmUrl, expectedSha256 } = data;
    if (assessDeviceMemory(file.size, 4).level === 'high-risk') {
      throw new MediaError('MEMORY');
    }
    const detected = await detectFormat(file);
    if (detected.confidence !== 'magic' || !mediaInputs.includes(detected.id)) {
      throw new MediaError('FORMAT');
    }
    const wasmBinary = await fetchAndVerifyWasm(wasmUrl, expectedSha256);
    emitProgress(0, 'processing');
    const inputBytes = new Uint8Array(await file.arrayBuffer());
    const result = await runFfmpegDirect(inputBytes, detected.extension || 'bin', options, wasmBinary, (p) =>
      emitProgress(p, 'processing'),
    );
    self.postMessage({ result });
  } catch (error) {
    if (error instanceof MediaError) {
      self.postMessage({ errorCode: error.code, detail: error.message });
    } else {
      self.postMessage({
        errorCode: 'UNSUPPORTED_CODEC',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
};
