// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { expect, test } from '@playwright/test';

test('home page loads and never uploads files over the network', async ({ page }) => {
  const uploadRequests: string[] = [];

  page.on('request', (request) => {
    const method = request.method();
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      uploadRequests.push(`${method} ${request.url()}`);
    }
  });

  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('100% Local');

  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({
    name: 'sample.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello convertkan local test'),
  });

  await expect(page.getByText('sample.txt')).toBeVisible();
  expect(uploadRequests).toEqual([]);
});
