// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import {
  MAX_HISTORY_ENTRIES,
  clearHistory,
  deleteHistoryEntry,
  isHistoryEnabled,
  loadHistory,
  recordHistory,
  setHistoryEnabled,
  type KeyValueStore,
} from '../app/lib/history';

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => map.get(key) as T | undefined,
    set: async (key: string, value: unknown) => {
      map.set(key, value);
    },
    del: async (key: string) => {
      map.delete(key);
    },
  };
}

describe('local history store (metadata only)', () => {
  it('prepends newest-first, sanitizes filenames, enforces max entries, and omits raw file contents', async () => {
    const store = createMemoryStore();
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 5; i += 1) {
      await recordHistory(
        {
          toolPath: '/id/tools/watermark-id',
          toolLabel: 'Watermark KTP & Dokumen',
          fileCount: 1,
          sampleFileName: `C:\\secret\\folder\\ktp-scan-${i}-${'x'.repeat(90)}.png`,
          inputFormat: 'png',
          outputFormat: 'jpg',
          totalInputBytes: 204800,
          totalOutputBytes: 102400,
        },
        store,
      );
    }

    const items = await loadHistory(store);
    expect(items).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(items[0]!.sampleFileName.startsWith('ktp-scan-34-')).toBe(true);
    expect(items[0]!.sampleFileName).not.toContain('\\');
    expect(items[0]!.sampleFileName.length).toBeLessThanOrEqual(80);
    expect(items[0]!.inputFormat).toBe('PNG');
    expect(items[0]!.outputFormat).toBe('JPG');
    expect(Object.keys(items[0]!)).not.toContain('blob');
    expect(Object.keys(items[0]!)).not.toContain('bytes');
  });

  it('respects pause/disable toggle', async () => {
    const store = createMemoryStore();
    expect(await isHistoryEnabled(store)).toBe(true);
    await setHistoryEnabled(false, store);
    expect(await isHistoryEnabled(store)).toBe(false);

    const skipped = await recordHistory(
      {
        toolPath: '/en/compress/image',
        toolLabel: 'Compress Image',
        fileCount: 1,
        sampleFileName: 'photo.jpg',
        inputFormat: 'jpg',
        outputFormat: 'jpg',
        totalInputBytes: 500000,
        totalOutputBytes: 200000,
      },
      store,
    );
    expect(skipped).toBeNull();
    expect(await loadHistory(store)).toEqual([]);
  });

  it('deletes a single entry and clears all entries in one call', async () => {
    const store = createMemoryStore();
    const first = await recordHistory(
      {
        toolPath: '/en/pdf/merge',
        toolLabel: 'Merge PDF',
        fileCount: 2,
        sampleFileName: 'a.pdf',
        inputFormat: 'pdf',
        outputFormat: 'pdf',
        totalInputBytes: 1000,
        totalOutputBytes: 900,
      },
      store,
    );
    const second = await recordHistory(
      {
        toolPath: '/id/tools/watermark-id',
        toolLabel: 'Watermark KTP',
        fileCount: 1,
        sampleFileName: 'ktp.jpg',
        inputFormat: 'jpg',
        outputFormat: 'jpg',
        totalInputBytes: 2000,
        totalOutputBytes: 1500,
      },
      store,
    );

    const afterDelete = await deleteHistoryEntry(first!.id, store);
    expect(afterDelete.map((item) => item.id)).toEqual([second!.id]);

    const afterClear = await clearHistory(store);
    expect(afterClear).toEqual([]);
    expect(await loadHistory(store)).toEqual([]);
  });

  it('degrades gracefully when storage throws', async () => {
    const broken: KeyValueStore = {
      get: async () => {
        throw new Error('IndexedDB blocked');
      },
      set: async () => {
        throw new Error('IndexedDB blocked');
      },
      del: async () => {
        throw new Error('IndexedDB blocked');
      },
    };
    expect(await isHistoryEnabled(broken)).toBe(false);
    expect(await loadHistory(broken)).toEqual([]);
    expect(
      await recordHistory(
        {
          toolPath: '/en/tools/zip',
          toolLabel: 'ZIP',
          fileCount: 1,
          sampleFileName: 'a.txt',
          inputFormat: 'txt',
          outputFormat: 'zip',
          totalInputBytes: 10,
          totalOutputBytes: 20,
        },
        broken,
      ),
    ).toBeNull();
  });

  it('sanitizes unsafe toolPath values on write and load', async () => {
    const store = createMemoryStore();
    const entry = await recordHistory(
      {
        toolPath: '//evil.example/phish',
        toolLabel: 'Unsafe',
        fileCount: 1,
        sampleFileName: 'a.pdf',
        inputFormat: 'pdf',
        outputFormat: 'pdf',
        totalInputBytes: 10,
        totalOutputBytes: 10,
      },
      store,
    );
    expect(entry?.toolPath).toBe('/en');

    await store.set('convertkan:history:v1', [
      { ...entry, toolPath: 'javascript:alert(1)' },
    ]);
    const loaded = await loadHistory(store);
    expect(loaded[0]?.toolPath).toBe('/en');
  });
});
