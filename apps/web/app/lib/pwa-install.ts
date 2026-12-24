// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export type PwaInstallMode = 'native' | 'ios' | 'none';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersAttached = false;
const subscribers = new Set<() => void>();

function notify() {
  for (const listener of subscribers) listener();
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
  );
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  );
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

function computeInstallMode(): PwaInstallMode {
  if (typeof window === 'undefined') return 'none';
  if (isStandaloneMode()) return 'none';
  if (deferredPrompt) return 'native';
  if (isIosDevice()) return 'ios';
  return 'none';
}

export function usePwaInstall() {
  const [mode, setMode] = useState<PwaInstallMode>('none');

  useEffect(() => {
    ensureGlobalListeners();
    const sync = () => setMode(computeInstallMode());
    sync();
    subscribers.add(sync);

    const media = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => sync();
    media?.addEventListener?.('change', onDisplayChange);

    return () => {
      subscribers.delete(sync);
      media?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = deferredPrompt;
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPrompt = null;
      notify();
    }
    return choice.outcome;
  }, []);

  return {
    mode,
    canInstall: mode !== 'none',
    promptInstall,
  };
}
