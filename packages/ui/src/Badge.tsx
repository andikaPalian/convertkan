// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ReactNode } from 'react';
import { LockKey } from '@phosphor-icons/react';

export type BadgeTone =
  | 'privacy'
  | 'beta'
  | 'experimental'
  | 'highlight'
  | 'pdf'
  | 'image'
  | 'media'
  | 'office'
  | 'preset'
  | 'neutral';

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASS: Record<BadgeTone, string> = {
  privacy: 'border border-status-privacy text-status-privacy bg-surface',
  beta: 'border border-status-warn text-status-warn bg-surface',
  experimental: 'border border-status-exp text-status-exp bg-surface',
  highlight: 'border-[1.5px] border-[#111111] bg-highlight text-[#111111]',
  pdf: 'border border-ink bg-cat-pdf text-primary font-mono',
  image: 'border border-ink bg-cat-image text-primary font-mono',
  media: 'border border-ink bg-cat-media text-primary font-mono',
  office: 'border border-ink bg-cat-office text-primary font-mono',
  preset: 'border border-ink bg-cat-preset text-primary font-mono',
  neutral: 'border border-subtle bg-subtle text-secondary font-mono',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium leading-snug ${TONE_CLASS[tone]} ${className}`.trim()}
    >
      {tone === 'privacy' ? <LockKey weight="duotone" className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
