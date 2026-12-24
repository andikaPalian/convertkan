// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare const __COMMIT_SHA__: string;

function cleanEnvUrl(value: string | undefined): string {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

const explicitWasmCdnUrl = cleanEnvUrl(import.meta.env.VITE_WASM_CDN_URL as string | undefined);

export const APP_ENV = {
  siteUrl: cleanEnvUrl(import.meta.env.VITE_SITE_URL as string | undefined) || 'https://convertkan.com',
  wasmCdnUrl: explicitWasmCdnUrl || 'https://assets.convertkan.com',
  ffmpegWasmUrl:
    cleanEnvUrl(import.meta.env.VITE_FFMPEG_WASM_URL as string | undefined) ||
    (explicitWasmCdnUrl
      ? `${explicitWasmCdnUrl}/ffmpeg/core-0.12.10/ffmpeg-core.wasm`
      : 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm'),
  ocrDataBaseUrl:
    cleanEnvUrl(import.meta.env.VITE_OCR_DATA_URL as string | undefined) ||
    (explicitWasmCdnUrl
      ? `${explicitWasmCdnUrl}/ocr/tessdata`
      : 'https://cdn.jsdelivr.net/npm/@tesseract.js-data'),
  repoUrl:
    cleanEnvUrl(import.meta.env.VITE_REPO_URL as string | undefined) ||
    'https://github.com/andikaPalian/convertkan',
  donateSaweriaUrl:
    import.meta.env.VITE_DONATE_SAWERIA_URL === undefined
      ? 'https://saweria.co/andikaPalian'
      : cleanEnvUrl(import.meta.env.VITE_DONATE_SAWERIA_URL as string),
  donateYappUrl:
    import.meta.env.VITE_DONATE_YAPP_URL === undefined
      ? 'https://yapp.ink/andikaPalian'
      : cleanEnvUrl(import.meta.env.VITE_DONATE_YAPP_URL as string),
  commitSha: typeof __COMMIT_SHA__ !== 'undefined' ? __COMMIT_SHA__ : 'dev',
} as const;
