// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { AlertBanner, Badge, Dropzone } from '@convertkan/ui';
import { detectFormat } from '@convertkan/core';
import { useState } from 'react';
import { isSupportedLang, type SupportedLang } from '../lib/i18n';

export function meta({ params }: { params: Record<string, string | undefined> }) {
  const label = params.pair || params.slug || params.tool || 'tool';
  return [
    { title: `${label} — Convertkan` },
    {
      name: 'description',
      content: `Process ${label} locally in your browser with Convertkan. Zero uploads, no accounts.`,
    },
  ];
}

export default function ToolPage() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const { t } = useTranslation();
  const slug = params.pair || params.slug || params.tool || 'tool';
  const [detectedList, setDetectedList] = useState<string[]>([]);

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/${lang}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary hover:bg-subtle"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {t('workspace.back')}
          </Link>
          <h1 className="font-display text-2xl font-bold capitalize text-primary">
            {slug.replaceAll('-', ' ')}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="privacy">{t('badges.local')}</Badge>
          <Badge tone="neutral">{t('badges.offlineReady')}</Badge>
        </div>
      </div>

      <AlertBanner tone="info" title={t('workspace.scheduledTitle')} className="mb-6">
        {t('workspace.scheduledBody')}
      </AlertBanner>

      <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-5">
        <Dropzone
          title={t('dropzone.title')}
          dragTitle={t('dropzone.dragTitle')}
          selectFilesLabel={t('dropzone.selectFiles')}
          selectFolderLabel={t('dropzone.selectFolder')}
          pasteHint={t('dropzone.pasteHint')}
          formatsHint={t('dropzone.formatsHint')}
          onFilesSelected={(selected) => {
            void Promise.all(
              selected.map(async (file) => `${file.name} → ${(await detectFormat(file)).id.toUpperCase()}`),
            ).then(setDetectedList);
          }}
        />
        {detectedList.length > 0 ? (
          <ul className="mt-4 space-y-1.5 font-mono text-xs text-primary">
            {detectedList.map((entry, idx) => (
              <li key={`${entry}-${idx}`} className="rounded bg-subtle px-3 py-1.5">
                {entry}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <section className="mt-10 rounded-xl border border-border-subtle bg-surface p-6">
        <h2 className="font-display text-lg font-bold text-primary">
          {t('workspace.seoHeading')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-secondary">{t('workspace.seoBody')}</p>
      </section>
    </div>
  );
}
