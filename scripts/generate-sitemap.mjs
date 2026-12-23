// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const clientDir = resolve(process.cwd(), 'build', 'client');
const siteUrl = (process.env.VITE_SITE_URL || 'https://convertkan.com').replace(/\/+$/, '');

if (!existsSync(clientDir)) {
  console.error(`Build output directory not found: ${clientDir}`);
  process.exit(1);
}

function collectHtmlRoutes(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      collectHtmlRoutes(full, out);
      continue;
    }
    if (entry === 'index.html') {
      const rel = relative(clientDir, dir).replaceAll('\\', '/');
      out.push(rel ? `/${rel}` : '/');
    }
  }
  return out;
}

const routes = collectHtmlRoutes(clientDir).sort();
const lastmod = new Date().toISOString().slice(0, 10);

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...routes.map(
    (route) =>
      `  <url>\n    <loc>${siteUrl}${route}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
  ),
  '</urlset>',
  '',
].join('\n');

const outFile = join(clientDir, 'sitemap.xml');
writeFileSync(outFile, xml, 'utf8');
console.log(`Generated sitemap.xml with ${routes.length} routes at ${outFile}`);
