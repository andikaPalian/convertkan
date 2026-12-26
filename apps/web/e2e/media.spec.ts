// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const FFMPEG_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm';
const FFMPEG_WASM_PATH = resolve(
  import.meta.dirname,
  '../../../packages/converters/node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
);

interface GifEncModule {
  GIFEncoder(): {
    writeFrame(
      indices: Uint8Array,
      width: number,
      height: number,
      options: { palette: number[][]; delay: number; repeat: number },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  quantize(pixels: Uint8ClampedArray, colors: number): number[][];
  applyPalette(pixels: Uint8ClampedArray, palette: number[][]): Uint8Array;
}

const require = createRequire(import.meta.url);
const { GIFEncoder, applyPalette, quantize } = require(
  '../../../packages/converters/node_modules/gifenc/dist/gifenc.js',
) as GifEncModule;

const requests = new WeakMap<object, string[]>();

test.beforeEach(async ({ context, baseURL }) => {
  const unexpected: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const isPinnedFfmpegWasm = url.href === FFMPEG_WASM_URL && request.method() === 'GET';
    if (
      (!isPinnedFfmpegWasm && url.origin !== baseURL) ||
      !['GET', 'HEAD'].includes(request.method()) ||
      request.postDataBuffer() ||
      url.href.includes('local-only-canary')
    ) {
      unexpected.push(request.method() + ' ' + url.href);
    }
  });
  requests.set(context, unexpected);
});

test.afterEach(async ({ context }) => {
  expect(requests.get(context)).toEqual([]);
});

function makeWavBuffer(durationSec = 2.0, sampleRate = 8000): Buffer {
  const sampleCount = Math.round(durationSec * sampleRate);
  const dataBytes = sampleCount * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 14000);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

function makeAnimatedGifBuffer(frames = 10, size = 64): Buffer {
  const gif = GIFEncoder();
  for (let f = 0; f < frames; f += 1) {
    const pixels = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4;
        const active = (x + f * 6) % size < size / 2;
        pixels[i] = active ? 245 : 32;
        pixels[i + 1] = active ? 190 : 80;
        pixels[i + 2] = active ? 60 : 180;
        pixels[i + 3] = 255;
      }
    }
    const palette = quantize(pixels, 32);
    gif.writeFrame(applyPalette(pixels, palette), size, size, {
      palette,
      delay: 100,
      repeat: 0,
    });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

test('trims WAV audio locally and offline without uploading', async ({ page, context }) => {
  const wav = makeWavBuffer(2.0, 8000);
  await page.goto('/en', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  await page.goto('/en/convert/audio', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: wav,
  });

  await expect(page.getByText('Media Preview & Info')).toBeVisible();
  await expect(page.getByText('0:02.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('audio')).toHaveCount(1);

  await page.getByLabel('Audio Format').click();
  await page.getByRole('option', { name: /^WAV\b/i }).click();
  await page.getByLabel('Trim start (s)').fill('0.2');
  await page.getByLabel('Trim end (s)').fill('1.0');
  await page.getByRole('button', { name: 'Process Locally' }).click();

  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('local-only-canary.wav', { exact: false }).last()).toBeVisible();
  await expect(page.locator('audio')).toHaveCount(2);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const dl = await download;
  expect(dl.suggestedFilename()).toBe('local-only-canary.wav');
  expect(await dl.failure()).toBeNull();

  await context.setOffline(true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: wav,
  });
  await expect(page.getByText('0:02.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByLabel('Audio Format').click();
  await page.getByRole('option', { name: /^WAV\b/i }).click();
  await page.getByLabel('Trim end (s)').fill('0.8');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 15000 });
});

test('opt-in downloads ffmpeg.wasm once, encodes MP3, and encodes FLAC offline from cache', async ({
  page,
  context,
  browserName,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  const wasmBytes = readFileSync(FFMPEG_WASM_PATH);
  let wasmFetchCount = 0;
  await context.route(FFMPEG_WASM_URL, async (route) => {
    wasmFetchCount += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/wasm',
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      },
      body: wasmBytes,
    });
  });

  await page.goto('/en', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.goto('/en/convert/audio', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: makeWavBuffer(1.0, 8000),
  });
  await expect(page.getByText('0:01.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByLabel('Audio Format').click();
  await page.getByRole('option', { name: /^MP3\b/i }).click();

  const optInBtn = page.getByRole('button', { name: 'Download ffmpeg.wasm (~7 MB) & Process' });
  await expect(optInBtn).toBeVisible();
  expect(wasmFetchCount).toBe(0);

  await optInBtn.click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 30000 });
  if (browserName !== 'webkit') {
    expect(wasmFetchCount).toBe(1);
  }
  await expect(page.getByText('local-only-canary.mp3', { exact: false }).last()).toBeVisible();
  await expect(page.locator('audio')).toHaveCount(2);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const dl = await download;
  expect(dl.suggestedFilename()).toBe('local-only-canary.mp3');
  expect(await dl.failure()).toBeNull();

  // Remove route mocks before going offline so Firefox keeps serving through its Service Worker.
  await context.unrouteAll({ behavior: 'wait' });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: makeWavBuffer(1.0, 8000),
  });
  await expect(page.getByText('0:01.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByLabel('Audio Format').click();
  await page.getByRole('option', { name: /^FLAC\b/i }).click();
  const cachedBtn = page.getByRole('button', { name: 'Process Locally' });
  await expect(cachedBtn).toBeVisible();
  await cachedBtn.click();
  await expect(page.getByText('local-only-canary.flac', { exact: false }).last()).toBeVisible({
    timeout: 30000,
  });
  if (browserName !== 'webkit') {
    expect(wasmFetchCount).toBe(1);
  }
  expect(pageErrors).toEqual([]);
});

test('blocks tampered ffmpeg.wasm bytes via SHA-256 integrity verification', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Playwright WebKit does not intercept dedicated Web Worker fetch() via context.route.',
  );
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await context.route(FFMPEG_WASM_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/wasm',
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      },
      body: Buffer.from('tampered-wasm-bytes'),
    });
  });

  await page.goto('/en/convert/audio', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: makeWavBuffer(1.0, 8000),
  });
  await expect(page.getByText('0:01.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByLabel('Audio Format').click();
  await page.getByRole('option', { name: /^MP3\b/i }).click();
  await page.getByRole('button', { name: 'Download ffmpeg.wasm (~7 MB) & Process' }).click();

  await expect(page.getByRole('alert')).toContainText(/SHA-256|verifikasi/i, { timeout: 15000 });
  expect(pageErrors).toEqual([]);
});

test('runs GIF -> Video -> GIF and target-size video compression when WebCodecs is available', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  const gif = makeAnimatedGifBuffer(10, 64);
  await page.goto('/en/convert/gif-to-mp4', { waitUntil: 'networkidle' });
  const supportsGifToWebm = await page.evaluate(async () => {
    if (typeof VideoEncoder === 'undefined' || typeof ImageDecoder === 'undefined') return false;
    try {
      const vp8 = await VideoEncoder.isConfigSupported({
        codec: 'vp8',
        width: 64,
        height: 64,
        bitrate: 300_000,
      });
      if (vp8.supported) return true;
      const vp9 = await VideoEncoder.isConfigSupported({
        codec: 'vp09.00.10.08',
        width: 64,
        height: 64,
        bitrate: 300_000,
      });
      return Boolean(vp9.supported);
    } catch {
      return false;
    }
  });

  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.gif',
    mimeType: 'image/gif',
    buffer: gif,
  });
  await page.getByLabel('Output Format').click();
  await page.getByRole('option', { name: /^WEBM$/i }).click();

  if (!supportsGifToWebm) {
    await expect(
      page.getByRole('button', { name: 'Download ffmpeg.wasm (~7 MB) & Process' }),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
    return;
  }

  await page.getByRole('button', { name: 'Process Locally' }).click();

  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 25000 });
  await expect(page.locator('video')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const webmPath = await (await download).path();
  expect(webmPath).toBeTruthy();

  await page.goto('/en/convert/video-to-gif', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(webmPath!);
  await expect(page.getByText('0:01.0', { exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 25000 });
  await expect(page.locator('main img')).toHaveCount(1);
  await expect(page.getByText('.gif', { exact: false }).last()).toBeVisible();

  await page.goto('/en/compress/video', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(webmPath!);
  await page.getByLabel('Output Format').click();
  await page.getByRole('option', { name: /^WEBM$/i }).click();
  await page.getByLabel('Target max (MB)').fill('1');
  await page.getByLabel('Rotate').click();
  await page.getByRole('option', { name: '90°' }).click();
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 25000 });
  await expect(page.locator('video')).toHaveCount(2);
  expect(pageErrors).toEqual([]);
});

test('exposes Video & Audio tools, Discord preset, and clean mobile layout', async ({ page }) => {
  await page.goto('/en', { waitUntil: 'networkidle' });
  await expect(page.getByText('Phase 2')).toHaveCount(0);
  await page.getByRole('button', { name: 'Video & Audio' }).click();
  await expect(page.getByRole('link', { name: 'Compress Video' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Discord.*20 MB/i }).first()).toBeVisible();

  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.wav',
    mimeType: 'audio/wav',
    buffer: makeWavBuffer(1.0, 8000),
  });
  await expect(page.getByRole('link', { name: 'Convert Audio', exact: true })).toBeVisible();

  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of [
    '/id/compress/video',
    '/id/convert/video-to-gif',
    '/id/convert/audio',
    '/id/presets/discord-upload-20mb',
  ]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.+/);
    const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
    expect(new URL(canonical!).pathname).toBe(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    for (const button of await page.getByRole('button').all()) {
      await expect(button).toHaveAccessibleName(/.+/);
    }
  }
});
