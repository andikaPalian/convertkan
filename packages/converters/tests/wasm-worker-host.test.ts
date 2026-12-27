// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import {
  addPageNumbersOffThread,
  cleanPdfMetadataOffThread,
  compressPdfGhostscriptOffThread,
  encodeAvifOffThread,
  encodeGifFramesOffThread,
  encodeMozJpegOffThread,
  mergePdfsOffThread,
  optimizePngOxiPngOffThread,
  organizePdfPagesOffThread,
  prewarmPdfJs,
  protectPdfOffThread,
  rotatePdfOffThread,
  runLocal,
  signPdfVisualOffThread,
  splitPdfOffThread,
  unlockPdfOffThread,
  watermarkPdfOffThread,
} from '../src/index';

async function createSamplePdf(pages = 2): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) {
    doc.addPage([200, 300]);
  }
  const bytes = await doc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], 'sample.pdf', { type: 'application/pdf' });
}

function makeAbortedSignal(): AbortSignal {
  const controller = new AbortController();
  controller.abort();
  return controller.signal;
}

describe('wasm-worker-host (Node fallback & abort handling)', () => {
  it('rejects immediately with AbortError when signal is pre-aborted', async () => {
    const signal = makeAbortedSignal();
    const pdf = await createSamplePdf(1);
    const rgba = { data: new Uint8ClampedArray(4 * 4 * 4), width: 4, height: 4 };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

    const calls: Array<Promise<unknown>> = [
      encodeMozJpegOffThread(rgba, 80, signal),
      optimizePngOxiPngOffThread(png, 2, signal),
      encodeAvifOffThread(rgba, 50, signal),
      compressPdfGhostscriptOffThread(pdf, { preset: 'ebook' }, undefined, signal),
      protectPdfOffThread(pdf, { userPassword: 'secret' }, signal),
      unlockPdfOffThread(pdf, 'secret', signal),
      mergePdfsOffThread([pdf], signal),
      organizePdfPagesOffThread(pdf, [{ pageIndex: 0, rotationDelta: 0 }], signal),
      rotatePdfOffThread(pdf, 90, signal),
      watermarkPdfOffThread(pdf, { text: 'TEST' }, signal),
      addPageNumbersOffThread(pdf, { position: 'bottom-center', format: 'n' }, signal),
      signPdfVisualOffThread(
        pdf,
        { signaturePngBytes: png, pageTarget: 'first', position: 'bottom-right' },
        signal,
      ),
      runLocal(async () => 'ok', signal),
    ];

    for (const p of calls) {
      await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    }
  });

  it('executes PDF byte operations cleanly in Node fallback', async () => {
    const pdfA = await createSamplePdf(2);
    const pdfB = await createSamplePdf(1);

    const merged = await mergePdfsOffThread([pdfA, pdfB]);
    expect(merged.type).toBe('application/pdf');
    const mergedDoc = await PDFDocument.load(await merged.arrayBuffer());
    expect(mergedDoc.getPageCount()).toBe(3);

    const split = await splitPdfOffThread(pdfA, 'each');
    expect(split).toHaveLength(2);

    const rotated = await rotatePdfOffThread(pdfB, 90);
    const rotatedDoc = await PDFDocument.load(await rotated.arrayBuffer());
    expect(rotatedDoc.getPage(0).getRotation().angle).toBe(90);

    const numbered = await addPageNumbersOffThread(pdfA, {
      position: 'bottom-center',
      format: 'n-of-total',
    });
    expect(numbered.size).toBeGreaterThan(0);

    const watermarked = await watermarkPdfOffThread(pdfB, {
      text: 'DRAFT',
      opacity: 0.3,
    });
    expect(watermarked.size).toBeGreaterThan(0);

    const organized = await organizePdfPagesOffThread(pdfA, [
      { pageIndex: 1, rotationDelta: 90 },
      { pageIndex: 0, rotationDelta: 0 },
    ]);
    const organizedDoc = await PDFDocument.load(await organized.arrayBuffer());
    expect(organizedDoc.getPageCount()).toBe(2);
    expect(organizedDoc.getPage(0).getRotation().angle).toBe(90);
    expect(organizedDoc.getPage(1).getRotation().angle).toBe(0);
  });

  it('treats prewarmPdfJs as a safe no-op in Node', async () => {
    await expect(prewarmPdfJs()).resolves.toBeUndefined();
  });

  it('encodes GIF frames cleanly in Node fallback', async () => {
    const frame = new Uint8ClampedArray(2 * 2 * 4);
    for (let i = 0; i < frame.length; i += 4) {
      frame[i] = 255;
      frame[i + 1] = 216;
      frame[i + 2] = 77;
      frame[i + 3] = 255;
    }
    const progressValues: number[] = [];
    const blob = await encodeGifFramesOffThread(
      [frame, frame],
      2,
      2,
      250,
      0,
      (p) => progressValues.push(p),
    );
    expect(blob.type).toBe('image/gif');
    expect(blob.size).toBeGreaterThan(0);
    expect(progressValues).toEqual([50, 100]);
  });

  it('cleans PDF metadata and reports removed fields via cleanPdfMetadataOffThread', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    doc.setTitle('Secret Report');
    doc.setAuthor('Andika');
    doc.setCreator('TestApp');
    const xmpStream = doc.context.flateStream('<x:xmpmeta></x:xmpmeta>');
    doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));
    const bytes = await doc.save();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const file = new File([copy.buffer], 'meta.pdf', { type: 'application/pdf' });

    const res = await cleanPdfMetadataOffThread(file);
    expect(res.hadXmp).toBe(true);
    expect(res.removedFields).toContain('Title');
    expect(res.removedFields).toContain('Author');
    expect(res.removedFields).toContain('XMP Metadata');
    expect(res.pages).toBe(1);

    const cleaned = await PDFDocument.load(await res.blob.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(cleaned.getTitle() ?? '').toBe('');
    expect(cleaned.getAuthor() ?? '').toBe('');
    expect(cleaned.catalog.has(PDFName.of('Metadata'))).toBe(false);
  });
});
