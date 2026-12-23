// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { ConverterRegistry, type Converter } from '@convertkan/core';

function plannedConverter(id: string, phase: number): () => Promise<Converter> {
  return async () => {
    throw new Error(`Converter "${id}" is scheduled for Phase ${phase}.`);
  };
}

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
  registry.register({
    id: 'pdf.compress.ghostscript',
    from: ['pdf'],
    to: ['pdf'],
    engine: 'local',
    quality: 'high',
    wasmBytesHint: 18_000_000,
    phase: 1,
    factory: plannedConverter('pdf.compress.ghostscript', 1),
  });
  registry.register({
    id: 'pdf.to-image',
    from: ['pdf'],
    to: ['jpg', 'png', 'webp'],
    engine: 'local',
    quality: 'high',
    phase: 1,
    factory: plannedConverter('pdf.to-image', 1),
  });
  registry.register({
    id: 'image.to-pdf',
    from: ['jpg', 'png', 'webp'],
    to: ['pdf'],
    engine: 'local',
    quality: 'lossless',
    phase: 1,
    factory: plannedConverter('image.to-pdf', 1),
  });
  registry.register({
    id: 'image.heic-to-raster',
    from: ['heic'],
    to: ['jpg', 'png', 'webp'],
    engine: 'local',
    quality: 'high',
    phase: 1,
    factory: plannedConverter('image.heic-to-raster', 1),
  });
  registry.register({
    id: 'image.convert',
    from: ['jpg', 'png', 'webp', 'avif', 'gif', 'bmp', 'tiff', 'svg'],
    to: ['jpg', 'png', 'webp', 'avif', 'ico'],
    engine: 'local',
    quality: 'high',
    phase: 1,
    factory: plannedConverter('image.convert', 1),
  });

  // Phase 2 — Video & Audio
  registry.register({
    id: 'media.webcodecs',
    from: ['mp4', 'webm', 'mov', 'mkv'],
    to: ['mp4', 'webm', 'gif', 'mp3', 'wav', 'ogg'],
    engine: 'local',
    quality: 'high',
    phase: 2,
    factory: plannedConverter('media.webcodecs', 2),
  });

  // Phase 3 — Office, Ebook & Documents
  registry.register({
    id: 'doc.pandoc',
    from: ['docx', 'md', 'txt', 'epub'],
    to: ['docx', 'md', 'txt', 'epub'],
    engine: 'local',
    quality: 'high',
    wasmBytesHint: 30_000_000,
    phase: 3,
    factory: plannedConverter('doc.pandoc', 3),
  });
  registry.register({
    id: 'office.to-pdf-experimental',
    from: ['docx', 'xlsx', 'pptx'],
    to: ['pdf'],
    engine: 'local',
    quality: 'experimental',
    wasmBytesHint: 60_000_000,
    phase: 3,
    factory: plannedConverter('office.to-pdf-experimental', 3),
  });

  return registry;
}
