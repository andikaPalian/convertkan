// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { expect, test } from '@playwright/test';

test('receives files via the installed share action offline without a server POST', async ({ page, context }) => {
  await page.goto('/en', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const action = await page.evaluate(async () => (await (await fetch('/manifest.webmanifest')).json()).share_target.action);
  await context.setOffline(true);
  await page.evaluate((path) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = path;
    form.enctype = 'multipart/form-data';
    const input = document.createElement('input');
    input.name = 'files';
    input.multiple = true;
    input.type = 'file';
    form.append(input);
    document.body.append(form);
  }, action);
  await page.locator('input[name=files]').last().setInputFiles(['one.txt', 'two.txt'].map((name) => ({
    name, mimeType: 'text/plain', buffer: Buffer.from('local-only-canary'),
  })));
  await page.locator('input[name=files]').last().evaluate((input: HTMLInputElement) => input.form!.submit());
  await expect(page.getByText('one.txt')).toBeVisible();
  await expect(page.getByText('two.txt')).toBeVisible();
  await expect(page).toHaveURL(/\/en$/);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByText('one.txt')).toHaveCount(0);
});

test('redirects shared files to /id when user is browsing in Indonesian', async ({ page, context }) => {
  await page.goto('/id', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const action = await page.evaluate(async () => (await (await fetch('/manifest.webmanifest')).json()).share_target.action);
  await context.setOffline(true);
  await page.evaluate((path) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = path;
    form.enctype = 'multipart/form-data';
    const input = document.createElement('input');
    input.name = 'files';
    input.type = 'file';
    form.append(input);
    document.body.append(form);
  }, action);
  await page.locator('input[name=files]').last().setInputFiles({
    name: 'berkas-id.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('halo convertkan'),
  });
  await page.locator('input[name=files]').last().evaluate((input: HTMLInputElement) => input.form!.submit());
  await expect(page).toHaveURL(/\/id$/);
  await expect(page.getByText('berkas-id.txt')).toBeVisible();
});
