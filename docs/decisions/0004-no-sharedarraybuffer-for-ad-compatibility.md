# ADR-0004: Tanpa `SharedArrayBuffer` / COOP-COEP Global demi Kompatibilitas Iklan

## Status
Accepted

## Date
2026-12-23

## Context
Model bisnis Convertkan adalah **100% gratis** yang ditopang donasi dan slot iklan statis non-intrusif. Di sisi teknis, WebAssembly multi-thread membutuhkan `SharedArrayBuffer`, yang hanya diizinkan browser jika halaman mengirim header *cross-origin isolation* (`Cross-Origin-Opener-Policy: same-origin` dan `Cross-Origin-Embedder-Policy: require-corp` atau `credentialless`). Header ini terbukti **memblokir atau merusak pemuatan iframe iklan pihak ketiga** (seperti Google AdSense / GPT).

## Decision
1. **Tidak** mengaktifkan header COOP/COEP secara global di `public/_headers`.
2. Merancang seluruh konverter agar berjalan tanpa `SharedArrayBuffer`: menggunakan build WASM **single-thread** di dalam Web Worker, paralelisme lewat beberapa worker terpisah (bila aman untuk RAM), dan **Mediabunny (WebCodecs)** untuk akselerasi hardware video/audio.
3. Jika suatu saat ada tool spesifik yang wajib memakai multi-thread WASM, tool tersebut dijalankan pada rute khusus yang terisolasi **tanpa slot iklan**.

## Alternatives Considered

### Aktifkan `COOP: same-origin` + `COEP: require-corp` global
- *Kelebihan:* Memungkinkan `ffmpeg.wasm` multi-thread di seluruh situs.
- *Kekurangan:* Memblokir iklan pihak ketiga dan aset lintas origin yang tidak mengirim header CORP.
- *Keputusan:* Ditolak.

### Mengandalkan `COEP: credentialless`
- *Kelebihan:* Melonggarkan pemuatan sebagian sub-resource tanpa CORP.
- *Kekurangan:* Masih menimbulkan masalah kompatibilitas pada navigasi iframe iklan pihak ketiga di berbagai browser.
- *Keputusan:* Ditolak sebagai solusi global.

## Consequences
- **Positif:** Slot iklan statis (maupun jaringan ramah privasi seperti EthicalAds/Carbon Ads) dan sumber daya eksternal tetap berfungsi normal tanpa bentrok kebijakan isolasi browser.
- **Negatif:** *Fallback* `ffmpeg.wasm` single-thread lebih lambat dibanding multi-thread; namun hal ini dimitigasi dengan memprioritaskan WebCodecs (akselerasi hardware) sebagai jalur utama video/audio.
