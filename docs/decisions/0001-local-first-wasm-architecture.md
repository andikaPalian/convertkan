# ADR-0001: Arsitektur 100% Lokal di Browser (WASM + WebCodecs) Tanpa Backend

## Status
Accepted

## Date
2026-12-23

## Context
Pengguna layanan konverter online paling sering mengeluhkan batas harian/jam buatan, *paywall* di langkah terakhir, iklan agresif, dan risiko privasi karena dokumen sensitif (KTP, ijazah, slip gaji, kontrak) harus diunggah ke server pihak ketiga. Di sisi lain, Convertkan ingin beroperasi **100% gratis** tanpa anggaran infrastruktur server pada tahap awal.

## Decision
Seluruh konversi dan kompresi pada MVP hingga Fase 3 dijalankan **100% lokal di browser** menggunakan Web Workers, WebAssembly (WASM), dan WebCodecs, tanpa backend dan tanpa endpoint unggah file.

Namun, kontrak modul `Converter` di `packages/core` tetap menyiapkan field `engine: 'local' | 'server'` agar backend opsional (`apps/api`, Node.js + Express) dapat ditambahkan di masa depan tanpa menulis ulang UI.

## Alternatives Considered

### Server-side processing (VPS + Docker)
- *Kelebihan:* Kuat untuk Office ↔ PDF dan video berukuran sangat besar; tidak bergantung pada RAM perangkat pengguna.
- *Kekurangan:* Biaya server & bandwidth tinggi, butuh mekanisme penghapusan file dan kepatuhan privasi lebih berat, serta melemahkan klaim privasi zero-upload.
- *Keputusan:* Ditolak untuk tahap awal karena anggaran infrastruktur statis/gratis.

### Hybrid sejak hari pertama
- *Kelebihan:* Semua format berat langsung punya *fallback* server.
- *Kekurangan:* Menambah kompleksitas operasional (deploy, antrean job, keamanan upload) sebelum trafik ada.
- *Keputusan:* Ditunda sebagai opsi ekspansi masa depan lewat `engine: 'server'`.

## Consequences
- **Positif:** Biaya operasional mendekati nol (hosting statis gratis), klaim privasi dapat dibuktikan lewat mode offline dan tab Network DevTools, serta tanpa batas harian buatan.
- **Negatif:** Terbatas oleh RAM/CPU perangkat pengguna; konversi Office → PDF dengan tata letak setia bersifat eksperimental dan berat (LibreOffice WASM); file WASM besar harus diunduh satu kali lalu di-cache oleh PWA.
