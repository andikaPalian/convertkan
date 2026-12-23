# Spesifikasi Produk & MVP: Convertkan

> **Status: Final (23 Desember 2026).** Dokumen keputusan berdasarkan persetujuan pemilik produk (hak cipta: Andika Palian). Riset kompetitor ada di [riset-kompetitor-dan-peluang.md](riset-kompetitor-dan-peluang.md).

## 1. Keputusan Produk

| Topik | Keputusan | Dampak ke desain |
|---|---|---|
| Target pengguna | Global | UI bahasa Inggris sebagai default, Bahasa Indonesia tersedia sejak rilis, i18n dipasang dari hari pertama. Preset negara (termasuk Indonesia) menjadi salah satu kumpulan preset |
| Model bisnis | 100% gratis (donasi/iklan) | Tidak ada paywall, kuota, maupun akun. Iklan ditempatkan di luar alur kerja (lihat bagian 7) |
| Lisensi kode | Open source (`AGPL-3.0-or-later`) + DCO | Boleh memakai Ghostscript, MuPDF, Pandoc, dan `ffmpeg.wasm` standar. Lihat kebijakan lisensi di bagian 4 |
| Infrastruktur | 100% lokal / statis | Semua konversi berjalan di browser. Hosting statis (Cloudflare Pages) tanpa backend |
| Cakupan format | Sebanyak mungkin yang bisa dikonversi dan dikompres | Arsitektur berbasis registri konverter + router otomatis, dirilis bertahap per kategori |
| Platform | Web + PWA | Bisa di-install, jalan offline, Share Target di Android |
| Tech stack | React (frontend). Kalau nanti butuh backend: Node.js + Express | Lihat bagian 3 |
| Akun | Tanpa akun | Riwayat dan resep disimpan lokal di IndexedDB |
| Brand | Convertkan | Hak cipta: **Andika Palian**. Merek dilindungi terpisah lewat `TRADEMARK.md`. Domain dibeli nanti (sementara pakai placeholder `convertkan.com`) |

## 2. Prinsip Produk

1. **File tidak pernah meninggalkan perangkat.** Tidak ada endpoint upload. Ini bisa dibuktikan: semua tool tetap berjalan saat offline.
2. **Tanpa limit buatan.** Satu-satunya batas adalah kemampuan perangkat (RAM/CPU). Kalau file terlalu besar untuk perangkat, tampilkan peringatan sebelum diproses, bukan sesudahnya.
3. **Tanpa dark pattern.** Tidak ada watermark, tidak wajib daftar, tidak ada pop-up iklan di tengah proses.
4. **Cepat di perangkat lemah.** Bundle awal kecil; mesin konversi (WASM) dimuat hanya saat tool dipakai, lalu di-cache.
5. **Jujur soal kualitas.** Konversi yang hasilnya terbatas (misalnya PDF → Word secara lokal) diberi label "Beta" beserta penjelasan keterbatasannya.

## 3. Arsitektur Teknis

### 3.1 Stack

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript | Registri konverter butuh tipe yang ketat |
| Framework | React + Vite + **React Router v7 (framework mode, `ssr: false` + `prerender`)** | Tetap React murni, tapi setiap halaman tool (misalnya `/en/convert/heic-to-jpg`) di-render jadi HTML statis supaya terindeks Google. SEO adalah sumber trafik utama converter |
| Styling | Tailwind CSS | Cepat dan bundle kecil |
| State | Zustand | Ringan, cukup untuk antrean file |
| Worker | Web Worker + Comlink | Semua proses berat di luar thread UI |
| PWA | vite-plugin-pwa (Workbox) | Offline, installable, Share Target |
| i18n | i18next + react-i18next | Global sejak awal; URL per bahasa (`/en`, `/id`) dengan `hreflang` |
| Penyimpanan lokal | IndexedDB (idb-keyval) | Riwayat, resep, pengaturan |
| ZIP | fflate | Cepat dan berlisensi MIT |
| Test | Vitest (unit konverter) + Playwright (E2E di Chromium, Firefox, WebKit) | Konverter harus diuji dengan file sampel nyata |
| Monorepo | pnpm workspaces | Siap ditambah `apps/api` (Express) nanti tanpa pindah repo |

### 3.2 Struktur repo

```
convertkan/
├─ apps/
│  └─ web/                 # React app (UI, routing, halaman SEO)
├─ packages/
│  ├─ core/                # tipe Converter, registri, router format, antrean job
│  ├─ converters/          # satu folder per konverter, masing-masing jalan di worker
│  ├─ presets/             # preset dalam JSON (sosial media, portal pemerintah, email)
│  └─ ui/                  # komponen bersama (dropzone, preview, slider sebelum/sesudah)
├─ docs/
└─ (nanti) apps/api/       # Node.js + Express, hanya kalau suatu saat butuh server
```

### 3.3 Kontrak konverter

Setiap konverter adalah modul terpisah yang dimuat lewat dynamic import, sehingga mesin WASM-nya tidak masuk bundle awal.

```ts
interface Converter {
  id: string;                          // "image.heic-to-jpg"
  from: string[];                      // MIME/ekstensi input
  to: string[];                        // MIME/ekstensi output
  engine: 'local' | 'server';          // 'server' disiapkan untuk masa depan
  quality: 'lossless' | 'high' | 'beta';
  maxBytesHint?: number;               // batas aman perkiraan per perangkat
  load(): Promise<void>;               // memuat WASM on-demand
  run(
    files: File[],
    options: Record<string, unknown>,
    onProgress: (p: number) => void,
  ): Promise<Blob[]>;
}
```

- **Router format:** registri membentuk graf `format → format`. Kalau tidak ada konverter langsung A → C, router mencari rute terpendek A → B → C dengan bobot kualitas (rute lossless diutamakan).
- **Kompres ke target ukuran:** fungsi generik yang melakukan binary search pada parameter kualitas/resolusi/bitrate sampai hasil ≤ target. Dipakai ulang oleh tool gambar, PDF, video, dan audio.
- **Kalau nanti ada backend:** cukup tambahkan konverter dengan `engine: 'server'` yang memanggil `apps/api`. UI tidak perlu berubah.

### 3.4 Alur

```mermaid
flowchart LR
    A["Drop / paste / share file"] --> B["Deteksi format (magic bytes)"]
    B --> C["Saran aksi + router format"]
    C --> D["Cek ukuran vs kemampuan perangkat"]
    D --> E["Web Worker: load WASM on-demand"]
    E --> F["Proses + progress"]
    F --> G["Preview sebelum/sesudah"]
    G --> H["Unduh satuan / ZIP"]
```

### 3.5 Hosting

- **Cloudflare Pages** untuk situs statis (bandwidth gratis tanpa batas, header diatur lewat file `_headers`).
- **Batas 25 MiB per file di Cloudflare Pages.** File WASM besar (ffmpeg.wasm sekitar 30 MB, LibreOffice WASM puluhan MB atau lebih) ditaruh di **Cloudflare R2** (gratis sampai 10 GB, tanpa biaya egress) di subdomain sendiri, misalnya `assets.convertkan.com`, dengan header CORS dan `Cross-Origin-Resource-Policy: cross-origin`.
- Service worker meng-cache WASM yang sudah pernah diunduh, sehingga pemakaian berikutnya tetap jalan offline.

## 4. Kebijakan Lisensi (Open Source: AGPL-3.0-or-later)

Proyek ini dirilis dengan lisensi **`AGPL-3.0-or-later`** atas nama pemegang hak cipta **Andika Palian**, menggunakan **DCO** (`CONTRIBUTING.md`) untuk kontributor, dan melindungi nama/logo Convertkan secara terpisah lewat `TRADEMARK.md`.

| Status | Lisensi | Aturan |
|---|---|---|
| ✅ Boleh | MIT, BSD, Apache-2.0, ISC, Zlib, MPL-2.0, LGPL-2.1/3.0, GPL-2.0-or-later, GPL-3.0, AGPL-3.0 | Cantumkan di `THIRD_PARTY_LICENSES.md` dan halaman `/licenses` |
| ❌ Dilarang | **`GPL-2.0-only`** (tidak kompatibel dengan AGPL-3.0) dan lisensi **non-komersial** (CC-BY-NC, model AI seperti RMBG-1.4) | Tidak boleh masuk bundle. Situs ini menampilkan iklan, jadi dihitung penggunaan komersial |

Kewajiban dan konsekuensi teknis:
- **Kewajiban Pasal 13 AGPL-3.0:** repo publik, link **"Source code"** di footer situs mengarah ke commit/versi yang sedang di-deploy, halaman `/licenses` berisi atribusi pihak ketiga, serta mempublikasikan script build jika membuat build WASM kustom.
- **PDF:** kini bisa memakai **Ghostscript WASM** (AGPL-3.0) untuk kompresi PDF standar industri dan **MuPDF WASM** (AGPL-3.0) untuk render/ekstraksi terstruktur, selain `pdf-lib` (MIT), `@embedpdf/pdfium` (MIT/Apache-2.0), dan `qpdf-wasm` (Apache-2.0).
- **Dokumen & Ebook:** kini bisa memakai **Pandoc WASM** (GPL-2.0-or-later, kompatibel AGPL-3.0) untuk konversi lintas format yang jauh lebih luas.
- **Video:** tetap mengutamakan **WebCodecs lewat Mediabunny** (MPL-2.0) karena akselerasi hardware jauh lebih cepat; cadangannya kini bisa memakai build standar **`ffmpeg.wasm`** (GPL-3.0) tanpa perlu build kustom LGPL.
- Setiap dependency baru wajib dicek lisensinya secara otomatis di CI (allowlist lisensi yang kompatibel dengan `AGPL-3.0-or-later` dan melarang `GPL-2.0-only` serta lisensi non-komersial).

## 5. Matriks Format (Semua Diproses Lokal)

Label kualitas: **✅** hasil setara tool server · **🟡 Beta** hasil terbatas · **🧪 Eksperimental** berat/belum matang.

### 5.1 PDF (Fase 1)
| Fitur | Pustaka | Label |
|---|---|---|
| Gabung, pisah, hapus/urutkan/ekstrak halaman, putar | pdf-lib | ✅ |
| PDF → JPG/PNG/WebP | PDFium / MuPDF WASM | ✅ |
| JPG/PNG/WebP/HEIC → PDF | pdf-lib (+ decoder gambar) | ✅ |
| Kompres PDF (optimasi font, gambar, downsampling, hapus objek tak terpakai) + target ukuran | Ghostscript WASM + pdf-lib | ✅ |
| Kunci/buka password, enkripsi | qpdf-wasm | ✅ |
| Watermark, nomor halaman, hapus metadata | pdf-lib | ✅ |
| PDF → TXT | MuPDF WASM / PDFium | ✅ |
| PDF → DOCX (teks + gambar, tata letak sederhana) | MuPDF WASM + docx (MIT) | 🟡 Beta (Fase 3) |

### 5.2 Gambar (Fase 1)
| Fitur | Pustaka | Label |
|---|---|---|
| Konversi JPG, PNG, WebP, AVIF, GIF (statis), BMP, ICO, TIFF | jSquash (Apache-2.0), magick-wasm (Apache-2.0) | ✅ |
| HEIC/HEIF → apa saja | libheif-js (LGPL, modul terpisah) | ✅ |
| SVG → PNG/JPG | Canvas bawaan browser | ✅ |
| PSD, RAW kamera → JPG/PNG | magick-wasm | 🟡 |
| Kompres + **target ukuran**, resize, crop, hapus EXIF/GPS | jSquash + kode sendiri | ✅ |

### 5.3 Video & Audio (Fase 2)
| Fitur | Pustaka | Label |
|---|---|---|
| Konversi MP4, WebM, MOV, MKV | Mediabunny (WebCodecs) | ✅ di Chrome/Edge; dukungan Safari/Firefox bervariasi, ada fallback ke ffmpeg.wasm (build standar) |
| Kompres video (resolusi, bitrate, **target ukuran**), potong, putar | Mediabunny | ✅ |
| Video → GIF, GIF → MP4 | Mediabunny + gifenc (MIT) | ✅ |
| Ekstrak audio, konversi AAC/M4A, Opus/OGG, WAV, FLAC, MP3 | Mediabunny + ffmpeg.wasm (build standar) (MP3/FLAC) | ✅ |
| Format lama (AVI, WMV, FLV, 3GP) | ffmpeg.wasm (build standar) (single-thread) | 🟡 lambat |

### 5.4 Dokumen Office (Fase 3)
| Fitur | Pustaka | Label |
|---|---|---|
| XLSX ↔ XLS ↔ ODS ↔ CSV ↔ JSON | SheetJS Community Edition (Apache-2.0) | ✅ |
| DOCX → HTML / TXT / Markdown | mammoth (BSD-2) | ✅ |
| Markdown / HTML / TXT → DOCX | docx (MIT) | ✅ |
| DOCX ↔ ODT ↔ Markdown ↔ HTML ↔ RTF ↔ LaTeX ↔ RST | Pandoc WASM (GPL-2.0-or-later) | ✅ |
| DOCX / XLSX / PPTX / ODT → PDF dengan tata letak setia | LibreOffice WASM (ZetaOffice, LibreOffice MPL-2.0) | 🧪 Eksperimental: unduhan awal puluhan MB, butuh RAM besar, dimuat hanya setelah pengguna setuju. Syarat lisensi binary ZetaOffice harus diverifikasi sebelum dipakai |

### 5.5 Ebook (Fase 3)
| Fitur | Pustaka | Label |
|---|---|---|
| EPUB → PDF / TXT / HTML | MuPDF WASM / Pandoc WASM / foliate-js | ✅ / 🟡 |
| TXT / HTML / Markdown → EPUB | Pandoc WASM / fflate | ✅ |
| MOBI / AZW3 → EPUB | foliate-js (pembaca MOBI) | 🧪 |

### 5.6 Lain-lain (dikerjakan bertahap, karena kecil dan murah)
| Kategori | Fitur | Pustaka |
|---|---|---|
| Arsip | Buat/ekstrak ZIP; ekstrak RAR, 7z, TAR, GZ | fflate, libarchive.js (BSD/MIT) |
| Data | JSON ↔ YAML ↔ CSV ↔ XML | pustaka MIT kecil |
| Subtitle | SRT ↔ VTT ↔ ASS | kode sendiri |
| Font | TTF ↔ WOFF ↔ WOFF2 | wawoff2 (MIT) |
| OCR | Gambar/PDF hasil scan → teks / PDF yang bisa dicari | tesseract.js (Apache-2.0) |

## 6. Preset Global

Disimpan sebagai JSON di `packages/presets`, sehingga bisa diperbarui tanpa mengubah kode. **Setiap nilai wajib diverifikasi ke sumber resmi sebelum rilis** dan dicatat tanggal verifikasinya.

- **Sosial media:** rasio dan resolusi postingan/story/thumbnail Instagram, TikTok, YouTube, X, LinkedIn, Facebook.
- **Pesan & email:** batas lampiran email umum (Gmail/Outlook), WhatsApp, Telegram, Discord.
- **Pas foto & visa:** ukuran foto paspor/visa beberapa negara (misalnya US 2x2 inci, Schengen 35x45 mm), termasuk batas KB untuk formulir online.
- **Portal per negara:** Indonesia (SSCASN/CPNS: JPG ≤ 200 KB, PDF ≤ 1 MB), lalu negara lain berdasarkan trafik.
- **Marketplace:** Amazon, Shopee, Tokopedia, Etsy (resolusi dan latar foto produk).

## 7. Monetisasi: Iklan & Donasi

- **Donasi:** Ko-fi atau Buy Me a Coffee (global), Saweria/Trakteer (Indonesia). Ditampilkan sopan setelah proses selesai, tidak menghalangi tombol unduh.
- **Iklan:** hanya di slot statis di luar area kerja (sidebar/footer halaman, artikel panduan). Tidak ada pop-up, interstitial, atau iklan sebelum tombol unduh.
- **Bentrok teknis yang harus dihindari:** iklan (AdSense) gagal dimuat di halaman yang memakai cross-origin isolation (header COOP/COEP), sedangkan WASM multi-thread (`SharedArrayBuffer`) membutuhkan header itu. Keputusannya:
  - Semua konverter **dirancang agar tidak memerlukan `SharedArrayBuffer`**: memakai WASM single-thread, paralelisme lewat beberapa worker, dan WebCodecs untuk video.
  - Kalau suatu saat ada tool yang wajib multi-thread, tool itu dijalankan di route khusus yang terisolasi **tanpa iklan**.
- **Privasi & regulasi global:** iklan personalisasi di UE/UK/California membutuhkan consent banner (CMP bersertifikat Google untuk AdSense). Alternatif yang lebih selaras dengan citra privasi: jaringan iklan tanpa tracking seperti EthicalAds atau Carbon Ads.
- **CSP ketat:** skrip pihak ketiga dibatasi ke domain iklan/analitik yang diizinkan. Analitik memakai tool tanpa cookie (misalnya Cloudflare Web Analytics).

## 8. Fitur Non-Format (Lintas Kategori)

| Fitur | Fase |
|---|---|
| Halaman `/licenses` + link Source Code (commit aktif) sesuai Pasal 13 AGPL | 0 |
| Kotak drop universal + deteksi format otomatis + saran aksi | 1 |
| Batch tanpa batas, drop folder, unduh ZIP | 1 |
| Kompres ke target ukuran | 1 |
| Preview sebelum/sesudah + perkiraan ukuran | 1 |
| PWA offline + Share Target + paste dari clipboard | 1 |
| i18n EN + ID, halaman SEO per pasangan format | 1 |
| Riwayat lokal (IndexedDB), bisa dihapus satu klik | 2 |
| Workflow/resep berantai, bisa dibagikan lewat URL | 3 |
| Sensor otomatis data pribadi (pola NIK, SSN, nomor kartu, dsb.) | 3 |
| Watermark dokumen identitas ("Hanya untuk keperluan …") | 2 |
| Penjaga tanda tangan digital (peringatan sebelum kompres/edit PDF yang sudah ditandatangani) | 2 |
| AI lokal: hapus latar belakang (hanya model berlisensi Apache/MIT, misalnya U²-Net, MODNet), pas foto otomatis | 4 |
| Scan HP → laptop via WebRTC P2P (butuh server signaling kecil, bisa pakai Cloudflare Workers/Durable Objects) | 4 |

## 9. Roadmap

| Fase | Isi | Kriteria selesai |
|---|---|---|
| **0. Fondasi** | Monorepo, React Router v7 + prerender, Tailwind, i18n EN/ID, registri konverter + router format, worker + Comlink, PWA, halaman `/licenses` & link Source Code, deploy ke Cloudflare Pages, CI lisensi | Halaman tool kosong ter-prerender, Lighthouse ≥ 90, berjalan offline |
| **1. PDF + Gambar + ZIP** | Semua baris ✅ di 5.1 dan 5.2 (Ghostscript WASM + MuPDF WASM untuk PDF), kompres ke target ukuran, preset sosial media dan SSCASN, batch + ZIP | Tiap konverter punya test dengan file sampel; bisa dipakai di Chrome, Firefox, dan Safari terbaru (desktop + mobile) |
| **2. Video & Audio** | Mediabunny + ffmpeg.wasm (dari R2), kompres video ke target ukuran, GIF, ekstrak audio, riwayat lokal | Video 100 MB selesai tanpa crash di laptop RAM 8 GB |
| **3. Office + Ebook + OCR + Data** | SheetJS, mammoth, docx, Pandoc WASM, EPUB, tesseract.js, arsip RAR/7z, resep berantai, PDF → DOCX (Beta), LibreOffice WASM (Eksperimental) | Label Beta/Eksperimental tampil jelas; WASM besar hanya diunduh setelah pengguna setuju |
| **4. Pembeda** | AI lokal, scan HP → laptop, bahasa tambahan (ES, PT, HI, dsb.) sesuai data trafik | — |

## 10. Batas Perangkat & Penanganannya

- Baca `navigator.deviceMemory` dan ukuran file sebelum proses. Kalau berisiko, tampilkan peringatan dan saran (misalnya pisah file, turunkan resolusi).
- Proses file satu per satu di batch besar dan lepaskan memori setelah tiap file (`URL.revokeObjectURL`, terminate worker).
- Gunakan streaming bila didukung (Mediabunny mendukung baca/tulis bertahap) agar video besar tidak dimuat penuh ke RAM.
- Tampilkan progress nyata, bukan spinner tanpa angka.

## 11. Risiko Utama

| Risiko | Mitigasi |
|---|---|
| Konversi Office → PDF lokal berat dan belum matang | Label Eksperimental; kalau nanti diperlukan, tambahkan `apps/api` (Express + LibreOffice) sebagai opsi server yang bisa dipilih pengguna |
| Dukungan WebCodecs berbeda antar browser | Deteksi fitur, fallback ke ffmpeg.wasm, uji di tiga engine browser |
| Pelanggaran lisensi tidak sengaja | Allowlist lisensi di CI (tolak GPL-2.0-only dan lisensi non-komersial), review setiap dependency baru |
| Clone situs memakai nama/logo Convertkan | Lindungi merek lewat `TRADEMARK.md` dan pertimbangkan pendaftaran merek ke DJKI |
| Pendapatan iklan kecil di awal | Biaya hosting mendekati nol; fokus ke SEO halaman pasangan format dan preset |
| Persaingan SEO global | Halaman per pasangan format dan per preset, konten panduan singkat, multi-bahasa dengan `hreflang` |

## 12. Langkah Berikutnya

- [x] Finalisasi keputusan produk, stack, dan lisensi (`AGPL-3.0-or-later` + DCO, hak cipta Andika Palian).
- [x] Siapkan file lisensi dan tata kelola (`LICENSE`, `TRADEMARK.md`, `CONTRIBUTING.md`, `THIRD_PARTY_LICENSES.md`, `README.md`).
- [ ] Scaffold **Fase 0** (fondasi monorepo `pnpm`, React Router v7 + prerender, Tailwind, i18n EN/ID, registri konverter, Web Worker + Comlink, PWA, halaman `/licenses`, CI lisensi).
- [ ] Siapkan kumpulan file sampel uji per format di `packages/converters/__fixtures__`.
- [ ] Verifikasi nilai preset ke sumber resmi sebelum Fase 1 dirilis.
