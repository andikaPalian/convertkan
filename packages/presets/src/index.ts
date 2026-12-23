// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import idSscasn from './data/id-sscasn.json' with { type: 'json' };
import messaging from './data/messaging.json' with { type: 'json' };
import social from './data/social.json' with { type: 'json' };
import passport from './data/passport.json' with { type: 'json' };
import marketplace from './data/marketplace.json' with { type: 'json' };
import type {
  Preset,
  PresetCategory,
  PresetFileMeta,
  PresetValidationResult,
} from './types';

export * from './types';

export const PRESETS: Preset[] = [
  ...(idSscasn as Preset[]),
  ...(messaging as Preset[]),
  ...(social as Preset[]),
  ...(passport as Preset[]),
  ...(marketplace as Preset[]),
];

export function getPresetById(id: string): Preset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

export function getPresetsByCategory(category: PresetCategory): Preset[] {
  return PRESETS.filter((preset) => preset.category === category);
}

export function validateFileAgainstPreset(
  file: PresetFileMeta,
  preset: Preset,
): PresetValidationResult {
  const issues: string[] = [];

  if (file.format.toLowerCase() !== preset.outputFormat) {
    issues.push(`Format must be ${preset.outputFormat.toUpperCase()}.`);
  }
  if (preset.minBytes !== undefined && file.bytes < preset.minBytes) {
    issues.push(`File size is below minimum (${preset.minBytes} bytes).`);
  }
  if (preset.maxBytes !== undefined && file.bytes > preset.maxBytes) {
    issues.push(`File size exceeds maximum (${preset.maxBytes} bytes).`);
  }
  if (preset.width !== undefined && file.width !== undefined && file.width > preset.width) {
    issues.push(`Width exceeds ${preset.width}px.`);
  }
  if (preset.height !== undefined && file.height !== undefined && file.height > preset.height) {
    issues.push(`Height exceeds ${preset.height}px.`);
  }

  return { valid: issues.length === 0, issues };
}
