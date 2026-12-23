// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  createZipBlob,
  csvToJson,
  extractZipBlob,
  imagesToPdf,
  jsonToCsv,
  mergePdfs,
  parsePageRange,
  pdfHasDigitalSignature,
  rotatePdf,
  splitPdf,
  srtToVtt,
  vttToSrt,
  watermarkPdf,
} from '../src';

async function makePdfBlob(pageCount: number, name = 'doc.pdf'): Promise<Blob & { name: string }> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([300, 400]);
  }
  doc.setAuthor('Secret Author');
  const bytes = await doc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' }) as Blob & { name: string };
  Object.defineProperty(blob, 'name', { value: name });
  return blob;
}

// 1x1 PNG (valid minimal PNG)
const TINY_PNG_BYTES = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

describe('PDF engine', () => {
  it('parses page ranges and rejects invalid tokens', () => {
    expect(parsePageRange('1-3, 5', 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange('all', 3)).toEqual([0, 1, 2]);
    expect(() => parsePageRange('4-2', 5)).toThrow();
    expect(() => parsePageRange('9', 5)).toThrow();
  });

  it('merges, splits, rotates, and watermarks/strips metadata', async () => {
    const a = await makePdfBlob(2, 'a.pdf');
    const b = await makePdfBlob(1, 'b.pdf');

    const merged = await mergePdfs([a, b]);
    const mergedDoc = await PDFDocument.load(await merged.arrayBuffer());
    expect(mergedDoc.getPageCount()).toBe(3);

    const rangeParts = await splitPdf(merged, 'range', '1, 3');
    expect(rangeParts).toHaveLength(1);
    const rangeDoc = await PDFDocument.load(await rangeParts[0]!.blob.arrayBuffer());
    expect(rangeDoc.getPageCount()).toBe(2);

    const eachParts = await splitPdf(merged, 'each');
    expect(eachParts).toHaveLength(3);

    const rotated = await rotatePdf(merged, 90);
    const rotatedDoc = await PDFDocument.load(await rotated.arrayBuffer());
    expect(rotatedDoc.getPages()[0]!.getRotation().angle).toBe(90);

    const wm = await watermarkPdf(a, { text: 'COPY ONLY', stripMetadata: true });
    const wmDoc = await PDFDocument.load(await wm.arrayBuffer());
    expect(wmDoc.getAuthor() ?? '').toBe('');
  });

  it('converts PNG images to PDF', async () => {
    const file = new File([TINY_PNG_BYTES], 'tiny.png', { type: 'image/png' });
    const pdf = await imagesToPdf([file]);
    const doc = await PDFDocument.load(await pdf.arrayBuffer());
    expect(doc.getPageCount()).toBe(1);
  });

  it('detects digital signature / e-Meterai markers', () => {
    const unsigned = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj');
    const signed = new TextEncoder().encode(
      '%PDF-1.7\n/ByteRange [0 10 20 30] /SubFilter /adbe.pkcs7.detached',
    );
    expect(pdfHasDigitalSignature(unsigned)).toBe(false);
    expect(pdfHasDigitalSignature(signed)).toBe(true);
  });
});

describe('ZIP extract & zip-bomb guard', () => {
  it('extracts normal ZIP archives safely', async () => {
    const zip = await createZipBlob([
      { name: 'hello.txt', bytes: new TextEncoder().encode('world') },
    ]);
    const entries = await extractZipBlob(zip);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.name).toBe('hello.txt');
    expect(await entries[0]!.blob.text()).toBe('world');
  });

  it('rejects zip archives exceeding ratio or size limits', async () => {
    // Highly compressible zero bytes create a high compression ratio
    const payload = new Uint8Array(256 * 1024);
    const zip = await createZipBlob([{ name: 'zeros.bin', bytes: payload }]);
    await expect(extractZipBlob(zip, { maxRatio: 10 })).rejects.toThrow(/ratio/i);
    await expect(extractZipBlob(zip, { maxTotalBytes: 1024 })).rejects.toThrow(/limit/i);
  });
});

describe('Data & Subtitle converters', () => {
  it('round-trips JSON <-> CSV including quotes and commas', () => {
    const input = JSON.stringify([
      { name: 'Alice, Jr.', note: 'He said "hi"' },
      { name: 'Bob', note: 'Plain' },
    ]);
    const csv = jsonToCsv(input);
    expect(csv).toContain('"Alice, Jr."');
    const back = JSON.parse(csvToJson(csv));
    expect(back).toEqual([
      { name: 'Alice, Jr.', note: 'He said "hi"' },
      { name: 'Bob', note: 'Plain' },
    ]);
  });

  it('converts SRT <-> VTT timestamps', () => {
    const srt = '1\n00:00:01,500 --> 00:00:03,000\nHello';
    const vtt = srtToVtt(srt);
    expect(vtt).toContain('WEBVTT');
    expect(vtt).toContain('00:00:01.500 --> 00:00:03.000');

    const back = vttToSrt(vtt);
    expect(back).toContain('00:00:01,500 --> 00:00:03,000');
  });
});
