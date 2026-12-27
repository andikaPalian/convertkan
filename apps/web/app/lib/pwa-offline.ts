// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useState } from 'react';

export const OCR_CACHE_NAME = 'convertkan-ocr-v1';
export const FFMPEG_CACHE_NAME = 'convertkan-wasm-v1';
export const SW_UPDATE_EVENT = 'ck-sw-update';

export interface LocalCacheSummary {
  supported: boolean;
  appShellCount: number;
  appShellBytes: number;
  ocrCount: number;
  ocrBytes: number;
  ffmpegCount: number;
  ffmpegBytes: number;
  totalCount: number;
  totalBytes: number;
}

const EMPTY_SUMMARY: LocalCacheSummary = {
  supported: false,
  appShellCount: 0,
  appShellBytes: 0,
  ocrCount: 0,
  ocrBytes: 0,
  ffmpegCount: 0,
  ffmpegBytes: 0,
  totalCount: 0,
  totalBytes: 0,
};

export function useOnlineStatus(): boolean {
  // Always start true so SSR/prerender HTML matches initial client hydration.
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  return online;
}

export function notifySwUpdateAvailable(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SW_UPDATE_EVENT));
}

export function useSwUpdate(): {
  updateReady: boolean;
  applyUpdate: () => void;
  dismissUpdate: () => void;
} {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const onUpdate = () => setUpdateReady(true);
    window.addEventListener(SW_UPDATE_EVENT, onUpdate);
    return () => window.removeEventListener(SW_UPDATE_EVENT, onUpdate);
  }, []);

  const applyUpdate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      window.location.reload();
      return;
    }
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg?.waiting) {
          reloadOnce();
          return;
        }
        navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
        reg.waiting.postMessage({ type: 'skip-waiting' });
        window.setTimeout(reloadOnce, 600);
      })
      .catch(reloadOnce);
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateReady(false);
  }, []);

  return { updateReady, applyUpdate, dismissUpdate };
}

async function measureResponseBytes(response: Response): Promise<number> {
  const rawLength = response.headers.get('content-length');
  if (rawLength) {
    const parsed = Number(rawLength);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  try {
    const blob = await response.clone().blob();
    return blob.size;
  } catch {
    return 0;
  }
}

export async function inspectLocalCaches(
  cacheStorage?: CacheStorage,
): Promise<LocalCacheSummary> {
  const storage = cacheStorage ?? (typeof caches !== 'undefined' ? caches : undefined);
  if (!storage) return { ...EMPTY_SUMMARY };

  let appShellCount = 0;
  let appShellBytes = 0;
  let ocrCount = 0;
  let ocrBytes = 0;
  let ffmpegCount = 0;
  let ffmpegBytes = 0;

  try {
    const keys = (await storage.keys()).filter((key) => key.startsWith('convertkan-'));
    for (const key of keys) {
      const cache = await storage.open(key);
      const requests = await cache.keys();
      let bucketBytes = 0;
      for (const req of requests) {
        const res = await cache.match(req);
        if (res) {
          bucketBytes += await measureResponseBytes(res);
        }
      }
      if (key === OCR_CACHE_NAME) {
        ocrCount += requests.length;
        ocrBytes += bucketBytes;
      } else if (key === FFMPEG_CACHE_NAME) {
        ffmpegCount += requests.length;
        ffmpegBytes += bucketBytes;
      } else {
        appShellCount += requests.length;
        appShellBytes += bucketBytes;
      }
    }
  } catch {
    return { ...EMPTY_SUMMARY };
  }

  return {
    supported: true,
    appShellCount,
    appShellBytes,
    ocrCount,
    ocrBytes,
    ffmpegCount,
    ffmpegBytes,
    totalCount: appShellCount + ocrCount + ffmpegCount,
    totalBytes: appShellBytes + ocrBytes + ffmpegBytes,
  };
}

export async function clearLocalCaches(
  scope: 'models' | 'all',
  cacheStorage?: CacheStorage,
): Promise<number> {
  const storage = cacheStorage ?? (typeof caches !== 'undefined' ? caches : undefined);
  if (!storage) return 0;

  const keys = await storage.keys();
  const targets = keys.filter((key) => {
    if (scope === 'models') {
      return key === OCR_CACHE_NAME || key === FFMPEG_CACHE_NAME;
    }
    return key.startsWith('convertkan-');
  });

  let deleted = 0;
  for (const key of targets) {
    if (await storage.delete(key)) deleted += 1;
  }
  return deleted;
}
