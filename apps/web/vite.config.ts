// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { execSync } from 'node:child_process';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

function resolveCommitSha(): string {
  const fromEnv = process.env.CF_PAGES_COMMIT_SHA || process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA;
  if (fromEnv) return fromEnv.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  worker: { format: 'es' },
  plugins: [tailwindcss(), reactRouter()],
  define: {
    __COMMIT_SHA__: JSON.stringify(resolveCommitSha()),
  },
  resolve: {
    alias: {
      '~': new URL('./app', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    },
  },
  optimizeDeps: {
    exclude: ['@jsquash/avif', '@jsquash/jpeg', '@jsquash/oxipng', 'libheif-js'],
  },
});
