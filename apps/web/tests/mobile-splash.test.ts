// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { describe, expect, it } from 'vitest';
import { shouldShowMobileSplash } from '../app/components/MobileSplashScreen';

describe('shouldShowMobileSplash', () => {
  it('shows on mobile viewport first visit', () => {
    expect(
      shouldShowMobileSplash({
        isMobileViewport: true,
        isStandalone: false,
        prefersReducedMotion: false,
        alreadySeen: false,
      }),
    ).toBe(true);
  });

  it('shows on standalone PWA launch even on wide viewport', () => {
    expect(
      shouldShowMobileSplash({
        isMobileViewport: false,
        isStandalone: true,
        prefersReducedMotion: false,
        alreadySeen: false,
      }),
    ).toBe(true);
  });

  it('skips on non-standalone desktop viewport', () => {
    expect(
      shouldShowMobileSplash({
        isMobileViewport: false,
        isStandalone: false,
        prefersReducedMotion: false,
        alreadySeen: false,
      }),
    ).toBe(false);
  });

  it('skips when already seen in the current session', () => {
    expect(
      shouldShowMobileSplash({
        isMobileViewport: true,
        isStandalone: true,
        prefersReducedMotion: false,
        alreadySeen: true,
      }),
    ).toBe(false);
  });

  it('skips when prefers-reduced-motion is enabled', () => {
    expect(
      shouldShowMobileSplash({
        isMobileViewport: true,
        isStandalone: true,
        prefersReducedMotion: true,
        alreadySeen: false,
      }),
    ).toBe(false);
  });
});
