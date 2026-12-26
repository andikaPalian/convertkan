// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { zipSync } from 'fflate';
import type { Converter } from '@convertkan/core';
import { safeUnzipBytes, sanitizeArchivePath } from './safe-unzip';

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

function deduplicateArchiveName(baseName: string, used: Set<string>): string {
  if (!used.has(baseName)) {
    used.add(baseName);
    return baseName;
  }
  const slashIdx = baseName.lastIndexOf('/');
  const dir = slashIdx >= 0 ? baseName.slice(0, slashIdx + 1) : '';
  const file = slashIdx >= 0 ? baseName.slice(slashIdx + 1) : baseName;
  const dotIdx = file.lastIndexOf('.');
  const stem = dotIdx > 0 ? file.slice(0, dotIdx) : file;
  const ext = dotIdx > 0 ? file.slice(dotIdx) : '';

  let counter = 2;
  let candidate = `${dir}${stem} (${counter})${ext}`;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `${dir}${stem} (${counter})${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export async function createZipBlob(
  files: Array<{ name: string; bytes: Uint8Array }>,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const archive: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
  const usedNames = new Set<string>();
  const total = Math.max(1, files.length);

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!;
    const safeName = sanitizeArchivePath(file.name) || `file-${i + 1}`;
    const uniqueName = deduplicateArchiveName(safeName, usedNames);
    archive[uniqueName] = file.bytes;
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
  const entries = safeUnzipBytes(compressed, {
    maxTotalBytes,
    maxFiles,
    maxRatio,
    ratioFloorBytes: 64 * 1024,
    label: 'ZIP archive',
  });

  const results: ExtractedZipEntry[] = [];
  for (const [safeName, data] of Object.entries(entries)) {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    results.push({
      name: safeName,
      // Explicitly force octet-stream so extracted HTML/SVG can never be MIME-sniffed.
      blob: new Blob([copy.buffer], { type: 'application/octet-stream' }),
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
