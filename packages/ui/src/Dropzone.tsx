// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useRef, useState, type DragEvent } from 'react';
import { FolderOpen, TrayArrowUp } from '@phosphor-icons/react';
import { Button } from './Button';

export interface DropzoneProps {
  title: string;
  dragTitle: string;
  selectFilesLabel: string;
  selectFolderLabel: string;
  pasteHint: string;
  formatsHint: string;
  accept?: string;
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

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex flex-col items-center justify-center rounded-xl border-[1.5px] px-4 py-8 text-center transition-colors duration-150 ease-out sm:px-6 sm:py-10 ${
        isDragging
          ? 'border-solid border-ink bg-cat-image'
          : 'border-dashed border-ink bg-surface'
      }`}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl border-[1.5px] border-ink bg-subtle text-primary">
        <TrayArrowUp weight="duotone" className="size-6" aria-hidden="true" />
      </div>
      <p className="font-display text-lg font-bold tracking-tight text-primary sm:text-xl">
        {isDragging ? dragTitle : title}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
          <TrayArrowUp weight="duotone" className="size-4" aria-hidden="true" />
          {selectFilesLabel}
        </Button>
        <Button variant="secondary" onClick={() => folderInputRef.current?.click()}>
          <FolderOpen weight="duotone" className="size-4" aria-hidden="true" />
          {selectFolderLabel}
        </Button>
      </div>
      <p className="mt-3 text-xs text-secondary">{pasteHint}</p>
      <p className="mt-2 font-mono text-xs text-secondary">{formatsHint}</p>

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
    </div>
  );
}
