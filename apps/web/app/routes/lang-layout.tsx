// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useMemo } from 'react';
import { Outlet, useParams, type LinksFunction } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { Layout } from '../components/Layout';
import { APP_ENV } from '../lib/env';
import { getI18nInstance, isSupportedLang, type SupportedLang } from '../lib/i18n';

export const links: LinksFunction = () => [
  { rel: 'alternate', hrefLang: 'en', href: `${APP_ENV.siteUrl}/en` },
  { rel: 'alternate', hrefLang: 'id', href: `${APP_ENV.siteUrl}/id` },
  { rel: 'alternate', hrefLang: 'x-default', href: `${APP_ENV.siteUrl}/en` },
];

export default function LangLayout() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const i18n = useMemo(() => getI18nInstance(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <I18nextProvider i18n={i18n}>
      <Layout lang={lang}>
        <Outlet />
      </Layout>
    </I18nextProvider>
  );
}
