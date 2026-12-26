// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const clientDir = resolve(process.cwd(), 'build', 'client');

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

const routes = collectHtmlRoutes(clientDir).filter((route) => route !== '/').sort();
// Read the built origin so Vite's .env and CI overrides also apply to static files.
const home = readFileSync(join(clientDir, 'en', 'index.html'), 'utf8');
const canonical = home.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
if (!canonical) throw new Error('Missing canonical URL on the English home page.');
const siteUrl = new URL(canonical).origin;
const robots = join(clientDir, 'robots.txt');
writeFileSync(robots, readFileSync(robots, 'utf8').replace(/^Sitemap: .*$/m, 'Sitemap: ' + siteUrl + '/sitemap.xml'));

// Precache prerendered route entry points. Large engines stay lazy until first use.
const assets = new Set(readdirSync(join(clientDir, 'assets'))
  .filter((name) => /^(local|signature)\.worker-.*\.js$/.test(name))
  .map((name) => '/assets/' + name));
const hash = createHash('sha256');
for (const route of routes) {
  const html = readFileSync(join(clientDir, route, 'index.html'), 'utf8');
  hash.update(html);
  for (const match of html.matchAll(/["'](\/assets\/[^"' ]+\.(?:css|js|woff2))["']/g)) {
    assets.add(match[1]);
  }
}
for (const extra of ['theme-init.js', 'manifest.webmanifest', 'icon-512.png', 'icon-192.png']) {
  const full = join(clientDir, extra);
  if (existsSync(full)) hash.update(readFileSync(full));
}
const worker = join(clientDir, 'sw.js');
const source = readFileSync(worker, 'utf8');
writeFileSync(worker, source
  .replace('__BUILD_ID__', hash.update(source).digest('hex').slice(0, 16))
  .replace('/* generated assets */', '...' + JSON.stringify([...assets])));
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
