// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { execSync } from 'node:child_process';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

// Prevent Vite from bundling the 32 MiB ffmpeg-core.wasm into Cloudflare Pages output;
// ffmpeg.worker.ts fetches it lazily from APP_ENV.ffmpegWasmUrl with SHA-256 verification.
function stripFfmpegWasmUrlPlugin(): Plugin {
  return {
    name: 'strip-ffmpeg-wasm-url',
    transform(code, id) {
      const normalized = id.replaceAll('\\', '/');
      if (!normalized.endsWith('/@ffmpeg/core/dist/esm/ffmpeg-core.js')) return null;
      return code.replace('new URL("ffmpeg-core.wasm",import.meta.url).href', '""');
    },
  };
}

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
  worker: {
    format: 'es',
    plugins: () => [stripFfmpegWasmUrlPlugin()],
  },
  plugins: [stripFfmpegWasmUrlPlugin(), tailwindcss(), reactRouter()],
  define: {
    __COMMIT_SHA__: JSON.stringify(resolveCommitSha()),
  },
  resolve: {
    alias: {
      '~': new URL('./app', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    },
  },
  optimizeDeps: {
    exclude: ['@jsquash/avif', '@jsquash/jpeg', '@jsquash/oxipng', 'libheif-js', '@ffmpeg/core'],
  },
});
