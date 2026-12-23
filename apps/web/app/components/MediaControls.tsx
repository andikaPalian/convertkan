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
    <div className="space-y-3 text-sm">
      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-secondary">Preset</span>
          <select
            value={selectedPresetId}
            onChange={(e) => onPresetChange(e.target.value)}
            className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
          >
            <option value="">{isId ? 'Manual (tanpa preset)' : 'Manual (no preset)'}</option>
            {PRESETS.filter((p) => p.outputFormat === 'mp4').map((p) => (
              <option key={p.id} value={p.id}>
                {p.label[lang]}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {toolKind === 'video-compress' ||
      toolKind === 'video-convert' ||
      toolKind === 'gif-to-video' ? (
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Format Output' : 'Output Format'}
          </span>
          <select
            value={settings.outputFormat}
            onChange={(e) => onChange({ outputFormat: e.target.value as MediaFormat })}
            className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
          >
            {videoFormats.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {toolKind === 'audio' ? (
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Format Audio' : 'Audio Format'}
          </span>
          <select
            value={settings.outputFormat}
            onChange={(e) => onChange({ outputFormat: e.target.value as MediaFormat })}
            className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
          >
            {audioFormats.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt === 'wav'
                  ? 'WAV (PCM Lossless)'
                  : fmt === 'flac'
                    ? 'FLAC (Lossless · ffmpeg.wasm)'
                    : fmt === 'm4a'
                      ? 'M4A (AAC / Opus)'
                      : fmt === 'ogg'
                        ? 'OGG (Opus)'
                        : fmt === 'aac'
                          ? 'AAC (ADTS)'
                          : 'MP3 (ffmpeg.wasm)'}
              </option>
            ))}
          </select>
        </label>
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
        </AlertBanner>
      ) : null}

      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <>
          <label className="flex items-center gap-2 text-xs font-semibold text-primary">
            <input
              type="checkbox"
              checked={settings.useTargetSize}
              onChange={(e) => onChange({ useTargetSize: e.target.checked })}
            />
            {isId ? 'Kompres ke target ukuran (MB)' : 'Compress to target size (MB)'}
          </label>

          {settings.useTargetSize ? (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-secondary">Target max (MB)</span>
              <input
                type="number"
                min={0.5}
                max={2000}
                step={0.5}
                value={settings.targetMb}
                onChange={(e) => onChange({ targetMb: Math.max(0.5, Number(e.target.value) || 20) })}
                className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
              />
            </label>
          ) : (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Kualitas Video' : 'Video Quality'}
              </span>
              <select
                value={settings.quality}
                onChange={(e) => onChange({ quality: e.target.value as '' | MediaQualityPreset })}
                className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
              >
                <option value="">
                  {isId ? 'Asli / Remux cepat (jika kompatibel)' : 'Original / Fast remux (when compatible)'}
                </option>
                <option value="high">{isId ? 'Tinggi' : 'High'}</option>
                <option value="medium">{isId ? 'Sedang' : 'Medium'}</option>
                <option value="low">{isId ? 'Rendah' : 'Low'}</option>
                <option value="very-low">{isId ? 'Sangat rendah' : 'Very low'}</option>
              </select>
            </label>
          )}
        </>
      ) : null}

      {toolKind === 'video-compress' ||
      toolKind === 'video-convert' ||
      toolKind === 'gif-to-video' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-secondary">
              {isId ? 'Tinggi maks' : 'Max height'}
            </span>
            <select
              value={settings.maxHeight}
              onChange={(e) => onChange({ maxHeight: e.target.value })}
              className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
            >
              <option value="">{isId ? 'Asli' : 'Original'}</option>
              {toolKind === 'gif-to-video' ? null : <option value="1080">1080p</option>}
              <option value="720">720p</option>
              <option value="480">480p</option>
              {toolKind === 'gif-to-video' ? null : <option value="360">360p</option>}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-secondary">
              {isId ? 'Putar' : 'Rotate'}
            </span>
            <select
              value={settings.rotation}
              onChange={(e) => onChange({ rotation: Number(e.target.value) as 0 | 90 | 180 | 270 })}
              className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
            >
              <option value={0}>0°</option>
              <option value={90}>90°</option>
              <option value={180}>180°</option>
              <option value={270}>270°</option>
            </select>
          </label>
        </div>
      ) : null}

      {toolKind === 'video-to-gif' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-secondary">FPS</span>
              <select
                value={settings.gifFps}
                onChange={(e) => onChange({ gifFps: Number(e.target.value) })}
                className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
              >
                <option value={5}>5 fps</option>
                <option value={10}>10 fps</option>
                <option value={15}>15 fps</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-secondary">
                {isId ? 'Lebar maks' : 'Max width'}
              </span>
              <select
                value={settings.gifMaxWidth}
                onChange={(e) => onChange({ gifMaxWidth: Number(e.target.value) })}
                className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
              >
                <option value={320}>320px</option>
                <option value={480}>480px</option>
                <option value={640}>640px</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-secondary">
              {isId ? 'Putar' : 'Rotate'}
            </span>
            <select
              value={settings.rotation}
              onChange={(e) => onChange({ rotation: Number(e.target.value) as 0 | 90 | 180 | 270 })}
              className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
            >
              <option value={0}>0°</option>
              <option value={90}>90°</option>
              <option value={180}>180°</option>
              <option value={270}>270°</option>
            </select>
          </label>
          <p className="text-xs text-secondary">
            {isId
              ? 'Disarankan untuk klip pendek agar ukuran GIF tetap ringan dan hemat RAM.'
              : 'Best for short clips to keep GIF file size and memory usage small.'}
          </p>
        </>
      ) : null}

      {toolKind === 'audio' && settings.outputFormat !== 'wav' && settings.outputFormat !== 'flac' ? (
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Bitrate Audio' : 'Audio Bitrate'}
          </span>
          <select
            value={settings.audioBitrate}
            onChange={(e) => onChange({ audioBitrate: e.target.value })}
            className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-sm text-primary"
          >
            <option value="">{isId ? 'Otomatis' : 'Auto'}</option>
            <option value="192000">192 kbps</option>
            <option value="128000">128 kbps</option>
            <option value="96000">96 kbps</option>
            <option value="64000">64 kbps</option>
          </select>
        </label>
      ) : null}

      {toolKind !== 'gif-to-video' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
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
              className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
            />
          </label>
          <label className="block space-y-1">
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
              className="w-full rounded-lg border border-ink bg-canvas px-3 py-2 font-mono text-sm text-primary"
            />
          </label>
        </div>
      ) : null}

      {toolKind === 'video-compress' || toolKind === 'video-convert' ? (
        <label className="flex items-center gap-2 text-xs font-semibold text-primary">
          <input
            type="checkbox"
            checked={settings.mute}
            onChange={(e) => onChange({ mute: e.target.checked })}
          />
          {isId ? 'Bisukan audio (hapus trek suara)' : 'Mute audio (remove audio track)'}
        </label>
      ) : null}
    </div>
  );
}
