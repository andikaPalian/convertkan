// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export { createDefaultRegistry } from './registry';
export {
  createZipBlob,
  extractZipBlob,
  zipCreateConverter,
  type ExtractZipLimits,
  type ExtractedZipEntry,
} from './archive-zip';
export { createManagedWorker, type ManagedWorker } from './worker-host';
export {
  convertAndCompressImage,
  type ImageProcessOptions,
  type ImageProcessResult,
  type RasterOutputFormat,
} from './image-engine';
export {
  addPageNumbersToPdf,
  compressPdf,
  extractPdfText,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  parsePageRange,
  pdfHasDigitalSignature,
  pdfToImages,
  renderPdfThumbnails,
  rotatePdf,
  splitPdf,
  watermarkPdf,
  type PageNumberOptions,
  type PagePlanItem,
  type PdfThumbnailItem,
} from './pdf-engine';
export { protectPdf, unlockPdf, type QpdfLoadOptions } from './pdf-qpdf';
export {
  compressPdfWithGhostscript,
  type GhostscriptCompressOptions,
  type GhostscriptPreset,
} from './pdf-ghostscript';
export { csvToJson, jsonToCsv, srtToVtt, vttToSrt } from './data-engine';
