// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { wrap, type Remote } from 'comlink';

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
