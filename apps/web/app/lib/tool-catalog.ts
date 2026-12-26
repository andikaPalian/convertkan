// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { PRESETS } from '@convertkan/presets';
import type { SupportedLang } from './i18n';

export type HomeToolCategory = 'pdf' | 'image' | 'media' | 'archive' | 'preset';

export type HomeToolIconId =
  | 'pdf-compress'
  | 'pdf-merge'
  | 'pdf-split'
  | 'pdf-organize'
  | 'pdf-numbers'
  | 'pdf-rotate'
  | 'pdf-watermark'
  | 'pdf-sign'
  | 'pdf-protect'
  | 'pdf-unlock'
  | 'pdf-to-image'
  | 'pdf-to-txt'
  | 'ocr'
  | 'image-compress'
  | 'image-convert'
  | 'image-edit'
  | 'markdown'
  | 'heic'
  | 'image-to-pdf'
  | 'id-card'
  | 'video-compress'
  | 'video-convert'
  | 'gif'
  | 'audio'
  | 'spreadsheet'
  | 'docx'
  | 'code-data'
  | 'subtitles'
  | 'zip'
  | 'preset-chat'
  | 'preset-social'
  | 'preset-market';

export interface HomeToolItem {
  id: string;
  category: HomeToolCategory;
  icon: HomeToolIconId;
  path: string;
  label: { en: string; id: string };
  description: { en: string; id: string };
  tag: string;
  keywords: string[];
  featured?: boolean;
}

function resolvePresetIcon(category: string): HomeToolIconId {
  switch (category) {
    case 'messaging':
      return 'preset-chat';
    case 'social':
      return 'preset-social';
    case 'marketplace':
      return 'preset-market';
    default:
      return 'id-card';
  }
}

const PRESET_TOOLS: HomeToolItem[] = PRESETS.map((preset) => {
  const specs: string[] = [preset.outputFormat.toUpperCase()];
  if (preset.maxBytes) {
    if (preset.maxBytes >= 1024 * 1024) {
      specs.push(`<= ${Math.round(preset.maxBytes / (1024 * 1024))} MB`);
    } else {
      specs.push(`<= ${Math.round(preset.maxBytes / 1024)} KB`);
    }
  } else if (preset.width && preset.height) {
    specs.push(`${preset.width}x${preset.height}`);
  }
  return {
    id: `preset-${preset.id}`,
    category: 'preset',
    icon: resolvePresetIcon(preset.category),
    path: `/presets/${preset.id}`,
    label: { en: preset.label.en, id: preset.label.id },
    description: { en: preset.description.en, id: preset.description.id },
    tag: specs.join(' · '),
    keywords: [
      preset.id.replaceAll('-', ' '),
      preset.category,
      preset.outputFormat,
      preset.label.en.toLowerCase(),
      preset.label.id.toLowerCase(),
      preset.description.en.toLowerCase(),
      preset.description.id.toLowerCase(),
      ...(preset.id.includes('sscasn') ? ['cpns', 'casn', 'bkn', '200kb', '300kb', 'pas foto'] : []),
      ...(preset.id.includes('discord') ? ['discord', '20mb', 'video', 'kompres'] : []),
      ...(preset.id.includes('whatsapp') ? ['wa', 'whatsapp', 'chat', 'foto', 'video', '16mb'] : []),
      ...(preset.id.includes('telegram') ? ['telegram', 'chat', 'foto', 'photo'] : []),
      ...(preset.id.includes('tiktok') ? ['tiktok', 'vertical', 'vertikal', '9:16', 'video', 'reels'] : []),
      ...(preset.id.includes('linkedin') ? ['linkedin', 'post', 'postingan', 'kerja', 'image', 'gambar'] : []),
      ...(preset.id.includes('passport') || preset.id.includes('visa') ? ['paspor', 'passport', 'visa', 'foto'] : []),
      ...(preset.id.includes('shopee') || preset.id.includes('amazon') || preset.id.includes('tokopedia') || preset.id.includes('etsy') ? ['marketplace', 'produk', 'product', 'toko', 'tokopedia', 'etsy'] : []),
    ],
  };
});

export const HOME_TOOLS: HomeToolItem[] = [
  {
    id: 'compress-pdf',
    category: 'pdf',
    icon: 'pdf-compress',
    path: '/compress/pdf',
    label: { en: 'Compress PDF', id: 'Kompres PDF' },
    description: {
      en: 'Shrink PDF files to fit email or portal upload limits like 200 KB.',
      id: 'Kecilkan ukuran PDF agar muat untuk email atau batas portal seperti 200 KB.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'compress', 'kompres', 'perkecil', 'shrink', '200kb', 'ghostscript', 'cpns', 'sscasn'],
    featured: true,
  },
  {
    id: 'compress-pdf-200kb',
    category: 'pdf',
    icon: 'pdf-compress',
    path: '/compress/pdf-200kb',
    label: { en: 'Compress PDF to 200 KB', id: 'Kompres PDF 200 KB' },
    description: {
      en: 'Pre-configured target for strict portal upload limits.',
      id: 'Target 200 KB siap pakai untuk batas unggah portal.',
    },
    tag: 'PDF <= 200 KB',
    keywords: ['pdf', '200kb', '200 kb', 'cpns', 'sscasn', 'lamaran', 'compress', 'kompres'],
  },
  {
    id: 'pdf-merge',
    category: 'pdf',
    icon: 'pdf-merge',
    path: '/pdf/merge',
    label: { en: 'Merge PDF', id: 'Gabung PDF' },
    description: {
      en: 'Combine multiple PDFs into one document in custom order.',
      id: 'Satukan beberapa file PDF menjadi satu dokumen berurutan.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'merge', 'gabung', 'combine', 'satukan', 'join'],
  },
  {
    id: 'pdf-split',
    category: 'pdf',
    icon: 'pdf-split',
    path: '/pdf/split',
    label: { en: 'Split PDF', id: 'Pisah PDF' },
    description: {
      en: 'Extract selected page ranges or save each page separately.',
      id: 'Ambil rentang halaman tertentu atau pisah tiap halaman.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'split', 'pisah', 'potong', 'extract', 'halaman'],
  },
  {
    id: 'pdf-organize',
    category: 'pdf',
    icon: 'pdf-organize',
    path: '/pdf/organize',
    label: { en: 'Organize PDF', id: 'Atur Halaman PDF' },
    description: {
      en: 'Reorder, rotate, or remove pages visually with thumbnails.',
      id: 'Urutkan, putar, atau hapus halaman dari pratinjau.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'organize', 'atur', 'urutkan', 'reorder', 'hapus halaman', 'delete page'],
  },
  {
    id: 'pdf-page-numbers',
    category: 'pdf',
    icon: 'pdf-numbers',
    path: '/pdf/page-numbers',
    label: { en: 'Page Numbers', id: 'Nomor Halaman PDF' },
    description: {
      en: 'Stamp page numbers in your chosen corner and format.',
      id: 'Tambahkan nomor halaman pada posisi dan format pilihan.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'page numbers', 'nomor halaman', 'penomoran'],
  },
  {
    id: 'pdf-rotate',
    category: 'pdf',
    icon: 'pdf-rotate',
    path: '/pdf/rotate',
    label: { en: 'Rotate PDF', id: 'Putar PDF' },
    description: {
      en: 'Rotate pages 90, 180, or 270 degrees locally.',
      id: 'Putar halaman PDF 90, 180, atau 270 derajat secara lokal.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'rotate', 'putar', 'orientasi'],
  },
  {
    id: 'pdf-watermark',
    category: 'pdf',
    icon: 'pdf-watermark',
    path: '/pdf/watermark',
    label: { en: 'Watermark PDF', id: 'Watermark PDF' },
    description: {
      en: 'Add custom text watermarks across PDF pages.',
      id: 'Tambahkan teks watermark pada halaman PDF.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'watermark', 'cap', 'stempel', 'tanda air'],
  },
  {
    id: 'pdf-sign',
    category: 'pdf',
    icon: 'pdf-sign',
    path: '/pdf/sign',
    label: { en: 'Sign PDF (Visual)', id: 'Tanda Tangan PDF' },
    description: {
      en: 'Draw or upload a signature image and stamp it onto your PDF.',
      id: 'Gambar atau unggah tanda tangan lalu tempelkan langsung ke halaman PDF.',
    },
    tag: 'PDF · Sign',
    keywords: ['pdf', 'sign', 'tanda tangan', 'ttd', 'signature', 'kontrak', 'surat'],
  },
  {
    id: 'pdf-to-markdown',
    category: 'pdf',
    icon: 'markdown',
    path: '/convert/pdf-to-markdown',
    label: { en: 'PDF to Markdown', id: 'PDF ke Markdown' },
    description: {
      en: 'Extract headings and paragraphs from PDF into clean Markdown.',
      id: 'Ekstrak judul dan paragraf dari PDF menjadi file Markdown yang rapi.',
    },
    tag: 'PDF -> MD',
    keywords: ['pdf', 'markdown', 'md', 'ekstrak', 'teks', 'convert'],
  },
  {
    id: 'markdown-to-pdf',
    category: 'pdf',
    icon: 'markdown',
    path: '/convert/markdown-to-pdf',
    label: { en: 'Markdown / HTML to PDF', id: 'Markdown / HTML ke PDF' },
    description: {
      en: 'Turn Markdown notes or safe HTML into a clean printable PDF.',
      id: 'Ubah catatan Markdown atau kode HTML menjadi dokumen PDF rapi siap cetak.',
    },
    tag: 'MD / HTML -> PDF',
    keywords: ['markdown', 'html', 'pdf', 'md', 'cetak', 'print', 'convert'],
  },
  {
    id: 'docx-to-pdf',
    category: 'archive',
    icon: 'docx',
    path: '/convert/docx-to-pdf',
    label: { en: 'DOCX to PDF (Beta)', id: 'DOCX ke PDF (Beta)' },
    description: {
      en: 'Convert standard Word documents into PDF locally. Complex layouts may shift.',
      id: 'Ubah dokumen Word standar ke PDF secara lokal. Layout kompleks bisa bergeser.',
    },
    tag: 'DOCX -> PDF · Beta',
    keywords: ['docx', 'word', 'pdf', 'convert', 'konversi', 'dokumen', 'beta'],
  },
  {
    id: 'pdf-to-docx',
    category: 'pdf',
    icon: 'docx',
    path: '/convert/pdf-to-docx',
    label: { en: 'PDF to Word / DOCX (Beta)', id: 'PDF ke Word / DOCX (Beta)' },
    description: {
      en: 'Convert text-based PDFs into editable Word files locally. Complex layouts may shift.',
      id: 'Ubah PDF berisi teks menjadi file Word yang bisa diedit. Layout kompleks bisa bergeser.',
    },
    tag: 'PDF -> DOCX · Beta',
    keywords: ['pdf', 'word', 'docx', 'edit', 'convert', 'konversi', 'beta'],
  },
  {
    id: 'pdf-protect',
    category: 'pdf',
    icon: 'pdf-protect',
    path: '/pdf/protect',
    label: { en: 'Protect PDF', id: 'Kunci PDF' },
    description: {
      en: 'Lock PDF documents with a password so only authorized people can open them.',
      id: 'Kunci dokumen PDF dengan kata sandi agar tidak bisa dibuka sembarang orang.',
    },
    tag: 'PDF · AES-256',
    keywords: ['pdf', 'protect', 'lock', 'kunci', 'password', 'encrypt', 'enkripsi'],
  },
  {
    id: 'pdf-unlock',
    category: 'pdf',
    icon: 'pdf-unlock',
    path: '/pdf/unlock',
    label: { en: 'Unlock PDF', id: 'Buka Kunci PDF' },
    description: {
      en: 'Remove a known password from your PDF in the browser.',
      id: 'Hapus password PDF yang Anda miliki langsung di browser.',
    },
    tag: 'PDF',
    keywords: ['pdf', 'unlock', 'buka kunci', 'hapus password', 'decrypt'],
  },
  {
    id: 'pdf-clean-metadata',
    category: 'pdf',
    icon: 'pdf-protect',
    path: '/pdf/clean-metadata',
    label: { en: 'Remove PDF Metadata', id: 'Hapus Metadata PDF' },
    description: {
      en: 'Strip hidden author, title, dates, software tags, and XMP data from PDFs.',
      id: 'Hapus info tersembunyi penulis, judul, tanggal, aplikasi, dan XMP dari PDF.',
    },
    tag: 'PDF · Privacy',
    keywords: ['pdf', 'metadata', 'exif', 'xmp', 'author', 'penulis', 'privasi', 'privacy', 'clean', 'hapus', 'strip'],
  },
  {
    id: 'auto-convert',
    category: 'archive',
    icon: 'image-convert',
    path: '/convert/auto',
    label: { en: 'Auto-Convert (A→B→C)', id: 'Konversi Otomatis (A→B→C)' },
    description: {
      en: 'Automatically chain multiple local converters to reach your target format.',
      id: 'Rangkai beberapa konverter lokal secara otomatis ke format tujuan Anda.',
    },
    tag: 'A → B → C',
    keywords: ['auto', 'otomatis', 'router', 'chain', 'multi', 'convert', 'konversi', 'a to b to c', 'format'],
  },
  {
    id: 'pdf-to-jpg',
    category: 'pdf',
    icon: 'pdf-to-image',
    path: '/convert/pdf-to-jpg',
    label: { en: 'PDF to JPG / PNG', id: 'PDF ke JPG / PNG' },
    description: {
      en: 'Render every PDF page as JPG, PNG, or WebP images.',
      id: 'Ubah setiap halaman PDF menjadi gambar JPG, PNG, atau WebP.',
    },
    tag: 'PDF -> JPG',
    keywords: ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'image', 'gambar', 'render'],
  },
  {
    id: 'pdf-to-txt',
    category: 'pdf',
    icon: 'pdf-to-txt',
    path: '/convert/pdf-to-txt',
    label: { en: 'PDF to TXT', id: 'PDF ke TXT' },
    description: {
      en: 'Extract selectable text from PDF documents instantly.',
      id: 'Ekstrak teks dari dokumen PDF secara langsung.',
    },
    tag: 'PDF -> TXT',
    keywords: ['pdf', 'txt', 'text', 'teks', 'ekstrak'],
  },
  {
    id: 'compress-image',
    category: 'image',
    icon: 'image-compress',
    path: '/compress/image',
    label: { en: 'Compress Image (Target KB)', id: 'Kompres Gambar (Target KB)' },
    description: {
      en: 'Reduce photo size to an exact KB target while keeping details sharp.',
      id: 'Perkecil ukuran foto hingga pas target KB tanpa gambar pecah.',
    },
    tag: 'JPG · PNG · WebP',
    keywords: ['image', 'gambar', 'foto', 'compress', 'kompres', 'kb', '200kb', 'perkecil', 'jpg', 'png', 'webp', 'exif'],
    featured: true,
  },
  {
    id: 'convert-image',
    category: 'image',
    icon: 'image-convert',
    path: '/convert/image',
    label: { en: 'Convert Image Format', id: 'Konversi Format Gambar' },
    description: {
      en: 'Switch between JPG, PNG, WebP, and AVIF while clearing location and camera info.',
      id: 'Ubah format JPG, PNG, WebP, atau AVIF sambil menghapus info lokasi & kamera.',
    },
    tag: 'JPG · PNG · AVIF',
    keywords: ['image', 'gambar', 'convert', 'konversi', 'jpg', 'png', 'webp', 'avif', 'svg', 'bmp'],
  },
  {
    id: 'heic-to-jpg',
    category: 'image',
    icon: 'heic',
    path: '/convert/heic-to-jpg',
    label: { en: 'HEIC to JPG', id: 'HEIC ke JPG' },
    description: {
      en: 'Convert iPhone HEIC photos to standard JPG or PNG locally.',
      id: 'Ubah foto HEIC iPhone menjadi JPG atau PNG secara lokal.',
    },
    tag: 'HEIC -> JPG',
    keywords: ['heic', 'heif', 'iphone', 'jpg', 'foto', 'convert', 'konversi'],
  },
  {
    id: 'heic-to-png',
    category: 'image',
    icon: 'heic',
    path: '/convert/heic-to-png',
    label: { en: 'HEIC to PNG', id: 'HEIC ke PNG' },
    description: {
      en: 'Convert iPhone HEIC photos into sharp lossless PNG files locally.',
      id: 'Ubah foto HEIC iPhone menjadi PNG jernih tanpa pecah secara lokal.',
    },
    tag: 'HEIC -> PNG',
    keywords: ['heic', 'heif', 'iphone', 'png', 'foto', 'convert', 'konversi'],
  },
  {
    id: 'heic-to-pdf',
    category: 'image',
    icon: 'image-to-pdf',
    path: '/convert/heic-to-pdf',
    label: { en: 'HEIC to PDF', id: 'HEIC ke PDF' },
    description: {
      en: 'Combine iPhone HEIC photos into a single PDF document locally.',
      id: 'Gabungkan foto HEIC iPhone menjadi satu dokumen PDF secara lokal.',
    },
    tag: 'HEIC -> PDF',
    keywords: ['heic', 'heif', 'iphone', 'pdf', 'dokumen', 'scan'],
  },
  {
    id: 'png-to-jpg',
    category: 'image',
    icon: 'image-convert',
    path: '/convert/png-to-jpg',
    label: { en: 'PNG to JPG', id: 'PNG ke JPG' },
    description: {
      en: 'Turn heavy PNG images into lighter JPG files for chat or portals.',
      id: 'Ubah gambar PNG besar menjadi JPG lebih ringan untuk chat atau portal.',
    },
    tag: 'PNG -> JPG',
    keywords: ['png', 'jpg', 'jpeg', 'convert', 'konversi', 'kompres', 'foto'],
  },
  {
    id: 'jpg-to-png',
    category: 'image',
    icon: 'image-convert',
    path: '/convert/jpg-to-png',
    label: { en: 'JPG to PNG', id: 'JPG ke PNG' },
    description: {
      en: 'Convert JPG photos into crisp PNG files right on your device.',
      id: 'Ubah foto JPG menjadi file PNG tajam langsung di perangkat Anda.',
    },
    tag: 'JPG -> PNG',
    keywords: ['jpg', 'jpeg', 'png', 'convert', 'konversi', 'foto'],
  },
  {
    id: 'webp-to-jpg',
    category: 'image',
    icon: 'image-convert',
    path: '/convert/webp-to-jpg',
    label: { en: 'WebP to JPG', id: 'WebP ke JPG' },
    description: {
      en: 'Convert WebP images into universal JPG files that open anywhere.',
      id: 'Ubah gambar WebP menjadi JPG agar bisa dibuka di semua aplikasi.',
    },
    tag: 'WebP -> JPG',
    keywords: ['webp', 'jpg', 'jpeg', 'convert', 'konversi', 'gambar'],
  },
  {
    id: 'webp-to-png',
    category: 'image',
    icon: 'image-convert',
    path: '/convert/webp-to-png',
    label: { en: 'WebP to PNG', id: 'WebP ke PNG' },
    description: {
      en: 'Convert WebP images into lossless PNG files keeping transparency.',
      id: 'Ubah gambar WebP menjadi PNG tanpa pecah dengan latar transparan.',
    },
    tag: 'WebP -> PNG',
    keywords: ['webp', 'png', 'convert', 'konversi', 'transparan', 'gambar'],
  },
  {
    id: 'edit-image',
    category: 'image',
    icon: 'image-edit',
    path: '/tools/edit-image',
    label: { en: 'Crop, Rotate & Flip Image', id: 'Potong, Putar & Balik Gambar' },
    description: {
      en: 'Visually crop, rotate 90 degrees, or flip photos right on your device.',
      id: 'Potong, putar 90 derajat, atau balik arah foto secara visual di perangkat Anda.',
    },
    tag: 'Crop · Rotate',
    keywords: ['crop', 'potong', 'rotate', 'putar', 'flip', 'balik', 'edit', 'gambar', 'foto'],
  },
  {
    id: 'image-to-gif',
    category: 'media',
    icon: 'gif',
    path: '/convert/image-to-gif',
    label: { en: 'Images to GIF', id: 'Gambar ke GIF' },
    description: {
      en: 'Combine multiple photos into an animated GIF with custom speed.',
      id: 'Gabungkan beberapa foto menjadi GIF animasi dengan kecepatan pilihan.',
    },
    tag: 'IMG -> GIF',
    keywords: ['image', 'gambar', 'foto', 'gif', 'animasi', 'slideshow'],
  },
  {
    id: 'mov-to-mp4',
    category: 'media',
    icon: 'video-convert',
    path: '/convert/mov-to-mp4',
    label: { en: 'MOV to MP4', id: 'MOV ke MP4' },
    description: {
      en: 'Convert iPhone MOV videos into compatible MP4 files locally.',
      id: 'Ubah video MOV iPhone menjadi MP4 agar kompatibel di semua perangkat.',
    },
    tag: 'MOV -> MP4',
    keywords: ['mov', 'mp4', 'video', 'iphone', 'convert', 'konversi'],
  },
  {
    id: 'mp4-to-mp3',
    category: 'media',
    icon: 'audio',
    path: '/convert/mp4-to-mp3',
    label: { en: 'MP4 to MP3', id: 'MP4 ke MP3' },
    description: {
      en: 'Extract audio from MP4 videos directly into MP3 files locally.',
      id: 'Ambil suara dari video MP4 langsung menjadi file MP3 di perangkat Anda.',
    },
    tag: 'MP4 -> MP3',
    keywords: ['mp4', 'mp3', 'video', 'audio', 'ekstrak', 'suara', 'musik'],
  },
  {
    id: 'image-to-pdf',
    category: 'image',
    icon: 'image-to-pdf',
    path: '/convert/image-to-pdf',
    label: { en: 'Images to PDF', id: 'Gambar ke PDF' },
    description: {
      en: 'Combine JPG or PNG scans into a single clean PDF file.',
      id: 'Gabungkan beberapa foto JPG atau PNG menjadi satu PDF.',
    },
    tag: 'IMG -> PDF',
    keywords: ['image', 'gambar', 'foto', 'pdf', 'scan', 'ijazah', 'ktp'],
  },
  {
    id: 'watermark-id',
    category: 'preset',
    icon: 'id-card',
    path: '/tools/watermark-id',
    label: { en: 'ID Watermark', id: 'Watermark KTP / ID' },
    description: {
      en: 'Stamp date and purpose text on ID scans before sharing.',
      id: 'Tambahkan teks tujuan dan tanggal pada scan KTP sebelum dikirim.',
    },
    tag: 'KTP · SIM · PDF',
    keywords: ['ktp', 'sim', 'npwp', 'id', 'watermark', 'verifikasi', 'bank', 'pinjol', 'identitas', 'privasi'],
    featured: true,
  },
  {
    id: 'ocr-tool',
    category: 'pdf',
    icon: 'ocr',
    path: '/tools/ocr',
    label: { en: 'OCR · Searchable PDF', id: 'OCR · Searchable PDF' },
    description: {
      en: 'Read English and Indonesian text from scans into copyable PDF or TXT.',
      id: 'Baca teks Indonesia dan Inggris dari hasil scan ke PDF yang bisa disalin atau TXT.',
    },
    tag: 'OCR · EN / ID',
    keywords: ['ocr', 'scan', 'searchable', 'pdf', 'text', 'teks', 'indonesia', 'english', 'tesseract', 'ktp', 'ijazah'],
    featured: true,
  },
  {
    id: 'compress-video',
    category: 'media',
    icon: 'video-compress',
    path: '/compress/video',
    label: { en: 'Compress Video', id: 'Kompres Video' },
    description: {
      en: 'Shrink video to a target MB limit for chat or email.',
      id: 'Kecilkan video ke target MB untuk chat atau email.',
    },
    tag: 'MP4 · WebM',
    keywords: ['video', 'compress', 'kompres', 'mb', '20mb', 'discord', 'whatsapp', 'mp4', 'webm', 'perkecil'],
    featured: true,
  },
  {
    id: 'convert-video',
    category: 'media',
    icon: 'video-convert',
    path: '/convert/video',
    label: { en: 'Convert, Trim & Rotate Video', id: 'Konversi, Potong & Putar Video' },
    description: {
      en: 'Change MP4, WebM, MOV, or MKV format, trim clips, and rotate video.',
      id: 'Ubah format MP4, WebM, MOV, atau MKV sekaligus potong dan putar video.',
    },
    tag: 'MP4 · MOV · MKV',
    keywords: ['video', 'convert', 'konversi', 'trim', 'potong', 'rotate', 'putar', 'mp4', 'webm', 'mov', 'mkv', 'avi'],
  },
  {
    id: 'video-to-gif',
    category: 'media',
    icon: 'gif',
    path: '/convert/video-to-gif',
    label: { en: 'Video to GIF', id: 'Video ke GIF' },
    description: {
      en: 'Turn short video clips into animated GIF files locally.',
      id: 'Ubah potongan video pendek menjadi GIF animasi secara lokal.',
    },
    tag: 'VIDEO -> GIF',
    keywords: ['video', 'gif', 'animasi', 'clip', 'klip'],
  },
  {
    id: 'gif-to-mp4',
    category: 'media',
    icon: 'gif',
    path: '/convert/gif-to-mp4',
    label: { en: 'GIF to Video', id: 'GIF ke Video' },
    description: {
      en: 'Convert heavy GIF animations into lighter MP4 or WebM video.',
      id: 'Ubah GIF berukuran besar menjadi video MP4 atau WebM yang ringan.',
    },
    tag: 'GIF -> MP4',
    keywords: ['gif', 'mp4', 'webm', 'video', 'animasi'],
  },
  {
    id: 'convert-audio',
    category: 'media',
    icon: 'audio',
    path: '/convert/audio',
    label: { en: 'Extract / Convert Audio', id: 'Ekstrak / Konversi Audio' },
    description: {
      en: 'Extract audio from video or convert MP3, WAV, AAC, OGG, and FLAC.',
      id: 'Ekstrak suara dari video atau ubah MP3, WAV, AAC, OGG, dan FLAC.',
    },
    tag: 'MP3 · WAV · FLAC',
    keywords: ['audio', 'mp3', 'wav', 'aac', 'ogg', 'opus', 'flac', 'extract', 'ekstrak', 'suara', 'musik'],
  },
  {
    id: 'convert-spreadsheet',
    category: 'archive',
    icon: 'spreadsheet',
    path: '/convert/spreadsheet',
    label: { en: 'Spreadsheet Converter', id: 'Konverter Spreadsheet' },
    description: {
      en: 'Convert between XLSX, ODS, CSV, and JSON in your browser.',
      id: 'Konversi antar XLSX, ODS, CSV, dan JSON langsung di browser.',
    },
    tag: 'XLSX · ODS · CSV',
    keywords: ['excel', 'xlsx', 'ods', 'csv', 'json', 'spreadsheet', 'tabel', 'libreoffice', 'calc'],
    featured: true,
  },
  {
    id: 'convert-docx',
    category: 'archive',
    icon: 'docx',
    path: '/convert/docx',
    label: { en: 'DOCX to TXT / HTML / MD', id: 'DOCX ke TXT / HTML / MD' },
    description: {
      en: 'Turn Word documents into clean plain text, Markdown, or HTML.',
      id: 'Ubah dokumen Word menjadi teks polos, Markdown, atau HTML yang bersih.',
    },
    tag: 'DOCX -> MD',
    keywords: ['docx', 'word', 'markdown', 'md', 'html', 'txt', 'dokumen'],
  },
  {
    id: 'convert-data',
    category: 'archive',
    icon: 'code-data',
    path: '/convert/data',
    label: { en: 'JSON · YAML · XML', id: 'JSON · YAML · XML' },
    description: {
      en: 'Convert JSON, YAML, and XML files or pasted text right on your device.',
      id: 'Ubah file atau teks JSON, YAML, dan XML langsung di perangkat Anda.',
    },
    tag: 'JSON · YAML · XML',
    keywords: ['json', 'yaml', 'yml', 'xml', 'data', 'config', 'konfigurasi'],
  },
  {
    id: 'json-csv',
    category: 'archive',
    icon: 'code-data',
    path: '/convert/json-to-csv',
    label: { en: 'JSON to CSV', id: 'JSON ke CSV' },
    description: {
      en: 'Convert back and forth between JSON lists and CSV tables with live preview.',
      id: 'Ubah data JSON dan tabel CSV bolak-balik dengan pratinjau langsung.',
    },
    tag: 'JSON <-> CSV',
    keywords: ['json', 'csv', 'data', 'tabel'],
  },
  {
    id: 'srt-vtt',
    category: 'archive',
    icon: 'subtitles',
    path: '/convert/srt-to-vtt',
    label: { en: 'SRT to VTT', id: 'SRT ke VTT' },
    description: {
      en: 'Convert subtitle timing between SubRip SRT and WebVTT.',
      id: 'Konversi format subtitle bolak-balik antara SRT dan WebVTT.',
    },
    tag: 'SRT <-> VTT',
    keywords: ['srt', 'vtt', 'subtitle', 'subtitel', 'webvtt', 'caption'],
  },
  {
    id: 'tools-zip',
    category: 'archive',
    icon: 'zip',
    path: '/tools/zip',
    label: { en: 'ZIP Create / Extract', id: 'Buat / Ekstrak ZIP' },
    description: {
      en: 'Bundle files into a ZIP archive or inspect and extract locally.',
      id: 'Bungkus beberapa file jadi ZIP atau ekstrak isinya secara lokal.',
    },
    tag: 'ZIP',
    keywords: ['zip', 'archive', 'arsip', 'extract', 'ekstrak', 'bundle', 'kompres'],
  },
  ...PRESET_TOOLS,
];

export interface FilterHomeToolsParams {
  category: 'all' | HomeToolCategory;
  query: string;
  lang: SupportedLang;
}

export function filterHomeTools(
  tools: HomeToolItem[],
  { category, query, lang }: FilterHomeToolsParams,
): HomeToolItem[] {
  const normalized = query.trim().toLowerCase();
  const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];

  return tools.filter((tool) => {
    if (tokens.length === 0 && category !== 'all' && tool.category !== category) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    const haystack = [
      tool.label[lang],
      tool.label.en,
      tool.label.id,
      tool.description[lang],
      tool.tag,
      tool.category,
      ...tool.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
