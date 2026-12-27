// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  MediaError,
  audioFormats,
  videoFormats,
  type MediaFormat,
  type MediaMetadata,
  type MediaQualityPreset,
} from '@convertkan/converters';
import { PRESETS, type Preset } from '@convertkan/presets';
import { AlertBanner, Badge } from '@convertkan/ui';
import { CustomSelect } from './CustomSelect';
import { isDataSaverOrSlowConnection } from '../lib/mobile-capabilities';
import type { SupportedLang } from '../lib/i18n';

export type MediaToolKind =
  | 'video-convert'
  | 'video-compress'
  | 'video-to-gif'
  | 'gif-to-video'
  | 'audio';

export function isMediaToolKind(kind: string): kind is MediaToolKind {
  return (
    kind === 'video-convert' ||
    kind === 'video-compress' ||
    kind === 'video-to-gif' ||
    kind === 'gif-to-video' ||
    kind === 'audio'
  );
}

export interface MediaSettingsState {
  outputFormat: MediaFormat;
  useTargetSize: boolean;
  targetMb: number;
  quality: '' | MediaQualityPreset;
  maxHeight: string;
  rotation: 0 | 90 | 180 | 270;
  start: string;
  end: string;
  mute: boolean;
  gifFps: number;
  gifMaxWidth: number;
  audioBitrate: string;
}

export function defaultMediaSettings(
  toolKind: MediaToolKind,
  preset?: Preset,
): MediaSettingsState {
  if (toolKind === 'video-to-gif') {
    return {
      outputFormat: 'gif',
      useTargetSize: false,
      targetMb: 10,
      quality: 'medium',
      maxHeight: '',
      rotation: 0,
      start: '',
      end: '',
      mute: true,
      gifFps: 10,
      gifMaxWidth: 480,
      audioBitrate: '',
    };
  }
  if (toolKind === 'audio') {
    return {
      outputFormat: 'm4a',
      useTargetSize: false,
      targetMb: 5,
      quality: 'high',
      maxHeight: '',
      rotation: 0,
      start: '',
      end: '',
      mute: false,
      gifFps: 10,
      gifMaxWidth: 480,
      audioBitrate: '',
    };
  }
  if (toolKind === 'gif-to-video') {
    return {
      outputFormat: 'mp4',
      useTargetSize: false,
      targetMb: 10,
      quality: 'medium',
      maxHeight: '',
      rotation: 0,
      start: '',
      end: '',
      mute: true,
      gifFps: 10,
      gifMaxWidth: 480,
      audioBitrate: '',
    };
  }
  const presetMb =
    preset?.maxBytes && preset.outputFormat === 'mp4'
      ? Math.max(0.5, Number((preset.maxBytes / (1024 * 1024)).toFixed(2)))
      : 20;
  const isCompress = toolKind === 'video-compress' || Boolean(preset?.maxBytes);
  return {
    outputFormat: 'mp4',
    useTargetSize: isCompress,
    targetMb: presetMb,
    quality: isCompress ? 'medium' : '',
    maxHeight: '',
    rotation: 0,
    start: '',
    end: '',
    mute: false,
    gifFps: 10,
    gifMaxWidth: 480,
    audioBitrate: '',
  };
}

export function formatMediaError(err: unknown, lang: SupportedLang): string {
  const isId = lang === 'id';
  if (err instanceof MediaError) {
    switch (err.code) {
      case 'MEMORY':
        return isId
          ? 'File atau klip terlalu besar untuk estimasi RAM perangkat ini. Potong durasi, turunkan resolusi/FPS, atau proses satu file saja.'
          : 'This file or clip is too large for this device’s estimated RAM. Trim the duration, lower resolution/FPS, or process one file at a time.';
      case 'FORMAT':
        return isId
          ? 'Format file tidak didukung atau tidak cocok dengan konverter ini. Pastikan file bukan rusak atau playlist streaming.'
          : 'Unsupported file format for this tool. Make sure the file is a valid standalone media file (not a playlist).';
      case 'NO_AUDIO':
        return isId
          ? 'File ini tidak memiliki trek audio yang dapat diekstrak.'
          : 'This file does not contain an audio track to extract.';
      case 'NO_VIDEO':
        return isId
          ? 'File ini tidak memiliki trek video.'
          : 'This file does not contain a video track.';
      case 'RANGE':
        return isId
          ? 'Rentang potong (mulai/selesai) tidak valid. Pastikan waktu mulai ≥ 0, lebih kecil dari waktu selesai, dan tidak melebihi durasi klip.'
          : 'Invalid trim range. Make sure start ≥ 0, start < end, and end does not exceed clip duration.';
      case 'TARGET_TOO_SMALL':
        return isId
          ? 'Target ukuran terlalu kecil untuk durasi klip ini. Naikkan target MB, potong durasi, atau bisukan audio.'
          : 'Target size is too small for this clip duration. Increase target MB, trim shorter, or mute audio.';
      case 'UNSUPPORTED_MP3':
        return isId
          ? 'Browser ini belum mendukung encoding MP3 secara native. Gunakan fallback ffmpeg.wasm untuk membuat MP3 secara lokal.'
          : 'This browser does not support native MP3 encoding. Use the ffmpeg.wasm fallback to encode MP3 locally.';
      case 'GIF_DECODE_UNSUPPORTED':
        return isId
          ? 'Browser ini belum mendukung API ImageDecoder native. Gunakan fallback ffmpeg.wasm untuk memproses GIF ini.'
          : 'This browser does not support native ImageDecoder. Use the ffmpeg.wasm fallback to process this GIF.';
      case 'UNSUPPORTED_CODEC':
        return isId
          ? 'Browser ini belum mendukung kombinasi codec tersebut secara native lewat WebCodecs. Gunakan fallback ffmpeg.wasm atau pilih WebM/OGG/WAV.'
          : 'This browser cannot natively encode/decode that codec via WebCodecs. Use the ffmpeg.wasm fallback or try WebM/OGG/WAV.';
      case 'INTEGRITY':
        return isId
          ? 'Verifikasi integritas SHA-256 untuk ffmpeg.wasm gagal. Eksekusi diblokir demi keamanan.'
          : 'SHA-256 integrity verification failed for ffmpeg.wasm. Execution was blocked for security.';
      case 'DOWNLOAD_FAILED':
        return isId
          ? 'Gagal mengunduh mesin ffmpeg.wasm. Periksa koneksi internet Anda lalu coba lagi.'
          : 'Could not download ffmpeg.wasm. Check your internet connection and try again.';
      case 'WORKER':
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          return isId
            ? 'Komponen mesin alat ini belum tersimpan untuk mode offline. Sambungkan internet sebentar sekali saja, lalu coba lagi.'
            : 'This tool’s local engine is not cached for offline use yet. Connect to the internet briefly once, then try again.';
        }
        return isId
          ? 'Worker pemroses media berhenti tak terduga. Muat ulang halaman atau coba klip lebih pendek.'
          : 'The media worker stopped unexpectedly. Reload the page or try a shorter clip.';
    }
  }
  return err instanceof Error ? err.message : 'Unexpected media error.';
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, '0')}`;
}

export function clampTrimRange(
  start: number,
  end: number,
  duration: number,
  moved: 'start' | 'end',
): { start: number; end: number } {
  const safeDuration = Math.max(0.1, Number(duration.toFixed(1)));
  const minGap = safeDuration > 0.2 ? 0.1 : safeDuration;
  const round = (v: number) => Math.round(v * 10) / 10;

  let nextStart = Number.isFinite(start) ? start : 0;
  let nextEnd = Number.isFinite(end) ? end : safeDuration;

  if (moved === 'start') {
    nextStart = Math.max(0, Math.min(safeDuration - minGap, round(nextStart)));
    if (nextEnd < nextStart + minGap) {
      nextEnd = Math.min(safeDuration, round(nextStart + minGap));
    }
  } else {
    nextEnd = Math.min(safeDuration, Math.max(minGap, round(nextEnd)));
    if (nextStart > nextEnd - minGap) {
      nextStart = Math.max(0, round(nextEnd - minGap));
    }
  }

  return { start: round(nextStart), end: round(nextEnd) };
}

function TrimScrubber({
  duration,
  startStr,
  endStr,
  onChange,
  lang,
}: {
  duration: number;
  startStr: string;
  endStr: string;
  onChange: (patch: Partial<MediaSettingsState>) => void;
  lang: SupportedLang;
}) {
  const isId = lang === 'id';
  const trackRef = useRef<HTMLDivElement>(null);
  const activeHandleRef = useRef<'start' | 'end' | null>(null);

  const parsedStart = startStr.trim() === '' ? 0 : Number(startStr);
  const parsedEnd = endStr.trim() === '' ? duration : Number(endStr);
  const safeStart = Number.isFinite(parsedStart) ? Math.max(0, Math.min(duration, parsedStart)) : 0;
  const safeEnd = Number.isFinite(parsedEnd)
    ? Math.max(safeStart, Math.min(duration, parsedEnd))
    : duration;

  const startPct = (safeStart / duration) * 100;
  const endPct = (safeEnd / duration) * 100;
  const selectedDuration = Math.max(0, safeEnd - safeStart);
  const isTrimmed = safeStart > 0.05 || safeEnd < duration - 0.05;

  const updateFromClientX = (clientX: number, handle: 'start' | 'end') => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const rawTime = ratio * duration;
    const clamped =
      handle === 'start'
        ? clampTrimRange(rawTime, safeEnd, duration, 'start')
        : clampTrimRange(safeStart, rawTime, duration, 'end');
    onChange({
      start: String(clamped.start),
      end: String(clamped.end),
    });
  };

  const handlePointerDown =
    (handle: 'start' | 'end') => (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      activeHandleRef.current = handle;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic capture failures.
      }
      updateFromClientX(event.clientX, handle);
    };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const handle = activeHandleRef.current;
    if (!handle) return;
    updateFromClientX(event.clientX, handle);
  };

  const handlePointerUp = () => {
    activeHandleRef.current = null;
  };

  const handleKeyDown =
    (handle: 'start' | 'end') => (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? 2 : 0.5;
      let delta = 0;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') delta = -step;
      else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') delta = step;
      else return;
      event.preventDefault();
      const clamped =
        handle === 'start'
          ? clampTrimRange(safeStart + delta, safeEnd, duration, 'start')
          : clampTrimRange(safeStart, safeEnd + delta, duration, 'end');
      onChange({ start: String(clamped.start), end: String(clamped.end) });
    };

  return (
    <div className="space-y-2 rounded-xl border border-border-subtle bg-subtle/40 p-3">
      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="font-semibold text-primary">
          {formatDuration(safeStart)} – {formatDuration(safeEnd)}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-secondary">
            {isId ? 'Durasi:' : 'Clip:'} {formatDuration(selectedDuration)}
          </span>
          {isTrimmed ? (
            <button
              type="button"
              onClick={() => onChange({ start: '', end: '' })}
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-primary underline underline-offset-2 hover:bg-surface"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      <div ref={trackRef} className="relative flex h-11 items-center select-none">
        <div className="h-2.5 w-full rounded-full border border-ink bg-canvas" />
        <div
          className="pointer-events-none absolute h-2.5 rounded-full bg-highlight"
          style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
        />

        <div
          role="slider"
          tabIndex={0}
          aria-label={isId ? 'Geser titik mulai potong' : 'Trim start handle'}
          aria-valuemin={0}
          aria-valuemax={Number(duration.toFixed(1))}
          aria-valuenow={Number(safeStart.toFixed(1))}
          onPointerDown={handlePointerDown('start')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown('start')}
          style={{ left: `${startPct}%` }}
          className="absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 touch-none cursor-ew-resize items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span className="h-6 w-3 rounded-full border-[1.5px] border-ink bg-cta shadow-sm" />
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label={isId ? 'Geser titik selesai potong' : 'Trim end handle'}
          aria-valuemin={0}
          aria-valuemax={Number(duration.toFixed(1))}
          aria-valuenow={Number(safeEnd.toFixed(1))}
          onPointerDown={handlePointerDown('end')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyDown('end')}
          style={{ left: `${endPct}%` }}
          className="absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 touch-none cursor-ew-resize items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span className="h-6 w-3 rounded-full border-[1.5px] border-ink bg-surface shadow-sm" />
        </div>
      </div>
    </div>
  );
}

export function MediaInputPreview({
  file,
  metadata,
  loading,
  lang,
}: {
  file: File;
  metadata?: MediaMetadata;
  loading: boolean;
  lang: SupportedLang;
}) {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const isId = lang === 'id';

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const showVideo = metadata ? metadata.hasVideo && metadata.format !== 'gif' : file.type.startsWith('video/');
  const showGif = metadata?.format === 'gif' || file.type === 'image/gif';
  const showAudio = metadata ? !metadata.hasVideo && metadata.hasAudio : file.type.startsWith('audio/');

  return (
    <div className="space-y-3 rounded-2xl border-[1.5px] border-ink bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-primary">
          {isId ? 'Pratinjau & Info Media' : 'Media Preview & Info'}
        </h2>
        {loading ? (
          <span className="font-mono text-xs text-secondary">
            {isId ? 'Membaca metadata…' : 'Inspecting…'}
          </span>
        ) : null}
      </div>

      {metadata ? (
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">{metadata.format.toUpperCase()}</Badge>
          {metadata.duration > 0 ? (
            <Badge tone="neutral">{formatDuration(metadata.duration)}</Badge>
          ) : null}
          {metadata.width && metadata.height ? (
            <Badge tone="neutral">{`${metadata.width}×${metadata.height}`}</Badge>
          ) : null}
          {metadata.frameCount ? (
            <Badge tone="neutral">{`${metadata.frameCount} frames`}</Badge>
          ) : null}
          {metadata.videoCodec ? (
            <Badge tone="neutral">{`V: ${metadata.videoCodec.toUpperCase()}`}</Badge>
          ) : null}
          {metadata.legacyFallback ? (
            <Badge tone="beta">LEGACY → FFMPEG.WASM</Badge>
          ) : null}
          {metadata.audioCodec ? (
            <Badge tone="neutral">{`A: ${metadata.audioCodec.toUpperCase()}`}</Badge>
          ) : null}
        </div>
      ) : null}

      {metadata?.legacyFallback ? (
        <p className="text-xs text-secondary">
          {isId
            ? 'Format lawas terdeteksi. Pratinjau browser mungkin tidak tersedia, tetapi konversi berjalan 100% lokal lewat ffmpeg.wasm.'
            : 'Legacy format detected. Browser preview may be unavailable, but conversion runs 100% locally via ffmpeg.wasm.'}
        </p>
      ) : null}

      {previewUrl && showVideo ? (
        <video
          src={previewUrl}
          controls
          playsInline
          preload="metadata"
          className="max-h-72 w-full rounded-lg border border-ink bg-black"
        />
      ) : null}

      {previewUrl && showGif ? (
        <img
          src={previewUrl}
          alt={file.name}
          className="max-h-64 rounded-lg border border-ink object-contain"
        />
      ) : null}

      {previewUrl && showAudio ? (
        <audio src={previewUrl} controls preload="metadata" className="w-full" />
      ) : null}
    </div>
  );
}

export function MediaSettingsPanel({
  toolKind,
  settings,
  onChange,
  selectedPresetId,
  onPresetChange,
  needsFfmpeg,
  ffmpegCached,
  duration,
  lang,
}: {
  toolKind: MediaToolKind;
  settings: MediaSettingsState;
  onChange: (patch: Partial<MediaSettingsState>) => void;
  selectedPresetId: string;
  onPresetChange: (presetId: string) => void;
  needsFfmpeg: boolean;
  ffmpegCached: boolean;
  duration?: number;
  lang: SupportedLang;
}) {
  const isId = lang === 'id';

  return (
    <div className="space-y-4 text-sm">
      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <CustomSelect
          label="Preset"
          value={selectedPresetId}
          onChange={onPresetChange}
          options={[
            { value: '', label: isId ? 'Manual (tanpa preset)' : 'Manual (no preset)' },
            ...PRESETS.filter((p) => p.outputFormat === 'mp4').map((p) => ({
              value: p.id,
              label: p.label[lang],
            })),
          ]}
        />
      ) : null}

      {toolKind === 'video-compress' ||
      toolKind === 'video-convert' ||
      toolKind === 'gif-to-video' ? (
        <CustomSelect<MediaFormat>
          label={isId ? 'Format Output' : 'Output Format'}
          value={settings.outputFormat}
          onChange={(fmt) => onChange({ outputFormat: fmt })}
          options={videoFormats.map((fmt) => ({
            value: fmt,
            label: fmt.toUpperCase(),
          }))}
        />
      ) : null}

      {toolKind === 'audio' ? (
        <CustomSelect<MediaFormat>
          label={isId ? 'Format Audio' : 'Audio Format'}
          value={settings.outputFormat}
          onChange={(fmt) => onChange({ outputFormat: fmt })}
          options={audioFormats.map((fmt) => ({
            value: fmt,
            label: fmt.toUpperCase(),
            badge:
              fmt === 'wav'
                ? 'Lossless'
                : fmt === 'flac'
                  ? 'Lossless'
                  : fmt === 'mp3'
                    ? 'Universal'
                    : undefined,
            description:
              fmt === 'wav'
                ? isId
                  ? 'Kualitas asli tanpa kompresi'
                  : 'Uncompressed original quality'
                : fmt === 'flac'
                  ? isId
                    ? 'Lossless terkompresi (komponen tambahan)'
                    : 'Compressed lossless (extra component)'
                  : fmt === 'm4a'
                    ? 'AAC / Opus'
                    : fmt === 'ogg'
                      ? 'Opus'
                      : fmt === 'aac'
                        ? 'ADTS'
                        : isId
                          ? 'Cocok untuk semua pemutar (komponen tambahan)'
                          : 'Plays everywhere (extra component)',
          }))}
        />
      ) : null}

      {needsFfmpeg ? (
        <AlertBanner tone="info">
          {ffmpegCached
            ? isId
              ? 'Menggunakan mesin lokal ffmpeg.wasm (sudah di-cache untuk offline, terverifikasi SHA-256).'
              : 'Uses the local ffmpeg.wasm engine (cached offline and SHA-256 verified).'
            : isId
              ? 'Konversi ini memakai mesin single-thread ffmpeg.wasm (unduhan sekali ~7 MB, ~31 MB terkompresi terbuka, terverifikasi SHA-256, lalu di-cache untuk offline). File Anda tetap 100% di perangkat.'
              : 'This conversion uses single-thread ffmpeg.wasm (one-time ~7 MB download, ~31 MB unpacked, SHA-256 verified, cached offline). Your files never leave your device.'}
          {!ffmpegCached && isDataSaverOrSlowConnection()
            ? isId
              ? ' Mode Hemat Data / jaringan lambat terdeteksi — disarankan memakai Wi-Fi untuk unduhan awal.'
              : ' Data Saver or slow network detected — Wi-Fi is recommended for this one-time download.'
            : ''}
        </AlertBanner>
      ) : null}

      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <>
          <label className="flex items-center gap-2.5 text-xs font-semibold text-primary">
            <input
              type="checkbox"
              className="size-4 rounded border-ink accent-cta"
              checked={settings.useTargetSize}
              onChange={(e) => onChange({ useTargetSize: e.target.checked })}
            />
            {isId ? 'Kompres ke target ukuran (MB)' : 'Compress to target size (MB)'}
          </label>

          {settings.useTargetSize ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-secondary">Target max (MB)</span>
              <input
                type="number"
                min={0.5}
                max={2000}
                step={0.5}
                value={settings.targetMb}
                onChange={(e) => onChange({ targetMb: Math.max(0.5, Number(e.target.value) || 20) })}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
              />
            </label>
          ) : (
            <CustomSelect
              label={isId ? 'Kualitas Video' : 'Video Quality'}
              value={settings.quality}
              onChange={(val) => onChange({ quality: val as '' | MediaQualityPreset })}
              options={[
                {
                  value: '',
                  label: isId ? 'Asli / Proses cepat' : 'Original / Fast remux',
                },
                { value: 'high', label: isId ? 'Tinggi' : 'High' },
                { value: 'medium', label: isId ? 'Sedang' : 'Medium' },
                { value: 'low', label: isId ? 'Rendah' : 'Low' },
                { value: 'very-low', label: isId ? 'Sangat rendah' : 'Very low' },
              ]}
            />
          )}
        </>
      ) : null}

      {toolKind === 'video-compress' ||
      toolKind === 'video-convert' ||
      toolKind === 'gif-to-video' ? (
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <CustomSelect
            label={isId ? 'Tinggi maks' : 'Max height'}
            value={settings.maxHeight}
            onChange={(val) => onChange({ maxHeight: val })}
            options={[
              { value: '', label: isId ? 'Asli' : 'Original' },
              ...(toolKind === 'gif-to-video' ? [] : [{ value: '1080', label: '1080p' }]),
              { value: '720', label: '720p' },
              { value: '480', label: '480p' },
              ...(toolKind === 'gif-to-video' ? [] : [{ value: '360', label: '360p' }]),
            ]}
          />
          <CustomSelect
            label={isId ? 'Putar' : 'Rotate'}
            value={String(settings.rotation)}
            onChange={(val) => onChange({ rotation: Number(val) as 0 | 90 | 180 | 270 })}
            options={[
              { value: '0', label: '0°' },
              { value: '90', label: '90°' },
              { value: '180', label: '180°' },
              { value: '270', label: '270°' },
            ]}
          />
        </div>
      ) : null}

      {toolKind === 'video-to-gif' ? (
        <>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <CustomSelect
              label="FPS"
              value={String(settings.gifFps)}
              onChange={(val) => onChange({ gifFps: Number(val) })}
              options={[
                { value: '5', label: '5 fps' },
                { value: '10', label: '10 fps' },
                { value: '15', label: '15 fps' },
              ]}
            />
            <CustomSelect
              label={isId ? 'Lebar maks' : 'Max width'}
              value={String(settings.gifMaxWidth)}
              onChange={(val) => onChange({ gifMaxWidth: Number(val) })}
              options={[
                { value: '320', label: '320px' },
                { value: '480', label: '480px' },
                { value: '640', label: '640px' },
              ]}
            />
          </div>
          <CustomSelect
            label={isId ? 'Putar' : 'Rotate'}
            value={String(settings.rotation)}
            onChange={(val) => onChange({ rotation: Number(val) as 0 | 90 | 180 | 270 })}
            options={[
              { value: '0', label: '0°' },
              { value: '90', label: '90°' },
              { value: '180', label: '180°' },
              { value: '270', label: '270°' },
            ]}
          />
          <p className="text-xs text-secondary">
            {isId
              ? 'Disarankan untuk klip pendek agar ukuran GIF tetap ringan dan hemat RAM.'
              : 'Best for short clips to keep GIF file size and memory usage small.'}
          </p>
        </>
      ) : null}

      {toolKind === 'audio' && settings.outputFormat !== 'wav' && settings.outputFormat !== 'flac' ? (
        <CustomSelect
          label={isId ? 'Bitrate Audio' : 'Audio Bitrate'}
          value={settings.audioBitrate}
          onChange={(val) => onChange({ audioBitrate: val })}
          options={[
            { value: '', label: isId ? 'Otomatis' : 'Auto' },
            { value: '192000', label: '192 kbps' },
            { value: '128000', label: '128 kbps' },
            { value: '96000', label: '96 kbps' },
            { value: '64000', label: '64 kbps' },
          ]}
        />
      ) : null}

      {toolKind !== 'gif-to-video' ? (
        <div className="space-y-3">
          {duration && Number.isFinite(duration) && duration > 0.2 ? (
            <TrimScrubber
              duration={duration}
              startStr={settings.start}
              endStr={settings.end}
              onChange={onChange}
              lang={lang}
            />
          ) : null}
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Mulai (detik)' : 'Trim start (s)'}
              </span>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder="0"
                value={settings.start}
                onChange={(e) => onChange({ start: e.target.value })}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Selesai (detik)' : 'Trim end (s)'}
              </span>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder={isId ? 'Akhir' : 'End'}
                value={settings.end}
                onChange={(e) => onChange({ end: e.target.value })}
                className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3.5 py-2 font-mono text-base text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm"
              />
            </label>
          </div>
        </div>
      ) : null}

      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <label className="flex items-center gap-2.5 text-xs font-semibold text-primary">
          <input
            type="checkbox"
            className="size-4 rounded border-ink accent-cta"
            checked={settings.mute}
            onChange={(e) => onChange({ mute: e.target.checked })}
          />
          {isId ? 'Bisukan audio (hapus trek suara)' : 'Mute audio (remove audio track)'}
        </label>
      ) : null}
    </div>
  );
}
