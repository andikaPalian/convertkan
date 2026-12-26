// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react';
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
  DownloadSimple,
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
import { usePwaInstall } from '../lib/pwa-install';
import { useOnlineStatus } from '../lib/pwa-offline';
import { SLIDING_PILL_TRANSITION, useSlidingIndicator } from '../lib/use-sliding-indicator';
import { HistoryPanel } from '../components/HistoryPanel';
import { JsonLd } from '../components/JsonLd';
import { TOOL_CATEGORY_TINT, ToolIcon } from '../components/ToolIcon';
import {
  HOME_TOOLS,
  filterHomeTools,
  type HomeToolCategory,
  type HomeToolItem,
} from '../lib/tool-catalog';
import { APP_ENV } from '../lib/env';
import { PRESETS } from '@convertkan/presets';
import { AlertBanner, Badge, Button, extractDroppedFiles } from '@convertkan/ui';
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ToolIndexItem({ tool, lang }: { tool: HomeToolItem; lang: SupportedLang }) {
  return (
    <Link
      to={`/${lang}${tool.path}`}
      className="group -mx-2 flex h-full w-[calc(100%+1rem)] flex-col rounded-lg border-b border-border-subtle px-2 py-4 transition-colors duration-150 ease-out hover:bg-subtle/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink text-primary ${TOOL_CATEGORY_TINT[tool.category]}`}
          >
            <ToolIcon icon={tool.icon} />
          </div>
          <h3 className="font-display text-[15px] font-bold leading-snug text-primary group-hover:underline group-hover:underline-offset-2">
            {tool.label[lang]}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          <span className="font-mono text-[11px] font-medium text-secondary">{tool.tag}</span>
          <ArrowRight
            weight="bold"
            className="size-3.5 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        </div>
      </div>
      <p className="mt-2 pl-12 text-xs leading-relaxed text-secondary">
        {tool.description[lang]}
      </p>
    </Link>
  );
}

interface EditorialCategoryLink {
  label: string;
  hint: string;
  href: string;
  icon: ReactNode;
}

interface EditorialCategorySection {
  id: string;
  toneClass: string;
  icon: ReactNode;
  title: string;
  description: string;
  countLabel: string;
  links: EditorialCategoryLink[];
  initialVisibleCount?: number;
}

function EditorialCategoryBlock({
  section,
  expanded,
  onToggleExpand,
  isId,
}: {
  section: EditorialCategorySection;
  expanded?: boolean;
  onToggleExpand?: () => void;
  isId: boolean;
}) {
  const limit = section.initialVisibleCount ?? section.links.length;
  const primaryLinks = section.links.slice(0, limit);
  const extraLinks = section.links.slice(limit);
  const hasExtra = extraLinks.length > 0;
  const extraPanelId = `cat-extra-${section.id}`;

  return (
    <div className="min-w-0 border-t-2 border-ink pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink text-primary ${section.toneClass}`}
          >
            {section.icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h3 className="font-display text-lg font-bold tracking-tight text-primary">
                {section.title}
              </h3>
              <span className="font-mono text-[11px] font-medium text-secondary">
                {section.countLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-secondary">{section.description}</p>
          </div>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-border-subtle border-t border-border-subtle">
        {primaryLinks.map((link) => (
          <li key={link.href}>
            <Link
              to={link.href}
              className="group -mx-2 flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-md border border-border-subtle text-primary ${section.toneClass}`}
                >
                  {link.icon}
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-sm font-bold text-primary">
                    {link.label}
                  </span>
                  <span className="block truncate text-xs text-secondary">{link.hint}</span>
                </div>
              </div>
              <ArrowRight
                weight="bold"
                className="size-3.5 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>

      {hasExtra && onToggleExpand ? (
        <>
          <div
            id={extraPanelId}
            aria-hidden={!expanded}
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div
              className={`min-h-0 overflow-hidden transition-[visibility] duration-300 ${
                expanded ? 'visible' : 'invisible pointer-events-none'
              }`}
            >
              <ul className="divide-y divide-border-subtle border-t border-border-subtle">
                {extraLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      to={link.href}
                      tabIndex={expanded ? 0 : -1}
                      className="group -mx-2 flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex size-7 shrink-0 items-center justify-center rounded-md border border-border-subtle text-primary ${section.toneClass}`}
                        >
                          {link.icon}
                        </span>
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-bold text-primary">
                            {link.label}
                          </span>
                          <span className="block truncate text-xs text-secondary">{link.hint}</span>
                        </div>
                      </div>
                      <ArrowRight
                        weight="bold"
                        className="size-3.5 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={Boolean(expanded)}
            aria-controls={extraPanelId}
            onClick={onToggleExpand}
            className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-secondary transition-colors hover:bg-subtle/70 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span>
              {expanded
                ? isId
                  ? 'Sembunyikan alat lainnya'
                  : 'Show fewer PDF tools'
                : isId
                  ? `Lihat ${extraLinks.length} alat PDF lainnya`
                  : `Show ${extraLinks.length} more PDF tools`}
            </span>
            <CaretDown
              weight="bold"
              className={`size-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        </>
      ) : null}
    </div>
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
const HOME_TAB_ORDER: HomeTabId[] = ['all', 'pdf', 'image', 'media', 'archive', 'preset'];
const PRESET_TAB_ORDER: PresetFilterTabId[] = ['all', 'official', 'messaging', 'social', 'marketplace'];

export default function HomePage() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const isId = lang === 'id';
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<HomeTabId>('all');
  const [toolTabDir, setToolTabDir] = useState<1 | -1>(1);
  const [presetTab, setPresetTab] = useState<PresetFilterTabId>('all');
  const [presetTabDir, setPresetTabDir] = useState<1 | -1>(1);
  const [presetsExpanded, setPresetsExpanded] = useState(false);
  const [pdfIndexExpanded, setPdfIndexExpanded] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [iosHintOpen, setIosHintOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const { mode: installMode, promptInstall } = usePwaInstall();
  const isOnline = useOnlineStatus();

  const toolTabsIndicator = useSlidingIndicator<HomeTabId>(activeTab);
  const presetTabsIndicator = useSlidingIndicator<PresetFilterTabId>(presetTab);

  const selectToolTab = (next: HomeTabId) => {
    if (next === activeTab) return;
    const prevIdx = HOME_TAB_ORDER.indexOf(activeTab);
    const nextIdx = HOME_TAB_ORDER.indexOf(next);
    setToolTabDir(nextIdx >= prevIdx ? 1 : -1);
    setActiveTab(next);
  };

  const selectPresetTab = (next: PresetFilterTabId) => {
    if (next === presetTab) return;
    const prevIdx = PRESET_TAB_ORDER.indexOf(presetTab);
    const nextIdx = PRESET_TAB_ORDER.indexOf(next);
    setPresetTabDir(nextIdx >= prevIdx ? 1 : -1);
    setPresetTab(next);
  };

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
    if (!navigator.serviceWorker?.controller) {
      fail();
      return () => {
        channel.port1.close();
      };
    }
    const timer = window.setTimeout(fail, 5000);
    channel.port1.onmessage = ({ data }: MessageEvent<File[]>) => {
      clearTimeout(timer);
      channel.port1.close();
      if (data.length) void handleFilesSelected(data);
      else fail();
    };
    navigator.serviceWorker.controller.postMessage({ type: 'take-share', token }, [channel.port2]);
    return () => {
      clearTimeout(timer);
      channel.port1.close();
    };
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
    void extractDroppedFiles(event.dataTransfer).then((dropped) => {
      if (dropped.length > 0) {
        void handleFilesSelected(dropped);
      }
    });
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
    setTimeout(() => URL.revokeObjectURL(url), 30000);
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
      pushUnique(isId ? 'Hapus Metadata PDF' : 'Clean Metadata', `/${lang}/pdf/clean-metadata`);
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
    if (files.some((item) => item.detected.id !== 'unknown')) {
      pushUnique(isId ? 'Konversi Otomatis (A→B→C)' : 'Auto-Convert (A→B→C)', `/${lang}/convert/auto`);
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

  const categorySections: EditorialCategorySection[] = useMemo(
    () => [
      {
        id: 'pdf',
        toneClass: 'bg-cat-pdf/80',
        icon: <FilePdf weight="duotone" className="size-5" aria-hidden="true" />,
        title: t('categories.pdf.title'),
        description: t('categories.pdf.desc'),
        countLabel: isId ? '19 alat' : '19 tools',
        initialVisibleCount: 6,
        links: [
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
            hint: isId ? 'Baca teks dari foto/scan (ID/EN)' : 'Read text from scans (EN/ID)',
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
            hint: isId ? 'Kunci dokumen dengan kata sandi' : 'Lock with a password',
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
          {
            label: isId ? 'Tanda Tangan PDF' : 'Sign PDF',
            hint: isId ? 'Gambar atau unggah tanda tangan' : 'Draw or place a signature',
            href: `/${lang}/pdf/sign`,
            icon: <Stamp weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'PDF ke Markdown' : 'PDF to Markdown',
            hint: isId ? 'Ubah isi PDF ke format MD' : 'Extract structured Markdown',
            href: `/${lang}/convert/pdf-to-markdown`,
            icon: <FileText weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'Markdown / HTML ke PDF' : 'Markdown / HTML to PDF',
            hint: isId ? 'Cetak catatan jadi dokumen PDF' : 'Render Markdown or HTML cleanly',
            href: `/${lang}/convert/markdown-to-pdf`,
            icon: <FilePdf weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'DOCX ke PDF' : 'DOCX to PDF',
            hint: isId ? 'Ubah dokumen Word ke PDF lokal' : 'Convert Word docs to PDF locally',
            href: `/${lang}/convert/docx-to-pdf`,
            icon: <FileDoc weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'PDF ke DOCX' : 'PDF to DOCX',
            hint: isId ? 'Ekstrak PDF menjadi dokumen Word' : 'Convert PDF text to editable DOCX',
            href: `/${lang}/convert/pdf-to-docx`,
            icon: <FileDoc weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'Hapus Metadata PDF' : 'Remove PDF Metadata',
            hint: isId ? 'Bersihkan author, tanggal & XMP' : 'Strip author, dates & XMP',
            href: `/${lang}/pdf/clean-metadata`,
            icon: <ShieldCheck weight="duotone" className="size-4" aria-hidden="true" />,
          },
        ],
      },
      {
        id: 'image',
        toneClass: 'bg-cat-image/80',
        icon: <ImagesSquare weight="duotone" className="size-5" aria-hidden="true" />,
        title: t('categories.image.title'),
        description: t('categories.image.desc'),
        countLabel: isId ? '8 alat' : '8 tools',
        links: [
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
          {
            label: isId ? 'Potong, Putar & Balik' : 'Crop, Rotate & Flip',
            hint: isId ? 'Edit gambar cepat & lokal' : 'Fast local image editor',
            href: `/${lang}/tools/edit-image`,
            icon: <ImageSquare weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: isId ? 'Gambar ke GIF' : 'Images to GIF',
            hint: isId ? 'Gabung foto jadi GIF animasi' : 'Combine images into an animated GIF',
            href: `/${lang}/convert/image-to-gif`,
            icon: <Gif weight="duotone" className="size-4" aria-hidden="true" />,
          },
        ],
      },
      {
        id: 'office',
        toneClass: 'bg-cat-office/80',
        icon: <FileZip weight="duotone" className="size-5" aria-hidden="true" />,
        title: t('categories.office.title'),
        description: t('categories.office.desc'),
        countLabel: isId ? '6 alat' : '6 tools',
        links: [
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
        ],
      },
      {
        id: 'media',
        toneClass: 'bg-cat-media/80',
        icon: <FilmSlate weight="duotone" className="size-5" aria-hidden="true" />,
        title: t('categories.media.title'),
        description: t('categories.media.desc'),
        countLabel: isId ? '8 alat' : '8 tools',
        links: [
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
          {
            label: 'MOV → MP4',
            hint: isId ? 'Ubah video iPhone ke MP4' : 'Convert iPhone MOV clips to MP4',
            href: `/${lang}/convert/mov-to-mp4`,
            icon: <VideoCamera weight="duotone" className="size-4" aria-hidden="true" />,
          },
          {
            label: 'MP4 → MP3',
            hint: isId ? 'Ambil audio MP3 dari video' : 'Extract MP3 audio from video',
            href: `/${lang}/convert/mp4-to-mp3`,
            icon: <Waveform weight="duotone" className="size-4" aria-hidden="true" />,
          },
        ],
      },
    ],
    [isId, lang, t],
  );

  const faqItems = useMemo(
    () =>
      isId
        ? [
            {
              q: 'Apakah dokumen ber-e-Meterai atau tanda tangan digital aman di sini?',
              a: 'Mengubah atau mengompres ulang PDF yang memiliki e-Meterai atau tanda tangan digital bisa membuat tanda tangannya tidak lagi terbaca sah. Convertkan mengecek tanda tangan tersebut secara otomatis di perangkat Anda dan memberi peringatan sebelum proses dijalankan.',
            },
            {
              q: 'Kenapa beberapa fitur seperti MP3 atau baca teks (OCR) butuh unduhan tambahan?',
              a: 'Agar halaman utama tetap ringan dan cepat dibuka, komponen khusus untuk MP3, video format lama, dan baca teks Indonesia/Inggris (OCR) hanya diunduh satu kali saat Anda memakainya. Komponen dicek keasliannya otomatis, lalu disimpan di perangkat agar bisa dipakai offline tanpa mengirim file Anda.',
            },
            {
              q: 'Apakah ada batas ukuran file atau kuota harian?',
              a: 'Tidak ada batas harian, tidak perlu login, dan tidak ada watermark. Batas ukuran hanya mengikuti kapasitas RAM HP atau komputer Anda. Jika file terlalu besar, Convertkan memberi peringatan terlebih dahulu agar proses tetap lancar.',
            },
            {
              q: 'Bisakah Convertkan dipakai saat offline?',
              a: 'Bisa. Setelah halaman dan alat yang Anda butuhkan pernah dibuka, Convertkan menyimpannya di perangkat sehingga tetap bisa dipakai bahkan saat Mode Pesawat aktif.',
            },
          ]
        : [
            {
              q: 'Is it safe to compress or edit digitally signed PDFs?',
              a: 'Compressing or re-saving a digitally signed PDF can break its official signature validity. Convertkan checks for signatures on your device first and warns you automatically before making changes.',
            },
            {
              q: 'Why do features like MP3 or text recognition (OCR) download an extra component?',
              a: 'To keep the main page fast and lightweight, specialized components for MP3, older video formats, and English/Indonesian text recognition (OCR) download once only when you need them. They are verified automatically and cached on your device for offline use without uploading your files.',
            },
            {
              q: 'Are there daily limits or maximum file sizes?',
              a: 'There are no daily quotas, accounts, or watermarks. Practical size limits depend only on your phone or computer memory. For very large files, Convertkan warns you ahead of time so the page stays stable.',
            },
            {
              q: 'Does Convertkan work offline?',
              a: 'Yes. Once you visit the site and open a tool, Convertkan caches it on your device so you can keep converting even in Airplane Mode.',
            },
          ],
    [isId],
  );

  const hasHighRisk = files.some((item) => item.memory.level !== 'safe');
  const hasDonateLinks = Boolean(APP_ENV.donateSaweriaUrl || APP_ENV.donateYappUrl);

  const homeJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: 'Convertkan',
          url: `${APP_ENV.siteUrl}/${lang}`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any',
          inLanguage: lang,
          isAccessibleForFree: true,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
          description: isId
            ? 'Konversi dan kompres PDF, gambar, video, audio, dokumen, dan arsip ZIP langsung di browser tanpa upload.'
            : 'Convert and compress PDF, images, video, audio, documents, and ZIP archives locally in your browser with zero uploads.',
        },
        {
          '@type': 'FAQPage',
          mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.a,
            },
          })),
        },
      ],
    }),
    [faqItems, isId, lang],
  );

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
      <LazyMotion features={domAnimation} strict>
        <JsonLd data={homeJsonLd} />
        <div className="mx-auto max-w-[1120px] px-4 py-4 sm:px-6 sm:py-12">
          {/* 1. Hero Split + Single Framed Focal Workbench */}
          <section className="grid items-start gap-4 lg:grid-cols-12 lg:gap-10">
            <div className="min-w-0 lg:col-span-7">
              <h1 className="font-display text-[26px] font-extrabold leading-[1.15] tracking-tight text-primary sm:text-[44px] sm:leading-[1.12]">
                {t('hero.titlePrefix')}{' '}
                <span className="inline-block rounded-full border-[1.5px] border-[#111111] bg-highlight px-3 py-0.5 text-[#111111]">
                  {t('hero.highlight')}
                </span>{' '}
                {t('hero.titleSuffix')}
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-snug text-secondary sm:mt-4 sm:text-[15px] sm:leading-relaxed">
                {t('hero.subtitle')}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-3">
                <Badge tone={isOnline ? 'privacy' : 'beta'}>
                  {isOnline ? t('badges.offlineReady') : t('badges.offlineActive')}
                </Badge>
                <span className="font-mono text-xs text-secondary">
                  {isId ? 'Tanpa akun · Tanpa upload' : 'No accounts · Zero uploads'}
                </span>
                {installMode === 'native' ? (
                  <button
                    type="button"
                    onClick={() => void promptInstall()}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-highlight hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <DownloadSimple weight="bold" className="size-3.5" aria-hidden="true" />
                    <span>{isId ? 'Pasang Aplikasi' : 'Install App'}</span>
                  </button>
                ) : installMode === 'ios' ? (
                  <button
                    type="button"
                    aria-expanded={iosHintOpen}
                    onClick={() => setIosHintOpen((prev) => !prev)}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-highlight hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <DownloadSimple weight="bold" className="size-3.5" aria-hidden="true" />
                    <span>{isId ? 'Cara Pasang di iOS' : 'Install on iOS'}</span>
                  </button>
                ) : null}
              </div>
              {installMode === 'ios' && iosHintOpen ? (
                <p className="mt-2 rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-secondary">
                  {isId
                    ? 'Di Safari, ketuk ikon Bagikan lalu pilih "Tambahkan ke Layar Utama" agar bisa dibuka offline.'
                    : 'In Safari, tap Share and choose "Add to Home Screen" for instant offline access.'}
                </p>
              ) : null}

              <div className="mt-5 hidden max-w-xl sm:mt-7 sm:block">
                <label htmlFor="tool-search" className="sr-only">
                  {isId ? 'Cari tool atau preset' : 'Search tools or presets'}
                </label>
                <div className="relative">
                  <MagnifyingGlass
                    weight="bold"
                    className="pointer-events-none absolute top-1/2 left-0 size-4 -translate-y-1/2 text-secondary"
                    aria-hidden="true"
                  />
                  <input
                    id="tool-search"
                    type="text"
                    role="searchbox"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={
                      isId
                        ? 'Cari: PDF, 200KB, KTP, OCR, MP3...'
                        : 'Search: PDF, 200KB, OCR, MP3...'
                    }
                    className="min-h-12 w-full border-b-[1.5px] border-ink bg-transparent py-2.5 pr-10 pl-7 text-base font-medium text-primary placeholder:text-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus sm:text-sm"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      aria-label={isId ? 'Hapus pencarian' : 'Clear search'}
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 right-0 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-secondary hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                    >
                      <X weight="bold" className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div
              className="min-w-0 lg:col-span-5"
              aria-label={isId ? 'Area jatuhkan file cepat' : 'Quick file drop bar'}
            >
              <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-frame">
                <div className="hidden items-center justify-between gap-2 border-b border-border-subtle bg-subtle/70 px-4 py-2.5 sm:flex">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="size-2.5 rounded-full border border-ink/40 bg-cat-pdf" />
                      <span className="size-2.5 rounded-full border border-ink/40 bg-cat-image" />
                      <span className="size-2.5 rounded-full border border-ink/40 bg-cat-office" />
                    </span>
                    <span className="font-mono text-[11px] font-medium text-secondary">
                      Quick Drop · Ctrl+V
                    </span>
                  </div>
                  <span className="rounded-full border border-status-privacy/35 bg-cat-office/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-status-privacy">
                    {isId ? '100% Lokal' : '100% Local'}
                  </span>
                </div>

                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`p-3.5 transition-colors duration-150 ease-out sm:p-5 ${
                    isDragging ? 'bg-cat-image/70' : 'bg-surface'
                  }`}
                >
                  <div
                    className={`rounded-xl border border-dashed p-4 text-center transition-colors duration-150 sm:p-5 ${
                      isDragging ? 'border-solid border-ink bg-surface/80' : 'border-ink/50 bg-subtle/35'
                    }`}
                  >
                    <div className="mx-auto flex size-11 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary">
                      <TrayArrowUp weight="duotone" className="size-5" aria-hidden="true" />
                    </div>
                    <p className="mt-3 font-display text-sm font-bold text-primary">
                      {isDragging ? (
                        t('dropzone.dragTitle')
                      ) : (
                        <>
                          <span className="sm:hidden">
                            {isId ? 'Pilih foto atau dokumen' : 'Pick photos or documents'}
                          </span>
                          <span className="hidden sm:inline">
                            {isId ? 'Jatuhkan file di sini' : 'Drop files here'}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-secondary">
                      {isId
                        ? 'File tetap di perangkat Anda (tidak diunggah) dan langsung siap dibuka di alat pilihan Anda.'
                        : 'Files stay on your device (never uploaded) and carry straight into any tool you choose.'}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <TrayArrowUp weight="duotone" className="size-4" aria-hidden="true" />
                        {t('dropzone.selectFiles')}
                      </Button>
                      <span className="hidden sm:inline-flex">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="min-h-9"
                          onClick={() => folderInputRef.current?.click()}
                        >
                          <FolderOpen weight="duotone" className="size-4" aria-hidden="true" />
                          {t('dropzone.selectFolder')}
                        </Button>
                      </span>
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
                        <div className="flex flex-wrap items-center gap-1.5">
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
                        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-ink/20 bg-cat-image/40 p-2.5">
                          <span className="w-full text-[11px] font-semibold text-primary">
                            {isId ? 'Lanjutkan ke tool:' : 'Open in tool:'}
                          </span>
                          {smartSuggestions.map((action) => (
                            <Link
                              key={action.to}
                              to={action.to}
                              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-ink bg-surface px-3 py-1 text-[11px] font-semibold text-primary hover:bg-cta hover:text-cta-text sm:min-h-8 sm:px-2.5"
                            >
                              {action.label}
                              <ArrowRight weight="bold" className="size-3" aria-hidden="true" />
                            </Link>
                          ))}
                        </div>
                      ) : null}

                      {hasHighRisk ? (
                        <AlertBanner tone="warn">{t('dropzone.memoryWarn')}</AlertBanner>
                      ) : null}

                      {zipStatus ? <AlertBanner tone="info">{zipStatus}</AlertBanner> : null}

                      <ul className="space-y-1.5" aria-live="polite">
                        {files.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-subtle px-2.5 py-2 text-xs"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <Badge tone="neutral">{item.detected.id.toUpperCase()}</Badge>
                              <span className="truncate font-medium text-primary">
                                {item.file.name}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-mono text-[11px] text-secondary">
                                {formatBytes(item.file.size)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${item.file.name}`}
                                onClick={() => removeFile(item.id)}
                                className="inline-flex size-11 items-center justify-center rounded-md text-secondary hover:bg-surface hover:text-status-error focus-visible:outline-2 focus-visible:outline-focus sm:size-8"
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
              </div>
            </div>
          </section>

          {/* 2. Popular Tasks / Filter Results (Open Hairline Grid) */}
          <section id="tools-hub" className="mt-8 border-t border-border-subtle pt-6 sm:mt-10">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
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

              <div
                data-tab-scroller
                className="no-scrollbar w-full overflow-x-auto pb-1 sm:w-auto sm:overflow-visible sm:pb-0"
              >
                <div
                  ref={toolTabsIndicator.containerRef}
                  className="relative flex w-max flex-nowrap items-center gap-1.5 sm:w-auto sm:flex-wrap"
                  role="group"
                  aria-label={isId ? 'Filter kategori tool' : 'Filter tool categories'}
                >
                  {toolTabsIndicator.ready ? (
                    <span
                      aria-hidden="true"
                      style={toolTabsIndicator.pillStyle}
                      className={`pointer-events-none absolute top-0 left-0 z-0 rounded-lg border-[1.5px] border-ink bg-cta will-change-transform ${
                        toolTabsIndicator.animated ? SLIDING_PILL_TRANSITION : ''
                      }`}
                    />
                  ) : null}
                  {tabs.map((tab) => {
                    const isActive = tab.id === activeTab;
                    return (
                      <button
                        key={tab.id}
                        ref={toolTabsIndicator.registerItem(tab.id)}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => selectToolTab(tab.id)}
                        className={`relative z-10 inline-flex min-h-11 shrink-0 items-center overflow-hidden rounded-lg border-[1.5px] bg-transparent px-3 py-1.5 text-xs font-semibold transition-[color,border-color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-9 ${
                          isActive
                            ? 'border-transparent text-cta-text'
                            : 'border-ink text-primary hover:bg-subtle/70'
                        }`}
                      >
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {visibleTools.length === 0 ? (
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key="empty-tools"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="mt-5 border-y border-dashed border-ink/50 bg-subtle/40 px-4 py-8 text-center"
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
              <div className="overflow-x-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={activeTab}
                    initial={{ opacity: 0, x: toolTabDir * 14 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
                    exit={{ opacity: 0, x: toolTabDir * -10, transition: { duration: 0.09, ease: EASE_OUT } }}
                    className="mt-3 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {visibleTools.map((tool) => (
                      <div key={tool.id} className="flex min-w-0">
                        <ToolIndexItem tool={tool} lang={lang} />
                      </div>
                    ))}
                  </m.div>
                </AnimatePresence>
              </div>
            )}
          </section>

          <HistoryPanel lang={lang} />

          {/* 3. Explore by Category (Open Editorial Index) */}
          <m.section
            id="categories"
            className="mt-12 sm:mt-16"
            initial={{ opacity: 0.72, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.38, ease: EASE_OUT }}
          >
            <div className="mb-5 sm:mb-8">
              <h2 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]">
                {t('categories.heading')}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-secondary">
                {isId
                  ? 'Pilih kategori sesuai jenis file Anda. Setiap alat berjalan lokal di browser dan terbuka dalam satu klik.'
                  : 'Pick a category based on your file type. Every tool runs locally in your browser and opens in one click.'}
              </p>
            </div>

            <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-2 lg:gap-y-12">
              {categorySections.map((section) => (
                <EditorialCategoryBlock
                  key={section.id}
                  section={section}
                  isId={isId}
                  expanded={section.id === 'pdf' ? pdfIndexExpanded : undefined}
                  onToggleExpand={
                    section.id === 'pdf'
                      ? () => setPdfIndexExpanded((prev) => !prev)
                      : undefined
                  }
                />
              ))}
            </div>
          </m.section>

          {/* 4. Ready-to-Upload Presets (Interactive Specification Ledger) */}
          <m.section
            id="presets"
            className="mt-12 sm:mt-16"
            initial={{ opacity: 0.72, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.38, ease: EASE_OUT }}
          >
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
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
                data-tab-scroller
                className="no-scrollbar w-full overflow-x-auto pb-1 lg:w-auto lg:shrink-0 lg:overflow-visible lg:pb-0"
              >
                <div
                  ref={presetTabsIndicator.containerRef}
                  className="relative flex w-max flex-nowrap items-center gap-1.5 lg:w-auto lg:flex-wrap"
                  role="group"
                  aria-label={isId ? 'Filter kategori preset' : 'Filter preset categories'}
                >
                  {presetTabsIndicator.ready ? (
                    <span
                      aria-hidden="true"
                      style={presetTabsIndicator.pillStyle}
                      className={`pointer-events-none absolute top-0 left-0 z-0 rounded-lg border-[1.5px] border-ink bg-cta will-change-transform ${
                        presetTabsIndicator.animated ? SLIDING_PILL_TRANSITION : ''
                      }`}
                    />
                  ) : null}
                  {presetTabs.map((tab) => {
                    const isActive = tab.id === presetTab;
                    return (
                      <button
                        key={tab.id}
                        ref={presetTabsIndicator.registerItem(tab.id)}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => selectPresetTab(tab.id)}
                        className={`relative z-10 inline-flex min-h-10 shrink-0 items-center overflow-hidden rounded-lg border-[1.5px] bg-transparent px-3 py-1.5 text-xs font-semibold transition-[color,border-color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-8 ${
                          isActive
                            ? 'border-transparent text-cta-text'
                            : 'border-ink text-primary hover:bg-subtle/70'
                        }`}
                      >
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="border-t-[1.5px] border-ink">
              <div
                className="hidden grid-cols-12 gap-4 border-b border-border-subtle px-2 py-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-secondary md:grid"
                aria-hidden="true"
              >
                <span className="col-span-6">
                  {isId ? 'Preset & Tujuan' : 'Preset & Purpose'}
                </span>
                <span className="col-span-3">{isId ? 'Format & Batas' : 'Format & Limit'}</span>
                <span className="col-span-2">{isId ? 'Dimensi' : 'Dimensions'}</span>
                <span className="col-span-1 text-right">{isId ? 'Buka' : 'Open'}</span>
              </div>

              <div className="overflow-x-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={presetTab}
                    initial={{ opacity: 0, x: presetTabDir * 14 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
                    exit={{ opacity: 0, x: presetTabDir * -10, transition: { duration: 0.09, ease: EASE_OUT } }}
                  >
                    {filteredPresets.map((preset, index) => {
                      const visual = getPresetVisual(preset.category);
                      const dims = formatPresetDimensions(preset);
                      return (
                        <div
                          key={preset.id}
                          className={`border-b border-border-subtle ${
                            presetTab === 'all' && !presetsExpanded && index >= 5
                              ? 'hidden md:block'
                              : ''
                          }`}
                        >
                          <Link
                            to={`/${lang}/presets/${preset.id}`}
                            className="group -mx-2 grid min-h-14 grid-cols-1 items-center gap-2 rounded-lg px-2 py-3.5 transition-colors duration-150 hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus md:mx-0 md:grid-cols-12 md:gap-4 md:rounded-none"
                          >
                            <div className="flex min-w-0 items-start gap-3 md:col-span-6 md:items-center">
                              <span
                                className={`flex size-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${visual.tint}`}
                              >
                                {visual.icon}
                              </span>
                              <div className="min-w-0">
                                <h3 className="font-display text-sm font-bold leading-snug text-primary group-hover:underline group-hover:underline-offset-2">
                                  {preset.label[lang]}
                                </h3>
                                <p className="mt-0.5 text-xs leading-relaxed text-secondary">
                                  {preset.description[lang]}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pl-12 md:col-span-3 md:pl-0">
                              <span className="rounded-full border border-border-subtle bg-subtle px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                                {formatPresetLimit(preset)}
                              </span>
                              <span className="font-mono text-[11px] text-secondary md:hidden">
                                {dims ?? (isId ? 'Bebas' : 'Auto')}
                              </span>
                            </div>

                            <div className="hidden font-mono text-xs text-secondary md:col-span-2 md:block">
                              {dims ?? (isId ? 'Bebas' : 'Auto')}
                            </div>

                            <div className="hidden justify-end md:col-span-1 md:flex">
                              <ArrowRight
                                weight="bold"
                                className="size-4 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                                aria-hidden="true"
                              />
                            </div>
                          </Link>
                        </div>
                      );
                    })}
                  </m.div>
                </AnimatePresence>
              </div>
            </div>

            {presetTab === 'all' && filteredPresets.length > 5 ? (
              <div className="mt-3 md:hidden">
                <button
                  type="button"
                  aria-expanded={presetsExpanded}
                  onClick={() => setPresetsExpanded((prev) => !prev)}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-ink bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span>
                    {presetsExpanded
                      ? isId
                        ? 'Tampilkan lebih ringkas'
                        : 'Show fewer presets'
                      : isId
                        ? `Lihat ${filteredPresets.length - 5} preset lainnya`
                        : `Show ${filteredPresets.length - 5} more presets`}
                  </span>
                  <CaretDown
                    weight="bold"
                    className={`size-3.5 transition-transform duration-200 ${
                      presetsExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            ) : null}
          </m.section>
        </div>

        {/* 5. Why 100% Local Is Verifiable (Full-Bleed Contrast Band) */}
        <m.section
          className="mt-12 border-y-[1.5px] border-ink bg-subtle/80 py-10 sm:mt-16 sm:py-14"
          aria-labelledby="verify-local-heading"
          initial={{ opacity: 0.72, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.38, ease: EASE_OUT }}
        >
          <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <h2
                  id="verify-local-heading"
                  className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]"
                >
                  {isId
                    ? 'Kenapa aman untuk KTP, ijazah, dan dokumen pribadi?'
                    : 'Why your files stay genuinely private'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Convertkan tidak punya server untuk menerima file Anda. Semuanya dikerjakan langsung di perangkat ini dan bisa Anda buktikan sendiri.'
                    : 'Convertkan has no server to receive your files. Everything runs on your own device, and you can verify it yourself.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 lg:shrink-0">
                <Link
                  to={`/${lang}/privacy`}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border-[1.5px] border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-highlight hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <ShieldCheck weight="duotone" className="size-4" aria-hidden="true" />
                  {isId ? 'Baca jaminan privasi' : 'Read privacy guarantee'}
                </Link>
                <a
                  href={`${APP_ENV.repoUrl}/tree/${APP_ENV.commitSha}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border-[1.5px] border-ink bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-highlight hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <GitBranch weight="duotone" className="size-4" aria-hidden="true" />
                  {isId ? 'Audit kode sumber' : 'Audit source code'}
                </a>
              </div>
            </div>

            <div className="mt-8 grid gap-8 border-t border-border-subtle pt-8 md:grid-cols-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-ink bg-cat-office/70 text-primary">
                    <AirplaneTilt weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-status-privacy/40 bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-status-privacy">
                    Offline OK
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-primary">
                  {isId ? 'Uji dengan Mode Pesawat' : 'Test in Airplane Mode'}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Matikan internet setelah halaman terbuka. Alat PDF, foto, Word, dan Excel tetap bisa dipakai penuh.'
                    : 'Turn off Wi-Fi after the page loads. PDF, image, Word, and spreadsheet tools keep working.'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-ink bg-cat-office/70 text-primary">
                    <TerminalWindow weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-status-privacy/40 bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-status-privacy">
                    0 Upload
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-primary">
                  {isId ? 'Tanpa pengiriman file keluar' : 'Zero files leave your device'}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Saat memilih KTP atau PDF, tidak ada file yang dikirim ke internet. Pengguna teknis bisa memastikannya lewat tab Network (F12).'
                    : 'When you drop an ID or PDF, nothing is sent over the network. Technical users can confirm zero uploads in DevTools Network (F12).'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl border-[1.5px] border-ink bg-cat-office/70 text-primary">
                    <GitBranch weight="duotone" className="size-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                    AGPL-3.0
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-primary">
                  {isId ? 'Kode terbuka & bisa diperiksa' : 'Open code anyone can inspect'}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Tidak ada proses tersembunyi. Seluruh kode terbuka di GitHub di bawah lisensi AGPL-3.0 agar siapa pun bebas mengeceknya.'
                    : 'Nothing runs behind closed doors. The full source code is public on GitHub under AGPL-3.0 for anyone to audit.'}
                </p>
              </div>
            </div>
          </div>
        </m.section>

        <div className="mx-auto max-w-[1120px] px-4 pt-10 pb-10 sm:px-6 sm:pt-16 sm:pb-12">
          {/* 6. Frequently Asked Questions (Open Split Editorial Accordion) */}
          <m.section
            id="faq"
            aria-labelledby="faq-heading"
            initial={{ opacity: 0.72, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.38, ease: EASE_OUT }}
          >
            <div className="grid items-start gap-8 lg:grid-cols-12">
              <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-4">
                <h2
                  id="faq-heading"
                  className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]"
                >
                  {isId ? 'Pertanyaan umum' : 'Frequently asked questions'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary">
                  {isId
                    ? 'Jawaban singkat soal keamanan dokumen, komponen tambahan, batas ukuran, dan cara pakai offline.'
                    : 'Quick answers about document safety, optional components, file size limits, and offline use.'}
                </p>
              </div>

              <div className="min-w-0 divide-y divide-border-subtle border-t-[1.5px] border-ink lg:col-span-8">
                {faqItems.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  const panelId = `faq-panel-${idx}`;
                  return (
                    <div
                      key={item.q}
                      className={`transition-colors duration-200 ${
                        isOpen ? 'bg-subtle/40' : 'bg-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenFaqIndex((prev) => (prev === idx ? null : idx))}
                        className="flex min-h-14 w-full items-center justify-between gap-4 px-2 py-4 text-left text-sm font-bold text-primary transition-colors hover:bg-subtle/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-3"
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
                            className={`max-w-3xl px-2 pb-5 text-sm leading-relaxed text-secondary transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-3 ${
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
            </div>
          </m.section>

          {/* 7. Support Convertkan (Open Editorial Closing Strip) */}
          {hasDonateLinks ? (
            <m.section
              className="mt-12 border-t-2 border-ink pt-8 sm:mt-16 sm:pt-10"
              aria-labelledby="support-heading"
              initial={{ opacity: 0.72, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT_ONCE}
              transition={{ duration: 0.38, ease: EASE_OUT }}
            >
              <div className="grid items-start gap-8 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink bg-cat-image text-primary">
                      <HandHeart weight="duotone" className="size-5" aria-hidden="true" />
                    </span>
                    <h2
                      id="support-heading"
                      className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[26px]"
                    >
                      {isId ? 'Dukung Convertkan tetap gratis' : 'Help keep Convertkan free'}
                    </h2>
                  </div>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-secondary">
                    {isId
                      ? 'Convertkan berjalan tanpa iklan, akun, atau batas harian. Jika alat ini menghemat waktu Anda, dukungan sukarela membantu biaya domain dan pengembangan berikutnya.'
                      : 'Convertkan runs with no ads, accounts, or daily limits. If these tools save you time, optional support helps cover hosting, domain, and ongoing development.'}
                  </p>
                  <p className="mt-4 font-mono text-xs font-medium text-secondary">
                    {isId ? '0 Iklan · 0 Akun · 100% Gratis' : 'No Ads · No Accounts · 100% Free'}
                  </p>
                </div>

                <div className="min-w-0 divide-y divide-border-subtle border-y border-border-subtle lg:col-span-5">
                  {APP_ENV.donateSaweriaUrl ? (
                    <m.a
                      href={APP_ENV.donateSaweriaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.12, ease: EASE_OUT }}
                      className="group -mx-2 flex min-h-14 items-center gap-3 px-2 py-3.5 transition-colors duration-150 ease-out hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:mx-0 sm:px-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-cat-image text-primary">
                        <Coffee weight="duotone" className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-sm font-bold leading-tight text-primary group-hover:underline group-hover:underline-offset-2">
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
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.12, ease: EASE_OUT }}
                      className="group -mx-2 flex min-h-14 items-center gap-3 px-2 py-3.5 transition-colors duration-150 ease-out hover:bg-subtle/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:mx-0 sm:px-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-cat-preset text-primary">
                        <Heart weight="duotone" className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-sm font-bold leading-tight text-primary group-hover:underline group-hover:underline-offset-2">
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
