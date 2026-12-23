// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ReactNode } from 'react';
import { Badge } from './Badge';

export interface AppWindowTab {
  id: string;
  label: string;
}

export interface AppWindowFrameProps {
  tabs?: AppWindowTab[];
  activeTabId?: string;
  onTabChange?: (id: string) => void;
  privacyLabel: string;
  children: ReactNode;
}

export function AppWindowFrame({
  tabs = [],
  activeTabId,
  onTabChange,
  privacyLabel,
  children,
}: AppWindowFrameProps) {
  return (
    <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-frame">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-ink bg-subtle px-4 py-2">
        <div className="flex items-center gap-3 overflow-x-auto">
          <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
            <span className="size-2.5 rounded-full border border-ink bg-cat-pdf" />
            <span className="size-2.5 rounded-full border border-ink bg-cat-image" />
            <span className="size-2.5 rounded-full border border-ink bg-cat-office" />
          </div>
          {tabs.length > 0 ? (
            <nav className="flex items-center gap-1" aria-label="Tool categories">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange?.(tab.id)}
                    aria-pressed={isActive}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      isActive
                        ? 'border border-ink bg-surface text-primary'
                        : 'border border-transparent text-secondary hover:bg-surface/60 hover:text-primary'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          ) : null}
        </div>
        <Badge tone="privacy">{privacyLabel}</Badge>
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </div>
  );
}
