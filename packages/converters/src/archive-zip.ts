// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { zipSync } from 'fflate';
import type { Converter } from '@convertkan/core';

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

export const zipCreateConverter: Converter = {
  id: 'archive.zip-create',
  from: ['pdf', 'jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'txt', 'md', 'json', 'csv'],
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
