// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const SPLASH_STORAGE_KEY = 'convertkan-splash-seen';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface MobileSplashEnv {
  isMobileViewport: boolean;
  isStandalone: boolean;
  prefersReducedMotion: boolean;
  alreadySeen: boolean;
}

export function shouldShowMobileSplash(env: MobileSplashEnv): boolean {
  return (env.isMobileViewport || env.isStandalone) && !env.prefersReducedMotion && !env.alreadySeen;
}

type SplashPhase = 'idle' | 'active' | 'exiting' | 'done';

const CONVERGING_CHIPS = [
  { label: 'PDF', className: 'ck-splash-chip-tl bg-cat-pdf' },
  { label: 'JPG', className: 'ck-splash-chip-tr bg-cat-image' },
  { label: 'MP4', className: 'ck-splash-chip-bl bg-cat-media' },
  { label: 'ZIP', className: 'ck-splash-chip-br bg-cat-office' },
] as const;

export function MobileSplashScreen({ lang }: { lang: 'en' | 'id' }) {
  const [phase, setPhase] = useState<SplashPhase>('idle');
  const exitTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  useIsomorphicLayoutEffect(() => {
    const isMobileViewport = window.matchMedia('(max-width: 1023px)').matches;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === '1';
    } catch {
      alreadySeen = false;
    }

    if (
      !shouldShowMobileSplash({
        isMobileViewport,
        isStandalone,
        prefersReducedMotion,
        alreadySeen,
      })
    ) {
      document.documentElement.classList.remove('ck-splash-boot');
      return;
    }

    try {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }

    setPhase('active');

    exitTimerRef.current = window.setTimeout(() => {
      setPhase('exiting');
      exitTimerRef.current = null;
    }, 860);

    doneTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      doneTimerRef.current = null;
    }, 1200);

    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (phase === 'active' || phase === 'done') {
      document.documentElement.classList.remove('ck-splash-boot');
    }
  }, [phase]);

  if (phase === 'idle' || phase === 'done') {
    return null;
  }

  const dismissEarly = () => {
    if (phase !== 'active') return;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    setPhase('exiting');
    doneTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      doneTimerRef.current = null;
    }, 340);
  };

  return (
    <div
      id="ck-mobile-splash"
      role="presentation"
      aria-hidden="true"
      data-phase={phase}
      onClick={dismissEarly}
      className={`ck-splash-root fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-canvas px-6 select-none ${
        phase === 'exiting' ? 'pointer-events-none' : ''
      }`}
    >
      {/* Warm ambient depth halo behind the emblem */}
      <div className="ck-splash-glow pointer-events-none absolute size-[340px] rounded-full" />

      <div className="relative flex size-24 items-center justify-center">
        <span className="ck-splash-ring pointer-events-none absolute inset-0 rounded-[26px] border-2 border-ink" />

        {CONVERGING_CHIPS.map((chip) => (
          <span
            key={chip.label}
            className={`pointer-events-none absolute z-0 rounded-full border border-ink/70 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight text-primary shadow-[2px_2px_0px_rgba(24,23,21,0.16)] dark:shadow-[2px_2px_0px_rgba(0,0,0,0.45)] ${chip.className}`}
          >
            {chip.label}
          </span>
        ))}

        {/* Tactile Soft Neo-Brutalist Convertkan Mark — dead-center to hand off from OS splash */}
        <div className="ck-splash-emblem relative z-10 flex size-[84px] items-center justify-center rounded-[22px] border-2 border-[#111111] bg-[#EFC543] shadow-[5px_5px_0px_#181715] dark:shadow-[5px_5px_0px_#000000]">
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px]">
            <span className="ck-splash-sheen absolute -inset-y-6 -left-8 w-8 rotate-[24deg] bg-white/55" />
          </div>
          <svg
            viewBox="0 0 64 64"
            fill="none"
            className="relative z-10 size-[70px]"
            focusable="false"
          >
            <path
              d="M40 22c-2.2-2.2-5.2-3.5-8.5-3.5-7 0-12.5 6-12.5 13.5s5.5 13.5 12.5 13.5c3.3 0 6.3-1.3 8.5-3.5"
              stroke="#111111"
              strokeWidth="6"
              strokeLinecap="round"
              pathLength={1}
              className="ck-splash-arc"
            />
            <path
              d="M36 32h11m-4-4 4 4-4 4"
              stroke="#111111"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ck-splash-arrow"
            />
          </svg>
        </div>

        {/* Masked wordmark & local-first privacy badge anchored below the centered mark */}
        <div className="pointer-events-none absolute top-full left-1/2 mt-5 flex w-max -translate-x-1/2 flex-col items-center">
          <div className="overflow-hidden py-0.5">
            <span className="ck-splash-wordmark block font-display text-[28px] font-extrabold leading-none tracking-tight text-primary">
              Convertkan
            </span>
          </div>

          <div className="ck-splash-tagline mt-3 inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface/90 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-secondary">
            <span className="size-1.5 rounded-full bg-status-privacy" />
            <span>{lang === 'id' ? '100% LOKAL · TANPA UPLOAD' : '100% LOCAL · ZERO UPLOADS'}</span>
          </div>
        </div>
      </div>

      {/* Bottom safe-area progress micro-rail */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(2.25rem+env(safe-area-inset-bottom))] flex justify-center">
        <div className="h-1 w-28 overflow-hidden rounded-full border border-ink/30 bg-subtle">
          <div className="ck-splash-bar h-full w-full origin-left rounded-full bg-cta" />
        </div>
      </div>
    </div>
  );
}
