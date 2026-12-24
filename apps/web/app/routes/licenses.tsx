// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useTranslation } from 'react-i18next';
import { getI18nInstance } from '../lib/i18n';
import { Badge } from '@convertkan/ui';

const ENGINES = [
  { name: 'fflate', purpose: 'ZIP archive creation, safe extraction & XLSX/ODS containers (anti zip-bomb)', license: 'MIT' },
  { name: 'fast-xml-parser', purpose: 'Safe XML parsing/building (XXE-disabled) for JSON/YAML/XML & XLSX/ODS (active, Phase 3A)', license: 'MIT' },
  { name: 'yaml', purpose: 'YAML 1.2 parsing & serialization for JSON ↔ YAML ↔ XML (active, Phase 3A)', license: 'ISC' },
  { name: 'pdf-lib', purpose: 'PDF merge, split, rotate, watermark, metadata strip, images → PDF', license: 'MIT' },
  { name: 'pdfjs-dist', purpose: 'PDF rendering (PDF → images & strong target-size compression)', license: 'Apache-2.0' },
  { name: 'comlink', purpose: 'Web Worker RPC wrapper', license: 'Apache-2.0' },
  { name: 'Ghostscript WASM (@jspawn/ghostscript-wasm)', purpose: 'High-efficiency vector PDF compression (16.2 MB lazy WASM)', license: 'AGPL-3.0' },
  { name: 'qpdf-wasm (@neslinesli93/qpdf-wasm)', purpose: 'PDF AES-256 encryption & password unlock (1.3 MB lazy WASM)', license: 'ISC / Apache-2.0' },
  { name: 'MozJPEG (@jsquash/jpeg)', purpose: 'High-efficiency JPEG encoding (single-thread ~0.25 MB lazy WASM)', license: 'Apache-2.0' },
  { name: 'OxiPNG (@jsquash/oxipng)', purpose: 'Lossless PNG optimization (single-thread ~0.16 MB lazy WASM)', license: 'Apache-2.0' },
  { name: 'AVIF (@jsquash/avif)', purpose: 'AVIF image encoding & decoding (single-thread lazy WASM)', license: 'Apache-2.0' },
  { name: 'libheif-js', purpose: 'HEIC/HEIF decoding across all modern browsers (lazy ESM WASM)', license: 'LGPL-3.0' },
  { name: 'Mediabunny (mediabunny)', purpose: 'WebCodecs video/audio conversion, trim, rotate & target-size compression (active, lazy worker)', license: 'MPL-2.0' },
  { name: 'gifenc', purpose: 'Video → GIF palette quantization & encoding (active, lazy worker)', license: 'MIT' },
  { name: 'tesseract.js', purpose: 'Browser-local OCR (English & Indonesian) + Searchable PDF invisible text layer (active, Phase 3C)', license: 'Apache-2.0' },
  { name: 'tessdata_fast / best_int (@tesseract.js-data)', purpose: 'Lazy-loaded, SHA-256 verified OCR language models (eng ~2.95 MB, ind ~1.19 MB)', license: 'Apache-2.0' },
  { name: 'Pandoc WASM (planned)', purpose: 'Extended document conversion (Phase 3+)', license: 'GPL-2.0-or-later' },
  { name: 'ffmpeg.wasm (@ffmpeg/core@0.12.10)', purpose: 'Single-thread fallback transcoding for MP3, FLAC & legacy video formats (active, lazy worker, SHA-256 verified)', license: 'GPL-2.0-or-later' },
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
                <th className="px-4 py-3 font-semibold">Component</th>
                <th className="px-4 py-3 font-semibold">Purpose</th>
                <th className="px-4 py-3 font-semibold">License</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {ENGINES.map((engine) => (
                <tr key={engine.name}>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-primary">
                    {engine.name}
                  </td>
                  <td className="px-4 py-3 text-secondary">{engine.purpose}</td>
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
