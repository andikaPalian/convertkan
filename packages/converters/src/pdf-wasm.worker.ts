// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { GhostscriptPreset } from './pdf-ghostscript';
import type { PageNumberOptions, PagePlanItem, PdfVisualSignOptions } from './pdf-engine';
import type { WatermarkOptions } from './watermark';

export type PdfWasmWorkerRequest =
  | {
      type: 'ghostscript-compress';
      file: Blob;
      options: { preset?: GhostscriptPreset; targetBytes?: number };
    }
  | { type: 'pdf-balanced-optimize'; file: Blob }
  | {
      type: 'qpdf-protect';
      file: Blob;
      options: { userPassword: string; ownerPassword?: string };
    }
  | { type: 'qpdf-unlock'; file: Blob; password: string }
  | { type: 'pdf-merge'; files: Blob[] }
  | {
      type: 'pdf-split';
      file: Blob;
      name?: string;
      mode: 'range' | 'each';
      rangeExpr?: string;
    }
  | { type: 'pdf-organize'; file: Blob; plan: PagePlanItem[] }
  | { type: 'pdf-rotate'; file: Blob; angle: 90 | 180 | 270 }
  | { type: 'pdf-watermark'; file: Blob; options: WatermarkOptions }
  | { type: 'pdf-page-numbers'; file: Blob; options: PageNumberOptions }
  | { type: 'pdf-sign'; file: Blob; options: PdfVisualSignOptions }
  | { type: 'pdf-clean-metadata'; file: Blob };

function toPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

self.onmessage = async (event: MessageEvent<PdfWasmWorkerRequest>) => {
  const req = event.data;
  try {
    switch (req.type) {
      case 'ghostscript-compress': {
        const [{ compressPdfWithGhostscript }, { PDFDocument }, { stripPdfMetadata }] =
          await Promise.all([
            import('./pdf-ghostscript'),
            import('pdf-lib'),
            import('./pdf-engine'),
          ]);
        const inputBytes = new Uint8Array(await req.file.arrayBuffer());
        const srcDoc = await PDFDocument.load(inputBytes);
        const pages = srcDoc.getPageCount();
        const gsResult = await compressPdfWithGhostscript(req.file, req.options, (progress) => {
          self.postMessage({ progress });
        });
        let finalBlob = gsResult.blob;
        try {
          const gsDoc = await PDFDocument.load(await gsResult.blob.arrayBuffer());
          stripPdfMetadata(gsDoc);
          const strippedBlob = toPdfBlob(await gsDoc.save({ useObjectStreams: true }));
          if (
            !req.options.targetBytes ||
            strippedBlob.size <= req.options.targetBytes ||
            strippedBlob.size <= gsResult.blob.size
          ) {
            finalBlob = strippedBlob;
          }
        } catch {
          // Keep Ghostscript output if re-saving fails on a rare PDF structure.
        }
        self.postMessage({
          result: {
            blob: finalBlob,
            metTarget: !req.options.targetBytes || finalBlob.size <= req.options.targetBytes,
            presetUsed: gsResult.presetUsed,
            pages,
          },
        });
        return;
      }

      case 'pdf-balanced-optimize': {
        const [{ PDFDocument }, { stripPdfMetadata }] = await Promise.all([
          import('pdf-lib'),
          import('./pdf-engine'),
        ]);
        const originalBytes = new Uint8Array(await req.file.arrayBuffer());
        const srcDoc = await PDFDocument.load(originalBytes);
        const pages = srcDoc.getPageCount();
        stripPdfMetadata(srcDoc);
        const optimizedBytes = await srcDoc.save({ useObjectStreams: true });
        self.postMessage({
          result: {
            blob: toPdfBlob(optimizedBytes),
            pages,
            originalBytes: originalBytes.byteLength,
          },
        });
        return;
      }

      case 'qpdf-protect': {
        const { protectPdf } = await import('./pdf-qpdf');
        const blob = await protectPdf(req.file, req.options);
        self.postMessage({ result: blob });
        return;
      }

      case 'qpdf-unlock': {
        const { unlockPdf } = await import('./pdf-qpdf');
        const blob = await unlockPdf(req.file, req.password);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-merge': {
        const { mergePdfs } = await import('./pdf-engine');
        const blob = await mergePdfs(req.files);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-split': {
        const { splitPdf } = await import('./pdf-engine');
        const file = new File([req.file], req.name || 'document.pdf', {
          type: 'application/pdf',
        });
        const parts = await splitPdf(file, req.mode, req.rangeExpr);
        self.postMessage({ result: parts });
        return;
      }

      case 'pdf-organize': {
        const { organizePdfPages } = await import('./pdf-engine');
        const blob = await organizePdfPages(req.file, req.plan);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-rotate': {
        const { rotatePdf } = await import('./pdf-engine');
        const blob = await rotatePdf(req.file, req.angle);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-watermark': {
        const { watermarkPdf } = await import('./pdf-engine');
        const blob = await watermarkPdf(req.file, req.options);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-page-numbers': {
        const { addPageNumbersToPdf } = await import('./pdf-engine');
        const blob = await addPageNumbersToPdf(req.file, req.options);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-sign': {
        const { signPdfVisual } = await import('./pdf-engine');
        const blob = await signPdfVisual(req.file, req.options);
        self.postMessage({ result: blob });
        return;
      }

      case 'pdf-clean-metadata': {
        const { cleanPdfMetadata } = await import('./pdf-engine');
        const result = await cleanPdfMetadata(req.file);
        self.postMessage({ result });
        return;
      }
    }
  } catch (err) {
    self.postMessage({
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
