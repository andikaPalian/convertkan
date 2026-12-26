// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { RasterOutputFormat } from './image-engine';
import type { MediaFormat, MediaOptions } from './media';
import type { SpreadsheetFormat } from './spreadsheet-engine';
import type { StructuredDataFormat } from './data-engine';
import type { DocxOutputFormat } from './docx-engine';
import type { OcrLanguage, OcrOutputFormat } from './ocr-engine';
import { ConverterRegistry, type Converter, type ConverterRegistration } from '@convertkan/core';

function registerEngine(
  registry: ConverterRegistry,
  entry: Omit<ConverterRegistration, 'factory'>,
  run: Converter['run'],
) {
  registry.register({
    ...entry,
    factory: async () => ({
      ...entry,
      async load() {},
      async run(files, options, progress) {
        if (!files.length) throw new Error('Select at least one file.');
        const outputFormat = options.outputFormat ?? options.format ?? options.to ?? entry.to[0];
        if (!entry.to.some((format) => format === outputFormat)) {
          throw new Error('Unsupported output format.');
        }
        const output = await run(files, { ...options, outputFormat }, progress);
        progress(100);
        return output;
      },
    }),
  });
}

const convertImages: Converter['run'] = async (files, options, progress) => {
  const { convertAndCompressImage } = await import('./image-engine');
  const signal = options.signal as AbortSignal | undefined;
  const output: Blob[] = [];
  for (const file of files) {
    signal?.throwIfAborted();
    const { blob } = await convertAndCompressImage(file, {
      ...options,
      outputFormat: options.outputFormat as RasterOutputFormat,
      signal,
    });
    output.push(blob);
    progress(Math.round(100 * output.length / files.length));
  }
  return output;
};

const convertMediaFiles: Converter['run'] = async (files, options, progress) => {
  const { detectFormat } = await import('@convertkan/core');
  const { convertMedia, MediaError } = await import('./media');
  const { convertMediaWithFfmpeg, requiresFfmpegEngine } = await import('./media-ffmpeg');
  const output: Blob[] = [];
  const wasmUrl = typeof options.wasmUrl === 'string' ? options.wasmUrl : undefined;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!;
    const outFormat = options.outputFormat as MediaFormat;
    const mediaOptions: MediaOptions = {
      ...(options as unknown as MediaOptions),
      outputFormat: outFormat,
    };
    const detected = await detectFormat(file);
    const onFileProgress = (value: number) =>
      progress(Math.round((index * 100 + value) / files.length));

    let result;
    if (requiresFfmpegEngine(detected.id, outFormat)) {
      result = await convertMediaWithFfmpeg(file, mediaOptions, onFileProgress, { wasmUrl });
    } else {
      try {
        result = await convertMedia(file, mediaOptions, onFileProgress);
      } catch (err) {
        if (
          err instanceof MediaError &&
          (err.code === 'UNSUPPORTED_CODEC' ||
            err.code === 'UNSUPPORTED_MP3' ||
            err.code === 'GIF_DECODE_UNSUPPORTED')
        ) {
          result = await convertMediaWithFfmpeg(file, mediaOptions, onFileProgress, { wasmUrl });
        } else {
          throw err;
        }
      }
    }
    output.push(result.blob);
    progress(Math.round((100 * output.length) / files.length));
  }
  return output;
};

export function createDefaultRegistry(): ConverterRegistry {
  const registry = new ConverterRegistry();

  registry.register({
    id: 'archive.zip-create',
    from: ['pdf', 'jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'txt', 'md', 'html', 'json', 'yaml', 'xml', 'csv', 'xlsx', 'ods', 'docx'],
    to: ['zip'],
    engine: 'local',
    quality: 'lossless',
    phase: 0,
    factory: async () => (await import('./archive-zip')).zipCreateConverter,
  });

  // Phase 1 — PDF & Images
  registerEngine(registry, {
    id: 'pdf.compress.ghostscript',
    from: ['pdf'],
    to: ['pdf'],
    engine: 'local',
    quality: 'high',
    wasmBytesHint: 18_000_000,
    phase: 1,
  }, async (files, options, progress) => {
    const { compressPdfGhostscriptOffThread } = await import('./wasm-worker-host');
    const signal = options.signal as AbortSignal | undefined;
    const results: Blob[] = [];
    for (const file of files) {
      signal?.throwIfAborted();
      const { blob } = await compressPdfGhostscriptOffThread(
        file,
        options,
        (value) => progress(Math.round((results.length * 100 + value) / files.length)),
        signal,
      );
      results.push(blob);
    }
    return results;
  });
  registerEngine(registry, {
    id: 'pdf.to-image',
    from: ['pdf'],
    to: ['jpg', 'png', 'webp'],
    engine: 'local',
    quality: 'high',
    phase: 1,
  }, async (files, options, progress) => {
    const { pdfToImages } = await import('./pdf-engine');
    const signal = options.signal as AbortSignal | undefined;
    const results: Blob[] = [];
    for (const [index, file] of files.entries()) {
      signal?.throwIfAborted();
      const pages = await pdfToImages(file, {
        ...options,
        format: options.outputFormat as 'jpg' | 'png' | 'webp',
        signal,
      }, (value) => progress(Math.round((index * 100 + value) / files.length)));
      results.push(...pages.map(({ name, blob }) => new File([blob], name, { type: blob.type })));
    }
    return results;
  });
  registerEngine(registry, {
    id: 'image.to-pdf',
    from: ['jpg', 'png', 'webp'],
    to: ['pdf'],
    engine: 'local',
    quality: 'lossless',
    phase: 1,
  }, async (files, options) => {
    const { imagesToPdf } = await import('./pdf-engine');
    const signal = options.signal as AbortSignal | undefined;
    return [await imagesToPdf(files, signal)];
  });
  registerEngine(registry, {
    id: 'image.heic-to-raster',
    from: ['heic'],
    to: ['jpg', 'png', 'webp'],
    engine: 'local',
    quality: 'high',
    phase: 1,
  }, convertImages);
  registerEngine(registry, {
    id: 'image.convert',
    from: ['jpg', 'png', 'webp', 'avif', 'gif', 'bmp', 'svg'],
    to: ['jpg', 'png', 'webp', 'avif'],
    engine: 'local',
    quality: 'high',
    phase: 1,
  }, convertImages);

  // Phase 2A/2B — Media Native (Mediabunny WebCodecs + gifenc) + ffmpeg.wasm fallback
  registerEngine(registry, {
    id: 'media.video',
    from: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'wmv', 'flv', '3gp'],
    to: ['mp4', 'webm', 'mov', 'mkv'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);
  registerEngine(registry, {
    id: 'media.video-to-gif',
    from: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'wmv', 'flv', '3gp'],
    to: ['gif'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);
  registerEngine(registry, {
    id: 'media.gif-to-video',
    from: ['gif'],
    to: ['mp4', 'webm', 'mov', 'mkv'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);
  registerEngine(registry, {
    id: 'media.audio',
    from: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'wmv', 'flv', '3gp', 'm4a', 'aac', 'ogg', 'wav', 'mp3', 'flac'],
    to: ['m4a', 'aac', 'ogg', 'wav', 'mp3', 'flac'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);

  // Phase 3A — Spreadsheet (XLSX/ODS/CSV/JSON) & Structured Data (JSON/YAML/XML)
  registerEngine(registry, {
    id: 'spreadsheet.convert',
    from: ['xlsx', 'ods', 'csv', 'json'],
    to: ['xlsx', 'ods', 'csv', 'json'],
    engine: 'local',
    quality: 'high',
    phase: 3,
  }, async (files, options, progress) => {
    const { convertSpreadsheet } = await import('./spreadsheet-engine');
    const outputFormat = options.outputFormat as SpreadsheetFormat;
    const sheetIndex = typeof options.sheetIndex === 'number' ? options.sheetIndex : 0;
    const results: Blob[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const { blob } = await convertSpreadsheet(files[i]!, { outputFormat, sheetIndex });
      results.push(blob);
      progress(Math.round(((i + 1) / files.length) * 100));
    }
    return results;
  });

  registerEngine(registry, {
    id: 'data.structured',
    from: ['json', 'yaml', 'xml'],
    to: ['json', 'yaml', 'xml'],
    engine: 'local',
    quality: 'lossless',
    phase: 3,
  }, async (files, options, progress) => {
    const { detectFormat } = await import('@convertkan/core');
    const { convertStructuredData } = await import('./data-engine');
    const outputFormat = options.outputFormat as StructuredDataFormat;
    const mime =
      outputFormat === 'json'
        ? 'application/json;charset=utf-8'
        : outputFormat === 'yaml'
          ? 'application/yaml;charset=utf-8'
          : 'application/xml;charset=utf-8';
    const results: Blob[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i]!;
      const detected = await detectFormat(file);
      const fromFormat: StructuredDataFormat =
        detected.id === 'yaml' || detected.id === 'xml' ? detected.id : 'json';
      const converted = convertStructuredData(await file.text(), fromFormat, outputFormat);
      results.push(new Blob([converted], { type: mime }));
      progress(Math.round(((i + 1) / files.length) * 100));
    }
    return results;
  });

  // Phase 3B — DOCX -> TXT / HTML / Markdown
  registerEngine(registry, {
    id: 'docx.convert',
    from: ['docx'],
    to: ['md', 'html', 'txt'],
    engine: 'local',
    quality: 'high',
    phase: 3,
  }, async (files, options, progress) => {
    const { convertDocx } = await import('./docx-engine');
    const outputFormat = options.outputFormat as DocxOutputFormat;
    const results: Blob[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const { blob } = await convertDocx(files[i]!, { outputFormat });
      results.push(blob);
      progress(Math.round(((i + 1) / files.length) * 100));
    }
    return results;
  });

  // Phase 3C — OCR (English & Indonesian) + Searchable PDF
  registerEngine(registry, {
    id: 'ocr.extract',
    from: ['pdf', 'jpg', 'png', 'webp', 'heic', 'bmp'],
    to: ['pdf', 'txt'],
    engine: 'local',
    quality: 'beta',
    wasmBytesHint: 4_147_055,
    phase: 3,
  }, async (files, options, progress) => {
    const { runOcr } = await import('./ocr-engine');
    const language = (options.language as OcrLanguage) || 'eng+ind';
    const outputFormat: OcrOutputFormat =
      options.outputFormat === 'txt' ? 'txt' : 'searchable-pdf';
    const results: Blob[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const { blob } = await runOcr(files[i]!, { language, outputFormat }, (p) =>
        progress(Math.round((i * 100 + p) / files.length)),
      );
      results.push(blob);
    }
    return results;
  });

  return registry;
}
