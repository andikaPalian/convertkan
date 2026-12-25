// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export interface ProgressBarProps {
  value: number;
  label?: string;
}

export function ProgressBar({ value, label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="space-y-1.5">
      {label ? (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-secondary">{label}</span>
          <span className="font-mono font-semibold text-primary">{clamped}%</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative h-2 w-full overflow-hidden rounded-full border border-border-subtle bg-subtle"
      >
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            clamped === 100 ? 'bg-status-privacy' : 'bg-cta'
          }`}
          style={{ transform: `scaleX(${clamped / 100})` }}
        />
        {clamped > 0 && clamped < 100 ? (
          <span
            aria-hidden="true"
            className="progress-sheen pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          />
        ) : null}
      </div>
    </div>
  );
}
