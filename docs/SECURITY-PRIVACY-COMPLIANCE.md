# Keamanan, Privasi & Kepatuhan: Convertkan

> Dokumen ini menjelaskan jaminan privasi zero-upload, model ancaman aplikasi client-side WASM, kebijakan header HTTP/CSP, kepatuhan lisensi `AGPL-3.0-or-later`, dan kesiapan terhadap regulasi privasi global.

## 1. Jaminan Privasi Zero-Upload

Convertkan tidak memiliki server penerima file. Seluruh pemrosesan dilakukan lokal di memori browser pengguna.

**Panduan "Cara Verifikasi Sendiri" (akan ditampilkan di halaman `/privacy`):**
1. Buka halaman tool yang ingin digunakan dan tunggu sampai siap.
2. Matikan Wi-Fi / aktifkan Mode Pesawat — konversi tetap berjalan normal (selama modul WASM tool tersebut sudah ter-cache).
3. Atau buka **DevTools (`F12`) → tab Network**, lalu jatuhkan dan proses file. Tidak ada request `POST`/`PUT` yang membawa payload file ke server mana pun.

## 2. Threat Model (Client-Side WASM)

| Ancaman | Dampak | Mitigasi |
|---|---|---|
| **File *corrupt* atau *malformed*** (PDF/gambar/video berbahaya) | Crash tab atau celah parser pada WASM | Semua parsing berjalan di dalam **Web Worker** (terpisah dari UI) dengan *sandbox* browser, batas waktu (*timeout*), dan penangkapan error per file agar UI tidak ikut macet. |
| **Zip Bomb / Decompression Bomb** (mis. file 10 KB yang membengkak jadi GB saat diekstrak) | Browser kehabisan RAM (*OOM crash*) | Periksa ukuran hasil dekompresi dan rasio ekspansi saat mengekstrak via `fflate`/`libarchive.js`; hentikan otomatis jika melampaui ambang aman perangkat. |
| **XSS lewat preview SVG / HTML / EPUB** | Eksekusi skrip jahat saat file pengguna ditampilkan di preview | Preview konten HTML/EPUB wajib dirender di dalam `<iframe sandbox="">` (tanpa `allow-scripts` dan `allow-same-origin`). Preview SVG dirender lewat `<img>` / `Canvas` (bukan `dangerouslySetInnerHTML`). |
| **Rantai pasok (*supply chain*) & integritas aset WASM** | Paket npm atau file `.wasm` di R2 dimodifikasi pihak tak berwenang | Gunakan lockfile `pnpm-lock.yaml` yang di-commit, audit dependensi berkala, serta verifikasi hash integritas (SRI/SHA-256) untuk aset WASM besar yang dimuat dari `assets.convertkan.com`. |
| **Kebocoran data melalui *clipboard* / riwayat lokal** | Orang lain di perangkat bersama melihat riwayat file | Riwayat di IndexedDB **tidak** menyimpan isi file mentah (hanya metadata ringan bila diaktifkan) dan menyediakan tombol *"Hapus Semua Riwayat"* satu klik. |
| **Risiko skrip iklan pihak ketiga** | Tracking berlebih atau manipulasi DOM | Isolasi slot iklan dengan `Content-Security-Policy` ketat; tidak pernah memasang skrip iklan di halaman isolasi khusus (bila kelak ada) atau area dropzone. |

## 3. Kebijakan Header HTTP & CSP (`public/_headers`)

Konfigurasi awal Cloudflare Pages (domain aset WASM di R2: `assets.convertkan.com`):

```text
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' https://assets.convertkan.com; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'
```

*(Catatan: Saat iklan atau Cloudflare Web Analytics diaktifkan, domain resminya ditambahkan secara eksplisit ke `script-src`, `connect-src`, dan `frame-src`. Header `Cross-Origin-Opener-Policy` dan `Cross-Origin-Embedder-Policy` **sengaja tidak diaktifkan secara global** agar slot iklan tetap berfungsi — lihat [ADR-0004](decisions/0004-no-sharedarraybuffer-for-ad-compatibility.md).)*

Pada bucket **Cloudflare R2** (`assets.convertkan.com`), wajib pasang:
- `Access-Control-Allow-Origin`: domain Convertkan (plus `localhost` untuk dev).
- `Cross-Origin-Resource-Policy: cross-origin`.
- `Cache-Control: public, max-age=31536000, immutable` untuk file `.wasm` ber-hash/ber-versi.

## 4. Kepatuhan Lisensi (`AGPL-3.0-or-later`) & Merek

- **File resmi di root repo:** [../LICENSE](../LICENSE) (teks utuh GNU AGPL-3.0), [../TRADEMARK.md](../TRADEMARK.md), [../CONTRIBUTING.md](../CONTRIBUTING.md), [../THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md).
- **Kewajiban Pasal 13 AGPL-3.0:**
  - Repo kode sumber bersifat publik.
  - Footer setiap halaman memuat tautan **"Source code"** yang mengarah ke commit/versi yang sedang di-deploy.
  - Halaman `/licenses` menampilkan daftar pustaka pihak ketiga beserta lisensinya.
  - Jika membuat build WASM kustom (misalnya modifikasi Ghostscript/MuPDF/ffmpeg), source code dan skrip build-nya wajib ikut dipublikasikan.
- **Kontrol otomatis di CI (`pnpm check:licenses`):**
  - **Allowlist:** MIT, BSD, Apache-2.0, ISC, Zlib, MPL-2.0, LGPL-2.1/3.0, GPL-2.0-or-later, GPL-3.0, AGPL-3.0.
  - **Dilarang keras:** `GPL-2.0-only` (tidak kompatibel dengan AGPL-3.0) dan seluruh lisensi non-komersial (`CC-BY-NC`, bobot model AI non-komersial seperti `RMBG-1.4`).
- **Kontribusi:** menggunakan **DCO** (`git commit -s` / `Signed-off-by`).
- **Perlindungan merek:** nama & logo **Convertkan** milik **Andika Palian** dan tidak termasuk lisensi kode (`TRADEMARK.md`).

## 5. Kepatuhan Regulasi Privasi Global

| Regulasi | Wilayah | Posisi Convertkan |
|---|---|---|
| **GDPR / UK GDPR** | Uni Eropa & Inggris | Tidak memproses/mengumpulkan data pribadi atau file di server. Jika iklan personalisasi (AdSense) aktif nanti, wajib memasang consent banner (CMP) bersertifikat Google. |
| **CCPA / CPRA** | California, AS | Tidak menjual data pribadi pengguna; menyediakan tautan kebijakan privasi jelas di `/privacy`. |
| **UU PDP (UU No. 27/2022)** | Indonesia | Sangat ringan untuk arsitektur lokal 100%; jika di masa depan `apps/api` (server) ditambahkan, kebijakan privasi dan mekanisme penghapusan otomatis wajib diperbarui. |
