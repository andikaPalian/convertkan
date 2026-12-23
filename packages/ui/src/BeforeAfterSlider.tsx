// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useState } from 'react';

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
      <div className="relative overflow-hidden rounded-xl border-[1.5px] border-ink bg-subtle select-none">
        <img src={afterUrl} alt={alt} className="block max-h-[360px] w-full object-contain" />
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img src={beforeUrl} alt="" className="block max-h-[360px] w-full object-contain" />
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-ink"
          style={{ left: `${percent}%` }}
          aria-hidden="true"
        />
        <input
          type="range"
          min={0}
          max={100}
          value={percent}
          aria-label="Compare before and after"
          onChange={(event) => setPercent(Number(event.target.value))}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
    </div>
  );
}
