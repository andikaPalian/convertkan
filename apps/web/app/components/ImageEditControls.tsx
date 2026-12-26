// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowCounterClockwise,
  ArrowClockwise,
  CaretDown,
  FlipHorizontal,
  FlipVertical,
} from '@phosphor-icons/react';
import type { ImageCropRect, RasterOutputFormat } from '@convertkan/converters';
import type { SupportedLang } from '../lib/i18n';

export interface ImageEditUiState {
  rotate: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  crop: ImageCropRect;
  outputFormat: Exclude<RasterOutputFormat, 'avif'>;
  quality: number;
}

export function defaultImageEditState(): ImageEditUiState {
  return {
    rotate: 0,
    flipHorizontal: false,
    flipVertical: false,
    crop: { xPct: 0, yPct: 0, widthPct: 100, heightPct: 100 },
    outputFormat: 'jpg',
    quality: 90,
  };
}

function applyAspectPreset(
  ratio: number | null,
  naturalW: number,
  naturalH: number,
): ImageCropRect {
  if (!ratio || !naturalW || !naturalH) {
    return { xPct: 0, yPct: 0, widthPct: 100, heightPct: 100 };
  }
  const current = naturalW / naturalH;
  if (current > ratio) {
    const wPct = Math.max(10, Math.min(100, Math.round((ratio / current) * 100)));
    return { xPct: Math.round((100 - wPct) / 2), yPct: 0, widthPct: wPct, heightPct: 100 };
  }
  const hPct = Math.max(10, Math.min(100, Math.round((current / ratio) * 100)));
  return { xPct: 0, yPct: Math.round((100 - hPct) / 2), widthPct: 100, heightPct: hPct };
}

export function ImageEditControls({
  lang,
  state,
  onChange,
  previewFile,
}: {
  lang: SupportedLang;
  state: ImageEditUiState;
  onChange: (next: ImageEditUiState) => void;
  previewFile?: File;
}) {
  const isId = lang === 'id';
  const [previewUrl, setPreviewUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const imageBoxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    boxW: number;
    boxH: number;
    initial: ImageCropRect;
  } | null>(null);
  const canDirectCrop = state.rotate === 0 && !state.flipHorizontal && !state.flipVertical;

  useEffect(() => {
    if (!previewFile) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(previewFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [previewFile]);

  const updateCrop = (patch: Partial<ImageCropRect>) => {
    const next = { ...state.crop, ...patch };
    next.xPct = Math.max(0, Math.min(90, next.xPct));
    next.yPct = Math.max(0, Math.min(90, next.yPct));
    next.widthPct = Math.max(10, Math.min(100 - next.xPct, next.widthPct));
    next.heightPct = Math.max(10, Math.min(100 - next.yPct, next.heightPct));
    onChange({ ...state, crop: next });
  };

  const startCropDrag = (
    event: ReactPointerEvent<HTMLElement>,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
  ) => {
    event.stopPropagation();
    const box = imageBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors.
    }
    dragRef.current = {
      pointerId: event.pointerId,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      boxW: rect.width,
      boxH: rect.height,
      initial: { ...state.crop },
    };
  };

  const moveCropDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dxPct = ((event.clientX - drag.startX) / drag.boxW) * 100;
    const dyPct = ((event.clientY - drag.startY) / drag.boxH) * 100;
    const init = drag.initial;
    const minSize = 10;

    let left = init.xPct;
    let top = init.yPct;
    let right = init.xPct + init.widthPct;
    let bottom = init.yPct + init.heightPct;

    if (drag.mode === 'move') {
      left = Math.max(0, Math.min(100 - init.widthPct, init.xPct + dxPct));
      top = Math.max(0, Math.min(100 - init.heightPct, init.yPct + dyPct));
      right = left + init.widthPct;
      bottom = top + init.heightPct;
    } else {
      if (drag.mode === 'nw' || drag.mode === 'sw') {
        left = Math.max(0, Math.min(right - minSize, init.xPct + dxPct));
      }
      if (drag.mode === 'ne' || drag.mode === 'se') {
        right = Math.min(100, Math.max(left + minSize, init.xPct + init.widthPct + dxPct));
      }
      if (drag.mode === 'nw' || drag.mode === 'ne') {
        top = Math.max(0, Math.min(bottom - minSize, init.yPct + dyPct));
      }
      if (drag.mode === 'sw' || drag.mode === 'se') {
        bottom = Math.min(100, Math.max(top + minSize, init.yPct + init.heightPct + dyPct));
      }
    }

    const xPct = Math.round(left);
    const yPct = Math.round(top);
    const widthPct = Math.max(minSize, Math.min(100 - xPct, Math.round(right - left)));
    const heightPct = Math.max(minSize, Math.min(100 - yPct, Math.round(bottom - top)));
    onChange({ ...state, crop: { xPct, yPct, widthPct, heightPct } });
  };

  const endCropDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (dragRef.current && event.pointerId === dragRef.current.pointerId) {
      dragRef.current = null;
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {previewUrl ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-center overflow-hidden rounded-xl border border-ink bg-subtle/60 p-6">
            <div ref={imageBoxRef} className="relative inline-block max-h-56">
              <img
                src={previewUrl}
                alt={isId ? 'Pratinjau edit gambar' : 'Image edit preview'}
                draggable={false}
                onLoad={(e) =>
                  setNaturalSize({
                    w: e.currentTarget.naturalWidth || 1,
                    h: e.currentTarget.naturalHeight || 1,
                  })
                }
                style={{
                  transform: `rotate(${state.rotate}deg) scale(${state.flipHorizontal ? -1 : 1}, ${
                    state.flipVertical ? -1 : 1
                  })`,
                }}
                className="max-h-56 w-auto select-none rounded object-contain transition-transform duration-200"
              />
              {canDirectCrop ? (
                <div
                  data-testid="direct-crop-box"
                  role="group"
                  aria-label={isId ? 'Kotak potong gambar' : 'Image crop box'}
                  onPointerDown={(e) => startCropDrag(e, 'move')}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="absolute cursor-move touch-none select-none border-2 border-highlight shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                  style={{
                    left: `${state.crop.xPct}%`,
                    top: `${state.crop.yPct}%`,
                    width: `${state.crop.widthPct}%`,
                    height: `${state.crop.heightPct}%`,
                  }}
                >
                  {(
                    [
                      { id: 'nw', pos: '-top-5 -left-5 cursor-nwse-resize' },
                      { id: 'ne', pos: '-top-5 -right-5 cursor-nesw-resize' },
                      { id: 'sw', pos: '-bottom-5 -left-5 cursor-nesw-resize' },
                      { id: 'se', pos: '-bottom-5 -right-5 cursor-nwse-resize' },
                    ] as const
                  ).map((corner) => (
                    <span
                      key={corner.id}
                      onPointerDown={(e) => startCropDrag(e, corner.id)}
                      onPointerMove={moveCropDrag}
                      onPointerUp={endCropDrag}
                      onPointerCancel={endCropDrag}
                      aria-hidden="true"
                      className={`absolute flex size-11 touch-none items-center justify-center ${corner.pos}`}
                    >
                      <span className="size-3.5 rounded-full border-[1.5px] border-ink bg-highlight shadow-sm" />
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <p className="text-[11px] text-secondary">
            {canDirectCrop
              ? isId
                ? 'Seret kotak atau sudut pada gambar untuk memotong.'
                : 'Drag the box or corners on the image to crop.'
              : isId
                ? 'Pratinjau potong langsung aktif saat tidak diputar/dibalik.'
                : 'Direct crop preview is active when not rotated or flipped.'}
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-secondary">
          {isId ? 'Putar & balik' : 'Rotate & flip'}
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            aria-label={isId ? 'Putar kiri 90 derajat' : 'Rotate left 90 degrees'}
            onClick={() =>
              onChange({ ...state, rotate: ((state.rotate + 270) % 360) as 0 | 90 | 180 | 270 })
            }
            className="flex min-h-11 items-center justify-center rounded-xl border border-ink bg-canvas text-primary hover:bg-subtle sm:min-h-10"
          >
            <ArrowCounterClockwise weight="bold" className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={isId ? 'Putar kanan 90 derajat' : 'Rotate right 90 degrees'}
            onClick={() =>
              onChange({ ...state, rotate: ((state.rotate + 90) % 360) as 0 | 90 | 180 | 270 })
            }
            className="flex min-h-11 items-center justify-center rounded-xl border border-ink bg-canvas text-primary hover:bg-subtle sm:min-h-10"
          >
            <ArrowClockwise weight="bold" className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={state.flipHorizontal}
            aria-label={isId ? 'Balik horizontal' : 'Flip horizontal'}
            onClick={() => onChange({ ...state, flipHorizontal: !state.flipHorizontal })}
            className={`flex min-h-11 items-center justify-center rounded-xl border border-ink transition-colors sm:min-h-10 ${
              state.flipHorizontal ? 'bg-cta text-cta-text' : 'bg-canvas text-primary hover:bg-subtle'
            }`}
          >
            <FlipHorizontal weight="duotone" className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={state.flipVertical}
            aria-label={isId ? 'Balik vertikal' : 'Flip vertical'}
            onClick={() => onChange({ ...state, flipVertical: !state.flipVertical })}
            className={`flex min-h-11 items-center justify-center rounded-xl border border-ink transition-colors sm:min-h-10 ${
              state.flipVertical ? 'bg-cta text-cta-text' : 'bg-canvas text-primary hover:bg-subtle'
            }`}
          >
            <FlipVertical weight="duotone" className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Potong cepat (Crop)' : 'Quick crop'}
          </span>
          <button
            type="button"
            onClick={() => onChange(defaultImageEditState())}
            className="text-[11px] font-semibold text-secondary underline hover:text-primary"
          >
            Reset
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: isId ? 'Penuh' : 'Full', ratio: null },
            { label: '1:1', ratio: 1 },
            { label: '4:3', ratio: 4 / 3 },
            { label: '16:9', ratio: 16 / 9 },
            { label: '3:4', ratio: 3 / 4 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                const isQuarterTurn = state.rotate === 90 || state.rotate === 270;
                const adjustedRatio =
                  preset.ratio && isQuarterTurn ? 1 / preset.ratio : preset.ratio;
                onChange({
                  ...state,
                  crop: applyAspectPreset(adjustedRatio, naturalSize.w, naturalSize.h),
                });
              }}
              className="inline-flex min-h-10 items-center rounded-full border border-ink bg-surface px-3 py-1.5 font-mono text-[11px] font-semibold text-primary hover:bg-highlight hover:text-[#111111] sm:min-h-8 sm:px-2.5 sm:py-1"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-expanded={fineTuneOpen}
          onClick={() => setFineTuneOpen((prev) => !prev)}
          className="inline-flex min-h-10 w-full items-center justify-between rounded-lg border border-border-subtle bg-subtle/40 px-3 py-1.5 text-xs font-semibold text-secondary transition-colors hover:border-ink hover:text-primary sm:min-h-8"
        >
          <span>{isId ? 'Atur presisi (%)' : 'Fine-tune (%)'}</span>
          <CaretDown
            weight="bold"
            className={`size-3.5 transition-transform duration-150 ${fineTuneOpen ? 'rotate-180 text-primary' : ''}`}
            aria-hidden="true"
          />
        </button>

        {fineTuneOpen ? (
          <div className="grid grid-cols-2 gap-3 pt-1 [&>*]:min-w-0">
            <label className="space-y-1">
              <span className="flex justify-between text-[11px] text-secondary">
                <span>{isId ? 'Kiri' : 'Left'}</span>
                <span className="font-mono">{state.crop.xPct}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={80}
                value={state.crop.xPct}
                onChange={(e) => updateCrop({ xPct: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between text-[11px] text-secondary">
                <span>{isId ? 'Atas' : 'Top'}</span>
                <span className="font-mono">{state.crop.yPct}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={80}
                value={state.crop.yPct}
                onChange={(e) => updateCrop({ yPct: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between text-[11px] text-secondary">
                <span>{isId ? 'Lebar' : 'Width'}</span>
                <span className="font-mono">{state.crop.widthPct}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={100 - state.crop.xPct}
                value={state.crop.widthPct}
                onChange={(e) => updateCrop({ widthPct: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="flex justify-between text-[11px] text-secondary">
                <span>{isId ? 'Tinggi' : 'Height'}</span>
                <span className="font-mono">{state.crop.heightPct}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={100 - state.crop.yPct}
                value={state.crop.heightPct}
                onChange={(e) => updateCrop({ heightPct: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-secondary">
          {isId ? 'Format hasil' : 'Output format'}
        </span>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border-[1.5px] border-ink bg-subtle/60 p-1">
          {(['jpg', 'png', 'webp'] as Array<Exclude<RasterOutputFormat, 'avif'>>).map((fmt) => (
            <button
              key={fmt}
              type="button"
              aria-pressed={state.outputFormat === fmt}
              onClick={() => onChange({ ...state, outputFormat: fmt })}
              className={`min-h-10 rounded-lg font-mono text-xs font-bold uppercase transition-colors sm:min-h-8 ${
                state.outputFormat === fmt
                  ? 'bg-cta text-cta-text'
                  : 'text-primary hover:bg-surface'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
