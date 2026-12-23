# Arsitektur Teknis: Convertkan

> Dokumen arsitektur tingkat tinggi (HLD) dan rinci (LLD) untuk Convertkan. Keputusan arsitektur penting beserta alasannya dicatat sebagai ADR di [decisions/README.md](decisions/README.md).

## 1. Ringkasan Arsitektur & Capability Map

Convertkan menggunakan arsitektur **100% client-side, local-first** tanpa backend wajib pada MVP hingga Fase 3. Semua pemrosesan berjalan di dalam *Web Worker* menggunakan WebAssembly dan WebCodecs.

| Module ID | Paket / Path | Tanggung Jawab | Bergantung Pada |
|---|---|---|---|
| `core` | `packages/core` | Tipe `Converter`, registri konverter, deteksi *magic bytes*, router format (`A → B → C`), algoritma *target-size*, antrean job & pembatalan | — |
| `presets` | `packages/presets` | Data JSON preset siap upload global & lokal (dengan `verifiedAt` & `sourceUrl`) + helper validasi | — |
| `ui` | `packages/ui` | Komponen UI bersama (Dropzone, FileQueue, TargetSizeControl, BeforeAfterSlider, ProgressBar, StatusBadge) | `core` |
| `converters` | `packages/converters` | Implementasi tiap konverter/kompresor (PDF, gambar, video/audio, Office, ebook, arsip, data, OCR) yang berjalan di worker | `core` |
| `web` | `apps/web` | Aplikasi React + Vite + React Router v7 (`ssr: false` + `prerender`), i18n EN/ID, PWA Workbox, SEO pages, halaman `/licenses` | `core`, `presets`, `ui`, `converters` |
| `api` *(masa depan)* | `apps/api` *(opsional)* | Backend Node.js + Express untuk konverter berlabel `engine: 'server'` jika suatu saat diperlukan | `core` |

**Arah dependensi (tanpa siklus):** `core`, `presets` → `ui`, `converters` → `web`.

## 2. Diagram Konteks & Alur Pemrosesan

### 2.1 Diagram Konteks Sistem
```mermaid
flowchart LR
    U["Pengguna (Browser / PWA)"] --> W["apps/web (React Router v7 Statis)"]
    CF["Cloudflare Pages (CDN + _headers)"] -->|"HTML / JS / CSS"| U
    R2["Cloudflare R2 (assets.convertkan.com)"] -->|"WASM > 25 MiB (cache-first)"| SW["Service Worker (Workbox)"]
    SW <--> W
    W -->|"Comlink RPC"| WK["Web Worker Pool (Single-Thread WASM / WebCodecs)"]
    W <-->|"Riwayat & Resep"| IDB["IndexedDB (idb-keyval)"]
```

### 2.2 Sequence Diagram: Main Thread ↔ Web Worker ↔ WASM
```mermaid
sequenceDiagram
    actor User
    participant UI as Main Thread (React + Zustand)
    participant Core as packages/core (Queue & Router)
    participant Worker as Web Worker (Comlink)
    participant Cache as Service Worker / R2

    User->>UI: Drop file / pilih preset / target KB
    UI->>Core: detectFormat(magicBytes) + findRoute(from, to)
    Core->>UI: Validasi estimasi RAM (navigator.deviceMemory)
    UI->>Worker: load() (dynamic import konverter)
    Worker->>Cache: Fetch .wasm (hanya saat pertama kali)
    Cache-->>Worker: Binary .wasm
    Worker-->>UI: Siap
    UI->>Worker: run(file, options, onProgress)
    loop Iterasi kompresi / proses halaman
        Worker-->>UI: onProgress(0..100)
    end
    Worker-->>UI: Blob hasil
    UI->>User: Preview sebelum/sesudah + tombol Unduh / ZIP
```

## 3. Struktur Monorepo & Konvensi Kode

```text
convertkan/
├─ apps/
│  └─ web/
│     ├─ app/
│     │  ├─ routes/          # rute EN/ID, convert, compress, pdf, presets, licenses, privacy
│     │  ├─ locales/         # en/ & id/ JSON (i18next)
│     │  └─ entry.client.tsx
│     ├─ public/             # _headers, icons PWA, robots.txt
│     ├─ react-router.config.ts
│     └─ vite.config.ts
├─ packages/
│  ├─ core/
│  │  ├─ src/
│  │  │  ├─ types.ts
│  │  │  ├─ detect.ts        # magic bytes detection
│  │  │  ├─ registry.ts
│  │  │  ├─ router.ts        # shortest-path graph A -> B -> C
│  │  │  ├─ target-size.ts   # binary search generik
│  │  │  └─ queue.ts         # antrean job & pembatalan
│  │  └─ tests/
│  ├─ converters/
│  │  ├─ src/                # pdf/, image/, media/, office/, ebook/, archive/, data/, ocr/
│  │  └─ __fixtures__/       # file sampel uji per format
│  ├─ presets/
│  │  └─ src/                # social.json, messaging.json, passport.json, id-sscasn.json, marketplace.json
│  └─ ui/
├─ docs/
│  └─ decisions/             # ADR
├─ LICENSE                   # AGPL-3.0-or-later (teks resmi GNU)
├─ TRADEMARK.md
├─ CONTRIBUTING.md           # DCO + header SPDX
├─ THIRD_PARTY_LICENSES.md
├─ pnpm-workspace.yaml
└─ package.json
```

**Header wajib di setiap file sumber baru:**
```ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian
```

**Perintah standar (setelah scaffold Fase 0):**
```bash
pnpm dev              # Menjalankan dev server apps/web
pnpm build            # Build + prerender HTML statis semua halaman SEO
pnpm test             # Unit test (Vitest) untuk core, presets, dan converters
pnpm test:e2e         # E2E Playwright (Chromium, Firefox, WebKit)
pnpm lint             # Linting & typecheck TypeScript
pnpm check:licenses   # Audit allowlist lisensi AGPL-3.0-or-later (blokir GPL-2.0-only & NC)
```

## 4. Desain Modul Inti (`packages/core`)

### 4.1 Deteksi Format (*Magic Bytes*)
Jangan mempercayai ekstensi nama file. Pembaca awal hanya mengambil `64 KB` pertama (`file.slice(0, 65536).arrayBuffer()`) untuk memeriksa *signature* byte (PDF `%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP/RIFF, HEIC `ftypheic`, ZIP/DOCX/XLSX/EPUB, MP4/MKV, dll.), dengan *fallback* ke MIME/ekstensi untuk format berbasis teks (`JSON`, `YAML`, `CSV`, `SRT`, `SVG`, `MD`).

### 4.2 Kontrak Konverter & Lazy Loading
Setiap konverter didaftarkan sebagai factory *dynamic import* agar mesin WASM tidak pernah masuk bundle awal:

```ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export interface Converter {
  id: string;                          // contoh: "pdf.compress.ghostscript"
  from: string[];                      // MIME / id format input
  to: string[];                        // MIME / id format output
  engine: 'local' | 'server';          // 'server' disiapkan untuk ekspansi opsional
  quality: 'lossless' | 'high' | 'beta' | 'experimental';
  wasmBytesHint?: number;              // ukuran unduhan awal untuk ditampilkan ke pengguna
  maxBytesHint?: number;               // batas aman perkiraan di perangkat standar
  load(): Promise<void>;               // memuat WASM on-demand
  run(
    files: File[],
    options: Record<string, unknown>,
    onProgress: (progress: number) => void,
  ): Promise<Blob[]>;
}
```

### 4.3 Router Format (`A → B → C`)
- Registri membangun graf berarah dari seluruh konverter terdaftar.
- Bobot setiap sisi ditentukan oleh `quality`: `lossless = 1`, `high = 2`, `beta = 5`, `experimental = 10`.
- Algoritma Dijkstra mencari rute berbobot terkecil saat tidak ada konverter langsung (misalnya `HEIC → PDF` dirutekan lewat `HEIC → JPG/PNG → PDF`).
- Jika ada langkah berlabel `beta`/`experimental`, UI menampilkan label tersebut *sebelum* proses dijalankan.

### 4.4 Algoritma Generik Kompres ke Target Ukuran
```ts
// Konsep binary search pada parameter kualitas (dipakai ulang oleh gambar, PDF, video, audio)
// Batas iterasi (mis. 7 langkah) mencegah waktu tunggu berlebihan.
// Jika kualitas minimum tetap > target, opsional lakukan 1–2 tahap downscale resolusi
// dan beri tahu pengguna hasil terkecil yang dapat dicapai.
```
- **Gambar:** binary search kualitas MozJPEG / WebP / AVIF (`0.05..0.95`), lalu turunkan dimensi bertahap jika perlu.
- **PDF:** coba profil Ghostscript (`prepress` → `printer` → `ebook` → `screen`) dan parameter DPI gambar sesuai target ukuran.
- **Video/Audio:** hitung bitrate target dari `targetBytes * 8 / durationSeconds` dikurangi *overhead* container & track audio, lalu sesuaikan jika melewati batas.

### 4.5 Antrean Job & Pembatalan
- State antrean dikelola di Zustand (`idle | loading-wasm | processing | done | error | cancelled`).
- Pembatalan menghentikan eksekusi dengan `worker.terminate()`, membersihkan `ObjectURL`, dan membuat ulang worker baru pada job berikutnya.

## 5. Manajemen Memori, Streaming & Kinerja Perangkat

- **Deteksi kapasitas perangkat:** Baca `navigator.deviceMemory` (fallback konservatif `4 GB` bila browser tidak mendukung) dan bandingkan terhadap perkiraan puncak memori (`ukuranFile * multiplierEngine`).
- **Pemrosesan batch berurutan:** Pada batch besar, proses satu file (atau maksimal 2 worker kecil untuk gambar ringan) agar tab mobile tidak terkena *Out-Of-Memory*.
- **Pembersihan sumber daya:** Panggil `URL.revokeObjectURL()` saat item dihapus/di-reset, bersihkan *virtual filesystem* WASM (`MEMFS`), dan *terminate* worker berat setelah idle.
- **Streaming media:** Gunakan kemampuan baca/tulis bertahap dari **Mediabunny (WebCodecs)** untuk video besar sehingga tidak perlu memuat seluruh file ke RAM sekaligus.

## 6. Distribusi Aset WASM, PWA Caching & Hosting

- **Cloudflare Pages:** Menayangkan HTML statis hasil prerender React Router v7, JS, CSS, dan file WASM berukuran `< 25 MiB`, serta konfigurasi header di `public/_headers`.
- **Cloudflare R2 (`assets.convertkan.com`):** Menyimpan file WASM berukuran `≥ 25 MiB` (seperti `ffmpeg.wasm`, modul Ghostscript/MuPDF besar, Pandoc WASM, atau LibreOffice WASM) dengan header `Access-Control-Allow-Origin` dan `Cross-Origin-Resource-Policy: cross-origin`.
- **Workbox (`vite-plugin-pwa`):**
  - Strategi *precache* untuk *app shell* (HTML/JS/CSS/ikon/locale).
  - Strategi *CacheFirst* (dengan versi/hash di nama file) untuk modul `.wasm` sehingga tool tetap berfungsi offline setelah dipakai pertama kali.
- **Tanpa `SharedArrayBuffer` / COOP-COEP global:** Lihat [ADR-0004](decisions/0004-no-sharedarraybuffer-for-ad-compatibility.md). Semua engine dirancang berjalan dalam mode single-thread di dalam Web Worker (paralelisme memakai beberapa worker jika aman).

## 7. Jalur Ekspansi Backend Opsional (`apps/api`)

Jika di masa depan dibutuhkan konversi berat sisi server (misalnya Office → PDF berfidelitas penuh untuk file raksasa atau perangkat lemah):
1. Tambahkan paket `apps/api` berbasis **Node.js + Express** (sesuai keahlian pemilik produk) yang mengatur antrean ke *worker* container (LibreOffice / Ghostscript / FFmpeg).
2. Daftarkan konverter baru dengan `engine: 'server'` di `packages/converters`.
3. UI akan otomatis menampilkan badge `☁️ Server` dan meminta persetujuan eksplisit pengguna sebelum file diunggah. Tidak ada komponen UI utama yang perlu ditulis ulang.
