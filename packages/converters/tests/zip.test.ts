// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { findConversionRoute } from '@convertkan/core';
import { createDefaultRegistry, createZipBlob } from '../src';

describe('createZipBlob', () => {
  it('creates a valid ZIP archive locally using fflate', async () => {
    const content = new TextEncoder().encode('hello convertkan');
    const blob = await createZipBlob([{ name: 'note.txt', bytes: content }]);
    expect(blob.type).toBe('application/zip');

    const extracted = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(new TextDecoder().decode(extracted['note.txt'])).toBe('hello convertkan');
  });
});

describe('createDefaultRegistry', () => {
  it('routes HEIC -> PDF automatically through raster -> PDF', () => {
    const registry = createDefaultRegistry();
    const route = findConversionRoute(registry, 'heic', 'pdf');
    expect(route).not.toBeNull();
    expect(route!.steps.map((s) => s.converterId)).toEqual([
      'image.heic-to-raster',
      'image.to-pdf',
    ]);
  });
});
