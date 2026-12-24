// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, LazyMotion, MotionConfig, domMax } from 'motion/react';
import * as m from 'motion/react-m';
import {
  AirplaneTilt,
  ArrowClockwise,
  ArrowRight,
  ArrowUpRight,
  ArrowsLeftRight,
  BracketsCurly,
  Camera,
  CaretDown,
  ChatCircleDots,
  Coffee,
  FileArrowUp,
  FileDoc,
  FilePdf,
  Files,
  FileText,
  FileZip,
  FilmSlate,
  FolderOpen,
  Gif,
  GitBranch,
  HandHeart,
  Heart,
  IdentificationCard,
  ImageSquare,
  ImagesSquare,
  ListNumbers,
  LockKey,
  LockKeyOpen,
  MagnifyingGlass,
  Scan,
  Scissors,
  ShareNetwork,
  ShieldCheck,
  SquaresFour,
  Stamp,
  Storefront,
  Subtitles,
  Table,
  TerminalWindow,
  Trash,
  TrayArrowUp,
  VideoCamera,
  Waveform,
  X,
} from '@phosphor-icons/react';
import { prepareFiles, useWorkspaceStore } from '../lib/store';
import { HistoryPanel } from '../components/HistoryPanel';
import {
  HOME_TOOLS,
  filterHomeTools,
  type HomeToolCategory,
  type HomeToolIconId,
  type HomeToolItem,
} from '../lib/tool-catalog';
import { APP_ENV } from '../lib/env';
import { PRESETS } from '@convertkan/presets';
import { AlertBanner, Badge, Button, CategoryCard } from '@convertkan/ui';
import { isSupportedLang, type SupportedLang } from '../lib/i18n';

export function meta({ params }: { params: { lang?: string } }) {
  const isId = params.lang === 'id';
  return [
    {
      title: isId
        ? 'Convertkan: Konverter & Kompresor File 100% Lokal di Browser'
        : 'Convertkan: 100% Browser-Local File Converter & Compressor',
    },
    {
      name: 'description',
      content: isId
        ? 'Konversi dan kompres PDF, gambar, video, audio, dokumen, dan arsip ZIP langsung di browser tanpa upload.'
        : 'Convert and compress PDF, images, video, audio, documents, and ZIP archives locally in your browser with zero uploads.',
    },
  ];
}

type HomeTabId = 'all' | HomeToolCategory;

const TAB_ACCEPT: Record<HomeTabId, string | undefined> = {
  all: undefined,
  pdf: 'application/pdf,.pdf',
  image: 'image/*,.heic,.heif,.svg',
  media:
    'video/*,audio/*,.mp4,.webm,.mov,.mkv,.avi,.wmv,.flv,.3gp,.m4a,.aac,.ogg,.wav,.mp3,.flac,.gif',
  archive:
    '.zip,.docx,.xlsx,.ods,.json,.yaml,.yml,.xml,.csv,.srt,.vtt,application/zip,application/json,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet',
  preset: 'image/*,video/*,application/pdf,.pdf',
};

const CATEGORY_TINT: Record<HomeToolCategory, string> = {
  pdf: 'bg-cat-pdf',
  image: 'bg-cat-image',
  media: 'bg-cat-media',
  archive: 'bg-cat-office',
  preset: 'bg-cat-preset',
};

function renderToolIcon(icon: HomeToolIconId) {
  const cls = 'size-5';
  switch (icon) {
    case 'pdf-compress':
      return <FilePdf weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-merge':
      return <Files weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-split':
      return <Scissors weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-organize':
      return <SquaresFour weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-numbers':
      return <ListNumbers weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-rotate':
      return <ArrowClockwise weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-watermark':
      return <Stamp weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-protect':
      return <LockKey weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-unlock':
      return <LockKeyOpen weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-to-image':
      return <ImagesSquare weight="duotone" className={cls} aria-hidden="true" />;
    case 'pdf-to-txt':
      return <FileText weight="duotone" className={cls} aria-hidden="true" />;
    case 'ocr':
      return <Scan weight="duotone" className={cls} aria-hidden="true" />;
    case 'image-compress':
      return <ImageSquare weight="duotone" className={cls} aria-hidden="true" />;
    case 'image-convert':
      return <ArrowsLeftRight weight="duotone" className={cls} aria-hidden="true" />;
    case 'heic':
      return <Camera weight="duotone" className={cls} aria-hidden="true" />;
    case 'image-to-pdf':
      return <FileArrowUp weight="duotone" className={cls} aria-hidden="true" />;
    case 'id-card':
      return <IdentificationCard weight="duotone" className={cls} aria-hidden="true" />;
    case 'video-compress':
      return <FilmSlate weight="duotone" className={cls} aria-hidden="true" />;
    case 'video-convert':
      return <VideoCamera weight="duotone" className={cls} aria-hidden="true" />;
    case 'gif':
      return <Gif weight="duotone" className={cls} aria-hidden="true" />;
    case 'audio':
      return <Waveform weight="duotone" className={cls} aria-hidden="true" />;
    case 'spreadsheet':
      return <Table weight="duotone" className={cls} aria-hidden="true" />;
    case 'docx':
      return <FileDoc weight="duotone" className={cls} aria-hidden="true" />;
    case 'code-data':
      return <BracketsCurly weight="duotone" className={cls} aria-hidden="true" />;
    case 'subtitles':
      return <Subtitles weight="duotone" className={cls} aria-hidden="true" />;
    case 'zip':
      return <FileZip weight="duotone" className={cls} aria-hidden="true" />;
    case 'preset-chat':
      return <ChatCircleDots weight="duotone" className={cls} aria-hidden="true" />;
    case 'preset-social':
      return <ShareNetwork weight="duotone" className={cls} aria-hidden="true" />;
    case 'preset-market':
      return <Storefront weight="duotone" className={cls} aria-hidden="true" />;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ToolLinkCard({ tool, lang }: { tool: HomeToolItem; lang: SupportedLang }) {
  return (
    <Link
      to={`/${lang}${tool.path}`}
      className="group flex w-full flex-col rounded-xl border-[1.5px] border-ink bg-surface p-4 transition-all duration-150 ease-out hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink text-primary ${CATEGORY_TINT[tool.category]}`}
        >
          {renderToolIcon(tool.icon)}
        </div>
        <span className="rounded border border-border-subtle bg-subtle px-2 py-0.5 font-mono text-[11px] font-medium text-secondary">
          {tool.tag}
        </span>
      </div>
      <div className="mt-3">
        <h3 className="font-display text-[15px] font-bold leading-snug text-primary group-hover:underline group-hover:underline-offset-2">
          {tool.label[lang]}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-secondary">{tool.description[lang]}</p>
      </div>
    </Link>
  );
}

type PresetFilterTabId = 'all' | 'official' | 'messaging' | 'social' | 'marketplace';

function getPresetVisual(category: (typeof PRESETS)[number]['category']) {
  switch (category) {
    case 'government-portal':
    case 'passport':
      return {
        tint: 'bg-cat-preset/80',
        icon: <IdentificationCard weight="duotone" className="size-4" aria-hidden="true" />,
      };
    case 'messaging':
      return {
        tint: 'bg-cat-media/80',
        icon: <ChatCircleDots weight="duotone" className="size-4" aria-hidden="true" />,
      };
    case 'social':
      return {
        tint: 'bg-cat-image/80',
        icon: <ShareNetwork weight="duotone" className="size-4" aria-hidden="true" />,
      };
    case 'marketplace':
      return {
        tint: 'bg-cat-office/80',
        icon: <Storefront weight="duotone" className="size-4" aria-hidden="true" />,
      };
  }
}

function formatPresetLimit(preset: (typeof PRESETS)[number]): string {
  const parts: string[] = [preset.outputFormat.toUpperCase()];
  if (preset.maxBytes) {
    if (preset.maxBytes >= 1024 * 1024) {
      parts.push(`≤ ${Math.round(preset.maxBytes / (1024 * 1024))} MB`);
    } else {
      parts.push(`≤ ${Math.round(preset.maxBytes / 1024)} KB`);
    }
  }
  return parts.join(' ');
}

function formatPresetDimensions(preset: (typeof PRESETS)[number]): string | null {
  const parts: string[] = [];
  if (preset.width && preset.height) {
    parts.push(`${preset.width}×${preset.height} px`);
  }
  if (preset.aspectRatio) {
    parts.push(preset.aspectRatio);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

const EXAMPLE_SEARCH_CHIPS = ['PDF', '200KB', 'KTP', 'OCR', 'MP3', 'Excel'];
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const VIEWPORT_ONCE = { once: true, amount: 0.12 } as const;

export default function HomePage() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const isId = lang === 'id';
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<HomeTabId>('all');
  const [presetTab, setPresetTab] = useState<PresetFilterTabId>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [zipStatus, setZipStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const { files, addFiles, removeFile, clearFiles } = useWorkspaceStore();

  const handleFilesSelected = useCallback(
    async (selected: File[]) => {
      setZipStatus(null);
      try {
        addFiles(await prepareFiles(selected));
      } catch (err) {
        setZipStatus(String(err));
      }
    },
    [addFiles],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const pasted = Array.from(event.clipboardData?.files ?? []);
      if (pasted.length > 0) {
        void handleFilesSelected(pasted);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilesSelected]);

  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('share');
    if (!token) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    const channel = new MessageChannel();
    const fail = () => {
      channel.port1.close();
      setZipStatus(
        isId
          ? 'Bagikan ulang file atau pilih dari perangkat.'
          : 'Share again or select files from your device.',
      );
    };
    const timer = window.setTimeout(fail, 5000);
    channel.port1.onmessage = ({ data }: MessageEvent<File[]>) => {
      clearTimeout(timer);
      channel.port1.close();
      if (data.length) void handleFilesSelected(data);
      else fail();
    };
    navigator.serviceWorker?.controller?.postMessage({ type: 'take-share', token }, [channel.port2]);
  }, [handleFilesSelected, isId]);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) {
      void handleFilesSelected(dropped);
    }
  };

  const handleDownloadZip = async () => {
    if (files.length === 0) return;
    const { runLocal } = await import('@convertkan/converters');
    const blob = await runLocal((api) => api.zip(files.map((item) => item.file)));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'convertkan-bundle.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setZipStatus(t('dropzone.zipSuccess'));
  };

  const isFiltering = searchQuery.trim().length > 0 || activeTab !== 'all';

  const visibleTools = useMemo(() => {
    if (!isFiltering) {
      return HOME_TOOLS.filter((tool) => tool.featured);
    }
    return filterHomeTools(HOME_TOOLS, {
      category: activeTab,
      query: searchQuery,
      lang,
    });
  }, [activeTab, isFiltering, lang, searchQuery]);

  const smartSuggestions = useMemo(() => {
    if (files.length === 0) return [];
    const formats = new Set(files.map((item) => item.detected.id));
    const list: Array<{ label: string; to: string }> = [];
    const seen = new Set<string>();
    const pushUnique = (label: string, to: string) => {
      if (seen.has(to)) return;
      seen.add(to);
      list.push({ label, to });
    };

    if (formats.has('pdf')) {
      pushUnique(isId ? 'Kompres PDF' : 'Compress PDF', `/${lang}/compress/pdf`);
      pushUnique(isId ? 'Gabung PDF' : 'Merge PDF', `/${lang}/pdf/merge`);
      pushUnique(isId ? 'Atur Halaman' : 'Organize Pages', `/${lang}/pdf/organize`);
      pushUnique(isId ? 'Pisah PDF' : 'Split PDF', `/${lang}/pdf/split`);
      pushUnique('PDF → JPG', `/${lang}/convert/pdf-to-jpg`);
      pushUnique('PDF → TXT', `/${lang}/convert/pdf-to-txt`);
      pushUnique('OCR · Searchable PDF', `/${lang}/tools/ocr`);
      pushUnique(isId ? 'Kunci PDF' : 'Protect', `/${lang}/pdf/protect`);
      pushUnique(isId ? 'Buka PDF' : 'Unlock', `/${lang}/pdf/unlock`);
      pushUnique('Watermark', `/${lang}/pdf/watermark`);
      pushUnique(isId ? 'Watermark KTP / ID' : 'ID Watermark', `/${lang}/tools/watermark-id`);
    }
    if (
      formats.has('jpg') ||
      formats.has('png') ||
      formats.has('webp') ||
      formats.has('avif') ||
      formats.has('heic') ||
      formats.has('svg') ||
      formats.has('bmp') ||
      formats.has('gif')
    ) {
      pushUnique(isId ? 'Kompres Target KB' : 'Compress to Target KB', `/${lang}/compress/image`);
      pushUnique(isId ? 'Ubah Format' : 'Convert Format', `/${lang}/convert/image`);
      pushUnique('Images → PDF', `/${lang}/convert/image-to-pdf`);
      pushUnique('SSCASN ≤ 200 KB', `/${lang}/presets/id-sscasn-photo`);
      pushUnique(isId ? 'Watermark KTP / ID' : 'ID Watermark', `/${lang}/tools/watermark-id`);
      pushUnique('OCR · Searchable PDF', `/${lang}/tools/ocr`);
    }
    if (formats.has('gif')) {
      pushUnique('GIF → MP4', `/${lang}/convert/gif-to-mp4`);
    }
    if (
      formats.has('mp4') ||
      formats.has('webm') ||
      formats.has('mov') ||
      formats.has('mkv') ||
      formats.has('avi') ||
      formats.has('wmv') ||
      formats.has('flv') ||
      formats.has('3gp')
    ) {
      pushUnique(isId ? 'Kompres Video' : 'Compress Video', `/${lang}/compress/video`);
      pushUnique(isId ? 'Konversi / Potong Video' : 'Convert / Trim Video', `/${lang}/convert/video`);
      pushUnique('Video → GIF', `/${lang}/convert/video-to-gif`);
      pushUnique(isId ? 'Ekstrak Audio' : 'Extract Audio', `/${lang}/convert/audio`);
      pushUnique('Discord ≤ 20 MB', `/${lang}/presets/discord-upload-20mb`);
    }
    if (
      formats.has('m4a') ||
      formats.has('aac') ||
      formats.has('ogg') ||
      formats.has('wav') ||
      formats.has('mp3') ||
      formats.has('flac')
    ) {
      pushUnique(isId ? 'Konversi Audio' : 'Convert Audio', `/${lang}/convert/audio`);
    }
    if (formats.has('zip')) {
      pushUnique(isId ? 'Ekstrak ZIP' : 'Extract ZIP', `/${lang}/tools/zip`);
    }
    if (formats.has('docx')) {
      pushUnique('DOCX → TXT / HTML / MD', `/${lang}/convert/docx`);
    }
    if (formats.has('xlsx') || formats.has('ods') || formats.has('csv')) {
      pushUnique('XLSX ↔ ODS ↔ CSV ↔ JSON', `/${lang}/convert/spreadsheet`);
    }
    if (formats.has('json') || formats.has('yaml') || formats.has('xml')) {
      pushUnique('JSON ↔ YAML ↔ XML', `/${lang}/convert/data`);
    }
    if (formats.has('json') || formats.has('csv')) {
      pushUnique('JSON ↔ CSV', `/${lang}/convert/json-to-csv`);
    }
    if (formats.has('srt') || formats.has('vtt')) {
      pushUnique('SRT ↔ VTT', `/${lang}/convert/srt-to-vtt`);
    }
    return list;
  }, [files, isId, lang]);

  const tabs: Array<{ id: HomeTabId; label: string }> = [
    { id: 'all', label: t('dropzone.tabAll') },
    { id: 'pdf', label: t('dropzone.tabPdf') },
    { id: 'image', label: t('dropzone.tabImage') },
    { id: 'media', label: t('dropzone.tabMedia') },
    { id: 'archive', label: isId ? 'Arsip & Data' : 'Archive & Data' },
    { id: 'preset', label: t('dropzone.tabPreset') },
  ];

  const faqItems = isId
    ? [
        {
          q: 'Apakah dokumen ber-e-Meterai atau tanda tangan digital aman di sini?',
          a: 'Mengubah atau mengompres ulang PDF bertanda tangan digital dapat membatalkan validitas kriptografis tanda tangan tersebut. Convertkan memeriksa keberadaan tanda tangan PDF di browser sebelum memproses dan menampilkan peringatan otomatis.',
        },
        {
          q: 'Kenapa beberapa fitur seperti MP3, Ghostscript, atau OCR perlu mengunduh file tambahan?',
          a: 'Agar halaman utama tetap ringan, mesin besar seperti Ghostscript WASM, ffmpeg.wasm (untuk MP3/FLAC/video lawas), dan model OCR Bahasa Indonesia/Inggris (tessdata) hanya diunduh satu kali saat Anda membutuhkannya. Unduhan diperiksa dengan hash SHA-256 sebelum dijalankan lalu disimpan di cache browser.',
        },
        {
          q: 'Apakah ada batas ukuran file atau kuota harian?',
          a: 'Tidak ada kuota harian, akun, atau watermark dari server. Batas praktis hanya bergantung pada RAM perangkat dan browser Anda. Untuk file sangat besar, Convertkan menampilkan peringatan memori agar proses tetap stabil.',
        },
        {
          q: 'Bisakah Convertkan dipakai saat offline?',
          a: 'Ya. Setelah halaman dan tool yang Anda pakai selesai dimuat, Service Worker menyimpan aset lokal sehingga konversi seperti gambar, PDF, DOCX, spreadsheet, dan data tetap berjalan bahkan dalam Mode Pesawat.',
        },
      ]
    : [
        {
          q: 'Is it safe to compress or edit digitally signed PDFs?',
          a: 'Re-saving or compressing a PDF with a digital signature (including e-Meterai) can invalidate its cryptographic signature. Convertkan scans PDFs locally before processing and warns you automatically when a signature is detected.',
        },
        {
          q: 'Why do MP3 encoding, Ghostscript, or OCR download extra files?',
          a: 'To keep the initial page fast and lightweight, heavy engines like Ghostscript WASM, ffmpeg.wasm (for MP3, FLAC, and legacy video), and OCR language models (eng, ind) download once on demand. Files are verified against pinned SHA-256 hashes before running and cached locally.',
        },
        {
          q: 'Are there daily limits or maximum file sizes?',
          a: 'There are no server quotas, accounts, or watermarks. Practical limits depend only on your browser and device RAM. When a large file is queued, Convertkan shows a memory stability notice before processing.',
        },
        {
          q: 'Does Convertkan work offline?',
          a: 'Yes. Once visited, the Service Worker caches the app shell and visited local engines so image, PDF, DOCX, spreadsheet, and data tools keep working in Airplane Mode.',
        },
      ];

  const hasHighRisk = files.some((item) => item.memory.level !== 'safe');
  const hasDonateLinks = Boolean(APP_ENV.donateSaweriaUrl || APP_ENV.donateYappUrl);

  const presetTabs: Array<{ id: PresetFilterTabId; label: string }> = [
    { id: 'all', label: isId ? 'Semua preset' : 'All presets' },
    { id: 'official', label: isId ? 'Portal & Visa' : 'Portals & Visa' },
    { id: 'messaging', label: 'Chat & Email' },
    { id: 'social', label: isId ? 'Medsos' : 'Social Media' },
    { id: 'marketplace', label: isId ? 'Toko Online' : 'Marketplace' },
  ];

  const filteredPresets = useMemo(() => {
    if (presetTab === 'all') return PRESETS;
    if (presetTab === 'official') {
      return PRESETS.filter(
        (preset) => preset.category === 'government-portal' || preset.category === 'passport',
      );
    }
    return PRESETS.filter((preset) => preset.category === presetTab);
  }, [presetTab]);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax} strict>
        <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-12">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-primary sm:text-[42px]">
            {t('hero.titlePrefix')}{' '}
            <span className="inline-block rounded-full border-[1.5px] border-[#111111] bg-highlight px-3 py-0.5 text-[#111111]">
              {t('hero.highlight')}
            </span>{' '}
            {t('hero.titleSuffix')}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-secondary">
            {t('hero.subtitle')}
          </p>
        </div>
        <div className="shrink-0">
          <Badge tone="privacy">{t('badges.offlineReady')}</Badge>
        </div>
      </section>

      <section id="tools-hub" className="mt-7 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <label htmlFor="tool-search" className="sr-only">
              {isId ? 'Cari tool atau preset' : 'Search tools or presets'}
            </label>
            <MagnifyingGlass
              weight="bold"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-secondary"
              aria-hidden="true"
            />
            <input
              id="tool-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={
                isId
                  ? 'Cari tool: KTP, 200KB, OCR, Excel, MP3...'
                  : 'Search tools: PDF, 200KB, OCR, Excel, MP3...'
              }
              className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-surface py-2 pr-10 pl-10 text-sm text-primary placeholder:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label={isId ? 'Hapus pencarian' : 'Clear search'}
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-secondary hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
              >
                <X weight="bold" className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={isId ? 'Filter kategori tool' : 'Filter tool categories'}
          >
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <m.button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.12, ease: EASE_OUT }}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex min-h-11 items-center overflow-hidden rounded-lg border-[1.5px] border-ink px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-9 ${
                    isActive
                      ? 'bg-transparent text-cta-text'
                      : 'bg-surface text-primary hover:bg-subtle'
                  }`}
                >
                  {isActive ? (
                    <m.span
                      layoutId="home-active-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-[6px] bg-cta"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </m.button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-primary">
            {searchQuery.trim()
              ? isId
                ? `Hasil pencarian (${visibleTools.length})`
                : `Search results (${visibleTools.length})`
              : activeTab === 'all'
                ? isId
                  ? 'Tugas populer'
                  : 'Popular tasks'
                : tabs.find((tab) => tab.id === activeTab)?.label}
          </h2>
          {!isFiltering ? (
            <a
              href="#categories"
              className="text-xs font-semibold text-secondary underline-offset-2 hover:text-primary hover:underline"
            >
              {isId ? 'Lihat semua kategori' : 'Browse all categories'}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab('all');
              }}
              className="text-xs font-semibold text-secondary underline-offset-2 hover:text-primary hover:underline"
            >
              {isId ? 'Reset filter' : 'Reset filters'}
            </button>
          )}
        </div>

        {visibleTools.length === 0 ? (
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key="empty-tools"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-xl border border-dashed border-ink bg-subtle/50 p-6 text-center"
            >
              <p className="text-sm font-semibold text-primary">
                {isId
                  ? `Tidak ada tool yang cocok untuk "${searchQuery.trim()}".`
                  : `No tools matched "${searchQuery.trim()}".`}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {EXAMPLE_SEARCH_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSearchQuery(chip)}
                    className="inline-flex min-h-9 items-center rounded-full border border-ink bg-surface px-3 py-1 text-xs font-medium text-primary hover:bg-highlight hover:text-[#111111]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveTab('all');
                  }}
                >
                  {isId ? 'Reset pencarian' : 'Reset search'}
                </Button>
              </div>
            </m.div>
          </AnimatePresence>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout" initial={false}>
              {visibleTools.map((tool, index) => {
                const stagger = Math.min(index * 0.025, 0.18);
                return (
                  <m.div
                    key={tool.id}
                    layout="position"
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{
                      opacity: 0,
                      scale: 0.96,
                      transition: { duration: 0.14, ease: EASE_OUT },
                    }}
                    transition={{
                      layout: { type: 'spring', stiffness: 420, damping: 34 },
                      opacity: { duration: 0.24, delay: stagger, ease: EASE_OUT },
                      y: { duration: 0.28, delay: stagger, ease: EASE_OUT },
                      scale: { duration: 0.24, delay: stagger, ease: EASE_OUT },
                    }}
                    className="flex"
                  >
                    <ToolLinkCard tool={tool} lang={lang} />
                  </m.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      <m.section
        layout="position"
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        className="mt-6"
        aria-label={isId ? 'Area jatuhkan file cepat' : 'Quick file drop bar'}
      >
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-2xl border-[1.5px] p-4 transition-colors duration-150 ease-out sm:p-5 ${
            isDragging
              ? 'border-solid border-ink bg-cat-image shadow-frame'
              : 'border-dashed border-ink bg-surface'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-ink bg-subtle text-primary">
                <TrayArrowUp weight="duotone" className="size-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-primary">
                  {isDragging
                    ? t('dropzone.dragTitle')
                    : isId
                      ? 'Punya file siap proses? Jatuhkan di sini atau tempel (Ctrl+V)'
                      : 'Have a file ready? Drop it here or paste (Ctrl+V)'}
                </p>
                <p className="mt-0.5 text-xs text-secondary">
                  {isId
                    ? 'File disimpan sementara di memori browser dan ikut terbawa saat Anda memilih tool.'
                    : 'Files stay in browser memory and carry straight into the tool you pick next.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                className="min-h-11 sm:min-h-9"
                onClick={() => fileInputRef.current?.click()}
              >
                <TrayArrowUp weight="duotone" className="size-4" aria-hidden="true" />
                {t('dropzone.selectFiles')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="min-h-11 sm:min-h-9"
                onClick={() => folderInputRef.current?.click()}
              >
                <FolderOpen weight="duotone" className="size-4" aria-hidden="true" />
                {t('dropzone.selectFolder')}
              </Button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={TAB_ACCEPT[activeTab]}
            className="hidden"
            onChange={(event) => {
              const selected = Array.from(event.target.files ?? []);
              if (selected.length > 0) void handleFilesSelected(selected);
              event.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            className="hidden"
            {...({ webkitdirectory: '' } as Record<string, string>)}
            onChange={(event) => {
              const selected = Array.from(event.target.files ?? []);
              if (selected.length > 0) void handleFilesSelected(selected);
              event.target.value = '';
            }}
          />

          {files.length > 0 ? (
            <m.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="mt-4 space-y-3 border-t border-border-subtle pt-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-primary">
                  {t('dropzone.queuedTitle')} ({files.length})
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      void handleDownloadZip().catch((err) => setZipStatus(String(err)))
                    }
                  >
                    <FileZip weight="duotone" className="size-4" aria-hidden="true" />
                    {t('dropzone.downloadZip')}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearFiles}>
                    {t('dropzone.clearQueue')}
                  </Button>
                </div>
              </div>

              {smartSuggestions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ink bg-cat-image/40 p-3">
                  <span className="text-xs font-semibold text-primary">
                    {isId ? 'Lanjutkan ke tool:' : 'Open in tool:'}
                  </span>
                  {smartSuggestions.map((action) => (
                    <Link
                      key={action.to}
                      to={action.to}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary hover:bg-cta hover:text-cta-text"
                    >
                      {action.label}
                      <ArrowRight weight="bold" className="size-3" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : null}

              {hasHighRisk ? <AlertBanner tone="warn">{t('dropzone.memoryWarn')}</AlertBanner> : null}

              {zipStatus ? <AlertBanner tone="info">{zipStatus}</AlertBanner> : null}

              <ul className="space-y-2" aria-live="polite">
                {files.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-subtle px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Badge tone="neutral">{item.detected.id.toUpperCase()}</Badge>
                      <span className="truncate font-medium text-primary">{item.file.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs text-secondary">
                        {formatBytes(item.file.size)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeFile(item.id)}
                        className="inline-flex size-9 items-center justify-center rounded-md text-secondary hover:bg-surface hover:text-status-error focus-visible:outline-2 focus-visible:outline-focus sm:size-8"
                      >
                        <Trash weight="duotone" className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </m.div>
          ) : zipStatus ? (
            <div className="mt-3">
              <AlertBanner tone="info">{zipStatus}</AlertBanner>
            </div>
          ) : null}
        </div>
      </m.section>

      <HistoryPanel lang={lang} />

      <m.section
        id="categories"
        className="mt-14"
        initial={{ opacity: 0.72, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.38, ease: EASE_OUT }}
      >
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]">
            {t('categories.heading')}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-secondary">
            {isId
              ? 'Pilih kategori sesuai jenis file Anda. Setiap alat berjalan lokal di browser dan terbuka dalam satu klik.'
              : 'Pick a category based on your file type. Every tool runs locally in your browser and opens in one click.'}
          </p>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <m.div
            initial={{ opacity: 0.72, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.34, delay: 0, ease: EASE_OUT }}
            className="flex"
          >
            <CategoryCard
              tone="pdf"
              icon={<FilePdf weight="duotone" className="size-5" aria-hidden="true" />}
              title={t('categories.pdf.title')}
              description={t('categories.pdf.desc')}
              countLabel={isId ? '13 alat' : '13 tools'}
              initialVisibleCount={6}
              moreLabel={(remaining) =>
                isId ? `Lihat ${remaining} alat PDF lainnya` : `Show ${remaining} more PDF tools`
              }
              lessLabel={isId ? 'Sembunyikan alat lainnya' : 'Show fewer PDF tools'}
              className="w-full"
              links={[
                {
                  label: isId ? 'Kompres PDF' : 'Compress PDF',
                  hint: isId ? 'Kecilkan ukuran file' : 'Shrink file size',
                  href: `/${lang}/compress/pdf`,
                  icon: <FilePdf weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Gabung PDF' : 'Merge PDF',
                  hint: isId ? 'Satukan beberapa PDF' : 'Combine multiple files',
                  href: `/${lang}/pdf/merge`,
                  icon: <Files weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Pisah PDF' : 'Split PDF',
                  hint: isId ? 'Ambil halaman tertentu' : 'Extract page ranges',
                  href: `/${lang}/pdf/split`,
                  icon: <Scissors weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Atur Halaman' : 'Organize Pages',
                  hint: isId ? 'Urutkan & hapus halaman' : 'Reorder or delete pages',
                  href: `/${lang}/pdf/organize`,
                  icon: <SquaresFour weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'PDF ke JPG / PNG' : 'PDF to JPG / PNG',
                  hint: isId ? 'Ubah halaman jadi gambar' : 'Export pages as images',
                  href: `/${lang}/convert/pdf-to-jpg`,
                  icon: <ImagesSquare weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: 'OCR · Searchable PDF',
                  hint: isId ? 'Baca teks dari scan (ID/EN)' : 'Extract text from scans',
                  href: `/${lang}/tools/ocr`,
                  icon: <Scan weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Kompres PDF 200 KB' : 'Compress PDF 200 KB',
                  hint: isId ? 'Target portal SSCASN' : 'Preset for strict limits',
                  href: `/${lang}/compress/pdf-200kb`,
                  icon: <FilePdf weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Kunci PDF' : 'Protect PDF',
                  hint: isId ? 'Enkripsi password AES-256' : 'AES-256 password lock',
                  href: `/${lang}/pdf/protect`,
                  icon: <LockKey weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Buka Kunci PDF' : 'Unlock PDF',
                  hint: isId ? 'Hapus password yang dimiliki' : 'Remove known password',
                  href: `/${lang}/pdf/unlock`,
                  icon: <LockKeyOpen weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Putar PDF' : 'Rotate PDF',
                  hint: isId ? 'Putar 90, 180, atau 270 derajat' : 'Rotate pages 90/180/270',
                  href: `/${lang}/pdf/rotate`,
                  icon: <ArrowClockwise weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Watermark PDF' : 'Watermark PDF',
                  hint: isId ? 'Stempel teks pada halaman' : 'Stamp text across pages',
                  href: `/${lang}/pdf/watermark`,
                  icon: <Stamp weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Nomor Halaman' : 'Page Numbers',
                  hint: isId ? 'Penomoran otomatis di sudut' : 'Add corner numbering',
                  href: `/${lang}/pdf/page-numbers`,
                  icon: <ListNumbers weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'PDF ke TXT' : 'PDF to TXT',
                  hint: isId ? 'Ambil teks polos dokumen' : 'Extract plain text',
                  href: `/${lang}/convert/pdf-to-txt`,
                  icon: <FileText weight="duotone" className="size-4" aria-hidden="true" />,
                },
              ]}
            />
          </m.div>
          <m.div
            initial={{ opacity: 0.72, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.34, delay: 0.05, ease: EASE_OUT }}
            className="flex"
          >
            <CategoryCard
              tone="image"
              icon={<ImagesSquare weight="duotone" className="size-5" aria-hidden="true" />}
              title={t('categories.image.title')}
              description={t('categories.image.desc')}
              countLabel={isId ? '6 alat' : '6 tools'}
              className="w-full"
              links={[
                {
                  label: isId ? 'Kompres Target KB' : 'Compress to Target KB',
                  hint: isId ? 'Capai batas ukuran pasti' : 'Hit exact KB limits',
                  href: `/${lang}/compress/image`,
                  icon: <ImageSquare weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Ubah Format Gambar' : 'Convert Format',
                  hint: 'JPG, PNG, WebP, AVIF',
                  href: `/${lang}/convert/image`,
                  icon: <ArrowsLeftRight weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'HEIC ke JPG' : 'HEIC to JPG',
                  hint: isId ? 'Konversi foto iPhone' : 'iPhone photos locally',
                  href: `/${lang}/convert/heic-to-jpg`,
                  icon: <Camera weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Gambar ke PDF' : 'Images to PDF',
                  hint: isId ? 'Gabung foto jadi 1 PDF' : 'Merge scans into one PDF',
                  href: `/${lang}/convert/image-to-pdf`,
                  icon: <FileArrowUp weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Watermark KTP / ID' : 'ID Watermark',
                  hint: isId ? 'Beri teks tujuan & tanggal' : 'Stamp purpose & date',
                  href: `/${lang}/tools/watermark-id`,
                  icon: <IdentificationCard weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: 'SSCASN ≤ 200 KB',
                  hint: isId ? 'Siap unggah portal CPNS' : 'Ready for portal upload',
                  href: `/${lang}/presets/id-sscasn-photo`,
                  icon: <ShieldCheck weight="duotone" className="size-4" aria-hidden="true" />,
                },
              ]}
            />
          </m.div>
          <m.div
            initial={{ opacity: 0.72, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.34, delay: 0.1, ease: EASE_OUT }}
            className="flex"
          >
            <CategoryCard
              tone="office"
              icon={<FileZip weight="duotone" className="size-5" aria-hidden="true" />}
              title={t('categories.office.title')}
              description={t('categories.office.desc')}
              countLabel={isId ? '6 alat' : '6 tools'}
              className="w-full"
              links={[
                {
                  label: isId ? 'Konverter Spreadsheet' : 'Spreadsheet Converter',
                  hint: 'XLSX, ODS, CSV, JSON',
                  href: `/${lang}/convert/spreadsheet`,
                  icon: <Table weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'DOCX ke MD / HTML' : 'DOCX Converter',
                  hint: isId ? 'Ekstrak isi dokumen Word' : 'To MD, HTML, or TXT',
                  href: `/${lang}/convert/docx`,
                  icon: <FileDoc weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: 'JSON · YAML · XML',
                  hint: isId ? 'Ubah format data teks' : 'Transform structured data',
                  href: `/${lang}/convert/data`,
                  icon: <BracketsCurly weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'JSON & CSV' : 'JSON & CSV',
                  hint: isId ? 'Konversi bolak-balik cepat' : 'Two-way table conversion',
                  href: `/${lang}/convert/json-to-csv`,
                  icon: <BracketsCurly weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Subtitle SRT & VTT' : 'Subtitle SRT & VTT',
                  hint: isId ? 'Sinkron format teks video' : 'Convert caption formats',
                  href: `/${lang}/convert/srt-to-vtt`,
                  icon: <Subtitles weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Buat / Ekstrak ZIP' : 'ZIP Create / Extract',
                  hint: isId ? 'Bungkus atau buka arsip' : 'Bundle or extract locally',
                  href: `/${lang}/tools/zip`,
                  icon: <FileZip weight="duotone" className="size-4" aria-hidden="true" />,
                },
              ]}
            />
          </m.div>
          <m.div
            initial={{ opacity: 0.72, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.34, delay: 0.15, ease: EASE_OUT }}
            className="flex"
          >
            <CategoryCard
              tone="media"
              icon={<FilmSlate weight="duotone" className="size-5" aria-hidden="true" />}
              title={t('categories.media.title')}
              description={t('categories.media.desc')}
              countLabel={isId ? '6 alat' : '6 tools'}
              className="w-full"
              links={[
                {
                  label: isId ? 'Kompres Video' : 'Compress Video',
                  hint: isId ? 'Kecilkan ke target MB' : 'Shrink to target MB',
                  href: `/${lang}/compress/video`,
                  icon: <FilmSlate weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Konversi & Potong' : 'Convert & Trim',
                  hint: 'MP4, WebM, MOV, MKV',
                  href: `/${lang}/convert/video`,
                  icon: <VideoCamera weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Video ke GIF' : 'Video to GIF',
                  hint: isId ? 'Buat klip animasi pendek' : 'Short animated clips',
                  href: `/${lang}/convert/video-to-gif`,
                  icon: <Gif weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'GIF ke Video' : 'GIF to Video',
                  hint: isId ? 'Lebih ringan (MP4/WebM)' : 'Lighter MP4/WebM output',
                  href: `/${lang}/convert/gif-to-mp4`,
                  icon: <Gif weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: isId ? 'Ekstrak / Ubah Audio' : 'Extract / Convert Audio',
                  hint: 'MP3, WAV, AAC, FLAC',
                  href: `/${lang}/convert/audio`,
                  icon: <Waveform weight="duotone" className="size-4" aria-hidden="true" />,
                },
                {
                  label: 'Discord ≤ 20 MB',
                  hint: isId ? 'Pas batas unggah gratis' : 'Fit free upload limit',
                  href: `/${lang}/presets/discord-upload-20mb`,
                  icon: <ChatCircleDots weight="duotone" className="size-4" aria-hidden="true" />,
                },
              ]}
            />
          </m.div>
        </div>
      </m.section>

      <m.section
        id="presets"
        className="mt-16"
        initial={{ opacity: 0.72, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.38, ease: EASE_OUT }}
      >
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]">
              {t('presetsSection.heading')}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-secondary">
              {isId
                ? 'Pilih kebutuhan unggah Anda. Format, dimensi, dan batas ukuran file langsung terisi otomatis.'
                : 'Pick your upload target. Output format, dimensions, and max file size are pre-filled automatically.'}
            </p>
          </div>
          <div
            className="flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap"
            role="group"
            aria-label={isId ? 'Filter kategori preset' : 'Filter preset categories'}
          >
            {presetTabs.map((tab) => {
              const isActive = tab.id === presetTab;
              return (
                <m.button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.12, ease: EASE_OUT }}
                  onClick={() => setPresetTab(tab.id)}
                  className={`relative inline-flex min-h-10 items-center overflow-hidden rounded-lg border-[1.5px] border-ink px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-8 ${
                    isActive
                      ? 'bg-transparent text-cta-text'
                      : 'bg-surface text-primary hover:bg-subtle'
                  }`}
                >
                  {isActive ? (
                    <m.span
                      layoutId="preset-active-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-[6px] bg-cta"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </m.button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredPresets.map((preset, index) => {
              const visual = getPresetVisual(preset.category);
              const dims = formatPresetDimensions(preset);
              const stagger = Math.min(index * 0.025, 0.16);
              return (
                <m.div
                  key={preset.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    transition: { duration: 0.14, ease: EASE_OUT },
                  }}
                  transition={{
                    layout: { type: 'spring', stiffness: 420, damping: 34 },
                    opacity: { duration: 0.22, delay: stagger, ease: EASE_OUT },
                    y: { duration: 0.24, delay: stagger, ease: EASE_OUT },
                    scale: { duration: 0.22, delay: stagger, ease: EASE_OUT },
                  }}
                  className="flex"
                >
                  <Link
                    to={`/${lang}/presets/${preset.id}`}
                    className="group flex w-full flex-col rounded-2xl border-[1.5px] border-border-subtle bg-surface p-4 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:border-ink hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle text-primary ${visual.tint}`}
                      >
                        {visual.icon}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full border border-border-subtle bg-subtle px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                          {formatPresetLimit(preset)}
                        </span>
                        <ArrowRight
                          weight="bold"
                          className="size-3.5 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex-1">
                      <h3 className="font-display text-sm font-bold leading-snug text-primary">
                        {preset.label[lang]}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-secondary">
                        {preset.description[lang]}
                      </p>
                    </div>

                    {dims ? (
                      <div className="mt-3 border-t border-border-subtle pt-2.5">
                        <span className="font-mono text-[11px] text-secondary">{dims}</span>
                      </div>
                    ) : null}
                  </Link>
                </m.div>
              );
            })}
          </AnimatePresence>
        </div>
      </m.section>

      <m.section
        className="mt-16 border-t border-border-subtle pt-12"
        aria-labelledby="verify-local-heading"
        initial={{ opacity: 0.72, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.38, ease: EASE_OUT }}
      >
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2
              id="verify-local-heading"
              className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]"
            >
              {isId ? 'Mengapa 100% lokal bisa dibuktikan sendiri?' : 'Why 100% local is verifiable'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-secondary">
              {isId
                ? 'File Anda tidak pernah melewati server siapa pun. Semua proses konversi dan kompresi berjalan langsung di dalam browser perangkat Anda.'
                : 'Your files never pass through an upload server. Every conversion and compression runs directly inside your browser.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                to={`/${lang}/privacy`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border-[1.5px] border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <ShieldCheck weight="duotone" className="size-4" aria-hidden="true" />
                {isId ? 'Baca jaminan privasi' : 'Read privacy guarantee'}
              </Link>
              <a
                href={`${APP_ENV.repoUrl}/tree/${APP_ENV.commitSha}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border-[1.5px] border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <GitBranch weight="duotone" className="size-4" aria-hidden="true" />
                {isId ? 'Audit kode sumber' : 'Audit source code'}
              </a>
            </div>
          </div>

          <ul className="divide-y divide-border-subtle overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface lg:col-span-7">
            <li className="flex items-start gap-3.5 p-4 transition-colors hover:bg-subtle/50 sm:p-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-cat-office/70 text-primary">
                <AirplaneTilt weight="duotone" className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-primary">
                    {isId ? 'Uji dengan Mode Pesawat' : 'Test in Airplane Mode'}
                  </p>
                  <span className="rounded-full border border-status-privacy/40 bg-cat-office/50 px-2 py-0.5 font-mono text-[11px] font-medium text-status-privacy">
                    Offline OK
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-secondary">
                  {isId
                    ? 'Matikan koneksi setelah halaman dimuat. Tool gambar, PDF, DOCX, spreadsheet, dan data tetap bisa dijalankan penuh.'
                    : 'Disconnect after the page loads. Image, PDF, DOCX, spreadsheet, and data tools keep running locally.'}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3.5 p-4 transition-colors hover:bg-subtle/50 sm:p-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-cat-office/70 text-primary">
                <TerminalWindow weight="duotone" className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-primary">
                    {isId ? 'Periksa tab Network di DevTools' : 'Inspect the DevTools Network tab'}
                  </p>
                  <span className="rounded-full border border-status-privacy/40 bg-cat-office/50 px-2 py-0.5 font-mono text-[11px] font-medium text-status-privacy">
                    0 Upload
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-secondary">
                  {isId
                    ? 'Saat menjatuhkan dokumen sensitif, tidak ada request POST atau PUT yang mengirim isi file Anda keluar perangkat.'
                    : 'When dropping sensitive documents, zero POST or PUT payloads leave your browser.'}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3.5 p-4 transition-colors hover:bg-subtle/50 sm:p-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-cat-office/70 text-primary">
                <GitBranch weight="duotone" className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-primary">
                    {isId ? 'Open source di bawah AGPL-3.0' : 'Open source under AGPL-3.0'}
                  </p>
                  <span className="rounded-full border border-border-subtle bg-subtle px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                    AGPL-3.0
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-secondary">
                  {isId
                    ? 'Kode sumber aktif ditautkan langsung di footer ke commit build yang sedang Anda buka.'
                    : 'The footer links directly to the exact Git commit serving this build.'}
                </p>
              </div>
            </li>
          </ul>
        </div>
      </m.section>

      <m.section
        id="faq"
        className="mt-16"
        aria-labelledby="faq-heading"
        initial={{ opacity: 0.72, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.38, ease: EASE_OUT }}
      >
        <div className="mb-5">
          <h2
            id="faq-heading"
            className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]"
          >
            {isId ? 'Pertanyaan umum' : 'Frequently asked questions'}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm text-secondary">
            {isId
              ? 'Jawaban singkat seputar keamanan dokumen, unduhan mesin tambahan, batas RAM, dan pemakaian offline.'
              : 'Quick answers about document safety, optional engine downloads, RAM limits, and offline use.'}
          </p>
        </div>

        <div className="divide-y divide-border-subtle overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface">
          {faqItems.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div
                key={item.q}
                className={`transition-colors duration-200 ${isOpen ? 'bg-subtle/45' : 'bg-surface'}`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenFaqIndex((prev) => (prev === idx ? null : idx))}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-primary transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                >
                  <span>{item.q}</span>
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-subtle text-secondary transition-colors ${
                      isOpen ? 'border-ink bg-surface text-primary' : ''
                    }`}
                  >
                    <CaretDown
                      weight="bold"
                      className={`size-3.5 transition-transform duration-200 ease-out ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>
                <div
                  id={panelId}
                  aria-hidden={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div
                    className={`min-h-0 overflow-hidden transition-[visibility] duration-300 ${
                      isOpen ? 'visible' : 'invisible pointer-events-none'
                    }`}
                  >
                    <p
                      className={`max-w-3xl px-5 pb-5 text-sm leading-relaxed text-secondary transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'translate-y-0' : '-translate-y-1.5'
                      }`}
                    >
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </m.section>

      {hasDonateLinks ? (
        <m.section
          className="mt-16 overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-frame"
          aria-labelledby="support-heading"
          initial={{ opacity: 0.72, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.38, ease: EASE_OUT }}
        >
          <div className="grid lg:grid-cols-12">
            <div className="flex flex-col justify-between gap-5 border-b border-border-subtle bg-cat-image/65 p-6 dark:bg-cat-image/55 sm:p-7 lg:col-span-7 lg:border-r lg:border-b-0">
              <div>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary">
                    <HandHeart weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <h2
                    id="support-heading"
                    className="font-display text-xl font-bold tracking-tight text-primary sm:text-[22px]"
                  >
                    {isId ? 'Dukung Convertkan tetap gratis' : 'Help keep Convertkan free'}
                  </h2>
                </div>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Convertkan berjalan tanpa iklan, akun, atau batas harian. Jika alat ini menghemat waktu Anda, dukungan sukarela membantu biaya domain dan pengembangan berikutnya.'
                    : 'Convertkan runs with no ads, accounts, or daily limits. If these tools save you time, optional support helps cover hosting, domain, and ongoing development.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-ink/20 bg-surface/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                  {isId ? '0 Iklan' : 'No Ads'}
                </span>
                <span className="rounded-full border border-ink/20 bg-surface/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                  {isId ? '0 Akun' : 'No Accounts'}
                </span>
                <span className="rounded-full border border-ink/20 bg-surface/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                  {isId ? '100% Gratis' : '100% Free'}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-center gap-3 bg-surface p-5 sm:p-6 lg:col-span-5">
              {APP_ENV.donateSaweriaUrl ? (
                <m.a
                  href={APP_ENV.donateSaweriaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.12, ease: EASE_OUT }}
                  className="group flex min-h-14 items-center gap-3 rounded-xl border-[1.5px] border-ink bg-subtle/45 px-4 py-3 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-subtle hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-cat-image/80 text-primary">
                    <Coffee weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-sm font-bold leading-tight text-primary">
                      Saweria
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-secondary">
                      {isId ? 'QRIS & E-Wallet Indonesia' : 'QRIS & Indonesian E-Wallets'}
                    </span>
                  </span>
                  <ArrowUpRight
                    weight="bold"
                    className="size-4 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </m.a>
              ) : null}
              {APP_ENV.donateYappUrl ? (
                <m.a
                  href={APP_ENV.donateYappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.12, ease: EASE_OUT }}
                  className="group flex min-h-14 items-center gap-3 rounded-xl border-[1.5px] border-ink bg-subtle/45 px-4 py-3 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-subtle hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-cat-preset/80 text-primary">
                    <Heart weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-sm font-bold leading-tight text-primary">
                      Yapp
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-secondary">
                      {isId ? 'Tip cepat · IDR & Global' : 'Quick tip · IDR & Global'}
                    </span>
                  </span>
                  <ArrowUpRight
                    weight="bold"
                    className="size-4 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </m.a>
              ) : null}
            </div>
          </div>
        </m.section>
      ) : null}
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}
