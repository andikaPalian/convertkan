// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  watermarkCssColor,
  type RasterOutputFormat,
  type WatermarkColor,
  type WatermarkPattern,
} from '@convertkan/converters';
import { CustomSelect } from './CustomSelect';
import type { SupportedLang } from '../lib/i18n';

export interface WatermarkUiState {
  text: string;
  includeDate: boolean;
  dateLabel: string;
  pattern: WatermarkPattern;
  color: WatermarkColor;
  opacity: number;
  outputFormat: Exclude<RasterOutputFormat, 'avif'>;
  stripMetadata: boolean;
}

export function formatTodayLabel(lang: SupportedLang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function defaultWatermarkState(
  lang: SupportedLang,
  mode: 'id' | 'pdf',
): WatermarkUiState {
  const isId = lang === 'id';
  return {
    text: isId
      ? mode === 'id'
        ? 'HANYA UNTUK KEPERLUAN VERIFIKASI'
        : 'HANYA UNTUK VERIFIKASI'
      : mode === 'id'
        ? 'FOR VERIFICATION ONLY'
        : 'CONFIDENTIAL COPY',
    includeDate: mode === 'id',
    dateLabel: formatTodayLabel(lang),
    pattern: mode === 'id' ? 'tiled' : 'diagonal',
    color: 'slate',
    opacity: mode === 'id' ? 0.32 : 0.25,
    outputFormat: 'jpg',
    stripMetadata: true,
  };
}

const PURPOSE_CHIPS_ID = [
  'Verifikasi Bank',
  'Lamaran Kerja',
  'Daftar SSCASN/CPNS',
  'Sewa / Kontrak',
  'Pendaftaran Akun',
];

const PURPOSE_CHIPS_EN = [
  'Bank Verification',
  'Job Application',
  'Government Portal',
  'Rental / Lease',
  'Account KYC',
];

const COLOR_OPTIONS: Array<{ id: WatermarkColor; en: string; idLabel: string; swatch: string }> = [
  { id: 'slate', en: 'Slate', idLabel: 'Abu', swatch: '#59616B' },
  { id: 'red', en: 'Red', idLabel: 'Merah', swatch: '#C72424' },
  { id: 'black', en: 'Dark', idLabel: 'Gelap', swatch: '#141414' },
  { id: 'white', en: 'White', idLabel: 'Putih', swatch: '#FAFAFA' },
];

export function WatermarkControls({
  lang,
  mode,
  state,
  onChange,
}: {
  lang: SupportedLang;
  mode: 'id' | 'pdf';
  state: WatermarkUiState;
  onChange: (next: WatermarkUiState) => void;
}) {
  const isId = lang === 'id';
  const chips = isId ? PURPOSE_CHIPS_ID : PURPOSE_CHIPS_EN;
  const subtext = state.includeDate ? state.dateLabel.trim() : '';
  const previewColor = watermarkCssColor(state.color, Math.min(0.85, state.opacity));
  const isLightWatermark = state.color === 'white';

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Template cepat keperluan' : 'Quick purpose templates'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() =>
                onChange({
                  ...state,
                  text: isId
                    ? `HANYA UNTUK KEPERLUAN ${chip.toUpperCase()}`
                    : `FOR ${chip.toUpperCase()} ONLY`,
                })
              }
              className="inline-flex min-h-10 items-center rounded-full border border-ink bg-subtle px-3 py-1.5 text-[11px] font-semibold text-primary transition-all duration-150 ease-out hover:bg-highlight hover:text-[#111111] active:scale-[0.98] sm:min-h-8 sm:px-2.5 sm:py-1"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Teks watermark' : 'Watermark text'}
        </span>
        <input
          type="text"
          value={state.text}
          onChange={(e) => onChange({ ...state, text: e.target.value })}
          className="min-h-11 w-full rounded-lg border border-ink bg-canvas px-3 py-2 text-base text-primary sm:text-sm"
        />
      </label>

      <div className="space-y-2">
        <label className="flex items-center gap-2.5 text-xs font-semibold text-primary">
          <input
            type="checkbox"
            className="size-4 rounded border-ink accent-cta"
            checked={state.includeDate}
            onChange={(e) => onChange({ ...state, includeDate: e.target.checked })}
          />
          {isId ? 'Sertakan tanggal' : 'Include date'}
        </label>
        {state.includeDate ? (
          <input
            type="text"
            aria-label={isId ? 'Tanggal watermark' : 'Watermark date'}
            value={state.dateLabel}
            onChange={(e) => onChange({ ...state, dateLabel: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-ink bg-canvas px-3 py-1.5 text-base text-primary sm:text-xs"
          />
        ) : null}
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Pola watermark' : 'Watermark pattern'}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={state.pattern === 'tiled'}
            onClick={() => onChange({ ...state, pattern: 'tiled' })}
            className={`min-h-11 rounded-lg border border-ink px-3 py-2 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98] sm:min-h-9 ${
              state.pattern === 'tiled'
                ? 'bg-cta text-cta-text'
                : 'bg-canvas text-primary hover:bg-subtle'
            }`}
          >
            {isId ? 'Berulang (Anti-Crop)' : 'Tiled (Anti-Crop)'}
          </button>
          <button
            type="button"
            aria-pressed={state.pattern === 'diagonal'}
            onClick={() => onChange({ ...state, pattern: 'diagonal' })}
            className={`min-h-11 rounded-lg border border-ink px-3 py-2 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98] sm:min-h-9 ${
              state.pattern === 'diagonal'
                ? 'bg-cta text-cta-text'
                : 'bg-canvas text-primary hover:bg-subtle'
            }`}
          >
            {isId ? 'Diagonal Tunggal' : 'Single Diagonal'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Warna teks' : 'Text color'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {COLOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={state.color === opt.id}
                onClick={() => onChange({ ...state, color: opt.id })}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-150 ease-out active:scale-[0.98] sm:min-h-8 sm:px-2 sm:py-1 ${
                  state.color === opt.id
                    ? 'border-ink bg-subtle text-primary ring-1 ring-ink'
                    : 'border-border-subtle bg-canvas text-secondary hover:border-ink'
                }`}
              >
                <span
                  className="inline-block size-3 rounded-full border border-ink/50"
                  style={{ backgroundColor: opt.swatch }}
                  aria-hidden="true"
                />
                {isId ? opt.idLabel : opt.en}
              </button>
            ))}
          </div>
        </div>

        <label className="block min-w-0 space-y-1">
          <span className="text-xs font-semibold text-secondary">
            {isId ? `Transparansi: ${Math.round(state.opacity * 100)}%` : `Opacity: ${Math.round(state.opacity * 100)}%`}
          </span>
          <input
            type="range"
            min={15}
            max={70}
            step={1}
            value={Math.round(state.opacity * 100)}
            onChange={(e) => onChange({ ...state, opacity: Number(e.target.value) / 100 })}
            className="w-full"
          />
        </label>
      </div>

      {mode === 'id' ? (
        <CustomSelect<Exclude<RasterOutputFormat, 'avif'>>
          label={isId ? 'Format output gambar' : 'Image output format'}
          value={state.outputFormat}
          onChange={(fmt) => onChange({ ...state, outputFormat: fmt })}
          options={[
            { value: 'jpg', label: 'JPG' },
            { value: 'png', label: 'PNG' },
            { value: 'webp', label: 'WebP' },
          ]}
        />
      ) : null}

      <label className="flex items-center gap-2.5 text-xs font-semibold text-primary">
        <input
          type="checkbox"
          className="size-4 rounded border-ink accent-cta"
          checked={state.stripMetadata}
          onChange={(e) => onChange({ ...state, stripMetadata: e.target.checked })}
        />
        {isId ? 'Hapus info lokasi & kamera (EXIF / info PDF)' : 'Remove location & camera info (EXIF / PDF)'}
      </label>

      <div className="space-y-1">
        <span className="text-xs font-semibold text-secondary">
          {isId ? 'Pratinjau posisi watermark' : 'Watermark layout preview'}
        </span>
        <div
          className={`relative h-28 overflow-hidden rounded-xl border border-ink p-3 ${
            isLightWatermark ? 'bg-[#2C2D30]' : 'bg-subtle'
          }`}
          aria-hidden="true"
        >
          <div className="space-y-2 opacity-30">
            <div className={`h-2.5 w-2/5 rounded ${isLightWatermark ? 'bg-white/60' : 'bg-ink/40'}`} />
            <div className={`h-2 w-3/5 rounded ${isLightWatermark ? 'bg-white/50' : 'bg-ink/30'}`} />
            <div className={`h-2 w-1/2 rounded ${isLightWatermark ? 'bg-white/50' : 'bg-ink/30'}`} />
          </div>
          {state.pattern === 'tiled' ? (
            <div className="pointer-events-none absolute inset-[-40%] grid -rotate-[25deg] grid-cols-2 place-items-center gap-x-6 gap-y-5 text-center leading-tight">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} style={{ color: previewColor }} className="whitespace-nowrap">
                  <div className="text-[10px] font-bold tracking-wide">
                    {state.text.trim() || (isId ? 'WATERMARK' : 'WATERMARK')}
                  </div>
                  {subtext ? <div className="text-[8px] font-semibold">{subtext}</div> : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-0 flex -rotate-[25deg] flex-col items-center justify-center text-center leading-tight">
              <div style={{ color: previewColor }} className="max-w-[90%] truncate text-sm font-extrabold tracking-wide">
                {state.text.trim() || 'WATERMARK'}
              </div>
              {subtext ? (
                <div style={{ color: previewColor }} className="text-[10px] font-semibold">
                  {subtext}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
