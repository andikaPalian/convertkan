// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { Converter, ConverterRegistration, FormatId } from './types';

export class ConverterRegistry {
  private readonly registrations = new Map<string, ConverterRegistration>();
  private readonly loaded = new Map<string, Promise<Converter>>();

  register(entry: ConverterRegistration): void {
    this.registrations.set(entry.id, entry);
  }

  getAll(): ConverterRegistration[] {
    return Array.from(this.registrations.values());
  }

  get(id: string): ConverterRegistration | undefined {
    return this.registrations.get(id);
  }

  findByInput(from: FormatId): ConverterRegistration[] {
    return this.getAll().filter((entry) => entry.from.includes(from));
  }

  async load(id: string): Promise<Converter> {
    const entry = this.registrations.get(id);
    if (!entry) {
      throw new Error(`Converter "${id}" is not registered.`);
    }
    let promise = this.loaded.get(id);
    if (!promise) {
      promise = entry.factory().then(async (converter) => {
        await converter.load();
        return converter;
      });
      this.loaded.set(id, promise);
    }
    return promise;
  }
}
