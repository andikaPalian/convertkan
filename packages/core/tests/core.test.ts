// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it, vi } from 'vitest';
import {
  ConverterRegistry,
  assessDeviceMemory,
  compressToTargetSize,
  detectFormatFromBytes,
  findConversionRoute,
  type Converter,
} from '../src';

describe('detectFormatFromBytes', () => {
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
  });

  it('detects SVG via text inspection', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectFormatFromBytes(svg, 'icon.svg')).toMatchObject({
      id: 'svg',
      confidence: 'text',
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
});

describe('assessDeviceMemory', () => {
  it('classifies safe vs high-risk payloads', () => {
    expect(assessDeviceMemory(10 * 1024 * 1024, 3).level).toBe('safe');
    expect(assessDeviceMemory(600 * 1024 * 1024, 3).level).toBe('high-risk');
  });
});
