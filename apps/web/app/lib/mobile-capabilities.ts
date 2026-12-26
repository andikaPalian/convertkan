// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect } from 'react';

export interface ShareableOutput {
  name: string;
  blob: Blob;
}

export const MAX_SHARE_FILES = 10;
export const MAX_SHARE_TOTAL_BYTES = 50 * 1024 * 1024;

export function toShareableFiles(items: readonly ShareableOutput[]): File[] | null {
  if (items.length === 0 || items.length > MAX_SHARE_FILES || typeof File === 'undefined') {
    return null;
  }
  let totalBytes = 0;
  for (const item of items) {
    totalBytes += item.blob.size;
    if (totalBytes > MAX_SHARE_TOTAL_BYTES) {
      return null;
    }
  }
  return items.map(
    (item) =>
      new File([item.blob], item.name, {
        type: item.blob.type || 'application/octet-stream',
      }),
  );
}

export function canShareFiles(items: readonly ShareableOutput[]): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false;
  }
  const files = toShareableFiles(items);
  if (!files) return false;
  try {
    return Boolean(navigator.canShare({ files }));
  } catch {
    return false;
  }
}

export async function shareFilesOrFallback(
  items: readonly ShareableOutput[],
  title: string,
  fallback: () => void,
): Promise<void> {
  const files = toShareableFiles(items);
  if (
    !files ||
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function'
  ) {
    fallback();
    return;
  }
  try {
    await navigator.share({ files, title });
  } catch (err) {
    if ((err as { name?: string } | null)?.name === 'AbortError') {
      return;
    }
    fallback();
  }
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (
      !active ||
      typeof navigator === 'undefined' ||
      typeof document === 'undefined' ||
      !('wakeLock' in navigator)
    ) {
      return;
    }

    let released = false;
    let sentinel: WakeLockSentinel | null = null;

    const acquire = async () => {
      if (released || document.visibilityState !== 'visible') return;
      try {
        if (sentinel) {
          const prev = sentinel;
          sentinel = null;
          void prev.release().catch(() => {});
        }
        const lock = await navigator.wakeLock.request('screen');
        if (released) {
          void lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
        lock.addEventListener?.('release', () => {
          if (sentinel === lock) sentinel = null;
        });
      } catch {
        // Ignore rejections caused by battery saver mode or browser policy.
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void sentinel?.release().catch(() => {});
    };
  }, [active]);
}

export function isDataSaverOrSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (!conn) return false;
  return (
    Boolean(conn.saveData) ||
    conn.effectiveType === '2g' ||
    conn.effectiveType === 'slow-2g' ||
    conn.effectiveType === '3g'
  );
}
