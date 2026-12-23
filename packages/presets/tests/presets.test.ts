// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PRESETS, getPresetById, validateFileAgainstPreset } from '../src';

describe('presets catalog', () => {
  it('has unique ids, valid HTTPS sourceUrl, verifiedAt dates, and sane bounds', () => {
    const ids = new Set<string>();
    for (const preset of PRESETS) {
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);
      expect(preset.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(preset.sourceUrl.startsWith('https://')).toBe(true);
      if (preset.minBytes !== undefined && preset.maxBytes !== undefined) {
        expect(preset.minBytes).toBeLessThanOrEqual(preset.maxBytes);
      }
    }
  });

  it('validates files against SSCASN photo preset', () => {
    const preset = getPresetById('id-sscasn-photo');
    expect(preset).toBeDefined();
    expect(validateFileAgainstPreset({ format: 'jpg', bytes: 150000 }, preset!).valid).toBe(true);
    expect(validateFileAgainstPreset({ format: 'png', bytes: 300000 }, preset!).valid).toBe(false);
  });
});
