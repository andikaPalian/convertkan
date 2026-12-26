// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useState } from 'react';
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
  lang,
}: {
  toolKind: MediaToolKind;
  settings: MediaSettingsState;
  onChange: (patch: Partial<MediaSettingsState>) => void;
  selectedPresetId: string;
  onPresetChange: (presetId: string) => void;
  needsFfmpeg: boolean;
  ffmpegCached: boolean;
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
