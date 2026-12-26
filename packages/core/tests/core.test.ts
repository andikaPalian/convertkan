// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it, vi } from 'vitest';
import {
  ConverterRegistry,
  assessDeviceMemory,
  compressToTargetSize,
  detectFormatFromBytes,
  findConversionRoute,
  getReachableFormats,
  runConversionRoute,
  type Converter,
} from '../src';

describe('detectFormatFromBytes', () => {
  it('distinguishes ADTS, M4A and MP3 independently of extensions', () => {
    expect(detectFormatFromBytes(new Uint8Array([255, 241, 80, 128, 3, 31, 252]), 'song.mp3').id).toBe('aac');
    expect(detectFormatFromBytes(new TextEncoder().encode('....ftypM4A '), 'movie.mov').id).toBe('m4a');
    expect(detectFormatFromBytes(new Uint8Array([255, 251, 144, 0]), 'song.aac').id).toBe('mp3');
    expect(detectFormatFromBytes(new Uint8Array([255, 250, 144, 0]), 'song.bin').id).toBe('mp3');
    expect(detectFormatFromBytes(new Uint8Array([255, 242, 144, 0]), 'song.bin').id).toBe('mp3');
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
        'audio.mp3',
      ).id,
    ).toBe('wav');
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]),
        'clip.mp4',
      ).id,
    ).toBe('webm');
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x88, 0x6d, 0x61, 0x74, 0x72, 0x6f, 0x73, 0x6b, 0x61]),
        'clip.mp4',
      ).id,
    ).toBe('mkv');
    expect(detectFormatFromBytes(new TextEncoder().encode('OggS'), 'clip.bin').id).toBe('ogg');
    expect(detectFormatFromBytes(new TextEncoder().encode('fLaC'), 'clip.bin').id).toBe('flac');
    expect(detectFormatFromBytes(new TextEncoder().encode('....ftypqt  '), 'clip.mp4').id).toBe('mov');
  });

  it('detects legacy video formats (AVI, WMV, FLV, 3GP) independently of extensions', () => {
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]),
        'video.mp4',
      ),
    ).toMatchObject({ id: 'avi', confidence: 'magic' });
    expect(
      detectFormatFromBytes(
        new Uint8Array([
          0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11,
          0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c,
        ]),
        'video.mov',
      ),
    ).toMatchObject({ id: 'wmv', confidence: 'magic' });
    expect(
      detectFormatFromBytes(new Uint8Array([0x46, 0x4c, 0x56, 0x01, 0x05]), 'video.bin'),
    ).toMatchObject({ id: 'flv', confidence: 'magic' });
    expect(
      detectFormatFromBytes(new TextEncoder().encode('....ftyp3gp4'), 'video.mp4'),
    ).toMatchObject({ id: '3gp', confidence: 'magic' });
  });

  it('detects JPEG even when renamed to .txt', () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const detected = detectFormatFromBytes(bytes, 'fake.txt');
    expect(detected.id).toBe('jpg');
    expect(detected.confidence).toBe('magic');
  });

  it('detects PDF, PNG, WebP, and HEIC signatures', () => {
    expect(detectFormatFromBytes(new TextEncoder().encode('%PDF-1.7'))).toMatchObject({
      id: 'pdf',
      confidence: 'magic',
    });
    expect(
      detectFormatFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toMatchObject({ id: 'png', confidence: 'magic' });
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toMatchObject({ id: 'webp', confidence: 'magic' });
    expect(
      detectFormatFromBytes(
        new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]),
      ),
    ).toMatchObject({ id: 'heic', confidence: 'magic' });
    // AVIF with ISO BMFF major brand mif1 and compatible brand avif must be detected as avif.
    expect(
      detectFormatFromBytes(
        new Uint8Array([
          0, 0, 0, 0x18,
          0x66, 0x74, 0x79, 0x70, // ftyp
          0x6d, 0x69, 0x66, 0x31, // mif1
          0, 0, 0, 0,
          0x61, 0x76, 0x69, 0x66, // avif
          0x6d, 0x69, 0x66, 0x31, // mif1
        ]),
        'photo.bin',
      ),
    ).toMatchObject({ id: 'avif', confidence: 'magic' });
    // PDF header at non-zero offset within first 1024 bytes.
    expect(
      detectFormatFromBytes(
        new Uint8Array([0x0a, 0x0d, 0x20, ...new TextEncoder().encode('%PDF-1.7')]),
        'doc.bin',
      ),
    ).toMatchObject({ id: 'pdf', confidence: 'magic' });
  });

  it('detects SVG via text inspection', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectFormatFromBytes(svg, 'icon.svg')).toMatchObject({
      id: 'svg',
      confidence: 'text',
    });
  });

  it('detects ODS, XLSX, XML, and YAML formats', () => {
    const odsHeader = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      ...new TextEncoder().encode('mimetypeapplication/vnd.oasis.opendocument.spreadsheet'),
    ]);
    expect(detectFormatFromBytes(odsHeader, 'renamed.zip')).toMatchObject({
      id: 'ods',
      confidence: 'magic',
    });

    const xlsxHeader = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      ...new TextEncoder().encode('xl/workbook.xml'),
    ]);
    expect(detectFormatFromBytes(xlsxHeader, 'renamed.bin')).toMatchObject({
      id: 'xlsx',
      confidence: 'magic',
    });

    const xml = new TextEncoder().encode('<?xml version="1.0"?><root><item>1</item></root>');
    expect(detectFormatFromBytes(xml, 'data.txt')).toMatchObject({
      id: 'xml',
      confidence: 'text',
    });

    const yamlDoc = new TextEncoder().encode('---\nname: Convertkan\nlocal: true\n');
    expect(detectFormatFromBytes(yamlDoc, 'config.txt')).toMatchObject({
      id: 'yaml',
      confidence: 'text',
    });
    expect(detectFormatFromBytes(new TextEncoder().encode('key: value'), 'config.yml')).toMatchObject({
      id: 'yaml',
      confidence: 'extension',
    });
  });

  it('returns unknown for unrecognized binary data', () => {
    expect(detectFormatFromBytes(new Uint8Array([1, 2, 3, 4]), 'file.bin').id).toBe('unknown');
  });
});

describe('ConverterRegistry & router', () => {
  const makeDummy = (id: string): Converter => ({
    id,
    from: [],
    to: [],
    engine: 'local',
    quality: 'high',
    load: vi.fn(async () => {}),
    run: async () => [],
  });

  it('memoizes lazy converter loading', async () => {
    const factory = vi.fn(async () => makeDummy('img.heic-to-jpg'));
    const registry = new ConverterRegistry();
    registry.register({
      id: 'img.heic-to-jpg',
      from: ['heic'],
      to: ['jpg'],
      engine: 'local',
      quality: 'high',
      factory,
    });
    const [a, b] = await Promise.all([
      registry.load('img.heic-to-jpg'),
      registry.load('img.heic-to-jpg'),
    ]);
    expect(a).toBe(b);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('routes A -> B -> C preferring lossless/high quality paths', () => {
    const registry = new ConverterRegistry();
    registry.register({
      id: 'heic-to-jpg',
      from: ['heic'],
      to: ['jpg'],
      engine: 'local',
      quality: 'high',
      factory: async () => makeDummy('heic-to-jpg'),
    });
    registry.register({
      id: 'jpg-to-pdf',
      from: ['jpg'],
      to: ['pdf'],
      engine: 'local',
      quality: 'lossless',
      factory: async () => makeDummy('jpg-to-pdf'),
    });
    registry.register({
      id: 'heic-to-pdf-exp',
      from: ['heic'],
      to: ['pdf'],
      engine: 'local',
      quality: 'experimental',
      factory: async () => makeDummy('heic-to-pdf-exp'),
    });

    const route = findConversionRoute(registry, 'heic', 'pdf');
    expect(route).not.toBeNull();
    expect(route!.steps.map((s) => s.converterId)).toEqual(['heic-to-jpg', 'jpg-to-pdf']);
    expect(route!.totalWeight).toBe(3);
    expect(route!.worstQuality).toBe('high');
  });

  it('discovers reachable formats and executes A -> B -> C conversion routes', async () => {
    const registry = new ConverterRegistry();
    registry.register({
      id: 'csv-to-json',
      from: ['csv'],
      to: ['json'],
      engine: 'local',
      quality: 'lossless',
      factory: async () => ({
        ...makeDummy('csv-to-json'),
        run: async (files) => {
          const text = await files[0]!.text();
          return [new Blob([JSON.stringify({ rows: text.trim().split('\n') })], { type: 'application/json' })];
        },
      }),
    });
    registry.register({
      id: 'json-to-yaml',
      from: ['json'],
      to: ['yaml'],
      engine: 'local',
      quality: 'lossless',
      factory: async () => ({
        ...makeDummy('json-to-yaml'),
        run: async (files) => {
          const data = JSON.parse(await files[0]!.text()) as { rows: string[] };
          return [new Blob([`count: ${data.rows.length}\n`], { type: 'application/yaml' })];
        },
      }),
    });

    const reachable = getReachableFormats(registry, 'csv');
    expect(reachable.map((r) => r.to)).toEqual(['json', 'yaml']);
    const yamlRoute = reachable.find((r) => r.to === 'yaml')!.route;
    expect(yamlRoute.steps).toHaveLength(2);

    const progress: number[] = [];
    const output = await runConversionRoute(
      registry,
      [new File(['a,b\n1,2\n'], 'data.csv', { type: 'text/csv' })],
      yamlRoute,
      {},
      (p) => progress.push(p),
    );
    expect(output).toHaveLength(1);
    expect(await output[0]!.text()).toBe('count: 2\n');
    expect(progress[progress.length - 1]).toBe(100);
  });
});

describe('compressToTargetSize', () => {
  it('finds the highest quality meeting target bytes', async () => {
    const result = await compressToTargetSize(
      async (q) => new Blob([new Uint8Array(Math.round(q * 1000))]),
      { targetBytes: 500, minQuality: 0.1, maxQuality: 0.9, maxIterations: 8 },
    );
    expect(result.metTarget).toBe(true);
    expect(result.blob.size).toBeLessThanOrEqual(500);
    expect(result.quality).toBeGreaterThan(0.45);
  });

  it('returns smallest seen blob when target is unreachable', async () => {
    const result = await compressToTargetSize(
      async (q) => new Blob([new Uint8Array(800 + Math.round(q * 200))]),
      { targetBytes: 300, maxIterations: 5 },
    );
    expect(result.metTarget).toBe(false);
    expect(result.blob.size).toBeLessThan(850);
  });

  it('returns in 1 iteration when maxQuality already satisfies targetBytes and rejects invalid target', async () => {
    const result = await compressToTargetSize(
      async () => new Blob([new Uint8Array(100)]),
      { targetBytes: 500, maxIterations: 7 },
    );
    expect(result.metTarget).toBe(true);
    expect(result.iterations).toBe(1);
    await expect(
      compressToTargetSize(async () => new Blob([new Uint8Array(10)]), { targetBytes: 0 }),
    ).rejects.toThrow(/positive/i);
  });
});

describe('assessDeviceMemory', () => {
  it('classifies safe vs high-risk payloads', () => {
    expect(assessDeviceMemory(10 * 1024 * 1024, 3).level).toBe('safe');
    expect(assessDeviceMemory(600 * 1024 * 1024, 3).level).toBe('high-risk');
  });
});
