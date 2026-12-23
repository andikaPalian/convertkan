// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export type PresetCategory =
  | 'government-portal'
  | 'messaging'
  | 'social'
  | 'passport'
  | 'marketplace';

export interface LocalizedText {
  en: string;
  id: string;
}

export interface Preset {
  id: string;
  category: PresetCategory;
  country?: string;
  label: LocalizedText;
  description: LocalizedText;
  outputFormat: 'jpg' | 'png' | 'webp' | 'pdf' | 'mp4';
  minBytes?: number;
  maxBytes?: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
  stripMetadata?: boolean;
  verifiedAt: string;
  sourceUrl: string;
}

export interface PresetFileMeta {
  format: string;
  bytes: number;
  width?: number;
  height?: number;
}

export interface PresetValidationResult {
  valid: boolean;
  issues: string[];
}
