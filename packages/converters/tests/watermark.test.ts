// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  clampWatermarkOpacity,
  sanitizePdfWatermarkText,
  watermarkPdf,
} from '../src/index';

async function makeSamplePdf(): Promise<Blob> {
  const doc = await PDFDocument.create();
  doc.setTitle('Sensitive KTP Scan');
  doc.setAuthor('Andika');
  doc.addPage([595, 842]);
  const bytes = await doc.save();
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/pdf',
  });
}

describe('watermark helpers & PDF identity watermark', () => {
  it('sanitizes unsupported Unicode glyphs and emojis for WinAnsi PDF fonts', () => {
    expect(sanitizePdfWatermarkText('  HANYA · VERIFIKASI 🔒 — 2026…  ')).toBe(
      'HANYA - VERIFIKASI - 2026...',
    );
    expect(sanitizePdfWatermarkText('Café 24 Des 2026')).toBe('Café 24 Des 2026');
    expect(sanitizePdfWatermarkText('')).toBe('');
  });

  it('clamps watermark opacity to safe bounds', () => {
    expect(clampWatermarkOpacity(0.01)).toBe(0.05);
    expect(clampWatermarkOpacity(0.99)).toBe(0.9);
    expect(clampWatermarkOpacity(0.35)).toBe(0.35);
    expect(clampWatermarkOpacity(undefined, 0.32)).toBe(0.32);
  });

  it('applies tiled watermark with subtext, red color, and strips metadata without throwing on emoji', async () => {
    const pdf = await makeSamplePdf();
    const out = await watermarkPdf(pdf, {
      text: 'HANYA UNTUK VERIFIKASI BANK 🔒',
      subtext: '24 Des 2026',
      pattern: 'tiled',
      color: 'red',
      opacity: 0.35,
      stripMetadata: true,
    });

    expect(out.size).toBeGreaterThan(pdf.size);
    const reloaded = await PDFDocument.load(await out.arrayBuffer(), { updateMetadata: false });
    expect(reloaded.getPageCount()).toBe(1);
    expect(reloaded.getTitle() ?? '').toBe('');
    expect(reloaded.getAuthor() ?? '').toBe('');
  });

  it('applies single diagonal watermark with subtext', async () => {
    const pdf = await makeSamplePdf();
    const out = await watermarkPdf(pdf, {
      text: 'FOR VERIFICATION ONLY',
      subtext: '24 Dec 2026',
      pattern: 'diagonal',
      color: 'slate',
      opacity: 0.25,
    });

    expect(out.size).toBeGreaterThan(pdf.size);
    const reloaded = await PDFDocument.load(await out.arrayBuffer());
    expect(reloaded.getPageCount()).toBe(1);
  });
});
