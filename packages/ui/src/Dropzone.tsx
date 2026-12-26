// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useRef, useState, type DragEvent } from 'react';
import { FolderOpen, Plus, TrayArrowUp } from '@phosphor-icons/react';
import { Button } from './Button';

export interface DropzoneProps {
  title: string;
  dragTitle: string;
  selectFilesLabel: string;
  selectFolderLabel: string;
  pasteHint: string;
  formatsHint: string;
  accept?: string;
  variant?: 'default' | 'embedded' | 'compact';
  compactTitle?: string;
  compactMobileTitle?: string;
  onFilesSelected: (files: File[]) => void;
}

export function Dropzone({
  title,
  dragTitle,
  selectFilesLabel,
  selectFolderLabel,
  pasteHint,
  formatsHint,
  accept,
  variant = 'default',
  compactTitle,
  compactMobileTitle,
  onFilesSelected,
}: DropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const inputs = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={accept}
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          event.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: '' } as Record<string, string>)}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          event.target.value = '';
        }}
      />
    </>
  );

  if (variant === 'compact') {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex items-center justify-between gap-2.5 rounded-xl border border-dashed px-3.5 py-3 transition-colors duration-150 ease-out ${
          isDragging
            ? 'border-solid border-ink bg-cat-image/70'
            : 'border-ink/45 bg-subtle/40 hover:border-ink hover:bg-subtle/60'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-primary">
          <Plus weight="bold" className="size-4 shrink-0 text-secondary" aria-hidden="true" />
          <span className="truncate">
            {isDragging ? (
              dragTitle
            ) : compactMobileTitle ? (
              <>
                <span className="sm:hidden">{compactMobileTitle}</span>
                <span className="hidden sm:inline">{compactTitle ?? title}</span>
              </>
            ) : (
              compactTitle ?? title
            )}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <TrayArrowUp weight="duotone" className="size-3.5" aria-hidden="true" />
            {selectFilesLabel}
          </Button>
          <span className="hidden sm:inline-flex">
            <Button variant="secondary" size="sm" onClick={() => folderInputRef.current?.click()}>
              <FolderOpen weight="duotone" className="size-3.5" aria-hidden="true" />
              {selectFolderLabel}
            </Button>
          </span>
        </div>
        {inputs}
      </div>
    );
  }

  const frameClass =
    variant === 'embedded'
      ? isDragging
        ? 'border-solid border-ink bg-cat-image/70'
        : 'border-dashed border-ink/45 bg-subtle/35 hover:border-ink hover:bg-subtle/50'
      : isDragging
        ? 'border-solid border-ink bg-cat-image'
        : 'border-dashed border-ink bg-surface';

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col items-center justify-center rounded-xl border-[1.5px] px-4 py-7 text-center transition-colors duration-150 ease-out sm:px-6 sm:py-12 ${frameClass}`}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface text-primary">
        <TrayArrowUp weight="duotone" className="size-6" aria-hidden="true" />
      </div>
      <p className="font-display text-lg font-bold tracking-tight text-primary sm:text-xl">
        {isDragging ? dragTitle : title}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
          <TrayArrowUp weight="duotone" className="size-4" aria-hidden="true" />
          {selectFilesLabel}
        </Button>
        <span className="hidden sm:inline-flex">
          <Button variant="secondary" onClick={() => folderInputRef.current?.click()}>
            <FolderOpen weight="duotone" className="size-4" aria-hidden="true" />
            {selectFolderLabel}
          </Button>
        </span>
      </div>
      <p className="mt-4 hidden text-xs text-secondary sm:block">{pasteHint}</p>
      <p className="mt-1.5 font-mono text-[11px] text-secondary">{formatsHint}</p>
      {inputs}
    </div>
  );
}
