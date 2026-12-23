// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useMemo } from 'react';
import { Outlet, useParams } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { Layout } from '../components/Layout';
import { getI18nInstance, isSupportedLang, type SupportedLang } from '../lib/i18n';

export default function LangLayout() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const i18n = useMemo(() => getI18nInstance(lang), [lang]);

  return (
    <I18nextProvider i18n={i18n}>
      <Layout lang={lang}>
        <Outlet />
      </Layout>
    </I18nextProvider>
  );
}
