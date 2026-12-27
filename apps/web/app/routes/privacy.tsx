// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash } from '@phosphor-icons/react';
import { getI18nInstance } from '../lib/i18n';
import {
  clearLocalCaches,
  inspectLocalCaches,
  type LocalCacheSummary,
} from '../lib/pwa-offline';
import { Badge, Button } from '@convertkan/ui';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function meta({ params }: { params: { lang?: string } }) {
  const { t } = getI18nInstance(params.lang === 'id' ? 'id' : 'en');
  return [
    { title: t('privacy.title') + ' — Convertkan' },
    { name: 'description', content: t('privacy.lead') },
  ];
}

export default function PrivacyPage() {
  const { t } = useTranslation();
  const [cacheSummary, setCacheSummary] = useState<LocalCacheSummary | null>(null);
  const [clearing, setClearing] = useState<'models' | 'all' | null>(null);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  const refreshCaches = useCallback(async () => {
    const summary = await inspectLocalCaches();
    setCacheSummary(summary);
  }, []);

  useEffect(() => {
    void refreshCaches();
  }, [refreshCaches]);

  const handleClear = async (scope: 'models' | 'all') => {
    setClearing(scope);
    setCacheMessage(null);
    try {
      await clearLocalCaches(scope);
      await refreshCaches();
      setCacheMessage(
        scope === 'models' ? t('privacy.cacheClearedModels') : t('privacy.cacheClearedAll'),
      );
    } finally {
      setClearing(null);
    }
  };

  const hasModels = Boolean(
    cacheSummary && (cacheSummary.ocrCount > 0 || cacheSummary.ffmpegCount > 0),
  );
  const hasAnyCache = Boolean(cacheSummary && cacheSummary.totalCount > 0);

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
        <p className="mt-4 text-xs leading-relaxed text-secondary">
          {t('privacy.shareTargetNote')}
        </p>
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

      <section
        aria-labelledby="offline-cache-heading"
        className="mt-6 rounded-xl border-[1.5px] border-ink bg-surface p-6"
      >
        <h2 id="offline-cache-heading" className="font-display text-xl font-bold text-primary">
          {t('privacy.cacheHeading')}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-secondary">{t('privacy.cacheBody')}</p>

        {cacheSummary && !cacheSummary.supported ? (
          <p className="mt-4 text-xs text-secondary">{t('privacy.cacheUnsupported')}</p>
        ) : (
          <dl className="mt-4 divide-y divide-border-subtle border-y border-border-subtle text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-secondary">{t('privacy.cacheAppShell')}</dt>
              <dd className="font-mono text-xs font-semibold text-primary">
                {cacheSummary
                  ? `${formatBytes(cacheSummary.appShellBytes)} (${cacheSummary.appShellCount} ${t('privacy.cacheFiles')})`
                  : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-secondary">{t('privacy.cacheOcr')}</dt>
              <dd className="font-mono text-xs font-semibold text-primary">
                {cacheSummary
                  ? `${formatBytes(cacheSummary.ocrBytes)} (${cacheSummary.ocrCount} ${t('privacy.cacheFiles')})`
                  : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-secondary">{t('privacy.cacheFfmpeg')}</dt>
              <dd className="font-mono text-xs font-semibold text-primary">
                {cacheSummary
                  ? `${formatBytes(cacheSummary.ffmpegBytes)} (${cacheSummary.ffmpegCount} ${t('privacy.cacheFiles')})`
                  : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5 font-semibold">
              <dt className="text-primary">{t('privacy.cacheTotal')}</dt>
              <dd className="font-mono text-xs text-primary">
                {cacheSummary
                  ? `${formatBytes(cacheSummary.totalBytes)} (${cacheSummary.totalCount} ${t('privacy.cacheFiles')})`
                  : '—'}
              </dd>
            </div>
          </dl>
        )}

        {cacheSummary?.supported && !hasAnyCache ? (
          <p className="mt-3 text-xs text-secondary">{t('privacy.cacheEmpty')}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={clearing !== null || !hasModels}
            onClick={() => void handleClear('models')}
          >
            <Trash weight="duotone" className="size-4" aria-hidden="true" />
            <span>{t('privacy.cacheClearModels')}</span>
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={clearing !== null || !hasAnyCache}
            onClick={() => void handleClear('all')}
          >
            <Trash weight="duotone" className="size-4" aria-hidden="true" />
            <span>{t('privacy.cacheClearAll')}</span>
          </Button>
        </div>

        {cacheMessage ? (
          <p role="status" className="mt-3 text-xs font-medium text-status-privacy">
            {cacheMessage}
          </p>
        ) : null}
      </section>
    </article>
  );
}
