// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useState } from 'react';
import { ArrowsLeftRight } from '@phosphor-icons/react';

export interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel: string;
  afterLabel: string;
  alt?: string;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel,
  afterLabel,
  alt = 'Comparison preview',
}: BeforeAfterSliderProps) {
  const [percent, setPercent] = useState(50);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-secondary">
        <span>{beforeLabel}</span>
        <span>{afterLabel}</span>
      </div>
      <div className="relative overflow-hidden rounded-xl border-[1.5px] border-ink bg-subtle select-none has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus">
        <img src={afterUrl} alt={alt} className="block max-h-[360px] w-full object-contain" />
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img src={beforeUrl} alt="" className="block max-h-[360px] w-full object-contain" />
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{ left: `${percent}%` }}
          aria-hidden="true"
        >
          <span className="absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface text-primary shadow-md">
            <ArrowsLeftRight weight="bold" className="size-4" aria-hidden="true" />
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={percent}
          aria-label="Compare before and after"
          onChange={(event) => setPercent(Number(event.target.value))}
          className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
      </div>
    </div>
  );
}
