// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { ArrowClockwise, X } from '@phosphor-icons/react';
import { Button } from '@convertkan/ui';
import { useSwUpdate } from '../lib/pwa-offline';
import type { SupportedLang } from '../lib/i18n';

export function PwaUpdateToast({ lang }: { lang: SupportedLang }) {
  const { updateReady, applyUpdate, dismissUpdate } = useSwUpdate();
  if (!updateReady) return null;

  const isId = lang === 'id';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-20 z-50 flex max-w-sm items-center gap-3 rounded-xl border-[1.5px] border-ink bg-surface p-3.5 shadow-frame sm:bottom-6"
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-primary">
          {isId ? 'Versi baru Convertkan tersedia.' : 'A new version of Convertkan is ready.'}
        </p>
        <p className="mt-0.5 text-[11px] text-secondary">
          {isId
            ? 'Muat ulang untuk memakai pembaruan terbaru.'
            : 'Reload to switch to the latest build.'}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button variant="primary" size="sm" onClick={applyUpdate}>
          <ArrowClockwise weight="bold" className="size-3.5" aria-hidden="true" />
          <span>{isId ? 'Muat Ulang' : 'Reload'}</span>
        </Button>
        <button
          type="button"
          aria-label={isId ? 'Tutup pemberitahuan' : 'Dismiss notification'}
          onClick={dismissUpdate}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border-subtle text-secondary transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
        >
          <X weight="bold" className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
