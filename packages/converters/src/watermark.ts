// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export type WatermarkPattern = 'tiled' | 'diagonal';
export type WatermarkColor = 'slate' | 'red' | 'black' | 'white';

export interface WatermarkOptions {
  text?: string;
  subtext?: string;
  opacity?: number;
  pattern?: WatermarkPattern;
  color?: WatermarkColor;
  angle?: number;
  stripMetadata?: boolean;
}

export const WATERMARK_RGB: Record<WatermarkColor, readonly [number, number, number]> = {
  slate: [0.35, 0.38, 0.42],
  red: [0.78, 0.14, 0.14],
  black: [0.08, 0.08, 0.08],
  white: [0.98, 0.98, 0.98],
};

export function clampWatermarkOpacity(value?: number, fallback = 0.28): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(0.9, Math.max(0.05, num));
}

export function sanitizePdfWatermarkText(value?: string): string {
  if (!value) return '';
  const mapped = value
    .replaceAll('\u00B7', '-')
    .replaceAll('\u2013', '-')
    .replaceAll('\u2014', '-')
    .replaceAll('\u2026', '...')
    .replaceAll('\u2018', "'")
    .replaceAll('\u2019', "'")
    .replaceAll('\u201C', '"')
    .replaceAll('\u201D', '"');

  let out = '';
  for (const ch of mapped) {
    const code = ch.codePointAt(0) ?? 0;
    const isWinAnsiSafe = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    out += isWinAnsiSafe ? ch : ' ';
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function watermarkCssColor(color: WatermarkColor = 'slate', opacity = 0.28): string {
  const [r, g, b] = WATERMARK_RGB[color] ?? WATERMARK_RGB.slate;
  const alpha = clampWatermarkOpacity(opacity);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}
