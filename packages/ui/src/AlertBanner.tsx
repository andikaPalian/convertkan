// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ReactNode } from 'react';
import { Flask, Info, Warning, XCircle } from '@phosphor-icons/react';

export type AlertTone = 'info' | 'warn' | 'experimental' | 'error';

export interface AlertBannerProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const TONE_BORDER: Record<AlertTone, string> = {
  info: 'border-l-focus',
  warn: 'border-l-status-warn',
  experimental: 'border-l-status-exp',
  error: 'border-l-status-error',
};

const TONE_ICON = {
  info: Info,
  warn: Warning,
  experimental: Flask,
  error: XCircle,
};

export function AlertBanner({
  tone = 'info',
  title,
  children,
  className = '',
}: AlertBannerProps) {
  const Icon = TONE_ICON[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-xl border border-ink border-l-4 bg-surface p-4 text-sm text-primary ${TONE_BORDER[tone]} ${className}`.trim()}
    >
      <Icon weight="duotone" className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="mb-1 font-semibold text-primary">{title}</p> : null}
        <div className="text-secondary">{children}</div>
      </div>
    </div>
  );
}
