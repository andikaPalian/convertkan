// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  DownloadSimple,
  Eye,
  EyeSlash,
  FileZip,
  Heart,
  Play,
  Trash,
} from '@phosphor-icons/react';
import { prepareFiles, useWorkspaceStore } from '../lib/store';
import {
  MediaError,
  addPageNumbersToPdf,
  compressPdf,
  convertAndCompressImage,
  convertMedia,
  convertMediaWithFfmpeg,
  getMediaCapabilities,
  inspectMedia,
  isFfmpegWasmCached,
  isOcrModelCached,
  requiresFfmpegEngine,
  runLocal,
  runOcr,
  extractPdfText,
  mergePdfs,
  organizePdfPages,
  createDefaultRegistry,
  protectPdf,
  renderPdfThumbnails,
  rotatePdf,
  splitPdf,
  unlockPdf,
  watermarkImage,
  watermarkPdf,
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
  type PdfThumbnailItem,
  type RasterOutputFormat,
  type SpreadsheetFormat,
  type SpreadsheetInspectResult,
  type StructuredDataFormat,
} from '@convertkan/converters';
import { SpreadsheetControls } from '../components/SpreadsheetControls';
import { OcrControls } from '../components/OcrControls';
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

type ToolKind =
  | 'image'
  | 'pdf-merge'
  | 'pdf-split'
  | 'pdf-organize'
  | 'pdf-page-numbers'
  | 'pdf-rotate'
  | 'pdf-watermark'
  | 'watermark-id'
  | 'pdf-protect'
  | 'pdf-unlock'
  | 'pdf-compress'
  | 'pdf-to-image'
  | 'pdf-to-txt'
  | 'image-to-pdf'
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

function resolveToolKind(pathname: string, presetOutput?: string): ToolKind {
  if (pathname.includes('/pdf/merge')) return 'pdf-merge';
  if (pathname.includes('/pdf/split')) return 'pdf-split';
  if (pathname.includes('/pdf/organize')) return 'pdf-organize';
  if (pathname.includes('/pdf/page-numbers')) return 'pdf-page-numbers';
  if (pathname.includes('/pdf/rotate')) return 'pdf-rotate';
  if (pathname.includes('/pdf/watermark')) return 'pdf-watermark';
  if (pathname.includes('/tools/watermark-id')) return 'watermark-id';
  if (pathname.includes('/pdf/protect')) return 'pdf-protect';
  if (pathname.includes('/pdf/unlock')) return 'pdf-unlock';
  if (pathname.includes('/compress/pdf')) return 'pdf-compress';
  if (pathname.includes('/convert/pdf-to-jpg')) return 'pdf-to-image';
  if (pathname.includes('/convert/pdf-to-txt')) return 'pdf-to-txt';
  if (pathname.includes('/convert/image-to-pdf')) return 'image-to-pdf';
  if (pathname.includes('/convert/video-to-gif')) return 'video-to-gif';
  if (pathname.includes('/convert/gif-to-mp4')) return 'gif-to-video';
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
};

export function meta({ params }: { params: Record<string, string | undefined> }) {
  const lang = params.lang === 'id' ? 'id' : 'en';
  const slug = params.pair || params.slug || params.tool || 'tool';
  const label =
    getPresetById(slug)?.label[lang] ??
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
  const [imgFormat, setImgFormat] = useState<RasterOutputFormat>(
    activePresetFromRoute?.outputFormat === 'png'
      ? 'png'
      : activePresetFromRoute?.outputFormat === 'webp'
        ? 'webp'
        : 'jpg',
  );
  const [imgCodec, setImgCodec] = useState<ImageCodecMode>('pro');
  const [useTargetSize, setUseTargetSize] = useState<boolean>(
    Boolean(activePresetFromRoute?.maxBytes || slug.includes('compress') || slug.includes('200kb')),
  );
  const [targetKb, setTargetKb] = useState<number>(
    activePresetFromRoute?.maxBytes
      ? Math.round(activePresetFromRoute.maxBytes / 1024)
      : toolKind === 'pdf-compress'
        ? 200
        : 200,
  );
  const [manualQuality, setManualQuality] = useState<number>(82);
  const [maxWidth, setMaxWidth] = useState<string>(
    activePresetFromRoute?.width ? String(activePresetFromRoute.width) : '',
  );
  const [aspectRatio, setAspectRatio] = useState<string>(
    activePresetFromRoute?.aspectRatio ?? '',
  );

  // PDF options
  const [splitMode, setSplitMode] = useState<'range' | 'each'>('range');
  const [pageRange, setPageRange] = useState('1-2');
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [watermarkState, setWatermarkState] = useState<WatermarkUiState>(() =>
    defaultWatermarkState(lang, toolKind === 'watermark-id' ? 'id' : 'pdf'),
  );
  const [pdfCompressMode, setPdfCompressMode] = useState<'vector' | 'balanced' | 'strong'>(
    slug.includes('200kb') || activePresetFromRoute?.maxBytes ? 'strong' : 'vector',
  );
  const [pdfImageFormat, setPdfImageFormat] = useState<Exclude<RasterOutputFormat, 'avif'>>('jpg');
  const [thumbnails, setThumbnails] = useState<Array<PdfThumbnailItem & { rotationDelta: 0 | 90 | 180 | 270 }>>([]);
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

  // Cleanup generated object URLs when replaced/unmounted
  useEffect(() => {
    return () => {
      for (const item of outputs) {
        URL.revokeObjectURL(item.url);
        if (item.beforeUrl) URL.revokeObjectURL(item.beforeUrl);
      }
    };
  }, [outputs]);

  // Cleanup active media jobs on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Sync preset & media settings when route changes
  useEffect(() => {
    abortRef.current?.abort();
    setError(null);
    replaceOutputs([]);
    if (toolKind === 'watermark-id' || toolKind === 'pdf-watermark') {
      setWatermarkState(defaultWatermarkState(lang, toolKind === 'watermark-id' ? 'id' : 'pdf'));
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
      setMediaSettings(defaultMediaSettings(toolKind, activePresetFromRoute));
      setSelectedPresetId(activePresetFromRoute?.id ?? '');
      setForceFfmpegFallback(false);
      setFfmpegStage(null);
    }
    if (activePresetFromRoute) {
      setSelectedPresetId(activePresetFromRoute.id);
      if (activePresetFromRoute.maxBytes && activePresetFromRoute.outputFormat !== 'mp4') {
        setUseTargetSize(true);
        setTargetKb(Math.round(activePresetFromRoute.maxBytes / 1024));
      }
      if (activePresetFromRoute.width) {
        setMaxWidth(String(activePresetFromRoute.width));
      }
      if (activePresetFromRoute.aspectRatio) {
        setAspectRatio(activePresetFromRoute.aspectRatio);
      }
    }
  }, [activePresetFromRoute, lang, toolKind]);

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

  // Auto-load page thumbnails for Organize PDF
  useEffect(() => {
    let active = true;
    const loadThumbs = async () => {
      if (toolKind !== 'pdf-organize' || files.length === 0) {
        setThumbnails([]);
        return;
      }
      setLoadingThumbs(true);
      setError(null);
      try {
        const list = await renderPdfThumbnails(files[0]!.file, 0.32);
        if (active) {
          setThumbnails(list.map((item) => ({ ...item, rotationDelta: 0 })));
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load PDF thumbnails.');
        }
      } finally {
        if (active) setLoadingThumbs(false);
      }
    };
    void loadThumbs();
    return () => {
      active = false;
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
        if ((toolKind === 'json-csv' || toolKind === 'srt-vtt' || toolKind === 'structured-data') && selected[0]) {
          setTextInput(await selected[0].text());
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
          setInspectingSheet(true);
          try {
            const info = await runLocal((api) => api.inspectSpreadsheet(selected[0]!, inFmt));
            setSheetInspect(info);
            setSheetIndex(0);
            if (inFmt === sheetOutputFormat) {
              setSheetOutputFormat(inFmt === 'xlsx' ? 'csv' : 'xlsx');
            }
          } catch (inspectErr) {
            setSheetInspect(undefined);
            setError(inspectErr instanceof Error ? inspectErr.message : String(inspectErr));
          } finally {
            setInspectingSheet(false);
          }
        }
      } catch (error) {
        setError(String(error));
      } finally {
        setPreparing((count) => count - 1);
      }
    },
    [addFiles, sheetOutputFormat, structuredTo, toolKind],
  );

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

  const finishOutputs = (next: OutputItem[], presetId?: string) => {
    replaceOutputs(next);
    logJobHistory(next, presetId);
  };

  const handleRun = async () => {
    setError(null);
    setBusy(true);
    setProgress(5);
    const activePreset = selectedPresetId ? getPresetById(selectedPresetId) : undefined;

    try {
      if (toolKind === 'json-csv') {
        const result = await runLocal((api) => dataDirection === 'forward' ? api.jsonToCsv(textInput) : api.csvToJson(textInput));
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
        const result = await runLocal((api) => dataDirection === 'forward' ? api.srtToVtt(textInput) : api.vttToSrt(textInput));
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
        const result = await runLocal((api) =>
          api.convertStructuredData(textInput, structuredFrom, structuredTo),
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

      if (files.length === 0) {
        throw new Error(lang === 'id' ? 'Tambahkan minimal 1 file dulu.' : 'Add at least 1 file first.');
      }

      if (toolKind === 'image') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          const item = files[i]!;
          const result = await convertAndCompressImage(item.file, {
            outputFormat: imgFormat,
            codec: imgCodec,
            quality: useTargetSize ? undefined : manualQuality / 100,
            targetBytes: useTargetSize ? targetKb * 1024 : undefined,
            maxWidth: maxWidth ? Number(maxWidth) : undefined,
            aspectRatio: aspectRatio || undefined,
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
            url: URL.createObjectURL(result.blob),
            beforeUrl: result.beforePreviewBlob
              ? URL.createObjectURL(result.beforePreviewBlob)
              : URL.createObjectURL(item.file),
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
        const blob = await mergePdfs(files.map((f) => f.file));
        finishOutputs([{ name: 'merged.pdf', blob, url: URL.createObjectURL(blob) }]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-split') {
        const parts = await splitPdf(files[0]!.file, splitMode, pageRange);
        finishOutputs(parts.map((p) => ({ name: p.name, blob: p.blob, url: URL.createObjectURL(p.blob) })));
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-organize') {
        const blob = await organizePdfPages(
          files[0]!.file,
          thumbnails.map((tItem) => ({
            pageIndex: tItem.pageIndex,
            rotationDelta: tItem.rotationDelta,
          })),
        );
        finishOutputs([
          {
            name: files[0]!.file.name.replace(/\.pdf$/i, '-organized.pdf'),
            blob,
            url: URL.createObjectURL(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-page-numbers') {
        const blob = await addPageNumbersToPdf(files[0]!.file, {
          position: pageNumberPos,
          format: pageNumberFormat,
          startAt: pageNumberStart,
        });
        finishOutputs([
          {
            name: files[0]!.file.name.replace(/\.pdf$/i, '-numbered.pdf'),
            blob,
            url: URL.createObjectURL(blob),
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
        const blob = await protectPdf(files[0]!.file, { userPassword: pdfPassword });
        finishOutputs([
          {
            name: files[0]!.file.name.replace(/\.pdf$/i, '-protected.pdf'),
            blob,
            url: URL.createObjectURL(blob),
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
        const blob = await unlockPdf(files[0]!.file, pdfPassword);
        finishOutputs([
          {
            name: files[0]!.file.name.replace(/\.pdf$/i, '-unlocked.pdf'),
            blob,
            url: URL.createObjectURL(blob),
            originalBytes: files[0]!.file.size,
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-to-txt') {
        const res = await extractPdfText(files[0]!.file, setProgress);
        setExtractedText(res.text);
        const blob = new Blob([res.text], { type: 'text/plain;charset=utf-8' });
        finishOutputs([
          {
            name: files[0]!.file.name.replace(/\.pdf$/i, '.txt'),
            blob,
            url: URL.createObjectURL(blob),
          },
        ]);
        setProgress(100);
        return;
      }

      if (toolKind === 'pdf-rotate') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          const f = files[i]!.file;
          const blob = await rotatePdf(f, rotateAngle);
          next.push({
            name: f.name.replace(/\.pdf$/i, '-rotated.pdf'),
            blob,
            url: URL.createObjectURL(blob),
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
          const item = files[i]!;
          const f = item.file;
          if (item.detected.id === 'pdf') {
            const blob = await watermarkPdf(f, {
              text: watermarkState.text,
              subtext,
              opacity: watermarkState.opacity,
              pattern: watermarkState.pattern,
              color: watermarkState.color,
              stripMetadata: watermarkState.stripMetadata,
            });
            next.push({
              name: f.name.replace(/\.pdf$/i, '-watermarked.pdf'),
              blob,
              url: URL.createObjectURL(blob),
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
            });
            const base = f.name.replace(/\.[^.]+$/, '');
            next.push({
              name: `${base}-watermarked.${watermarkState.outputFormat}`,
              blob: res.blob,
              url: URL.createObjectURL(res.blob),
              beforeUrl: res.beforePreviewBlob
                ? URL.createObjectURL(res.beforePreviewBlob)
                : URL.createObjectURL(f),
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
          const f = files[i]!.file;
          const res = await compressPdf(
            f,
            {
              mode: pdfCompressMode,
              targetBytes: useTargetSize ? targetKb * 1024 : undefined,
            },
            (p) => setProgress(Math.round(((i + p / 100) / files.length) * 100)),
          );
          next.push({
            name: f.name.replace(/\.pdf$/i, '-compressed.pdf'),
            blob: res.blob,
            url: URL.createObjectURL(res.blob),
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
        const pages = await converter.run([files[0]!.file], { outputFormat: pdfImageFormat }, setProgress);
        finishOutputs(pages.map((blob, index) => ({
          name: blob instanceof File ? blob.name : `page-${index + 1}.${pdfImageFormat}`,
          blob,
          url: URL.createObjectURL(blob),
        })));
        return;
      }

      if (toolKind === 'image-to-pdf') {
        const converter = await registry.load('image.to-pdf');
        const [blob] = await converter.run(files.map((f) => f.file), {}, setProgress);
        if (!blob) throw new Error('PDF output is missing.');
        finishOutputs([{ name: 'images.pdf', blob, url: URL.createObjectURL(blob) }]);
        setProgress(100);
        return;
      }

      if (isMediaToolKind(toolKind)) {
        const controller = new AbortController();
        abortRef.current = controller;
        const next: OutputItem[] = [];
        try {
          for (let i = 0; i < files.length; i += 1) {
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
              url: URL.createObjectURL(res.blob),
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
          if (abortRef.current === controller) abortRef.current = null;
        }
      }

      if (toolKind === 'ocr') {
        const controller = new AbortController();
        abortRef.current = controller;
        const next: OutputItem[] = [];
        try {
          for (let i = 0; i < files.length; i += 1) {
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
              url: URL.createObjectURL(res.blob),
              originalBytes: item.file.size,
              metTarget: true,
            });
          }
          finishOutputs(next);
          setProgress(100);
          return;
        } finally {
          setOcrStage(null);
          if (abortRef.current === controller) abortRef.current = null;
        }
      }

      if (toolKind === 'docx') {
        const next: OutputItem[] = [];
        for (let i = 0; i < files.length; i += 1) {
          const item = files[i]!;
          const res = await runLocal((api) =>
            api.convertDocx(item.file, { outputFormat: docxOutputFormat }),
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
            url: URL.createObjectURL(res.blob),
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
          const item = files[i]!;
          const det = item.detected.id;
          const inFmt: SpreadsheetFormat | undefined =
            det === 'xlsx' || det === 'ods' || det === 'csv' || det === 'json' ? det : undefined;
          const res = await runLocal((api) =>
            api.convertSpreadsheet(item.file, {
              inputFormat: inFmt,
              outputFormat: sheetOutputFormat,
              sheetIndex,
            }),
          );
          const base = item.file.name.replace(/\.[^.]+$/, '');
          next.push({
            name: `${base}.${sheetOutputFormat}`,
            blob: res.blob,
            url: URL.createObjectURL(res.blob),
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
          const extracted = await runLocal((api) => api.extractZipBlob(files[0]!.file));
          finishOutputs(
            extracted.map((e) => ({ name: e.name, blob: e.blob, url: URL.createObjectURL(e.blob) })),
          );
        } else {
          const blob = await runLocal((api) => api.zip(files.map((f) => f.file)));
          finishOutputs([{ name: 'archive.zip', blob, url: URL.createObjectURL(blob) }]);
        }
        setProgress(100);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setError(
        isMediaTool
          ? formatMediaError(err, lang)
          : err instanceof Error
            ? err.message
            : 'Unexpected error during processing.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAllZip = async () => {
    const blob = await runLocal((api) =>
      api.zip(outputs.map((item) => new File([item.blob], item.name))),
    );
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'convertkan-results.zip');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const titleLabel = activePresetFromRoute
    ? activePresetFromRoute.label[lang]
    : toolKind === 'video-compress'
      ? lang === 'id'
        ? 'Kompres Video (Target MB)'
        : 'Compress Video (Target MB)'
      : ROUTE_TITLES[slug]?.[lang] ?? slug.replaceAll('-', ' ');

  const isTextTool = toolKind === 'json-csv' || toolKind === 'srt-vtt' || toolKind === 'structured-data';
  const hasMediaRamWarning = isMediaTool && files.some((item) => item.memory.level !== 'safe');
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
    toolKind === 'ocr'
      ? 'application/pdf,.pdf,image/*,.heic,.heif'
      : toolKind === 'docx'
      ? '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : toolKind === 'spreadsheet'
      ? '.xlsx,.ods,.csv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet'
      : toolKind === 'watermark-id'
      ? 'image/*,.heic,.heif,application/pdf,.pdf'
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
    toolKind === 'ocr'
      ? 'PDF (Scan) · JPG · PNG · WebP · HEIC · BMP'
      : toolKind === 'docx'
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

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/${lang}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-ink bg-surface px-3 py-1 text-xs font-semibold text-primary hover:bg-subtle"
          >
            <ArrowLeft weight="bold" className="size-3.5" aria-hidden="true" />
            {t('workspace.back')}
          </Link>
          <h1 className="font-display text-2xl font-bold capitalize text-primary">{titleLabel}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="privacy">{t('badges.local')}</Badge>
          <Badge tone="neutral">{t('badges.offlineReady')}</Badge>
        </div>
      </div>

      {slug.includes('heic') ? (
        <AlertBanner tone="info" className="mb-5">
          {lang === 'id'
            ? 'Dekode HEIC/HEIF berjalan 100% lokal di semua browser modern memakai libheif-js WASM (dimuat hanya saat dibutuhkan).'
            : 'HEIC/HEIF decoding runs 100% locally in all modern browsers via lazy-loaded libheif-js WASM.'}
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

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {isTextTool ? (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {toolKind === 'structured-data' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={lang === 'id' ? 'Format sumber' : 'Source format'}
                      value={structuredFrom}
                      onChange={(e) => setStructuredFrom(e.target.value as StructuredDataFormat)}
                      className="rounded-lg border border-ink bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-primary"
                    >
                      <option value="json">JSON</option>
                      <option value="yaml">YAML</option>
                      <option value="xml">XML</option>
                    </select>
                    <ArrowRight weight="bold" className="size-3.5 text-secondary" aria-hidden="true" />
                    <select
                      aria-label={lang === 'id' ? 'Format target' : 'Target format'}
                      value={structuredTo}
                      onChange={(e) => setStructuredTo(e.target.value as StructuredDataFormat)}
                      className="rounded-lg border border-ink bg-canvas px-2.5 py-1.5 font-mono text-xs font-semibold text-primary"
                    >
                      <option value="json">JSON</option>
                      <option value="yaml">YAML</option>
                      <option value="xml">XML</option>
                    </select>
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
                  {toolKind === 'structured-data' ? (
                    <label className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-ink bg-subtle px-2.5 py-1 text-xs font-semibold text-primary hover:bg-highlight hover:text-[#111111]">
                      {lang === 'id' ? 'Muat File' : 'Load File'}
                      <input
                        type="file"
                        accept=".json,.yaml,.yml,.xml,application/json,application/yaml,application/xml,text/xml"
                        className="sr-only"
                        onChange={(e) => {
                          const picked = e.target.files ? Array.from(e.target.files) : [];
                          if (picked.length > 0) void handleFilesSelected(picked);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  ) : null}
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
                </div>
              </div>
              <textarea
                aria-label={lang === 'id' ? 'Teks masukan' : 'Input text'}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                rows={8}
                placeholder={
                  toolKind === 'json-csv'
                    ? '[{"name":"Alice","role":"Dev"}]'
                    : toolKind === 'structured-data'
                      ? structuredFrom === 'yaml'
                        ? 'name: Convertkan\nlocal: true\nformats:\n  - json\n  - yaml'
                        : structuredFrom === 'xml'
                          ? '<?xml version="1.0"?>\n<root><name>Convertkan</name></root>'
                          : '{"name":"Convertkan","local":true}'
                      : '1\n00:00:01,000 --> 00:00:03,000\nHello world'
                }
                className="w-full rounded-lg border border-ink bg-canvas p-3 font-mono text-xs text-primary focus-visible:outline-2 focus-visible:outline-focus"
              />
              {textOutput ? (
                <div className="space-y-2">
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
                            });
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
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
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
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-5">
              <Dropzone
                title={t('dropzone.title')}
                dragTitle={t('dropzone.dragTitle')}
                selectFilesLabel={t('dropzone.selectFiles')}
                selectFolderLabel={t('dropzone.selectFolder')}
                pasteHint={t('dropzone.pasteHint')}
                accept={dropzoneAccept}
                formatsHint={dropzoneHint}
                onFilesSelected={(selected) => {
                  void handleFilesSelected(selected);
                }}
              />

              {files.length > 0 ? (
                <div className="mt-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-primary">
                      {t('dropzone.queuedTitle')} ({files.length})
                    </span>
                    <Button variant="ghost" size="sm" onClick={clearFiles}>
                      {t('dropzone.clearQueue')}
                    </Button>
                  </div>
                  <ul className="space-y-2">
                    {files.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-subtle px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge tone="neutral">{item.detected.id.toUpperCase()}</Badge>
                          <span className="truncate font-medium text-primary">{item.file.name}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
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
                                className="rounded p-1 hover:bg-surface disabled:opacity-30"
                              >
                                <ArrowUp weight="bold" className="size-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label="Move down"
                                onClick={() => moveFile(idx, 1)}
                                disabled={idx === files.length - 1}
                                className="rounded p-1 hover:bg-surface disabled:opacity-30"
                              >
                                <ArrowDown weight="bold" className="size-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            aria-label={`Remove ${item.file.name}`}
                            onClick={() => removeFile(item.id)}
                            className="rounded p-1 text-secondary hover:bg-surface hover:text-status-error"
                          >
                            <Trash weight="duotone" className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}

          {hasMediaRamWarning ? (
            <AlertBanner tone="warn">{t('dropzone.memoryWarn')}</AlertBanner>
          ) : null}

          {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}

          {isMediaTool && files[0] ? (
            <MediaInputPreview
              file={files[0].file}
              metadata={activeMediaMeta}
              loading={inspectingMedia}
              lang={lang}
            />
          ) : null}

          {toolKind === 'pdf-organize' && (loadingThumbs || thumbnails.length > 0) ? (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-primary">
                  {lang === 'id' ? 'Urutkan, Putar, atau Hapus Halaman' : 'Reorder, Rotate, or Delete Pages'} ({thumbnails.length})
                </h2>
                {loadingThumbs ? <span className="font-mono text-xs text-secondary">Loading…</span> : null}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {thumbnails.map((pageItem, idx) => (
                  <div
                    key={`${pageItem.pageIndex}-${idx}`}
                    className="flex flex-col items-center gap-2 rounded-xl border border-ink bg-subtle p-2.5"
                  >
                    <img
                      src={pageItem.dataUrl}
                      alt={`Page ${pageItem.pageNumber}`}
                      style={{ transform: `rotate(${pageItem.rotationDelta}deg)` }}
                      className="max-h-36 rounded border border-border-subtle bg-white object-contain transition-transform"
                    />
                    <span className="font-mono text-xs font-semibold text-primary">
                      #{pageItem.pageNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Move page left"
                        disabled={idx === 0}
                        onClick={() =>
                          setThumbnails((prev) => {
                            const next = [...prev];
                            const [moved] = next.splice(idx, 1);
                            if (moved) next.splice(idx - 1, 0, moved);
                            return next;
                          })
                        }
                        className="rounded border border-ink bg-surface p-1 hover:bg-highlight disabled:opacity-30"
                      >
                        <ArrowLeft weight="bold" className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move page right"
                        disabled={idx === thumbnails.length - 1}
                        onClick={() =>
                          setThumbnails((prev) => {
                            const next = [...prev];
                            const [moved] = next.splice(idx, 1);
                            if (moved) next.splice(idx + 1, 0, moved);
                            return next;
                          })
                        }
                        className="rounded border border-ink bg-surface p-1 hover:bg-highlight disabled:opacity-30"
                      >
                        <ArrowRight weight="bold" className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Rotate page 90 degrees"
                        onClick={() =>
                          setThumbnails((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, rotationDelta: ((item.rotationDelta + 90) % 360) as 0 | 90 | 180 | 270 }
                                : item,
                            ),
                          )
                        }
                        className="rounded border border-ink bg-surface p-1 hover:bg-highlight"
                      >
                        <ArrowClockwise weight="bold" className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove page"
                        disabled={thumbnails.length <= 1}
                        onClick={() =>
                          setThumbnails((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded border border-ink bg-surface p-1 text-status-error hover:bg-cat-pdf disabled:opacity-30"
                      >
                        <Trash weight="duotone" className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {toolKind === 'ocr' && ocrPreviewText ? (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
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
                    });
                  }}
                >
                  <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                  {copiedOcr ? (lang === 'id' ? 'Disalin!' : 'Copied!') : lang === 'id' ? 'Salin' : 'Copy'}
                </Button>
              </div>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs text-primary">
                {ocrPreviewText}
              </pre>
            </div>
          ) : null}

          {toolKind === 'docx' && docxPreviewText ? (
            <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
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
                      });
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
            </div>
          ) : null}

          {toolKind === 'pdf-to-txt' && extractedText ? (
            <div className="space-y-2 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-primary">
                  {lang === 'id' ? 'Teks Hasil Ekstraksi' : 'Extracted Text'}
                </h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(extractedText);
                    setCopiedText(true);
                    setTimeout(() => setCopiedText(false), 1500);
                  }}
                >
                  <Copy weight="duotone" className="size-3.5" aria-hidden="true" />
                  {copiedText ? (lang === 'id' ? 'Disalin!' : 'Copied!') : (lang === 'id' ? 'Salin' : 'Copy')}
                </Button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg border border-border-subtle bg-subtle p-3 font-mono text-xs whitespace-pre-wrap text-primary">
                {extractedText}
              </pre>
            </div>
          ) : null}

          {outputs.length > 0 ? (
            <div className="space-y-4 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-primary">
                  {lang === 'id' ? 'Hasil Siap Unduh' : 'Ready to Download'} ({outputs.length})
                </h2>
                {outputs.length > 1 ? (
                  <Button variant="primary" size="sm" onClick={() => void handleDownloadAllZip().catch((error) => setError(String(error)))}>
                    <FileZip weight="duotone" className="size-4" aria-hidden="true" />
                    {lang === 'id' ? 'Unduh Semua (.ZIP)' : 'Download All (.ZIP)'}
                  </Button>
                ) : null}
              </div>

              {outputs.map((item) => {
                const savings =
                  item.originalBytes && item.originalBytes > 0
                    ? Math.round((1 - item.blob.size / item.originalBytes) * 100)
                    : null;
                return (
                  <div
                    key={item.url}
                    className="space-y-3 rounded-xl border border-border-subtle bg-subtle p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-primary">
                          {item.name}
                        </p>
                        <p className="font-mono text-xs text-secondary">
                          {item.originalBytes ? `${formatBytes(item.originalBytes)} → ` : ''}
                          <span className="font-semibold text-primary">
                            {formatBytes(item.blob.size)}
                          </span>
                          {savings !== null ? ` (${savings >= 0 ? `-${savings}%` : `+${Math.abs(savings)}%`})` : ''}
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => triggerDownload(item.url, item.name)}
                      >
                        <DownloadSimple weight="bold" className="size-3.5" aria-hidden="true" />
                        Download
                      </Button>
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
                            ? `Before: ${formatBytes(item.originalBytes)}`
                            : 'Before'
                        }
                        afterLabel={`After: ${formatBytes(item.blob.size)}`}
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
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <div className="space-y-4 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
            <h2 className="font-display text-lg font-bold text-primary">
              {lang === 'id' ? 'Pengaturan' : 'Settings'}
            </h2>

            {toolKind === 'image' ? (
              <div className="space-y-3 text-sm">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Preset</span>
                  <select
                    value={selectedPresetId}
                    onChange={(e) => handleApplyPreset(e.target.value)}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="">{lang === 'id' ? 'Manual (tanpa preset)' : 'Manual (no preset)'}</option>
                    {PRESETS.filter((p) => ['jpg', 'png', 'webp'].includes(p.outputFormat)).map(
                      (p) => (
                        <option key={p.id} value={p.id}>
                          {p.label[lang]}
                        </option>
                      ),
                    )}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Format Output' : 'Output Format'}
                  </span>
                  <select
                    value={imgFormat}
                    onChange={(e) => setImgFormat(e.target.value as RasterOutputFormat)}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="jpg">JPG (EXIF stripped)</option>
                    <option value="webp">WebP (EXIF stripped)</option>
                    <option value="avif">AVIF (Smallest modern format)</option>
                    <option value="png">PNG (Lossless)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Mesin Kompresi' : 'Compression Engine'}
                  </span>
                  <select
                    value={imgCodec}
                    onChange={(e) => setImgCodec(e.target.value as ImageCodecMode)}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="pro">
                      {lang === 'id'
                        ? 'Pro — MozJPEG / OxiPNG / AVIF (WASM)'
                        : 'Pro — MozJPEG / OxiPNG / AVIF (WASM)'}
                    </option>
                    <option value="fast">
                      {lang === 'id'
                        ? 'Cepat — Canvas Bawaan Browser'
                        : 'Fast — Native Browser Canvas'}
                    </option>
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <input
                    type="checkbox"
                    checked={useTargetSize}
                    onChange={(e) => setUseTargetSize(e.target.checked)}
                  />
                  {lang === 'id' ? 'Kompres ke target ukuran (KB)' : 'Compress to target size (KB)'}
                </label>

                {useTargetSize ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">Target max (KB)</span>
                    <input
                      type="number"
                      min={10}
                      max={25000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Number(e.target.value) || 200)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">
                      Quality ({manualQuality}%)
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={manualQuality}
                      onChange={(e) => setManualQuality(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">Max width (px)</span>
                    <input
                      type="number"
                      placeholder="Auto"
                      value={maxWidth}
                      onChange={(e) => setMaxWidth(e.target.value)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">Crop ratio</span>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                    >
                      <option value="">Original</option>
                      <option value="1:1">1:1</option>
                      <option value="3:4">3:4</option>
                      <option value="4:5">4:5</option>
                      <option value="16:9">16:9</option>
                      <option value="35:45">35:45</option>
                    </select>
                  </label>
                </div>
              </div>
            ) : null}

            {toolKind === 'pdf-split' ? (
              <div className="space-y-3 text-sm">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Mode</span>
                  <select
                    value={splitMode}
                    onChange={(e) => setSplitMode(e.target.value as 'range' | 'each')}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="range">
                      {lang === 'id' ? 'Ekstrak rentang halaman' : 'Extract page range'}
                    </option>
                    <option value="each">
                      {lang === 'id' ? 'Pecah tiap halaman (1 PDF/hal)' : 'Split every page'}
                    </option>
                  </select>
                </label>
                {splitMode === 'range' ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">
                      Pages (e.g. 1-3, 5)
                    </span>
                    <input
                      type="text"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            {toolKind === 'pdf-rotate' ? (
              <label className="block space-y-1 text-sm">
                <span className="text-xs font-semibold text-secondary">Angle</span>
                <select
                  value={rotateAngle}
                  onChange={(e) => setRotateAngle(Number(e.target.value) as 90 | 180 | 270)}
                  className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                >
                  <option value={90}>90° Clockwise</option>
                  <option value={180}>180°</option>
                  <option value={270}>270° (90° Counter-clockwise)</option>
                </select>
              </label>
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
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'id' ? 'Format output' : 'Output format'}
                  </span>
                  <select
                    aria-label={lang === 'id' ? 'Format output DOCX' : 'DOCX output format'}
                    value={docxOutputFormat}
                    onChange={(e) => setDocxOutputFormat(e.target.value as DocxOutputFormat)}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="md">Markdown (.md)</option>
                    <option value="html">HTML (.html)</option>
                    <option value="txt">Plain Text (.txt)</option>
                  </select>
                </label>
                <p className="text-[11px] text-secondary">
                  {lang === 'id'
                    ? 'Mempertahankan heading, teks tebal/miring/coret, daftar bernomor/poin, tautan aman, dan tabel. Pratinjau HTML berjalan di dalam iframe sandbox.'
                    : 'Preserves headings, bold/italic/strike, ordered/bullet lists, safe links, and tables. HTML previews run inside an isolated sandboxed iframe.'}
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
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Position</span>
                  <select
                    value={pageNumberPos}
                    onChange={(e) => setPageNumberPos(e.target.value as PageNumberOptions['position'])}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="bottom-center">Bottom center</option>
                    <option value="bottom-right">Bottom right</option>
                    <option value="bottom-left">Bottom left</option>
                    <option value="top-right">Top right</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Format</span>
                  <select
                    value={pageNumberFormat}
                    onChange={(e) => setPageNumberFormat(e.target.value as PageNumberOptions['format'])}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="n-of-total">1 / N</option>
                    <option value="n">1, 2, 3…</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Start number</span>
                  <input
                    type="number"
                    min={1}
                    value={pageNumberStart}
                    onChange={(e) => setPageNumberStart(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
                  />
                </label>
              </div>
            ) : null}

            {(toolKind === 'pdf-protect' || toolKind === 'pdf-unlock') ? (
              <div className="space-y-3 text-sm">
                <p className="text-xs text-secondary">
                  {lang === 'id'
                    ? 'Menggunakan qpdf-wasm (1.3 MB, AES-256) yang dimuat hanya saat tombol diklik.'
                    : 'Powered by qpdf-wasm (1.3 MB, AES-256), loaded lazily only when you run it.'}
                </p>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Password</span>
                  <div className="flex gap-2">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={pdfPassword}
                      onChange={(e) => setPdfPassword(e.target.value)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                    />
                    <button
                      type="button"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowPassword((s) => !s)}
                      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-ink bg-surface text-primary hover:bg-subtle"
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
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-secondary">
                      {lang === 'id' ? 'Konfirmasi Password' : 'Confirm Password'}
                    </span>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={pdfPasswordConfirm}
                      onChange={(e) => setPdfPasswordConfirm(e.target.value)}
                      className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            {toolKind === 'pdf-compress' ? (
              <div className="space-y-3 text-sm">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-secondary">Mode</span>
                  <select
                    value={pdfCompressMode}
                    onChange={(e) => setPdfCompressMode(e.target.value as 'vector' | 'balanced' | 'strong')}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                  >
                    <option value="vector">
                      {lang === 'id' ? 'Vektor — Ghostscript WASM (direkomendasikan, teks tajam)' : 'Vector — Ghostscript WASM (recommended, crisp text)'}
                    </option>
                    <option value="balanced">
                      {lang === 'id' ? 'Cepat — Seimbang (pdf-lib, ringan)' : 'Fast — Balanced (pdf-lib, lightweight)'}
                    </option>
                    <option value="strong">
                      {lang === 'id' ? 'Kuat — Raster (target ukuran ekstrem)' : 'Strong — Raster (extreme target size)'}
                    </option>
                  </select>
                </label>
                {pdfCompressMode === 'vector' ? (
                  <p className="text-xs text-secondary">
                    {lang === 'id'
                      ? 'Unduhan mesin Ghostscript WASM (~16 MB) hanya terjadi sekali dan di-cache untuk offline.'
                      : 'Ghostscript WASM (~16 MB) downloads once on demand and is cached for offline use.'}
                  </p>
                ) : null}
                <label className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <input
                    type="checkbox"
                    checked={useTargetSize}
                    onChange={(e) => setUseTargetSize(e.target.checked)}
                  />
                  {lang === 'id' ? 'Aktifkan target ukuran (KB)' : 'Enable target size (KB)'}
                </label>
                {useTargetSize ? (
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    value={targetKb}
                    onChange={(e) => setTargetKb(Number(e.target.value) || 200)}
                    className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
                  />
                ) : null}
              </div>
            ) : null}

            {toolKind === 'pdf-to-image' ? (
              <label className="block space-y-1 text-sm">
                <span className="text-xs font-semibold text-secondary">Image format</span>
                <select
                  value={pdfImageFormat}
                  onChange={(e) =>
                    setPdfImageFormat(e.target.value as Exclude<RasterOutputFormat, 'avif'>)
                  }
                  className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
                >
                  <option value="jpg">JPG</option>
                  <option value="png">PNG</option>
                  <option value="webp">WebP</option>
                </select>
              </label>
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

            {busy ? <ProgressBar value={progress} label={progressLabel} /> : null}

            {busy && isMediaTool ? (
              <Button
                variant="destructive"
                size="md"
                className="w-full"
                onClick={() => abortRef.current?.abort()}
              >
                {lang === 'id' ? 'Batal Proses' : 'Cancel'}
              </Button>
            ) : null}

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={busy || preparing > 0 || scanning || (!isTextTool && files.length === 0)}
              onClick={() => void handleRun()}
            >
              <Play weight="fill" className="size-4" aria-hidden="true" />
              {needsFfmpeg && !ffmpegCached
                ? lang === 'id'
                  ? 'Unduh ffmpeg.wasm (~7 MB) & Proses'
                  : 'Download ffmpeg.wasm (~7 MB) & Process'
                : lang === 'id'
                  ? 'Proses Sekarang (Lokal)'
                  : 'Process Locally'}
            </Button>
          </div>
        </aside>
      </div>

      {(outputs.length > 0 ||
        Boolean(textOutput) ||
        Boolean(extractedText) ||
        Boolean(docxPreviewText) ||
        Boolean(ocrPreviewText)) &&
      (APP_ENV.donateSaweriaUrl || APP_ENV.donateYappUrl) ? (
        <aside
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
        </aside>
      ) : null}

      <section className="mt-10 rounded-xl border border-border-subtle bg-surface p-6">
        <h2 className="font-display text-lg font-bold text-primary">
          {t('workspace.seoHeading')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-secondary">{t('workspace.seoBody')}</p>
      </section>
    </div>
  );
}
