// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { Layout } from '../components/Layout';
import HomePage from './home';
import { getI18nInstance, isSupportedLang, type SupportedLang } from '../lib/i18n';

export function meta() {
  return [
    { title: 'Convertkan: 100% Local File Converter & Compressor' },
    {
      name: 'description',
      content: 'Convert and compress files right in your browser with zero uploads.',
    },
  ];
}

export default function RootRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  const i18n = useMemo(() => getI18nInstance('en'), []);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem('convertkan-lang');
    } catch {
      // Ignore storage failures.
    }
    const preferred: SupportedLang = isSupportedLang(saved ?? undefined)
      ? (saved as SupportedLang)
      : navigator.language?.toLowerCase().startsWith('id')
        ? 'id'
        : 'en';
    navigate(`/${preferred}${location.search}${location.hash}`, { replace: true });
  }, [location.hash, location.search, navigate]);

  return (
    <I18nextProvider i18n={i18n}>
      <Layout lang="en">
        <HomePage />
      </Layout>
    </I18nextProvider>
  );
}
