// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SHARE_FILES,
  MAX_SHARE_TOTAL_BYTES,
  canShareFiles,
  isDataSaverOrSlowConnection,
  shareFilesOrFallback,
  toShareableFiles,
} from '../app/lib/mobile-capabilities';

const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
const originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection');

function restoreNavigatorShare() {
  if (originalShare) {
    Object.defineProperty(navigator, 'share', originalShare);
  } else {
    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'share');
  }
  if (originalCanShare) {
    Object.defineProperty(navigator, 'canShare', originalCanShare);
  } else {
    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'canShare');
  }
  if (originalConnection) {
    Object.defineProperty(navigator, 'connection', originalConnection);
  } else {
    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'connection');
  }
}

afterEach(() => {
  restoreNavigatorShare();
  vi.restoreAllMocks();
});

describe('mobile-capabilities Web Share helpers', () => {
  it('enforces non-empty, max 10 files, and 50 MiB total size caps', () => {
    expect(toShareableFiles([])).toBeNull();

    const tooMany = Array.from({ length: MAX_SHARE_FILES + 1 }, (_, i) => ({
      name: `file-${i}.png`,
      blob: new Blob(['x'], { type: 'image/png' }),
    }));
    expect(toShareableFiles(tooMany)).toBeNull();

    const oversized = [
      {
        name: 'big.mp4',
        blob: new Blob([new Uint8Array(MAX_SHARE_TOTAL_BYTES + 1)], { type: 'video/mp4' }),
      },
    ];
    expect(toShareableFiles(oversized)).toBeNull();

    const valid = toShareableFiles([
      { name: 'photo.jpg', blob: new Blob(['abc'], { type: 'image/jpeg' }) },
    ]);
    expect(valid).toHaveLength(1);
    expect(valid?.[0]?.name).toBe('photo.jpg');
    expect(valid?.[0]?.type).toBe('image/jpeg');
  });

  it('checks navigator.share and navigator.canShare safely', () => {
    const items = [{ name: 'doc.pdf', blob: new Blob(['%PDF'], { type: 'application/pdf' }) }];

    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'share');
    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'canShare');
    expect(canShareFiles(items)).toBe(false);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });
    expect(canShareFiles(items)).toBe(true);

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockImplementation(() => {
        throw new Error('unsupported');
      }),
    });
    expect(canShareFiles(items)).toBe(false);
  });

  it('shares File[], ignores AbortError, and falls back on NotAllowedError', async () => {
    const items = [{ name: 'out.png', blob: new Blob(['png'], { type: 'image/png' }) }];
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const fallback = vi.fn();

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: shareMock,
    });

    await shareFilesOrFallback(items, 'Image Converter', fallback);
    expect(shareMock).toHaveBeenCalledTimes(1);
    const arg = shareMock.mock.calls[0]?.[0] as { files: File[]; title: string };
    expect(arg.title).toBe('Image Converter');
    expect(arg.files[0]).toBeInstanceOf(File);
    expect(arg.files[0]?.name).toBe('out.png');
    expect(fallback).not.toHaveBeenCalled();

    const abortErr = new Error('User cancelled');
    abortErr.name = 'AbortError';
    shareMock.mockRejectedValueOnce(abortErr);
    await shareFilesOrFallback(items, 'Image Converter', fallback);
    expect(fallback).not.toHaveBeenCalled();

    const deniedErr = new Error('Not allowed');
    deniedErr.name = 'NotAllowedError';
    shareMock.mockRejectedValueOnce(deniedErr);
    await shareFilesOrFallback(items, 'Image Converter', fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('detects Save-Data or slow connections safely', () => {
    Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'connection');
    expect(isDataSaverOrSlowConnection()).toBe(false);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true, effectiveType: '4g' },
    });
    expect(isDataSaverOrSlowConnection()).toBe(true);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '3g' },
    });
    expect(isDataSaverOrSlowConnection()).toBe(true);

    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '4g' },
    });
    expect(isDataSaverOrSlowConnection()).toBe(false);
  });
});
