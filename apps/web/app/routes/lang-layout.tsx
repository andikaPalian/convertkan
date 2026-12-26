// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useMemo } from 'react';
import { Outlet, useParams } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { Layout } from '../components/Layout';
import { getI18nInstance, isSupportedLang, type SupportedLang } from '../lib/i18n';

export default function LangLayout() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const i18n = useMemo(() => getI18nInstance(lang), [lang]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'set-lang', lang });
      return;
    }
    let active = true;
    void navigator.serviceWorker.ready
      .then((reg) => {
        if (active) reg.active?.postMessage({ type: 'set-lang', lang });
      })
      .catch(() => {
        // Non-fatal when service worker is unavailable.
      });
    return () => {
      active = false;
    };
  }, [lang]);

  return (
    <I18nextProvider i18n={i18n}>
      <Layout lang={lang}>
        <Outlet />
      </Layout>
    </I18nextProvider>
  );
}
