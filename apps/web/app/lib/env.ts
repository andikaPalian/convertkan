// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare const __COMMIT_SHA__: string;

const explicitWasmCdnUrl = (import.meta.env.VITE_WASM_CDN_URL as string | undefined)?.replace(/\/+$/, '');

export const APP_ENV = {
  siteUrl: ((import.meta.env.VITE_SITE_URL as string | undefined) || 'https://convertkan.com').replace(/\/+$/, ''),
  wasmCdnUrl: explicitWasmCdnUrl || 'https://assets.convertkan.com',
  ffmpegWasmUrl:
    (import.meta.env.VITE_FFMPEG_WASM_URL as string | undefined) ||
    (explicitWasmCdnUrl
      ? `${explicitWasmCdnUrl}/ffmpeg/core-0.12.10/ffmpeg-core.wasm`
      : 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm'),
  repoUrl:
    (import.meta.env.VITE_REPO_URL as string | undefined) ||
    'https://github.com/andikaPalian/convertkan',
  commitSha: typeof __COMMIT_SHA__ !== 'undefined' ? __COMMIT_SHA__ : 'dev',
} as const;
