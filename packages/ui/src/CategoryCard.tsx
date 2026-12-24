// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useState, type ReactNode } from 'react';
import { ArrowRight, CaretDown } from '@phosphor-icons/react';

export type CategoryTone = 'pdf' | 'image' | 'media' | 'office' | 'preset';

export interface CategoryLink {
  label: string;
  href: string;
  hint?: string;
  icon?: ReactNode;
}

export interface CategoryCardProps {
  tone: CategoryTone;
  icon: ReactNode;
  title: string;
  description: string;
  links: CategoryLink[];
  countLabel?: string;
  initialVisibleCount?: number;
  moreLabel?: (remaining: number) => string;
  lessLabel?: string;
  className?: string;
}

const HEADER_TINT: Record<CategoryTone, string> = {
  pdf: 'bg-cat-pdf',
  image: 'bg-cat-image',
  media: 'bg-cat-media',
  office: 'bg-cat-office',
  preset: 'bg-cat-preset',
};

const ROW_ICON_TINT: Record<CategoryTone, string> = {
  pdf: 'bg-cat-pdf/80',
  image: 'bg-cat-image/80',
  media: 'bg-cat-media/80',
  office: 'bg-cat-office/80',
  preset: 'bg-cat-preset/80',
};

function CategoryLinkRow({
  link,
  tone,
  tabIndex,
}: {
  link: CategoryLink;
  tone: CategoryTone;
  tabIndex?: number;
}) {
  return (
    <a
      href={link.href}
      tabIndex={tabIndex}
      className="group flex min-h-11 items-center gap-2.5 rounded-xl border border-border-subtle bg-subtle/40 px-3 py-2.5 transition-colors hover:border-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {link.icon ? (
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-primary ${ROW_ICON_TINT[tone]}`}
        >
          {link.icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-primary">
          {link.label}
        </span>
        {link.hint ? (
          <span className="mt-0.5 block truncate text-[11px] leading-snug text-secondary">
            {link.hint}
          </span>
        ) : null}
      </span>
      <ArrowRight
        weight="bold"
        className="size-3.5 shrink-0 text-secondary transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
        aria-hidden="true"
      />
    </a>
  );
}

export function CategoryCard({
  tone,
  icon,
  title,
  description,
  links,
  countLabel,
  initialVisibleCount,
  moreLabel,
  lessLabel,
  className = '',
}: CategoryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const canCollapse =
    typeof initialVisibleCount === 'number' &&
    initialVisibleCount > 0 &&
    links.length > initialVisibleCount;
  const primaryLinks = canCollapse ? links.slice(0, initialVisibleCount) : links;
  const extraLinks = canCollapse ? links.slice(initialVisibleCount) : [];
  const remaining = extraLinks.length;

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface transition-all duration-150 ease-out hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card-hover ${className}`.trim()}
    >
      <div
        className={`flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-4 ${HEADER_TINT[tone]}`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary">
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold leading-snug text-primary">{title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-secondary">{description}</p>
          </div>
        </div>
        {countLabel ? (
          <span className="shrink-0 rounded-full border border-ink/25 bg-surface/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
            {countLabel}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {primaryLinks.map((link) => (
              <CategoryLinkRow key={link.href} link={link} tone={tone} />
            ))}
          </div>

          {extraLinks.length > 0 ? (
            <div
              className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                expanded ? 'mt-2 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'
              }`}
            >
              <div
                aria-hidden={!expanded}
                className={`min-h-0 overflow-hidden transition-[visibility] duration-300 ${
                  expanded ? 'visible' : 'invisible pointer-events-none'
                }`}
              >
                <div
                  className={`grid grid-cols-1 gap-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:grid-cols-2 ${
                    expanded ? 'translate-y-0' : '-translate-y-1.5'
                  }`}
                >
                  {extraLinks.map((link) => (
                    <CategoryLinkRow
                      key={link.href}
                      link={link}
                      tone={tone}
                      tabIndex={expanded ? undefined : -1}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {canCollapse ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-subtle bg-transparent px-3 py-2 text-xs font-semibold text-secondary transition-colors hover:border-ink hover:bg-subtle hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <span>
              {expanded
                ? (lessLabel ?? 'Show fewer tools')
                : (moreLabel?.(remaining) ?? `Show ${remaining} more tools`)}
            </span>
            <CaretDown
              weight="bold"
              className={`size-3.5 transition-transform duration-200 ease-out ${
                expanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>
    </article>
  );
}
