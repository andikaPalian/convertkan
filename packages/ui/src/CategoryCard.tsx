// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ReactNode } from 'react';

export type CategoryTone = 'pdf' | 'image' | 'media' | 'office' | 'preset';

export interface CategoryLink {
  label: string;
  href: string;
}

export interface CategoryCardProps {
  tone: CategoryTone;
  icon: ReactNode;
  title: string;
  description: string;
  links: CategoryLink[];
  className?: string;
}

const CARD_BG: Record<CategoryTone, string> = {
  pdf: 'bg-cat-pdf',
  image: 'bg-cat-image',
  media: 'bg-cat-media',
  office: 'bg-cat-office',
  preset: 'bg-cat-preset',
};

export function CategoryCard({
  tone,
  icon,
  title,
  description,
  links,
  className = '',
}: CategoryCardProps) {
  return (
    <article
      className={`flex flex-col rounded-xl border-[1.5px] border-ink p-5 transition-all duration-150 ease-out hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card-hover ${CARD_BG[tone]} ${className}`.trim()}
    >
      <div className="mb-3 flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-ink bg-surface text-primary">
          {icon}
        </div>
        <h3 className="font-display text-lg font-bold leading-snug text-primary">
          {title}
        </h3>
      </div>
      <p className="text-sm leading-relaxed text-secondary">{description}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="inline-flex min-h-8 items-center rounded-full border border-ink bg-surface px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {link.label}
          </a>
        ))}
      </div>
    </article>
  );
}
