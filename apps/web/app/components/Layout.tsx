// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Heart, MoonStars, SunDim } from '@phosphor-icons/react';
import { APP_ENV } from '../lib/env';
import type { SupportedLang } from '../lib/i18n';

export interface LayoutProps {
  lang: SupportedLang;
  children: ReactNode;
}

export function Layout({ lang, children }: LayoutProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      window.localStorage.setItem('convertkan-theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures.
    }
  };

  const otherLang: SupportedLang = lang === 'en' ? 'id' : 'en';
  const switchedPath = /^\/(en|id)(?=\/|$)/.test(location.pathname)
    ? location.pathname.replace(/^\/(en|id)(?=\/|$)/, `/${otherLang}`)
    : `/${otherLang}`;

  const rememberLanguage = (nextLang: SupportedLang) => {
    try {
      window.localStorage.setItem('convertkan-lang', nextLang);
    } catch {
      // Ignore storage failures.
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-primary">
      <header className="border-b border-border-subtle bg-canvas/95">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to={`/${lang}`}
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <img src="/icon.svg" alt="" className="size-8 rounded-lg" width={32} height={32} />
            <span>{t('brand')}</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-secondary md:flex">
            <a href={`/${lang}#categories`} className="hover:text-primary">
              {t('nav.categories')}
            </a>
            <a href={`/${lang}#presets`} className="hover:text-primary">
              {t('nav.presets')}
            </a>
            <Link to={`/${lang}/privacy`} className="hover:text-primary">
              {t('nav.privacy')}
            </Link>
            <Link to={`/${lang}/licenses`} className="hover:text-primary">
              {t('nav.licenses')}
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={switchedPath}
              onClick={() => rememberLanguage(otherLang)}
              className="inline-flex min-h-11 items-center rounded-lg border-[1.5px] border-ink bg-surface px-3 py-1 font-mono text-xs font-semibold text-primary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-9 sm:px-2.5"
              aria-label={lang === 'en' ? 'EN | ID: Switch to Indonesian' : 'ID | EN: Ganti ke bahasa Inggris'}
            >
              {lang.toUpperCase()} | {otherLang.toUpperCase()}
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={lang === 'en' ? 'Toggle color theme' : 'Ubah tema warna'}
              className="inline-flex size-11 items-center justify-center rounded-lg border-[1.5px] border-ink bg-surface text-primary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:size-9"
            >
              {isDark ? (
                <SunDim weight="duotone" className="size-[18px]" aria-hidden="true" />
              ) : (
                <MoonStars weight="duotone" className="size-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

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
    </div>
  );
}
