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
  watermarkImage,
  type ImageCodecMode,
  type ImageProcessOptions,
  type ImageProcessResult,
  type ImageWatermarkOptions,
  type RasterOutputFormat,
} from './image-engine';
export {
  WATERMARK_RGB,
  clampWatermarkOpacity,
  sanitizePdfWatermarkText,
  watermarkCssColor,
  type WatermarkColor,
  type WatermarkOptions,
  type WatermarkPattern,
} from './watermark';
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
export {
  convertStructuredData,
  csvToJson,
  jsonToCsv,
  jsonToXml,
  jsonToYaml,
  srtToVtt,
  vttToSrt,
  xmlToJson,
  xmlToYaml,
  yamlToJson,
  yamlToXml,
  type StructuredDataFormat,
} from './data-engine';
export {
  convertSpreadsheet,
  inspectSpreadsheet,
  readOds,
  readXlsx,
  spreadsheetMimeForFormat,
  writeOds,
  writeXlsx,
  type CellValue,
  type SpreadsheetConvertOptions,
  type SpreadsheetConvertResult,
  type SpreadsheetFormat,
  type SpreadsheetInspectResult,
  type SpreadsheetSheet,
  type SpreadsheetWorkbook,
} from './spreadsheet-engine';
export {
  convertDocx,
  docxMimeForFormat,
  docxToHtml,
  docxToMarkdown,
  docxToText,
  readDocx,
  type DocxBlock,
  type DocxConvertResult,
  type DocxDocument,
  type DocxOutputFormat,
  type DocxRun,
} from './docx-engine';
export {
  buildSearchablePdf,
  type BuildSearchablePdfOptions,
  type OcrPageInput,
  type OcrWordBox,
} from './ocr-pdf';
export {
  DEFAULT_MAX_OCR_PAGES,
  DEFAULT_OCR_ASSET_BASE,
  DEFAULT_OCR_DATA_BASE_URL,
  OCR_MODELS,
  OCR_MODEL_CACHE_NAME,
  estimateOcrModelBytes,
  fetchVerifiedOcrModel,
  isOcrModelCached,
  parseOcrLangCodes,
  resolveOcrModelUrl,
  runOcr,
  verifyOcrModelIntegrity,
  type OcrLangCode,
  type OcrLanguage,
  type OcrOptions,
  type OcrOutputFormat,
  type OcrResult,
  type OcrStage,
} from './ocr-engine';
export {
  convertMedia,
  inspectMedia,
  getMediaCapabilities,
  planTargetBitrates,
  videoBitrate,
  mediaRange,
  mediaInputs,
  videoFormats,
  legacyVideoFormats,
  audioFormats,
  MediaError,
  type VideoFormat,
  type LegacyVideoFormat,
  type AudioFormat,
  type MediaFormat,
  type MediaQualityPreset,
  type MediaErrorCode,
  type MediaOptions,
  type MediaMetadata,
  type MediaResult,
  type MediaCapabilities,
} from './media';
export {
  convertMediaWithFfmpeg,
  isFfmpegWasmCached,
  requiresFfmpegEngine,
  buildFfmpegArgs,
  sha256Hex,
  verifyWasmIntegrity,
  parseFfmpegDuration,
  outputMimeForFormat,
  FFMPEG_CORE_VERSION,
  FFMPEG_CORE_WASM_SHA256,
  FFMPEG_CORE_WASM_BYTES,
  FFMPEG_WASM_CACHE_NAME,
  DEFAULT_FFMPEG_WASM_URL,
  type FfmpegStage,
  type FfmpegConvertConfig,
  type BuildFfmpegArgsOptions,
} from './media-ffmpeg';
