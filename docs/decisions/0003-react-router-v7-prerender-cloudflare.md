# ADR-0003: React Router v7 Prerender Statis di Cloudflare Pages + Cloudflare R2

## Status
Superseded by [ADR-0005](0005-vercel-static-hosting-free-no-ads-launch.md)

## Date
2026-12-23

## Context
Pengguna produk menggunakan **React** dan menginginkan infrastruktur **100% statis/gratis** tanpa server. Di sisi lain, sumber trafik terbesar aplikasi konverter adalah **SEO organik** (ribuan kata kunci pasangan format, target ukuran KB/MB, dan preset). SPA React murni tanpa prerender berisiko lebih lambat terindeks oleh mesin pencari, sedangkan **Cloudflare Pages** membatasi ukuran maksimal **25 MiB per file aset statis** (beberapa file `.wasm` seperti `ffmpeg.wasm` atau LibreOffice WASM dapat melebihi batas ini).

## Decision
1. Menggunakan **React + Vite + React Router v7 (framework mode, `ssr: false` + `prerender`)** dalam monorepo `pnpm` workspaces untuk menghasilkan HTML statis di setiap URL tool & bahasa (`/en/...`, `/id/...`).
2. Men-deploy situs statis ke **Cloudflare Pages** (bandwidth tanpa batas, header diatur lewat `public/_headers`).
3. Menempatkan file WASM berukuran `≥ 25 MiB` di **Cloudflare R2** (`assets.convertkan.com`) dengan header CORS/CORP dan meng-cache-nya lewat Workbox (*CacheFirst*) agar tetap jalan offline.

## Alternatives Considered

### SPA React murni (Vite tanpa prerender)
- *Kelebihan:* Konfigurasi paling sederhana.
- *Kekurangan:* Meta tag per pasangan format, structured data JSON-LD, dan konten SEO bergantung pada rendering JavaScript di crawler.
- *Keputusan:* Ditolak karena SEO adalah kanal pertumbuhan utama.

### Next.js (Static Export / Vercel)
- *Kelebihan:* Populer untuk SSR/SSG.
- *Kekurangan:* Kompleksitas tambahan fitur server yang tidak dipakai; batas bandwidth gratis Vercel lebih ketat dibanding Cloudflare Pages untuk situs alat yang bertrafik tinggi.
- *Keputusan:* Ditolak.

## Consequences
- **Positif:** Tetap React murni tanpa runtime server, setiap halaman SEO langsung berbentuk HTML statis dengan LCP cepat, biaya hosting nol/sangat rendah, dan file WASM besar tidak terbentur batas 25 MiB Cloudflare Pages.
- **Negatif:** Konfigurasi daftar route prerender harus dijaga seiring bertambahnya pasangan format; perlu mengelola satu bucket R2 saat aset WASM > 25 MiB mulai ditambahkan (Fase 2–3).
