// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { Config } from '@react-router/dev/config';

const LANGUAGES = ['en', 'id'] as const;

const LOCALIZED_PATHS = [
  '',
  '/privacy',
  '/licenses',
  '/pdf/merge',
  '/pdf/split',
  '/pdf/organize',
  '/pdf/page-numbers',
  '/pdf/rotate',
  '/pdf/watermark',
  '/pdf/protect',
  '/pdf/unlock',
  '/compress/pdf',
  '/compress/pdf-200kb',
  '/compress/image',
  '/convert/image',
  '/convert/heic-to-jpg',
  '/convert/pdf-to-jpg',
  '/convert/pdf-to-txt',
  '/convert/image-to-pdf',
  '/convert/json-to-csv',
  '/convert/srt-to-vtt',
  '/convert/spreadsheet',
  '/convert/data',
  '/convert/docx',
  '/convert/video',
  '/compress/video',
  '/convert/video-to-gif',
  '/convert/gif-to-mp4',
  '/convert/audio',
  '/tools/zip',
  '/tools/watermark-id',
  '/tools/ocr',
  '/presets/id-sscasn-photo',
  '/presets/id-sscasn-document-pdf',
  '/presets/whatsapp-image',
  '/presets/discord-upload-20mb',
  '/presets/us-passport-photo',
  '/presets/shopee-product-photo',
  '/presets/instagram-feed-portrait',
  '/presets/youtube-thumbnail',
  '/presets/email-attachment-25mb',
  '/presets/schengen-visa-photo',
  '/presets/amazon-product-photo',
];

export default {
  ssr: false,
  prerender: [
    '/',
    ...LANGUAGES.flatMap((lang) => LOCALIZED_PATHS.map((path) => `/${lang}${path}`)),
  ],
} satisfies Config;
