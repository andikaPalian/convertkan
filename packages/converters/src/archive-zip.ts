// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { unzipSync, zipSync } from 'fflate';
import type { Converter } from '@convertkan/core';

export interface ExtractZipLimits {
  maxTotalBytes?: number;
  maxFiles?: number;
  maxRatio?: number;
}

export interface ExtractedZipEntry {
  name: string;
  blob: Blob;
  size: number;
}

function sanitizeZipEntryName(rawName: string): string {
  const normalized = rawName.replaceAll('\\', '/').replace(/^\/+/, '');
  const safeParts = normalized.split('/').filter((part) => part && part !== '.' && part !== '..');
  return safeParts.join('/');
}

export async function createZipBlob(
  files: Array<{ name: string; bytes: Uint8Array }>,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const archive: Record<string, Uint8Array> = {};
  const total = Math.max(1, files.length);

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!;
    archive[file.name] = file.bytes;
    onProgress?.(Math.round(((i + 1) / total) * 80));
  }

  const zipped = zipSync(archive, { level: 6 });
  onProgress?.(100);
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy.buffer], { type: 'application/zip' });
}

export async function extractZipBlob(
  file: Blob,
  limits: ExtractZipLimits = {},
): Promise<ExtractedZipEntry[]> {
  const maxTotalBytes = limits.maxTotalBytes ?? 200 * 1024 * 1024;
  const maxFiles = limits.maxFiles ?? 500;
  const maxRatio = limits.maxRatio ?? 100;

  const compressed = new Uint8Array(await file.arrayBuffer());
  let totalUncompressed = 0;
  let fileCount = 0;

  const entries = unzipSync(compressed, {
    filter(info) {
      if (info.name.endsWith('/')) return false;
      fileCount += 1;
      if (fileCount > maxFiles) {
        throw new Error(`ZIP archive exceeds maximum allowed file count (${maxFiles}).`);
      }
      totalUncompressed += info.originalSize;
      if (totalUncompressed > maxTotalBytes) {
        throw new Error(
          `ZIP archive exceeds safe uncompressed size limit (${Math.round(maxTotalBytes / (1024 * 1024))} MB).`,
        );
      }
      const compressedSize = Math.max(1, compressed.byteLength);
      if (totalUncompressed / compressedSize > maxRatio) {
        throw new Error(
          `ZIP archive rejected for safety: compression ratio exceeds ${maxRatio}x (possible zip bomb).`,
        );
      }
      return true;
    },
  });

  const results: ExtractedZipEntry[] = [];
  for (const [rawName, data] of Object.entries(entries)) {
    const safeName = sanitizeZipEntryName(rawName);
    if (!safeName) continue;
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    results.push({
      name: safeName,
      blob: new Blob([copy.buffer]),
      size: copy.byteLength,
    });
  }
  return results;
}

export const zipCreateConverter: Converter = {
  id: 'archive.zip-create',
  from: ['pdf', 'jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'txt', 'md', 'html', 'json', 'yaml', 'xml', 'csv', 'xlsx', 'ods', 'docx'],
  to: ['zip'],
  engine: 'local',
  quality: 'lossless',
  async load() {
    // fflate is pure JS and ready immediately.
  },
  async run(files, _options, onProgress) {
    const entries: Array<{ name: string; bytes: Uint8Array }> = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i]!;
      entries.push({
        name: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      onProgress(Math.round(((i + 1) / Math.max(1, files.length)) * 50));
    }
    const zipBlob = await createZipBlob(entries, (p) => {
      onProgress(50 + Math.round(p * 0.5));
    });
    return [zipBlob];
  },
};
