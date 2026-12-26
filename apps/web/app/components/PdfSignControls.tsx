// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUUpLeft, Eraser, UploadSimple } from '@phosphor-icons/react';
import { CustomSelect } from './CustomSelect';
import type { SupportedLang } from '../lib/i18n';

export interface PdfSignUiState {
  sourceMode: 'draw' | 'upload';
  inkColor: '#111111' | '#1D4ED8';
  pageTarget: 'last' | 'first' | 'all';
  position: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'center';
  widthPct: number;
  includeDate: boolean;
  dateText: string;
  signaturePngBytes: Uint8Array | null;
}

export function defaultPdfSignState(lang: SupportedLang): PdfSignUiState {
  const formatted = new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
  return {
    sourceMode: 'draw',
    inkColor: '#111111',
    pageTarget: 'last',
    position: 'bottom-right',
    widthPct: 26,
    includeDate: false,
    dateText: formatted,
    signaturePngBytes: null,
  };
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function PdfSignControls({
  lang,
  state,
  onChange,
}: {
  lang: SupportedLang;
  state: PdfSignUiState;
  onChange: (next: PdfSignUiState) => void;
}) {
  const isId = lang === 'id';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const strokesRef = useRef<Array<{ color: string; points: Array<{ x: number; y: number }> }>>([]);
  const activeStrokeRef = useRef<{ color: string; points: Array<{ x: number; y: number }> } | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);

  useEffect(() => {
    return () => {
      if (uploadPreview) URL.revokeObjectURL(uploadPreview);
    };
  }, [uploadPreview]);

  const exportCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    onChange({ ...state, signaturePngBytes: dataUrlToBytes(pngUrl) });
  };

  const getCoords = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokesRef.current) {
      const first = stroke.points[0];
      if (!first) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      if (stroke.points.length === 1) {
        ctx.lineTo(first.x + 0.1, first.y + 0.1);
      } else {
        for (let i = 1; i < stroke.points.length; i += 1) {
          const pt = stroke.points[i]!;
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
    }
  };

  useEffect(() => {
    if (state.sourceMode === 'draw') {
      redrawCanvas();
    }
  }, [state.sourceMode]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors.
    }
    activePointerIdRef.current = event.pointerId;
    drawingRef.current = true;
    const { x, y } = getCoords(event);
    activeStrokeRef.current = { color: state.inkColor, points: [{ x, y }] };
    ctx.strokeStyle = state.inkColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || activePointerIdRef.current !== event.pointerId) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(event);
    activeStrokeRef.current?.points.push({ x, y });
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || activePointerIdRef.current !== event.pointerId) return;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      if (finished.points.length === 1) {
        const ctx = canvasRef.current?.getContext('2d');
        const pt = finished.points[0]!;
        if (ctx) {
          ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
          ctx.stroke();
        }
      }
      strokesRef.current.push(finished);
      setStrokeCount(strokesRef.current.length);
      exportCanvas();
    }
  };

  const undoStroke = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    redrawCanvas();
    setStrokeCount(strokesRef.current.length);
    if (strokesRef.current.length > 0) {
      exportCanvas();
    } else {
      onChange({ ...state, signaturePngBytes: null });
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    onChange({ ...state, signaturePngBytes: null });
  };

  const handleUploadImage = async (file: File) => {
    setUploadError(null);
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image file.'));
        el.src = url;
      });
      const maxW = 600;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBytes = dataUrlToBytes(canvas.toDataURL('image/png'));
      canvas.width = 0;
      canvas.height = 0;

      if (uploadPreview) URL.revokeObjectURL(uploadPreview);
      setUploadPreview(url);
      onChange({ ...state, sourceMode: 'upload', signaturePngBytes: pngBytes });
    } catch {
      URL.revokeObjectURL(url);
      setUploadError(
        isId
          ? 'Gambar tanda tangan tidak bisa dibaca. Gunakan file PNG atau JPG yang valid.'
          : 'Could not read that signature image. Please use a valid PNG or JPG file.',
      );
    }
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border-[1.5px] border-ink bg-subtle/60 p-1">
        <button
          type="button"
          aria-pressed={state.sourceMode === 'draw'}
          onClick={() => onChange({ ...state, sourceMode: 'draw' })}
          className={`min-h-11 rounded-lg text-xs font-semibold transition-colors sm:min-h-9 ${
            state.sourceMode === 'draw' ? 'bg-cta text-cta-text' : 'text-primary hover:bg-surface'
          }`}
        >
          {isId ? 'Gambar Tangan' : 'Draw Signature'}
        </button>
        <button
          type="button"
          aria-pressed={state.sourceMode === 'upload'}
          onClick={() => onChange({ ...state, sourceMode: 'upload' })}
          className={`min-h-11 rounded-lg text-xs font-semibold transition-colors sm:min-h-9 ${
            state.sourceMode === 'upload' ? 'bg-cta text-cta-text' : 'text-primary hover:bg-surface'
          }`}
        >
          {isId ? 'Upload Gambar' : 'Upload Image'}
        </button>
      </div>

      {state.sourceMode === 'draw' ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border-[1.5px] border-ink bg-white">
            <canvas
              ref={canvasRef}
              width={560}
              height={180}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-44 w-full touch-none cursor-crosshair sm:h-36"
              aria-label={isId ? 'Area gambar tanda tangan' : 'Signature drawing pad'}
            />
            {strokeCount === 0 ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-neutral-600">
                {isId ? 'Goreskan tanda tangan di sini' : 'Draw your signature here'}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { hex: '#111111', label: isId ? 'Hitam' : 'Black' },
                  { hex: '#1D4ED8', label: isId ? 'Biru' : 'Navy' },
                ] as const
              ).map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  aria-pressed={state.inkColor === color.hex}
                  onClick={() => onChange({ ...state, inkColor: color.hex })}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold sm:min-h-8 sm:px-2.5 sm:py-1 ${
                    state.inkColor === color.hex
                      ? 'border-ink bg-subtle text-primary'
                      : 'border-border-subtle bg-canvas text-secondary'
                  }`}
                >
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: color.hex }}
                    aria-hidden="true"
                  />
                  {color.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={strokeCount === 0}
                onClick={undoStroke}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary disabled:opacity-40 sm:min-h-8 sm:px-2 sm:py-1"
              >
                <ArrowUUpLeft weight="bold" className="size-3.5" aria-hidden="true" />
                {isId ? 'Urungkan' : 'Undo'}
              </button>
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary sm:min-h-8 sm:px-2 sm:py-1"
              >
                <Eraser weight="duotone" className="size-3.5" aria-hidden="true" />
                {isId ? 'Hapus' : 'Clear'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/60 bg-subtle/40 p-4 text-center text-xs font-semibold text-primary hover:border-ink hover:bg-subtle/70">
            <UploadSimple weight="duotone" className="size-5" aria-hidden="true" />
            <span>
              {isId
                ? 'Pilih foto/PNG tanda tangan (latar transparan disarankan)'
                : 'Choose a signature PNG/JPG image'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void handleUploadImage(picked);
                e.target.value = '';
              }}
            />
          </label>
          {uploadError ? (
            <p role="alert" className="text-xs font-medium text-status-error">
              {uploadError}
            </p>
          ) : null}
          {uploadPreview ? (
            <div className="flex items-center justify-center rounded-xl border border-border-subtle bg-white p-2">
              <img src={uploadPreview} alt="Signature preview" className="max-h-20 object-contain" />
            </div>
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <CustomSelect<'last' | 'first' | 'all'>
          label={isId ? 'Halaman' : 'Page'}
          value={state.pageTarget}
          onChange={(val) => onChange({ ...state, pageTarget: val })}
          options={[
            { value: 'last', label: isId ? 'Terakhir' : 'Last page' },
            { value: 'first', label: isId ? 'Pertama' : 'First page' },
            { value: 'all', label: isId ? 'Semua' : 'All pages' },
          ]}
        />
        <CustomSelect<'bottom-right' | 'bottom-left' | 'bottom-center' | 'center'>
          label={isId ? 'Posisi' : 'Position'}
          value={state.position}
          onChange={(val) => onChange({ ...state, position: val })}
          options={[
            { value: 'bottom-right', label: isId ? 'Bawah kanan' : 'Bottom right' },
            { value: 'bottom-left', label: isId ? 'Bawah kiri' : 'Bottom left' },
            { value: 'bottom-center', label: isId ? 'Bawah tengah' : 'Bottom center' },
            { value: 'center', label: isId ? 'Tengah' : 'Center' },
          ]}
        />
      </div>

      <label className="block space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-secondary">
            {isId ? 'Ukuran tanda tangan' : 'Signature width'}
          </span>
          <span className="font-mono text-xs font-bold text-primary">{state.widthPct}%</span>
        </div>
        <input
          type="range"
          min={14}
          max={48}
          value={state.widthPct}
          onChange={(e) => onChange({ ...state, widthPct: Number(e.target.value) })}
          className="w-full"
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
          {isId ? 'Tambahkan tanggal di bawah tanda tangan' : 'Add date below signature'}
        </label>
        {state.includeDate ? (
          <input
            type="text"
            aria-label={isId ? 'Teks tanggal' : 'Date text'}
            value={state.dateText}
            onChange={(e) => onChange({ ...state, dateText: e.target.value })}
            className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-canvas px-3 py-1.5 text-base text-primary sm:text-xs"
          />
        ) : null}
      </div>

      <p className="text-[11px] leading-relaxed text-secondary">
        {isId
          ? 'Tanda tangan ini berupa gambar visual pada PDF (bukan e-Meterai atau sertifikat digital kriptografis).'
          : 'This adds a visual signature image to the PDF (not a cryptographic certificate).'}
      </p>
    </div>
  );
}
