// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, degrees } from 'pdf-lib';
import { zipSync, unzipSync } from 'fflate';
import {
  buildFfmpegArgs,
  createZipBlob,
  csvToJson,
  extractZipBlob,
  jsonToYaml,
  watermarkPdf,
} from '../src';
import { isHeicBytes } from '../src/image-heic';
import {
  addPageNumbersToPdf,
  mapVisualToPdfCoords,
  stripJpegMetadata,
  stripPngMetadata,
} from '../src/pdf-engine';
import { sanitizeArchivePath } from '../src/safe-unzip';

describe('Batch 1 security hardening regressions', () => {
  it('sanitizes drive prefixes, traversal, control chars, and reserved characters in archive paths', () => {
    expect(sanitizeArchivePath('C:\\..\\evil\x00:name?.pdf')).toBe('evilname.pdf');
    expect(sanitizeArchivePath('/a/./b/../c/file*.txt')).toBe('a/b/c/file.txt');
  });

  it('forces application/octet-stream MIME type on extracted ZIP entries even for .pdf/.html names', async () => {
    const zip = await createZipBlob([
      { name: 'evil.pdf', bytes: new TextEncoder().encode('<script>alert(1)</script>') },
      { name: 'page.html', bytes: new TextEncoder().encode('<h1>hi</h1>') },
    ]);
    const entries = await extractZipBlob(zip);
    expect(entries).toHaveLength(2);
    for (const entry of entries) {
      expect(entry.blob.type).toBe('application/octet-stream');
    }
  });

  it('blocks a forged-header ZIP bomb where originalSize in headers is zeroed', async () => {
    const payload = new Uint8Array(256 * 1024);
    const zipped = zipSync({ 'bomb.bin': payload }, { level: 9 });
    // Overwrite local file header (PK\x03\x04) & central directory (PK\x01\x02) uncompressed size fields to 0.
    const view = new DataView(zipped.buffer, zipped.byteOffset, zipped.byteLength);
    for (let i = 0; i + 26 < zipped.byteLength; i += 1) {
      const sig = view.getUint32(i, true);
      if (sig === 0x04034b50) {
        view.setUint32(i + 22, 0, true);
      } else if (sig === 0x02014b50 && i + 28 < zipped.byteLength) {
        view.setUint32(i + 24, 0, true);
      }
    }
    const bombBlob = new Blob([zipped], { type: 'application/zip' });
    await expect(extractZipBlob(bombBlob, { maxTotalBytes: 32 * 1024 })).rejects.toThrow(/limit/i);
  });

  it('deduplicates colliding filenames when creating a ZIP archive', async () => {
    const blob = await createZipBlob([
      { name: 'dup.txt', bytes: new TextEncoder().encode('first') },
      { name: 'dup.txt', bytes: new TextEncoder().encode('second') },
    ]);
    const unzipped = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(Object.keys(unzipped).sort()).toEqual(['dup (2).txt', 'dup.txt']);
    expect(new TextDecoder().decode(unzipped['dup.txt'])).toBe('first');
    expect(new TextDecoder().decode(unzipped['dup (2).txt'])).toBe('second');
  });

  it('strips JPEG APP1 EXIF and COM metadata segments while keeping SOI/SOS/EOI', () => {
    const soi = [0xff, 0xd8];
    const app1 = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // Exif\0\0
    const com = [0xff, 0xfe, 0x00, 0x05, 0x61, 0x62, 0x63];
    const sosAndEoi = [0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9];
    const input = new Uint8Array([...soi, ...app1, ...com, ...sosAndEoi]);

    const stripped = stripJpegMetadata(input);
    expect(Array.from(stripped)).toEqual([...soi, ...sosAndEoi]);
  });

  it('strips PNG tEXt and eXIf chunks while preserving IHDR/IDAT/IEND', () => {
    const makeChunk = (type: string, data: number[]) => {
      const len = data.length;
      return [
        (len >>> 24) & 0xff,
        (len >>> 16) & 0xff,
        (len >>> 8) & 0xff,
        len & 0xff,
        ...Array.from(type).map((c) => c.charCodeAt(0)),
        ...data,
        0,
        0,
        0,
        0,
      ];
    };
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const ihdr = makeChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
    const text = makeChunk('tEXt', [0x41, 0x75, 0x74, 0x68, 0x00, 0x78]);
    const exif = makeChunk('eXIf', [1, 2, 3, 4]);
    const idat = makeChunk('IDAT', [0xaa]);
    const iend = makeChunk('IEND', []);

    const input = new Uint8Array([...sig, ...ihdr, ...text, ...exif, ...idat, ...iend]);
    const stripped = stripPngMetadata(input);
    expect(Array.from(stripped)).toEqual([...sig, ...ihdr, ...idat, ...iend]);
  });

  it('removes catalog XMP /Metadata stream when watermarkPdf strips metadata', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    doc.setAuthor('Secret Author');
    const xmpStream = doc.context.flateStream('<x:xmpmeta>Secret GPS</x:xmpmeta>');
    const xmpRef = doc.context.register(xmpStream);
    doc.catalog.set(PDFName.of('Metadata'), xmpRef);
    const pdfBytes = await doc.save();

    const pdfCopy = new Uint8Array(pdfBytes.byteLength);
    pdfCopy.set(pdfBytes);
    const out = await watermarkPdf(new Blob([pdfCopy.buffer], { type: 'application/pdf' }), {
      text: 'KTP ONLY',
      stripMetadata: true,
    });
    const reloaded = await PDFDocument.load(await out.arrayBuffer());
    expect(reloaded.getAuthor() ?? '').toBe('');
    expect(reloaded.catalog.has(PDFName.of('Metadata'))).toBe(false);
  });

  it('filters prototype pollution keys in csvToJson and limits nesting depth in data parser', () => {
    const csv = '__proto__,constructor,prototype,safe\npolluted,bad,bad,ok';
    const parsed = JSON.parse(csvToJson(csv)) as Array<Record<string, unknown>>;
    expect(parsed).toEqual([{ safe: 'ok' }]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    let deeplyNested = '1';
    for (let i = 0; i < 70; i += 1) {
      deeplyNested = `{"a":${deeplyNested}}`;
    }
    expect(() => jsonToYaml(deeplyNested)).toThrow(/nesting depth/i);
  });

  it('rejects NaN and non-finite trim ranges in buildFfmpegArgs', () => {
    expect(() =>
      buildFfmpegArgs('in.mp4', 'out.mp4', { outputFormat: 'mp4', end: Number.NaN }),
    ).toThrow();
    expect(() =>
      buildFfmpegArgs('in.mp4', 'out.mp4', { outputFormat: 'mp4', start: Number.POSITIVE_INFINITY }),
    ).toThrow();
  });

  it('does not treat mif1+avif files as HEIC and uses non-zero VP8 bitrate for WebM', () => {
    const mif1Avif = new Uint8Array([
      0, 0, 0, 0x18,
      0x66, 0x74, 0x79, 0x70,
      0x6d, 0x69, 0x66, 0x31,
      0, 0, 0, 0,
      0x61, 0x76, 0x69, 0x66,
      0x6d, 0x69, 0x66, 0x31,
    ]);
    expect(isHeicBytes(mif1Avif, { name: 'photo.bin' })).toBe(false);
    const webmArgs = buildFfmpegArgs('in.mp4', 'out.webm', { outputFormat: 'webm' });
    const bvIdx = webmArgs.indexOf('-b:v');
    expect(bvIdx).toBeGreaterThan(-1);
    expect(webmArgs[bvIdx + 1]).not.toBe('0');
  });

  it('maps visual coordinates correctly for rotated PDF pages', async () => {
    expect(mapVisualToPdfCoords(600, 800, 0, 10, 20, 0)).toEqual({
      x: 10,
      y: 20,
      rotate: 0,
      visW: 600,
      visH: 800,
    });
    expect(mapVisualToPdfCoords(600, 800, 90, 10, 20, 0)).toEqual({
      x: 580,
      y: 10,
      rotate: 90,
      visW: 800,
      visH: 600,
    });
    expect(mapVisualToPdfCoords(600, 800, 180, 10, 20, 0)).toEqual({
      x: 590,
      y: 780,
      rotate: 180,
      visW: 600,
      visH: 800,
    });
    expect(mapVisualToPdfCoords(600, 800, 270, 10, 20, 0)).toEqual({
      x: 20,
      y: 790,
      rotate: 270,
      visW: 800,
      visH: 600,
    });

    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 600]);
    page.setRotation(degrees(90));
    const bytes = await doc.save();
    const pdfCopy = new Uint8Array(bytes.byteLength);
    pdfCopy.set(bytes);
    const numbered = await addPageNumbersToPdf(
      new Blob([pdfCopy.buffer], { type: 'application/pdf' }),
      { position: 'bottom-right', format: 'n-of-total' },
    );
    expect(numbered.size).toBeGreaterThan(0);
    const watermarked = await watermarkPdf(
      new Blob([pdfCopy.buffer], { type: 'application/pdf' }),
      { text: 'ROTATED', pattern: 'tiled' },
    );
    expect(watermarked.size).toBeGreaterThan(0);
  });
});
