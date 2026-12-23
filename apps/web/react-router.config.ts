// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { Config } from '@react-router/dev/config';

const LANGUAGES = ['en', 'id'] as const;

const LOCALIZED_PATHS = [
  '',
  '/privacy',
  '/licenses',
  '/convert/heic-to-jpg',
  '/compress/pdf-200kb',
  '/pdf/merge',
  '/presets/sscasn-cpns',
];

export default {
  ssr: false,
  prerender: [
    '/',
    ...LANGUAGES.flatMap((lang) => LOCALIZED_PATHS.map((path) => `/${lang}${path}`)),
  ],
} satisfies Config;
