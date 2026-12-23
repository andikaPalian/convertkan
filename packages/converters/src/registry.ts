// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { RasterOutputFormat } from './image-engine';
import type { MediaFormat, MediaOptions } from './media';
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
  const output: Blob[] = [];
  for (const file of files) {
    const { blob } = await convertAndCompressImage(file, {
      ...options,
      outputFormat: options.outputFormat as RasterOutputFormat,
    });
    output.push(blob);
    progress(Math.round(100 * output.length / files.length));
  }
  return output;
};

const convertMediaFiles: Converter['run'] = async (files, options, progress) => {
  const { convertMedia } = await import('./media');
  const output: Blob[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!;
    const result = await convertMedia(
      file,
      {
        ...(options as unknown as MediaOptions),
        outputFormat: options.outputFormat as MediaFormat,
      },
      (value) => progress(Math.round((index * 100 + value) / files.length)),
    );
    output.push(result.blob);
    progress(Math.round((100 * output.length) / files.length));
  }
  return output;
};

export function createDefaultRegistry(): ConverterRegistry {
  const registry = new ConverterRegistry();

  registry.register({
    id: 'archive.zip-create',
    from: ['pdf', 'jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'bmp', 'txt', 'md', 'json', 'csv'],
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
    const { compressPdfWithGhostscript } = await import('./pdf-ghostscript');
    const results: Blob[] = [];
    for (const file of files) {
      const { blob } = await compressPdfWithGhostscript(file, options, (value) =>
        progress(Math.round((results.length * 100 + value) / files.length)));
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
    const results: Blob[] = [];
    for (const [index, file] of files.entries()) {
      const pages = await pdfToImages(file, {
        ...options, format: options.outputFormat as 'jpg' | 'png' | 'webp',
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
  }, async (files) => {
    const { imagesToPdf } = await import('./pdf-engine');
    return [await imagesToPdf(files)];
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

  // Phase 2A — Media Native (Mediabunny WebCodecs + gifenc)
  registerEngine(registry, {
    id: 'media.video',
    from: ['mp4', 'webm', 'mov', 'mkv'],
    to: ['mp4', 'webm', 'mov', 'mkv'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);
  registerEngine(registry, {
    id: 'media.video-to-gif',
    from: ['mp4', 'webm', 'mov', 'mkv'],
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
    from: ['mp4', 'webm', 'mov', 'mkv', 'm4a', 'aac', 'ogg', 'wav', 'mp3', 'flac'],
    to: ['m4a', 'aac', 'ogg', 'wav', 'mp3'],
    engine: 'local',
    quality: 'high',
    phase: 2,
  }, convertMediaFiles);

  return registry;
}
