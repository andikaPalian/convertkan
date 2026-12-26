// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { getI18nInstance } from '../lib/i18n';
import { Badge } from '@convertkan/ui';

const ENGINES: Array<{ name: string; purpose: { en: string; id: string }; license: string }> = [
  {
    name: 'fflate',
    purpose: {
      en: 'ZIP archive creation, safe streaming extraction & XLSX/ODS containers (anti zip-bomb)',
      id: 'Pembuatan arsip ZIP, ekstraksi streaming aman & kontainer XLSX/ODS (anti zip-bomb)',
    },
    license: 'MIT',
  },
  {
    name: 'fast-xml-parser',
    purpose: {
      en: 'Safe XML parsing/building (XXE-disabled) for JSON/YAML/XML & XLSX/ODS (active, Phase 3A)',
      id: 'Parser/builder XML aman (XXE nonaktif) untuk JSON/YAML/XML & XLSX/ODS (aktif, Fase 3A)',
    },
    license: 'MIT',
  },
  {
    name: 'yaml',
    purpose: {
      en: 'YAML 1.2 parsing & serialization for JSON ↔ YAML ↔ XML (active, Phase 3A)',
      id: 'Parsing & serialisasi YAML 1.2 untuk JSON ↔ YAML ↔ XML (aktif, Fase 3A)',
    },
    license: 'ISC',
  },
  {
    name: 'pdf-lib',
    purpose: {
      en: 'PDF merge, split, rotate, watermark, metadata strip, images → PDF',
      id: 'Gabung, pisah, putar, watermark, hapus metadata PDF, dan gambar → PDF',
    },
    license: 'MIT',
  },
  {
    name: 'pdfjs-dist',
    purpose: {
      en: 'PDF rendering (PDF → images & strong target-size compression)',
      id: 'Render PDF (PDF → gambar & kompresi kuat sesuai target ukuran)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'comlink',
    purpose: {
      en: 'Web Worker RPC wrapper',
      id: 'Pembungkus komunikasi Web Worker (RPC)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'Ghostscript WASM (@jspawn/ghostscript-wasm)',
    purpose: {
      en: 'High-efficiency vector PDF compression (16.2 MB lazy WASM)',
      id: 'Kompresi PDF vektor efisiensi tinggi (WASM lazy 16,2 MB)',
    },
    license: 'AGPL-3.0',
  },
  {
    name: 'qpdf-wasm (@neslinesli93/qpdf-wasm)',
    purpose: {
      en: 'PDF AES-256 encryption & password unlock (1.3 MB lazy WASM)',
      id: 'Enkripsi AES-256 & buka kunci kata sandi PDF (WASM lazy 1,3 MB)',
    },
    license: 'ISC / Apache-2.0',
  },
  {
    name: 'MozJPEG (@jsquash/jpeg)',
    purpose: {
      en: 'High-efficiency JPEG encoding (single-thread ~0.25 MB lazy WASM)',
      id: 'Enkoding JPEG efisiensi tinggi (WASM single-thread lazy ~0,25 MB)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'OxiPNG (@jsquash/oxipng)',
    purpose: {
      en: 'Lossless PNG optimization (single-thread ~0.16 MB lazy WASM)',
      id: 'Optimasi PNG lossless (WASM single-thread lazy ~0,16 MB)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'AVIF (@jsquash/avif)',
    purpose: {
      en: 'AVIF image encoding & decoding (single-thread lazy WASM)',
      id: 'Enkoding & dekoding gambar AVIF (WASM single-thread lazy)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'libheif-js',
    purpose: {
      en: 'HEIC/HEIF decoding across all modern browsers (lazy ESM WASM)',
      id: 'Dekoding HEIC/HEIF di seluruh browser modern (ESM WASM lazy)',
    },
    license: 'LGPL-3.0',
  },
  {
    name: 'Mediabunny (mediabunny)',
    purpose: {
      en: 'WebCodecs video/audio conversion, trim, rotate & target-size compression (active, lazy worker)',
      id: 'Konversi, potong, putar & kompresi target video/audio via WebCodecs (aktif, worker lazy)',
    },
    license: 'MPL-2.0',
  },
  {
    name: 'gifenc',
    purpose: {
      en: 'Video → GIF palette quantization & encoding (active, lazy worker)',
      id: 'Kuantisasi palet & enkoding Video → GIF (aktif, worker lazy)',
    },
    license: 'MIT',
  },
  {
    name: 'tesseract.js',
    purpose: {
      en: 'Browser-local OCR (English & Indonesian) + Searchable PDF invisible text layer (active, Phase 3C)',
      id: 'OCR lokal di browser (Indonesia & Inggris) + lapisan teks Searchable PDF (aktif, Fase 3C)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'tessdata_fast / best_int (@tesseract.js-data)',
    purpose: {
      en: 'Lazy-loaded, SHA-256 verified OCR language models (eng ~2.95 MB, ind ~1.19 MB)',
      id: 'Model bahasa OCR lazy terverifikasi SHA-256 (eng ~2,95 MB, ind ~1,19 MB)',
    },
    license: 'Apache-2.0',
  },
  {
    name: 'Pandoc WASM (planned)',
    purpose: {
      en: 'Extended document conversion (Phase 3+)',
      id: 'Konversi dokumen lanjutan (Fase 3+)',
    },
    license: 'GPL-2.0-or-later',
  },
  {
    name: 'ffmpeg.wasm (@ffmpeg/core@0.12.10)',
    purpose: {
      en: 'Single-thread fallback transcoding for MP3, FLAC & legacy video formats (active, lazy worker, SHA-256 verified)',
      id: 'Transcoding fallback single-thread untuk MP3, FLAC & format video lama (aktif, worker lazy, terverifikasi SHA-256)',
    },
    license: 'GPL-2.0-or-later',
  },
];

export function meta({ params }: { params: { lang?: string } }) {
  const { t } = getI18nInstance(params.lang === 'id' ? 'id' : 'en');
  return [
    { title: t('licenses.title') + ' — Convertkan' },
    { name: 'description', content: t('licenses.lead') },
  ];
}

export default function LicensesPage() {
  const { t } = useTranslation();
  const params = useParams();
  const lang: 'en' | 'id' = params.lang === 'id' ? 'id' : 'en';

  return (
    <article className="mx-auto max-w-[820px] px-4 py-12 sm:px-6">
      <Badge tone="highlight">AGPL-3.0-or-later</Badge>
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-primary">
        {t('licenses.title')}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-secondary">{t('licenses.lead')}</p>

      <section className="mt-8 rounded-xl border-[1.5px] border-ink bg-surface p-6">
        <h2 className="font-display text-lg font-bold text-primary">
          {t('licenses.policyHeading')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-secondary">{t('licenses.policyBody')}</p>
      </section>

      <section className="mt-8">
        <h2 className="mb-4 font-display text-lg font-bold text-primary">
          {t('licenses.enginesHeading')}
        </h2>
        <div className="overflow-x-auto rounded-xl border-[1.5px] border-ink bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink bg-subtle text-xs uppercase text-secondary">
              <tr>
                <th className="px-4 py-3 font-semibold">{lang === 'id' ? 'Komponen' : 'Component'}</th>
                <th className="px-4 py-3 font-semibold">{lang === 'id' ? 'Fungsi' : 'Purpose'}</th>
                <th className="px-4 py-3 font-semibold">{lang === 'id' ? 'Lisensi' : 'License'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {ENGINES.map((engine) => (
                <tr key={engine.name}>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-primary">
                    {engine.name}
                  </td>
                  <td className="px-4 py-3 text-secondary">{engine.purpose[lang]}</td>
                  <td className="px-4 py-3 font-mono text-xs text-primary">{engine.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
