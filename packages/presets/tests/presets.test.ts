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

  it('includes Batch 5B social, messaging, and marketplace presets', () => {
    const expectedIds = [
      'tiktok-vertical-video',
      'linkedin-post-image',
      'whatsapp-video-16mb',
      'telegram-photo',
      'tokopedia-product-photo',
      'etsy-listing-photo',
    ];
    for (const id of expectedIds) {
      expect(getPresetById(id), `missing preset ${id}`).toBeDefined();
    }
    const tiktok = getPresetById('tiktok-vertical-video')!;
    expect(validateFileAgainstPreset({ format: 'mp4', bytes: 20_000_000, width: 1080, height: 1920 }, tiktok).valid).toBe(true);
    const etsy = getPresetById('etsy-listing-photo')!;
    expect(validateFileAgainstPreset({ format: 'jpg', bytes: 500_000, width: 2000, height: 2000 }, etsy).valid).toBe(true);
    expect(validateFileAgainstPreset({ format: 'jpg', bytes: 2_000_000, width: 2000, height: 2000 }, etsy).valid).toBe(false);
  });
});
