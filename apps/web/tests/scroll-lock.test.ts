// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lockBodyScroll } from '../app/lib/scroll-lock';

describe('lockBodyScroll (reference-counted)', () => {
  const originalDocument = globalThis.document;
  let fakeStyle: { overflow: string };

  beforeEach(() => {
    fakeStyle = { overflow: 'auto' };
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { body: { style: fakeStyle } },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: originalDocument,
    });
  });

  it('keeps overflow hidden until all overlapping locks release, even out of order', () => {
    const unlockA = lockBodyScroll();
    expect(fakeStyle.overflow).toBe('hidden');

    const unlockB = lockBodyScroll();
    expect(fakeStyle.overflow).toBe('hidden');

    unlockA();
    expect(fakeStyle.overflow).toBe('hidden');

    // Calling an already-released unlock must be idempotent.
    unlockA();
    expect(fakeStyle.overflow).toBe('hidden');

    unlockB();
    expect(fakeStyle.overflow).toBe('auto');
  });
});
