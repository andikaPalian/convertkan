# Strategi Pengujian & QA: Convertkan

> Dokumen ini mendefinisikan strategi pengujian otomatis, kebutuhan file sampel (`__fixtures__`), verifikasi non-fungsional (privasi zero-upload, offline, memori, lisensi), dan checklist rilis tiap fase.

## 1. Piramida Pengujian

| Level | Alat | Cakupan | Lokasi |
|---|---|---|---|
| **Unit Test** | Vitest | Deteksi *magic bytes*, router format (`A → B → C`), binary search target-size, parser preset JSON, helper validasi | `packages/core/tests/`, `packages/presets/tests/` |
| **Integration / Converter Test** | Vitest (browser mode / node sesuai engine) | Setiap konverter diuji dengan file sampel nyata, memverifikasi format output valid, dimensi/halaman sesuai, dan ukuran `≤` target | `packages/converters/src/**/*.test.ts` |
| **E2E Test** | Playwright | Alur pengguna lengkap di **Chromium, Firefox, WebKit** (+ viewport mobile Android/iOS), uji offline PWA, dan uji *zero network upload* | `apps/web/e2e/` |
| **Quality & Compliance Gate** | Lighthouse CI + `license-checker` | Skor Lighthouse ≥ 90, audit lisensi AGPL-3.0-or-later (`GPL-2.0-only` & non-komersial wajib gagal CI) | `.github/workflows/` |

## 2. File Sampel Uji (`packages/converters/__fixtures__`)

Gunakan file sintetis atau bebas hak cipta (CC0/buatan sendiri) dengan ukuran sekecil mungkin untuk mempercepat CI, kecuali sampel uji beban khusus:

- **PDF:** PDF teks multi-halaman, PDF hasil scan gambar, PDF campuran teks + gambar, PDF terenkripsi password (`test123`), PDF dengan tanda tangan digital dummy, PDF rusak (*corrupt*).
- **Gambar:** JPG (dengan metadata EXIF/GPS), PNG (transparan & non-transparan), WebP, AVIF, HEIC (iPhone), SVG (termasuk satu sampel SVG berisi tag `<script>` untuk uji keamanan XSS), BMP/ICO/TIFF, GIF statis & animasi.
- **Video & Audio (Fase 2):** MP4 H.264 pendek (3 detik), WebM VP9 pendek, MOV, WAV/MP3/OGG pendek, plus 1 video uji beban `~100 MB` (diuji manual / job CI terpisah).
- **Office & Ebook (Fase 3):** XLSX multi-sheet, CSV UTF-8, DOCX berisi tabel/heading, EPUB sederhana, file `.zip` normal dan sampel *zip bomb* kecil terukur untuk uji batas rasio.

## 3. Verifikasi Non-Fungsional Wajib

1. **Uji Zero Network Upload (Otomatis di Playwright):**
   - Intercept seluruh request jaringan selama skenario drop & konversi.
   - Test **gagal** bila ada request `POST`, `PUT`, atau `PATCH` yang membawa payload file keluar dari browser.
2. **Uji Mode Offline PWA:**
   - Muat halaman tool saat online hingga WASM ter-cache → aktifkan `context.setOffline(true)` → jalankan konversi ulang → harus tetap sukses 100%.
3. **Uji Preview & Keamanan XSS:**
   - Unggah SVG berisi `<script>` dan verifikasi tidak ada eksekusi skrip di DOM utama.
4. **Uji Kompatibilitas Lintas Browser:**
   - Jalankan alur inti di Chromium, Firefox, dan WebKit (termasuk simulasi viewport HP `390×844`).
5. **Uji Memori & Pembatalan:**
   - Mulai batch atau video besar → klik *Batal* di tengah proses → pastikan worker dihentikan, state kembali siap, dan tidak ada kebocoran `ObjectURL`.
6. **Audit Lisensi CI (`pnpm check:licenses`):**
   - Memastikan seluruh dependensi produksi berada dalam allowlist `AGPL-3.0-or-later`.

## 4. Checklist QA Sebelum Rilis per Fase

### Fase 0 — Fondasi
- [ ] Seluruh halaman prerender menghasilkan HTML statis valid (EN & ID) beserta tag `hreflang` dan `canonical`.
- [ ] Skor Lighthouse ≥ 90 (Performance, Accessibility, Best Practices, SEO).
- [ ] PWA dapat di-install dan berjalan offline.
- [ ] Halaman `/licenses` aktif dan link **"Source code"** di footer mengarah ke commit yang tepat.
- [ ] `pnpm check:licenses` dan header `_headers` (CSP tanpa COOP/COEP global) lolos.

### Fase 1 — PDF + Gambar + ZIP
- [ ] Semua konverter PDF dan Gambar berlabel ✅ lolos unit/integration test dengan `__fixtures__`.
- [ ] Kompresi target ukuran (PDF & gambar) menghasilkan file `≤` target pada file sampel uji.
- [ ] Preset SSCASN/CPNS dan preset sosial media/visa sudah diverifikasi ke sumber resmi (`verifiedAt` terbaru).
- [ ] Batch 30 gambar + unduh ZIP berjalan lancar di desktop dan HP.
- [ ] Test Playwright zero-upload dan offline lulus di Chromium, Firefox, dan WebKit.

### Fase 1C — Verifikasi sebelum publikasi

Jalankan `pnpm build` lalu `pnpm test:e2e`. Playwright memakai hasil build dengan CSP dari `_headers`. Skenario otomatis mencakup Chromium, Firefox, dan WebKit. Pengujian Share Target mensimulasikan pengiriman formulir multipart saat offline setelah service worker aktif.

Untuk verifikasi perangkat fisik, gunakan file contoh tanpa data pribadi.

- [ ] Instal PWA di Android. Bagikan dua file dari aplikasi Files lewat menu Bagikan, termasuk setelah memperbarui PWA dari versi lama. Pastikan keduanya masuk antrean dan tidak muncul lagi setelah halaman dimuat ulang.
- [ ] Ulangi saat online sambil memantau jaringan dan log origin. Pastikan tidak ada isi file yang mencapai server melalui `/share-local` atau `/en`. Uji juga kondisi service worker yang sudah dihentikan.
- [ ] Di Android dan Safari iOS, konversi gambar sekali saat online, aktifkan mode pesawat, lalu ulangi dengan 30 gambar dan buka ZIP hasil unduhan. Codec yang belum pernah dimuat memerlukan koneksi awal.
- [ ] Uji urutan fokus, pengumuman status dan peringatan PDF dengan pembaca layar. Penanda tanda tangan pada PDF hanya memicu peringatan. Aplikasi tidak memvalidasi sertifikat.
- [ ] Setelah deploy, cocokkan domain pada sitemap, robots.txt, canonical dan hreflang, lalu cocokkan tautan kode sumber dengan commit yang benar-benar dipublikasikan.

Ukuran preset merupakan target pemrosesan. Periksa ketentuan tiap formasi di [panduan SSCASN](https://sscasn.bkn.go.id/assets/dokumen/buku_panduan_pendaftaran_sscasn_v1_1.pdf), terutama untuk berkas yang batasnya berbeda antarinstansi. Untuk perpanjangan paspor AS secara online, ikuti [petunjuk foto asli](https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html). Target foto produk Shopee mengikuti [anjuran rasio persegi](https://iklan.shopee.co.id/learn/faq/573/5). Batas byte preset foto produk merupakan pilihan pengoptimalan Convertkan.

### Fase 2 — Video & Audio
- [ ] Video `100 MB` selesai dikompres tanpa *crash* tab pada laptop RAM `8 GB`.
- [ ] *Fallback* otomatis ke `ffmpeg.wasm` berjalan saat browser tidak mendukung WebCodecs.
- [ ] Watermark dokumen identitas, riwayat lokal (IndexedDB + hapus satu klik), dan peringatan tanda tangan digital berfungsi.

### Fase 3 — Office, Ebook, OCR & Data
- [ ] Seluruh fitur berlabel **Beta** dan **Eksperimental** menampilkan peringatan keterbatasan dan ukuran unduhan WASM sebelum dimulai.
- [ ] Resep/workflow berantai dapat disimpan lokal dan dipulihkan lewat URL.
- [ ] Uji keamanan XSS pada preview HTML/EPUB dan perlindungan *zip bomb* lulus.
