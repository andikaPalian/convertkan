// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const FIXTURE_PDF = resolve(
  import.meta.dirname,
  '../../../packages/converters/__fixtures__/pdf/sample-multi-page.pdf',
);

test('home page hydrates cleanly under CSP and never uploads files', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const uploadRequests: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (request) => {
    const method = request.method();
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      uploadRequests.push(`${method} ${request.url()}`);
    }
  });

  await page.goto('/en', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('100% Local');

  const pdfTab = page.getByRole('button', { name: 'PDF', exact: true });
  await expect(pdfTab).toHaveAttribute('aria-pressed', 'false');
  await pdfTab.click();
  await expect(pdfTab).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Toggle color theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({
    name: 'sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello convertkan local test'),
  });

  await expect(page.getByText('sample.txt')).toBeVisible();
  expect(uploadRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('extracts PDF text locally from fixture without uploading', async ({ page }) => {
  const uploadRequests: string[] = [];
  page.on('request', (req) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method())) {
      uploadRequests.push(`${req.method()} ${req.url()}`);
    }
  });

  await page.goto('/en/convert/pdf-to-txt', { waitUntil: 'networkidle' });
  await page.locator('input[type="file"]').first().setInputFiles(FIXTURE_PDF);
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('Convertkan Page 1');
  expect(uploadRequests).toEqual([]);
});

test('converts JSON to CSV locally', async ({ page }) => {
  await page.goto('/en/convert/json-to-csv', { waitUntil: 'networkidle' });
  await page.locator('textarea').fill('[{"name":"Alice","role":"Dev"},{"name":"Bob","role":"QA"}]');
  await page.getByRole('button', { name: 'Process Locally' }).click();
  await expect(page.locator('pre')).toContainText('name,role');
  await expect(page.locator('pre')).toContainText('Alice,Dev');
});

test('exposes static compliance, PWA, and SEO endpoints', async ({ request, page }) => {
  for (const path of [
    '/en/licenses',
    '/en/privacy',
    '/id',
    '/manifest.webmanifest',
    '/sw.js',
    '/sitemap.xml',
  ]) {
    const res = await request.get(path);
    expect(res.status(), `Expected 200 for ${path}`).toBe(200);
  }

  await page.goto('/en', { waitUntil: 'networkidle' });
  await expect(page.locator('footer a', { hasText: 'Source code' })).toBeVisible();
});
