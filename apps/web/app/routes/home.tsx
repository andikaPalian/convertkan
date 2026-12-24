// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  ArrowRight,
  FileText,
  Film,
  Image as ImageIcon,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { prepareFiles, useWorkspaceStore } from '../lib/store';
import { HistoryPanel } from '../components/HistoryPanel';
import { runLocal } from '@convertkan/converters';
import { PRESETS } from '@convertkan/presets';
import {
  AlertBanner,
  AppWindowFrame,
  Badge,
  Button,
  CategoryCard,
  Dropzone,
} from '@convertkan/ui';
import { isSupportedLang, type SupportedLang } from '../lib/i18n';

export function meta({ params }: { params: { lang?: string } }) {
  const isId = params.lang === 'id';
  return [
    {
      title: isId
        ? 'Convertkan — Konverter & Kompresor File 100% Lokal di Browser'
        : 'Convertkan — 100% Browser-Local File Converter & Compressor',
    },
    {
      name: 'description',
      content: isId
        ? 'Konversi dan kompres PDF, gambar, arsip ZIP, dan data langsung di browser tanpa upload.'
        : 'Convert and compress PDF, images, ZIP archives, and data locally in your browser with zero uploads.',
    },
  ];
}

type HomeTabId = 'all' | 'pdf' | 'image' | 'media' | 'archive' | 'preset';

const TAB_CONFIG: Record<HomeTabId, { accept?: string; hint: string }> = {
  all: {
    accept: undefined,
    hint: 'PDF · JPG · PNG · WebP · DOCX · XLSX · ODS · YAML · XML · MP4 · MP3 · ZIP',
  },
  pdf: {
    accept: 'application/pdf,.pdf',
    hint: 'PDF (Merge, Split, Rotate, Watermark, Compress, PDF → JPG)',
  },
  image: {
    accept: 'image/*,.heic,.heif,.svg',
    hint: 'JPG · PNG · WebP · SVG · GIF · BMP · HEIC*',
  },
  media: {
    accept: 'video/*,audio/*,.mp4,.webm,.mov,.mkv,.avi,.wmv,.flv,.3gp,.m4a,.aac,.ogg,.wav,.mp3,.flac,.gif',
    hint: 'MP4 · WebM · MOV · MKV · AVI · WMV · FLV · 3GP · GIF · M4A · AAC · OGG · WAV · MP3 · FLAC',
  },
  archive: {
    accept: '.zip,.docx,.xlsx,.ods,.json,.yaml,.yml,.xml,.csv,.srt,.vtt,application/zip,application/json,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet',
    hint: 'DOCX · XLSX · ODS · CSV · JSON · YAML · XML · ZIP · SRT ↔ VTT',
  },
  preset: {
    accept: 'image/*,video/*,application/pdf,.pdf',
    hint: 'SSCASN / CPNS · WhatsApp · Discord · Instagram · Passport · Marketplace',
  },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function HomePage() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<HomeTabId>('all');
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const { files, addFiles, removeFile, clearFiles } = useWorkspaceStore();

  const handleFilesSelected = useCallback(
    async (selected: File[]) => {
      setZipStatus(null);
      try {
        addFiles(await prepareFiles(selected));
      } catch (error) {
        setZipStatus(String(error));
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
      setZipStatus(lang === 'id' ? 'Bagikan ulang file atau pilih dari perangkat.' : 'Share again or select files from your device.');
    };
    const timer = window.setTimeout(fail, 5000);
    channel.port1.onmessage = ({ data }: MessageEvent<File[]>) => {
      clearTimeout(timer);
      channel.port1.close();
      if (data.length) void handleFilesSelected(data);
      else fail();
    };
    navigator.serviceWorker?.controller?.postMessage({ type: 'take-share', token }, [channel.port2]);
  }, [handleFilesSelected, lang]);

  const handleDownloadZip = async () => {
    if (files.length === 0) return;
    const blob = await runLocal((api) => api.zip(files.map((item) => item.file)));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'convertkan-bundle.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setZipStatus(t('dropzone.zipSuccess'));
  };

  const smartSuggestions = useMemo(() => {
    if (files.length === 0) return [];
    const formats = new Set(files.map((item) => item.detected.id));
    const list: Array<{ label: string; to: string }> = [];
    if (formats.has('pdf')) {
      list.push(
        { label: lang === 'id' ? 'Kompres PDF' : 'Compress PDF', to: `/${lang}/compress/pdf` },
        { label: lang === 'id' ? 'Gabung PDF' : 'Merge PDF', to: `/${lang}/pdf/merge` },
        { label: lang === 'id' ? 'Atur Halaman' : 'Organize Pages', to: `/${lang}/pdf/organize` },
        { label: lang === 'id' ? 'Pisah PDF' : 'Split PDF', to: `/${lang}/pdf/split` },
        { label: 'PDF → JPG', to: `/${lang}/convert/pdf-to-jpg` },
        { label: 'PDF → TXT', to: `/${lang}/convert/pdf-to-txt` },
        { label: 'OCR · Searchable PDF', to: `/${lang}/tools/ocr` },
        { label: lang === 'id' ? 'Kunci PDF' : 'Protect', to: `/${lang}/pdf/protect` },
        { label: lang === 'id' ? 'Buka PDF' : 'Unlock', to: `/${lang}/pdf/unlock` },
        { label: 'Watermark', to: `/${lang}/pdf/watermark` },
        { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', to: `/${lang}/tools/watermark-id` },
        { label: 'OCR · Searchable PDF', to: `/${lang}/tools/ocr` },
      );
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
      list.push(
        {
          label: lang === 'id' ? 'Kompres Target KB' : 'Compress to Target KB',
          to: `/${lang}/compress/image`,
        },
        { label: lang === 'id' ? 'Ubah Format' : 'Convert Format', to: `/${lang}/convert/image` },
        { label: 'Images → PDF', to: `/${lang}/convert/image-to-pdf` },
        { label: 'SSCASN ≤ 200 KB', to: `/${lang}/presets/id-sscasn-photo` },
        { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', to: `/${lang}/tools/watermark-id` },
        { label: 'OCR · Searchable PDF', to: `/${lang}/tools/ocr` },
      );
    }
    if (formats.has('gif')) {
      list.push({ label: 'GIF → MP4', to: `/${lang}/convert/gif-to-mp4` });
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
      list.push(
        { label: lang === 'id' ? 'Kompres Video' : 'Compress Video', to: `/${lang}/compress/video` },
        { label: lang === 'id' ? 'Konversi / Potong Video' : 'Convert / Trim Video', to: `/${lang}/convert/video` },
        { label: 'Video → GIF', to: `/${lang}/convert/video-to-gif` },
        { label: lang === 'id' ? 'Ekstrak Audio' : 'Extract Audio', to: `/${lang}/convert/audio` },
        { label: 'Discord ≤ 20 MB', to: `/${lang}/presets/discord-upload-20mb` },
      );
    }
    if (
      formats.has('m4a') ||
      formats.has('aac') ||
      formats.has('ogg') ||
      formats.has('wav') ||
      formats.has('mp3') ||
      formats.has('flac')
    ) {
      list.push({
        label: lang === 'id' ? 'Konversi Audio' : 'Convert Audio',
        to: `/${lang}/convert/audio`,
      });
    }
    if (formats.has('zip')) {
      list.push({ label: lang === 'id' ? 'Ekstrak ZIP' : 'Extract ZIP', to: `/${lang}/tools/zip` });
    }
    if (formats.has('docx')) {
      list.push({
        label: 'DOCX → TXT / HTML / MD',
        to: `/${lang}/convert/docx`,
      });
    }
    if (formats.has('xlsx') || formats.has('ods') || formats.has('csv')) {
      list.push({
        label: 'XLSX ↔ ODS ↔ CSV ↔ JSON',
        to: `/${lang}/convert/spreadsheet`,
      });
    }
    if (formats.has('json') || formats.has('yaml') || formats.has('xml')) {
      list.push({
        label: 'JSON ↔ YAML ↔ XML',
        to: `/${lang}/convert/data`,
      });
    }
    if (formats.has('json') || formats.has('csv')) {
      list.push({ label: 'JSON ↔ CSV', to: `/${lang}/convert/json-to-csv` });
    }
    if (formats.has('srt') || formats.has('vtt')) {
      list.push({ label: 'SRT ↔ VTT', to: `/${lang}/convert/srt-to-vtt` });
    }
    return list;
  }, [files, lang]);

  const tabShortcuts = useMemo(() => {
    switch (activeTab) {
      case 'pdf':
        return [
          { label: 'Merge PDF', to: `/${lang}/pdf/merge` },
          { label: 'Organize', to: `/${lang}/pdf/organize` },
          { label: 'Split PDF', to: `/${lang}/pdf/split` },
          { label: 'Compress PDF', to: `/${lang}/compress/pdf` },
          { label: 'Page Numbers', to: `/${lang}/pdf/page-numbers` },
          { label: 'PDF → JPG', to: `/${lang}/convert/pdf-to-jpg` },
          { label: 'PDF → TXT', to: `/${lang}/convert/pdf-to-txt` },
          { label: 'OCR · Searchable PDF', to: `/${lang}/tools/ocr` },
          { label: 'Protect', to: `/${lang}/pdf/protect` },
          { label: 'Unlock', to: `/${lang}/pdf/unlock` },
          { label: 'Rotate', to: `/${lang}/pdf/rotate` },
          { label: 'Watermark', to: `/${lang}/pdf/watermark` },
        ];
      case 'image':
        return [
          { label: 'Compress Image', to: `/${lang}/compress/image` },
          { label: 'Convert JPG/PNG/WebP', to: `/${lang}/convert/image` },
          { label: 'Images → PDF', to: `/${lang}/convert/image-to-pdf` },
          { label: 'HEIC → JPG', to: `/${lang}/convert/heic-to-jpg` },
          { label: 'OCR · Searchable PDF', to: `/${lang}/tools/ocr` },
          { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', to: `/${lang}/tools/watermark-id` },
        ];
      case 'media':
        return [
          { label: lang === 'id' ? 'Kompres Video' : 'Compress Video', to: `/${lang}/compress/video` },
          { label: lang === 'id' ? 'Konversi / Potong / Putar' : 'Convert / Trim / Rotate', to: `/${lang}/convert/video` },
          { label: 'Video → GIF', to: `/${lang}/convert/video-to-gif` },
          { label: 'GIF → MP4', to: `/${lang}/convert/gif-to-mp4` },
          { label: lang === 'id' ? 'Ekstrak / Konversi Audio' : 'Extract / Convert Audio', to: `/${lang}/convert/audio` },
          { label: 'Discord ≤ 20 MB', to: `/${lang}/presets/discord-upload-20mb` },
        ];
      case 'archive':
        return [
          { label: 'DOCX → TXT / HTML / MD', to: `/${lang}/convert/docx` },
          { label: 'XLSX ↔ ODS ↔ CSV ↔ JSON', to: `/${lang}/convert/spreadsheet` },
          { label: 'JSON ↔ YAML ↔ XML', to: `/${lang}/convert/data` },
          { label: 'ZIP Create / Extract', to: `/${lang}/tools/zip` },
          { label: 'JSON ↔ CSV', to: `/${lang}/convert/json-to-csv` },
          { label: 'SRT ↔ VTT', to: `/${lang}/convert/srt-to-vtt` },
        ];
      case 'preset':
        return [
          { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', to: `/${lang}/tools/watermark-id` },
          ...PRESETS.slice(0, 6).map((p) => ({
            label: p.label[lang],
            to: `/${lang}/presets/${p.id}`,
          })),
        ];
      default:
        return [];
    }
  }, [activeTab, lang]);

  const hasHighRisk = files.some((item) => item.memory.level !== 'safe');
  const activeTabConfig = TAB_CONFIG[activeTab];

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6 sm:py-14">
      <section className="relative text-center">
        <svg
          className="pointer-events-none absolute -top-2 left-4 hidden size-14 lg:block"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <polygon points="32,8 56,52 8,52" fill="#E0F2FE" stroke="#111111" strokeWidth="2.5" />
        </svg>
        <svg
          className="pointer-events-none absolute top-2 right-6 hidden size-12 lg:block"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="32" cy="32" r="22" fill="#EDE9FE" stroke="#111111" strokeWidth="2.5" />
        </svg>

        <h1 className="mx-auto max-w-3xl font-display text-3xl font-extrabold leading-tight tracking-tight text-primary sm:text-[44px]">
          {t('hero.titlePrefix')}{' '}
          <span className="inline-block rounded-full border-[1.5px] border-[#111111] bg-highlight px-3 py-0.5 text-[#111111]">
            {t('hero.highlight')}
          </span>{' '}
          {t('hero.titleSuffix')}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] text-secondary">{t('hero.subtitle')}</p>
      </section>

      <section className="mt-8">
        <AppWindowFrame
          tabs={[
            { id: 'all', label: t('dropzone.tabAll') },
            { id: 'pdf', label: t('dropzone.tabPdf') },
            { id: 'image', label: t('dropzone.tabImage') },
            { id: 'media', label: t('dropzone.tabMedia') },
            { id: 'archive', label: lang === 'id' ? 'Arsip & Data' : 'Archive & Data' },
            { id: 'preset', label: t('dropzone.tabPreset') },
          ]}
          activeTabId={activeTab}
          onTabChange={(id) => setActiveTab(id as HomeTabId)}
          privacyLabel={t('badges.local')}
        >
          {tabShortcuts.length > 0 ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {tabShortcuts.map((shortcut) => (
                <Link
                  key={shortcut.to}
                  to={shortcut.to}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ink bg-subtle px-3 py-1 text-xs font-semibold text-primary hover:bg-highlight hover:text-[#111111]"
                >
                  {shortcut.label}
                  <ArrowRight className="size-3" aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : null}

          <Dropzone
            title={t('dropzone.title')}
            dragTitle={t('dropzone.dragTitle')}
            selectFilesLabel={t('dropzone.selectFiles')}
            selectFolderLabel={t('dropzone.selectFolder')}
            pasteHint={t('dropzone.pasteHint')}
            formatsHint={activeTabConfig.hint}
            accept={activeTabConfig.accept}
            onFilesSelected={(selected) => {
              void handleFilesSelected(selected);
            }}
          />

          {files.length > 0 ? (
            <div className="mt-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-primary">
                  {t('dropzone.queuedTitle')} ({files.length})
                </h2>
                <div className="flex items-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => void handleDownloadZip().catch((error) => setZipStatus(String(error)))}>
                    <Archive className="size-3.5" aria-hidden="true" />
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
                    {lang === 'id' ? 'Aksi cepat:' : 'Quick actions:'}
                  </span>
                  {smartSuggestions.map((action) => (
                    <Link
                      key={action.to}
                      to={action.to}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary hover:bg-cta hover:text-cta-text"
                    >
                      {action.label}
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              ) : null}

              {hasHighRisk ? (
                <AlertBanner tone="warn">{t('dropzone.memoryWarn')}</AlertBanner>
              ) : null}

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
                        className="inline-flex size-8 items-center justify-center rounded-md text-secondary hover:bg-surface hover:text-status-error focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </AppWindowFrame>
      </section>

      <HistoryPanel lang={lang} />

      <section id="categories" className="mt-16">
        <div className="mb-6 flex flex-col items-start gap-2">
          <Badge tone="highlight">{t('categories.pill')}</Badge>
          <h2 className="font-display text-2xl font-bold tracking-tight text-primary sm:text-[28px]">
            {t('categories.heading')}
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <CategoryCard
            tone="pdf"
            icon={<FileText className="size-5" aria-hidden="true" />}
            title={t('categories.pdf.title')}
            description={t('categories.pdf.desc')}
            links={[
              { label: 'Merge PDF', href: `/${lang}/pdf/merge` },
              { label: 'Organize', href: `/${lang}/pdf/organize` },
              { label: 'Split PDF', href: `/${lang}/pdf/split` },
              { label: 'Compress PDF', href: `/${lang}/compress/pdf` },
              { label: 'Page Numbers', href: `/${lang}/pdf/page-numbers` },
              { label: 'PDF → JPG', href: `/${lang}/convert/pdf-to-jpg` },
              { label: 'PDF → TXT', href: `/${lang}/convert/pdf-to-txt` },
              { label: 'OCR · Searchable PDF', href: `/${lang}/tools/ocr` },
              { label: 'Protect', href: `/${lang}/pdf/protect` },
              { label: 'Unlock', href: `/${lang}/pdf/unlock` },
              { label: 'Rotate', href: `/${lang}/pdf/rotate` },
              { label: 'Watermark', href: `/${lang}/pdf/watermark` },
            ]}
          />
          <CategoryCard
            tone="image"
            icon={<ImageIcon className="size-5" aria-hidden="true" />}
            title={t('categories.image.title')}
            description={t('categories.image.desc')}
            links={[
              { label: 'Compress Target KB', href: `/${lang}/compress/image` },
              { label: 'Convert JPG/PNG/WebP', href: `/${lang}/convert/image` },
              { label: 'Images → PDF', href: `/${lang}/convert/image-to-pdf` },
              { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', href: `/${lang}/tools/watermark-id` },
              { label: 'SSCASN ≤ 200 KB', href: `/${lang}/presets/id-sscasn-photo` },
            ]}
          />
          <CategoryCard
            tone="office"
            icon={<Archive className="size-5" aria-hidden="true" />}
            title={lang === 'id' ? 'Office, Data & Arsip' : 'Office, Data & Archive'}
            description={
              lang === 'id'
                ? 'Konversi DOCX → TXT/HTML/MD, XLSX ↔ ODS ↔ CSV ↔ JSON, JSON ↔ YAML ↔ XML, ZIP, dan subtitle.'
                : 'Convert DOCX → TXT/HTML/MD, XLSX ↔ ODS ↔ CSV ↔ JSON, JSON ↔ YAML ↔ XML, ZIP archives, and subtitles.'
            }
            links={[
              { label: 'DOCX → TXT / HTML / MD', href: `/${lang}/convert/docx` },
              { label: 'OCR · Searchable PDF', href: `/${lang}/tools/ocr` },
              { label: 'XLSX ↔ ODS ↔ CSV ↔ JSON', href: `/${lang}/convert/spreadsheet` },
              { label: 'JSON ↔ YAML ↔ XML', href: `/${lang}/convert/data` },
              { label: 'ZIP Create / Extract', href: `/${lang}/tools/zip` },
              { label: 'JSON ↔ CSV', href: `/${lang}/convert/json-to-csv` },
              { label: 'SRT ↔ VTT', href: `/${lang}/convert/srt-to-vtt` },
            ]}
          />
          <CategoryCard
            tone="media"
            icon={<Film className="size-5" aria-hidden="true" />}
            title={t('categories.media.title')}
            description={t('categories.media.desc')}
            links={[
              { label: lang === 'id' ? 'Kompres Video' : 'Compress Video', href: `/${lang}/compress/video` },
              { label: lang === 'id' ? 'Konversi / Potong Video' : 'Convert / Trim Video', href: `/${lang}/convert/video` },
              { label: 'Video → GIF', href: `/${lang}/convert/video-to-gif` },
              { label: 'GIF → MP4', href: `/${lang}/convert/gif-to-mp4` },
              { label: lang === 'id' ? 'Ekstrak Audio' : 'Extract Audio', href: `/${lang}/convert/audio` },
              { label: 'Discord ≤ 20 MB', href: `/${lang}/presets/discord-upload-20mb` },
            ]}
          />
          <CategoryCard
            tone="preset"
            icon={<ShieldCheck className="size-5" aria-hidden="true" />}
            title={t('categories.preset.title')}
            description={t('categories.preset.desc')}
            className="md:col-span-2"
            links={[
              { label: lang === 'id' ? 'Watermark KTP / ID' : 'ID Watermark', href: `/${lang}/tools/watermark-id` },
              ...PRESETS.slice(0, 6).map((preset) => ({
                label: preset.label[lang],
                href: `/${lang}/presets/${preset.id}`,
              })),
            ]}
          />
        </div>
      </section>

      <section id="presets" className="mt-14">
        <h2 className="mb-4 font-display text-xl font-bold text-primary">
          {t('presetsSection.heading')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <Link
              key={preset.id}
              to={`/${lang}/presets/${preset.id}`}
              className="inline-flex min-h-9 items-center rounded-full border border-ink bg-surface px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {preset.label[lang]}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
