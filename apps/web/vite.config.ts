// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const OCR_CORE_FILES = [
  'tesseract-core-lstm.js',
  'tesseract-core-lstm.wasm',
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.js',
  'tesseract-core-simd-lstm.wasm',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.js',
  'tesseract-core-relaxedsimd-lstm.wasm',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
] as const;

function resolveTesseractAssetMap(): Map<string, string> {
  const req = createRequire(resolve(import.meta.dirname, '../../packages/converters/package.json'));
  const tesseractDir = dirname(req.resolve('tesseract.js/package.json'));
  const coreReq = createRequire(req.resolve('tesseract.js/package.json'));
  const coreDir = dirname(coreReq.resolve('tesseract.js-core/package.json'));

  const assets = new Map<string, string>();
  const workerFile = join(tesseractDir, 'dist', 'worker.min.js');
  if (existsSync(workerFile)) assets.set('worker.min.js', workerFile);

  for (const name of OCR_CORE_FILES) {
    const file = join(coreDir, name);
    if (existsSync(file)) assets.set(name, file);
  }
  return assets;
}

// Serve tesseract.js worker + LSTM WASM core files from same-origin /ocr/
// so CSP stays strict without widening script-src or worker-src to external CDNs.
function copyTesseractAssetsPlugin(): Plugin {
  let isBuild = false;
  let assetMap = new Map<string, string>();

  return {
    name: 'copy-tesseract-ocr-assets',
    configResolved(config) {
      isBuild = config.command === 'build';
      assetMap = resolveTesseractAssetMap();
    },
    configureServer(server) {
      server.middlewares.use('/ocr', (req, res, next) => {
        const name = (req.url || '/').split('?')[0]!.replace(/^\/+/, '');
        const file = assetMap.get(name);
        if (!file) {
          next();
          return;
        }
        const contentType = name.endsWith('.wasm')
          ? 'application/wasm'
          : 'text/javascript; charset=utf-8';
        res.setHeader('Content-Type', contentType);
        res.end(readFileSync(file));
      });
    },
    closeBundle() {
      if (!isBuild) return;
      const clientDir = resolve(import.meta.dirname, 'build', 'client');
      if (!existsSync(clientDir)) return;
      const outDir = join(clientDir, 'ocr');
      mkdirSync(outDir, { recursive: true });
      for (const [name, src] of assetMap.entries()) {
        copyFileSync(src, join(outDir, name));
      }
    },
  };
}

// Prevent Vite from bundling the 32 MiB ffmpeg-core.wasm into static build output;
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
  const fromEnv = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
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
  plugins: [stripFfmpegWasmUrlPlugin(), copyTesseractAssetsPlugin(), tailwindcss(), reactRouter()],
  define: {
    __COMMIT_SHA__: JSON.stringify(resolveCommitSha()),
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router'],
    alias: {
      '~': new URL('./app', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom',
      'react-dom/client',
      'react-router',
      'react-router/dom',
      'react-i18next',
      'i18next',
      'zustand',
      'idb-keyval',
      'motion/react',
      'motion/react-m',
      '@phosphor-icons/react',
      'pdfjs-dist',
      '@convertkan/converters > comlink',
      '@convertkan/converters > fflate',
      '@convertkan/converters > pdf-lib',
      '@convertkan/converters > fast-xml-parser',
      '@convertkan/converters > yaml',
      '@convertkan/converters > @jspawn/ghostscript-wasm/gs.js',
      '@convertkan/converters > @neslinesli93/qpdf-wasm',
    ],
    exclude: ['@jsquash/avif', '@jsquash/jpeg', '@jsquash/oxipng', 'libheif-js', '@ffmpeg/core', 'tesseract.js'],
  },
});
