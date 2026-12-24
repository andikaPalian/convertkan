// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  buildDocxFromBlocks,
  docxToPdf,
  htmlToBlocks,
  markdownOrHtmlToPdf,
  markdownToBlocks,
  readDocx,
  sanitizePdfText,
  signPdfVisual,
  textPagesToMarkdown,
} from '../src';

// Minimal 1x1 transparent PNG bytes.
const TINY_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==',
    'base64',
  ),
);

describe('doc-pdf-engine & visual PDF signing', () => {
  it('sanitizes smart punctuation and unsupported glyphs for PDF StandardFonts', () => {
    const cleaned = sanitizePdfText('“Hello” — test… • 火箭');
    expect(cleaned).toBe('"Hello" - test... - ');
  });

  it('converts Markdown and HTML (stripping scripts/styles) to selectable PDFs', async () => {
    const md = '# Report Title\n\nThis is **bold** text.\n\n- Item one\n- Item two\n\n```txt\ncode line\n```';
    const mdBlocks = markdownToBlocks(md);
    expect(mdBlocks[0]?.type).toBe('heading');

    const mdPdfBlob = await markdownOrHtmlToPdf(md, 'markdown', { pageSize: 'a4' });
    expect(mdPdfBlob.type).toBe('application/pdf');
    const mdDoc = await PDFDocument.load(await mdPdfBlob.arrayBuffer());
    expect(mdDoc.getPageCount()).toBe(1);

    const html =
      '<h1>Safe Title</h1><script>alert(1)</script><style>body{color:red}</style><p>Hello world</p><ul><li>Point A</li></ul>';
    const htmlBlocks = htmlToBlocks(html);
    expect(htmlBlocks.some((b) => JSON.stringify(b).includes('alert(1)'))).toBe(false);
    expect(htmlBlocks.some((b) => JSON.stringify(b).includes('Safe Title'))).toBe(true);

    const htmlPdfBlob = await markdownOrHtmlToPdf(html, 'html', { pageSize: 'letter' });
    expect(htmlPdfBlob.size).toBeGreaterThan(200);
  });

  it('round-trips buildDocxFromBlocks through readDocx and docxToPdf', async () => {
    const blocks = markdownToBlocks('# Contract\n\nSigned on **2026-12-24**.\n\n- Clause 1');
    const docxBlob = buildDocxFromBlocks(blocks);
    expect(docxBlob.type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );

    const parsed = readDocx(new Uint8Array(await docxBlob.arrayBuffer()));
    expect(parsed.blocks.length).toBeGreaterThanOrEqual(3);
    expect(parsed.blocks[0]?.type).toBe('heading');
    expect(parsed.wordCount).toBeGreaterThanOrEqual(5);

    const pdfBlob = await docxToPdf(docxBlob);
    const pdfDoc = await PDFDocument.load(await pdfBlob.arrayBuffer());
    expect(pdfDoc.getPageCount()).toBe(1);
  });

  it('maps PDF text lines into structured Markdown using font-size heuristics', () => {
    const md = textPagesToMarkdown([
      {
        pageNumber: 1,
        lines: [
          { text: 'Annual Summary', fontSize: 22 },
          { text: 'Overview', fontSize: 15 },
          { text: 'Body paragraph line one.', fontSize: 11 },
          { text: 'Body paragraph line two.', fontSize: 11 },
        ],
      },
      {
        pageNumber: 2,
        lines: [{ text: 'Second page content.', fontSize: 11 }],
      },
    ]);
    expect(md).toContain('# Annual Summary');
    expect(md).toContain('## Overview');
    expect(md).toContain('---');
    expect(md).toContain('Second page content.');
  });

  it('embeds a visual signature PNG onto the target PDF page with optional date', async () => {
    const base = await PDFDocument.create();
    base.addPage([595, 842]);
    base.addPage([595, 842]);
    const baseBytes = await base.save();
    const baseCopy = new Uint8Array(baseBytes.byteLength);
    baseCopy.set(baseBytes);
    const baseBlob = new Blob([baseCopy.buffer], { type: 'application/pdf' });

    const signed = await signPdfVisual(baseBlob, {
      signaturePngBytes: TINY_PNG,
      pageTarget: 'last',
      position: 'bottom-right',
      widthRatio: 0.25,
      dateText: '24 Dec 2026',
    });

    expect(signed.type).toBe('application/pdf');
    expect(signed.size).toBeGreaterThan(baseBlob.size);
    const loaded = await PDFDocument.load(await signed.arrayBuffer());
    expect(loaded.getPageCount()).toBe(2);
  });
});
