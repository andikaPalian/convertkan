// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  FileText,
  Film,
  FileSpreadsheet,
  Image as ImageIcon,
  ShieldCheck,
  Trash2,
  Archive,
} from 'lucide-react';
import { assessDeviceMemory, detectFormat } from '@convertkan/core';
import { createZipBlob } from '@convertkan/converters';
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
import { useWorkspaceStore } from '../lib/store';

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
        ? 'Konversi dan kompres PDF, gambar, video, audio, dan dokumen langsung di browser tanpa upload.'
        : 'Convert and compress PDF, images, video, audio, and documents locally in your browser with zero uploads.',
    },
  ];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function HomePage() {
  const params = useParams();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('all');
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const { files, addFiles, removeFile, clearFiles } = useWorkspaceStore();

  const handleFilesSelected = useCallback(
    async (selected: File[]) => {
      setZipStatus(null);
      const processed = await Promise.all(
        selected.map(async (file) => ({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          detected: await detectFormat(file),
          memory: assessDeviceMemory(file.size, 3),
        })),
      );
      addFiles(processed);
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

  const handleDownloadZip = async () => {
    if (files.length === 0) return;
    const entries = await Promise.all(
      files.map(async (item) => ({
        name: item.file.name,
        bytes: new Uint8Array(await item.file.arrayBuffer()),
      })),
    );
    const blob = await createZipBlob(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'convertkan-bundle.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setZipStatus(t('dropzone.zipSuccess'));
  };

  const hasHighRisk = files.some((item) => item.memory.level !== 'safe');

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6 sm:py-14">
      <section className="relative text-center">
        {/* Lightweight editorial SVG accents (desktop only) */}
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
            { id: 'preset', label: t('dropzone.tabPreset') },
          ]}
          activeTabId={activeTab}
          onTabChange={setActiveTab}
          privacyLabel={t('badges.local')}
        >
          <Dropzone
            title={t('dropzone.title')}
            dragTitle={t('dropzone.dragTitle')}
            selectFilesLabel={t('dropzone.selectFiles')}
            selectFolderLabel={t('dropzone.selectFolder')}
            pasteHint={t('dropzone.pasteHint')}
            formatsHint={t('dropzone.formatsHint')}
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
                  <Button variant="primary" size="sm" onClick={() => void handleDownloadZip()}>
                    <Archive className="size-3.5" aria-hidden="true" />
                    {t('dropzone.downloadZip')}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearFiles}>
                    {t('dropzone.clearQueue')}
                  </Button>
                </div>
              </div>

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
              { label: 'Compress ≤ 200 KB', href: `/${lang}/compress/pdf-200kb` },
            ]}
          />
          <CategoryCard
            tone="image"
            icon={<ImageIcon className="size-5" aria-hidden="true" />}
            title={t('categories.image.title')}
            description={t('categories.image.desc')}
            links={[
              { label: 'HEIC → JPG', href: `/${lang}/convert/heic-to-jpg` },
              { label: 'SSCASN Photo', href: `/${lang}/presets/sscasn-cpns` },
            ]}
          />
          <CategoryCard
            tone="media"
            icon={<Film className="size-5" aria-hidden="true" />}
            title={t('categories.media.title')}
            description={t('categories.media.desc')}
            links={[
              { label: 'MP4 Compress', href: `/${lang}/compress/pdf-200kb` },
            ]}
          />
          <CategoryCard
            tone="office"
            icon={<FileSpreadsheet className="size-5" aria-hidden="true" />}
            title={t('categories.office.title')}
            description={t('categories.office.desc')}
            links={[
              { label: 'Privacy Policy', href: `/${lang}/privacy` },
            ]}
          />
          <CategoryCard
            tone="preset"
            icon={<ShieldCheck className="size-5" aria-hidden="true" />}
            title={t('categories.preset.title')}
            description={t('categories.preset.desc')}
            className="md:col-span-2"
            links={PRESETS.slice(0, 5).map((preset) => ({
              label: preset.label[lang],
              href: `/${lang}/presets/${preset.id}`,
            }))}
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
