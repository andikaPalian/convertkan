// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { wrap, type Remote } from 'comlink';
import type { LocalJobs } from './local.worker';

export interface ManagedWorker<T> {
  api: Remote<T>;
  terminate: () => void;
}

export function createManagedWorker<T>(workerFactory: () => Worker): ManagedWorker<T> {
  const worker = workerFactory();
  const api = wrap<T>(worker);
  return {
    api,
    terminate: () => {
      worker.terminate();
    },
  };
}

export async function runLocal<T>(
  run: (api: Remote<LocalJobs>) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    throw new DOMException('Canceled', 'AbortError');
  }
  const worker = new Worker(new URL('./local.worker.ts', import.meta.url), { type: 'module' });
  const managed = createManagedWorker<LocalJobs>(() => worker);
  let onAbort: (() => void) | undefined;
  try {
    const failure = new Promise<never>((_, reject) => {
      worker.onerror = () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          reject(
            new Error(
              'This tool’s local engine is not cached for offline use yet. Connect to the internet briefly once, then try again.',
            ),
          );
          return;
        }
        reject(new Error('Local worker unavailable. Reload and try again.'));
      };
    });
    const races: Array<Promise<T>> = [run(managed.api), failure];
    if (signal) {
      races.push(
        new Promise<never>((_, reject) => {
          onAbort = () => {
            managed.terminate();
            reject(new DOMException('Canceled', 'AbortError'));
          };
          signal.addEventListener('abort', onAbort, { once: true });
        }),
      );
    }
    return await Promise.race(races);
  } finally {
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    managed.terminate();
  }
}
