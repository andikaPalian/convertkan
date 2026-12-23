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
export { runLocal, createManagedWorker, type ManagedWorker } from './worker-host';
export {
  convertAndCompressImage,
  type ImageCodecMode,
  type ImageProcessOptions,
  type ImageProcessResult,
  type RasterOutputFormat,
} from './image-engine';
export {
  decodeAvifToRgba,
  encodeAvif,
  encodeMozJpeg,
  optimizePngOxiPng,
  type CodecInitOptions,
  type RgbaImageInput,
} from './image-codecs';
export { decodeHeicToRgba, isHeicBytes } from './image-heic';
export {
  addPageNumbersToPdf,
  compressPdf,
  extractPdfText,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  parsePageRange,
  pdfToImages,
  renderPdfThumbnails,
  rotatePdf,
  splitPdf,
  watermarkPdf,
  type PageNumberOptions,
  type PagePlanItem,
  type PdfThumbnailItem,
} from './pdf-engine';
export { pdfHasDigitalSignature, scanPdfSignature } from './pdf-signature';
export { protectPdf, unlockPdf, type QpdfLoadOptions } from './pdf-qpdf';
export {
  compressPdfWithGhostscript,
  type GhostscriptCompressOptions,
  type GhostscriptPreset,
} from './pdf-ghostscript';
export { csvToJson, jsonToCsv, srtToVtt, vttToSrt } from './data-engine';
