// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { existsSync, readFileSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const PORT = Number(process.env.PORT || 4173);
const ROOT = resolve(import.meta.dirname, '..', 'build', 'client');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function parseGlobalHeaders() {
  const vercelConfigPath = resolve(import.meta.dirname, '../../../vercel.json');
  if (!existsSync(vercelConfigPath)) {
    throw new Error(`Missing vercel.json at ${vercelConfigPath}`);
  }
  const config = JSON.parse(readFileSync(vercelConfigPath, 'utf8'));
  const globalRule = config.headers?.find((rule) => rule.source === '/(.*)');
  if (!globalRule || !Array.isArray(globalRule.headers)) {
    throw new Error('Missing global "/(.*)" header rule in vercel.json');
  }

  const parsed = {};
  for (const { key, value } of globalRule.headers) {
    parsed[key] = value;
  }
  return parsed;
}

const globalHeaders = parseGlobalHeaders();

const server = createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405).end();
    return;
  }
  const rawPath = (req.url || '/').split('?')[0];
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    res.writeHead(400, globalHeaders).end('Bad Request');
    return;
  }
  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let filePath = resolve(ROOT, relativePath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
    res.writeHead(403, globalHeaders).end('Forbidden');
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html');
  }
  if (!existsSync(filePath)) {
    if (decodedPath.startsWith('/assets/')) {
      res.writeHead(404, globalHeaders).end('Not Found');
      return;
    }
    filePath = join(ROOT, '__spa-fallback.html');
  }

  const ext = extname(filePath).toLowerCase();
  res.writeHead(200, {
    ...globalHeaders,
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
  });
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Static preview server (with vercel.json CSP) listening on http://127.0.0.1:${PORT}`);
});
