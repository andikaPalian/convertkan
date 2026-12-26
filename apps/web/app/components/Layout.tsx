// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Heart } from '@phosphor-icons/react';
import { SiteHeader } from './SiteHeader';
import { PwaUpdateToast } from './PwaUpdateToast';
import { APP_ENV } from '../lib/env';
import type { SupportedLang } from '../lib/i18n';

export interface LayoutProps {
  lang: SupportedLang;
  children: ReactNode;
}

export function Layout({ lang, children }: LayoutProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-primary">
      <SiteHeader lang={lang} />

      <main className="min-w-0 flex-1 overflow-x-clip">{children}</main>

      <footer className="mt-16 border-t border-border-subtle bg-subtle/50">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-secondary sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`${APP_ENV.repoUrl}/tree/${APP_ENV.commitSha}`}
              target="_blank"
              rel="noreferrer"
              className="font-mono hover:text-primary"
            >
              {t('footer.sourceCode')} (#{APP_ENV.commitSha})
            </a>
            <Link to={`/${lang}/licenses`} className="hover:text-primary">
              {t('footer.licenses')}
            </Link>
            <Link to={`/${lang}/privacy`} className="hover:text-primary">
              {t('footer.privacy')}
            </Link>
            {APP_ENV.donateSaweriaUrl ? (
              <a
                href={APP_ENV.donateSaweriaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-primary"
              >
                <Heart weight="duotone" className="size-3.5" aria-hidden="true" />
                Saweria
              </a>
            ) : null}
            {APP_ENV.donateYappUrl ? (
              <a
                href={APP_ENV.donateYappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-primary"
              >
                <Heart weight="duotone" className="size-3.5" aria-hidden="true" />
                Yapp
              </a>
            ) : null}
          </div>
          <p>© 2026 Andika Palian · AGPL-3.0-or-later</p>
        </div>
      </footer>
      <PwaUpdateToast lang={lang} />
    </div>
  );
}
