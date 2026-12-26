// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  estimateOcrModelBytes,
  type OcrLanguage,
  type OcrOutputFormat,
} from '@convertkan/converters';
import { AlertBanner, Badge } from '@convertkan/ui';
import { CustomSelect } from './CustomSelect';
import { isDataSaverOrSlowConnection } from '../lib/mobile-capabilities';
import type { SupportedLang } from '../lib/i18n';

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function OcrControls({
  lang,
  language,
  onLanguageChange,
  outputFormat,
  onOutputFormatChange,
  modelCached,
}: {
  lang: SupportedLang;
  language: OcrLanguage;
  onLanguageChange: (value: OcrLanguage) => void;
  outputFormat: OcrOutputFormat;
  onOutputFormatChange: (value: OcrOutputFormat) => void;
  modelCached: boolean;
}) {
  const isId = lang === 'id';
  const modelSize = formatMb(estimateOcrModelBytes(language));

  return (
    <div className="space-y-4 text-sm">
      <CustomSelect<OcrLanguage>
        label={isId ? 'Bahasa teks dokumen' : 'Document language'}
        value={language}
        onChange={onLanguageChange}
        options={[
          {
            value: 'eng+ind',
            label: isId ? 'Indonesia + Inggris' : 'English + Indonesian',
            badge: '~4.0 MB',
            description: isId
              ? 'Cocok untuk dokumen campuran dua bahasa.'
              : 'Best for bilingual documents.',
          },
          {
            value: 'ind',
            label: isId ? 'Indonesia saja' : 'Indonesian only',
            badge: '~1.1 MB',
            description: isId
              ? 'Paling ringan untuk KTP, ijazah, atau surat.'
              : 'Lightest option for Indonesian scans.',
          },
          {
            value: 'eng',
            label: isId ? 'Inggris saja' : 'English only',
            badge: '~2.8 MB',
          },
        ]}
      />

      <CustomSelect<OcrOutputFormat>
        label={isId ? 'Format hasil' : 'Output format'}
        value={outputFormat}
        onChange={onOutputFormatChange}
        options={[
          {
            value: 'searchable-pdf',
            label: isId ? 'Searchable PDF' : 'Searchable PDF',
            badge: '.pdf',
            description: isId
              ? 'Teks bisa dicari (Ctrl+F) dan disalin.'
              : 'Selectable and searchable with Ctrl+F.',
          },
          {
            value: 'txt',
            label: isId ? 'Teks polos' : 'Plain Text',
            badge: '.txt',
          },
        ]}
      />

      {modelCached ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink bg-subtle px-3 py-2 text-xs">
          <Badge tone="privacy">{isId ? 'Siap Offline' : 'Cached Offline'}</Badge>
          <span className="text-secondary">
            {isId
              ? 'Model bahasa sudah tersimpan & terverifikasi SHA-256 di perangkat Anda.'
              : 'Language model is cached & SHA-256 verified on your device.'}
          </span>
        </div>
      ) : (
        <AlertBanner
          tone="info"
          title={
            isId
              ? `Unduhan model OCR opsional (~${modelSize})`
              : `Optional OCR model download (~${modelSize})`
          }
        >
          {isId
            ? 'Model diunduh sekali dari cdn.jsdelivr.net, diverifikasi SHA-256 sebelum dijalankan, lalu di-cache lokal untuk offline. File dokumen Anda tidak pernah diunggah.'
            : 'The model downloads once from cdn.jsdelivr.net, is SHA-256 verified before execution, and is cached locally for offline use. Your documents are never uploaded.'}
          {isDataSaverOrSlowConnection()
            ? isId
              ? ' Mode Hemat Data / jaringan lambat terdeteksi — disarankan memakai Wi-Fi untuk unduhan awal.'
              : ' Data Saver or slow network detected — Wi-Fi is recommended for this one-time download.'
            : ''}
        </AlertBanner>
      )}
    </div>
  );
}
