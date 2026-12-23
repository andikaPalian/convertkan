// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare const __COMMIT_SHA__: string;

export const APP_ENV = {
  siteUrl: ((import.meta.env.VITE_SITE_URL as string | undefined) || 'https://convertkan.com').replace(/\/+$/, ''),
  wasmCdnUrl:
    (import.meta.env.VITE_WASM_CDN_URL as string | undefined) || 'https://assets.convertkan.com',
  repoUrl:
    (import.meta.env.VITE_REPO_URL as string | undefined) ||
    'https://github.com/andikaPalian/convertkan',
  commitSha: typeof __COMMIT_SHA__ !== 'undefined' ? __COMMIT_SHA__ : 'dev',
} as const;
