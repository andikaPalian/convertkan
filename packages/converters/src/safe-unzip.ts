// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';

const INPUT_CHUNK_BYTES = 2048;

export interface SafeUnzipLimits {
  maxTotalBytes: number;
  maxFiles: number;
  maxRatio: number;
  ratioFloorBytes?: number;
  maxFileBytes?: number;
  label?: string;
}

/**
 * Normalizes an archive entry path, stripping Windows drive letters,
 * control/reserved characters, leading slashes, and traversal segments.
 */
export function sanitizeArchivePath(rawName: string): string {
  const withoutDrive = rawName.replaceAll('\\', '/').replace(/^[a-zA-Z]:/, '').replace(/^\/+/, '');
  let cleaned = '';
  for (let i = 0; i < withoutDrive.length; i += 1) {
    const code = withoutDrive.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) continue;
    const ch = withoutDrive[i]!;
    if (ch === '*' || ch === '?' || ch === '"' || ch === '<' || ch === '>' || ch === '|' || ch === ':') {
      continue;
    }
    cleaned += ch;
  }
  const safeParts = cleaned.split('/').filter((part) => part && part !== '.' && part !== '..');
  return safeParts.join('/');
}

/**
 * Streaming ZIP extractor that enforces limits on *actual* decompressed bytes
 * (not just untrusted Central Directory `originalSize` headers).
 */
export function safeUnzipBytes(
  compressed: Uint8Array,
  limits: SafeUnzipLimits,
): Record<string, Uint8Array> {
  const compressedSize = Math.max(1, compressed.byteLength);
  const ratioFloor = limits.ratioFloorBytes ?? 64 * 1024;
  const maxFileBytes = limits.maxFileBytes ?? limits.maxTotalBytes;
  const label = limits.label ?? 'ZIP archive';

  const entries: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
  let fileCount = 0;
  let actualTotalBytes = 0;
  let fatalError: Error | null = null;

  const unzipper = new Unzip((file) => {
    if (fatalError) return;
    if (file.name.endsWith('/')) return;

    fileCount += 1;
    if (fileCount > limits.maxFiles) {
      fatalError = new Error(`${label} exceeds maximum allowed file count (${limits.maxFiles}).`);
      return;
    }

    if (typeof file.originalSize === 'number' && file.originalSize > 0) {
      if (file.originalSize > maxFileBytes || actualTotalBytes + file.originalSize > limits.maxTotalBytes) {
        fatalError = new Error(
          `${label} exceeds safe uncompressed size limit (${Math.max(1, Math.round(limits.maxTotalBytes / (1024 * 1024)))} MB).`,
        );
        return;
      }
    }

    const safeName = sanitizeArchivePath(file.name);
    if (!safeName) return;

    const chunks: Uint8Array[] = [];
    let entryBytes = 0;

    file.ondata = (err, data, final) => {
      if (fatalError) throw fatalError;
      if (err) {
        fatalError = err instanceof Error ? err : new Error(String(err));
        throw fatalError;
      }
      if (!data) return;

      entryBytes += data.byteLength;
      actualTotalBytes += data.byteLength;

      if (entryBytes > maxFileBytes || actualTotalBytes > limits.maxTotalBytes) {
        fatalError = new Error(
          `${label} exceeds safe uncompressed size limit (${Math.max(1, Math.round(limits.maxTotalBytes / (1024 * 1024)))} MB).`,
        );
        throw fatalError;
      }
      if (actualTotalBytes > ratioFloor && actualTotalBytes / compressedSize > limits.maxRatio) {
        fatalError = new Error(
          `${label} rejected for safety: compression ratio exceeds ${limits.maxRatio}x (possible zip bomb).`,
        );
        throw fatalError;
      }

      if (data.byteLength > 0) {
        chunks.push(data.slice());
      }

      if (final) {
        const merged = new Uint8Array(entryBytes);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        entries[safeName] = merged;
      }
    };

    file.start();
  });

  unzipper.register(UnzipPassThrough);
  unzipper.register(UnzipInflate);

  try {
    if (compressed.byteLength === 0) {
      unzipper.push(compressed, true);
    } else {
      for (let offset = 0; offset < compressed.byteLength; offset += INPUT_CHUNK_BYTES) {
        if (fatalError) break;
        const end = Math.min(compressed.byteLength, offset + INPUT_CHUNK_BYTES);
        unzipper.push(compressed.subarray(offset, end), end >= compressed.byteLength);
      }
    }
  } catch (err) {
    if (fatalError) throw fatalError;
    throw err;
  }

  if (fatalError) {
    throw fatalError;
  }

  return entries;
}
