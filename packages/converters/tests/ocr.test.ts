// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  OCR_MODELS,
  buildSearchablePdf,
  estimateOcrModelBytes,
  parseOcrLangCodes,
  resolveOcrModelUrl,
  verifyOcrModelIntegrity,
} from '../src';

describe('OCR helpers & Searchable PDF text layer', () => {
  it('parses language combinations and resolves pinned jsDelivr model URLs', () => {
    expect(parseOcrLangCodes('eng')).toEqual(['eng']);
    expect(parseOcrLangCodes('ind')).toEqual(['ind']);
    expect(parseOcrLangCodes('eng+ind')).toEqual(['eng', 'ind']);

    expect(resolveOcrModelUrl('eng')).toBe(
      'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz',
    );
    expect(resolveOcrModelUrl('ind', 'https://assets.convertkan.com/ocr/tessdata')).toBe(
      'https://assets.convertkan.com/ocr/tessdata/ind.traineddata.gz',
    );
    expect(estimateOcrModelBytes('eng+ind')).toBe(OCR_MODELS.eng.bytes + OCR_MODELS.ind.bytes);
  });

  it('verifies OCR model SHA-256 integrity and rejects tampered bytes', async () => {
    const sample = new TextEncoder().encode('convertkan-ocr-test');
    // Precomputed SHA-256 of "convertkan-ocr-test"
    const { sha256Hex } = await import('../src/media-ffmpeg');
    const digest = await sha256Hex(sample);
    await expect(verifyOcrModelIntegrity(sample, digest)).resolves.toBeUndefined();
    await expect(
      verifyOcrModelIntegrity(new TextEncoder().encode('tampered'), digest),
    ).rejects.toThrow(/SHA-256/i);
  });

  it('builds a valid Searchable PDF with an extractable invisible text layer', async () => {
    const pngBytes = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==',
        'base64',
      ),
    );

    const pdfBlob = await buildSearchablePdf(
      [
        {
          imageBytes: pngBytes,
          imageMime: 'image/png',
          widthPx: 600,
          heightPx: 400,
          pageWidthPt: 600,
          pageHeightPt: 400,
          words: [
            { text: 'Convertkan', bbox: { x0: 40, y0: 40, x1: 220, y1: 80 } },
            { text: 'Indonesia', bbox: { x0: 240, y0: 40, x1: 420, y1: 80 } },
          ],
        },
      ],
      { stripMetadata: true },
    );

    const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const reloaded = await PDFDocument.load(pdfBytes, { updateMetadata: false });
    expect(reloaded.getPageCount()).toBe(1);
    expect(reloaded.getTitle() ?? '').toBe('');

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: pdfBytes, verbosity: 0 }).promise;
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    expect(text).toContain('Convertkan');
    expect(text).toContain('Indonesia');
  });
});
