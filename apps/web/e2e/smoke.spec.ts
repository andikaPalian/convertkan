// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const { strToU8, zipSync } = require(
  '../../../packages/converters/node_modules/fflate/lib/node.cjs',
) as {
  strToU8: (text: string) => Uint8Array;
  zipSync: (files: Record<string, Uint8Array>) => Uint8Array;
};

const requests = new WeakMap<object, string[]>();

test.beforeEach(async ({ context, baseURL }) => {
  const unexpected: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (url.origin !== baseURL || !['GET', 'HEAD'].includes(request.method()) ||
        request.postDataBuffer() || url.href.includes('local-only-canary')) {
      unexpected.push(request.method() + ' ' + url.href);
    }
  });
  requests.set(context, unexpected);
});

test.afterEach(async ({ context }) => {
  expect(requests.get(context)).toEqual([]);
});

const FIXTURE_PDF = resolve(
  import.meta.dirname,
  '../../../packages/converters/__fixtures__/pdf/sample-multi-page.pdf',
);

test('home page hydrates cleanly under CSP and never uploads files', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const response = await page.goto('/en', { waitUntil: 'networkidle' });
  const csp = response?.headers()['content-security-policy'] ?? '';
  const scriptSrc = csp
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('script-src '));
  expect(scriptSrc, 'CSP header must define script-src').toBeTruthy();
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  const homeJsonLd = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(homeJsonLd).toBeTruthy();
  const parsedHomeJsonLd = JSON.parse(homeJsonLd!) as { '@graph': Array<{ '@type': string }> };
  expect(parsedHomeJsonLd['@graph'].some((item) => item['@type'] === 'WebApplication')).toBe(true);
  expect(parsedHomeJsonLd['@graph'].some((item) => item['@type'] === 'FAQPage')).toBe(true);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('100% Local');

  const pdfTab = page.getByRole('button', { name: 'PDF', exact: true });
  await expect(pdfTab).toHaveAttribute('aria-pressed', 'false');
  await pdfTab.click();
  await expect(pdfTab).toHaveAttribute('aria-pressed', 'true');

  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#EDEAE1');
  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#141413');

  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({
    name: 'sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello convertkan local test'),
  });

  await expect(page.getByText('sample.txt')).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('extracts PDF text locally from fixture without uploading', async ({ page }) => {

  await page.goto('/en/convert/pdf-to-txt', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('Convertkan Page 1');
});

test('root path opens Home directly without an EN/ID splash picker', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('link', { name: 'Bahasa Indonesia', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'English', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/(en|id)$/);
});

test('home tool search filters live, handles empty results, and expands FAQ', async ({ page }) => {
  await page.goto('/en', { waitUntil: 'networkidle' });
  const searchInput = page.getByRole('searchbox', { name: 'Search tools or presets' });
  await searchInput.fill('ktp');
  await expect(page.getByRole('link', { name: /ID Watermark/i }).first()).toBeVisible();

  await searchInput.fill('zzzznotatool');
  await expect(page.getByText('No tools matched "zzzznotatool".')).toBeVisible();
  await page.getByRole('button', { name: 'Reset search' }).click();
  await expect(page.getByRole('heading', { name: 'Popular tasks' })).toBeVisible();

  const faqButton = page.locator('#faq button[aria-expanded]').first();
  await expect(faqButton).toHaveAttribute('aria-expanded', 'false');
  await faqButton.click();
  await expect(faqButton).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#faq-panel-0')).toBeVisible();

  const expandPdf = page.getByRole('button', { name: /Show \d+ more PDF tools/i });
  await expect(expandPdf).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#categories').getByRole('link', { name: /Protect PDF/i })).toBeHidden();
  await expandPdf.click();
  await expect(page.getByRole('button', { name: /Show fewer PDF tools/i })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.locator('#categories').getByRole('link', { name: /Protect PDF/i })).toBeVisible();
});

test('global navbar mega menu, Ctrl+K quick search, and mobile drawer work smoothly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en', { waitUntil: 'networkidle' });

  const convertTrigger = page.locator('header').getByRole('button', { name: 'Convert', exact: true });
  await expect(convertTrigger).toHaveAttribute('aria-expanded', 'false');
  await convertTrigger.click();
  await expect(convertTrigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#mega-menu-convert').getByRole('link', { name: /HEIC to JPG/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(convertTrigger).toHaveAttribute('aria-expanded', 'false');

  await page.locator('header').getByRole('button', { name: 'Search tools' }).click();
  const quickInput = page.getByRole('dialog').getByRole('searchbox');
  await quickInput.fill('ocr');
  await expect(page.getByRole('dialog').getByRole('link', { name: /OCR · Searchable PDF/i })).toBeVisible();
  await quickInput.press('Enter');
  await expect(page).toHaveURL(/\/en\/tools\/ocr$/);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/en', { waitUntil: 'networkidle' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  const drawer = page.locator('#mobile-nav-drawer');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Compress' }).click();
  await expect(drawer.getByRole('link', { name: 'Compress PDF', exact: true })).toBeVisible();
});

test('shows PWA Install App button on beforeinstallprompt and hides after accept', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en', { waitUntil: 'networkidle' });

  await page.evaluate(() => {
    const win = window as unknown as { __installPrompted?: number };
    win.__installPrompted = 0;
    const evt = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
    };
    evt.prompt = async () => {
      win.__installPrompted = (win.__installPrompted ?? 0) + 1;
    };
    evt.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    window.dispatchEvent(evt);
  });

  const navInstall = page.locator('header').getByRole('button', { name: 'Install App' });
  await expect(navInstall).toBeVisible();

  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  const drawerInstall = page.locator('#mobile-nav-drawer').getByRole('button', { name: /Install App/i });
  await expect(drawerInstall).toBeVisible();
  await drawerInstall.click();

  expect(await page.evaluate(() => (window as unknown as { __installPrompted?: number }).__installPrompted)).toBe(1);
  await expect(navInstall).toHaveCount(0);
});

test('converts JSON to CSV locally', async ({ page }) => {
  await page.goto('/en/convert/json-to-csv', { waitUntil: 'networkidle' });
  await page.locator('textarea').fill('[{"name":"Alice","role":"Dev"},{"name":"Bob","role":"QA"}]');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('name,role');
  await expect(page.locator('pre')).toContainText('Alice,Dev');
  const postSupport = page.locator('aside', { hasText: 'Free with no ads or daily limits' });
  await expect(postSupport.getByRole('link', { name: 'Saweria' })).toBeVisible();
  await expect(postSupport.getByRole('link', { name: 'Yapp' })).toBeVisible();
});

test('exposes static compliance, PWA, and SEO endpoints', async ({ request, page }) => {
  for (const path of [
    '/en/licenses',
    '/en/privacy',
    '/en/tools/watermark-id',
    '/en/tools/ocr',
    '/en/convert/spreadsheet',
    '/en/convert/data',
    '/en/convert/docx',
    '/id',
    '/id/tools/watermark-id',
    '/id/tools/ocr',
    '/id/convert/spreadsheet',
    '/id/convert/data',
    '/id/convert/docx',
    '/manifest.webmanifest',
    '/icon-192.png',
    '/icon-512.png',
    '/icon-maskable-512.png',
    '/apple-touch-icon.png',
    '/sw.js',
    '/sitemap.xml',
  ]) {
    const res = await request.get(path);
    expect(res.status(), `Expected 200 for ${path}`).toBe(200);
  }

  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.icons.some((icon: { sizes: string; type: string }) => icon.sizes === '192x192' && icon.type === 'image/png')).toBe(true);
  expect(manifest.icons.some((icon: { sizes: string; type: string }) => icon.sizes === '512x512' && icon.type === 'image/png')).toBe(true);
  expect(manifest.icons.some((icon: { purpose: string; type: string }) => icon.purpose === 'maskable' && icon.type === 'image/png')).toBe(true);

  await page.goto('/en', { waitUntil: 'networkidle' });
  const source = page.locator('footer a', { hasText: 'Source code' });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', /\/tree\/[0-9a-f]{7,40}$/);
  const saweria = page.locator('footer a', { hasText: 'Saweria' });
  await expect(saweria).toHaveAttribute('href', 'https://saweria.co/andikaPalian');
  await expect(saweria).toHaveAttribute('rel', 'noopener noreferrer');
  const yapp = page.locator('footer a', { hasText: 'Yapp' });
  await expect(yapp).toHaveAttribute('href', 'https://yapp.ink/andikaPalian');
  await expect(yapp).toHaveAttribute('rel', 'noopener noreferrer');
  const origin = new URL((await page.locator('link[rel=canonical]').getAttribute('href'))!).origin;
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Sitemap: ' + origin + '/sitemap.xml');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<loc>' + origin + '/id/compress/image</loc>');
  expect(sitemap).not.toContain('<loc>' + origin + '/</loc>');
});

test('converts a batch of 30 PNGs, downloads ZIP and reuses the image codec offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.goto('/en/convert/image', { waitUntil: 'networkidle' });
  const images = Array.from({ length: 30 }, (_, index) => ({
    name: 'local-only-canary-' + index + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==', 'base64'),
  }));
  const input = page.locator('input[type=file]').first();
  const run = page.getByRole('button', { name: 'Process Locally' });
  await input.setInputFiles(images);
  await run.click();
  await expect(page.getByText(/Ready to Download/)).toContainText('30', { timeout: 15000 });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download All (.ZIP)' }).click();
  const archive = await download;
  expect(archive.suggestedFilename()).toBe('convertkan-results.zip');
  expect(await archive.failure()).toBeNull();
  expect(await page.evaluate(async () => {
    const keys = await (await caches.open((await caches.keys()).find((key) => key.startsWith('convertkan-'))!)).keys();
    return keys.some((key) => key.url.includes('mozjpeg_enc') && key.url.endsWith('.wasm'));
  })).toBe(true);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'networkidle' });
  await input.setInputFiles(images[0]!);
  await expect(page.getByRole('button', { name: 'Remove local-only-canary-0.png' })).toBeVisible();
  await run.click();
  await expect(page.getByText(/Ready to Download/)).toContainText('1');
});

test('creates and extracts a batch ZIP locally', async ({ page }) => {
  await page.goto('/en/tools/zip', { waitUntil: 'networkidle' });
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles(Array.from({ length: 30 }, (_, i) => ({
    name: 'local-only-canary-' + i + '.txt', mimeType: 'text/plain', buffer: Buffer.from('local-only-canary'),
  })));
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('archive.zip')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const path = await (await download).path();
  await page.reload({ waitUntil: 'networkidle' });
  await input.setInputFiles(path);
  await expect(page.getByText('ZIP', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toContainText('30', { timeout: 15000 });
});

test('warns about a signature after the first 512 KiB', async ({ page }) => {
  await page.goto('/en/compress/pdf', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'signed.pdf', mimeType: 'application/pdf',
    buffer: Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(524276), Buffer.from('/ByteRange [0 1 2 3] /SubFilter /adbe.pkcs7.detached')]),
  });
  await expect(page.getByText('Digital signature detected')).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('Digital signature detected')).toHaveCount(0);
  await page.locator('input[type=file]').first().setInputFiles(FIXTURE_PDF);
  await expect(page.getByRole('button', { name: 'Process Locally' })).toBeEnabled();
  await expect(page.getByText('Digital signature detected')).toHaveCount(0);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('sample-multi-page-compressed.pdf')).toBeVisible();
});

test('reloads a visited tool and processes data offline', async ({ page, context }) => {
  await page.goto('/en', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.goto('/en/convert/json-to-csv', { waitUntil: 'networkidle' });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('textarea').fill('[{"name":"local-only-canary"}]');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('local-only-canary');
  await page.goto('/id', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('input[type=file]').first()).toBeAttached();
  await page.goto('/id/privacy', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('h1')).toContainText(/privasi/i);
});

test('mobile pages have named controls, localized SEO and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of [
    '/id',
    '/id/compress/image',
    '/id/licenses',
    '/id/privacy',
    '/id/tools/watermark-id',
    '/id/convert/spreadsheet',
    '/id/convert/data',
    '/id/convert/docx',
    '/id/tools/ocr',
  ]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.+/);
    const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
    expect(new URL(canonical!).pathname).toBe(path);
    await expect(page.locator('link[hreflang=en]')).toHaveAttribute('href', canonical!.replace('/id', '/en'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    for (const button of await page.getByRole('button').all()) {
      await expect(button).toHaveAccessibleName(/.+/);
    }
  }
});

test('converts subtitles without sending text to the network', async ({ page }) => {
  await page.goto('/en/convert/srt-to-vtt', { waitUntil: 'networkidle' });
  await page.locator('textarea').fill('1\n00:00:01,000 --> 00:00:03,000\nlocal-only-canary');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('WEBVTT');
  await expect(page.locator('pre')).toContainText('local-only-canary');
});

test('renders each page through the PDF registry adapter', async ({ page }) => {
  await page.goto('/en/convert/pdf-to-jpg', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('sample-multi-page-page-3.jpg')).toBeVisible({ timeout: 15000 });
});

test('converts DOCX to HTML inside a sandboxed iframe with zero errors and uploads', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const docxBytes = zipSync({
    'word/document.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' +
        '<w:r><w:t>Local DOCX Preview</w:t></w:r></w:p></w:body></w:document>',
    ),
  });

  await page.goto('/en/convert/docx', { waitUntil: 'networkidle' });
  await page.getByLabel('Output format').click();
  await page.getByRole('option', { name: /HTML/i }).click();
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(docxBytes),
  });
  await page.getByRole('button', { name: 'Process Locally' }).click();

  const previewFrame = page.locator('iframe[sandbox=""]');
  await expect(previewFrame).toBeVisible({ timeout: 10000 });
  await expect(previewFrame).toHaveAttribute('srcdoc', /<h1>Local DOCX Preview<\/h1>/);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('converts JSON to YAML and CSV to XLSX locally without uploading', async ({ page }) => {
  await page.goto('/en/convert/data', { waitUntil: 'networkidle' });
  await page.locator('textarea').fill('{"name":"Convertkan","local":true}');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('name: Convertkan');
  await expect(page.locator('pre')).toContainText('local: true');

  await page.goto('/en/convert/spreadsheet', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,score\nAlice,95\nBob,88\n'),
  });
  await expect(page.getByText('Alice')).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('local-only-canary.xlsx')).toBeVisible({ timeout: 10000 });
});

test('watermarks an ID image locally, records metadata history, and clears it in one click', async ({ page }) => {
  await page.goto('/id/tools/watermark-id', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Verifikasi Bank' }).click();
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary-ktp.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'Proses Sekarang (Lokal)' }).click();
  await expect(page.getByText('local-only-canary-ktp-watermarked.jpg')).toBeVisible({
    timeout: 15000,
  });

  await page.goto('/id', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Riwayat Lokal' })).toBeVisible();
  await expect(page.getByText('local-only-canary-ktp.png')).toBeVisible();
  await page.getByRole('button', { name: 'Hapus Semua' }).click();
  await expect(page.getByText('local-only-canary-ktp.png')).toHaveCount(0);
});

test('converts Markdown to PDF, PDF to Markdown/DOCX, DOCX to PDF, and respects SEO pair defaults', async ({ page }) => {
  await page.goto('/en/convert/markdown-to-pdf', { waitUntil: 'networkidle' });
  await page.locator('textarea').fill('# Local Report\n\nGenerated in browser.');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('document.pdf')).toBeVisible({ timeout: 10000 });

  await page.goto('/en/convert/pdf-to-markdown', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('Convertkan Page 1', { timeout: 15000 });
  await expect(page.getByText('sample-multi-page.md')).toBeVisible();

  await page.goto('/en/convert/pdf-to-docx', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('sample-multi-page.docx')).toBeVisible({ timeout: 15000 });

  await page.goto('/en/convert/png-to-jpg', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'jpg', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/en/convert/mp4-to-mp3', { waitUntil: 'networkidle' });
  await expect(page.getByLabel('Audio Format')).toContainText('MP3');

  await page.setViewportSize({ width: 360, height: 800 });
  for (const route of ['/id/pdf/sign', '/id/tools/edit-image', '/id/convert/image-to-gif', '/id/convert/docx-to-pdf']) {
    await page.goto(route, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
  }
});

test('mobile CustomSelect opens bottom sheet and Web Share button invokes navigator.share', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    const shared: Array<{ title?: string; fileCount: number }> = [];
    (window as unknown as { __sharedCalls?: typeof shared }).__sharedCalls = shared;
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data?: { files?: File[] }) => Boolean(data?.files && data.files.length > 0),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data?: { title?: string; files?: File[] }) => {
        shared.push({ title: data?.title, fileCount: data?.files?.length ?? 0 });
      },
    });
  });

  await page.goto('/en/convert/docx', { waitUntil: 'networkidle' });
  await page.getByLabel('Output format').click();
  await expect(page.getByRole('listbox')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('option', { name: /HTML/i }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.getByLabel('Output format')).toContainText('HTML');

  await page.goto('/en/convert/image', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await page.getByRole('button', { name: 'Jump to settings' }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText(/Ready to Download/)).toBeVisible({ timeout: 15000 });
  const shareBtn = page.getByRole('button', { name: 'Share', exact: true });
  await expect(shareBtn).toBeVisible();
  await shareBtn.click();
  expect(
    await page.evaluate(
      () => (window as unknown as { __sharedCalls?: Array<{ fileCount: number }> }).__sharedCalls,
    ),
  ).toEqual([expect.objectContaining({ fileCount: 1 })]);

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopShareBtn = page.getByRole('button', { name: 'Share', exact: true });
  await expect(desktopShareBtn).toBeVisible();
  await desktopShareBtn.click();
  expect(
    await page.evaluate(
      () => (window as unknown as { __sharedCalls?: Array<{ fileCount: number }> }).__sharedCalls,
    ),
  ).toEqual([
    expect.objectContaining({ fileCount: 1 }),
    expect.objectContaining({ fileCount: 1 }),
  ]);
});

test('mobile signature pad supports undo and edit-image exposes direct crop box', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });

  await page.goto('/en/pdf/sign', { waitUntil: 'networkidle' });
  await expect(page.locator('#ck-mobile-splash')).toHaveCount(0, { timeout: 3500 });
  const undoBtn = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(undoBtn).toBeDisabled();
  const pad = page.getByLabel('Signature drawing pad');
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 24, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.up();
  await expect(undoBtn).toBeEnabled();
  await undoBtn.click();
  await expect(undoBtn).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.goto('/en/tools/edit-image', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'local-only-canary.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvEeAAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(page.getByTestId('direct-crop-box')).toBeVisible({ timeout: 10000 });
  const fineTuneBtn = page.getByRole('button', { name: 'Fine-tune (%)' });
  await expect(fineTuneBtn).toHaveAttribute('aria-expanded', 'false');
  await fineTuneBtn.click();
  await expect(fineTuneBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel(/Width/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('long filenames do not break mobile layout in organize board or across routes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const longName = 'ICSHS 2026 Rundown and Oral Presentation Schedule Very Long Filename.pdf';

  await page.goto('/id/pdf/organize', { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles({
    name: longName,
    mimeType: 'application/pdf',
    buffer: (await import('node:fs')).readFileSync(FIXTURE_PDF),
  });
  await expect(page.getByText('#1', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('#2', { exact: true })).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '/id/pdf/organize').toBe(true);

  for (const label of ['Putar Semua', 'Ganti PDF', 'Reset', 'Bersihkan']) {
    const box = await page.getByRole('button', { name: label, exact: true }).boundingBox();
    expect(box, `toolbar button ${label}`).toBeTruthy();
    expect(box!.x + box!.width, `toolbar button ${label} right edge`).toBeLessThanOrEqual(361);
  }
  const secondTile = page.getByRole('listitem').nth(1);
  const tileBox = await secondTile.boundingBox();
  expect(tileBox).toBeTruthy();
  expect(tileBox!.x + tileBox!.width, 'organize page #2 right edge').toBeLessThanOrEqual(361);

  for (const route of ['/id', '/id/compress/pdf', '/id/tools/watermark-id', '/id/pdf/merge']) {
    const link = page.locator(`a[href="${route}"]`).first();
    if ((await link.count()) > 0 && (await link.isVisible())) {
      await link.click();
    } else {
      await page.goto(route, { waitUntil: 'networkidle' });
    }
    await page.waitForURL(new RegExp(`${route.replace(/\//g, '\\/')}$`));
    if (route === '/id') {
      await expect(page.getByText(longName)).toBeVisible({ timeout: 10000 });
    } else {
      await expect(page.getByRole('button', { name: 'Proses Sekarang (Lokal)' })).toBeAttached({
        timeout: 10000,
      });
    }
    await expect(page.locator('h1')).toHaveCount(1);
    const metrics = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const rect = h1 ? h1.getBoundingClientRect() : null;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        h1Right: rect ? rect.right : null,
      };
    });
    expect(metrics.h1Right, `${route} h1`).not.toBeNull();
    expect(metrics.h1Right!, `${route} h1 right edge`).toBeLessThanOrEqual(361);
    expect(metrics.scrollWidth, route).toBeLessThanOrEqual(metrics.innerWidth);
  }
});

test('mobile splash screen plays once per session, skips desktop, and leaves zero errors', async ({ browser, baseURL }) => {
  const desktopContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto('/en', { waitUntil: 'networkidle' });
  await expect(desktopPage.locator('#ck-mobile-splash')).toHaveCount(0);
  await desktopContext.close();

  const mobileContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  mobilePage.on('pageerror', (err) => pageErrors.push(String(err)));
  mobilePage.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await mobilePage.goto('/id', { waitUntil: 'networkidle' });
  await expect
    .poll(() => mobilePage.evaluate(() => window.sessionStorage.getItem('convertkan-splash-seen')))
    .toBe('1');
  await expect(mobilePage.locator('#ck-mobile-splash')).toHaveCount(0, { timeout: 3500 });
  expect(await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await mobilePage.goto('/id/privacy', { waitUntil: 'networkidle' });
  await expect(mobilePage.locator('#ck-mobile-splash')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  await mobileContext.close();
});

test('emits BreadcrumbList JSON-LD, exposes cache manager, new presets, and SW update toast', async ({ page, request }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const presetRes = await request.get('/id/presets/tokopedia-product-photo');
  expect(presetRes.status()).toBe(200);

  await page.goto('/en/compress/pdf', { waitUntil: 'networkidle' });
  const toolJsonLd = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(toolJsonLd).toBeTruthy();
  const parsedToolJsonLd = JSON.parse(toolJsonLd!) as { '@graph': Array<{ '@type': string }> };
  expect(parsedToolJsonLd['@graph'].some((item) => item['@type'] === 'BreadcrumbList')).toBe(true);

  await page.goto('/en/privacy', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Local Storage & Offline Cache' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear All Offline Caches' })).toBeVisible();

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('ck-sw-update'));
  });
  const toast = page.getByRole('status').filter({ hasText: 'A new version of Convertkan is ready.' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(toast).toHaveCount(0);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('supports standalone PDF metadata cleaner, auto-router, camera capture, and live sign preview', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto('/en/pdf/clean-metadata', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('sample-multi-page-cleaned.pdf')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Metadata cleanup summary:')).toBeVisible();

  await page.goto('/en/convert/auto', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'table.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,score\nAlice,95\n'),
  });
  await page.getByLabel('Target format').click();
  await page.getByRole('option', { name: /XML/i }).click();
  await expect(page.getByText('Automatic conversion route')).toBeVisible();
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.getByText('table.xml')).toBeVisible({ timeout: 15000 });

  await page.goto('/en/tools/ocr', { waitUntil: 'networkidle' });
  await expect(page.locator('input[type="file"][capture="environment"]')).toHaveCount(1);

  await page.goto('/en/pdf/sign', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await expect(page.getByRole('img', { name: 'PDF page preview' })).toBeVisible({ timeout: 15000 });

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('organizes and rotates a PDF fully offline after visiting the tool page', async ({ page, context }) => {
  const pageErrors: string[] = [];
  const failedAssetUrls: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto('/en/pdf/organize', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    const cacheName = keys.find((key) => key.startsWith('convertkan-') && key !== 'convertkan-ocr-v1' && key !== 'convertkan-wasm-v1');
    if (!cacheName) return false;
    const entries = await (await caches.open(cacheName)).keys();
    const hasPdfWasmWorker = entries.some((req) => req.url.includes('pdf-wasm.worker'));
    const hasPdfJsWorker = entries.some((req) => req.url.includes('pdf.worker.min'));
    const hasPdfJsLib = entries.some((req) => /\/assets\/pdf-(?!engine-|ghostscript-|qpdf-|wasm\.)[^/]+\.js$/.test(req.url));
    return hasPdfWasmWorker && hasPdfJsWorker && hasPdfJsLib;
  });

  await context.setOffline(true);
  page.on('requestfailed', (req) => {
    if (/\.(js|mjs|wasm|css|woff2)(\?|$)/.test(req.url())) {
      failedAssetUrls.push(`${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
    }
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await expect(page.getByText('#1', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('#2', { exact: true })).toBeVisible({ timeout: 15000 });

  await page.getByRole('button', { name: 'Rotate page 1 90 degrees' }).click();
  await page.getByRole('button', { name: 'Process Locally' }).click();

  await expect(page.getByText('sample-multi-page-organized.pdf')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/PDF worker failed/i)).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  expect(failedAssetUrls).toEqual([]);
});

test('mobile organize PDF preview fills viewport and supports zoom, rotate, and navigation', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/en/pdf/organize', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await expect(page.getByText('#1', { exact: true })).toBeVisible({ timeout: 15000 });

  await page.getByRole('button', { name: 'Preview page 1' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const img = dialog.getByRole('img', { name: 'Preview of page 1' });
  await expect(img).toBeVisible();
  const initialBox = await img.boundingBox();
  expect(initialBox).toBeTruthy();
  expect(initialBox!.width).toBeGreaterThanOrEqual(300);

  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  await expect(dialog.getByRole('button', { name: 'Reset zoom' })).toHaveText('150%');
  const zoomedBox = await img.boundingBox();
  expect(zoomedBox).toBeTruthy();
  expect(zoomedBox!.width).toBeGreaterThan(initialBox!.width * 1.3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await dialog.getByRole('button', { name: 'Reset zoom' }).click();
  await expect(dialog.getByRole('button', { name: 'Reset zoom' })).toHaveText('100%');

  await dialog.getByRole('button', { name: 'Rotate 90 degrees' }).click();
  await expect(dialog.getByText('90°')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await dialog.getByRole('button', { name: 'Next page' }).click();
  await expect(dialog.getByText('#2 / 3')).toBeVisible();

  await dialog.getByRole('button', { name: 'Close preview' }).click();
  await expect(dialog).toHaveCount(0);
});
