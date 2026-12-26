// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import {
  FFMPEG_CACHE_NAME,
  OCR_CACHE_NAME,
  clearLocalCaches,
  inspectLocalCaches,
} from '../app/lib/pwa-offline';
import { serializeJsonLd } from '../app/components/JsonLd';

function createMockCacheStorage(entries: Record<string, Record<string, number>>): CacheStorage {
  const buckets = new Map<string, Map<string, Response>>();
  for (const [name, files] of Object.entries(entries)) {
    const map = new Map<string, Response>();
    for (const [url, size] of Object.entries(files)) {
      map.set(url, new Response(new Uint8Array(size)));
    }
    buckets.set(name, map);
  }

  return {
    keys: async () => Array.from(buckets.keys()),
    has: async (name: string) => buckets.has(name),
    delete: async (name: string) => buckets.delete(name),
    open: async (name: string) => {
      const bucket = buckets.get(name) ?? new Map<string, Response>();
      buckets.set(name, bucket);
      return {
        keys: async () => Array.from(bucket.keys()).map((url) => new Request(url)),
        match: async (req: RequestInfo | URL) => {
          const url = req instanceof Request ? req.url : String(req);
          return bucket.get(url);
        },
      } as unknown as Cache;
    },
    match: async () => undefined,
  } as unknown as CacheStorage;
}

describe('pwa-offline cache manager', () => {
  it('classifies app shell, OCR, and FFmpeg caches and ignores unrelated buckets', async () => {
    const mock = createMockCacheStorage({
      'convertkan-abc123': {
        'https://convertkan.com/en': 1200,
        'https://convertkan.com/assets/app.js': 800,
      },
      [OCR_CACHE_NAME]: {
        'https://cdn.jsdelivr.net/eng.traineddata': 3000,
      },
      [FFMPEG_CACHE_NAME]: {
        'https://cdn.jsdelivr.net/ffmpeg-core.wasm': 7000,
      },
      'other-app-v1': {
        'https://example.com/file': 9999,
      },
    });

    const summary = await inspectLocalCaches(mock);
    expect(summary.supported).toBe(true);
    expect(summary.appShellCount).toBe(2);
    expect(summary.appShellBytes).toBe(2000);
    expect(summary.ocrCount).toBe(1);
    expect(summary.ocrBytes).toBe(3000);
    expect(summary.ffmpegCount).toBe(1);
    expect(summary.ffmpegBytes).toBe(7000);
    expect(summary.totalCount).toBe(4);
    expect(summary.totalBytes).toBe(12000);
  });

  it('clears only model caches when scope is models and keeps app shell', async () => {
    const mock = createMockCacheStorage({
      'convertkan-abc123': { 'https://convertkan.com/en': 500 },
      [OCR_CACHE_NAME]: { 'https://cdn.jsdelivr.net/eng.traineddata': 3000 },
      [FFMPEG_CACHE_NAME]: { 'https://cdn.jsdelivr.net/ffmpeg-core.wasm': 7000 },
    });

    const deletedModels = await clearLocalCaches('models', mock);
    expect(deletedModels).toBe(2);

    const afterModels = await inspectLocalCaches(mock);
    expect(afterModels.appShellCount).toBe(1);
    expect(afterModels.ocrCount).toBe(0);
    expect(afterModels.ffmpegCount).toBe(0);

    const deletedAll = await clearLocalCaches('all', mock);
    expect(deletedAll).toBe(1);

    const afterAll = await inspectLocalCaches(mock);
    expect(afterAll.totalCount).toBe(0);
  });
});

describe('serializeJsonLd', () => {
  it('escapes angle brackets and ampersands safely', () => {
    const serialized = serializeJsonLd({
      name: 'A & B </script><script>alert(1)</script>',
    });
    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(JSON.parse(serialized)).toEqual({
      name: 'A & B </script><script>alert(1)</script>',
    });
  });
});
