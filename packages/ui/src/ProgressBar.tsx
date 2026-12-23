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
        className="h-2 w-full overflow-hidden rounded-full border border-ink bg-surface"
      >
        <div
          className={`h-full transition-all duration-150 ease-out ${
            clamped === 100 ? 'bg-status-privacy' : 'bg-cta'
          }`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
