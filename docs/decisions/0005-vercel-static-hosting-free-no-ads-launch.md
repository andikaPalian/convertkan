# ADR-0005: Hosting Statis di Vercel (Hobby) untuk Peluncuran 100% Gratis Tanpa Iklan

## Status
Accepted *(supersedes [ADR-0003](0003-react-router-v7-prerender-cloudflare.md) for hosting)*

## Date
2026-12-24

## Context
Untuk peluncuran awal, Convertkan dijalankan **100% gratis dan tanpa iklan** (non-komersial/open-source). Karena aplikasi sudah dibangun sebagai situs statis murni menggunakan React + Vite + React Router v7 (`ssr: false` + `prerender`), hosting dapat dipindahkan ke **Vercel Hobby** tanpa mengubah stack aplikasi maupun mengorbankan SEO.

Hal yang tetap perlu dijaga:
- **Batas bandwidth Vercel Hobby (100 GB/bulan Fast Data Transfer):** Aset `.wasm` berukuran besar (seperti `ffmpeg-core.wasm` 32 MiB) tidak boleh ikut dibundel ke aset statis Vercel.
- **Portabilitas (zero lock-in):** Jika trafik melampaui 100 GB/bulan atau iklan diaktifkan di masa depan (yang melanggar ketentuan non-komersial Vercel Hobby), aplikasi harus tetap mudah dipindahkan kembali ke Cloudflare Pages.
- **Kompatibilitas iklan di masa depan:** Arsitektur single-thread WASM tanpa `COOP`/`COEP` global ([ADR-0004](0004-no-sharedarraybuffer-for-ad-compatibility.md)) tetap dipertahankan.

## Decision
1. Men-deploy output statis (`apps/web/build/client`) ke **Vercel** menggunakan konfigurasi root [vercel.json](../../vercel.json) (`framework: null`, `buildCommand: "pnpm build"`, `trailingSlash: false`, security/cache headers, dan rewrite SPA fallback ke `/__spa-fallback.html` yang mengecualikan `/assets/`).
2. **Tidak** mengaktifkan `cleanUrls: true` di `vercel.json` agar Service Worker (`apps/web/public/sw.js`) tetap dapat mem-precache dan mencocokkan `/__spa-fallback.html` secara literal tanpa respons redirect.
3. Tetap mengunduh `ffmpeg-core.wasm` (≥ 25 MiB) secara *lazy* dari CDN eksternal (jsDelivr default atau `VITE_WASM_CDN_URL` opsional seperti Cloudflare R2) dengan verifikasi SHA-256, serta mempertahankan pengecekan batas 25 MiB aset statis (`pnpm check:size`).
4. Mempertahankan `VERCEL_GIT_COMMIT_SHA` (dengan fallback `GITHUB_SHA`) pada `vite.config.ts` agar tautan footer `"Source code"` tetap memenuhi kewajiban AGPL-3.0 Section 13.
5. Menghapus file khusus Cloudflare (`wrangler.jsonc` dan `apps/web/public/_headers`) sehingga `vercel.json` menjadi satu-satunya sumber kebenaran untuk header CSP, cache, dan routing.

## Alternatives Considered

### Bertahan di Cloudflare Pages sejak awal
- *Kelebihan:* Bandwidth gratis tanpa batas dan mengizinkan iklan komersial sejak hari pertama.
- *Kekurangan:* Pemilik produk memilih DX dan kemudahan deployment Vercel untuk fase awal 100% gratis tanpa iklan.
- *Keputusan:* Ditunda hingga trafik mendekati batas 100 GB/bulan atau iklan mulai dipasang.

### Migrasi ke Next.js di Vercel
- *Kelebihan:* Framework native Vercel.
- *Kekurangan:* Menambah kompleksitas server yang tidak diperlukan dan memutus kesederhanaan build statis lokal-first.
- *Keputusan:* Ditolak.

## Consequences
- **Positif:** Deployment cepat via Vercel Hobby (gratis, legal selama non-komersial tanpa iklan), header keamanan/CSP dan SPA fallback terpusat di `vercel.json`, dan tidak ada vendor lock-in sehingga migrasi balik ke Cloudflare Pages hanya membutuhkan beberapa menit.
- **Negatif:** Kuota bandwidth Vercel Hobby dibatasi 100 GB/bulan; jika trafik tumbuh tinggi atau iklan mulai ditampilkan, hosting perlu dipindahkan ke Cloudflare Pages atau upgrade ke Vercel Pro.
