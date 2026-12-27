// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName, degrees } from 'pdf-lib';
import { zipSync, unzipSync } from 'fflate';
import {
  buildFfmpegArgs,
  buildSearchablePdf,
  cleanPdfMetadata,
  createZipBlob,
  csvToJson,
  extractZipBlob,
  htmlToBlocks,
  jsonToYaml,
  protectPdf,
  readOds,
  readXlsx,
  unlockPdf,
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

  it('encrypts and unlocks PDFs with passwords starting with @ or - via qpdf hex-bytes', async () => {
    const qpdfWasmPath = new URL(
      '../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm',
      import.meta.url,
    ).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    const raw = await doc.save();
    const pdfBlob = new Blob([new Uint8Array(raw)], { type: 'application/pdf' });

    for (const password of ['@-secret--pass', '-leading', '--print=none']) {
      const encrypted = await protectPdf(pdfBlob, {
        userPassword: password,
        wasmUrl: qpdfWasmPath,
      });
      expect(encrypted.size).toBeGreaterThan(0);
      const unlocked = await unlockPdf(encrypted, password, { wasmUrl: qpdfWasmPath });
      const loaded = await PDFDocument.load(await unlocked.arrayBuffer());
      expect(loaded.getPageCount()).toBe(1);
    }
  });

  it('strips custom /Info keys, page /Metadata, /PieceInfo, and OCR timestamps', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    doc.setAuthor('Alice');
    const infoRef = doc.context.trailerInfo.Info;
    const info = infoRef ? doc.context.lookup(infoRef) : undefined;
    if (info instanceof PDFDict) {
      info.set(PDFName.of('Company'), doc.context.obj('SecretCorp'));
    }
    page.node.set(
      PDFName.of('Metadata'),
      doc.context.register(doc.context.flateStream('<x:xmpmeta>PageGPS</x:xmpmeta>')),
    );
    page.node.set(PDFName.of('PieceInfo'), doc.context.obj({}));
    const bytes = await doc.save({ useObjectStreams: false });
    const cleaned = await cleanPdfMetadata(
      new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
    );
    expect(cleaned.removedFields).toContain('Custom Info');
    expect(cleaned.removedFields).toContain('Page XMP Metadata');
    expect(cleaned.removedFields).toContain('PieceInfo');

    const reloaded = await PDFDocument.load(await cleaned.blob.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(reloaded.context.trailerInfo.Info).toBeUndefined();
    expect(reloaded.getPage(0).node.has(PDFName.of('Metadata'))).toBe(false);
    expect(reloaded.getPage(0).node.has(PDFName.of('PieceInfo'))).toBe(false);

    // Searchable PDF from OCR must also omit /CreationDate and /ModDate.
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==';
    const png1x1 = Uint8Array.from(atob(pngBase64), (ch) => ch.charCodeAt(0));
    const searchable = await buildSearchablePdf(
      [
        {
          imageBytes: png1x1,
          imageMime: 'image/png',
          widthPx: 1,
          heightPx: 1,
          words: [{ text: 'hello', bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }],
        },
      ],
      { stripMetadata: true },
    );
    const searchableDoc = await PDFDocument.load(await searchable.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(searchableDoc.context.trailerInfo.Info).toBeUndefined();
  });

  it('strips 0xFF-padded JPEG APP1 EXIF and APP12 segments', () => {
    const soi = [0xff, 0xd8];
    const paddedApp1 = [0xff, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
    const app12 = [0xff, 0xec, 0x00, 0x05, 0x44, 0x75, 0x63];
    const sosAndEoi = [0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9];
    const input = new Uint8Array([...soi, ...paddedApp1, ...app12, ...sosAndEoi]);
    expect(Array.from(stripJpegMetadata(input))).toEqual([...soi, ...sosAndEoi]);
  });

  it('blocks XLSX excessive column index and ODS row-repeat memory bombs', () => {
    const encoder = new TextEncoder();
    const xlsxBytes = zipSync({
      'xl/workbook.xml': encoder.encode(
        '<?xml version="1.0"?><workbook><sheets><sheet name="S1" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      'xl/_rels/workbook.xml.rels': encoder.encode(
        '<?xml version="1.0"?><Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/worksheets/sheet1.xml': encoder.encode(
        '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="ZZZZZZ1"><v>1</v></c></row></sheetData></worksheet>',
      ),
    });
    expect(() => readXlsx(xlsxBytes)).toThrow(/column count/i);

    const cells = '<table:table-cell office:value-type="string"><text:p>x</text:p></table:table-cell>'.repeat(
      200,
    );
    const odsBytes = zipSync({
      'content.xml': encoder.encode(
        `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:spreadsheet><table:table table:name="S1"><table:table-row table:number-rows-repeated="5000">${cells}</table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`,
      ),
    });
    expect(() => readOds(odsBytes)).toThrow(/cell count/i);
  });

  it('handles thousands of unclosed HTML script/paragraph tags in linear time', () => {
    const malicious = '<script>'.repeat(5000) + '<p>'.repeat(5000) + 'Safe';
    const start = performance.now();
    const blocks = htmlToBlocks(malicious);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(blocks).toEqual([]);
  });
});
