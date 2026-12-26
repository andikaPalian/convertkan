// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ClockCounterClockwise, Pause, Play, Trash, X } from '@phosphor-icons/react';
import { Badge, Button } from '@convertkan/ui';
import {
  clearHistory,
  deleteHistoryEntry,
  isHistoryEnabled,
  loadHistory,
  setHistoryEnabled,
  type HistoryEntry,
} from '../lib/history';
import type { SupportedLang } from '../lib/i18n';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(timestamp: number, lang: SupportedLang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function HistoryPanel({ lang }: { lang: SupportedLang }) {
  const isId = lang === 'id';
  const [loaded, setLoaded] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [entries, setEntries] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([isHistoryEnabled(), loadHistory()]).then(([isOn, items]) => {
      if (!active) return;
      setEnabled(isOn);
      setEntries(items);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded) return null;

  const handleToggle = async () => {
    const next = !enabled;
    setEnabled(next);
    await setHistoryEnabled(next);
  };

  const handleDeleteOne = async (id: string) => {
    const next = await deleteHistoryEntry(id);
    setEntries(next);
  };

  const handleClearAll = async () => {
    const next = await clearHistory();
    setEntries(next);
  };

  if (entries.length === 0) {
    return (
      <section className="mt-8" aria-labelledby="local-history-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-subtle/60 px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <ClockCounterClockwise weight="duotone" className="size-4 shrink-0 text-secondary" aria-hidden="true" />
            <h2 id="local-history-heading" className="text-xs font-semibold text-primary">
              {isId ? 'Riwayat Lokal' : 'Local History'}
            </h2>
            <span className="text-xs text-secondary">
              {enabled
                ? isId
                  ? 'Hanya mencatat nama & ukuran file terakhir di perangkat ini, isi dokumen tidak pernah disimpan.'
                  : 'Saves only recent file names and sizes on this device. File contents are never stored.'
                : isId
                  ? 'Pencatatan dinonaktifkan.'
                  : 'Logging is paused.'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 sm:min-h-8"
            onClick={() => void handleToggle()}
          >
            {enabled ? (
              <>
                <Pause weight="bold" className="size-3.5" aria-hidden="true" />
                {isId ? 'Nonaktifkan' : 'Pause'}
              </>
            ) : (
              <>
                <Play weight="fill" className="size-3.5" aria-hidden="true" />
                {isId ? 'Aktifkan' : 'Enable'}
              </>
            )}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-10" aria-labelledby="local-history-heading">
      <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <ClockCounterClockwise weight="duotone" className="size-4 text-primary" aria-hidden="true" />
            <h2 id="local-history-heading" className="font-display text-base font-bold text-primary">
              {isId ? 'Riwayat Lokal' : 'Local History'}
            </h2>
            <Badge tone="privacy">
              {isId ? 'Nama & ukuran saja · 100% Lokal' : 'Names & sizes only · 100% Local'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void handleToggle()}>
              {enabled ? (
                <>
                  <Pause weight="bold" className="size-3.5" aria-hidden="true" />
                  {isId ? 'Nonaktifkan' : 'Pause'}
                </>
              ) : (
                <>
                  <Play weight="fill" className="size-3.5" aria-hidden="true" />
                  {isId ? 'Aktifkan' : 'Enable'}
                </>
              )}
            </Button>
            <Button variant="destructive" size="sm" onClick={() => void handleClearAll()}>
              <Trash weight="duotone" className="size-3.5" aria-hidden="true" />
              {isId ? 'Hapus Semua' : 'Clear All'}
            </Button>
          </div>
        </div>

        <ul className="mt-4 space-y-2">
          {entries.map((entry) => {
            const savedPct =
              entry.totalInputBytes > 0 && entry.totalOutputBytes < entry.totalInputBytes
                ? Math.round(
                    ((entry.totalInputBytes - entry.totalOutputBytes) / entry.totalInputBytes) * 100,
                  )
                : null;
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-subtle px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                  <Link
                    to={entry.toolPath.replace(/^\/(en|id)(?=\/|$)/, `/${lang}`)}
                    className="font-semibold text-primary underline-offset-2 hover:underline"
                  >
                    {entry.toolLabel}
                  </Link>
                  <Badge tone="neutral">
                    {entry.inputFormat} → {entry.outputFormat}
                  </Badge>
                  <span className="min-w-0 max-w-full truncate text-secondary sm:max-w-[220px]">
                    {entry.sampleFileName}
                    {entry.fileCount > 1
                      ? isId
                        ? ` (+${entry.fileCount - 1} lainnya)`
                        : ` (+${entry.fileCount - 1} more)`
                      : ''}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {entry.totalInputBytes > 0 || entry.totalOutputBytes > 0 ? (
                    <span className="font-mono text-secondary">
                      {formatBytes(entry.totalInputBytes)} → {formatBytes(entry.totalOutputBytes)}
                      {savedPct && savedPct > 0 ? ` (-${savedPct}%)` : ''}
                    </span>
                  ) : null}
                  <span className="hidden text-secondary sm:inline">
                    {formatTimestamp(entry.timestamp, lang)}
                  </span>
                  <button
                    type="button"
                    aria-label={
                      isId
                        ? `Hapus riwayat ${entry.sampleFileName}`
                        : `Remove history for ${entry.sampleFileName}`
                    }
                    onClick={() => void handleDeleteOne(entry.id)}
                    className="inline-flex size-11 items-center justify-center rounded-md text-secondary hover:bg-surface hover:text-status-error focus-visible:outline-2 focus-visible:outline-focus sm:size-7"
                  >
                    <X weight="bold" className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
