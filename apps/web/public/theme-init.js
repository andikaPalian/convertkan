// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

(function () {
  try {
    var stored = window.localStorage.getItem('convertkan-theme');
    var prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = stored === 'dark' || (!stored && prefersDark);
    if (isDark) {
      document.documentElement.classList.add('dark');
    }
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#141413' : '#EDEAE1');
    }
    var isMobileViewport =
      window.matchMedia && window.matchMedia('(max-width: 1023px)').matches;
    var isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean(window.navigator && window.navigator.standalone);
    var prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var alreadySeen = window.sessionStorage.getItem('convertkan-splash-seen') === '1';
    if ((isMobileViewport || isStandalone) && !prefersReducedMotion && !alreadySeen) {
      document.documentElement.classList.add('ck-splash-boot');
      window.setTimeout(function () {
        document.documentElement.classList.remove('ck-splash-boot');
      }, 2200);
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
})();
