// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { clampTrimRange } from '../app/components/MediaControls';

describe('clampTrimRange', () => {
  it('clamps start below end with minimum 0.1s gap', () => {
    expect(clampTrimRange(9.99, 10, 10, 'start')).toEqual({ start: 9.9, end: 10 });
    expect(clampTrimRange(8, 7, 10, 'start')).toEqual({ start: 8, end: 8.1 });
    expect(clampTrimRange(-3, 5, 10, 'start')).toEqual({ start: 0, end: 5 });
  });

  it('clamps end within duration and pulls start back if needed', () => {
    expect(clampTrimRange(5, 15, 10, 'end')).toEqual({ start: 5, end: 10 });
    expect(clampTrimRange(5, 3, 10, 'end')).toEqual({ start: 2.9, end: 3 });
    expect(clampTrimRange(0.2, 0, 10, 'end')).toEqual({ start: 0, end: 0.1 });
  });
});
