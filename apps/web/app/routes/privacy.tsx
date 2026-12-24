// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useTranslation } from 'react-i18next';
import { getI18nInstance } from '../lib/i18n';
import { Badge } from '@convertkan/ui';

export function meta({ params }: { params: { lang?: string } }) {
  const { t } = getI18nInstance(params.lang === 'id' ? 'id' : 'en');
  return [
    { title: t('privacy.title') + ' — Convertkan' },
    { name: 'description', content: t('privacy.lead') },
  ];
}

export default function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <article className="mx-auto max-w-[760px] px-4 py-12 sm:px-6">
      <Badge tone="privacy">{t('badges.local')}</Badge>
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-primary">
        {t('privacy.title')}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-secondary">{t('privacy.lead')}</p>

      <section className="mt-8 rounded-xl border-[1.5px] border-ink bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-primary">
          {t('privacy.verifyHeading')}
        </h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-secondary">
          <li>{t('privacy.step1')}</li>
          <li>{t('privacy.step2')}</li>
          <li>{t('privacy.step3')}</li>
        </ol>
      </section>

      <section className="mt-6 rounded-xl border-[1.5px] border-ink bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-primary">
          {t('privacy.wasmHeading')}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-secondary">
          {t('privacy.wasmBody')}
        </p>
      </section>

      <section className="mt-6 rounded-xl border-[1.5px] border-ink bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-primary">
          {t('privacy.historyHeading')}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-secondary">
          {t('privacy.historyBody')}
        </p>
      </section>
    </article>
  );
}
