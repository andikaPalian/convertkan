// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowsLeftRight } from '@phosphor-icons/react';

export interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel: string;
  afterLabel: string;
  alt?: string;
  hint?: string;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel,
  afterLabel,
  alt = 'Comparison preview',
  hint,
}: BeforeAfterSliderProps) {
  const [percent, setPercent] = useState(50);
  const [interacted, setInteracted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingPointerIdRef = useRef<number | null>(null);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setInteracted(true);
    setPercent(Math.round(next));
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    draggingPointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors.
    }
    updateFromClientX(event.clientX);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current !== event.pointerId) return;
    updateFromClientX(event.clientX);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingPointerIdRef.current === event.pointerId) {
      draggingPointerIdRef.current = null;
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-secondary">
        <span>{beforeLabel}</span>
        <span>{afterLabel}</span>
      </div>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="relative overflow-hidden rounded-xl border-[1.5px] border-ink bg-subtle touch-pan-y select-none has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus"
      >
        <img src={afterUrl} alt={alt} draggable={false} className="block max-h-[360px] w-full object-contain" />
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img src={beforeUrl} alt="" draggable={false} className="block h-full max-h-[360px] w-full object-contain" />
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{ left: `${percent}%` }}
          aria-hidden="true"
        >
          <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface text-primary shadow-md sm:size-9">
            <ArrowsLeftRight weight="bold" className="size-4" aria-hidden="true" />
          </span>
        </div>
        {hint && !interacted ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border border-ink/40 bg-surface/90 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-primary shadow-sm"
          >
            {hint}
          </span>
        ) : null}
        <input
          type="range"
          min={0}
          max={100}
          value={percent}
          aria-label="Compare before and after"
          onChange={(event) => {
            setInteracted(true);
            setPercent(Number(event.target.value));
          }}
          className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </div>
    </div>
  );
}
