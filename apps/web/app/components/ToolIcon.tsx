// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  ArrowClockwise,
  ArrowsLeftRight,
  BracketsCurly,
  Camera,
  ChatCircleDots,
  Crop,
  FileArrowUp,
  FileDoc,
  FileMd,
  FilePdf,
  FileText,
  FileZip,
  Files,
  FilmSlate,
  Gif,
  IdentificationCard,
  ImageSquare,
  ImagesSquare,
  ListNumbers,
  LockKey,
  LockKeyOpen,
  Scan,
  Scissors,
  ShareNetwork,
  SquaresFour,
  Stamp,
  Storefront,
  Subtitles,
  Table,
  VideoCamera,
  Waveform,
} from '@phosphor-icons/react';
import type { HomeToolCategory, HomeToolIconId } from '../lib/tool-catalog';

export const TOOL_CATEGORY_TINT: Record<HomeToolCategory, string> = {
  pdf: 'bg-cat-pdf',
  image: 'bg-cat-image',
  media: 'bg-cat-media',
  archive: 'bg-cat-office',
  preset: 'bg-cat-preset',
};

export function ToolIcon({
  icon,
  className = 'size-5',
}: {
  icon: HomeToolIconId;
  className?: string;
}) {
  switch (icon) {
    case 'pdf-compress':
      return <FilePdf weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-merge':
      return <Files weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-split':
      return <Scissors weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-organize':
      return <SquaresFour weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-numbers':
      return <ListNumbers weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-rotate':
      return <ArrowClockwise weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-watermark':
      return <Stamp weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-sign':
      return <FilePdf weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-protect':
      return <LockKey weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-unlock':
      return <LockKeyOpen weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-to-image':
      return <ImagesSquare weight="duotone" className={className} aria-hidden="true" />;
    case 'pdf-to-txt':
      return <FileText weight="duotone" className={className} aria-hidden="true" />;
    case 'ocr':
      return <Scan weight="duotone" className={className} aria-hidden="true" />;
    case 'image-compress':
      return <ImageSquare weight="duotone" className={className} aria-hidden="true" />;
    case 'image-convert':
      return <ArrowsLeftRight weight="duotone" className={className} aria-hidden="true" />;
    case 'image-edit':
      return <Crop weight="duotone" className={className} aria-hidden="true" />;
    case 'markdown':
      return <FileMd weight="duotone" className={className} aria-hidden="true" />;
    case 'heic':
      return <Camera weight="duotone" className={className} aria-hidden="true" />;
    case 'image-to-pdf':
      return <FileArrowUp weight="duotone" className={className} aria-hidden="true" />;
    case 'id-card':
      return <IdentificationCard weight="duotone" className={className} aria-hidden="true" />;
    case 'video-compress':
      return <FilmSlate weight="duotone" className={className} aria-hidden="true" />;
    case 'video-convert':
      return <VideoCamera weight="duotone" className={className} aria-hidden="true" />;
    case 'gif':
      return <Gif weight="duotone" className={className} aria-hidden="true" />;
    case 'audio':
      return <Waveform weight="duotone" className={className} aria-hidden="true" />;
    case 'spreadsheet':
      return <Table weight="duotone" className={className} aria-hidden="true" />;
    case 'docx':
      return <FileDoc weight="duotone" className={className} aria-hidden="true" />;
    case 'code-data':
      return <BracketsCurly weight="duotone" className={className} aria-hidden="true" />;
    case 'subtitles':
      return <Subtitles weight="duotone" className={className} aria-hidden="true" />;
    case 'zip':
      return <FileZip weight="duotone" className={className} aria-hidden="true" />;
    case 'preset-chat':
      return <ChatCircleDots weight="duotone" className={className} aria-hidden="true" />;
    case 'preset-social':
      return <ShareNetwork weight="duotone" className={className} aria-hidden="true" />;
    case 'preset-market':
      return <Storefront weight="duotone" className={className} aria-hidden="true" />;
  }
}
