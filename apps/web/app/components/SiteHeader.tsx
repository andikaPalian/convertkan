// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import * as m from 'motion/react-m';
import {
  ArrowRight,
  CaretDown,
  DownloadSimple,
  List,
  MagnifyingGlass,
  MoonStars,
  ShareNetwork,
  ShieldCheck,
  SunDim,
  X,
} from '@phosphor-icons/react';
import { HOME_TOOLS, filterHomeTools, type HomeToolItem } from '../lib/tool-catalog';
import { usePwaInstall } from '../lib/pwa-install';
import { SLIDING_PILL_TRANSITION, useSlidingIndicator } from '../lib/use-sliding-indicator';
import { TOOL_CATEGORY_TINT, ToolIcon } from './ToolIcon';
import type { SupportedLang } from '../lib/i18n';

type MegaMenuId = 'convert' | 'compress' | 'pdf' | 'presets';
type MobileSheetTabId = 'popular' | MegaMenuId;

const MOBILE_TAB_ORDER: MobileSheetTabId[] = ['popular', 'convert', 'compress', 'pdf', 'presets'];
const DESKTOP_MENU_ORDER: MegaMenuId[] = ['convert', 'compress', 'pdf', 'presets'];

const POPULAR_MOBILE_PATHS = [
  '/compress/pdf',
  '/compress/image',
  '/convert/image',
  '/pdf/merge',
  '/pdf/organize',
  '/convert/heic-to-jpg',
  '/tools/watermark-id',
  '/tools/ocr',
];

function resolveInitialMobileTab(pathname: string): MobileSheetTabId {
  const stripped = pathname.replace(/^\/(en|id)(?=\/|$)/, '') || '/';
  for (const menu of MEGA_MENUS) {
    if (menu.columns.some((col) => col.paths.includes(stripped))) {
      return menu.id;
    }
  }
  return 'popular';
}

interface MenuColumn {
  title: { en: string; id: string };
  paths: string[];
}

interface MegaMenuDefinition {
  id: MegaMenuId;
  label: { en: string; id: string };
  widthClass: string;
  gridClass: string;
  columns: MenuColumn[];
}

const MEGA_MENUS: MegaMenuDefinition[] = [
  {
    id: 'convert',
    label: { en: 'Convert', id: 'Konversi' },
    widthClass: 'w-[920px] max-w-[calc(100vw-2rem)]',
    gridClass: 'grid-cols-3',
    columns: [
      {
        title: { en: 'Images & PDF', id: 'Gambar & PDF' },
        paths: [
          '/convert/image',
          '/convert/png-to-jpg',
          '/convert/webp-to-jpg',
          '/convert/heic-to-jpg',
          '/convert/image-to-pdf',
          '/convert/pdf-to-jpg',
          '/convert/pdf-to-markdown',
          '/convert/pdf-to-txt',
        ],
      },
      {
        title: { en: 'Docs & Data', id: 'Dokumen & Data' },
        paths: [
          '/convert/docx-to-pdf',
          '/convert/pdf-to-docx',
          '/convert/markdown-to-pdf',
          '/convert/docx',
          '/convert/spreadsheet',
          '/convert/data',
          '/convert/json-to-csv',
          '/convert/srt-to-vtt',
        ],
      },
      {
        title: { en: 'Video, GIF & Audio', id: 'Video, GIF & Audio' },
        paths: [
          '/convert/video',
          '/convert/mov-to-mp4',
          '/convert/mp4-to-mp3',
          '/convert/image-to-gif',
          '/convert/video-to-gif',
          '/convert/gif-to-mp4',
          '/convert/audio',
        ],
      },
    ],
  },
  {
    id: 'compress',
    label: { en: 'Compress', id: 'Kompres' },
    widthClass: 'w-[540px] max-w-[calc(100vw-2rem)]',
    gridClass: 'grid-cols-2',
    columns: [
      {
        title: { en: 'Files & Media', id: 'File & Media' },
        paths: ['/compress/pdf', '/compress/image', '/compress/video'],
      },
      {
        title: { en: 'Quick Targets', id: 'Target Cepat' },
        paths: [
          '/compress/pdf-200kb',
          '/presets/id-sscasn-photo',
          '/presets/discord-upload-20mb',
        ],
      },
    ],
  },
  {
    id: 'pdf',
    label: { en: 'PDF & Tools', id: 'PDF & Alat' },
    widthClass: 'w-[580px] max-w-[calc(100vw-2rem)]',
    gridClass: 'grid-cols-2',
    columns: [
      {
        title: { en: 'Edit & Security PDF', id: 'Edit & Keamanan PDF' },
        paths: [
          '/pdf/merge',
          '/pdf/split',
          '/pdf/organize',
          '/pdf/rotate',
          '/pdf/page-numbers',
          '/pdf/watermark',
          '/pdf/sign',
          '/pdf/protect',
          '/pdf/unlock',
        ],
      },
      {
        title: { en: 'Edit Image, OCR & Archive', id: 'Edit Gambar, OCR & Arsip' },
        paths: ['/tools/edit-image', '/tools/ocr', '/tools/watermark-id', '/tools/zip'],
      },
    ],
  },
  {
    id: 'presets',
    label: { en: 'Presets', id: 'Preset' },
    widthClass: 'w-[640px] max-w-[calc(100vw-2rem)]',
    gridClass: 'grid-cols-2',
    columns: [
      {
        title: { en: 'Portals & Visa', id: 'Portal & Visa' },
        paths: [
          '/presets/id-sscasn-photo',
          '/presets/id-sscasn-document-pdf',
          '/presets/us-passport-photo',
          '/presets/schengen-visa-photo',
        ],
      },
      {
        title: { en: 'Chat, Social & Shop', id: 'Chat, Medsos & Toko' },
        paths: [
          '/presets/whatsapp-image',
          '/presets/discord-upload-20mb',
          '/presets/email-attachment-25mb',
          '/presets/instagram-feed-portrait',
          '/presets/youtube-thumbnail',
          '/presets/shopee-product-photo',
          '/presets/amazon-product-photo',
        ],
      },
    ],
  },
];

const QUICK_SEARCH_CHIPS = ['PDF', '200KB', 'KTP', 'OCR', 'MP3', 'Excel'];
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function SiteHeader({ lang }: { lang: SupportedLang }) {
  const { t } = useTranslation();
  const isId = lang === 'id';
  const location = useLocation();
  const navigate = useNavigate();

  const [isDark, setIsDark] = useState(false);
  const [openMenu, setOpenMenu] = useState<MegaMenuId | null>(null);
  const [megaMenuDir, setMegaMenuDir] = useState<1 | -1>(1);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileSheetTabId>('popular');
  const [mobileTabDir, setMobileTabDir] = useState<1 | -1>(1);
  const [mobileQuery, setMobileQuery] = useState('');
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const { mode: installMode, canInstall, promptInstall } = usePwaInstall();

  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const sheetBodyRef = useRef<HTMLDivElement>(null);
  const sheetDragRef = useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
    dy: number;
  } | null>(null);
  const sheetSpringTimerRef = useRef<number | null>(null);

  const mobileTabsIndicator = useSlidingIndicator<MobileSheetTabId>(mobileTab, {
    enabled: mobileOpen && !mobileQuery.trim(),
    centerActive: true,
  });

  const desktopNavIndicator = useSlidingIndicator<MegaMenuId>(openMenu, {
    enabled: Boolean(openMenu),
    centerActive: false,
  });

  const selectMobileTab = (next: MobileSheetTabId) => {
    if (next === mobileTab) return;
    const prevIdx = MOBILE_TAB_ORDER.indexOf(mobileTab);
    const nextIdx = MOBILE_TAB_ORDER.indexOf(next);
    setMobileTabDir(nextIdx >= prevIdx ? 1 : -1);
    setMobileTab(next);
  };

  const toggleDesktopMenu = (id: MegaMenuId) => {
    if (openMenu === id) {
      setOpenMenu(null);
      return;
    }
    if (openMenu) {
      const prevIdx = DESKTOP_MENU_ORDER.indexOf(openMenu);
      const nextIdx = DESKTOP_MENU_ORDER.indexOf(id);
      setMegaMenuDir(nextIdx >= prevIdx ? 1 : -1);
    }
    setOpenMenu(id);
  };

  const toolsByPath = useMemo(() => {
    const map = new Map<string, HomeToolItem>();
    for (const tool of HOME_TOOLS) {
      map.set(tool.path, tool);
    }
    return map;
  }, []);

  const searchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return HOME_TOOLS.filter((tool) => tool.featured);
    }
    return filterHomeTools(HOME_TOOLS, { category: 'all', query: trimmed, lang }).slice(0, 12);
  }, [lang, searchQuery]);

  const mobileSearchResults = useMemo(() => {
    const trimmed = mobileQuery.trim();
    if (!trimmed) return [];
    return filterHomeTools(HOME_TOOLS, { category: 'all', query: trimmed, lang }).slice(0, 14);
  }, [lang, mobileQuery]);

  const popularMobileTools = useMemo(
    () =>
      POPULAR_MOBILE_PATHS.map((path) => toolsByPath.get(path)).filter(
        (item): item is HomeToolItem => Boolean(item),
      ),
    [toolsByPath],
  );

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  // Close menus on route change
  useEffect(() => {
    setOpenMenu(null);
    setSearchOpen(false);
    setMobileOpen(false);
    setMobileQuery('');
  }, [location.pathname, location.hash]);

  // Global keyboard shortcuts (Ctrl+K / Cmd+K & Escape)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpenMenu(null);
        setMobileOpen(false);
        setSearchOpen((prev) => !prev);
        return;
      }
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setSearchOpen(false);
        setMobileOpen(false);
        setIosGuideOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close desktop mega menu when clicking outside
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [openMenu]);

  // Auto-focus search input and reset index when palette opens
  useEffect(() => {
    if (!searchOpen) return;
    setSelectedIndex(0);
    const id = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [searchOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Lock body scroll when modal or mobile drawer is open
  useEffect(() => {
    if (!searchOpen && !mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen, searchOpen]);

  // Reset sheet body scroll when switching tabs or typing search
  useEffect(() => {
    if (sheetBodyRef.current) {
      sheetBodyRef.current.scrollTop = 0;
    }
  }, [mobileTab, mobileQuery]);

  // Clear pending sheet spring-back timer on unmount
  useEffect(() => {
    return () => {
      if (sheetSpringTimerRef.current !== null) {
        window.clearTimeout(sheetSpringTimerRef.current);
      }
    };
  }, []);

  const handleSheetPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (sheetSpringTimerRef.current !== null) {
      window.clearTimeout(sheetSpringTimerRef.current);
      sheetSpringTimerRef.current = null;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    sheet.style.transition = 'none';
    if (backdropRef.current) {
      backdropRef.current.style.transition = 'none';
    }
    sheetDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      dy: 0,
    };
  };

  const handleSheetPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const sheet = sheetRef.current;
    if (!drag || !sheet || event.pointerId !== drag.pointerId) return;
    const rawDy = event.clientY - drag.startY;
    const dy = rawDy >= 0 ? rawDy : rawDy * 0.16;
    drag.dy = rawDy;
    sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    if (backdropRef.current) {
      const progress = Math.min(1, Math.max(0, dy / 320));
      backdropRef.current.style.opacity = String(1 - progress * 0.65);
    }
  };

  const handleSheetPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    const sheet = sheetRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    sheetDragRef.current = null;
    if (!sheet) return;

    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = drag.dy / elapsed;
    const shouldClose = drag.dy > 90 || (drag.dy > 28 && velocity > 0.45);

    if (shouldClose) {
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (backdropRef.current) {
        backdropRef.current.style.transition = '';
        backdropRef.current.style.opacity = '';
      }
      setMobileOpen(false);
    } else {
      sheet.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      sheet.style.transform = 'translate3d(0, 0, 0)';
      if (backdropRef.current) {
        backdropRef.current.style.transition = 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)';
        backdropRef.current.style.opacity = '1';
      }
      sheetSpringTimerRef.current = window.setTimeout(() => {
        if (sheetRef.current) {
          sheetRef.current.style.transition = '';
          sheetRef.current.style.transform = '';
        }
        if (backdropRef.current) {
          backdropRef.current.style.transition = '';
          backdropRef.current.style.opacity = '';
        }
        sheetSpringTimerRef.current = null;
      }, 280);
    }
  };

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', next ? '#141413' : '#EDEAE1');
    try {
      window.localStorage.setItem('convertkan-theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures.
    }
  };

  const otherLang: SupportedLang = lang === 'en' ? 'id' : 'en';
  const switchedPath = /^\/(en|id)(?=\/|$)/.test(location.pathname)
    ? location.pathname.replace(/^\/(en|id)(?=\/|$)/, `/${otherLang}`)
    : `/${otherLang}`;

  const rememberLanguage = (nextLang: SupportedLang) => {
    try {
      window.localStorage.setItem('convertkan-lang', nextLang);
    } catch {
      // Ignore storage failures.
    }
  };

  const handleInstallClick = async () => {
    setOpenMenu(null);
    if (installMode === 'native') {
      await promptInstall();
      setMobileOpen(false);
    } else if (installMode === 'ios') {
      setMobileOpen(false);
      setIosGuideOpen(true);
    }
  };

  const activeMenu = MEGA_MENUS.find((menu) => menu.id === openMenu) ?? null;

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (searchResults.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % searchResults.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + searchResults.length) % searchResults.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = searchResults[selectedIndex] ?? searchResults[0];
      if (target) {
        setSearchOpen(false);
        setSearchQuery('');
        navigate(`/${lang}${target.path}`);
      }
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <header
          ref={headerRef}
          className="sticky top-0 z-40 border-b border-border-subtle bg-canvas/95 backdrop-blur-sm"
        >
          <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-4 lg:gap-6">
              <Link
                to={`/${lang}`}
                className="inline-flex shrink-0 items-center gap-2 font-display text-[15px] font-extrabold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:gap-2.5 sm:text-lg"
              >
                <img
                  src="/icon.svg"
                  alt=""
                  className="size-7 rounded-lg sm:size-8"
                  width={32}
                  height={32}
                />
                <span>{t('brand')}</span>
              </Link>

              <nav
                ref={desktopNavIndicator.containerRef}
                className="relative hidden items-center gap-1 lg:flex"
                aria-label={isId ? 'Navigasi alat utama' : 'Primary tools navigation'}
              >
                {desktopNavIndicator.ready && openMenu ? (
                  <span
                    aria-hidden="true"
                    style={desktopNavIndicator.pillStyle}
                    className={`pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-subtle will-change-transform ${
                      desktopNavIndicator.animated ? SLIDING_PILL_TRANSITION : ''
                    }`}
                  />
                ) : null}
                {MEGA_MENUS.map((menu) => {
                  const isOpen = openMenu === menu.id;
                  return (
                    <button
                      key={menu.id}
                      ref={desktopNavIndicator.registerItem(menu.id)}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`mega-menu-${menu.id}`}
                      onClick={() => toggleDesktopMenu(menu.id)}
                      className={`relative z-10 inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        isOpen
                          ? 'text-primary'
                          : 'text-secondary hover:bg-subtle/60 hover:text-primary'
                      }`}
                    >
                      <span>{menu.label[lang]}</span>
                      <CaretDown
                        weight="bold"
                        className={`size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {canInstall ? (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  aria-label={isId ? 'Pasang Aplikasi' : 'Install App'}
                  className="hidden min-h-9 items-center gap-1.5 rounded-lg border-[1.5px] border-ink bg-cta px-2.5 py-1 text-xs font-semibold text-cta-text transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:inline-flex"
                >
                  <DownloadSimple weight="bold" className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{isId ? 'Pasang' : 'Install'}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setSearchOpen(true);
                }}
                aria-label={isId ? 'Cari alat' : 'Search tools'}
                className="inline-flex size-10 items-center justify-center rounded-lg border-[1.5px] border-ink bg-surface text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:h-9 md:w-auto md:gap-2 md:px-3"
              >
                <MagnifyingGlass weight="bold" className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden text-xs font-medium text-secondary md:inline">
                  {isId ? 'Cari alat...' : 'Search tools...'}
                </span>
                <kbd className="hidden rounded border border-border-subtle bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-secondary xl:inline">
                  Ctrl K
                </kbd>
              </button>

              <Link
                to={switchedPath}
                onClick={() => rememberLanguage(otherLang)}
                className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink bg-surface px-2 py-1 font-mono text-[11px] font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-9 sm:px-2.5 sm:text-xs"
                aria-label={
                  lang === 'en' ? 'EN | ID: Switch to Indonesian' : 'ID | EN: Ganti ke bahasa Inggris'
                }
              >
                {lang.toUpperCase()} | {otherLang.toUpperCase()}
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={lang === 'en' ? 'Toggle color theme' : 'Ubah tema warna'}
                className="inline-flex size-10 items-center justify-center rounded-lg border-[1.5px] border-ink bg-surface text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:size-9"
              >
                {isDark ? (
                  <SunDim weight="duotone" className="size-[18px]" aria-hidden="true" />
                ) : (
                  <MoonStars weight="duotone" className="size-[18px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setMobileOpen((prev) => {
                    if (!prev) {
                      setMobileQuery('');
                      setMobileTab(resolveInitialMobileTab(location.pathname));
                    }
                    return !prev;
                  });
                }}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={isId ? 'Buka menu navigasi' : 'Open navigation menu'}
                className="inline-flex size-10 items-center justify-center rounded-lg border-[1.5px] border-ink bg-surface text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:hidden"
              >
                {mobileOpen ? (
                  <X weight="bold" className="size-4.5" aria-hidden="true" />
                ) : (
                  <List weight="bold" className="size-4.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {activeMenu ? (
              <m.div
                key="mega-menu-shell"
                id={`mega-menu-${activeMenu.id}`}
                initial={{ opacity: 0, y: -8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className="absolute inset-x-0 top-full z-40 hidden justify-center px-4 pt-2 lg:flex"
              >
                <div
                  className={`overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-frame transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${activeMenu.widthClass}`}
                >
                  <div className="overflow-x-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <m.div
                        key={activeMenu.id}
                        initial={{ opacity: 0, x: megaMenuDir * 16 }}
                        animate={{ opacity: 1, x: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
                        exit={{ opacity: 0, x: megaMenuDir * -10, transition: { duration: 0.09, ease: EASE_OUT } }}
                        className={`grid gap-5 p-5 ${activeMenu.gridClass}`}
                      >
                        {activeMenu.columns.map((col) => (
                          <div key={col.title.en} className="min-w-0">
                            <p className="mb-2.5 border-b border-border-subtle px-2 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wide text-secondary">
                              {col.title[lang]}
                            </p>
                            <ul className="space-y-1">
                              {col.paths.map((toolPath) => {
                                const tool = toolsByPath.get(toolPath);
                                if (!tool) return null;
                                const fullPath = `/${lang}${tool.path}`;
                                const isCurrent = location.pathname === fullPath;
                                return (
                                  <li key={tool.id}>
                                    <Link
                                      to={fullPath}
                                      onClick={() => setOpenMenu(null)}
                                      className={`group flex items-center gap-2.5 rounded-xl px-2 py-2 transition-[background-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                                        isCurrent ? 'bg-subtle' : 'hover:bg-subtle/75'
                                      }`}
                                    >
                                      <span
                                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
                                      >
                                        <ToolIcon icon={tool.icon} className="size-4" />
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-semibold leading-snug text-primary">
                                          {tool.label[lang]}
                                        </span>
                                        <span className="mt-0.5 block truncate font-mono text-[10px] text-secondary">
                                          {tool.tag}
                                        </span>
                                      </span>
                                      <ArrowRight
                                        weight="bold"
                                        className="size-3.5 shrink-0 -translate-x-0.5 text-secondary opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:text-primary group-hover:opacity-100 group-focus-visible:opacity-100"
                                        aria-hidden="true"
                                      />
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </m.div>
                    </AnimatePresence>
                  </div>

                  <div className="flex items-center justify-between border-t border-border-subtle bg-subtle/60 px-5 py-2.5 text-xs">
                    <Link
                      to={`/${lang}/privacy`}
                      onClick={() => setOpenMenu(null)}
                      className="inline-flex items-center gap-1.5 font-medium text-secondary hover:text-primary"
                    >
                      <ShieldCheck weight="duotone" className="size-4 text-status-privacy" aria-hidden="true" />
                      {isId ? '100% lokal, nol upload' : '100% local, zero uploads'}
                    </Link>
                    <Link
                      to={`/${lang}#categories`}
                      onClick={() => setOpenMenu(null)}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      {isId ? 'Lihat semua alat' : 'Browse all tools'}
                      <ArrowRight weight="bold" className="size-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </m.div>
            ) : null}
          </AnimatePresence>
        </header>

        <AnimatePresence>
          {searchOpen ? (
            <m.div
              key="quick-search-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              onClick={() => setSearchOpen(false)}
              className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
            >
              <m.div
                role="dialog"
                aria-modal="true"
                aria-label={isId ? 'Pencarian cepat alat' : 'Quick tool search'}
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                onClick={(event) => event.stopPropagation()}
                className="w-full max-w-xl overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-frame"
              >
                <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
                  <MagnifyingGlass weight="bold" className="size-4.5 shrink-0 text-secondary" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    role="searchbox"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    aria-label={isId ? 'Cari alat cepat' : 'Quick search tools'}
                    placeholder={
                      isId
                        ? 'Ketik nama alat: PDF, KTP, 200KB, OCR, MP3...'
                        : 'Type a tool: PDF, 200KB, OCR, Excel, MP3...'
                    }
                    className="w-full bg-transparent text-base text-primary placeholder:text-secondary focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    aria-label={isId ? 'Tutup pencarian' : 'Close search'}
                    onClick={() => setSearchOpen(false)}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-subtle text-secondary hover:text-primary"
                  >
                    <X weight="bold" className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="max-h-[60vh] overflow-y-auto p-2">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <p className="text-sm font-semibold text-primary">
                        {isId
                          ? `Tidak ada alat untuk "${searchQuery.trim()}".`
                          : `No tools found for "${searchQuery.trim()}".`}
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                        {QUICK_SEARCH_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setSearchQuery(chip)}
                            className="inline-flex min-h-8 items-center rounded-full border border-ink bg-surface px-3 py-1 text-xs font-medium text-primary hover:bg-highlight hover:text-[#111111]"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="px-3 pt-1.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-secondary">
                        {searchQuery.trim()
                          ? isId
                            ? `Hasil (${searchResults.length})`
                            : `Results (${searchResults.length})`
                          : isId
                            ? 'Alat populer'
                            : 'Popular tools'}
                      </p>
                      <ul className="space-y-0.5">
                        {searchResults.map((tool, index) => {
                          const isSelected = index === selectedIndex;
                          return (
                            <li key={tool.id}>
                              <Link
                                to={`/${lang}${tool.path}`}
                                onClick={() => {
                                  setSearchOpen(false);
                                  setSearchQuery('');
                                }}
                                onMouseEnter={() => setSelectedIndex(index)}
                                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                                  isSelected ? 'bg-subtle' : 'hover:bg-subtle/60'
                                }`}
                              >
                                <span
                                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
                                >
                                  <ToolIcon icon={tool.icon} className="size-4.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold text-primary">
                                    {tool.label[lang]}
                                  </span>
                                  <span className="block truncate text-xs text-secondary">
                                    {tool.description[lang]}
                                  </span>
                                </span>
                                <span className="hidden shrink-0 rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] text-secondary sm:inline">
                                  {tool.tag}
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>

                <div className="hidden items-center justify-between border-t border-border-subtle bg-subtle/50 px-4 py-2 font-mono text-[10px] text-secondary sm:flex">
                  <span>↑↓ {isId ? 'pilih' : 'navigate'} · Enter {isId ? 'buka' : 'open'}</span>
                  <span>Esc {isId ? 'tutup' : 'close'}</span>
                </div>
              </m.div>
            </m.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {mobileOpen ? (
            <m.div
              ref={backdropRef}
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[2px] lg:hidden"
            >
              <m.aside
                ref={sheetRef}
                id="mobile-nav-drawer"
                aria-label={isId ? 'Menu navigasi' : 'Navigation menu'}
                initial={{ y: '100%' }}
                animate={{
                  y: 0,
                  transition: { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 },
                }}
                exit={{
                  y: '100%',
                  transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
                }}
                onClick={(event) => event.stopPropagation()}
                className="flex h-[76dvh] max-h-[680px] w-full flex-col overflow-hidden rounded-t-2xl border-t-[1.5px] border-ink bg-canvas shadow-2xl will-change-transform"
              >
                <div
                  onPointerDown={handleSheetPointerDown}
                  onPointerMove={handleSheetPointerMove}
                  onPointerUp={handleSheetPointerEnd}
                  onPointerCancel={handleSheetPointerEnd}
                  className="shrink-0 touch-none select-none px-4 pt-2.5 pb-2"
                >
                  <div
                    className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-border-subtle"
                    aria-hidden="true"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/${lang}`}
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-9 items-center gap-2 font-display text-sm font-extrabold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <img
                        src="/icon.svg"
                        alt=""
                        className="size-6 rounded-md"
                        width={24}
                        height={24}
                      />
                      <span>{t('brand')}</span>
                      <span className="rounded-full border border-border-subtle bg-surface px-2 py-0.5 font-sans text-[10px] font-semibold text-secondary">
                        {isId ? 'Beranda' : 'Home'}
                      </span>
                    </Link>
                    <button
                      type="button"
                      aria-label={isId ? 'Tutup menu' : 'Close menu'}
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex size-11 items-center justify-center rounded-full border border-border-subtle bg-surface text-primary transition-colors hover:border-ink hover:bg-subtle active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:size-9"
                    >
                      <X weight="bold" className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="shrink-0 px-4 pb-3">
                  <div className="relative">
                    <MagnifyingGlass
                      weight="bold"
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      role="searchbox"
                      value={mobileQuery}
                      onChange={(event) => setMobileQuery(event.target.value)}
                      placeholder={isId ? 'Cari alat cepat...' : 'Quick search tools...'}
                      aria-label={isId ? 'Cari alat cepat' : 'Quick search tools'}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-surface py-2 pr-12 pl-9 text-base text-primary placeholder:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                    />
                    {mobileQuery ? (
                      <button
                        type="button"
                        aria-label={isId ? 'Hapus pencarian' : 'Clear search'}
                        onClick={() => setMobileQuery('')}
                        className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-secondary hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        <X weight="bold" className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {!mobileQuery.trim() ? (
                  <div
                    data-tab-scroller
                    className="no-scrollbar shrink-0 overflow-x-auto border-b border-border-subtle px-4 pb-3"
                  >
                    <div
                      ref={mobileTabsIndicator.containerRef}
                      role="group"
                      aria-label={isId ? 'Kategori navigasi' : 'Navigation categories'}
                      className="relative inline-flex min-w-full flex-nowrap items-center gap-1.5"
                    >
                      {mobileTabsIndicator.ready ? (
                        <span
                          aria-hidden="true"
                          style={mobileTabsIndicator.pillStyle}
                          className={`pointer-events-none absolute top-0 left-0 z-0 rounded-full border border-ink bg-cta will-change-transform ${
                            mobileTabsIndicator.animated ? SLIDING_PILL_TRANSITION : ''
                          }`}
                        />
                      ) : null}
                      {(
                        [
                          { id: 'popular' as MobileSheetTabId, label: isId ? 'Populer' : 'Popular' },
                          ...MEGA_MENUS.map((menu) => ({
                            id: menu.id as MobileSheetTabId,
                            label: menu.label[lang],
                          })),
                        ]
                      ).map((tab) => {
                        const isActive = mobileTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            ref={mobileTabsIndicator.registerItem(tab.id)}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => selectMobileTab(tab.id)}
                            className={`relative z-10 inline-flex min-h-9 shrink-0 items-center overflow-hidden rounded-full border bg-transparent px-3.5 text-xs font-semibold transition-[color,border-color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                              isActive
                                ? 'border-transparent text-cta-text'
                                : 'border-border-subtle text-primary hover:border-ink hover:bg-subtle/60'
                            }`}
                          >
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div
                  ref={sheetBodyRef}
                  className="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-3.5"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <m.div
                      key={mobileQuery.trim() ? 'search' : mobileTab}
                      initial={
                        mobileQuery.trim()
                          ? { opacity: 0, y: 6 }
                          : { opacity: 0, x: mobileTabDir * 18 }
                      }
                      animate={
                        mobileQuery.trim()
                          ? { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT } }
                          : { opacity: 1, x: 0, transition: { duration: 0.22, ease: EASE_OUT } }
                      }
                      exit={
                        mobileQuery.trim()
                          ? { opacity: 0, y: -4, transition: { duration: 0.08, ease: EASE_OUT } }
                          : { opacity: 0, x: mobileTabDir * -10, transition: { duration: 0.09, ease: EASE_OUT } }
                      }
                    >
                  {mobileQuery.trim() ? (
                    mobileSearchResults.length === 0 ? (
                      <div className="py-6 text-center">
                        <p className="text-sm font-semibold text-primary">
                          {isId
                            ? `Tidak ada alat untuk "${mobileQuery.trim()}".`
                            : `No tools matched "${mobileQuery.trim()}".`}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                          {QUICK_SEARCH_CHIPS.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setMobileQuery(chip)}
                              className="inline-flex min-h-9 items-center rounded-full border border-border-subtle bg-surface px-3 text-xs font-medium text-primary hover:border-ink"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {mobileSearchResults.map((tool) => {
                          const isCurrent = location.pathname === `/${lang}${tool.path}`;
                          return (
                            <li key={`mobile-search-${tool.id}`}>
                              <Link
                                to={`/${lang}${tool.path}`}
                                onClick={() => setMobileOpen(false)}
                                className={`flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-primary transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] ${
                                  isCurrent ? 'bg-subtle ring-1 ring-ink/30' : 'hover:bg-subtle/70'
                                }`}
                              >
                                <span
                                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
                                >
                                  <ToolIcon icon={tool.icon} className="size-4" />
                                </span>
                                <span className="min-w-0 flex-1 truncate">{tool.label[lang]}</span>
                                {isCurrent ? (
                                  <span
                                    className="size-2 shrink-0 rounded-full bg-status-privacy"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )
                  ) : mobileTab === 'popular' ? (
                    <div>
                      <p className="mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-secondary">
                        {isId ? 'Paling sering dipakai' : 'Most used'}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {popularMobileTools.map((tool) => {
                          const isCurrent = location.pathname === `/${lang}${tool.path}`;
                          return (
                            <Link
                              key={`mobile-popular-${tool.id}`}
                              to={`/${lang}${tool.path}`}
                              onClick={() => setMobileOpen(false)}
                              className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-xs font-semibold text-primary transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] ${
                                isCurrent
                                  ? 'border-ink bg-subtle'
                                  : 'border-border-subtle bg-surface hover:border-ink'
                              }`}
                            >
                              <span
                                className={`flex size-7 shrink-0 items-center justify-center rounded-md border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
                              >
                                <ToolIcon icon={tool.icon} className="size-3.5" />
                              </span>
                              <span className="min-w-0 flex-1 truncate leading-snug">
                                {tool.label[lang]}
                              </span>
                              {isCurrent ? (
                                <span
                                  className="size-1.5 shrink-0 rounded-full bg-status-privacy"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    (() => {
                      const selectedMenu = MEGA_MENUS.find((menu) => menu.id === mobileTab);
                      if (!selectedMenu) return null;
                      return (
                        <div className="space-y-4">
                          {selectedMenu.columns.map((column) => (
                            <div key={`${selectedMenu.id}-${column.title.en}`}>
                              <p className="mb-1.5 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-secondary">
                                {column.title[lang]}
                              </p>
                              <ul className="space-y-1">
                                {column.paths.map((toolPath) => {
                                  const tool = toolsByPath.get(toolPath);
                                  if (!tool) return null;
                                  const isCurrent = location.pathname === `/${lang}${tool.path}`;
                                  return (
                                    <li key={`${selectedMenu.id}-${tool.id}`}>
                                      <Link
                                        to={`/${lang}${tool.path}`}
                                        onClick={() => setMobileOpen(false)}
                                        className={`flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-primary transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] ${
                                          isCurrent
                                            ? 'bg-subtle ring-1 ring-ink/30'
                                            : 'hover:bg-subtle/70'
                                        }`}
                                      >
                                        <span
                                          className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
                                        >
                                          <ToolIcon icon={tool.icon} className="size-4" />
                                        </span>
                                        <span className="min-w-0 flex-1 truncate">
                                          {tool.label[lang]}
                                        </span>
                                        {isCurrent ? (
                                          <span
                                            className="size-2 shrink-0 rounded-full bg-status-privacy"
                                            aria-hidden="true"
                                          />
                                        ) : null}
                                      </Link>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          ))}
                        </div>
                      );
                    })()
                  )}
                    </m.div>
                  </AnimatePresence>
                </div>

                <div className="shrink-0 space-y-2.5 border-t border-border-subtle bg-subtle/45 px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))]">
                  {canInstall ? (
                    <button
                      type="button"
                      onClick={() => void handleInstallClick()}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-ink bg-cta px-4 py-2 text-xs font-semibold text-cta-text transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <DownloadSimple weight="bold" className="size-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isId ? 'Pasang Aplikasi (Offline)' : 'Install App (Offline)'}
                      </span>
                    </button>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <Link
                        to={`/${lang}/privacy`}
                        onClick={() => setMobileOpen(false)}
                        className="inline-flex min-h-9 items-center text-secondary hover:text-primary"
                      >
                        {t('nav.privacy')}
                      </Link>
                      <Link
                        to={`/${lang}/licenses`}
                        onClick={() => setMobileOpen(false)}
                        className="inline-flex min-h-9 items-center text-secondary hover:text-primary"
                      >
                        {t('nav.licenses')}
                      </Link>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-status-privacy">
                      {isId ? '100% Lokal' : '100% Local'}
                    </span>
                  </div>
                </div>
              </m.aside>
            </m.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {iosGuideOpen ? (
            <m.div
              key="ios-install-guide"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
              onClick={() => setIosGuideOpen(false)}
            >
              <m.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="ios-install-title"
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                onClick={(event) => event.stopPropagation()}
                className="w-full max-w-sm overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-frame"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2
                    id="ios-install-title"
                    className="font-display text-base font-bold text-primary"
                  >
                    {isId ? 'Pasang di iPhone / iPad' : 'Install on iPhone / iPad'}
                  </h2>
                  <button
                    type="button"
                    aria-label={isId ? 'Tutup panduan' : 'Close guide'}
                    onClick={() => setIosGuideOpen(false)}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-secondary hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <X weight="bold" className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <ol className="mt-4 space-y-3 text-sm text-secondary">
                  <li className="flex items-start gap-2.5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-ink bg-subtle font-mono text-xs font-bold text-primary">
                      1
                    </span>
                    <span className="leading-snug">
                      {isId ? 'Ketuk tombol Bagikan ' : 'Tap the Share button '}
                      <ShareNetwork
                        weight="duotone"
                        className="inline size-4 align-text-bottom text-primary"
                        aria-hidden="true"
                      />
                      {isId ? ' di bar Safari.' : ' in the Safari toolbar.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-ink bg-subtle font-mono text-xs font-bold text-primary">
                      2
                    </span>
                    <span className="leading-snug">
                      {isId
                        ? 'Pilih "Tambahkan ke Layar Utama" (Add to Home Screen).'
                        : 'Select "Add to Home Screen".'}
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(false)}
                  className="mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-xl border-[1.5px] border-ink bg-cta px-4 py-2 text-xs font-semibold text-cta-text"
                >
                  {isId ? 'Mengerti' : 'Got it'}
                </button>
              </m.div>
            </m.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {activeMenu ? (
            <m.div
              key="mega-menu-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              onClick={() => setOpenMenu(null)}
              aria-hidden="true"
              className="fixed inset-x-0 top-16 bottom-0 z-30 hidden bg-black/25 backdrop-blur-[1px] lg:block"
            />
          ) : null}
        </AnimatePresence>
      </LazyMotion>
    </MotionConfig>
  );
}
