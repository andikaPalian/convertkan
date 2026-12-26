// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { useRef, useState, type DragEvent } from 'react';
import { Camera, FolderOpen, Plus, TrayArrowUp } from '@phosphor-icons/react';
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
  enableCamera?: boolean;
  cameraLabel?: string;
  onFilesSelected: (files: File[]) => void;
}

const MAX_DROP_DEPTH = 10;
const MAX_DROP_FILES = 500;

interface WebkitFileSystemEntry {
  isFile: boolean;
  isDirectory: boolean;
  file?: (success: (file: File) => void, error?: () => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: WebkitFileSystemEntry[]) => void, error?: () => void) => void;
  };
}

async function readEntryRecursively(
  entry: WebkitFileSystemEntry,
  out: File[],
  depth: number,
): Promise<void> {
  if (depth > MAX_DROP_DEPTH || out.length >= MAX_DROP_FILES) return;
  if (entry.isFile && typeof entry.file === 'function') {
    const file = await new Promise<File | null>((resolve) => {
      entry.file!(
        (f) => resolve(f),
        () => resolve(null),
      );
    });
    if (file && out.length < MAX_DROP_FILES) {
      out.push(file);
    }
    return;
  }
  if (entry.isDirectory && typeof entry.createReader === 'function') {
    const reader = entry.createReader();
    while (out.length < MAX_DROP_FILES) {
      const batch = await new Promise<WebkitFileSystemEntry[]>((resolve) => {
        reader.readEntries(
          (entries) => resolve(entries),
          () => resolve([]),
        );
      });
      if (batch.length === 0) break;
      for (const child of batch) {
        if (out.length >= MAX_DROP_FILES) break;
        await readEntryRecursively(child, out, depth + 1);
      }
    }
  }
}

export async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries: WebkitFileSystemEntry[] = [];
  for (const item of items) {
    if (typeof item.webkitGetAsEntry === 'function') {
      const entry = item.webkitGetAsEntry() as unknown as WebkitFileSystemEntry | null;
      if (entry) entries.push(entry);
    }
  }

  if (entries.length > 0 && entries.some((entry) => entry.isDirectory)) {
    const collected: File[] = [];
    for (const entry of entries) {
      await readEntryRecursively(entry, collected, 0);
    }
    if (collected.length > 0) return collected;
  }

  return Array.from(dataTransfer.files);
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
  enableCamera = false,
  cameraLabel,
  onFilesSelected,
}: DropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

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
    void extractDroppedFiles(event.dataTransfer).then((files) => {
      if (files.length > 0) onFilesSelected(files);
    });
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
      {enableCamera ? (
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length > 0) onFilesSelected(files);
            event.target.value = '';
          }}
        />
      ) : null}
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
          {enableCamera ? (
            <span className="inline-flex sm:hidden">
              <Button
                variant="secondary"
                size="sm"
                aria-label={cameraLabel ?? 'Take Photo'}
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera weight="duotone" className="size-3.5" aria-hidden="true" />
              </Button>
            </span>
          ) : null}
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
        {enableCamera ? (
          <span className="inline-flex sm:hidden">
            <Button variant="secondary" onClick={() => cameraInputRef.current?.click()}>
              <Camera weight="duotone" className="size-4" aria-hidden="true" />
              {cameraLabel ?? 'Take Photo'}
            </Button>
          </span>
        ) : null}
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
