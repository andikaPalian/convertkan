// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { sanitizePdfWatermarkText } from './watermark';

export interface OcrWordBox {
  text: string;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export interface OcrPageInput {
  imageBytes: Uint8Array;
  imageMime: 'image/jpeg' | 'image/png';
  widthPx: number;
  heightPx: number;
  pageWidthPt?: number;
  pageHeightPt?: number;
  words: OcrWordBox[];
}

export interface BuildSearchablePdfOptions {
  stripMetadata?: boolean;
}

export async function buildSearchablePdf(
  pages: OcrPageInput[],
  options: BuildSearchablePdfOptions = {},
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('Provide at least one page to build a searchable PDF.');
  }

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const input of pages) {
    const img =
      input.imageMime === 'image/png'
        ? await doc.embedPng(input.imageBytes)
        : await doc.embedJpg(input.imageBytes);

    const safeWidthPx = Math.max(1, input.widthPx || img.width);
    const safeHeightPx = Math.max(1, input.heightPx || img.height);
    const pageW =
      input.pageWidthPt && input.pageWidthPt > 0
        ? input.pageWidthPt
        : Math.max(72, (safeWidthPx * 72) / 150);
    const pageH =
      input.pageHeightPt && input.pageHeightPt > 0
        ? input.pageHeightPt
        : Math.max(72, (safeHeightPx * 72) / 150);

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });

    const scaleX = pageW / safeWidthPx;
    const scaleY = pageH / safeHeightPx;

    for (const word of input.words) {
      const cleaned = sanitizePdfWatermarkText(word.text);
      if (!cleaned) continue;

      const x0 = Math.max(0, Math.min(safeWidthPx, word.bbox.x0));
      const x1 = Math.max(x0, Math.min(safeWidthPx, word.bbox.x1));
      const y0 = Math.max(0, Math.min(safeHeightPx, word.bbox.y0));
      const y1 = Math.max(y0, Math.min(safeHeightPx, word.bbox.y1));

      const boxHeightPt = Math.max(4, (y1 - y0) * scaleY);
      const boxWidthPt = Math.max(2, (x1 - x0) * scaleX);
      let fontSize = Math.max(4, Math.min(72, boxHeightPt * 0.85));

      const naturalWidth = font.widthOfTextAtSize(cleaned, fontSize);
      if (naturalWidth > boxWidthPt * 1.25 && naturalWidth > 0) {
        fontSize = Math.max(3, (fontSize * (boxWidthPt * 1.15)) / naturalWidth);
      }

      const xPt = x0 * scaleX;
      const yPt = Math.max(0, pageH - y1 * scaleY);

      page.drawText(cleaned, {
        x: xPt,
        y: yPt,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
      });
    }
  }

  if (options.stripMetadata !== false) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setProducer('');
    doc.setCreator('');
  }

  const saved = await doc.save({ useObjectStreams: true });
  const copy = new Uint8Array(saved.byteLength);
  copy.set(saved);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}
