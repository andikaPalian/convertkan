// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import id from '../locales/id.json';

export type SupportedLang = 'en' | 'id';

export function isSupportedLang(value?: string): value is SupportedLang {
  return value === 'en' || value === 'id';
}

export function getI18nInstance(lang: SupportedLang) {
  const instance = i18next.createInstance();
  instance.use(initReactI18next).init({
    lng: lang,
    fallbackLng: 'en',
    initImmediate: false,
    resources: {
      en: { translation: en },
      id: { translation: id },
    },
    interpolation: { escapeValue: false },
  });
  return instance;
}
