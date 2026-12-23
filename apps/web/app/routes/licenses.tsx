// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useTranslation } from 'react-i18next';
import { Badge } from '@convertkan/ui';

const ENGINES = [
  { name: 'fflate', purpose: 'ZIP archive creation & extraction', license: 'MIT' },
  { name: 'comlink', purpose: 'Web Worker RPC wrapper', license: 'Apache-2.0' },
  { name: 'pdf-lib (planned)', purpose: 'PDF manipulation', license: 'MIT' },
  { name: '@embedpdf/pdfium (planned)', purpose: 'PDF rendering', license: 'MIT / Apache-2.0' },
  { name: 'Ghostscript WASM (planned)', purpose: 'PDF compression', license: 'AGPL-3.0' },
  { name: 'MuPDF WASM (planned)', purpose: 'PDF / EPUB rendering', license: 'AGPL-3.0' },
  { name: 'qpdf-wasm (planned)', purpose: 'PDF encryption', license: 'Apache-2.0' },
  { name: 'jSquash / magick-wasm (planned)', purpose: 'Image conversion & compression', license: 'Apache-2.0' },
  { name: 'libheif-js (planned)', purpose: 'HEIC decoding', license: 'LGPL-3.0' },
  { name: 'Mediabunny (planned)', purpose: 'WebCodecs media toolkit', license: 'MPL-2.0' },
  { name: 'Pandoc WASM (planned)', purpose: 'Document conversion', license: 'GPL-2.0-or-later' },
  { name: 'ffmpeg.wasm (planned)', purpose: 'Fallback media transcoding', license: 'GPL-3.0 / LGPL' },
];

export function meta() {
  return [{ title: 'Open Source Licenses — Convertkan' }];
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
