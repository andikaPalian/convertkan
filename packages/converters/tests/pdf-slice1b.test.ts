// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  addPageNumbersToPdf,
  createDefaultRegistry,
  compressPdfWithGhostscript,
  organizePdfPages,
  pdfHasDigitalSignature,
  scanPdfSignature,
  protectPdf,
  unlockPdf,
} from '../src';

const FIXTURES_DIR = resolve(__dirname, '../__fixtures__/pdf');
const QPDF_WASM_PATH = resolve(
  __dirname,
  '../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm',
);
const GS_WASM_PATH = resolve(
  __dirname,
  '../node_modules/@jspawn/ghostscript-wasm/gs.wasm',
);

function loadFixtureBlob(filename: string): Blob {
  const bytes = readFileSync(resolve(FIXTURES_DIR, filename));
  return new Blob([bytes], { type: 'application/pdf' });
}

describe('Slice 1B PDF fixtures & engines', () => {
  it('reorders, deletes, and rotates pages with organizePdfPages', async () => {
    const sample = loadFixtureBlob('sample-multi-page.pdf');
    const result = await organizePdfPages(sample, [
      { pageIndex: 2, rotationDelta: 90 },
      { pageIndex: 0, rotationDelta: 0 },
    ]);
    const doc = await PDFDocument.load(await result.arrayBuffer());
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPages()[0]!.getRotation().angle).toBe(90);
    expect(doc.getPages()[1]!.getRotation().angle).toBe(0);
  });

  it('adds page numbers cleanly without losing pages', async () => {
    const sample = loadFixtureBlob('sample-multi-page.pdf');
    const numbered = await addPageNumbersToPdf(sample, {
      position: 'bottom-center',
      format: 'n-of-total',
      startAt: 1,
    });
    const doc = await PDFDocument.load(await numbered.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
  });

  it('detects signed marker fixture and rejects corrupt PDF', async () => {
    const signedBytes = readFileSync(resolve(FIXTURES_DIR, 'sample-signed-marker.pdf'));
    expect(pdfHasDigitalSignature(new Uint8Array(signedBytes))).toBe(true);

    const corrupt = loadFixtureBlob('sample-corrupt.pdf');
    await expect(organizePdfPages(corrupt, [{ pageIndex: 0 }])).rejects.toThrow();
  });

  it('encrypts and decrypts PDFs with AES-256 via qpdf-wasm', async () => {
    const sample = loadFixtureBlob('sample-multi-page.pdf');
    const encrypted = await protectPdf(sample, {
      userPassword: 'test123',
      wasmUrl: QPDF_WASM_PATH,
    });

    // Encrypted PDF must fail to load without a password.
    await expect(PDFDocument.load(await encrypted.arrayBuffer())).rejects.toThrow();

    // Wrong password must fail.
    await expect(
      unlockPdf(encrypted, 'wrong-password', { wasmUrl: QPDF_WASM_PATH }),
    ).rejects.toThrow(/password/i);

    // Correct password restores the 3-page document.
    const unlocked = await unlockPdf(encrypted, 'test123', { wasmUrl: QPDF_WASM_PATH });
    const doc = await PDFDocument.load(await unlocked.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
  });

  it('detects separated signature markers across chunks without carrying state between files', async () => {
    const signed = new Blob(['/ByteRange', new Uint8Array(524275), '/SubFilter /ETSI.CAdES']);
    expect(await scanPdfSignature(signed)).toBe(true);
    expect(await scanPdfSignature(new Blob(['/SubFilter']))).toBe(false);
  });

  it('runs the Ghostscript registry adapter with a PDF fixture', async () => {
    const converter = await createDefaultRegistry().load('pdf.compress.ghostscript');
    const file = new File([loadFixtureBlob('sample-multi-page.pdf')], 'sample.pdf');
    const progress: number[] = [];
    const [output] = await converter.run([file], {
      wasmBinary: readFileSync(GS_WASM_PATH),
    }, (value) => progress.push(value));
    expect((await PDFDocument.load(await output!.arrayBuffer())).getPageCount()).toBe(3);
    expect(progress.at(-1)).toBe(100);
  });

  it('compresses PDFs cleanly using Ghostscript WASM', async () => {
    const sample = loadFixtureBlob('sample-multi-page.pdf');
    const wasmBinary = readFileSync(GS_WASM_PATH);
    const result = await compressPdfWithGhostscript(sample, {
      preset: 'ebook',
      wasmBinary,
    });
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    const header = new TextDecoder('ascii').decode(bytes.subarray(0, 5));
    expect(header).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
  });
});
