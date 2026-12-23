# Product Requirements Document (PRD): Convertkan

| Atribut | Nilai |
|---|---|
| **Produk** | Convertkan |
| **Pemilik / Hak Cipta** | Andika Palian |
| **Lisensi** | `AGPL-3.0-or-later` (+ DCO, merek di `TRADEMARK.md`) |
| **Versi Dokumen** | 1.0 (Final) |
| **Tanggal** | 23 Desember 2026 |
| **Platform** | Web App & PWA (100% lokal di browser / client-side) |
| **Target Pasar** | Global (EN default, ID tersedia sejak rilis) |
| **Domain Sementara** | `convertkan.com` |

> Dokumen ini mendefinisikan **apa** yang dibangun, **mengapa**, **untuk siapa**, dan **kriteria keberhasilannya**. Detail teknis ada di [ARCHITECTURE.md](ARCHITECTURE.md) dan matriks lengkap format ada di [spesifikasi-produk-mvp.md](spesifikasi-produk-mvp.md).

---

## 1. Ringkasan Eksekutif & Visi Produk

**Visi:** Menjadi utilitas konversi dan kompresi file web paling tepercaya, cepat, dan bebas hambatan di dunia — tempat siapa pun bisa memproses dokumen sensitif maupun media sehari-hari langsung di perangkatnya tanpa unggah ke server, tanpa batasan harian buatan, tanpa akun, dan tanpa watermark.

**Proposisi nilai inti:**
1. **Privasi yang bisa dibuktikan:** Semua proses berjalan di browser memakai WebAssembly dan WebCodecs; tetap berfungsi offline dan tidak ada request upload.
2. **Tanpa limit buatan:** Satu-satunya batas adalah RAM/CPU perangkat pengguna, dengan peringatan jujur *sebelum* proses dimulai.
3. **Kompres ke target ukuran nyata:** Pengguna bisa menentukan target spesifik (misalnya `≤ 200 KB` atau `≤ 1 MB`), bukan hanya *Low/Medium/High*.
4. **Preset siap pakai & workflow:** Preset untuk kebutuhan sosial media, email, visa/paspor, marketplace, serta portal pemerintah (seperti SSCASN/CPNS), ditambah rencana *workflow* berantai.
5. **Transparan & open source:** Berlisensi `AGPL-3.0-or-later` sehingga siapa pun dapat mengaudit kode dan sekaligus memungkinkan pemakaian engine kelas industri (Ghostscript, MuPDF, Pandoc, `ffmpeg.wasm`).

## 2. Pernyataan Masalah

Berdasarkan riset terhadap 15 kompetitor populer di [riset-kompetitor-dan-peluang.md](riset-kompetitor-dan-peluang.md):
- **Limit harian & *paywall* akhir:** Pengguna sering terkena batas 1–10 tugas per hari atau *credit system* membingungkan, bahkan baru terblokir *setelah* file selesai diunggah dan diproses.
- **Risiko privasi:** Dokumen sensitif (KTP, ijazah, slip gaji, kontrak) harus diunggah ke server pihak ketiga tanpa cara membuktikan penghapusan file.
- **Iklan agresif & UX lambat:** Halaman penuh pop-up/tracker, satu tool hanya untuk satu langkah, lambat di HP kelas menengah/bawah dan boros kuota seluler.
- **Minim kontrol kompresi:** Hampir tidak ada kompresi otomatis ke target ukuran (KB/MB) maupun preset untuk kebutuhan portal/platform.

## 3. Tujuan & Metrik Keberhasilan (KPI)

| Kategori | Metrik | Target |
|---|---|---|
| **Privasi** | Payload upload file ke server selama proses konversi | **0 byte** (diverifikasi otomatis di E2E Playwright) |
| **Performa (CWV)** | Largest Contentful Paint (LCP) | `< 2.0 detik` pada koneksi 4G |
| **Performa (CWV)** | Cumulative Layout Shift (CLS) | `< 0.1` |
| **Performa (CWV)** | Interaction to Next Paint (INP) | `< 200 ms` (proses berat wajib di Web Worker) |
| **Kualitas Web** | Skor Lighthouse (Performance, Accessibility, Best Practices, SEO) | `≥ 90` di setiap kategori |
| **Keandalan** | Tingkat keberhasilan konversi pada file sampel uji valid | `≥ 98%` di Chrome, Edge, Firefox, Safari |
| **Adopsi & SEO** | Halaman ter-prerender yang terindeks, sesi organik, dan instalasi PWA | Diukur bertahap lewat Cloudflare Web Analytics & Search Console |

## 4. Ringkasan Target Pengguna

Convertkan melayani pengguna global lintas kebutuhan: pelamar kerja/CPNS/beasiswa, pekerja kantoran/HR/legal, kreator konten/UMKM/seller marketplace, mahasiswa & akademisi, pengguna mobile harian, serta developer & pegiat privasi. Profil lengkap, *user stories*, dan alur pemakaian terdokumentasi di [USER-PERSONAS-AND-JOURNEYS.md](USER-PERSONAS-AND-JOURNEYS.md).

## 5. Kebutuhan Fungsional

Setiap kebutuhan memiliki prioritas fase mengikuti roadmap di [spesifikasi-produk-mvp.md](spesifikasi-produk-mvp.md).

### `FR-01` Universal Dropzone, Input Cepat & Deteksi Format *(Fase 1)*
- Mendukung *drag-and-drop* file, pemilihan file lewat dialog, *paste* dari clipboard (`Ctrl+V` / `Cmd+V` untuk gambar/screenshot), dan Android **Share Target** pada PWA.
- Deteksi tipe file dilakukan menggunakan *magic bytes* (bukan hanya ekstensi nama file).
- Menampilkan saran aksi yang relevan secara otomatis sesuai tipe file yang dijatuhkan.
- **Acceptance criteria:** Menjatuhkan file `.jpg` yang sengaja diganti ekstensinya menjadi `.txt` tetap terdeteksi sebagai JPEG dan menampilkan opsi konversi/kompresi gambar.

### `FR-02` Registri Konverter & Router Format Otomatis *(Fase 0–1)*
- Seluruh konverter terdaftar dalam registri terpusat dengan pemuatan *lazy dynamic import*.
- Jika tidak ada konverter langsung `A → C`, router mencari rute terpendek `A → B → C` dengan memprioritaskan kualitas (`lossless` > `high` > `beta`).
- **Acceptance criteria:** Meminta konversi yang memerlukan dua langkah (misalnya `HEIC → PDF`) berhasil dirutekan otomatis (`HEIC → JPG/PNG → PDF`) tanpa intervensi manual.

### `FR-03` Kompresi ke Target Ukuran & Preview *(Fase 1)*
- Pengguna dapat memilih mode kualitas *preset* atau memasukkan target ukuran spesifik dalam `KB` / `MB` (misalnya `≤ 200 KB`, `≤ 1 MB`).
- Sistem menjalankan *binary search* otomatis pada parameter kualitas/resolusi/bitrate hingga hasil memenuhi target (atau mencapai batas minimum yang wajar beserta penjelasan).
- Menampilkan estimasi/hasil ukuran, persentase penghematan, dan slider perbandingan *sebelum/sesudah* untuk gambar dan PDF.
- **Acceptance criteria:** Kompresi gambar 2 MB dengan target `≤ 200 KB` menghasilkan file `≤ 200 KB` dan menampilkan ukuran awal, ukuran akhir, serta persen pengurangan.

### `FR-04` Preset Siap Upload Global & Lokal *(Fase 1)*
- Kumpulan preset disimpan sebagai JSON di `packages/presets` lengkap dengan metadata tanggal verifikasi dan sumber resmi.
- Mencakup kategori: media sosial (Instagram, TikTok, YouTube, X, LinkedIn, Facebook), pesan/email (WhatsApp, Telegram, Discord, Gmail/Outlook), pas foto & visa (US 2x2 inci, Schengen 35x45 mm), marketplace (Amazon, Shopee, Tokopedia, Etsy), dan portal negara (Indonesia: SSCASN/CPNS JPG ≤ 200 KB, PDF ≤ 1 MB).
- **Acceptance criteria:** Memilih preset otomatis mengatur format output, dimensi/rasio, dan batas ukuran tanpa perlu mengisi angka manual.

### `FR-05` Pemrosesan Batch, Drop Folder & Unduh ZIP *(Fase 1)*
- Tidak ada batas jumlah file buatan; pengguna dapat menjatuhkan banyak file atau seluruh folder.
- Untuk batch besar, file diproses berurutan untuk menjaga stabilitas RAM perangkat dan menampilkan progres per file serta total.
- Mendukung unduh satuan maupun sekaligus dalam satu arsip `.zip` menggunakan `fflate`.
- **Acceptance criteria:** Batch 30 gambar dapat diproses tanpa membekukan UI dan diunduh sebagai satu file `.zip` valid.

### `FR-06` Modul PDF *(Fase 1, lanjutan di Fase 2–3)*
- Gabung, pisah, hapus/urutkan/ekstrak halaman, putar (`pdf-lib`).
- PDF → JPG/PNG/WebP (PDFium / MuPDF WASM) dan JPG/PNG/WebP/HEIC → PDF (`pdf-lib`).
- Kompres PDF berkualitas tinggi (optimasi font, gambar, *downsampling*, hapus objek tak terpakai) dengan target ukuran (**Ghostscript WASM** + `pdf-lib`).
- Kunci/buka password & enkripsi (`qpdf-wasm`), watermark, nomor halaman, hapus metadata (`pdf-lib`), dan PDF → TXT (MuPDF WASM / PDFium).
- PDF → DOCX (MuPDF WASM + `docx`, diberi label **Beta**, Fase 3).
- **Acceptance criteria:** Setiap operasi PDF lolos unit test terhadap file sampel valid dan mempertahankan teks yang dapat diseleksi pada mode kompresi standar.

### `FR-07` Modul Gambar *(Fase 1)*
- Konversi lintas format JPG, PNG, WebP, AVIF, GIF (statis), BMP, ICO, TIFF (`jSquash`, `magick-wasm`).
- Dekode HEIC/HEIF (`libheif-js`), SVG → PNG/JPG (Canvas browser), serta PSD/RAW kamera → JPG/PNG (`magick-wasm`, label **Beta**).
- Resize, crop (bebas & rasio preset), dan hapus metadata EXIF/GPS.
- **Acceptance criteria:** File HEIC iPhone berhasil dikonversi ke JPG tanpa upload dan metadata EXIF/GPS terhapus saat opsi privasi diaktifkan.

### `FR-08` Modul Video & Audio *(Fase 2)*
- Konversi MP4, WebM, MOV, MKV dan kompresi video (resolusi, bitrate, target ukuran), potong, putar menggunakan **Mediabunny (WebCodecs)** dengan *fallback* ke **`ffmpeg.wasm`** (build standar GPL-3.0).
- Video → GIF & GIF → MP4 (Mediabunny + `gifenc`).
- Ekstrak audio dan konversi AAC/M4A, Opus/OGG, WAV, FLAC, MP3.
- Format lama (AVI, WMV, FLV, 3GP) lewat `ffmpeg.wasm` dengan label **Beta** (lambat).
- **Acceptance criteria:** Video sampel 100 MB dapat dikompres ke target ukuran tanpa *crash* tab di laptop RAM 8 GB.

### `FR-09` Modul Office, Ebook, Arsip, Data, Subtitle, Font & OCR *(Fase 3)*
- Spreadsheet: XLSX ↔ XLS ↔ ODS ↔ CSV ↔ JSON (SheetJS CE).
- Dokumen: DOCX → HTML/TXT/Markdown (`mammoth`), Markdown/HTML/TXT → DOCX (`docx`), serta lintas format DOCX ↔ ODT ↔ Markdown ↔ HTML ↔ RTF ↔ LaTeX ↔ RST (**Pandoc WASM**).
- Office → PDF dengan tata letak setia: **LibreOffice WASM** (label **Eksperimental**; hanya diunduh setelah persetujuan eksplisit pengguna).
- Ebook: EPUB ↔ PDF/TXT/HTML (MuPDF WASM / Pandoc WASM / `foliate-js`), MOBI/AZW3 → EPUB (**Eksperimental**).
- Lainnya: arsip ZIP/RAR/7z/TAR/GZ (`fflate`, `libarchive.js`), JSON ↔ YAML ↔ CSV ↔ XML, SRT ↔ VTT ↔ ASS, TTF ↔ WOFF ↔ WOFF2 (`wawoff2`), OCR lokal (`tesseract.js`).
- **Acceptance criteria:** Setiap fitur berlabel **Beta** atau **Eksperimental** menampilkan penjelasan keterbatasan dan ukuran unduhan WASM sebelum dimulai.

### `FR-10` Fitur Produktivitas, Keamanan Dokumen & Pembeda *(Fase 2–4)*
- **Fase 2:** Riwayat lokal di IndexedDB (dapat dihapus satu klik), watermark dokumen identitas ("Hanya untuk keperluan …"), penjaga tanda tangan digital / e-Meterai (peringatan sebelum edit/kompres PDF bertanda tangan).
- **Fase 3:** Workflow / resep berantai yang bisa disimpan lokal dan dibagikan lewat URL, sensor otomatis data pribadi (NIK, SSN, nomor kartu) dengan redaksi permanen.
- **Fase 4:** AI lokal (hapus latar belakang hanya memakai model Apache/MIT seperti U²-Net/MODNet, pas foto otomatis), kirim/scan HP → laptop via WebRTC P2P (dengan *signaling server* ringan tanpa menyimpan file).

### `FR-11` Transparansi, Badge Status & Kepatuhan AGPL *(Fase 0)*
- Setiap tool menampilkan badge `🔒 Lokal` dan, bila relevan, label `Beta` atau `Eksperimental`.
- Halaman `/licenses` menampilkan atribusi dependensi pihak ketiga dari `THIRD_PARTY_LICENSES.md`.
- Footer setiap halaman memuat tautan **"Source code"** yang mengarah ke repo publik/commit aktif sesuai Pasal 13 `AGPL-3.0-or-later`.
- **Acceptance criteria:** Build produksi menyisipkan commit hash aktif ke tautan *Source code* di footer dan halaman `/licenses` ter-prerender.

## 6. Kebutuhan Non-Fungsional (NFR)

| Area | Kebutuhan |
|---|---|
| **Privasi** | Tidak ada endpoint upload file, tidak ada cookie pelacakan wajib, analitik tanpa cookie (Cloudflare Web Analytics). |
| **Kinerja & Bundle** | Bundle awal kecil; mesin WASM tidak dimuat sebelum tool dipilih; semua komputasi berat berjalan di Web Worker. |
| **Manajemen Memori** | Membaca `navigator.deviceMemory` dan ukuran file; memberi peringatan sebelum proses berisiko OOM; membebaskan `ObjectURL` dan worker setelah selesai. |
| **Offline & PWA** | Manifest PWA lengkap, installable, *service worker* meng-cache shell aplikasi dan WASM yang pernah dipakai. |
| **Aksesibilitas** | Memenuhi **WCAG 2.1 AA**: navigasi keyboard penuh, fokus terlihat, kontras warna memadai, label `aria-live` untuk progres dan error. |
| **Kompatibilitas** | 2 versi terakhir Chrome, Edge, Firefox, Safari (desktop + iOS/Android). Deteksi fitur WebCodecs dengan *fallback* otomatis. |
| **Internasionalisasi** | `en` (default) dan `id` sejak rilis awal, URL terpisah (`/en/...`, `/id/...`) dengan tag `hreflang`. |
| **Kompatibilitas Iklan** | Tidak mengaktifkan `SharedArrayBuffer` / COOP-COEP global agar tidak memblokir slot iklan statis. |

## 7. Ruang Lingkup (Scope)

### In-Scope (Bertahap)
- **Fase 0:** Fondasi monorepo `pnpm`, React Router v7 prerender, Tailwind, i18n EN/ID, registri & router, Web Worker + Comlink, PWA, halaman `/licenses`, link Source Code, CI lisensi, deploy Cloudflare Pages.
- **Fase 1:** Modul PDF (`FR-06`, tanpa PDF→DOCX), Modul Gambar (`FR-07`), universal dropzone, kompres target ukuran, preset, batch/ZIP.
- **Fase 2:** Video & Audio (`FR-08`), riwayat lokal, watermark identitas, penjaga tanda tangan digital.
- **Fase 3:** Office, Ebook, OCR, arsip lanjutan, data/subtitle/font (`FR-09`), resep berantai, sensor PII, PDF → DOCX.
- **Fase 4:** AI lokal (hapus latar/pas foto), scan HP → laptop P2P, bahasa tambahan berbasis data trafik.

### Out-of-Scope
- Akun pengguna, login, atau sinkronisasi cloud.
- Penyimpanan file pengguna di server.
- Paywall, kuota harian buatan, sistem kredit, atau watermark paksa.
- Aplikasi native Android/iOS/Desktop terpisah (cukup PWA).
- Jaminan fidelitas 100% untuk PDF → Word atau Office → PDF tanpa server.

## 8. Asumsi, Ketergantungan & Risiko Produk

- **Asumsi:** Pengguna modern memakai browser dengan dukungan WebAssembly dan IndexedDB; aset WASM > 25 MiB dapat dilayani cepat lewat Cloudflare R2.
- **Ketergantungan:** Paket WASM pihak ketiga (Ghostscript, MuPDF, Pandoc, `ffmpeg.wasm`, LibreOffice WASM) memiliki ukuran besar dan perlu verifikasi ukuran serta versi stabil sebelum integrasi.
- **Risiko utama:** Keterbatasan RAM di HP kelas bawah, perbedaan dukungan WebCodecs lintas browser, perubahan aturan batas ukuran portal pemerintah (dimitigasi dengan JSON preset + tanggal verifikasi), dan potensi *clone* situs (dimitigasi oleh `AGPL-3.0-or-later` dan `TRADEMARK.md`).
