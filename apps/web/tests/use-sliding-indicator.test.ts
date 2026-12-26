// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { computeCenteredScrollLeft } from '../app/lib/use-sliding-indicator';

describe('computeCenteredScrollLeft', () => {
  it('returns 0 when the tab strip does not overflow horizontally', () => {
    expect(
      computeCenteredScrollLeft({
        offsetLeft: 120,
        itemWidth: 80,
        scrollerClientWidth: 400,
        scrollerScrollWidth: 380,
      }),
    ).toBe(0);
  });

  it('centers a middle tab within a scrollable strip', () => {
    expect(
      computeCenteredScrollLeft({
        offsetLeft: 200,
        itemWidth: 80,
        scrollerClientWidth: 300,
        scrollerScrollWidth: 600,
      }),
    ).toBe(90);
  });

  it('clamps to 0 for the first tab', () => {
    expect(
      computeCenteredScrollLeft({
        offsetLeft: 12,
        itemWidth: 60,
        scrollerClientWidth: 300,
        scrollerScrollWidth: 600,
      }),
    ).toBe(0);
  });

  it('clamps to maxScroll for the last tab', () => {
    expect(
      computeCenteredScrollLeft({
        offsetLeft: 530,
        itemWidth: 70,
        scrollerClientWidth: 300,
        scrollerScrollWidth: 600,
      }),
    ).toBe(300);
  });
});
