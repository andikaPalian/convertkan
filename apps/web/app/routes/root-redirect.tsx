// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';

export function meta() {
  return [
    { title: 'Convertkan — 100% Local File Converter & Compressor' },
    {
      name: 'description',
      content: 'Convert and compress files right in your browser with zero uploads.',
    },
  ];
}

export default function RootRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    const preferred = navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en';
    navigate(`/${preferred}`, { replace: true });
  }, [navigate]);

  return (
    <main className="mx-auto flex min-h-screen max-w-[640px] flex-col items-center justify-center px-4 text-center">
      <img src="/icon.svg" alt="Convertkan" className="mb-4 size-14" width={56} height={56} />
      <h1 className="font-display text-3xl font-extrabold text-primary">Convertkan</h1>
      <p className="mt-2 text-sm text-secondary">
        100% browser-local file converter &amp; compressor.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          to="/en"
          className="inline-flex min-h-11 items-center rounded-lg border-[1.5px] border-ink bg-cta px-5 py-2 text-sm font-semibold text-cta-text"
        >
          English
        </Link>
        <Link
          to="/id"
          className="inline-flex min-h-11 items-center rounded-lg border-[1.5px] border-ink bg-surface px-5 py-2 text-sm font-semibold text-primary"
        >
          Bahasa Indonesia
        </Link>
      </div>
    </main>
  );
}
