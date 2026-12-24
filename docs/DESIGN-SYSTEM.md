# Design System: Convertkan

> Spesifikasi token warna, tipografi, spasi, bayangan, dan komponen UI siap pakai untuk `packages/ui` (Tailwind CSS). Untuk wireframe layar dan arsitektur informasi, lihat [UI-UX-AND-APP-DESIGN.md](UI-UX-AND-APP-DESIGN.md).

## 1. Fondasi Visual: *Soft Neo-Brutalist Utility*

Gaya visual Convertkan memadukan kehangatan editorial dengan kejelasan utilitas modern:
- **Garis tepi tegas namun tipis (`1px–1.5px`):** cukup untuk memberi struktur jelas tanpa terasa berat seperti neo-brutalisme ekstrem (`3px–4px`).
- **Bayangan *hard-offset* secara hemat:** hanya dipakai pada **App Window Frame (Dropzone utama)** (`4px 4px 0`) dan state *hover* kartu kategori (`2px 2px 0`). Jangan menambahkan bayangan offset pada setiap baris tabel atau tombol kecil agar halaman tetap tenang.
- **Pastel terarah:** warna pastel hanya dipakai untuk mengelompokkan kategori tool, highlight pill judul, dan banner status. Area baca dan area kerja tetap bersih putih/krem hangat (*Light*) atau arang hangat (*Dark*).

## 2. Design Tokens Lengkap (Light & Dark Mode)

Seluruh pasangan teks dan latar dirancang memenuhi target kontras **WCAG 2.1 AA** (≥ `4.5:1` untuk teks normal, ≥ `3:1` untuk elemen UI besar).

### 2.1 Surface, Ink & CTA

| Token | Light Mode (*Warm Paper*) | Dark Mode (*Warm Charcoal*) | Kegunaan |
|---|---|---|---|
| `--bg-canvas` | `#EDEAE1` | `#141413` | Latar belakang utama halaman |
| `--bg-surface` | `#F7F5EE` | `#1E1E1C` | Kartu utama, dropzone, panel pengaturan |
| `--bg-subtle` | `#E2DDD0` | `#282724` | Baris antrean file, tab tidak aktif, chip default |
| `--border-ink` | `#262420` | `#3F3E3A` | Border kartu utama, tombol outline, bingkai jendela |
| `--border-subtle` | `#C9C3B4` | `#2E2D2A` | Garis pemisah internal yang halus |
| `--text-primary` | `#181715` | `#F5F3EE` | Judul dan teks utama |
| `--text-secondary` | `#434039` | `#A8A59E` | Subjudul, deskripsi, hint, metadata |
| `--cta-bg` | `#1E1D1A` | `#F5F3EE` | Latar tombol aksi utama |
| `--cta-text` | `#F7F5EE` | `#111111` | Teks tombol aksi utama |
| `--highlight-yellow` | `#EFC543` | `#EAB308` | Pill highlight judul (`#100%Local`); teks selalu `#111111` |
| `--focus-ring` | `#1D4ED8` | `#60A5FA` | Outline fokus keyboard (`2px` + offset `2px`) |

### 2.2 Pastel Kategori Tool

| Token | Kategori | Light Mode | Dark Mode |
|---|---|---|---|
| `--cat-pdf` | **PDF** | `#F5D0D5` *(Muted Rose)* | `#3B1D24` |
| `--cat-image` | **Gambar** | `#F0DDA6` *(Warm Butter)* | `#382B14` |
| `--cat-media` | **Video & Audio** | `#DCD3F4` *(Muted Lavender)* | `#261F3D` |
| `--cat-office` | **Office & Ebook** | `#C3E3D1` *(Muted Sage Mint)* | `#14332A` |
| `--cat-preset` | **Preset & Privasi** | `#C4DDF2` *(Muted Sky)* | `#162C3D` |

### 2.3 Status Semantik

| Token | Light Mode | Dark Mode | Kegunaan |
|---|---|---|---|
| `--status-privacy` | `#065F46` | `#34D399` | Badge `🔒 Lokal`, status sukses |
| `--status-warn` | `#9A3D06` | `#FBBF24` | Label `Beta`, peringatan RAM / e-Meterai |
| `--status-exp` | `#5B21B6` | `#C4B5FD` | Label `Eksperimental` |
| `--status-error` | `#B91C1C` | `#F87171` | Error validasi/file rusak, aksi destruktif |

### 2.4 Shadow & Elevation

| Token | Light Mode | Dark Mode | Kegunaan |
|---|---|---|---|
| `--shadow-frame` | `4px 4px 0px #262420` | `4px 4px 0px #000000` | Bingkai jendela Dropzone utama |
| `--shadow-card-hover` | `2px 2px 0px #262420` | `2px 2px 0px #000000` | Saat kursor mengarah ke kartu kategori / preset |
| `--shadow-none` | `none` | `none` | Default state komponen workspace |

### 2.5 Contoh Implementasi `tokens.css` (Siap Salin ke `packages/ui`)

```css
/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* Copyright (C) 2026 Andika Palian */

:root {
  --bg-canvas: #edeae1;
  --bg-surface: #f7f5ee;
  --bg-subtle: #e2ddd0;
  --border-ink: #262420;
  --border-subtle: #c9c3b4;
  --text-primary: #181715;
  --text-secondary: #434039;
  --cta-bg: #1e1d1a;
  --cta-text: #f7f5ee;
  --highlight-yellow: #efc543;
  --focus-ring: #1d4ed8;

  --cat-pdf: #f5d0d5;
  --cat-image: #f0dda6;
  --cat-media: #dcd3f4;
  --cat-office: #c3e3d1;
  --cat-preset: #c4ddf2;

  --status-privacy: #065f46;
  --status-warn: #9a3d06;
  --status-exp: #5b21b6;
  --status-error: #b91c1c;

  --shadow-frame: 4px 4px 0px #262420;
  --shadow-card-hover: 2px 2px 0px #262420;
}

.dark {
  --bg-canvas: #141413;
  --bg-surface: #1e1e1c;
  --bg-subtle: #282724;
  --border-ink: #3f3e3a;
  --border-subtle: #2e2d2a;
  --text-primary: #f5f3ee;
  --text-secondary: #a8a59e;
  --cta-bg: #f5f3ee;
  --cta-text: #111111;
  --highlight-yellow: #eab308;
  --focus-ring: #60a5fa;

  --cat-pdf: #3b1d24;
  --cat-image: #382b14;
  --cat-media: #261f3d;
  --cat-office: #14332a;
  --cat-preset: #162c3d;

  --status-privacy: #34d399;
  --status-warn: #fbbf24;
  --status-exp: #c4b5fd;
  --status-error: #f87171;

  --shadow-frame: 4px 4px 0px #000000;
  --shadow-card-hover: 2px 2px 0px #000000;
}
```

## 3. Tipografi, Spasi & Grid

### 3.1 Font Family (Self-Hosted `.woff2` Subset)
Seluruh font disimpan lokal di `apps/web/public/fonts/` agar **bebas request pihak ketiga** (selaras klaim privasi) dan LCP tetap cepat:
- **Display / Heading:** `Plus Jakarta Sans` (weight `700`, `800`, *letter-spacing* `-0.02em`).
- **Body / UI:** `Inter` (weight `400`, `500`, `600`).
- **Monospace:** `JetBrains Mono` (weight `400`, `500`) — khusus ukuran file (`184 KB`), ekstensi (`.HEIC`), dan commit hash (`#abc1234`).

### 3.2 Skala Tipografi
| Peran | Ukuran | Line Height | Weight |
|---|---|---|---|
| Hero H1 (Desktop / Mobile) | `44px` / `30px` | `1.15` | `800` |
| Section H2 | `28px` | `1.25` | `700` |
| Card Title H3 | `18px` | `1.35` | `700` |
| Body | `15px` | `1.6` | `400` |
| UI Control / Button | `14px` | `1.2` | `600` |
| Caption / Metadata / Badge | `12px` | `1.4` | `500` |

### 3.3 Spasi, Radius & Kontainer
- **Skala spasi:** kelipatan `4px` (`4, 8, 12, 16, 24, 32, 48, 64 px`).
- **Radius sudut:** `8px` (tombol/input), `12px` (kartu kategori/alert), `16px` (*App Window Frame*), `9999px` (pill/badge).
- **Lebar maksimum kontainer:** `1120px` (Beranda), `1040px` (Workspace Tool), padding horizontal `16px` (mobile) / `24px` (desktop).

## 4. Spesifikasi Komponen Inti (`packages/ui`)

### 4.1 Button
| Varian | Gaya | Kegunaan |
|---|---|---|
| `primary` | Latar `--cta-bg`, teks `--cta-text`, border `1.5px solid --border-ink`, radius `8px` | Aksi utama (*Pilih File*, *Proses*, *Unduh ZIP*) |
| `secondary` | Latar `--bg-surface`, teks `--text-primary`, border `1.5px solid --border-ink`, radius `8px` | Aksi pendamping (*Pilih Folder*, *Ubah Preset*) |
| `ghost` | Tanpa border/latar, hover `--bg-subtle` | Navigasi navbar, tombol tutup/ikon |
| `destructive` | Border & teks `--status-error`, latar transparan | *Batal Proses*, *Hapus Riwayat* |

State: *hover* menggeser `-1px, -1px` ringan pada `primary`/`secondary` (kecuali `reduced-motion`); *disabled* opacity `50%` + `cursor-not-allowed`; *focus-visible* memakai `outline: 2px solid var(--focus-ring); outline-offset: 2px`.

### 4.2 Pill & Badge
- **Headline Highlight Pill (`#100%Local`):** latar `--highlight-yellow`, teks `#111111`, border `1.5px solid #111111`, radius `9999px`, padding `2px 12px`, display `inline-block`.
- **Privacy Badge (`🔒 Lokal`):** teks & ikon `--status-privacy`, border `1px solid`, radius `9999px`.
- **Quality Badge:** `Beta` (`--status-warn`) dan `Eksperimental` (`--status-exp`) wajib tampil sebelum proses berjalan pada tool terkait.
- **Category Tag:** latar pastel kategori (`--cat-*`), teks `--text-primary`, font monospace `12px`.

### 4.3 App Window Frame & Universal Dropzone
- **Bingkai luar:** latar `--bg-surface`, border `1.5px solid var(--border-ink)`, radius `16px`, bayangan `--shadow-frame`.
- **Bilah atas (window bar):** tinggi `44px`, latar `--bg-subtle`, border bawah `1px solid var(--border-ink)`, berisi 3 titik jendela dekoratif + tab kategori cepat (`Semua | PDF | Gambar | Video | Preset`) + badge `🔒 Lokal`.
- **Area drop dalam:** border putus-putus `1.5px dashed var(--border-ink)`, radius `12px`, padding `40px 24px` (desktop) / `28px 16px` (mobile). Pada state `drag-over`, latar berubah ke tint kuning lembut (`#FEF3C7` Light / `#382B14` Dark) dan border menjadi solid.

### 4.4 Pastel Category Card
- Latar memakai token `--cat-*`, border `1.5px solid var(--border-ink)`, radius `12px`, padding `20px`.
- Isi: ikon berbingkai putih, judul H3, deskripsi 1 baris, dan daftar 3–4 tautan cepat ke tool populer.
- Hover: `transform: translate(-2px, -2px)` + `box-shadow: var(--shadow-card-hover)`.

### 4.5 File Queue Item & Progress Bar
- Baris datar dengan latar `--bg-subtle`, border `1px solid var(--border-subtle)`, radius `8px`.
- Menampilkan badge format monospace (hasil deteksi *magic bytes*), nama file terpotong rapi (`truncate`), ukuran awal → akhir monospace, status, dan tombol hapus `[×]` (`44×44px` hit area di mobile).
- Progress bar tinggi `8px`, trek `--bg-surface` berbingkai `1px solid var(--border-ink)`, isi solid `--cta-bg` (atau `--status-privacy` saat selesai).

### 4.6 Before/After Preview Slider & Alert Banner
- **Preview Slider:** bingkai `1px solid var(--border-ink)` dengan garis pemisah vertikal hitam `2px` dan pegangan lingkaran `32px` yang dapat digeser via mouse, sentuhan, maupun tombol panah keyboard (`ArrowLeft`/`ArrowRight`).
- **Alert Banner:** border kiri `4px` berwarna sesuai status (`--status-warn` untuk peringatan RAM/e-Meterai, `--status-exp` untuk persetujuan unduhan WASM besar, `--status-error` untuk error file rusak/password).

## 5. Ilustrasi & Motion

- **Ilustrasi dekoratif:** bergaya *editorial line-art* geometris sederhana (segitiga, lingkaran, kubus) memakai palet pastel + outline `#111111`. Hanya boleh muncul di sudut hero **Beranda (desktop/tablet)**, wajib **SVG inline dengan total ukuran < 5 KB**. Dilarang muncul di halaman Workspace Tool atau mobile sempit.
- **Motion:** transisi singkat `150ms ease-out` untuk hover, tab, dan perubahan state dropzone. Wajib menyediakan aturan global:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```
