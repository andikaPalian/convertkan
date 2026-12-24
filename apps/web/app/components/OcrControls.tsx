// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  estimateOcrModelBytes,
  type OcrLanguage,
  type OcrOutputFormat,
} from '@convertkan/converters';
import { AlertBanner, Badge } from '@convertkan/ui';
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
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Bahasa teks dokumen' : 'Document language'}
        </span>
        <select
          aria-label={isId ? 'Bahasa OCR' : 'OCR language'}
          value={language}
          onChange={(e) => onLanguageChange(e.target.value as OcrLanguage)}
          className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
        >
          <option value="eng+ind">
            {isId ? 'Indonesia + Inggris (eng+ind · ~4.0 MB)' : 'English + Indonesian (eng+ind · ~4.0 MB)'}
          </option>
          <option value="ind">
            {isId ? 'Indonesia saja (ind · ~1.1 MB)' : 'Indonesian only (ind · ~1.1 MB)'}
          </option>
          <option value="eng">
            {isId ? 'Inggris saja (eng · ~2.8 MB)' : 'English only (eng · ~2.8 MB)'}
          </option>
        </select>
      </label>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Format hasil' : 'Output format'}
        </span>
        <select
          aria-label={isId ? 'Format output OCR' : 'OCR output format'}
          value={outputFormat}
          onChange={(e) => onOutputFormatChange(e.target.value as OcrOutputFormat)}
          className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
        >
          <option value="searchable-pdf">
            {isId ? 'Searchable PDF (.pdf — bisa Ctrl+F & copy teks)' : 'Searchable PDF (.pdf — selectable & Ctrl+F)'}
          </option>
          <option value="txt">
            {isId ? 'Teks polos (.txt)' : 'Plain Text (.txt)'}
          </option>
        </select>
      </label>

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
        </AlertBanner>
      )}
    </div>
  );
}
