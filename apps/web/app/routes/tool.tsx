// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, LazyMotion, MotionConfig, domMax } from 'motion/react';
import * as m from 'motion/react-m';
import {
  ArrowClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretDown,
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileZip,
  Heart,
  Play,
  ShareNetwork,
  SlidersHorizontal,
  Trash,
} from '@phosphor-icons/react';
import { prepareFiles, useWorkspaceStore } from '../lib/store';
import { canShareFiles, shareFilesOrFallback, useWakeLock } from '../lib/mobile-capabilities';
import { useOnlineStatus } from '../lib/pwa-offline';
import { JsonLd } from '../components/JsonLd';
import {
  MediaError,
  addPageNumbersOffThread,
  cleanPdfMetadataOffThread,
  compressPdf,
  convertAndCompressImage,
  convertMedia,
  convertMediaWithFfmpeg,
  editImageTransform,
  getMediaCapabilities,
  imagesToGif,
  inspectMedia,
  isFfmpegWasmCached,
  isOcrModelCached,
  pdfToDocx,
  pdfToMarkdown,
  requiresFfmpegEngine,
  runLocal,
  runOcr,
  extractPdfText,
  mergePdfsOffThread,
  organizePdfPagesOffThread,
  prewarmPdfJs,
  createDefaultRegistry,
  protectPdfOffThread,
  renderPdfThumbnails,
  rotatePdfOffThread,
  signPdfVisualOffThread,
  splitPdfOffThread,
  unlockPdfOffThread,
  watermarkImage,
  watermarkPdfOffThread,
  type DocxOutputFormat,
  type FfmpegStage,
  type ImageCodecMode,
  type MediaCapabilities,
  type MediaMetadata,
  type MediaOptions,
  type OcrLanguage,
  type OcrOutputFormat,
  type OcrStage,
  type PageNumberOptions,
  type PdfPageSizePreset,
  type RasterOutputFormat,
  type SpreadsheetFormat,
  type SpreadsheetInspectResult,
  type StructuredDataFormat,
} from '@convertkan/converters';
import {
  getReachableFormats,
  runConversionRoute,
  type FormatId,
} from '@convertkan/core';
import { SpreadsheetControls } from '../components/SpreadsheetControls';
import { OcrControls } from '../components/OcrControls';
import { PdfSignControls, defaultPdfSignState, type PdfSignUiState } from '../components/PdfSignControls';
import { PdfOrganizeBoard, type OrganizePageItem } from '../components/PdfOrganizeBoard';
import { ImageEditControls, defaultImageEditState, type ImageEditUiState } from '../components/ImageEditControls';
import { CustomSelect } from '../components/CustomSelect';
import { TOOL_CATEGORY_TINT, ToolIcon } from '../components/ToolIcon';
import { HOME_TOOLS, type HomeToolCategory } from '../lib/tool-catalog';
import { APP_ENV } from '../lib/env';
import { recordHistory } from '../lib/history';
import {
  WatermarkControls,
  defaultWatermarkState,
  type WatermarkUiState,
} from '../components/WatermarkControls';
import {
  MediaInputPreview,
  MediaSettingsPanel,
  defaultMediaSettings,
  formatMediaError,
  isMediaToolKind,
  type MediaSettingsState,
  type MediaToolKind,
} from '../components/MediaControls';
import { PRESETS, getPresetById, validateFileAgainstPreset } from '@convertkan/presets';
import {
  AlertBanner,
  Badge,
  BeforeAfterSlider,
  Button,
  Dropzone,
  ProgressBar,
} from '@convertkan/ui';
import { isSupportedLang, type SupportedLang } from '../lib/i18n';

const registry = createDefaultRegistry();
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CATEGORY_LABELS: Record<HomeToolCategory, { en: string; id: string }> = {
  pdf: { en: 'PDF', id: 'PDF' },
  image: { en: 'Images', id: 'Gambar' },
  media: { en: 'Video & Audio', id: 'Video & Audio' },
  archive: { en: 'Docs & Archive', id: 'Dokumen & Arsip' },
  preset: { en: 'Presets', id: 'Preset' },
};

function isEncryptedPdfError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /encrypt|password|PasswordException/i.test(msg);
}

const OFFLINE_ENGINE_LOAD_PATTERN =
  /not cached for offline|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Failed to fetch|NetworkError|Load failed|worker failed|worker unavailable/i;

function isOfflineEngineLoadError(err: unknown): boolean {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return false;
  if (err instanceof MediaError && err.code === 'WORKER') return true;
  const msg = err instanceof Error ? err.message : String(err);
  return OFFLINE_ENGINE_LOAD_PATTERN.test(msg);
}

function formatToolError(
  err: unknown,
  lang: SupportedLang,
  isMedia: boolean,
  fallback = 'Unexpected error during processing.',
): string {
  if (isOfflineEngineLoadError(err)) {
    return lang === 'id'
      ? 'Komponen mesin alat ini belum tersimpan untuk mode offline. Sambungkan internet sebentar sekali saja, lalu coba lagi.'
      : 'This tool’s local engine is not cached for offline use yet. Connect to the internet briefly once, then try again.';
  }
  if (isMedia) return formatMediaError(err, lang);
  return err instanceof Error ? err.message : fallback;
}

const PDFJS_PREWARM_TOOLS = new Set<ToolKind>([
  'pdf-organize',
  'pdf-sign',
  'pdf-to-image',
  'pdf-to-txt',
  'pdf-to-md',
  'pdf-to-docx',
]);

type ToolKind =
  | 'image'
  | 'pdf-merge'
  | 'pdf-split'
  | 'pdf-organize'
  | 'pdf-page-numbers'
  | 'pdf-rotate'
  | 'pdf-watermark'
  | 'pdf-sign'
  | 'pdf-clean-metadata'
  | 'auto-convert'
  | 'watermark-id'
  | 'pdf-protect'
  | 'pdf-unlock'
  | 'pdf-compress'
  | 'pdf-to-image'
  | 'pdf-to-txt'
  | 'pdf-to-md'
  | 'md-to-pdf'
  | 'docx-to-pdf'
  | 'pdf-to-docx'
  | 'image-to-pdf'
  | 'image-to-gif'
  | 'image-edit'
  | 'zip'
  | 'json-csv'
  | 'srt-vtt'
  | 'spreadsheet'
  | 'structured-data'
  | 'docx'
  | 'ocr'
  | MediaToolKind;

interface OutputItem {
  name: string;
  blob: Blob;
  url: string;
  originalBytes?: number;
  beforeUrl?: string;
  metTarget?: boolean;
  validationIssues?: string[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
}

function withOutputSuffix(name: string, suffix: string, ext: string): string {
  const cleanExt = ext.replace(/^\./, '');
  const trimmed = name.trim() || 'file';
  const base = trimmed.replace(/\.[a-z0-9]{1,8}$/i, '') || trimmed;
  return `${base}${suffix}.${cleanExt}`;
}

function resolveToolKind(pathname: string, presetOutput?: string): ToolKind {
  if (pathname.includes('/pdf/merge')) return 'pdf-merge';
  if (pathname.includes('/pdf/split')) return 'pdf-split';
  if (pathname.includes('/pdf/organize')) return 'pdf-organize';
  if (pathname.includes('/pdf/page-numbers')) return 'pdf-page-numbers';
  if (pathname.includes('/pdf/rotate')) return 'pdf-rotate';
  if (pathname.includes('/pdf/watermark')) return 'pdf-watermark';
  if (pathname.includes('/pdf/sign')) return 'pdf-sign';
  if (pathname.includes('/pdf/clean-metadata')) return 'pdf-clean-metadata';
  if (pathname.includes('/convert/auto')) return 'auto-convert';
  if (pathname.includes('/tools/watermark-id')) return 'watermark-id';
  if (pathname.includes('/tools/edit-image')) return 'image-edit';
  if (pathname.includes('/pdf/protect')) return 'pdf-protect';
  if (pathname.includes('/pdf/unlock')) return 'pdf-unlock';
  if (pathname.includes('/compress/pdf')) return 'pdf-compress';
  if (pathname.includes('/convert/pdf-to-jpg')) return 'pdf-to-image';
  if (pathname.includes('/convert/pdf-to-txt')) return 'pdf-to-txt';
  if (pathname.includes('/convert/pdf-to-markdown')) return 'pdf-to-md';
  if (pathname.includes('/convert/markdown-to-pdf')) return 'md-to-pdf';
  if (pathname.includes('/convert/docx-to-pdf')) return 'docx-to-pdf';
  if (pathname.includes('/convert/pdf-to-docx')) return 'pdf-to-docx';
  if (pathname.includes('/convert/image-to-pdf') || pathname.includes('/convert/heic-to-pdf')) return 'image-to-pdf';
  if (pathname.includes('/convert/image-to-gif')) return 'image-to-gif';
  if (pathname.includes('/convert/video-to-gif')) return 'video-to-gif';
  if (pathname.includes('/convert/gif-to-mp4')) return 'gif-to-video';
  if (pathname.includes('/convert/mp4-to-mp3')) return 'audio';
  if (pathname.includes('/convert/mov-to-mp4')) return 'video-convert';
  if (pathname.includes('/convert/video')) return 'video-convert';
  if (pathname.includes('/compress/video')) return 'video-compress';
  if (pathname.includes('/convert/audio')) return 'audio';
  if (pathname.includes('/tools/zip')) return 'zip';
  if (pathname.includes('/convert/json-to-csv')) return 'json-csv';
  if (pathname.includes('/convert/srt-to-vtt')) return 'srt-vtt';
  if (pathname.includes('/convert/spreadsheet')) return 'spreadsheet';
  if (pathname.includes('/convert/data')) return 'structured-data';
  if (pathname.includes('/convert/docx')) return 'docx';
  if (pathname.includes('/tools/ocr')) return 'ocr';
  if (presetOutput === 'pdf') return 'pdf-compress';
  if (presetOutput === 'mp4') return 'video-compress';
  return 'image';
}

const ROUTE_TITLES: Record<string, { en: string; id: string }> = {
  video: { en: 'Convert, Trim & Rotate Video', id: 'Konversi, Potong & Putar Video' },
  'video-to-gif': { en: 'Video to GIF Converter', id: 'Konverter Video ke GIF' },
  'gif-to-mp4': { en: 'GIF to Video Converter', id: 'Konverter GIF ke Video' },
  audio: { en: 'Extract & Convert Audio', id: 'Ekstrak & Konversi Audio' },
  'watermark-id': { en: 'ID & Document Watermark', id: 'Watermark KTP & Dokumen' },
  spreadsheet: { en: 'Spreadsheet Converter (XLSX · ODS · CSV · JSON)', id: 'Konverter Spreadsheet (XLSX · ODS · CSV · JSON)' },
  data: { en: 'JSON · YAML · XML Converter', id: 'Konverter JSON · YAML · XML' },
  docx: { en: 'DOCX to TXT / HTML / Markdown', id: 'DOCX ke TXT / HTML / Markdown' },
  ocr: { en: 'OCR (English & Indonesian) · Searchable PDF', id: 'OCR (Indonesia & Inggris) · Searchable PDF' },
  'clean-metadata': { en: 'Remove PDF Metadata', id: 'Hapus Metadata PDF' },
  auto: { en: 'Smart Auto-Convert (A→B→C)', id: 'Konversi Otomatis (A→B→C)' },
};

export function meta({
  params,
  location,
}: {
  params: Record<string, string | undefined>;
  location?: { pathname?: string };
}) {
  const lang = params.lang === 'id' ? 'id' : 'en';
  const slug = params.pair || params.slug || params.tool || 'tool';
  const normalizedPath = (location?.pathname ?? '').replace(/^\/(en|id)(?=\/|$)/, '') || '/';
  const catalogLabel = HOME_TOOLS.find((item) => item.path === normalizedPath)?.label[lang];
  const label =
    getPresetById(slug)?.label[lang] ??
    catalogLabel ??
    (slug === 'video' && !params.pair
      ? lang === 'id'
        ? 'Kompres Video (Target MB)'
        : 'Compress Video (Target MB)'
      : ROUTE_TITLES[slug]?.[lang] ?? slug.replaceAll('-', ' '));
  return [
    { title: `${label} — Convertkan` },
    {
      name: 'description',
      content: lang === 'id'
        ? `Proses ${label} langsung di browser dengan Convertkan, tanpa unggah file atau membuat akun.`
        : `Process ${label} locally in your browser with Convertkan. Zero uploads, no accounts.`,
    },
  ];
}

export default function ToolPage() {
  const params = useParams();
  const location = useLocation();
  const lang: SupportedLang = isSupportedLang(params.lang) ? params.lang : 'en';
  const { t } = useTranslation();
  const slug = params.pair || params.slug || params.tool || 'tool';
  const activePresetFromRoute = useMemo(() => {
    if (!params.slug) return undefined;
    if (params.slug === 'sscasn-cpns') return getPresetById('id-sscasn-photo');
    return getPresetById(params.slug);
  }, [params.slug]);

  const toolKind = resolveToolKind(location.pathname, activePresetFromRoute?.outputFormat);
  const isMediaTool = isMediaToolKind(toolKind);
  const { files, addFiles, removeFile, clearFiles } = useWorkspaceStore();

  // Shared execution state
  const [preparing, setPreparing] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<OutputItem[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const [mediaCapabilities, setMediaCapabilities] = useState<MediaCapabilities | undefined>();
  const [mediaMetadata, setMediaMetadata] = useState<{
    file: File;
    data: MediaMetadata;
  } | undefined>();
  const [inspectingMedia, setInspectingMedia] = useState(false);
  const [mediaSettings, setMediaSettings] = useState<MediaSettingsState>(() =>
    defaultMediaSettings(isMediaTool ? toolKind : 'video-convert', activePresetFromRoute),
  );
  const [ffmpegCached, setFfmpegCached] = useState(false);
  const [ffmpegStage, setFfmpegStage] = useState<FfmpegStage | null>(null);
  const [forceFfmpegFallback, setForceFfmpegFallback] = useState(false);
  const [signatureScan, setSignatureScan] = useState<{
    files: typeof files;
    signed: boolean;
  }>();
  const scanRequired =
    (toolKind.startsWith('pdf') || toolKind === 'watermark-id' || toolKind === 'ocr') &&
    files.some((item) => item.detected.id === 'pdf');
  const scanning = scanRequired && signatureScan?.files !== files;
  const signedWarning = scanRequired && !scanning && signatureScan?.signed;

  // Image options
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    activePresetFromRoute?.id ?? '',
  );
  const isImageCompressRoute = location.pathname.includes('/compress/image');
  const isStrictPdfTarget =
    slug.includes('200kb') ||
    Boolean(activePresetFromRoute?.maxBytes && activePresetFromRoute.maxBytes <= 512 * 1024);

  const [imgFormat, setImgFormat] = useState<RasterOutputFormat>(
    activePresetFromRoute?.outputFormat === 'png'
      ? 'png'
      : activePresetFromRoute?.outputFormat === 'webp'
        ? 'webp'
        : 'jpg',
  );
  const [imgCodec, setImgCodec] = useState<ImageCodecMode>('pro');
  const [useTargetSize, setUseTargetSize] = useState<boolean>(
    Boolean(
      (activePresetFromRoute?.maxBytes && activePresetFromRoute.outputFormat !== 'mp4') ||
        isImageCompressRoute ||
        slug.includes('200kb'),
    ),
  );
  const [targetKb, setTargetKb] = useState<number>(
    activePresetFromRoute?.maxBytes
      ? Math.round(activePresetFromRoute.maxBytes / 1024)
      : 200,
  );
  const [manualQuality, setManualQuality] = useState<number>(82);
  const [maxWidth, setMaxWidth] = useState<string>(
    activePresetFromRoute?.width ? String(activePresetFromRoute.width) : '',
  );
  const [aspectRatio, setAspectRatio] = useState<string>(
    activePresetFromRoute?.aspectRatio ?? '',
  );
  const [imageAdvancedOpen, setImageAdvancedOpen] = useState<boolean>(
    Boolean(activePresetFromRoute?.width || activePresetFromRoute?.aspectRatio),
  );

  // PDF options
  const [splitMode, setSplitMode] = useState<'range' | 'each'>('range');
  const [pageRange, setPageRange] = useState('1-2');
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [watermarkState, setWatermarkState] = useState<WatermarkUiState>(() =>
    defaultWatermarkState(lang, toolKind === 'watermark-id' ? 'id' : 'pdf'),
  );
  const [pdfCompressMode, setPdfCompressMode] = useState<'vector' | 'balanced' | 'strong'>(
    isStrictPdfTarget ? 'strong' : 'vector',
  );
  const [pdfImageFormat, setPdfImageFormat] = useState<Exclude<RasterOutputFormat, 'avif'>>('jpg');
  const [thumbnails, setThumbnails] = useState<OrganizePageItem[]>([]);
  const [initialThumbnails, setInitialThumbnails] = useState<OrganizePageItem[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [pageNumberPos, setPageNumberPos] = useState<PageNumberOptions['position']>('bottom-center');
  const [pageNumberFormat, setPageNumberFormat] = useState<PageNumberOptions['format']>('n-of-total');
  const [pageNumberStart, setPageNumberStart] = useState(1);
  const [pdfPassword, setPdfPassword] = useState('');
  const [pdfPasswordConfirm, setPdfPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [extractedText, setExtractedText] = useState('');
  const [copiedText, setCopiedText] = useState(false);

  // Data/Text tools
  const [textInput, setTextInput] = useState('');
  const [textOutput, setTextOutput] = useState('');
  const [dataDirection, setDataDirection] = useState<'forward' | 'reverse'>('forward');
  const [structuredFrom, setStructuredFrom] = useState<StructuredDataFormat>('json');
  const [structuredTo, setStructuredTo] = useState<StructuredDataFormat>('yaml');
  const [sheetOutputFormat, setSheetOutputFormat] = useState<SpreadsheetFormat>('xlsx');
  const [sheetIndex, setSheetIndex] = useState(0);
  const [sheetInspect, setSheetInspect] = useState<SpreadsheetInspectResult | undefined>();
  const [inspectingSheet, setInspectingSheet] = useState(false);
  const [copiedStructured, setCopiedStructured] = useState(false);
  const [docxOutputFormat, setDocxOutputFormat] = useState<DocxOutputFormat>('md');
  const [docxPreviewText, setDocxPreviewText] = useState('');
  const [docxStats, setDocxStats] = useState<{ paragraphs: number; tables: number; words: number } | undefined>();
  const [docxHtmlView, setDocxHtmlView] = useState<'rendered' | 'source'>('rendered');
  const [copiedDocx, setCopiedDocx] = useState(false);
  const [ocrLanguage, setOcrLanguage] = useState<OcrLanguage>('eng+ind');
  const [ocrOutputFormat, setOcrOutputFormat] = useState<OcrOutputFormat>('searchable-pdf');
  const [ocrStage, setOcrStage] = useState<OcrStage | null>(null);
  const [ocrModelCached, setOcrModelCached] = useState(false);
  const [ocrPreviewText, setOcrPreviewText] = useState('');
  const [ocrStats, setOcrStats] = useState<{ pages: number; words: number; confidence: number } | undefined>();
  const [copiedOcr, setCopiedOcr] = useState(false);
  const outputsCardRef = useRef<HTMLDivElement>(null);
  const settingsPanelRef = useRef<HTMLElement>(null);
  useWakeLock(busy);
  const isOnline = useOnlineStatus();
  const canShareOutputs = useMemo(() => canShareFiles(outputs), [outputs]);

  const scrollToSettings = () => {
    const el = settingsPanelRef.current;
    if (!el || typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  };

  // New tool states
  const [pdfSignState, setPdfSignState] = useState<PdfSignUiState>(() => defaultPdfSignState(lang));
  const [imageEditState, setImageEditState] = useState<ImageEditUiState>(() => defaultImageEditState());
  const [mdInputMode, setMdInputMode] = useState<'markdown' | 'html'>('markdown');
  const [pdfPageSize, setPdfPageSize] = useState<PdfPageSizePreset>('a4');
  const [imgGifFps, setImgGifFps] = useState(4);
  const [imgGifMaxWidth, setImgGifMaxWidth] = useState(480);
  const [imgGifLoop, setImgGifLoop] = useState(true);
  const [cleanedMetaSummary, setCleanedMetaSummary] = useState<
    Array<{ name: string; removedFields: string[] }>
  >([]);
  const [lockedPdfPrompt, setLockedPdfPrompt] = useState(false);
  const [inlineUnlockPassword, setInlineUnlockPassword] = useState('');
  const [inlineUnlockShow, setInlineUnlockShow] = useState(false);
  const [inlineUnlockBusy, setInlineUnlockBusy] = useState(false);
  const [inlineUnlockError, setInlineUnlockError] = useState<string | null>(null);
  const unlockAbortRef = useRef<AbortController | null>(null);
  const [autoTargetFormat, setAutoTargetFormat] = useState<FormatId | ''>('');

  const autoRoutes = useMemo(() => {
    const firstFormat = files[0]?.detected.id;
    if (toolKind !== 'auto-convert' || !firstFormat || firstFormat === 'unknown') {
      return [];
    }
    return getReachableFormats(registry, firstFormat);
  }, [files, toolKind]);

  const selectedAutoRoute = useMemo(() => {
    if (autoRoutes.length === 0) return undefined;
    return autoRoutes.find((item) => item.to === autoTargetFormat) ?? autoRoutes[0];
  }, [autoRoutes, autoTargetFormat]);

  useEffect(() => {
    if (files.length === 0) {
      setLockedPdfPrompt(false);
      setInlineUnlockPassword('');
      setInlineUnlockShow(false);
      setInlineUnlockError(null);
    }
  }, [files.length]);

  // Cleanup generated object URLs when replaced/unmounted
  useEffect(() => {
    return () => {
      for (const item of outputs) {
        URL.revokeObjectURL(item.url);
        if (item.beforeUrl) URL.revokeObjectURL(item.beforeUrl);
      }
    };
  }, [outputs]);

  // Cleanup active jobs on unmount
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      abortRef.current?.abort();
      unlockAbortRef.current?.abort();
    };
  }, []);

  // Sync preset & media settings when route changes
  useEffect(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    unlockAbortRef.current?.abort();
    setBusy(false);
    setError(null);
    replaceOutputs([]);
    setExtractedText('');
    setPdfPassword('');
    setPdfPasswordConfirm('');
    setShowPassword(false);
    setCleanedMetaSummary([]);
    setLockedPdfPrompt(false);
    setInlineUnlockPassword('');
    setInlineUnlockShow(false);
    setInlineUnlockError(null);
    setAutoTargetFormat('');
    setSelectedPresetId(activePresetFromRoute?.id ?? '');
    setUseTargetSize(
      Boolean(
        (activePresetFromRoute?.maxBytes && activePresetFromRoute.outputFormat !== 'mp4') ||
          isImageCompressRoute ||
          slug.includes('200kb'),
      ),
    );
    setTargetKb(
      activePresetFromRoute?.maxBytes ? Math.round(activePresetFromRoute.maxBytes / 1024) : 200,
    );
    setMaxWidth(activePresetFromRoute?.width ? String(activePresetFromRoute.width) : '');
    setAspectRatio(activePresetFromRoute?.aspectRatio ?? '');
    setImageAdvancedOpen(Boolean(activePresetFromRoute?.width || activePresetFromRoute?.aspectRatio));
    setPdfCompressMode(isStrictPdfTarget ? 'strong' : 'vector');
    if (toolKind === 'watermark-id' || toolKind === 'pdf-watermark') {
      setWatermarkState(defaultWatermarkState(lang, toolKind === 'watermark-id' ? 'id' : 'pdf'));
    }
    if (toolKind === 'pdf-sign') {
      setPdfSignState(defaultPdfSignState(lang));
    }
    if (toolKind === 'image-edit') {
      setImageEditState(defaultImageEditState());
    }
    if (
      activePresetFromRoute?.outputFormat === 'jpg' ||
      location.pathname.includes('/convert/png-to-jpg') ||
      location.pathname.includes('/convert/webp-to-jpg') ||
      location.pathname.includes('/convert/heic-to-jpg')
    ) {
      setImgFormat('jpg');
    } else if (
      activePresetFromRoute?.outputFormat === 'png' ||
      location.pathname.includes('/convert/jpg-to-png') ||
      location.pathname.includes('/convert/webp-to-png') ||
      location.pathname.includes('/convert/heic-to-png')
    ) {
      setImgFormat('png');
    } else if (activePresetFromRoute?.outputFormat === 'webp') {
      setImgFormat('webp');
    }
    if (toolKind === 'spreadsheet') {
      setSheetInspect(undefined);
      setSheetIndex(0);
    }
    if (toolKind === 'structured-data') {
      setTextOutput('');
      setCopiedStructured(false);
    }
    if (toolKind === 'docx') {
      setDocxPreviewText('');
      setDocxStats(undefined);
      setCopiedDocx(false);
    }
    if (toolKind === 'ocr') {
      setOcrPreviewText('');
      setOcrStats(undefined);
      setOcrStage(null);
      setCopiedOcr(false);
    }
    if (isMediaToolKind(toolKind)) {
      const nextMedia = defaultMediaSettings(toolKind, activePresetFromRoute);
      if (location.pathname.includes('/convert/mp4-to-mp3')) {
        nextMedia.outputFormat = 'mp3';
      } else if (location.pathname.includes('/convert/mov-to-mp4')) {
        nextMedia.outputFormat = 'mp4';
      }
      setMediaSettings(nextMedia);
      setForceFfmpegFallback(false);
      setFfmpegStage(null);
    }
  }, [activePresetFromRoute, isImageCompressRoute, isStrictPdfTarget, lang, location.pathname, slug, toolKind]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024 || outputs.length === 0) return;
    const rafId = window.requestAnimationFrame(() => {
      const el = outputsCardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < 64 || rect.top > window.innerHeight * 0.6) {
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [outputs]);

  // Lazy-probe WebCodecs capabilities and ffmpeg.wasm cache state once when entering a media tool
  useEffect(() => {
    if (toolKind !== 'ocr') return;
    let active = true;
    void isOcrModelCached(ocrLanguage, APP_ENV.ocrDataBaseUrl).then((cached) => {
      if (active) setOcrModelCached(cached);
    });
    return () => {
      active = false;
    };
  }, [toolKind, ocrLanguage]);

  useEffect(() => {
    if (!isMediaTool) return;
    let active = true;
    void isFfmpegWasmCached(APP_ENV.ffmpegWasmUrl).then((cached) => {
      if (active) setFfmpegCached(cached);
    });
    if (mediaCapabilities) {
      return () => {
        active = false;
      };
    }
    const controller = new AbortController();
    void getMediaCapabilities(controller.signal)
      .then((caps) => {
        if (!controller.signal.aborted) setMediaCapabilities(caps);
      })
      .catch(() => {
        // Ignore abort / probe failures; conversion will still report exact errors.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [isMediaTool, mediaCapabilities]);

  // Inspect the first queued media file locally inside the media worker
  useEffect(() => {
    const first = files[0]?.file;
    if (!isMediaTool || !first) {
      setMediaMetadata(undefined);
      setInspectingMedia(false);
      return;
    }
    const controller = new AbortController();
    setInspectingMedia(true);
    void inspectMedia(first, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setMediaMetadata({ file: first, data });
      })
      .catch((err) => {
        if (!controller.signal.aborted && (err as Error)?.name !== 'AbortError') {
          setMediaMetadata(undefined);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setInspectingMedia(false);
      });
    return () => controller.abort();
  }, [files, isMediaTool]);

  // Prewarm PDF.js and its worker when online so PDF previews/extractions work offline later.
  useEffect(() => {
    if (!isOnline || !PDFJS_PREWARM_TOOLS.has(toolKind)) return;
    let active = true;
    let cleanupWait: (() => void) | undefined;
    const warm = async () => {
      if (import.meta.env.PROD && 'serviceWorker' in navigator) {
        try {
          await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller) {
            await new Promise<void>((resolve) => {
              let timer = 0;
              const done = () => {
                window.clearTimeout(timer);
                navigator.serviceWorker.removeEventListener('controllerchange', done);
                resolve();
              };
              timer = window.setTimeout(done, 2000);
              cleanupWait = done;
              navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
            });
          }
        } catch {
          // Proceed even if service worker registration is unavailable.
        }
      }
      if (!active) return;
      await prewarmPdfJs().catch(() => {});
    };
    void warm();
    return () => {
      active = false;
      cleanupWait?.();
    };
  }, [isOnline, toolKind]);

  // Auto-load page thumbnails for Organize PDF
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const loadThumbs = async () => {
      if (toolKind !== 'pdf-organize' || files.length === 0) {
        setThumbnails([]);
        setInitialThumbnails([]);
        return;
      }
      setLoadingThumbs(true);
      setError(null);
      try {
        const list = await renderPdfThumbnails(files[0]!.file, 0.32, { signal: controller.signal });
        if (active) {
          const mapped: OrganizePageItem[] = list.map((item) => ({
            ...item,
            id: `page-${item.pageIndex}`,
            rotationDelta: 0 as const,
            visualRotation: 0,
          }));
          setThumbnails(mapped);
          setInitialThumbnails(mapped);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (active) {
          if (isEncryptedPdfError(err)) {
            setLockedPdfPrompt(true);
            setError(null);
          } else {
            setError(formatToolError(err, lang, false, 'Failed to load PDF thumbnails.'));
          }
        }
      } finally {
        if (active) setLoadingThumbs(false);
      }
    };
    void loadThumbs();
    return () => {
      active = false;
      controller.abort();
    };
  }, [files, toolKind]);

  // Check for digital signatures / e-Meterai on PDFs
  useEffect(() => {
    if (!scanRequired) return;
    const worker = new Worker(new URL('../lib/signature.worker.ts', import.meta.url), { type: 'module' });
    const finish = (signed: boolean) => {
      setSignatureScan({ files, signed });
      worker.terminate();
    };
    const failed = () => {
      setError(lang === 'id' ? 'Gagal memeriksa tanda tangan PDF.' : 'Could not check PDF signatures.');
      finish(false);
    };
    worker.onmessage = ({ data }: MessageEvent<boolean | null>) => data === null ? failed() : finish(data);
    worker.onerror = failed;
    worker.postMessage(files.filter((item) => item.detected.id === 'pdf').map((item) => item.file));
    return () => worker.terminate();
  }, [files, scanRequired, lang]);

  const handleApplyPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = getPresetById(presetId);
    if (!preset) return;
    if (preset.outputFormat === 'mp4') {
      setMediaSettings((prev) => ({
        ...prev,
        outputFormat: 'mp4',
        useTargetSize: Boolean(preset.maxBytes),
        targetMb: preset.maxBytes
          ? Math.max(0.5, Number((preset.maxBytes / (1024 * 1024)).toFixed(2)))
          : prev.targetMb,
      }));
      return;
    }
    if (preset.outputFormat === 'jpg' || preset.outputFormat === 'png' || preset.outputFormat === 'webp') {
      setImgFormat(preset.outputFormat);
    }
    if (preset.maxBytes) {
      setUseTargetSize(true);
      setTargetKb(Math.round(preset.maxBytes / 1024));
    }
    setMaxWidth(preset.width ? String(preset.width) : '');
    setAspectRatio(preset.aspectRatio ?? '');
  };

  const handleFilesSelected = useCallback(
    async (selected: File[]) => {
      setError(null);
      setPreparing((count) => count + 1);
      try {
        const prepared = await prepareFiles(selected);
        addFiles(prepared);
        if (
          (toolKind === 'json-csv' ||
            toolKind === 'srt-vtt' ||
            toolKind === 'structured-data' ||
            toolKind === 'md-to-pdf') &&
          selected[0]
        ) {
          if (selected[0].size > 5 * 1024 * 1024) {
            setError(
              lang === 'id'
                ? 'File teks terlalu besar untuk editor (maksimal 5 MB).'
                : 'Text file is too large for the editor (maximum 5 MB).',
            );
            return;
          }
          const text = await selected[0].text();
          setTextInput(text);
          if (toolKind === 'md-to-pdf') {
            if (/\.html?$/i.test(selected[0].name)) setMdInputMode('html');
            else if (/\.(md|markdown|txt)$/i.test(selected[0].name)) setMdInputMode('markdown');
          }
          if (toolKind === 'structured-data' && prepared[0]) {
            const det = prepared[0].detected.id;
            if (det === 'json' || det === 'yaml' || det === 'xml') {
              setStructuredFrom(det);
              if (det === structuredTo) {
                setStructuredTo(det === 'json' ? 'yaml' : 'json');
              }
            }
          }
        }
        if (toolKind === 'spreadsheet' && prepared[0]) {
          const det = prepared[0].detected.id;
          const inFmt: SpreadsheetFormat =
            det === 'xlsx' || det === 'ods' || det === 'csv' || det === 'json'
              ? det
              : selected[0]!.name.toLowerCase().endsWith('.xlsx')
                ? 'xlsx'
                : selected[0]!.name.toLowerCase().endsWith('.ods')
                  ? 'ods'
                  : selected[0]!.name.toLowerCase().endsWith('.json')
                    ? 'json'
                    : 'csv';
          if (inFmt === sheetOutputFormat) {
            setSheetOutputFormat(inFmt === 'xlsx' ? 'csv' : 'xlsx');
          }
        }
      } catch (error) {
        setError(String(error));
      } finally {
        setPreparing((count) => count - 1);
      }
    },
    [addFiles, lang, sheetOutputFormat, structuredTo, toolKind],
  );

  const firstSpreadsheetItem = toolKind === 'spreadsheet' ? files[0] : undefined;
  useEffect(() => {
    if (!firstSpreadsheetItem) {
      if (toolKind === 'spreadsheet') {
        setSheetInspect(undefined);
        setSheetIndex(0);
      }
      return;
    }
    let cancelled = false;
    const det = firstSpreadsheetItem.detected.id;
    const lowerName = firstSpreadsheetItem.file.name.toLowerCase();
    const inFmt: SpreadsheetFormat =
      det === 'xlsx' || det === 'ods' || det === 'csv' || det === 'json'
        ? det
        : lowerName.endsWith('.xlsx')
          ? 'xlsx'
          : lowerName.endsWith('.ods')
            ? 'ods'
            : lowerName.endsWith('.json')
              ? 'json'
              : 'csv';
    setInspectingSheet(true);
    void runLocal((api) => api.inspectSpreadsheet(firstSpreadsheetItem.file, inFmt))
      .then((info) => {
        if (cancelled) return;
        setSheetInspect(info);
        setSheetIndex(0);
      })
      .catch((inspectErr) => {
        if (cancelled) return;
        setSheetInspect(undefined);
        setError(inspectErr instanceof Error ? inspectErr.message : String(inspectErr));
      })
      .finally(() => {
        if (!cancelled) setInspectingSheet(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firstSpreadsheetItem, toolKind]);

  const moveFile = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    const reordered = [...files];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(target, 0, moved);
    clearFiles();
    addFiles(reordered);
  };

  const replaceOutputs = (next: OutputItem[]) => {
    setOutputs((prev) => {
      for (const item of prev) {
        URL.revokeObjectURL(item.url);
        if (item.beforeUrl) URL.revokeObjectURL(item.beforeUrl);
      }
      return next;
    });
  };

  const logJobHistory = (next: OutputItem[], presetId?: string) => {
    if (next.length === 0) return;
    const firstFile = files[0];
    const firstOut = next[0]!;
    const outExt = firstOut.name.includes('.')
      ? firstOut.name.split('.').pop() ?? 'file'
      : 'file';
    const totalIn = files.reduce((sum, item) => sum + item.file.size, 0);
    const totalOut = next.reduce((sum, item) => sum + item.blob.size, 0);
    void recordHistory({
      toolPath: location.pathname,
      toolLabel: titleLabel,
      fileCount: Math.max(files.length, 1),
      sampleFileName: firstFile?.file.name ?? firstOut.name,
      inputFormat: firstFile?.detected.id ?? 'file',
      outputFormat: outExt,
      totalInputBytes: totalIn,
      totalOutputBytes: totalOut,
      presetId,
    });
  };

  const handleRun = async () => {
    const currentRunId = runIdRef.current + 1;
    runIdRef.current = currentRunId;
    const isStaleRun = () => runIdRef.current !== currentRunId;
    const runUrls: string[] = [];
    let outputsCommitted = false;
    const trackUrl = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      runUrls.push(url);
      return url;
    };
    const finishOutputs = (next: OutputItem[], presetId?: string) => {
      if (isStaleRun()) {
        for (const item of next) {
          URL.revokeObjectURL(item.url);
          if (item.beforeUrl) URL.revokeObjectURL(item.beforeUrl);
        }
        return;
      }
      outputsCommitted = true;
      replaceOutputs(next);
      logJobHistory(next, presetId);
    };

    const effectiveTargetKb = Math.max(10, Math.min(50000, targetKb || 200));
    const effectivePageNumberStart = Math.max(1, pageNumberStart || 1);

    setError(null);
    setBusy(true);
    setProgress(5);
    const activePreset = selectedPresetId ? getPresetById(selectedPresetId) : undefined;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (toolKind === 'json-csv') {
        const result = await runLocal(
          (api) => (dataDirection === 'forward' ? api.jsonToCsv(textInput) : api.csvToJson(textInput)),
          controller.signal,
        );
        setTextOutput(result);
        setProgress(100);
        void recordHistory({
          toolPath: location.pathname,
          toolLabel: titleLabel,
          fileCount: 1,
          sampleFileName: files[0]?.file.name ?? (dataDirection === 'forward' ? 'data.json' : 'data.csv'),
          inputFormat: dataDirection === 'forward' ? 'json' : 'csv',
          outputFormat: dataDirection === 'forward' ? 'csv' : 'json',
          totalInputBytes: new Blob([textInput]).size,
          totalOutputBytes: new Blob([result]).size,
        });
        return;
      }
      if (toolKind === 'srt-vtt') {
        const result = await runLocal(
          (api) => (dataDirection === 'forward' ? api.srtToVtt(textInput) : api.vttToSrt(textInput)),
          controller.signal,
        );
        setTextOutput(result);
        setProgress(100);
        void recordHistory({
          toolPath: location.pathname,
          toolLabel: titleLabel,
          fileCount: 1,
          sampleFileName: files[0]?.file.name ?? (dataDirection === 'forward' ? 'subtitles.srt' : 'subtitles.vtt'),
          inputFormat: dataDirection === 'forward' ? 'srt' : 'vtt',
          outputFormat: dataDirection === 'forward' ? 'vtt' : 'srt',
          totalInputBytes: new Blob([textInput]).size,
          totalOutputBytes: new Blob([result]).size,
        });
        return;
      }

      if (toolKind === 'structured-data') {
        const result = await runLocal(
          (api) => api.convertStructuredData(textInput, structuredFrom, structuredTo),
          controller.signal,
        );
        setTextOutput(result);
        setCopiedStructured(false);
        setProgress(100);
        void recordHistory({
          toolPath: location.pathname,
          toolLabel: titleLabel,
          fileCount: 1,
          sampleFileName: files[0]?.file.name ?? `data.${structuredFrom}`,
          inputFormat: structuredFrom,
          outputFormat: structuredTo,
          totalInputBytes: new Blob([textInput]).size,
          totalOutputBytes: new Blob([result]).size,
        });
        return;
      }

      if (toolKind === 'md-to-pdf') {
        const blob = await runLocal(
          (api) => api.markdownOrHtmlToPdf(textInput, mdInputMode, { pageSize: pdfPageSize }),
          controller.signal,
        );
        finishOutputs([
          {
            name: 'document.pdf',
            blob,
            url: trackUrl(blob),
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (files.length === 0) {
        throw new Error(lang === 'id' ? 'Tambahkan minimal 1 file dulu.' : 'Add at least 1 file first.');
      }

      if (toolKind === 'pdf-sign') {
        if (!pdfSignState.signaturePngBytes) {
          throw new Error(
            lang === 'id'
              ? 'Gambar atau unggah tanda tangan terlebih dahulu.'
              : 'Draw or upload a signature first.',
          );
        }
        const blob = await signPdfVisualOffThread(
          files[0]!.file,
          {
            signaturePngBytes: pdfSignState.signaturePngBytes,
            pageTarget: pdfSignState.pageTarget,
            position: pdfSignState.position,
            widthRatio: pdfSignState.widthPct / 100,
            dateText: pdfSignState.includeDate ? pdfSignState.dateText : undefined,
          },
          controller.signal,
        );
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '-signed', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-clean-metadata') {
        const next: OutputItem[] = [];
        const summaries: Array<{ name: string; removedFields: string[] }> = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const f = files[i]!.file;
          const res = await cleanPdfMetadataOffThread(f, controller.signal);
          summaries.push({ name: f.name, removedFields: res.removedFields });
          next.push({
            name: withOutputSuffix(f.name, '-cleaned', 'pdf'),
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: f.size,
            metTarget: true,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        setCleanedMetaSummary(summaries);
        finishOutputs(next);
        return;
      }

      if (toolKind === 'auto-convert') {
        if (!selectedAutoRoute) {
          throw new Error(
            lang === 'id'
              ? 'Belum ada rute konversi otomatis untuk format file ini.'
              : 'No automatic conversion route is available for this file format yet.',
          );
        }
        const results = await runConversionRoute(
          registry,
          files.map((f) => f.file),
          selectedAutoRoute.route,
          { signal: controller.signal },
          setProgress,
        );
        const outExt = selectedAutoRoute.to;
        finishOutputs(
          results.map((blob, index) => {
            const sourceName =
              blob instanceof File
                ? blob.name
                : files[Math.min(index, files.length - 1)]?.file.name ?? `output-${index + 1}`;
            return {
              name: withOutputSuffix(sourceName, '', outExt),
              blob,
              url: trackUrl(blob),
              originalBytes:
                results.length === files.length ? files[index]?.file.size : undefined,
              metTarget: true,
            };
          }),
        );
        return;
      }

      if (toolKind === 'pdf-to-md') {
        const res = await pdfToMarkdown(files[0]!.file, (p) => setProgress(p), controller.signal);
        setExtractedText(res.markdown);
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '', 'md'),
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: files[0]!.file.size,
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-to-docx') {
        const res = await pdfToDocx(files[0]!.file, (p) => setProgress(p), controller.signal);
        setExtractedText(res.markdownPreview);
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '', 'docx'),
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: files[0]!.file.size,
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'docx-to-pdf') {
        const blob = await runLocal(
          (api) => api.docxToPdf(files[0]!.file, { pageSize: pdfPageSize }),
          controller.signal,
        );
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'image-edit') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const item = files[i]!;
          const res = await editImageTransform(item.file, {
            rotate: imageEditState.rotate,
            flipHorizontal: imageEditState.flipHorizontal,
            flipVertical: imageEditState.flipVertical,
            crop: i === 0 ? imageEditState.crop : undefined,
            outputFormat: imageEditState.outputFormat,
            quality: imageEditState.quality / 100,
            signal: controller.signal,
          });
          const base = item.file.name.replace(/\.[^.]+$/, '');
          next.push({
            name: `${base}-edited.${imageEditState.outputFormat}`,
            blob: res.blob,
            url: trackUrl(res.blob),
            beforeUrl: res.beforePreviewBlob
              ? trackUrl(res.beforePreviewBlob)
              : trackUrl(item.file),
            originalBytes: res.originalBytes,
            metTarget: true,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next);
        return;
      }

      if (toolKind === 'image-to-gif') {
        const res = await imagesToGif(
          files.map((item) => item.file),
          { fps: imgGifFps, maxWidth: imgGifMaxWidth, loop: imgGifLoop, signal: controller.signal },
          (p) => setProgress(p),
        );
        finishOutputs([
          {
            name: 'animated.gif',
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: files.reduce((sum, item) => sum + item.file.size, 0),
            metTarget: true,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'image') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const item = files[i]!;
          const result = await convertAndCompressImage(item.file, {
            outputFormat: imgFormat,
            codec: imgCodec,
            quality: useTargetSize ? undefined : manualQuality / 100,
            targetBytes: useTargetSize ? effectiveTargetKb * 1024 : undefined,
            maxWidth: maxWidth ? Number(maxWidth) : undefined,
            aspectRatio: aspectRatio || undefined,
            signal: controller.signal,
          });
          const base = item.file.name.replace(/\.[^.]+$/, '');
          const validation = activePreset
            ? validateFileAgainstPreset(
                {
                  format: imgFormat,
                  bytes: result.outputBytes,
                  width: result.width,
                  height: result.height,
                },
                activePreset,
              )
            : undefined;
          next.push({
            name: `${base}.${imgFormat}`,
            blob: result.blob,
            url: trackUrl(result.blob),
            beforeUrl: result.beforePreviewBlob
              ? trackUrl(result.beforePreviewBlob)
              : trackUrl(item.file),
            originalBytes: result.originalBytes,
            metTarget: result.metTarget,
            validationIssues: validation?.issues,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next, activePreset?.id);
        return;
      }

      if (toolKind === 'pdf-merge') {
        const blob = await mergePdfsOffThread(files.map((f) => f.file), controller.signal);
        finishOutputs([{ name: 'merged.pdf', blob, url: trackUrl(blob) }]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-split') {
        const parts = await splitPdfOffThread(files[0]!.file, splitMode, pageRange, controller.signal);
        finishOutputs(parts.map((p) => ({ name: p.name, blob: p.blob, url: trackUrl(p.blob) })));
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-organize') {
        const blob = await organizePdfPagesOffThread(
          files[0]!.file,
          thumbnails.map((tItem) => ({
            pageIndex: tItem.pageIndex,
            rotationDelta: tItem.rotationDelta,
          })),
          controller.signal,
        );
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '-organized', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-page-numbers') {
        const blob = await addPageNumbersOffThread(
          files[0]!.file,
          {
            position: pageNumberPos,
            format: pageNumberFormat,
            startAt: effectivePageNumberStart,
          },
          controller.signal,
        );
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '-numbered', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-protect') {
        if (!pdfPassword) {
          throw new Error(lang === 'id' ? 'Masukkan password terlebih dahulu.' : 'Enter a password first.');
        }
        if (pdfPassword !== pdfPasswordConfirm) {
          throw new Error(lang === 'id' ? 'Konfirmasi password tidak cocok.' : 'Password confirmation does not match.');
        }
        const blob = await protectPdfOffThread(
          files[0]!.file,
          { userPassword: pdfPassword },
          controller.signal,
        );
        setPdfPassword('');
        setPdfPasswordConfirm('');
        setShowPassword(false);
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '-protected', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-unlock') {
        if (!pdfPassword) {
          throw new Error(lang === 'id' ? 'Masukkan password PDF.' : 'Enter the PDF password.');
        }
        const blob = await unlockPdfOffThread(files[0]!.file, pdfPassword, controller.signal);
        setPdfPassword('');
        setPdfPasswordConfirm('');
        setShowPassword(false);
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '-unlocked', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-to-txt') {
        const res = await extractPdfText(files[0]!.file, setProgress, controller.signal);
        setExtractedText(res.text);
        const blob = new Blob([res.text], { type: 'text/plain;charset=utf-8' });
        finishOutputs([
          {
            name: withOutputSuffix(files[0]!.file.name, '', 'txt'),
            blob,
            url: trackUrl(blob),
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-rotate') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const f = files[i]!.file;
          const blob = await rotatePdfOffThread(f, rotateAngle, controller.signal);
          next.push({
            name: withOutputSuffix(f.name, '-rotated', 'pdf'),
            blob,
            url: trackUrl(blob),
            originalBytes: f.size,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next);
        return;
      }

      if (toolKind === 'pdf-watermark' || toolKind === 'watermark-id') {
        const next: OutputItem[] = [];
        const subtext = watermarkState.includeDate ? watermarkState.dateLabel.trim() : undefined;
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const item = files[i]!;
          const f = item.file;
          if (item.detected.id === 'pdf') {
            const blob = await watermarkPdfOffThread(
              f,
              {
                text: watermarkState.text,
                subtext,
                opacity: watermarkState.opacity,
                pattern: watermarkState.pattern,
                color: watermarkState.color,
                stripMetadata: watermarkState.stripMetadata,
              },
              controller.signal,
            );
            next.push({
              name: withOutputSuffix(f.name, '-watermarked', 'pdf'),
              blob,
              url: trackUrl(blob),
              originalBytes: f.size,
            });
          } else {
            const res = await watermarkImage(f, {
              text: watermarkState.text,
              subtext,
              opacity: watermarkState.opacity,
              pattern: watermarkState.pattern,
              color: watermarkState.color,
              outputFormat: watermarkState.outputFormat,
              stripMetadata: watermarkState.stripMetadata,
              signal: controller.signal,
            });
            const base = f.name.replace(/\.[^.]+$/, '');
            next.push({
              name: `${base}-watermarked.${watermarkState.outputFormat}`,
              blob: res.blob,
              url: trackUrl(res.blob),
              beforeUrl: res.beforePreviewBlob
                ? trackUrl(res.beforePreviewBlob)
                : trackUrl(f),
              originalBytes: res.originalBytes,
              metTarget: true,
            });
          }
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next);
        return;
      }

      if (toolKind === 'pdf-compress') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const f = files[i]!.file;
          const res = await compressPdf(
            f,
            {
              mode: pdfCompressMode,
              targetBytes: useTargetSize ? effectiveTargetKb * 1024 : undefined,
              signal: controller.signal,
            },
            (p) => setProgress(Math.round(((i + p / 100) / files.length) * 100)),
          );
          next.push({
            name: withOutputSuffix(f.name, '-compressed', 'pdf'),
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: f.size,
            metTarget: res.metTarget,
          });
        }
        finishOutputs(next, activePreset?.id);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-to-image') {
        const converter = await registry.load('pdf.to-image');
        const pages = await converter.run(
          [files[0]!.file],
          { outputFormat: pdfImageFormat, signal: controller.signal },
          setProgress,
        );
        finishOutputs(pages.map((blob, index) => ({
          name: blob instanceof File ? blob.name : `page-${index + 1}.${pdfImageFormat}`,
          blob,
          url: trackUrl(blob),
        })));
        return;
      }

      if (toolKind === 'image-to-pdf') {
        const converter = await registry.load('image.to-pdf');
        const [blob] = await converter.run(
          files.map((f) => f.file),
          { signal: controller.signal },
          setProgress,
        );
        if (!blob) throw new Error('PDF output is missing.');
        finishOutputs([{ name: 'images.pdf', blob, url: trackUrl(blob) }]);
        setProgress(100);
        return;
      }

      if (isMediaToolKind(toolKind)) {
        const next: OutputItem[] = [];
        try {
          for (let i = 0; i < files.length; i += 1) {
            controller.signal.throwIfAborted();
            const item = files[i]!;
            const f = item.file;
            const outFormat = mediaSettings.outputFormat;
            const parsedStart = mediaSettings.start.trim() ? Number(mediaSettings.start) : undefined;
            const parsedEnd = mediaSettings.end.trim() ? Number(mediaSettings.end) : undefined;
            const options: MediaOptions = {
              outputFormat: outFormat,
              rotation: mediaSettings.rotation,
              maxHeight: mediaSettings.maxHeight ? Number(mediaSettings.maxHeight) : undefined,
              start: parsedStart,
              end: parsedEnd,
              mute: toolKind === 'video-to-gif' || toolKind === 'gif-to-video' ? true : mediaSettings.mute,
              quality:
                !mediaSettings.useTargetSize && mediaSettings.quality
                  ? mediaSettings.quality
                  : undefined,
              targetBytes:
                (toolKind === 'video-compress' || toolKind === 'video-convert') &&
                mediaSettings.useTargetSize
                  ? Math.round(mediaSettings.targetMb * 1024 * 1024)
                  : undefined,
              gifFps: toolKind === 'video-to-gif' ? mediaSettings.gifFps : undefined,
              gifMaxWidth: toolKind === 'video-to-gif' ? mediaSettings.gifMaxWidth : undefined,
              audioBitrate:
                toolKind === 'audio' &&
                outFormat !== 'wav' &&
                outFormat !== 'flac' &&
                mediaSettings.audioBitrate
                  ? Number(mediaSettings.audioBitrate)
                  : undefined,
            };
            const useFfmpegForFile =
              forceFfmpegFallback ||
              requiresFfmpegEngine(item.detected.id, outFormat, mediaCapabilities);
            const runFfmpeg = async () => {
              const ffmpegRes = await convertMediaWithFfmpeg(
                f,
                options,
                (p, stage) => {
                  setFfmpegStage(stage);
                  setProgress(Math.round(((i + p / 100) / files.length) * 100));
                },
                { wasmUrl: APP_ENV.ffmpegWasmUrl, signal: controller.signal },
              );
              setFfmpegCached(true);
              return ffmpegRes;
            };
            let res;
            if (useFfmpegForFile) {
              res = await runFfmpeg();
            } else {
              setFfmpegStage(null);
              try {
                res = await convertMedia(
                  f,
                  options,
                  (p) => setProgress(Math.round(((i + p / 100) / files.length) * 100)),
                  controller.signal,
                );
              } catch (err) {
                if (
                  err instanceof MediaError &&
                  (err.code === 'UNSUPPORTED_CODEC' ||
                    err.code === 'UNSUPPORTED_MP3' ||
                    err.code === 'GIF_DECODE_UNSUPPORTED')
                ) {
                  if (ffmpegCached) {
                    res = await runFfmpeg();
                  } else {
                    setForceFfmpegFallback(true);
                    throw new Error(
                      lang === 'id'
                        ? 'Format/codec ini memerlukan fallback ffmpeg.wasm (~7 MB, terverifikasi SHA-256). Klik tombol "Unduh ffmpeg.wasm (~7 MB) & Proses" untuk melanjutkan secara lokal.'
                        : 'This format/codec needs the ffmpeg.wasm fallback (~7 MB, SHA-256 verified). Click "Download ffmpeg.wasm (~7 MB) & Process" to continue locally.',
                    );
                  }
                } else {
                  throw err;
                }
              }
            }
            const base = f.name.replace(/\.[^.]+$/, '');
            const validation =
              activePreset && activePreset.outputFormat === outFormat
                ? validateFileAgainstPreset(
                    { format: outFormat, bytes: res.outputBytes },
                    activePreset,
                  )
                : undefined;
            next.push({
              name: `${base}.${outFormat}`,
              blob: res.blob,
              url: trackUrl(res.blob),
              originalBytes: res.originalBytes,
              metTarget: res.metTarget,
              validationIssues: validation?.issues,
            });
          }
          finishOutputs(next, activePreset?.id);
          setProgress(100);
          return;
        } finally {
          setFfmpegStage(null);
        }
      }

      if (toolKind === 'ocr') {
        const next: OutputItem[] = [];
        try {
          for (let i = 0; i < files.length; i += 1) {
            controller.signal.throwIfAborted();
            const item = files[i]!;
            const res = await runOcr(
              item.file,
              {
                language: ocrLanguage,
                outputFormat: ocrOutputFormat,
                langBaseUrl: APP_ENV.ocrDataBaseUrl,
                signal: controller.signal,
              },
              (p, stage) => {
                setOcrStage(stage);
                setProgress(Math.round(((i + p / 100) / files.length) * 100));
              },
            );
            setOcrModelCached(true);
            if (i === 0) {
              setOcrPreviewText(res.text);
              setOcrStats({
                pages: res.pageCount,
                words: res.wordCount,
                confidence: res.confidence,
              });
              setCopiedOcr(false);
            }
            const base = item.file.name.replace(/\.[^.]+$/, '');
            const ext = ocrOutputFormat === 'txt' ? 'txt' : 'pdf';
            next.push({
              name: `${base}-ocr.${ext}`,
              blob: res.blob,
              url: trackUrl(res.blob),
              originalBytes: item.file.size,
              metTarget: true,
            });
          }
          finishOutputs(next);
          setProgress(100);
          return;
        } finally {
          setOcrStage(null);
        }
      }

      if (toolKind === 'docx') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const item = files[i]!;
          const res = await runLocal(
            (api) => api.convertDocx(item.file, { outputFormat: docxOutputFormat }),
            controller.signal,
          );
          if (i === 0) {
            setDocxPreviewText(res.text);
            setDocxStats({
              paragraphs: res.paragraphCount,
              tables: res.tableCount,
              words: res.wordCount,
            });
            setCopiedDocx(false);
          }
          const base = item.file.name.replace(/\.[^.]+$/, '');
          next.push({
            name: `${base}.${docxOutputFormat}`,
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: item.file.size,
            metTarget: true,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next);
        return;
      }

      if (toolKind === 'spreadsheet') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          controller.signal.throwIfAborted();
          const item = files[i]!;
          const det = item.detected.id;
          const inFmt: SpreadsheetFormat | undefined =
            det === 'xlsx' || det === 'ods' || det === 'csv' || det === 'json' ? det : undefined;
          const res = await runLocal(
            (api) =>
              api.convertSpreadsheet(item.file, {
                inputFormat: inFmt,
                outputFormat: sheetOutputFormat,
                sheetIndex,
              }),
            controller.signal,
          );
          const base = item.file.name.replace(/\.[^.]+$/, '');
          next.push({
            name: `${base}.${sheetOutputFormat}`,
            blob: res.blob,
            url: trackUrl(res.blob),
            originalBytes: item.file.size,
            metTarget: true,
          });
          setProgress(Math.round(((i + 1) / files.length) * 100));
        }
        finishOutputs(next);
        return;
      }

      if (toolKind === 'zip') {
        const isSingleZip = files.length === 1 && files[0]!.detected.id === 'zip';
        if (isSingleZip) {
          const extracted = await runLocal(
            (api) => api.extractZipBlob(files[0]!.file),
            controller.signal,
          );
          finishOutputs(
            extracted.map((e) => ({ name: e.name, blob: e.blob, url: trackUrl(e.blob) })),
          );
        } else {
          const blob = await runLocal(
            (api) => api.zip(files.map((f) => f.file)),
            controller.signal,
          );
          finishOutputs([{ name: 'archive.zip', blob, url: trackUrl(blob) }]);
        }
        setProgress(100);
      }
    } catch (err) {
      if (isStaleRun() || (err as Error)?.name === 'AbortError') return;
      if (
        toolKind !== 'pdf-unlock' &&
        (toolKind.startsWith('pdf') || toolKind === 'watermark-id' || toolKind === 'ocr') &&
        files.some((item) => item.detected.id === 'pdf') &&
        isEncryptedPdfError(err)
      ) {
        setLockedPdfPrompt(true);
        setInlineUnlockError(null);
        setError(null);
        return;
      }
      setError(formatToolError(err, lang, isMediaTool));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (!outputsCommitted) {
        for (const u of runUrls) {
          URL.revokeObjectURL(u);
        }
      }
      if (!isStaleRun()) {
        setBusy(false);
      }
    }
  };

  const handleInlineUnlock = async () => {
    const lockedItem = files.find((item) => item.detected.id === 'pdf');
    if (!lockedItem) return;
    if (!inlineUnlockPassword) {
      setInlineUnlockError(
        lang === 'id' ? 'Masukkan kata sandi PDF terlebih dahulu.' : 'Enter the PDF password first.',
      );
      return;
    }
    unlockAbortRef.current?.abort();
    const controller = new AbortController();
    unlockAbortRef.current = controller;
    const capturedRunId = runIdRef.current;
    const lockedId = lockedItem.id;
    setInlineUnlockBusy(true);
    setInlineUnlockError(null);
    try {
      const unlockedBlob = await unlockPdfOffThread(
        lockedItem.file,
        inlineUnlockPassword,
        controller.signal,
      );
      if (controller.signal.aborted || runIdRef.current !== capturedRunId) return;
      const unlockedFile = new File([unlockedBlob], lockedItem.file.name, {
        type: 'application/pdf',
      });
      const [prepared] = await prepareFiles([unlockedFile]);
      if (!prepared || controller.signal.aborted || runIdRef.current !== capturedRunId) return;
      const currentFiles = useWorkspaceStore.getState().files;
      if (!currentFiles.some((item) => item.id === lockedId)) return;
      const updatedQueue = currentFiles.map((item) => (item.id === lockedId ? prepared : item));
      clearFiles();
      addFiles(updatedQueue);
      setInlineUnlockPassword('');
      setInlineUnlockShow(false);
      setLockedPdfPrompt(false);
      setError(null);
    } catch (err) {
      if (controller.signal.aborted || (err as Error)?.name === 'AbortError') return;
      if (isOfflineEngineLoadError(err)) {
        setInlineUnlockError(formatToolError(err, lang, false));
        return;
      }
      setInlineUnlockError(
        lang === 'id'
          ? 'Kata sandi salah atau PDF tidak bisa dibuka. Coba lagi.'
          : 'Incorrect password or PDF could not be unlocked. Try again.',
      );
    } finally {
      if (unlockAbortRef.current === controller) {
        unlockAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setInlineUnlockBusy(false);
      }
    }
  };

  const handleReplaceOrganizeFile = async (picked: File) => {
    clearFiles();
    replaceOutputs([]);
    await handleFilesSelected([picked]);
  };

  const isOrganizePdf = toolKind === 'pdf-organize';

  const handleDownloadAllZip = async () => {
    const blob = await runLocal((api) =>
      api.zip(outputs.map((item) => new File([item.blob], item.name))),
    );
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'convertkan-results.zip');
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const normalizedPath = location.pathname.replace(/^\/(en|id)(?=\/|$)/, '') || '/';
  const catalogTool = useMemo(
    () => HOME_TOOLS.find((item) => item.path === normalizedPath),
    [normalizedPath],
  );
  const relatedTools = useMemo(() => {
    const cat: HomeToolCategory = catalogTool?.category ?? (isMediaTool ? 'media' : toolKind.startsWith('pdf') ? 'pdf' : 'image');
    return HOME_TOOLS.filter((item) => item.category === cat && item.path !== normalizedPath).slice(0, 4);
  }, [catalogTool?.category, isMediaTool, normalizedPath, toolKind]);

  const resolvedCategory: HomeToolCategory =
    catalogTool?.category ?? (isMediaTool ? 'media' : toolKind.startsWith('pdf') ? 'pdf' : 'image');

  const titleLabel = activePresetFromRoute
    ? activePresetFromRoute.label[lang]
    : catalogTool?.label[lang] ??
      (toolKind === 'video-compress'
        ? lang === 'id'
          ? 'Kompres Video (Target MB)'
          : 'Compress Video (Target MB)'
        : ROUTE_TITLES[slug]?.[lang] ?? slug.replaceAll('-', ' '));

  const toolDescription = activePresetFromRoute
    ? activePresetFromRoute.description[lang]
    : catalogTool?.description[lang] ??
      (lang === 'id'
        ? 'Diproses langsung di perangkat Anda tanpa mengunggah file.'
        : 'Processed directly on your device with zero uploads.');

  const isTextTool =
    toolKind === 'json-csv' ||
    toolKind === 'srt-vtt' ||
    toolKind === 'structured-data' ||
    toolKind === 'md-to-pdf';

  useEffect(() => {
    if (isTextTool) return;
    const onPaste = (event: ClipboardEvent) => {
      const pasted = Array.from(event.clipboardData?.files ?? []);
      if (pasted.length > 0) {
        void handleFilesSelected(pasted);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilesSelected, isTextTool]);

  const showMobileActionBar = !isOrganizePdf;
  const hasOutputReady =
    outputs.length > 0 ||
    Boolean(textOutput) ||
    Boolean(extractedText) ||
    Boolean(docxPreviewText) ||
    Boolean(ocrPreviewText);
  const hasInputReady = isTextTool ? textInput.trim().length > 0 : files.length > 0;
  const activeStep: 1 | 2 | 3 = hasOutputReady ? 3 : hasInputReady ? 2 : 1;
  const hasRamWarning = !isTextTool && files.some((item) => item.memory.level !== 'safe');
  const isSingleFileTool =
    toolKind === 'pdf-split' ||
    toolKind === 'pdf-organize' ||
    toolKind === 'pdf-sign' ||
    toolKind === 'pdf-protect' ||
    toolKind === 'pdf-unlock' ||
    toolKind === 'pdf-to-txt' ||
    toolKind === 'pdf-to-md' ||
    toolKind === 'pdf-to-docx' ||
    toolKind === 'docx-to-pdf' ||
    toolKind === 'pdf-to-image';
  const activeMediaMeta =
    files[0] && mediaMetadata?.file === files[0].file ? mediaMetadata.data : undefined;
  const firstMediaFormat = activeMediaMeta?.format ?? files[0]?.detected.id;
  const needsFfmpeg =
    isMediaTool &&
    (forceFfmpegFallback ||
      requiresFfmpegEngine(firstMediaFormat, mediaSettings.outputFormat, mediaCapabilities));
  const progressLabel =
    ocrStage === 'downloading-model'
      ? lang === 'id'
        ? 'Mengunduh model OCR…'
        : 'Downloading OCR model…'
      : ocrStage === 'verifying-model'
        ? lang === 'id'
          ? 'Memverifikasi SHA-256 model…'
          : 'Verifying model SHA-256…'
        : ocrStage === 'loading-engine'
          ? lang === 'id'
            ? 'Menyiapkan engine OCR lokal…'
            : 'Loading local OCR engine…'
          : ocrStage === 'recognizing'
            ? lang === 'id'
              ? 'Mengenali teks lokal (OCR)…'
              : 'Recognizing text locally (OCR)…'
            : ocrStage === 'building-pdf'
              ? lang === 'id'
                ? 'Menyusun Searchable PDF…'
                : 'Building Searchable PDF…'
              : ffmpegStage === 'downloading'
      ? lang === 'id'
        ? 'Mengunduh ffmpeg.wasm…'
        : 'Downloading ffmpeg.wasm…'
      : ffmpegStage === 'verifying'
        ? lang === 'id'
          ? 'Memverifikasi SHA-256…'
          : 'Verifying SHA-256…'
        : ffmpegStage === 'processing'
          ? lang === 'id'
            ? 'Memproses lokal (ffmpeg.wasm)…'
            : 'Processing locally (ffmpeg.wasm)…'
          : lang === 'id'
            ? 'Memproses lokal…'
            : 'Processing locally…';
  const dropzoneAccept =
    toolKind === 'auto-convert'
      ? undefined
      : toolKind === 'ocr'
      ? 'application/pdf,.pdf,image/*,.heic,.heif'
      : toolKind === 'docx' || toolKind === 'docx-to-pdf'
      ? '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : toolKind === 'spreadsheet'
      ? '.xlsx,.ods,.csv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet'
      : toolKind === 'watermark-id'
      ? 'image/*,.heic,.heif,application/pdf,.pdf'
      : toolKind === 'image-edit' || toolKind === 'image-to-gif'
      ? 'image/*,.heic,.heif'
      : toolKind.startsWith('pdf')
        ? 'application/pdf,.pdf'
        : toolKind === 'gif-to-video'
          ? 'image/gif,.gif'
          : toolKind === 'video-to-gif' || toolKind === 'video-convert' || toolKind === 'video-compress'
            ? 'video/*,.mp4,.webm,.mov,.mkv,.avi,.wmv,.flv,.3gp'
            : toolKind === 'audio'
              ? 'audio/*,video/*,.mp4,.webm,.mov,.mkv,.avi,.wmv,.flv,.3gp,.m4a,.aac,.ogg,.wav,.mp3,.flac'
              : undefined;
  const dropzoneHint =
    toolKind === 'auto-convert'
      ? 'PDF · JPG · PNG · WebP · AVIF · HEIC · XLSX · ODS · CSV · JSON · YAML · XML · DOCX · MP4 · MP3'
      : toolKind === 'ocr'
      ? 'PDF (Scan) · JPG · PNG · WebP · HEIC · BMP'
      : toolKind === 'docx' || toolKind === 'docx-to-pdf'
      ? 'DOCX (Microsoft Word / LibreOffice)'
      : toolKind === 'spreadsheet'
      ? 'XLSX · ODS · CSV · JSON'
      : toolKind === 'watermark-id'
      ? 'JPG · PNG · WebP · HEIC · PDF'
      : toolKind.startsWith('pdf')
        ? 'PDF'
        : toolKind === 'zip'
          ? 'ZIP (extract) or any files (create ZIP)'
          : toolKind === 'gif-to-video'
            ? 'GIF (animated)'
            : toolKind === 'video-to-gif' || toolKind === 'video-convert' || toolKind === 'video-compress'
              ? 'MP4 · WebM · MOV · MKV · AVI · WMV · FLV · 3GP'
              : toolKind === 'audio'
                ? 'MP4 · WebM · MOV · MKV · AVI · WMV · FLV · 3GP · M4A · AAC · OGG · WAV · MP3 · FLAC'
                : 'JPG · PNG · WebP · AVIF · HEIC · SVG · GIF · BMP';

  const toolJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: lang === 'id' ? 'Beranda' : 'Home',
              item: `${APP_ENV.siteUrl}/${lang}`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: CATEGORY_LABELS[resolvedCategory][lang],
              item: `${APP_ENV.siteUrl}/${lang}#categories`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: titleLabel,
              item: `${APP_ENV.siteUrl}${location.pathname}`,
            },
          ],
        },
        {
          '@type': 'WebApplication',
          name: titleLabel,
          url: `${APP_ENV.siteUrl}${location.pathname}`,
          description: toolDescription,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any',
          inLanguage: lang,
          isAccessibleForFree: true,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
        },
      ],
    }),
    [lang, location.pathname, resolvedCategory, titleLabel, toolDescription],
  );

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax} strict>
        <JsonLd data={toolJsonLd} />
        <div
          className={`mx-auto max-w-[1120px] px-4 py-4 sm:px-6 sm:py-10 ${
            showMobileActionBar ? 'pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10' : ''
          }`}
        >
      <nav
        aria-label="Breadcrumb"
        className="mb-2.5 flex flex-wrap items-center gap-1.5 text-xs text-secondary sm:mb-4"
      >
        <Link
          to={`/${lang}`}
          className="inline-flex items-center gap-1 font-semibold text-secondary transition-colors hover:text-primary"
        >
          <ArrowLeft weight="bold" className="size-3.5" aria-hidden="true" />
          {t('workspace.back')}
        </Link>
        <span aria-hidden="true">/</span>
        <span>{CATEGORY_LABELS[resolvedCategory][lang]}</span>
        <span aria-hidden="true" className="hidden sm:inline">/</span>
        <span className="hidden truncate font-semibold text-primary sm:inline">{titleLabel}</span>
      </nav>

      <header className="mb-4 flex flex-col gap-2.5 border-b border-border-subtle pb-4 sm:mb-7 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:pb-6">
        <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
          {catalogTool ? (
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink text-primary sm:size-11 ${TOOL_CATEGORY_TINT[catalogTool.category]}`}
            >
              <ToolIcon icon={catalogTool.icon} className="size-4.5 sm:size-5" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="font-display text-xl font-extrabold tracking-tight text-primary sm:text-[32px]">
              {titleLabel}
            </h1>
            <p className="mt-0.5 line-clamp-2 max-w-2xl text-xs leading-snug text-secondary sm:mt-1 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
              {toolDescription}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {toolKind === 'pdf-to-docx' || toolKind === 'docx-to-pdf' ? (
            <Badge tone="beta">{t('badges.beta')}</Badge>
          ) : null}
          <Badge tone="privacy">{t('badges.local')}</Badge>
          {isOnline ? (
            <span className="hidden sm:inline-flex">
              <Badge tone="neutral">{t('badges.offlineReady')}</Badge>
            </span>
          ) : (
            <Badge tone="beta">{t('badges.offlineActive')}</Badge>
          )}
        </div>
      </header>

      {!isOnline && ((toolKind === 'ocr' && !ocrModelCached) || (needsFfmpeg && !ffmpegCached)) ? (
        <AlertBanner tone="warn" className="mb-5">
          {toolKind === 'ocr'
            ? lang === 'id'
              ? 'Anda sedang offline dan model bahasa OCR belum tersimpan di perangkat ini. Sambungkan internet sekali untuk mengunduh dan memverifikasi model sebelum dipakai offline.'
              : 'You are offline and the OCR language model is not cached on this device yet. Connect once to download and verify it before offline use.'
            : lang === 'id'
              ? 'Anda sedang offline dan ffmpeg.wasm belum tersimpan di perangkat ini. Sambungkan internet sekali untuk mengunduh dan memverifikasi komponen sebelum dipakai offline.'
              : 'You are offline and ffmpeg.wasm is not cached on this device yet. Connect once to download and verify it before offline use.'}
        </AlertBanner>
      ) : null}

      {slug.includes('heic') ? (
        <AlertBanner tone="info" className="mb-5">
          {lang === 'id'
            ? 'Foto HEIC/HEIF dari iPhone dikonversi langsung di perangkat Anda tanpa diunggah ke server.'
            : 'iPhone HEIC/HEIF photos are converted directly on your device with zero uploads.'}
        </AlertBanner>
      ) : null}

      {signedWarning ? (
        <AlertBanner
          tone="warn"
          title={lang === 'id' ? 'Tanda tangan digital / e-Meterai terdeteksi' : 'Digital signature detected'}
          className="mb-5"
        >
          {lang === 'id'
            ? 'Mengompres atau memodifikasi PDF yang sudah memiliki e-Meterai/tanda tangan digital dapat merusak validitasnya. Sebaiknya kompres terlebih dahulu sebelum membubuhkan meterai.'
            : 'Compressing or editing a signed PDF may invalidate its digital signature. Compress before signing whenever possible.'}
        </AlertBanner>
      ) : null}

      <ol
        className="mb-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-medium sm:mb-4 sm:gap-2 sm:text-[11px]"
        aria-label={lang === 'id' ? 'Langkah kerja' : 'Workflow steps'}
      >
        {isTextTool ? (
          <>
            <li className={`inline-flex items-center gap-1 ${activeStep > 1 ? 'text-status-privacy' : 'font-semibold text-primary'}`}>
              {activeStep > 1 ? <Check weight="bold" className="size-3" aria-hidden="true" /> : null}
              <span className="sm:hidden">{lang === 'id' ? '1. Teks' : '1. Text'}</span>
              <span className="hidden sm:inline">{lang === 'id' ? '1. Masukkan teks' : '1. Enter text'}</span>
            </li>
            <li aria-hidden="true" className="text-secondary">→</li>
            <li className={`inline-flex items-center gap-1 ${activeStep === 3 ? 'text-status-privacy' : activeStep === 2 ? 'font-semibold text-primary' : 'text-secondary'}`}>
              {activeStep === 3 ? <Check weight="bold" className="size-3" aria-hidden="true" /> : null}
              <span>{lang === 'id' ? '2. Konversi' : '2. Convert'}</span>
            </li>
            <li aria-hidden="true" className="text-secondary">→</li>
            <li className={activeStep === 3 ? 'font-semibold text-status-privacy' : 'text-secondary'}>
              <span className="sm:hidden">{lang === 'id' ? '3. Unduh' : '3. Save'}</span>
              <span className="hidden sm:inline">{lang === 'id' ? '3. Salin / Unduh' : '3. Copy / Download'}</span>
            </li>
          </>
        ) : (
          <>
            <li className={`inline-flex items-center gap-1 ${activeStep > 1 ? 'text-status-privacy' : 'font-semibold text-primary'}`}>
              {activeStep > 1 ? <Check weight="bold" className="size-3" aria-hidden="true" /> : null}
              <span className="sm:hidden">1. File</span>
              <span className="hidden sm:inline">{lang === 'id' ? '1. Pilih file' : '1. Add files'}</span>
            </li>
            <li aria-hidden="true" className="text-secondary">→</li>
            <li className={`inline-flex items-center gap-1 ${activeStep === 3 ? 'text-status-privacy' : activeStep === 2 ? 'font-semibold text-primary' : 'text-secondary'}`}>
              {activeStep === 3 ? <Check weight="bold" className="size-3" aria-hidden="true" /> : null}
              <span className="sm:hidden">
                {files.length > 0
                  ? lang === 'id'
                    ? `2. Proses (${files.length})`
                    : `2. Run (${files.length})`
                  : lang === 'id'
                    ? '2. Proses'
                    : '2. Run'}
              </span>
              <span className="hidden sm:inline">
                {files.length > 0
                  ? lang === 'id'
                    ? `2. Atur & proses (${files.length})`
                    : `2. Adjust & run (${files.length})`
                  : lang === 'id'
                    ? '2. Atur & proses'
                    : '2. Adjust & run'}
              </span>
            </li>
            <li aria-hidden="true" className="text-secondary">→</li>
            <li className={activeStep === 3 ? 'font-semibold text-status-privacy' : 'text-secondary'}>
              {lang === 'id' ? '3. Unduh' : '3. Download'}
            </li>
          </>
        )}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className={`min-w-0 space-y-4 ${isOrganizePdf ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
          {hasRamWarning ? (
            <AlertBanner tone="warn">{t('dropzone.memoryWarn')}</AlertBanner>
          ) : null}

          {isSingleFileTool && files.length > 1 ? (
            <AlertBanner tone="info">
              {lang === 'id'
                ? `Alat ini memproses file pertama (${files[0]!.file.name}). ${files.length - 1} file lain di antrean akan diabaikan.`
                : `This tool processes the first file (${files[0]!.file.name}). ${files.length - 1} other queued file(s) will be ignored.`}
            </AlertBanner>
          ) : null}

          {lockedPdfPrompt ? (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-cat-image/45 p-4 sm:p-5">
              <p className="font-display text-sm font-bold text-primary">
                {lang === 'id'
                  ? 'PDF ini terkunci kata sandi'
                  : 'This PDF is password-protected'}
              </p>
              <p className="text-xs leading-relaxed text-secondary">
                {lang === 'id'
                  ? 'Masukkan kata sandi untuk membuka kunci secara lokal di browser lalu lanjutkan proses.'
                  : 'Enter the password to unlock this PDF locally in your browser and continue.'}
              </p>
              {inlineUnlockError ? (
                <p role="alert" className="text-xs font-semibold text-status-error">
                  {inlineUnlockError}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-0 flex-1 gap-2">
                  <input
                    type={inlineUnlockShow ? 'text' : 'password'}
                    autoComplete="off"
                    aria-label={lang === 'id' ? 'Kata sandi PDF terkunci' : 'Locked PDF password'}
                    placeholder={lang === 'id' ? 'Kata sandi PDF' : 'PDF password'}
                    value={inlineUnlockPassword}
                    onChange={(e) => setInlineUnlockPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleInlineUnlock();
                    }}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setInlineUnlockShow((s) => !s)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary hover:bg-subtle"
                  >
                    {inlineUnlockShow ? (
                      <EyeSlash weight="duotone" className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye weight="duotone" className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  className="min-h-11 shrink-0"
                  disabled={inlineUnlockBusy || !inlineUnlockPassword}
                  onClick={() => void handleInlineUnlock()}
                >
                  {inlineUnlockBusy
                    ? lang === 'id'
                      ? 'Membuka…'
                      : 'Unlocking…'
                    : lang === 'id'
                      ? 'Buka Kunci Lokal'
                      : 'Unlock Locally'}
                </Button>
              </div>
            </div>
          ) : null}

          {toolKind === 'pdf-clean-metadata' && cleanedMetaSummary.length > 0 && outputs.length > 0 ? (
            <div className="rounded-2xl border border-border-subtle bg-subtle/60 p-4 text-xs">
              <p className="font-semibold text-primary">
                {lang === 'id' ? 'Ringkasan pembersihan metadata:' : 'Metadata cleanup summary:'}
              </p>
              <ul className="mt-2 space-y-1 text-secondary">
                {cleanedMetaSummary.map((entry) => (
                  <li key={entry.name}>
                    <span className="font-mono font-semibold text-primary">{entry.name}:</span>{' '}
                    {entry.removedFields.length > 0
                      ? entry.removedFields.join(', ')
                      : lang === 'id'
                        ? 'Tidak ada field metadata terisi (XMP & /Info tetap disanitasi)'
                        : 'No populated metadata fields found (XMP & /Info still sanitized)'}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}

          <AnimatePresence mode="wait" initial={false}>
            {busy && !isTextTool ? (
              <m.div
                key="processing-state"
                initial={{ opacity: 0, y: 10, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CircleNotch
                      weight="bold"
                      className="size-4 shrink-0 animate-spin text-primary"
                      aria-hidden="true"
                    />
                    <p className="truncate font-display text-base font-bold text-primary">
                      {progressLabel}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {Math.max(0, Math.min(100, Math.round(progress)))}%
                    </span>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => abortRef.current?.abort()}
                    >
                      {lang === 'id' ? 'Batal' : 'Cancel'}
                    </Button>
                  </div>
                </div>
                <ProgressBar value={progress} />
                <p className="truncate text-xs text-secondary">
                  {files.length === 1
                    ? `${files[0]!.file.name} · ${
                        lang === 'id'
                          ? 'Diproses 100% lokal di perangkat Anda'
                          : 'Processed 100% locally on your device'
                      }`
                    : `${files.length} ${
                        lang === 'id'
                          ? 'file · Diproses 100% lokal di perangkat Anda'
                          : 'files · Processed 100% locally on your device'
                      }`}
                </p>
              </m.div>
            ) : outputs.length > 0 ? (
              <m.div
                ref={outputsCardRef}
                key="outputs-ready"
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.32, ease: EASE_OUT }}
                className="scroll-mt-20 space-y-4 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-primary">
                    <m.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24, delay: 0.05 }}
                      className="inline-flex text-status-privacy"
                      aria-hidden="true"
                    >
                      <CheckCircle weight="duotone" className="size-5" />
                    </m.span>
                    <span>
                      {lang === 'id' ? 'Hasil Siap Unduh' : 'Ready to Download'} ({outputs.length})
                    </span>
                  </h2>
                  {outputs.length > 1 ? (
                    <div className="hidden items-center gap-2 lg:inline-flex">
                      {canShareOutputs ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void shareFilesOrFallback(outputs, titleLabel, () => {
                              void handleDownloadAllZip().catch((error) => setError(String(error)));
                            })
                          }
                        >
                          <ShareNetwork weight="bold" className="size-3.5" aria-hidden="true" />
                          <span>{lang === 'id' ? 'Bagikan' : 'Share'}</span>
                        </Button>
                      ) : null}
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          void handleDownloadAllZip().catch((error) => setError(String(error)))
                        }
                      >
                        <FileZip weight="duotone" className="size-4" aria-hidden="true" />
                        {lang === 'id' ? 'Unduh Semua (.ZIP)' : 'Download All (.ZIP)'}
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="divide-y divide-border-subtle">
                {outputs.map((item, idx) => {
                  const savings =
                    item.originalBytes && item.originalBytes > 0
                      ? Math.round((1 - item.blob.size / item.originalBytes) * 100)
                      : null;
                  return (
                    <m.div
                      key={item.url}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.26, delay: Math.min(idx * 0.045, 0.24), ease: EASE_OUT }}
                      className="space-y-3 py-4 first:pt-0 last:pb-0"
                    >
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p
                          title={item.name}
                          className="truncate font-mono text-xs font-semibold text-primary"
                        >
                          {item.name}
                        </p>
                        <p className="font-mono text-xs text-secondary">
                          {item.originalBytes ? `${formatBytes(item.originalBytes)} → ` : ''}
                          <span className="font-semibold text-primary">
                            {formatBytes(item.blob.size)}
                          </span>
                          {savings !== null ? (
                            savings > 0 ? (
                              <span className="font-semibold text-status-privacy">
                                {` (-${savings}%)`}
                              </span>
                            ) : savings < 0 ? (
                              ` (+${Math.abs(savings)}%)`
                            ) : (
                              ' (0%)'
                            )
                          ) : null}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {toolKind !== 'zip' && item.blob.type === 'application/pdf' ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={
                              lang === 'id' ? `Lihat ${item.name}` : `View ${item.name}`
                            }
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border-[1.5px] border-ink bg-surface px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                          >
                            <Eye weight="bold" className="size-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">
                              {lang === 'id' ? 'Lihat' : 'View'}
                            </span>
                          </a>
                        ) : null}
                        {outputs.length === 1 && canShareOutputs ? (
                          <span className="hidden lg:inline-flex">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                void shareFilesOrFallback([item], titleLabel, () =>
                                  triggerDownload(item.url, item.name),
                                )
                              }
                            >
                              <ShareNetwork weight="bold" className="size-3.5" aria-hidden="true" />
                              <span>{lang === 'id' ? 'Bagikan' : 'Share'}</span>
                            </Button>
                          </span>
                        ) : null}
                        <span className={outputs.length === 1 ? 'hidden lg:inline-flex' : 'inline-flex'}>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => triggerDownload(item.url, item.name)}
                          >
                            <DownloadSimple weight="bold" className="size-3.5" aria-hidden="true" />
                            {lang === 'id' ? 'Unduh' : 'Download'}
                          </Button>
                        </span>
                      </div>
                    </div>

                    {item.metTarget === false ? (
                      <AlertBanner tone="warn">
                        {lang === 'id'
                          ? 'Batas kualitas minimum tercapai; hasil di atas adalah ukuran terkecil yang masih layak.'
                          : 'Minimum quality floor reached; this is the smallest reasonable output.'}
                      </AlertBanner>
                    ) : null}

                    {item.validationIssues && item.validationIssues.length > 0 ? (
                      <AlertBanner tone="warn" title="Preset check">
                        {item.validationIssues.join(' ')}
                      </AlertBanner>
                    ) : null}

                    {item.beforeUrl && item.blob.type.startsWith('image/') ? (
                      <BeforeAfterSlider
                        beforeUrl={item.beforeUrl}
                        afterUrl={item.url}
                        beforeLabel={
                          item.originalBytes
                            ? `${lang === 'id' ? 'Sebelum' : 'Before'}: ${formatBytes(item.originalBytes)}`
                            : lang === 'id'
                              ? 'Sebelum'
                              : 'Before'
                        }
                        afterLabel={`${lang === 'id' ? 'Sesudah' : 'After'}: ${formatBytes(item.blob.size)}`}
                        hint={lang === 'id' ? 'Geser untuk bandingkan' : 'Drag to compare'}
                      />
                    ) : null}

                    {item.blob.type.startsWith('video/') ? (
                      <video
                        src={item.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-h-72 w-full rounded-lg border border-ink bg-black"
                      />
                    ) : null}

                    {item.blob.type.startsWith('audio/') ? (
                      <audio src={item.url} controls preload="metadata" className="w-full" />
                    ) : null}

                    {!item.beforeUrl && item.blob.type === 'image/gif' ? (
                      <img
                        src={item.url}
                        alt={item.name}
                        className="max-h-72 rounded-lg border border-ink object-contain"
                      />
                    ) : null}
                    </m.div>
                  );
                })}
                </div>
              </m.div>
            ) : null}
          </AnimatePresence>

          {isOrganizePdf && files.length > 0 ? (
            <PdfOrganizeBoard
              lang={lang}
              file={files[0]!.file}
              pages={thumbnails}
              initialPages={initialThumbnails}
              loading={loadingThumbs}
              busy={busy}
              progressLabel={progressLabel}
              onChange={setThumbnails}
              onReplaceFile={(picked) => {
                void handleReplaceOrganizeFile(picked);
              }}
              onClear={() => {
                clearFiles();
                replaceOutputs([]);
              }}
              onRun={() => void handleRun()}
            />
          ) : isTextTool ? (
            <div className="rounded-2xl border-[1.5px] border-ink bg-surface">
              <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {toolKind === 'md-to-pdf' ? (
                  <div className="inline-flex rounded-xl border-[1.5px] border-ink bg-subtle/60 p-1">
                    {(['markdown', 'html'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={mdInputMode === mode}
                        onClick={() => setMdInputMode(mode)}
                        className={`min-h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                          mdInputMode === mode
                            ? 'bg-cta text-cta-text'
                            : 'text-primary hover:bg-surface'
                        }`}
                      >
                        {mode === 'markdown' ? 'Markdown' : 'HTML'}
                      </button>
                    ))}
                  </div>
                ) : toolKind === 'structured-data' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <CustomSelect<StructuredDataFormat>
                      compact
                      ariaLabel={lang === 'id' ? 'Format sumber' : 'Source format'}
                      value={structuredFrom}
                      onChange={setStructuredFrom}
                      className="w-28"
                      options={[
                        { value: 'json', label: 'JSON' },
                        { value: 'yaml', label: 'YAML' },
                        { value: 'xml', label: 'XML' },
                      ]}
                    />
                    <ArrowRight weight="bold" className="size-3.5 text-secondary" aria-hidden="true" />
                    <CustomSelect<StructuredDataFormat>
                      compact
                      ariaLabel={lang === 'id' ? 'Format target' : 'Target format'}
                      value={structuredTo}
                      onChange={setStructuredTo}
                      className="w-28"
                      options={[
                        { value: 'json', label: 'JSON' },
                        { value: 'yaml', label: 'YAML' },
                        { value: 'xml', label: 'XML' },
                      ]}
                    />
                  </div>
                ) : (
                  <span className="text-sm font-bold text-primary">
                    {toolKind === 'json-csv'
                      ? dataDirection === 'forward'
                        ? 'JSON → CSV'
                        : 'CSV → JSON'
                      : dataDirection === 'forward'
                        ? 'SRT → VTT'
                        : 'VTT → SRT'}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  {toolKind === 'structured-data' || toolKind === 'md-to-pdf' ? (
                    <label className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-ink bg-subtle px-2.5 py-1 text-xs font-semibold text-primary hover:bg-highlight hover:text-[#111111]">
                      {lang === 'id' ? 'Muat File' : 'Load File'}
                      <input
                        type="file"
                        accept={
                          toolKind === 'md-to-pdf'
                            ? '.md,.markdown,.html,.htm,.txt,text/markdown,text/html,text/plain'
                            : '.json,.yaml,.yml,.xml,application/json,application/yaml,application/xml,text/xml'
                        }
                        className="sr-only"
                        onChange={(e) => {
                          const picked = e.target.files ? Array.from(e.target.files) : [];
                          if (picked.length > 0) void handleFilesSelected(picked);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  ) : null}
                  {toolKind !== 'md-to-pdf' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (toolKind === 'structured-data') {
                          setStructuredFrom(structuredTo);
                          setStructuredTo(structuredFrom);
                        } else {
                          setDataDirection((d) => (d === 'forward' ? 'reverse' : 'forward'));
                        }
                      }}
                    >
                      {lang === 'id' ? 'Balik Arah' : 'Swap Direction'}
                    </Button>
                  ) : null}
                </div>
              </div>
              <textarea
                aria-label={lang === 'id' ? 'Teks masukan' : 'Input text'}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                rows={8}
                placeholder={
                  toolKind === 'md-to-pdf'
                    ? mdInputMode === 'html'
                      ? '<h1>Judul Dokumen</h1>\n<p>Isi paragraf Anda di sini.</p>'
                      : '# Judul Dokumen\n\nParagraf dengan **teks tebal**.\n\n- Poin pertama\n- Poin kedua'
                    : toolKind === 'json-csv'
                    ? '[{"name":"Alice","role":"Dev"}]'
                    : toolKind === 'structured-data'
                      ? structuredFrom === 'yaml'
                        ? 'name: Convertkan\nlocal: true\nformats:\n  - json\n  - yaml'
                        : structuredFrom === 'xml'
                          ? '<?xml version="1.0"?>\n<root><name>Convertkan</name></root>'
                          : '{"name":"Convertkan","local":true}'
                      : '1\n00:00:01,000 --> 00:00:03,000\nHello world'
                }
                className="w-full rounded-lg border border-ink bg-canvas p-3 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-focus sm:text-xs"
              />
              <AnimatePresence initial={false}>
                {textOutput ? (
                  <m.div
                    key="text-output"
                    initial={{ opacity: 0, y: 10, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.26, ease: EASE_OUT }}
                    className="space-y-2"
                  >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-secondary">Output</span>
                    <div className="flex items-center gap-2">
                      {toolKind === 'structured-data' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void navigator.clipboard?.writeText(textOutput).then(() => {
                              setCopiedStructured(true);
                              setTimeout(() => setCopiedStructured(false), 1500);
                            }).catch(() => {});
                          }}
                        >
                          <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                          {copiedStructured ? (lang === 'id' ? 'Disalin!' : 'Copied!') : lang === 'id' ? 'Salin' : 'Copy'}
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const ext =
                            toolKind === 'structured-data'
                              ? structuredTo
                              : toolKind === 'json-csv'
                                ? dataDirection === 'forward'
                                  ? 'csv'
                                  : 'json'
                                : dataDirection === 'forward'
                                  ? 'vtt'
                                  : 'srt';
                          const blob = new Blob([textOutput], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          triggerDownload(url, `converted.${ext}`);
                          setTimeout(() => URL.revokeObjectURL(url), 30000);
                        }}
                      >
                        <DownloadSimple weight="bold" className="size-3.5" aria-hidden="true" />
                        Download
                      </Button>
                    </div>
                  </div>
                  <pre className="max-h-64 overflow-auto rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs text-primary">
                    {textOutput}
                  </pre>
                  </m.div>
                ) : null}
              </AnimatePresence>
              </div>
            </div>
          ) : (
            <m.div
              layout="position"
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="rounded-2xl border-[1.5px] border-ink bg-surface"
            >
              <div className="p-4 sm:p-5">
                <Dropzone
                  variant={files.length > 0 ? 'compact' : 'embedded'}
                  compactTitle={
                    lang === 'id'
                      ? 'Tambah file lagi atau jatuhkan di sini'
                      : 'Add more files or drop here'
                  }
                  compactMobileTitle={lang === 'id' ? 'Tambah file lagi' : 'Add more files'}
                  title={t('dropzone.title')}
                  dragTitle={t('dropzone.dragTitle')}
                  selectFilesLabel={t('dropzone.selectFiles')}
                  selectFolderLabel={t('dropzone.selectFolder')}
                  pasteHint={t('dropzone.pasteHint')}
                  accept={dropzoneAccept}
                  formatsHint={dropzoneHint}
                  enableCamera={
                    toolKind === 'ocr' ||
                    toolKind === 'watermark-id' ||
                    toolKind === 'image-to-pdf'
                  }
                  cameraLabel={lang === 'id' ? 'Ambil Foto' : 'Take Photo'}
                  onFilesSelected={(selected) => {
                    void handleFilesSelected(selected);
                  }}
                />

                {files.length > 0 ? (
                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-primary">
                        {t('dropzone.queuedTitle')} ({files.length})
                      </span>
                      <Button variant="ghost" size="sm" onClick={clearFiles}>
                        {t('dropzone.clearQueue')}
                      </Button>
                    </div>
                    <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                      <AnimatePresence initial={false}>
                        {files.map((item, idx) => (
                          <m.li
                            key={item.id}
                            layout="position"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="flex items-center justify-between gap-2 py-2.5 text-xs"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <Badge tone="neutral">{item.detected.id.toUpperCase()}</Badge>
                              <span className="truncate font-medium text-primary">{item.file.name}</span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <span className="font-mono text-secondary">
                                {formatBytes(item.file.size)}
                              </span>
                              {(toolKind === 'pdf-merge' || toolKind === 'image-to-pdf') &&
                              files.length > 1 ? (
                                <>
                                  <button
                                    type="button"
                                    aria-label="Move up"
                                    onClick={() => moveFile(idx, -1)}
                                    disabled={idx === 0}
                                    className="inline-flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-subtle disabled:opacity-30 sm:size-8"
                                  >
                                    <ArrowUp weight="bold" className="size-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Move down"
                                    onClick={() => moveFile(idx, 1)}
                                    disabled={idx === files.length - 1}
                                    className="inline-flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-subtle disabled:opacity-30 sm:size-8"
                                  >
                                    <ArrowDown weight="bold" className="size-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              ) : null}
                              <button
                                type="button"
                                aria-label={`Remove ${item.file.name}`}
                                onClick={() => removeFile(item.id)}
                                className="inline-flex size-11 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-subtle hover:text-status-error sm:size-8"
                              >
                                <Trash weight="duotone" className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </m.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </div>
                ) : null}
              </div>
            </m.div>
          )}

          {isMediaTool && files[0] ? (
            <MediaInputPreview
              file={files[0].file}
              metadata={activeMediaMeta}
              loading={inspectingMedia}
              lang={lang}
            />
          ) : null}

          <AnimatePresence initial={false}>
            {toolKind === 'ocr' && ocrPreviewText ? (
              <m.div
                key="ocr-preview"
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
              >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-primary">
                    {lang === 'id' ? 'Hasil Teks OCR' : 'Extracted OCR Text'}
                  </span>
                  {ocrStats ? (
                    <>
                      <Badge tone="neutral">{ocrStats.pages} {lang === 'id' ? 'hal.' : 'pg'}</Badge>
                      <Badge tone="neutral">{ocrStats.words} {lang === 'id' ? 'kata' : 'words'}</Badge>
                      <Badge tone="privacy">{ocrStats.confidence}% conf</Badge>
                    </>
                  ) : null}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(ocrPreviewText).then(() => {
                      setCopiedOcr(true);
                      setTimeout(() => setCopiedOcr(false), 1500);
                    }).catch(() => {});
                  }}
                >
                  <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                  {copiedOcr ? (lang === 'id' ? 'Disalin!' : 'Copied!') : lang === 'id' ? 'Salin' : 'Copy'}
                </Button>
              </div>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs text-primary">
                {ocrPreviewText}
              </pre>
              </m.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {toolKind === 'docx' && docxPreviewText ? (
              <m.div
                key="docx-preview"
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
              >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-primary">
                    {lang === 'id' ? 'Pratinjau Dokumen' : 'Document Preview'}
                  </span>
                  {docxStats ? (
                    <>
                      <Badge tone="neutral">{docxStats.words} {lang === 'id' ? 'kata' : 'words'}</Badge>
                      <Badge tone="neutral">{docxStats.paragraphs} {lang === 'id' ? 'blok' : 'blocks'}</Badge>
                      {docxStats.tables > 0 ? (
                        <Badge tone="neutral">{docxStats.tables} {lang === 'id' ? 'tabel' : 'tables'}</Badge>
                      ) : null}
                    </>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {docxOutputFormat === 'html' ? (
                    <div className="inline-flex rounded-lg border border-ink bg-subtle p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        aria-pressed={docxHtmlView === 'rendered'}
                        onClick={() => setDocxHtmlView('rendered')}
                        className={`rounded-md px-2 py-1 ${docxHtmlView === 'rendered' ? 'bg-surface text-primary' : 'text-secondary'}`}
                      >
                        {lang === 'id' ? 'Tampilan' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        aria-pressed={docxHtmlView === 'source'}
                        onClick={() => setDocxHtmlView('source')}
                        className={`rounded-md px-2 py-1 ${docxHtmlView === 'source' ? 'bg-surface text-primary' : 'text-secondary'}`}
                      >
                        HTML
                      </button>
                    </div>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(docxPreviewText).then(() => {
                        setCopiedDocx(true);
                        setTimeout(() => setCopiedDocx(false), 1500);
                      }).catch(() => {});
                    }}
                  >
                    <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                    {copiedDocx ? (lang === 'id' ? 'Disalin!' : 'Copied!') : lang === 'id' ? 'Salin' : 'Copy'}
                  </Button>
                </div>
              </div>
              {docxOutputFormat === 'html' && docxHtmlView === 'rendered' ? (
                <iframe
                  sandbox=""
                  srcDoc={docxPreviewText}
                  title={lang === 'id' ? 'Pratinjau HTML terisolasi' : 'Sandboxed HTML preview'}
                  className="h-80 w-full rounded-lg border border-ink bg-white"
                />
              ) : (
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs text-primary">
                  {docxPreviewText}
                </pre>
              )}
              </m.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {(toolKind === 'pdf-to-txt' || toolKind === 'pdf-to-md' || toolKind === 'pdf-to-docx') &&
            extractedText ? (
              <m.div
                key="pdf-txt-preview"
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="space-y-2 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
              >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-primary">
                  {toolKind === 'pdf-to-md'
                    ? lang === 'id'
                      ? 'Pratinjau Markdown'
                      : 'Markdown Preview'
                    : toolKind === 'pdf-to-docx'
                      ? lang === 'id'
                        ? 'Pratinjau Teks Dokumen'
                        : 'Document Text Preview'
                      : lang === 'id'
                        ? 'Teks Hasil Ekstraksi'
                        : 'Extracted Text'}
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(extractedText).then(() => {
                      setCopiedText(true);
                      setTimeout(() => setCopiedText(false), 1500);
                    }).catch(() => {});
                  }}
                >
                  <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                  {copiedText ? (lang === 'id' ? 'Disalin!' : 'Copied!') : (lang === 'id' ? 'Salin' : 'Copy')}
                </Button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs whitespace-pre-wrap text-primary">
                {extractedText}
              </pre>
              </m.div>
            ) : null}
          </AnimatePresence>

        </div>

        {!isOrganizePdf ? (
        <aside ref={settingsPanelRef} className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-24 lg:col-span-5">
          <m.div
            layout="position"
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
            className="space-y-4 rounded-2xl border-[1.5px] border-ink bg-surface p-4 sm:p-5"
          >
            <h2 className="border-b border-border-subtle pb-3 font-display text-lg font-bold text-primary">
              {lang === 'id' ? 'Pengaturan' : 'Settings'}
            </h2>

            {toolKind === 'image' ? (
              <div className="space-y-4 text-sm">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Format Hasil' : 'Output Format'}
                  </span>
                  <div
                    role="group"
                    aria-label={lang === 'id' ? 'Format Hasil' : 'Output Format'}
                    className="grid grid-cols-4 gap-1.5 rounded-xl border-[1.5px] border-ink bg-subtle/60 p-1"
                  >
                    {(['jpg', 'webp', 'avif', 'png'] as RasterOutputFormat[]).map((fmt) => {
                      const active = imgFormat === fmt;
                      return (
                        <m.button
                          key={fmt}
                          type="button"
                          aria-pressed={active}
                          whileTap={{ scale: 0.97 }}
                          transition={{ duration: 0.12, ease: EASE_OUT }}
                          onClick={() => setImgFormat(fmt)}
                          className={`relative min-h-10 overflow-hidden rounded-lg font-mono text-xs font-bold uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus sm:min-h-9 ${
                            active
                              ? 'text-cta-text'
                              : 'text-primary hover:bg-surface/70'
                          }`}
                        >
                          {active ? (
                            <m.span
                              layoutId="tool-image-format-pill"
                              transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                              className="absolute inset-0 rounded-lg bg-cta"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span className="relative z-10">{fmt}</span>
                        </m.button>
                      );
                    })}
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <m.p
                      key={imgFormat}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -3 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      className="text-[11px] leading-snug text-secondary"
                    >
                      {imgFormat === 'jpg'
                        ? lang === 'id'
                          ? 'Cocok untuk pas foto & unggah portal. Info lokasi & kamera dihapus otomatis.'
                          : 'Best for photos and portals. Location & camera info removed automatically.'
                        : imgFormat === 'webp'
                          ? lang === 'id'
                            ? 'Ukuran ringan untuk web & chat. Info lokasi & kamera dihapus otomatis.'
                            : 'Lighter size for web & chat. Location & camera info removed automatically.'
                          : imgFormat === 'avif'
                            ? lang === 'id'
                              ? 'Format modern paling kecil, cocok untuk penyimpanan hemat.'
                              : 'Smallest modern format for compact storage.'
                            : lang === 'id'
                              ? 'Tanpa kompresi buram, menjaga transparansi & teks tajam.'
                              : 'Lossless output that preserves transparency and sharp text.'}
                    </m.p>
                  </AnimatePresence>
                </div>

                <CustomSelect
                  label="Preset"
                  value={selectedPresetId}
                  onChange={handleApplyPreset}
                  options={[
                    { value: '', label: lang === 'id' ? 'Manual (tanpa preset)' : 'Manual (no preset)' },
                    ...PRESETS.filter((p) => ['jpg', 'png', 'webp'].includes(p.outputFormat)).map(
                      (p) => ({
                        value: p.id,
                        label: p.label[lang],
                      }),
                    ),
                  ]}
                />

                <div className="space-y-3 border-t border-border-subtle pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-primary">
                      {lang === 'id' ? 'Target ukuran file (KB)' : 'Target file size (KB)'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useTargetSize}
                      aria-label={lang === 'id' ? 'Aktifkan target ukuran (KB)' : 'Compress to target size (KB)'}
                      onClick={() => setUseTargetSize((prev) => !prev)}
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        useTargetSize ? 'justify-end bg-cta' : 'justify-start bg-surface'
                      }`}
                    >
                      <m.span
                        layout
                        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                        className={`inline-block size-4 rounded-full ${
                          useTargetSize ? 'bg-cta-text' : 'bg-primary'
                        }`}
                      />
                    </button>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {useTargetSize ? (
                      <m.div
                        key="target-kb-mode"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="space-y-2.5"
                      >
                        <label className="block space-y-1">
                          <span className="sr-only">Target max (KB)</span>
                          <div className="relative">
                            <input
                              type="number"
                              min={10}
                              max={25000}
                              value={targetKb === 0 ? '' : targetKb}
                              onChange={(e) =>
                                setTargetKb(
                                  e.target.value === ''
                                    ? 0
                                    : Math.max(0, Number(e.target.value) || 0),
                                )
                              }
                              onBlur={() =>
                                setTargetKb((prev) => Math.max(10, Math.min(25000, prev || 200)))
                              }
                              className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas py-2 pr-12 pl-3.5 font-mono text-base font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                            />
                            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-xs font-semibold text-secondary">
                              KB
                            </span>
                          </div>
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { kb: 100, label: '100 KB' },
                            { kb: 200, label: '200 KB' },
                            { kb: 500, label: '500 KB' },
                            { kb: 1024, label: '1 MB' },
                          ].map((presetKb) => (
                            <m.button
                              key={presetKb.kb}
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              transition={{ duration: 0.12, ease: EASE_OUT }}
                              onClick={() => setTargetKb(presetKb.kb)}
                              className={`inline-flex min-h-10 items-center rounded-full border px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors sm:min-h-8 sm:px-2.5 sm:py-1 ${
                                targetKb === presetKb.kb
                                  ? 'border-ink bg-cta text-cta-text'
                                  : 'border-border-subtle bg-surface text-primary hover:border-ink'
                              }`}
                            >
                              {presetKb.label}
                            </m.button>
                          ))}
                        </div>
                      </m.div>
                    ) : (
                      <m.label
                        key="quality-slider-mode"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="block space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-secondary">
                            {lang === 'id' ? 'Kualitas gambar' : 'Image quality'}
                          </span>
                          <span className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs font-bold text-primary">
                            {manualQuality}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={manualQuality}
                          onChange={(e) => setManualQuality(Number(e.target.value))}
                          className="w-full"
                        />
                        <div className="flex justify-between font-mono text-[10px] text-secondary">
                          <span>{lang === 'id' ? 'Hemat' : 'Smaller'}</span>
                          <span>{lang === 'id' ? 'Seimbang' : 'Balanced'}</span>
                          <span>{lang === 'id' ? 'Tajam' : 'Sharp'}</span>
                        </div>
                      </m.label>
                    )}
                  </AnimatePresence>
                </div>

                <div className="border-t border-border-subtle pt-3">
                  <button
                    type="button"
                    aria-expanded={imageAdvancedOpen}
                    onClick={() => setImageAdvancedOpen((prev) => !prev)}
                    className="flex min-h-9 w-full items-center justify-between rounded-lg px-1 text-xs font-semibold text-secondary transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <span>{lang === 'id' ? 'Opsi lanjutan' : 'Advanced options'}</span>
                    <CaretDown
                      weight="bold"
                      className={`size-3.5 transition-transform duration-200 ease-out ${
                        imageAdvancedOpen ? 'rotate-180 text-primary' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    aria-hidden={!imageAdvancedOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      imageAdvancedOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div
                      className={`min-h-0 transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        imageAdvancedOpen
                          ? 'visible translate-y-0 overflow-visible pt-3'
                          : 'invisible -translate-y-1.5 overflow-hidden pointer-events-none'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                          <label className="block space-y-1.5">
                            <span className="text-xs font-semibold text-secondary">
                              {lang === 'id' ? 'Lebar maks (px)' : 'Max width (px)'}
                            </span>
                            <input
                              type="number"
                              placeholder={lang === 'id' ? 'Otomatis' : 'Auto'}
                              value={maxWidth}
                              onChange={(e) => setMaxWidth(e.target.value)}
                              className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3 py-2 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                            />
                          </label>
                          <CustomSelect
                            label={lang === 'id' ? 'Rasio potong' : 'Crop ratio'}
                            value={aspectRatio}
                            onChange={setAspectRatio}
                            options={[
                              { value: '', label: lang === 'id' ? 'Asli' : 'Original' },
                              { value: '1:1', label: '1:1' },
                              { value: '3:4', label: '3:4' },
                              { value: '4:5', label: '4:5' },
                              { value: '16:9', label: '16:9' },
                              { value: '35:45', label: '35:45' },
                            ]}
                          />
                        </div>

                        <CustomSelect<ImageCodecMode>
                          label={lang === 'id' ? 'Mesin kompresi' : 'Compression engine'}
                          value={imgCodec}
                          onChange={setImgCodec}
                          options={[
                            {
                              value: 'pro',
                              label: lang === 'id' ? 'Optimal (disarankan)' : 'Optimal (recommended)',
                              description:
                                lang === 'id'
                                  ? 'Ukuran paling kecil dengan detail tetap tajam.'
                                  : 'Smallest file size with sharp details.',
                            },
                            {
                              value: 'fast',
                              label: lang === 'id' ? 'Cepat (bawaan browser)' : 'Fast (browser native)',
                              description:
                                lang === 'id'
                                  ? 'Lebih cepat untuk jumlah foto sangat banyak.'
                                  : 'Faster for very large batches.',
                            },
                          ]}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {toolKind === 'pdf-split' ? (
              <div className="space-y-3 text-sm">
                <CustomSelect<'range' | 'each'>
                  label="Mode"
                  value={splitMode}
                  onChange={setSplitMode}
                  options={[
                    {
                      value: 'range',
                      label: lang === 'id' ? 'Ambil rentang halaman' : 'Extract page range',
                    },
                    {
                      value: 'each',
                      label: lang === 'id' ? 'Pecah tiap halaman (1 PDF/hal)' : 'Split every page',
                    },
                  ]}
                />
                {splitMode === 'range' ? (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-secondary">
                      {lang === 'id' ? 'Halaman (mis. 1-3, 5)' : 'Pages (e.g. 1-3, 5)'}
                    </span>
                    <input
                      type="text"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            {toolKind === 'pdf-rotate' ? (
              <CustomSelect
                label={lang === 'id' ? 'Sudut putar' : 'Angle'}
                value={String(rotateAngle)}
                onChange={(val) => setRotateAngle(Number(val) as 90 | 180 | 270)}
                options={[
                  { value: '90', label: lang === 'id' ? '90° Searah jarum jam' : '90° Clockwise' },
                  { value: '180', label: '180°' },
                  { value: '270', label: lang === 'id' ? '270° (90° Berlawanan arah)' : '270° (90° Counter-clockwise)' },
                ]}
              />
            ) : null}

            {toolKind === 'ocr' ? (
              <OcrControls
                lang={lang}
                language={ocrLanguage}
                onLanguageChange={setOcrLanguage}
                outputFormat={ocrOutputFormat}
                onOutputFormatChange={setOcrOutputFormat}
                modelCached={ocrModelCached}
              />
            ) : null}

            {toolKind === 'docx' ? (
              <div className="space-y-3 text-sm">
                <CustomSelect<DocxOutputFormat>
                  label={lang === 'id' ? 'Format output' : 'Output format'}
                  value={docxOutputFormat}
                  onChange={setDocxOutputFormat}
                  options={[
                    { value: 'md', label: 'Markdown', badge: '.md' },
                    { value: 'html', label: 'HTML', badge: '.html' },
                    { value: 'txt', label: lang === 'id' ? 'Teks polos' : 'Plain Text', badge: '.txt' },
                  ]}
                />
                <p className="text-[11px] leading-relaxed text-secondary">
                  {lang === 'id'
                    ? 'Mempertahankan judul, teks tebal/miring, daftar, tautan aman, dan tabel. Pratinjau HTML dibuka dalam area aman terisolasi.'
                    : 'Preserves headings, bold/italic text, lists, safe links, and tables. HTML previews open in an isolated safe frame.'}
                </p>
              </div>
            ) : null}

            {toolKind === 'spreadsheet' ? (
              <SpreadsheetControls
                lang={lang}
                outputFormat={sheetOutputFormat}
                onOutputFormatChange={setSheetOutputFormat}
                sheetIndex={sheetIndex}
                onSheetIndexChange={setSheetIndex}
                inspect={sheetInspect}
                inspecting={inspectingSheet}
              />
            ) : null}

            {toolKind === 'pdf-watermark' || toolKind === 'watermark-id' ? (
              <WatermarkControls
                lang={lang}
                mode={toolKind === 'watermark-id' ? 'id' : 'pdf'}
                state={watermarkState}
                onChange={setWatermarkState}
              />
            ) : null}

            {toolKind === 'pdf-page-numbers' ? (
              <div className="space-y-3 text-sm">
                <CustomSelect<PageNumberOptions['position']>
                  label={lang === 'id' ? 'Posisi' : 'Position'}
                  value={pageNumberPos}
                  onChange={setPageNumberPos}
                  options={[
                    { value: 'bottom-center', label: lang === 'id' ? 'Bawah tengah' : 'Bottom center' },
                    { value: 'bottom-right', label: lang === 'id' ? 'Bawah kanan' : 'Bottom right' },
                    { value: 'bottom-left', label: lang === 'id' ? 'Bawah kiri' : 'Bottom left' },
                    { value: 'top-right', label: lang === 'id' ? 'Atas kanan' : 'Top right' },
                  ]}
                />
                <CustomSelect<PageNumberOptions['format']>
                  label="Format"
                  value={pageNumberFormat}
                  onChange={setPageNumberFormat}
                  options={[
                    { value: 'n-of-total', label: '1 / N' },
                    { value: 'n', label: '1, 2, 3…' },
                  ]}
                />
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Mulai dari nomor' : 'Start number'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={pageNumberStart === 0 ? '' : pageNumberStart}
                    onChange={(e) =>
                      setPageNumberStart(
                        e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    onBlur={() => setPageNumberStart((prev) => Math.max(1, prev || 1))}
                    className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 font-mono text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  />
                </label>
              </div>
            ) : null}

            {(toolKind === 'pdf-protect' || toolKind === 'pdf-unlock') ? (
              <div className="space-y-3 text-sm">
                <p className="text-xs leading-relaxed text-secondary">
                  {lang === 'id'
                    ? 'Kata sandi diproses langsung di perangkat Anda dan tidak pernah dikirim ke server.'
                    : 'Passwords are processed strictly on your device and never sent to any server.'}
                </p>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Kata sandi' : 'Password'}
                  </span>
                  <div className="flex gap-2">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={toolKind === 'pdf-protect' ? 'new-password' : 'off'}
                      value={pdfPassword}
                      onChange={(e) => setPdfPassword(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                    />
                    <button
                      type="button"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowPassword((s) => !s)}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary hover:bg-subtle"
                    >
                      {showPassword ? (
                        <EyeSlash weight="duotone" className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye weight="duotone" className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>
                {toolKind === 'pdf-protect' ? (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-secondary">
                      {lang === 'id' ? 'Ulangi kata sandi' : 'Confirm Password'}
                    </span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={pdfPasswordConfirm}
                      onChange={(e) => setPdfPasswordConfirm(e.target.value)}
                      className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            {toolKind === 'pdf-compress' ? (
              <div className="space-y-3 text-sm">
                <CustomSelect<'vector' | 'balanced' | 'strong'>
                  label="Mode"
                  value={pdfCompressMode}
                  onChange={setPdfCompressMode}
                  options={[
                    {
                      value: 'vector',
                      label: lang === 'id' ? 'Teks Tajam (disarankan)' : 'Crisp Text (recommended)',
                      description:
                        lang === 'id'
                          ? 'Menjaga teks tetap tajam untuk dokumen & formulir.'
                          : 'Keeps text sharp for documents and forms.',
                    },
                    {
                      value: 'balanced',
                      label: lang === 'id' ? 'Cepat & Ringan' : 'Fast & Lightweight',
                      description:
                        lang === 'id'
                          ? 'Proses instan untuk pengurangan ukuran ringan.'
                          : 'Instant pass for light size reduction.',
                    },
                    {
                      value: 'strong',
                      label: lang === 'id' ? 'Kompres Kuat (target KB ketat)' : 'Strong (strict KB target)',
                      description:
                        lang === 'id'
                          ? 'Cocok saat portal meminta batas ukuran sangat kecil.'
                          : 'Best when portals enforce very strict size caps.',
                    },
                  ]}
                />
                {pdfCompressMode === 'vector' ? (
                  <p className="text-xs leading-relaxed text-secondary">
                    {lang === 'id'
                      ? 'Komponen kompresi teks tajam hanya diunduh sekali saat dipakai lalu disimpan untuk offline.'
                      : 'The crisp-text engine downloads once on demand and is cached for offline use.'}
                  </p>
                ) : null}
                <div className="space-y-3 border-t border-border-subtle pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-primary">
                      {lang === 'id' ? 'Target ukuran file (KB)' : 'Target file size (KB)'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useTargetSize}
                      aria-label={
                        lang === 'id'
                          ? 'Aktifkan target ukuran (KB)'
                          : 'Enable target size (KB)'
                      }
                      onClick={() => setUseTargetSize((prev) => !prev)}
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        useTargetSize ? 'justify-end bg-cta' : 'justify-start bg-surface'
                      }`}
                    >
                      <m.span
                        layout
                        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                        className={`inline-block size-4 rounded-full ${
                          useTargetSize ? 'bg-cta-text' : 'bg-primary'
                        }`}
                      />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {useTargetSize ? (
                      <m.div
                        key="pdf-target-kb-mode"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="space-y-2.5"
                      >
                        <label className="block space-y-1">
                          <span className="sr-only">Target max (KB)</span>
                          <div className="relative">
                            <input
                              type="number"
                              min={50}
                              max={50000}
                              value={targetKb === 0 ? '' : targetKb}
                              onChange={(e) =>
                                setTargetKb(
                                  e.target.value === ''
                                    ? 0
                                    : Math.max(0, Number(e.target.value) || 0),
                                )
                              }
                              onBlur={() =>
                                setTargetKb((prev) => Math.max(50, Math.min(50000, prev || 200)))
                              }
                              className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas py-2 pr-12 pl-3.5 font-mono text-base font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
                            />
                            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-xs font-semibold text-secondary">
                              KB
                            </span>
                          </div>
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { kb: 200, label: '200 KB' },
                            { kb: 500, label: '500 KB' },
                            { kb: 1024, label: '1 MB' },
                            { kb: 2048, label: '2 MB' },
                          ].map((presetKb) => (
                            <m.button
                              key={presetKb.kb}
                              type="button"
                              whileTap={{ scale: 0.96 }}
                              transition={{ duration: 0.12, ease: EASE_OUT }}
                              onClick={() => setTargetKb(presetKb.kb)}
                              className={`inline-flex min-h-10 items-center rounded-full border px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors sm:min-h-8 sm:px-2.5 sm:py-1 ${
                                targetKb === presetKb.kb
                                  ? 'border-ink bg-cta text-cta-text'
                                  : 'border-border-subtle bg-surface text-primary hover:border-ink'
                              }`}
                            >
                              {presetKb.label}
                            </m.button>
                          ))}
                        </div>
                      </m.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>
            ) : null}

            {toolKind === 'pdf-sign' ? (
              <PdfSignControls
                lang={lang}
                state={pdfSignState}
                onChange={setPdfSignState}
                previewFile={files[0]?.file}
              />
            ) : null}

            {toolKind === 'pdf-clean-metadata' ? (
              <p className="rounded-xl border border-border-subtle bg-subtle/50 p-3 text-xs leading-relaxed text-secondary">
                {lang === 'id'
                  ? 'Menghapus judul, penulis, subjek, kata kunci, informasi pembuat/producer, tanggal pembuatan & modifikasi, serta stream XMP metadata langsung di perangkat Anda tanpa mengubah isi halaman.'
                  : 'Strips title, author, subject, keywords, creator/producer, creation & modification dates, and embedded XMP metadata streams locally without altering page content.'}
              </p>
            ) : null}

            {toolKind === 'auto-convert' ? (
              <div className="space-y-3 text-sm">
                {autoRoutes.length > 0 && selectedAutoRoute ? (
                  <>
                    <CustomSelect<FormatId>
                      label={lang === 'id' ? 'Format tujuan' : 'Target format'}
                      value={selectedAutoRoute.to}
                      onChange={(val) => setAutoTargetFormat(val)}
                      options={autoRoutes.map((item) => ({
                        value: item.to,
                        label: item.to.toUpperCase(),
                        badge:
                          item.route.steps.length > 1
                            ? lang === 'id'
                              ? `${item.route.steps.length} tahap`
                              : `${item.route.steps.length} steps`
                            : lang === 'id'
                              ? 'Langsung'
                              : 'Direct',
                      }))}
                    />
                    <div className="space-y-1.5 rounded-xl border border-border-subtle bg-subtle/50 p-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wide text-secondary">
                        {lang === 'id' ? 'Rute konversi otomatis' : 'Automatic conversion route'}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-primary">
                        <span>{files[0]!.detected.id.toUpperCase()}</span>
                        {selectedAutoRoute.route.steps.map((step, idx) => (
                          <span key={`${step.converterId}-${idx}`} className="inline-flex items-center gap-1.5">
                            <ArrowRight weight="bold" className="size-3 text-secondary" aria-hidden="true" />
                            <span>{step.to.toUpperCase()}</span>
                          </span>
                        ))}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-xs leading-relaxed text-secondary">
                    {files.length === 0
                      ? lang === 'id'
                        ? 'Pilih file apa saja untuk melihat semua format tujuan dan rute otomatis (A→B→C) yang tersedia.'
                        : 'Add any supported file to inspect all reachable output formats and automatic A→B→C routes.'
                      : lang === 'id'
                        ? 'Format file ini belum memiliki rute konversi otomatis.'
                        : 'No automatic conversion route is available for this detected format.'}
                  </p>
                )}
              </div>
            ) : null}

            {toolKind === 'image-edit' ? (
              <ImageEditControls
                lang={lang}
                state={imageEditState}
                onChange={setImageEditState}
                previewFile={files[0]?.file}
              />
            ) : null}

            {toolKind === 'md-to-pdf' || toolKind === 'docx-to-pdf' ? (
              <div className="space-y-3 text-sm">
                <CustomSelect<PdfPageSizePreset>
                  label={lang === 'id' ? 'Ukuran kertas' : 'Page size'}
                  value={pdfPageSize}
                  onChange={setPdfPageSize}
                  options={[
                    { value: 'a4', label: 'A4', badge: '210×297 mm' },
                    { value: 'letter', label: 'Letter', badge: '8.5×11 in' },
                  ]}
                />
                {toolKind === 'docx-to-pdf' ? (
                  <p className="text-xs leading-relaxed text-secondary">
                    {lang === 'id'
                      ? 'Beta: cocok untuk dokumen Word teks, judul, daftar, dan tabel standar. Tata letak kompleks atau gambar tersemat dapat sedikit bergeser karena diproses 100% lokal tanpa server.'
                      : 'Beta: best for standard text, headings, lists, and tables. Complex layouts or embedded graphics may shift slightly because processing runs locally without a server.'}
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-secondary">
                    {lang === 'id'
                      ? 'Mendukung judul, daftar, cetak tebal/miring, blok kode, dan tabel sederhana.'
                      : 'Supports headings, lists, bold/italic text, code blocks, and simple tables.'}
                  </p>
                )}
              </div>
            ) : null}

            {toolKind === 'pdf-to-docx' ? (
              <p className="rounded-xl border border-border-subtle bg-subtle/50 p-3 text-xs leading-relaxed text-secondary">
                {lang === 'id'
                  ? 'Beta: mengekstrak teks dan struktur judul dari PDF menjadi file .docx yang bisa diedit. Tidak disarankan untuk PDF hasil scan (gunakan OCR dulu) atau tata letak grafis rumit.'
                  : 'Beta: extracts text and heading structure from PDF into an editable .docx file. Not recommended for scanned PDFs (use OCR first) or complex graphic layouts.'}
              </p>
            ) : null}

            {toolKind === 'pdf-to-md' ? (
              <p className="text-xs leading-relaxed text-secondary">
                {lang === 'id'
                  ? 'Mendeteksi judul dan paragraf otomatis dari PDF berbasis teks lalu menyimpannya sebagai Markdown (.md).'
                  : 'Automatically detects headings and paragraphs from text-based PDFs and exports clean Markdown (.md).'}
              </p>
            ) : null}

            {toolKind === 'image-to-gif' ? (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                  <CustomSelect
                    label={lang === 'id' ? 'Kecepatan (FPS)' : 'Speed (FPS)'}
                    value={String(imgGifFps)}
                    onChange={(val) => setImgGifFps(Number(val))}
                    options={[
                      { value: '2', label: '2 fps' },
                      { value: '4', label: '4 fps' },
                      { value: '8', label: '8 fps' },
                      { value: '12', label: '12 fps' },
                    ]}
                  />
                  <CustomSelect
                    label={lang === 'id' ? 'Lebar maks' : 'Max width'}
                    value={String(imgGifMaxWidth)}
                    onChange={(val) => setImgGifMaxWidth(Number(val))}
                    options={[
                      { value: '320', label: '320px' },
                      { value: '480', label: '480px' },
                      { value: '640', label: '640px' },
                    ]}
                  />
                </div>
                <label className="flex items-center gap-2.5 text-xs font-semibold text-primary">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-ink accent-cta"
                    checked={imgGifLoop}
                    onChange={(e) => setImgGifLoop(e.target.checked)}
                  />
                  {lang === 'id' ? 'Ulang terus menerus (loop)' : 'Loop continuously'}
                </label>
              </div>
            ) : null}

            {toolKind === 'pdf-to-image' ? (
              <CustomSelect<Exclude<RasterOutputFormat, 'avif'>>
                label={lang === 'id' ? 'Format gambar' : 'Image format'}
                value={pdfImageFormat}
                onChange={setPdfImageFormat}
                options={[
                  { value: 'jpg', label: 'JPG' },
                  { value: 'png', label: 'PNG' },
                  { value: 'webp', label: 'WebP' },
                ]}
              />
            ) : null}

            {isMediaToolKind(toolKind) ? (
              <MediaSettingsPanel
                toolKind={toolKind}
                settings={mediaSettings}
                onChange={(patch) => {
                  setForceFfmpegFallback(false);
                  setMediaSettings((prev) => ({ ...prev, ...patch }));
                }}
                selectedPresetId={selectedPresetId}
                onPresetChange={handleApplyPreset}
                needsFfmpeg={needsFfmpeg}
                ffmpegCached={ffmpegCached}
                duration={activeMediaMeta?.duration}
                lang={lang}
              />
            ) : null}

            {activePresetFromRoute ? (
              <p className="rounded-lg border border-border-subtle bg-subtle p-3 text-xs text-secondary">
                {activePresetFromRoute.description[lang]}{' '}
                <a href={activePresetFromRoute.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                  {lang === 'id' ? 'Periksa ketentuan terbaru' : 'Check current requirements'}
                </a>
              </p>
            ) : null}

            <AnimatePresence initial={false}>
              {busy && isTextTool ? (
                <m.div
                  key="inline-progress"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  className="space-y-2.5"
                >
                  <ProgressBar value={progress} label={progressLabel} />
                </m.div>
              ) : null}
            </AnimatePresence>

            <div className="hidden lg:block">
              <Button
                variant={outputs.length > 0 && !busy ? 'secondary' : 'primary'}
                size="lg"
                className="w-full"
                disabled={busy || preparing > 0 || scanning || (!isTextTool && files.length === 0)}
                onClick={() => void handleRun()}
              >
                {busy ? (
                  <>
                    <CircleNotch weight="bold" className="size-4 animate-spin" aria-hidden="true" />
                    <span>{lang === 'id' ? 'Memproses…' : 'Processing…'}</span>
                  </>
                ) : (
                  <>
                    <Play weight="fill" className="size-4" aria-hidden="true" />
                    <span>
                      {needsFfmpeg && !ffmpegCached
                        ? lang === 'id'
                          ? 'Unduh ffmpeg.wasm (~7 MB) & Proses'
                          : 'Download ffmpeg.wasm (~7 MB) & Process'
                        : lang === 'id'
                          ? 'Proses Sekarang (Lokal)'
                          : 'Process Locally'}
                    </span>
                  </>
                )}
              </Button>
            </div>
          </m.div>
        </aside>
        ) : null}
      </div>

      <AnimatePresence initial={false}>
        {(outputs.length > 0 ||
          Boolean(textOutput) ||
          Boolean(extractedText) ||
          Boolean(docxPreviewText) ||
          Boolean(ocrPreviewText)) &&
        (APP_ENV.donateSaweriaUrl || APP_ENV.donateYappUrl) ? (
          <m.aside
            key="post-task-support"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.26, delay: 0.12, ease: EASE_OUT }}
            className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-subtle/60 px-4 py-3 text-xs text-secondary"
            aria-label={lang === 'id' ? 'Dukung pengembangan Convertkan' : 'Support Convertkan'}
          >
          <span className="inline-flex items-center gap-1.5">
            <Heart weight="duotone" className="size-4 shrink-0 text-primary" aria-hidden="true" />
            {lang === 'id'
              ? 'Gratis tanpa iklan atau batas harian. Jika bermanfaat, Anda bisa traktir lewat:'
              : 'Free with no ads or daily limits. If this saved you time, optional support helps:'}
          </span>
          <div className="flex flex-wrap items-center gap-3 font-semibold text-primary">
            {APP_ENV.donateSaweriaUrl ? (
              <a
                href={APP_ENV.donateSaweriaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-ink underline-offset-2 hover:opacity-80"
              >
                Saweria
              </a>
            ) : null}
            {APP_ENV.donateYappUrl ? (
              <a
                href={APP_ENV.donateYappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-ink underline-offset-2 hover:opacity-80"
              >
                Yapp
              </a>
            ) : null}
          </div>
          </m.aside>
        ) : null}
      </AnimatePresence>

      <section className="mt-14 border-t border-border-subtle pt-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-6">
            <h2 className="font-display text-lg font-bold text-primary">
              {t('workspace.seoHeading')}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-secondary">
              {t('workspace.seoBody')}
            </p>
            <Link
              to={`/${lang}/privacy`}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline decoration-ink underline-offset-4 hover:opacity-80"
            >
              {lang === 'id' ? 'Pelajari jaminan privasi' : 'Read privacy guarantee'}
              <ArrowRight weight="bold" className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {relatedTools.length > 0 ? (
            <div className="min-w-0 lg:col-span-6">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wide text-secondary">
                {lang === 'id' ? 'Alat terkait' : 'Related tools'}
              </h2>
              <ul className="mt-2 divide-y divide-border-subtle border-y border-border-subtle">
                {relatedTools.map((rel) => (
                  <li key={rel.id}>
                    <Link
                      to={`/${lang}${rel.path}`}
                      className="group flex min-h-12 items-center justify-between gap-3 px-1 py-2.5 transition-colors hover:bg-subtle/60"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex size-7 shrink-0 items-center justify-center rounded-md border border-border-subtle text-primary ${TOOL_CATEGORY_TINT[rel.category]}`}
                        >
                          <ToolIcon icon={rel.icon} className="size-3.5" />
                        </span>
                        <span className="truncate text-sm font-semibold text-primary">
                          {rel.label[lang]}
                        </span>
                      </span>
                      <ArrowRight
                        weight="bold"
                        className="size-3.5 shrink-0 text-secondary transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </div>

        {showMobileActionBar ? (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t-[1.5px] border-ink bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden">
            <div className="mx-auto flex max-w-[1120px] items-center gap-2.5">
              {busy ? (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    className="min-h-11 flex-1"
                    disabled
                  >
                    <CircleNotch weight="bold" className="size-4 animate-spin" aria-hidden="true" />
                    <span>
                      {lang === 'id' ? 'Memproses…' : 'Processing…'} (
                      {Math.max(0, Math.min(100, Math.round(progress)))}%)
                    </span>
                  </Button>
                  <Button
                    variant="destructive"
                    size="md"
                    className="min-h-11 shrink-0"
                    onClick={() => abortRef.current?.abort()}
                  >
                    {lang === 'id' ? 'Batal' : 'Cancel'}
                  </Button>
                </>
              ) : isTextTool && textOutput ? (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    className="size-11 shrink-0 p-0"
                    aria-label={lang === 'id' ? 'Proses Sekarang (Lokal)' : 'Process Locally'}
                    title={lang === 'id' ? 'Proses ulang' : 'Process again'}
                    disabled={preparing > 0 || scanning || textInput.trim().length === 0}
                    onClick={() => void handleRun()}
                  >
                    <ArrowClockwise weight="bold" className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    className="min-h-11 flex-1"
                    onClick={() => {
                      void navigator.clipboard?.writeText(textOutput).then(() => {
                        setCopiedStructured(true);
                        setTimeout(() => setCopiedStructured(false), 1500);
                      }).catch(() => {});
                    }}
                  >
                    <Copy weight="duotone" className="size-4" aria-hidden="true" />
                    <span>
                      {copiedStructured
                        ? lang === 'id'
                          ? 'Disalin!'
                          : 'Copied!'
                        : lang === 'id'
                          ? 'Salin Hasil'
                          : 'Copy Result'}
                    </span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    className="min-h-11 shrink-0"
                    onClick={() => {
                      const ext =
                        toolKind === 'structured-data'
                          ? structuredTo
                          : toolKind === 'json-csv'
                            ? dataDirection === 'forward'
                              ? 'csv'
                              : 'json'
                            : dataDirection === 'forward'
                              ? 'vtt'
                              : 'srt';
                      const blob = new Blob([textOutput], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      triggerDownload(url, `converted.${ext}`);
                      setTimeout(() => URL.revokeObjectURL(url), 30000);
                    }}
                  >
                    <DownloadSimple weight="bold" className="size-4" aria-hidden="true" />
                    <span>{lang === 'id' ? 'Unduh' : 'Download'}</span>
                  </Button>
                </>
              ) : outputs.length > 0 ? (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    className="size-11 shrink-0 p-0"
                    aria-label={lang === 'id' ? 'Proses Sekarang (Lokal)' : 'Process Locally'}
                    title={lang === 'id' ? 'Proses ulang' : 'Process again'}
                    disabled={preparing > 0 || scanning || (!isTextTool && files.length === 0)}
                    onClick={() => void handleRun()}
                  >
                    <ArrowClockwise weight="bold" className="size-4" aria-hidden="true" />
                  </Button>
                  {outputs.length > 1 ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="min-h-11 flex-1"
                      onClick={() =>
                        void handleDownloadAllZip().catch((error) => setError(String(error)))
                      }
                    >
                      <FileZip weight="duotone" className="size-4" aria-hidden="true" />
                      {lang === 'id' ? 'Unduh Semua (.ZIP)' : 'Download All (.ZIP)'}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="md"
                      className="min-h-11 flex-1"
                      onClick={() => triggerDownload(outputs[0]!.url, outputs[0]!.name)}
                    >
                      <DownloadSimple weight="bold" className="size-4" aria-hidden="true" />
                      {lang === 'id' ? 'Unduh' : 'Download'}
                    </Button>
                  )}
                  {canShareOutputs ? (
                    <Button
                      variant="secondary"
                      size="md"
                      className="min-h-11 shrink-0"
                      onClick={() =>
                        void shareFilesOrFallback(outputs, titleLabel, () => {
                          if (outputs.length > 1) {
                            void handleDownloadAllZip().catch((error) => setError(String(error)));
                          } else if (outputs[0]) {
                            triggerDownload(outputs[0].url, outputs[0].name);
                          }
                        })
                      }
                    >
                      <ShareNetwork weight="bold" className="size-4" aria-hidden="true" />
                      <span>{lang === 'id' ? 'Bagikan' : 'Share'}</span>
                    </Button>
                  ) : null}
                </>
              ) : (
                <>
                  {!isOrganizePdf && !isTextTool && files.length > 0 ? (
                    <Button
                      variant="secondary"
                      size="md"
                      className="size-11 shrink-0 p-0"
                      aria-label={lang === 'id' ? 'Ke pengaturan' : 'Jump to settings'}
                      title={lang === 'id' ? 'Pengaturan' : 'Settings'}
                      onClick={scrollToSettings}
                    >
                      <SlidersHorizontal weight="bold" className="size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    variant="primary"
                    size="md"
                    className="min-h-11 flex-1"
                    disabled={preparing > 0 || scanning || (!isTextTool && files.length === 0)}
                    onClick={() => void handleRun()}
                  >
                    <Play weight="fill" className="size-4" aria-hidden="true" />
                    <span>
                      {needsFfmpeg && !ffmpegCached
                        ? lang === 'id'
                          ? 'Unduh ffmpeg.wasm (~7 MB) & Proses'
                          : 'Download ffmpeg.wasm (~7 MB) & Process'
                        : lang === 'id'
                          ? 'Proses Sekarang (Lokal)'
                          : 'Process Locally'}
                    </span>
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </LazyMotion>
    </MotionConfig>
  );
}
