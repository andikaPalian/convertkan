// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { DetectedFormat, FormatId } from './types';

export const MAGIC_READ_BYTES = 65536;

const FORMAT_META: Record<FormatId, { mime: string; extension: string }> = {
  pdf: { mime: 'application/pdf', extension: 'pdf' },
  jpg: { mime: 'image/jpeg', extension: 'jpg' },
  png: { mime: 'image/png', extension: 'png' },
  webp: { mime: 'image/webp', extension: 'webp' },
  avif: { mime: 'image/avif', extension: 'avif' },
  heic: { mime: 'image/heic', extension: 'heic' },
  gif: { mime: 'image/gif', extension: 'gif' },
  bmp: { mime: 'image/bmp', extension: 'bmp' },
  ico: { mime: 'image/x-icon', extension: 'ico' },
  tiff: { mime: 'image/tiff', extension: 'tiff' },
  svg: { mime: 'image/svg+xml', extension: 'svg' },
  mp4: { mime: 'video/mp4', extension: 'mp4' },
  webm: { mime: 'video/webm', extension: 'webm' },
  mov: { mime: 'video/quicktime', extension: 'mov' },
  mkv: { mime: 'video/x-matroska', extension: 'mkv' },
  avi: { mime: 'video/x-msvideo', extension: 'avi' },
  wmv: { mime: 'video/x-ms-wmv', extension: 'wmv' },
  flv: { mime: 'video/x-flv', extension: 'flv' },
  '3gp': { mime: 'video/3gpp', extension: '3gp' },
  aac: { mime: 'audio/aac', extension: 'aac' },
  m4a: { mime: 'audio/mp4', extension: 'm4a' },
  mp3: { mime: 'audio/mpeg', extension: 'mp3' },
  wav: { mime: 'audio/wav', extension: 'wav' },
  ogg: { mime: 'audio/ogg', extension: 'ogg' },
  flac: { mime: 'audio/flac', extension: 'flac' },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extension: 'docx',
  },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  },
  ods: {
    mime: 'application/vnd.oasis.opendocument.spreadsheet',
    extension: 'ods',
  },
  pptx: {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extension: 'pptx',
  },
  epub: { mime: 'application/epub+zip', extension: 'epub' },
  zip: { mime: 'application/zip', extension: 'zip' },
  rar: { mime: 'application/vnd.rar', extension: 'rar' },
  '7z': { mime: 'application/x-7z-compressed', extension: '7z' },
  gz: { mime: 'application/gzip', extension: 'gz' },
  json: { mime: 'application/json', extension: 'json' },
  yaml: { mime: 'application/yaml', extension: 'yaml' },
  xml: { mime: 'application/xml', extension: 'xml' },
  html: { mime: 'text/html', extension: 'html' },
  csv: { mime: 'text/csv', extension: 'csv' },
  srt: { mime: 'application/x-subrip', extension: 'srt' },
  vtt: { mime: 'text/vtt', extension: 'vtt' },
  md: { mime: 'text/markdown', extension: 'md' },
  txt: { mime: 'text/plain', extension: 'txt' },
  unknown: { mime: 'application/octet-stream', extension: '' },
};

function makeResult(
  id: FormatId,
  confidence: DetectedFormat['confidence'],
): DetectedFormat {
  const meta = FORMAT_META[id];
  return { id, mime: meta.mime, extension: meta.extension, confidence };
}

function matchBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

function getExtension(filename?: string): string {
  if (!filename) return '';
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

function sniffZipContainer(bytes: Uint8Array, ext: string): FormatId {
  const sample = asciiAt(bytes, 0, bytes.length);
  if (sample.includes('mimetypeapplication/epub+zip')) return 'epub';
  if (sample.includes('mimetypeapplication/vnd.oasis.opendocument.spreadsheet')) return 'ods';
  if (ext === 'docx' || sample.includes('word/')) return 'docx';
  if (ext === 'xlsx' || sample.includes('xl/')) return 'xlsx';
  if (ext === 'ods') return 'ods';
  if (ext === 'pptx' || sample.includes('ppt/')) return 'pptx';
  if (ext === 'epub') return 'epub';
  return 'zip';
}

function detectTextFormat(bytes: Uint8Array, ext: string): DetectedFormat | null {
  const text = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 4096)))
    .trimStart();
  if (!text) return null;

  if (text.startsWith('<svg') || (text.startsWith('<?xml') && text.includes('<svg'))) {
    return makeResult('svg', 'text');
  }
  const lowerStart = text.slice(0, 64).toLowerCase();
  if (lowerStart.startsWith('<!doctype html') || lowerStart.startsWith('<html')) {
    return makeResult('html', 'text');
  }
  if (ext === 'html' || ext === 'htm') {
    return makeResult('html', text.startsWith('<') ? 'text' : 'extension');
  }
  if (text.startsWith('<?xml')) {
    return makeResult('xml', 'text');
  }
  if (ext === 'xml') {
    return makeResult('xml', text.startsWith('<') ? 'text' : 'extension');
  }
  if (text.startsWith('WEBVTT')) return makeResult('vtt', 'text');
  if (ext === 'srt' && /^\d+\r?\n\d{2}:\d{2}:\d{2},\d{3}\s+-->/m.test(text)) {
    return makeResult('srt', 'text');
  }
  if (ext === 'json' || text.startsWith('{') || text.startsWith('[')) {
    if (ext === 'json') return makeResult('json', 'text');
    try {
      JSON.parse(text);
      return makeResult('json', 'text');
    } catch {
      // Partial header buffer may truncate valid JSON; keep checking below.
    }
  }
  if (ext === 'yaml' || ext === 'yml') {
    return makeResult('yaml', 'extension');
  }
  if (text.startsWith('---') && /^---\s*\r?\n[A-Za-z0-9_"-]+\s*:/m.test(text)) {
    return makeResult('yaml', 'text');
  }
  if (ext === 'csv') return makeResult('csv', 'extension');
  if (ext === 'md' || ext === 'markdown') return makeResult('md', 'extension');
  if (ext === 'txt') return makeResult('txt', 'extension');
  if (ext === 'svg') return makeResult('svg', 'extension');
  if (ext === 'vtt') return makeResult('vtt', 'extension');
  if (ext === 'srt') return makeResult('srt', 'extension');
  return null;
}

export function detectFormatFromBytes(
  bytes: Uint8Array,
  filename?: string,
): DetectedFormat {
  const ext = getExtension(filename);

  // Check %PDF- within the first 1024 bytes (some valid PDFs have a leading preamble).
  const pdfLimit = Math.min(1024, bytes.length - 5);
  for (let i = 0; i <= pdfLimit; i += 1) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return makeResult('pdf', 'magic');
    }
  }
  if (matchBytes(bytes, [0xff, 0xd8, 0xff])) return makeResult('jpg', 'magic');
  if (matchBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return makeResult('png', 'magic');
  }
  if (
    matchBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    matchBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    return makeResult('gif', 'magic');
  }
  if (matchBytes(bytes, [0x42, 0x4d])) return makeResult('bmp', 'magic');
  if (matchBytes(bytes, [0x00, 0x00, 0x01, 0x00])) return makeResult('ico', 'magic');
  if (
    matchBytes(bytes, [0x49, 0x49, 0x2a, 0x00]) ||
    matchBytes(bytes, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return makeResult('tiff', 'magic');
  }

  // RIFF containers (WebP, WAV, AVI)
  if (matchBytes(bytes, [0x52, 0x49, 0x46, 0x46])) {
    const riffType = asciiAt(bytes, 8, 4);
    if (riffType === 'WEBP') return makeResult('webp', 'magic');
    if (riffType === 'WAVE') return makeResult('wav', 'magic');
    if (riffType === 'AVI ') return makeResult('avi', 'magic');
  }

  // ISO BMFF ftyp box (HEIC, AVIF, M4A, MOV, 3GP, MP4)
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    const boxSize =
      ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
    const scanEnd = Math.min(bytes.length, boxSize >= 16 ? boxSize : bytes.length);
    const compatBrands: string[] = [];
    for (let offset = 16; offset + 4 <= scanEnd; offset += 4) {
      compatBrands.push(asciiAt(bytes, offset, 4).toLowerCase());
    }
    // Check AVIF brands before classifying mif1/msf1 as HEIC.
    if (
      brand === 'avif' ||
      brand === 'avis' ||
      compatBrands.includes('avif') ||
      compatBrands.includes('avis')
    ) {
      return makeResult('avif', 'magic');
    }
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return makeResult('heic', 'magic');
    }
    if (brand === 'm4a ' || brand === 'm4b ') return makeResult('m4a', 'magic');
    if (brand === 'qt  ') return makeResult('mov', 'magic');
    if (brand.startsWith('3gp') || brand.startsWith('3g2')) return makeResult('3gp', 'magic');
    return makeResult('mp4', 'magic');
  }

  // Legacy video signatures (FLV, ASF/WMV)
  if (matchBytes(bytes, [0x46, 0x4c, 0x56, 0x01])) return makeResult('flv', 'magic');
  if (
    matchBytes(bytes, [
      0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11,
      0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c,
    ])
  ) {
    return makeResult('wmv', 'magic');
  }

  // EBML containers (WebM / MKV)
  if (matchBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    const header = asciiAt(bytes, 0, Math.min(bytes.length, 64)).toLowerCase();
    if (header.includes('webm')) return makeResult('webm', 'magic');
    return makeResult('mkv', 'magic');
  }

  // ADTS sync word, MPEG version and zero layer bits.
  if (bytes.length >= 7 && bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0) {
    return makeResult('aac', 'magic');
  }
  // Audio signatures
  if (
    matchBytes(bytes, [0x49, 0x44, 0x33]) ||
    matchBytes(bytes, [0xff, 0xfb]) ||
    matchBytes(bytes, [0xff, 0xfa]) ||
    matchBytes(bytes, [0xff, 0xf3]) ||
    matchBytes(bytes, [0xff, 0xf2])
  ) {
    return makeResult('mp3', 'magic');
  }
  if (matchBytes(bytes, [0x4f, 0x67, 0x67, 0x53])) return makeResult('ogg', 'magic');
  if (matchBytes(bytes, [0x66, 0x4c, 0x61, 0x43])) return makeResult('flac', 'magic');

  // Archives & Office containers
  if (
    matchBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    matchBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    matchBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return makeResult(sniffZipContainer(bytes, ext), 'magic');
  }
  if (matchBytes(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) {
    return makeResult('rar', 'magic');
  }
  if (matchBytes(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return makeResult('7z', 'magic');
  }
  if (matchBytes(bytes, [0x1f, 0x8b])) return makeResult('gz', 'magic');

  const textDetected = detectTextFormat(bytes, ext);
  if (textDetected) return textDetected;

  return makeResult('unknown', 'unknown');
}

export async function detectFormat(
  file: Blob & { name?: string },
): Promise<DetectedFormat> {
  const slice = file.slice(0, MAGIC_READ_BYTES);
  const buffer = await slice.arrayBuffer();
  return detectFormatFromBytes(new Uint8Array(buffer), file.name);
}
