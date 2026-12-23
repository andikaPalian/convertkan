// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const CLOUDFLARE_PAGES_MAX_BYTES = 25 * 1024 * 1024; // 25 MiB
const clientDir = resolve(process.cwd(), 'apps', 'web', 'build', 'client');

if (!existsSync(clientDir)) {
  console.error(`Build output directory not found: ${clientDir}. Run "pnpm build" first.`);
  process.exit(1);
}

const files = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      walk(full);
    } else {
      files.push({ path: relative(clientDir, full).replaceAll('\\', '/'), bytes: stats.size });
    }
  }
}

walk(clientDir);
files.sort((a, b) => b.bytes - a.bytes);

const oversized = files.filter((f) => f.bytes >= CLOUDFLARE_PAGES_MAX_BYTES);
const largest = files.slice(0, 5);

console.log(`Bundle size check scanned ${files.length} files (Cloudflare Pages cap: 25 MiB):`);
for (const file of largest) {
  const mib = (file.bytes / (1024 * 1024)).toFixed(2);
  console.log(`  - ${file.path}: ${mib} MiB`);
}

if (oversized.length > 0) {
  console.error(
    `\nFAILED: ${oversized.length} file(s) reach or exceed Cloudflare Pages' 25 MiB limit (move to Cloudflare R2):`,
  );
  for (const file of oversized) {
    console.error(`  - ${file.path} (${(file.bytes / (1024 * 1024)).toFixed(2)} MiB)`);
  }
  process.exit(1);
}

console.log('\nBundle size check PASSED: all files are under 25 MiB.');
