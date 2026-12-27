// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const clientDir = resolve(process.cwd(), 'build', 'client');

if (!existsSync(clientDir)) {
  console.error(`Build output directory not found: ${clientDir}`);
  process.exit(1);
}

function collectHtmlFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      collectHtmlFiles(full, out);
      continue;
    }
    if (entry.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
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

// Externalize all non-empty inline <script> tags into deduplicated /assets/boot-<hash>.js
// so vercel.json can enforce script-src without 'unsafe-inline'.
const assetsDir = join(clientDir, 'assets');
mkdirSync(assetsDir, { recursive: true });
const writtenBootScripts = new Set();
const allHtmlFiles = collectHtmlFiles(clientDir);
const inlineScriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const isJsonLdScript = (attrs) => /\btype\s*=\s*["']application\/ld\+json["']/i.test(attrs);

for (const htmlFile of allHtmlFiles) {
  const original = readFileSync(htmlFile, 'utf8');
  let changed = false;
  const updated = original.replace(inlineScriptPattern, (fullMatch, attrs, body) => {
    if (/\bsrc\s*=/i.test(attrs) || isJsonLdScript(attrs) || body.trim().length === 0) {
      return fullMatch;
    }
    const id = createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 12);
    const scriptName = `boot-${id}.js`;
    if (!writtenBootScripts.has(scriptName)) {
      writeFileSync(join(assetsDir, scriptName), body, 'utf8');
      writtenBootScripts.add(scriptName);
    }
    changed = true;
    // Strip async so React 19 canHydrateInstance matches externalized module scripts instead of throwing #418.
    const cleanAttrs = attrs.replace(/\s+\basync(?:=(?:"[^"]*"|'[^']*'|[^\s>]*))?/gi, '');
    return `<script${cleanAttrs} src="/assets/${scriptName}"></script>`;
  });
  if (changed) {
    writeFileSync(htmlFile, updated, 'utf8');
  }
  // Fail build if any executable non-empty inline <script> survived externalization.
  for (const match of updated.matchAll(inlineScriptPattern)) {
    if (!/\bsrc\s*=/i.test(match[1]) && !isJsonLdScript(match[1]) && match[2].trim().length > 0) {
      throw new Error(`Remaining inline <script> detected in ${htmlFile}`);
    }
  }
}

console.log(`Externalized ${writtenBootScripts.size} unique inline boot scripts across ${allHtmlFiles.length} HTML files.`);

const routes = collectHtmlRoutes(clientDir).filter((route) => route !== '/').sort();
// Read the built origin so Vite's .env and CI overrides also apply to static files.
const home = readFileSync(join(clientDir, 'en', 'index.html'), 'utf8');
const canonical = home.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
if (!canonical) throw new Error('Missing canonical URL on the English home page.');
const siteUrl = new URL(canonical).origin;
const robots = join(clientDir, 'robots.txt');
writeFileSync(robots, readFileSync(robots, 'utf8').replace(/^Sitemap: .*$/m, 'Sitemap: ' + siteUrl + '/sitemap.xml'));

// Precache prerendered route entry points, externalized boot scripts, and pure-JS core/PDF workers.
// Heavy WASM engines (Ghostscript, QPDF, image codecs, ffmpeg, OCR) stay lazy until first use.
function addStaticJsClosure(fileName, assets, visited = new Set()) {
  if (visited.has(fileName)) return;
  visited.add(fileName);
  const fullPath = join(assetsDir, fileName);
  if (!existsSync(fullPath)) return;
  assets.add('/assets/' + fileName);
  const code = readFileSync(fullPath, 'utf8');
  for (const match of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.m?js)["']/g)) {
    addStaticJsClosure(match[1], assets, visited);
  }
}

const assets = new Set();
const visitedJs = new Set();
let hasPdfWasmWorker = false;
let hasPdfEngine = false;
for (const name of readdirSync(assetsDir)) {
  if (/^(inter|jetbrains-mono|plus-jakarta-sans)-latin-wght-normal-.*\.woff2$/.test(name)) {
    assets.add('/assets/' + name);
    continue;
  }
  if (!/^(local|signature|pdf-wasm)\.worker-.*\.js$/.test(name)) continue;
  addStaticJsClosure(name, assets, visitedJs);
  if (name.startsWith('pdf-wasm.worker-')) {
    hasPdfWasmWorker = true;
    const workerCode = readFileSync(join(assetsDir, name), 'utf8');
    for (const match of workerCode.matchAll(/import\(\s*["']\.\/(pdf-engine-[^"']+\.js)["']\s*\)/g)) {
      hasPdfEngine = true;
      addStaticJsClosure(match[1], assets, visitedJs);
    }
  }
}
if (!hasPdfWasmWorker || !hasPdfEngine) {
  throw new Error('Expected pdf-wasm.worker and pdf-engine chunks for offline SW precaching.');
}
for (const asset of assets) {
  if (asset.endsWith('.wasm')) {
    throw new Error(`Unexpected WASM binary in SW precache list: ${asset}`);
  }
}
const hash = createHash('sha256');
for (const htmlFile of allHtmlFiles) {
  const html = readFileSync(htmlFile, 'utf8');
  hash.update(html);
  for (const match of html.matchAll(/["'](\/assets\/[^"' ]+\.(?:css|js|woff2))["']/g)) {
    assets.add(match[1]);
  }
}
hash.update([...assets].sort().join('\n'));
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
