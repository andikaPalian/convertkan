// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { existsSync, readFileSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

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
  const headersFile = join(ROOT, '_headers');
  const parsed = {};
  if (!existsSync(headersFile)) return parsed;

  let inGlobal = false;
  for (const rawLine of readFileSync(headersFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line === '/*') {
      inGlobal = true;
      continue;
    }
    if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      inGlobal = false;
      continue;
    }
    if (inGlobal) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const value = line.slice(idx + 1).trim();
        parsed[key] = value;
      }
    }
  }
  return parsed;
}

const globalHeaders = parseGlobalHeaders();

const server = createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405).end();
    return;
  }
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = join(ROOT, urlPath === '/' ? 'index.html' : urlPath);

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html');
  }
  if (!existsSync(filePath)) {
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
  console.log(`Static preview server (with _headers CSP) listening on http://127.0.0.1:${PORT}`);
});
