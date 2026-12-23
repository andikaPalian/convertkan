# Riset Kompetitor & Peluang: Web-App Converter dan Compressor

> Tanggal riset: Desember 2026. Angka limit dan harga diambil dari situs resmi dan ulasan pihak ketiga. Angka ini sering berubah, jadi cek ulang sebelum dipakai untuk materi marketing.

## 1. Ringkasan

- Hampir semua converter populer memakai model **freemium dengan pembatasan**: limit tugas per hari/jam, batas ukuran file, batas batch, antrean lambat, dan iklan. Pengguna sering baru tahu kena limit **setelah** file selesai diunggah atau diproses.
- Hampir semuanya **memproses file di server**. Untuk dokumen sensitif (KTP, ijazah, slip gaji, kontrak) ini jadi kekhawatiran privasi yang sering muncul di forum.
- Celah terbesar yang bisa kita isi:
  1. **Proses lokal di browser (client-side, WebAssembly)**: file tidak diunggah, tidak ada biaya server per konversi, jadi bisa gratis tanpa limit harian yang dibuat-buat.
  2. **Kompres ke target ukuran** (misalnya "jadikan ≤ 200 KB") plus **preset kebutuhan Indonesia** (SSCASN/CPNS, beasiswa, BPJS, marketplace, WhatsApp).
  3. **Workflow berantai** (gabung → kompres → watermark → password) dalam satu kali jalan, bisa disimpan sebagai resep.
- Server tetap dibutuhkan untuk beberapa hal berat (Office ↔ PDF dengan fidelitas tinggi, video besar). Arsitektur yang disarankan: **hybrid, lokal dulu**.

## 2. Kompetitor yang Dianalisis

| Layanan | Fokus | Limit versi gratis | Harga berbayar | Proses |
|---|---|---|---|---|
| iLovePDF / iLoveIMG | PDF & gambar | Batas ukuran file dan jumlah file per tool, ada iklan, hanya web. OCR, tanda tangan, dan tool AI dibatasi | ±$9/bln atau ±$60/thn | Server |
| FreeConvert | Semua format | 1 GB/file, 20 "conversion minutes"/hari, maks 5 menit per file, ±10 operasi/hari, batch ±5 file | $12,99–$29,99/bln | Server |
| CloudConvert | Semua format, API | 10 kredit/hari. PDF→Office memakan 4 kredit, Office→PDF 2 kredit. 1 GB, prioritas rendah | Paket ±$17/1.000 kredit, langganan mulai $9/bln | Server |
| Smallpdf | PDF | Limit tugas harian yang ketat (sering dikeluhkan) | ±$9–15/bln | Server |
| Adobe Acrobat Online | PDF | Tanpa login: 1 transaksi. Dengan login: ±1 transaksi per tool per 24 jam | Langganan Acrobat | Server |
| Sejda | PDF | 3 tugas/jam, 50 MB, 200 halaman | Berbayar per minggu/bulan/tahun | Server (ada versi desktop) |
| Zamzar | Semua format | 50 MB, 2 file per 24 jam | Berbayar | Server |
| Convertio | Semua format | 10 kredit per 24 jam, batas ukuran file | Berbayar | Server |
| Online-Convert | Semua format | Kuota harian kecil, ±1 GB, ada iklan dan antrean | Kredit/langganan | Server |
| 123apps | Video, audio, PDF | ±5–10 file/hari, 500 MB, ada iklan | Premium (sampai 10 GB) | Server |
| TinyPNG | Kompres gambar | 20 gambar per sesi, 5 MB/gambar | Pro/API | Server |
| PDF24 Tools | PDF | Gratis tanpa limit, tanpa watermark, ada iklan | Gratis | Server (ada app desktop gratis) |
| Squoosh (Google) | Kompres gambar | Tanpa limit | Gratis | **Lokal (WASM)**, tapi hanya satu gambar sekali proses, tanpa batch |
| Stirling PDF | PDF (self-host) | Tanpa limit kalau di-host sendiri | Open source dengan versi enterprise | Server milik sendiri (Docker) |
| ConvertX | Semua format (self-host) | Tanpa limit kalau di-host sendiri | Open source (AGPL) | Server milik sendiri (Docker) |

## 3. Kekurangan Umum Kompetitor

### 3.1 Pembatasan dan monetisasi
- **Limit harian/jam yang dibuat-buat**: 2 file/hari (Zamzar), 3 tugas/jam (Sejda), 10 kredit/hari (CloudConvert, Convertio), 1 transaksi (Adobe).
- **Paywall di langkah terakhir**: pengguna sudah unggah dan menunggu, lalu muncul "limit tercapai, upgrade sekarang". Ini keluhan yang paling sering muncul di Reddit.
- **Sistem kredit yang membingungkan**: biaya tiap konversi berbeda (PDF→Word = 4 kredit), jadi pengguna sulit menebak berapa yang bisa dikerjakan.
- **Batas ukuran dan batch**: 5–50 MB atau 20 gambar per sesi untuk tool kompres.
- **Watermark dan batas resolusi** di sebagian tool media.
- **Harga dolar** terasa mahal untuk pengguna Indonesia ($9–30/bln).

### 3.2 Privasi dan kepercayaan
- File harus **diunggah ke server luar negeri**. Kebijakan "dihapus otomatis setelah 1–2 jam" tidak bisa dibuktikan oleh pengguna.
- Banyak tracker dan iklan pihak ketiga di halaman yang menangani dokumen sensitif.
- Tidak ada fitur **sensor otomatis data pribadi** (NIK, NPWP, nomor rekening).

### 3.3 Pengalaman pengguna
- Satu tool hanya untuk satu tugas. Untuk "gabung lalu kompres lalu kasih password", file harus diunggah dan diunduh berkali-kali.
- Kompres hanya menyediakan "Low / Medium / High" tanpa **target ukuran**. Padahal pengguna Indonesia sering butuh "maksimal 200 KB" atau "maksimal 1 MB".
- Tidak ada **perkiraan ukuran hasil** sebelum diproses dan tidak ada **preview sebelum/sesudah**.
- Halaman berat, penuh iklan, dan lambat di HP Android kelas bawah atau koneksi lambat.
- Upload file besar di koneksi seluler lama dan menghabiskan kuota, padahal hasilnya juga harus diunduh lagi.
- Tidak bisa dipakai offline.

### 3.4 Cakupan format dan fitur
- Situs PDF (iLovePDF, Smallpdf, Sejda) tidak menangani video/audio/ebook. Situs universal (FreeConvert, CloudConvert) lemah di manipulasi PDF lanjutan.
- Belum ada yang fokus ke **kebutuhan lokal Indonesia**: pas foto latar merah/biru, ukuran 3x4/4x6, batas ukuran portal pemerintah, watermark fotokopi KTP, peringatan e-Meterai.

## 4. Peluang yang Bisa Kita Implementasikan

| Kekurangan kompetitor | Solusi kita |
|---|---|
| Limit harian & paywall | Proses lokal di browser, biaya server per konversi nol, sehingga **tanpa limit harian** untuk semua tool lokal. Limit (kalau ada) hanya untuk tool server dan ditampilkan **sebelum** upload |
| Privasi | Mode "**File tidak keluar dari perangkat**" yang bisa dibuktikan: tetap jalan saat offline, tidak ada request upload. Label jelas di setiap tool: 🔒 Lokal atau ☁️ Server |
| Kompres tanpa target | **Kompres ke target ukuran** (KB/MB) dengan pencarian kualitas otomatis (binary search kualitas/resolusi) |
| Satu tool satu tugas | **Workflow/resep berantai** yang bisa disimpan dan dibagikan lewat link |
| Batch terbatas | Batch tanpa batas (dibatasi RAM perangkat saja), drop folder, input/output ZIP |
| UI berat | Bundle kecil; modul WASM dimuat hanya ketika tool dipakai; PWA yang bisa di-install |
| Tidak ada preview | Preview sebelum/sesudah (slider), perkiraan ukuran hasil secara real-time |
| Harga dolar | Tool lokal gratis. Kalau ada paket berbayar, harga dalam Rupiah dan bayar via QRIS/e-wallet |

## 5. Ide Fitur Baru

### 5.1 Khusus pengguna Indonesia
1. **Preset "Siap Upload"**: pilih tujuan (SSCASN/CPNS, LPDP, BPJS, PPDB, marketplace Shopee/Tokopedia, WhatsApp, email 25 MB), lalu sistem otomatis mengatur format, dimensi, dan target ukuran. Contoh SSCASN: pas foto/KTP JPG ≤ 200 KB, dokumen PDF ≤ 1 MB (minimal sekitar 100 KB).
2. **Validator persyaratan**: "Apakah file ini lolos syarat portal X?" Mengecek format, ukuran minimal/maksimal, dimensi, dan jumlah halaman sebelum pengguna mengunggah ke portal.
3. **Pas foto otomatis**: hapus latar belakang dengan AI lokal, ganti latar merah/biru, crop 2x3 / 3x4 / 4x6 dengan deteksi wajah, lalu kompres ke target ukuran.
4. **Watermark fotokopi KTP**: tambahkan teks "Hanya untuk keperluan … tanggal …" melintang di atas KTP/dokumen identitas untuk mencegah penyalahgunaan.
5. **Sensor otomatis data pribadi**: deteksi NIK (16 digit), NPWP, nomor rekening, dan tanda tangan, lalu blackout permanen (redaksi sungguhan, bukan sekadar kotak hitam di atas teks).
6. **Penjaga e-Meterai dan tanda tangan digital**: deteksi PDF yang sudah punya tanda tangan digital/e-Meterai, lalu peringatkan bahwa kompres/edit akan merusaknya. Sarankan urutan yang benar: kompres dulu, baru bubuhkan meterai.
7. UI **Bahasa Indonesia** sebagai bahasa utama, dengan bahasa Inggris sebagai opsi.

### 5.2 Produktivitas
8. **Workflow builder / resep**: rangkai beberapa langkah (misalnya "Scan HP → PDF → OCR → kompres ≤ 1 MB → kasih password"), simpan di perangkat, bagikan resep lewat URL.
9. **Satu kotak drop untuk semua**: jatuhkan file apa saja, sistem mendeteksi jenisnya dan menyarankan aksi yang relevan. Tidak perlu mencari tool yang tepat dulu.
10. **Konversi any-to-any lewat rute otomatis**: kalau tidak ada konverter langsung A→C, sistem mencari rute A→B→C.
11. **Riwayat lokal** (IndexedDB) tanpa perlu akun; bisa dihapus satu klik.
12. **Tempel dari clipboard** (Ctrl+V gambar/screenshot), plus **Share Target** di Android supaya bisa "Bagikan ke Convertkan" dari galeri atau WhatsApp.
13. **Bandingkan dua PDF** (diff teks dan visual).
14. **Hapus metadata** (EXIF, lokasi GPS, nama penulis) sebelum file dibagikan.

### 5.3 Lintas perangkat tanpa server penyimpanan
15. **Scan dari HP, hasilnya muncul di laptop**: buka web di laptop, scan QR dengan HP, foto dokumen (koreksi perspektif dan filter "scan" dilakukan di HP), lalu file dikirim langsung **peer-to-peer (WebRTC)** tanpa disimpan di server.
16. **Kirim hasil ke perangkat lain** lewat P2P, sebagai pengganti "unggah ke Drive dulu".

### 5.4 AI lokal (di browser, WebGPU/WASM)
17. **OCR** Bahasa Indonesia dan Inggris (Tesseract.js) supaya PDF hasil scan bisa dicari dan disalin teksnya.
18. **Hapus latar belakang** gambar, **upscale** gambar kecil, dan peningkatan kualitas foto dokumen.
19. Opsional (tahap lanjut): ringkas atau tanya-jawab isi PDF memakai model kecil lokal. Tidak menyaingi tool AI berbayar, tapi privat.

### 5.5 Media
20. **Kompres video untuk WhatsApp/Status** dengan target ukuran dan durasi, potong video, buat GIF, ekstrak audio. Untuk file kecil diproses lokal dengan ffmpeg.wasm; untuk file besar ditawarkan opsi server.
21. **HEIC (iPhone) → JPG** secara massal, karena banyak portal belum menerima HEIC.

### 5.6 Kepercayaan dan ekosistem
22. **Inti open source** dan halaman "Bagaimana kami memproses file Anda" yang transparan, termasuk cara mengeceknya sendiri lewat tab Network di DevTools.
23. **Tanpa dark pattern**: limit (kalau ada) ditampilkan di awal, tidak ada watermark, tidak wajib daftar.
24. Tahap lanjut: **CLI/API** dan image **Docker self-host** untuk developer/kantor (bisa jadi sumber pendapatan B2B).

## 6. Rekomendasi Arsitektur: Hybrid, Lokal Dulu

```mermaid
flowchart LR
    U["Pengguna (browser/PWA)"] --> R{"Bisa diproses lokal?"}
    R -->|Ya| L["Web Worker + WASM: pdf-lib, pdf.js, qpdf, jSquash, wasm-vips, ffmpeg.wasm, tesseract.js"]
    L --> D["Unduh / ZIP / kirim P2P"]
    R -->|"Tidak (Office fidelitas tinggi, video besar)"| S["Server: antrean job"]
    S --> W["Worker: LibreOffice/Gotenberg, FFmpeg, Ghostscript, Calibre, Pandoc"]
    W --> X["Hasil, auto-hapus 1 jam"]
    X --> D
```

**Sisi klien (gratis dan tanpa limit):**
- PDF: `pdf-lib` (gabung, pisah, putar, watermark, form), `pdf.js` (render dan preview), `qpdf-wasm` (enkripsi, linearize, perbaikan).
- Gambar: `jSquash`/codec Squoosh (MozJPEG, WebP, AVIF, OxiPNG), `wasm-vips` (resize dan konversi cepat), `libheif` (HEIC).
- Media: `ffmpeg.wasm` (ukuran core 20–30 MB, jadi dimuat hanya saat dibutuhkan).
- OCR/AI: `tesseract.js`, `onnxruntime-web` / `transformers.js` (hapus latar belakang).
- Arsip: `fflate` / `JSZip`.
- Semua proses berat berjalan di **Web Worker** supaya UI tidak macet. Multi-thread WASM membutuhkan header COOP/COEP (cross-origin isolation).

**Sisi server (hanya untuk yang tidak bisa dilakukan lokal):**
- Word/Excel/PPT ↔ PDF dengan fidelitas tinggi (LibreOffice headless, misalnya lewat Gotenberg), PDF → Word, video besar, ebook (Calibre).
- File dihapus otomatis, tidak ada log isi file, server sebaiknya di region dekat (Singapura/Jakarta).

> **Peringatan lisensi:** MuPDF, Ghostscript, dan ConvertX berlisensi **AGPL**. Kalau dipakai di aplikasi web, seluruh kode aplikasi wajib dibuka (AGPL) atau kita harus membeli lisensi komersial. Pustaka seperti pdf-lib (MIT), pdf.js (Apache-2.0), dan qpdf (Apache-2.0) aman untuk produk closed-source. Build ffmpeg.wasm bisa LGPL atau GPL tergantung codec yang disertakan. Keputusan open source vs closed source harus diambil sejak awal.

**Batas teknis proses lokal yang perlu diantisipasi:**
- Memori: tab browser bisa crash untuk file ratusan MB, apalagi di HP. Solusinya deteksi ukuran file dan RAM (`navigator.deviceMemory`), lalu tawarkan opsi server.
- Kecepatan: encode video di browser jauh lebih lambat daripada di server native.
- Konversi Office → PDF di browser masih sulit. LibreOffice versi WASM ada, tapi ukurannya puluhan MB.

## 7. Model Bisnis agar Tetap Gratis

Karena tool lokal tidak memakan biaya server per konversi, biaya utama hanya hosting statis/CDN yang murah. Opsi pendapatan:
1. **Gratis penuh untuk semua tool lokal**, dengan donasi (Saweria/Trakteer) dan/atau iklan non-intrusif (tidak di dalam alur kerja, tidak pop-up).
2. **Paket server berbayar murah dalam Rupiah** (QRIS/e-wallet) untuk tool server: Office ↔ PDF, video besar, prioritas antrean. Kuota gratis server tetap ada dan ditampilkan sejak awal.
3. **B2B**: lisensi self-host untuk kantor/sekolah/instansi, dan API untuk developer.
4. **Sponsor/kemitraan** dengan bimbel CPNS, kampus, atau marketplace untuk preset khusus.

## 8. Usulan MVP & Roadmap

| Fase | Isi |
|---|---|
| **MVP (lokal 100%)** | Kotak drop universal; PDF: gabung, pisah, putar, hapus/urutkan halaman, gambar ↔ PDF, kompres PDF; Gambar: kompres ke target ukuran, resize, konversi JPG/PNG/WebP/AVIF/HEIC, crop; preset SSCASN, WhatsApp, marketplace; batch dan ZIP; PWA offline; UI Bahasa Indonesia |
| **Fase 2** | Workflow/resep; watermark KTP; sensor NIK; hapus metadata; pas foto otomatis (AI lokal); OCR; password/enkripsi PDF; penjaga e-Meterai |
| **Fase 3** | Media dengan ffmpeg.wasm (kompres video WA, GIF, ekstrak audio); scan HP → laptop via P2P |
| **Fase 4 (server)** | Office ↔ PDF, PDF → Word, video besar, ebook; paket berbayar Rupiah; API |

## 9. Risiko & Tantangan

- **Kualitas PDF → Word**: sulit, bahkan untuk kompetitor besar. Jangan dijanjikan sempurna.
- **Kompres PDF**: hasil kompres lokal (re-encode gambar di dalam PDF) bisa kalah dari Ghostscript. Ghostscript berlisensi AGPL, jadi ini kembali ke keputusan lisensi.
- **HP kelas bawah**: proses lokal bisa lambat atau crash. Perlu fallback dan pesan yang jelas.
- **SEO dan persaingan**: pemain besar menguasai kata kunci "compress pdf". Celah yang lebih realistis adalah kata kunci lokal dan spesifik, misalnya "kompres pdf 200kb", "pas foto cpns latar merah", "kompres foto ktp sscasn".
- **Aturan portal berubah** (misalnya batas SSCASN), jadi preset harus mudah diperbarui (data JSON, bukan hard-code).
- **Legal**: kebijakan privasi sesuai UU PDP (UU No. 27/2022) untuk tool yang memakai server.

## 10. Pertanyaan untuk Anda

> **Status:** sudah dijawab (23 Des 2026). Keputusan dan spesifikasi ada di [spesifikasi-produk-mvp.md](spesifikasi-produk-mvp.md).

1. **Target pengguna**: fokus Indonesia dulu (Bahasa Indonesia, preset lokal) atau langsung global?
2. **Model bisnis**: 100% gratis (donasi/iklan), atau freemium dengan paket server berbayar?
3. **Open source atau closed source?** Ini menentukan apakah kita boleh memakai MuPDF/Ghostscript (AGPL).
4. **Budget infrastruktur**: siap menyewa server (VPS) untuk konversi Office/video, atau MVP harus 100% lokal/statis (hosting gratis seperti Cloudflare Pages/Vercel)?
5. **Prioritas kategori MVP**: PDF, gambar, video/audio, dokumen Office, atau ebook? Urutkan.
6. **Platform**: web/PWA saja, atau nanti juga app Android/desktop?
7. **Tech stack**: ada preferensi atau keahlian tim (misalnya React/Next.js, Vue/Nuxt, Svelte; backend Node/Go/Python)?
8. **Akun pengguna**: perlu login (sinkron riwayat/resep), atau tanpa akun sama sekali?
9. **Branding**: apakah "Convertkan" sudah jadi nama final? Sudah punya domain?

## 11. Sumber

- Situs resmi: ilovepdf.com, freeconvert.com, cloudconvert.com, smallpdf.com, sejda.com, zamzar.com, convertio.co, tinypng.com, pdf24.org, adobe.com, 123apps.com, online-convert.com, mupdf.com
- Proyek open source: Stirling PDF, ConvertX, Squoosh, ffmpeg.wasm (GitHub)
- Diskusi pengguna: Reddit r/privacy, r/pdf, r/software, r/SideProject
- Ketentuan unggah dokumen SSCASN: analitica.id, pajakku.com, catcpns.id
- Ulasan pihak ketiga: Capterra, unifab.ai, pdfeditify.com, toollers.com, dev.to (ffmpeg.wasm/WASM limits)
