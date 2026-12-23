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

export async function runLocal<T>(run: (api: Remote<LocalJobs>) => Promise<T>): Promise<T> {
  const worker = new Worker(new URL('./local.worker.ts', import.meta.url), { type: 'module' });
  const managed = createManagedWorker<LocalJobs>(() => worker);
  try {
    const failure = new Promise<never>((_, reject) => {
      worker.onerror = () => reject(new Error('Local worker unavailable. Reload and try again.'));
    });
    return await Promise.race([run(managed.api), failure]);
  } finally {
    managed.terminate();
  }
}
