// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect } from 'react';
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  useLocation,
  ScrollRestoration,
  isRouteErrorResponse,
} from 'react-router';
import { APP_ENV } from './lib/env';
import { notifySwUpdateAvailable } from './lib/pwa-offline';
import { MobileSplashScreen } from './components/MobileSplashScreen';
import './app.css';

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const lang = pathname.split('/')[1] === 'id' ? 'id' : 'en';
  const suffix = pathname.replace(/^\/(en|id)\b/, '').replace(/\/$/, '');
  // Offline SPA fallback HTML is shared by both locales.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let active = true;
    let registered: ServiceWorkerRegistration | undefined;
    let watchingWorker: ServiceWorker | null = null;
    const onStateChange = () => {
      if (hadController && watchingWorker?.state === 'installed' && navigator.serviceWorker.controller) {
        notifySwUpdateAvailable();
      }
    };
    const onUpdateFound = () => {
      if (!registered) return;
      if (watchingWorker) {
        watchingWorker.removeEventListener('statechange', onStateChange);
      }
      watchingWorker = registered.installing;
      watchingWorker?.addEventListener('statechange', onStateChange);
    };
    const onControllerChange = () => {
      if (hadController) {
        notifySwUpdateAvailable();
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (!active) return;
        registered = reg;
        if (hadController && reg.waiting) {
          notifySwUpdateAvailable();
        }
        reg.addEventListener('updatefound', onUpdateFound);
      })
      .catch(() => {
        // Non-fatal: app remains usable without offline caching.
      });
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      registered?.removeEventListener('updatefound', onUpdateFound);
      watchingWorker?.removeEventListener('statechange', onStateChange);
    };
  }, []);

  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#EDEAE1" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Convertkan" />
        <link rel="icon" type="image/svg+xml" href="/icon.svg" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <script src="/theme-init.js" />
        <link rel="canonical" href={APP_ENV.siteUrl + '/' + lang + suffix} />
        {['en', 'id', 'x-default'].map((code) => (
          <link key={code} rel="alternate" hrefLang={code}
            href={APP_ENV.siteUrl + '/' + (code === 'x-default' ? 'en' : code) + suffix} />
        ))}
        <Meta />
        <Links />
      </head>
      <body>
        <MobileSplashScreen lang={lang} />
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unexpected error';

  return (
    <main className="mx-auto max-w-[640px] px-4 py-16 text-center">
      <h1 className="font-display text-3xl font-extrabold text-primary">Something went wrong</h1>
      <p className="mt-3 text-sm text-secondary">{message}</p>
      <a
        href="/en"
        className="mt-6 inline-flex min-h-11 items-center rounded-lg border-[1.5px] border-ink bg-cta px-5 py-2 text-sm font-semibold text-cta-text"
      >
        Back to Convertkan
      </a>
    </main>
  );
}
