# Architecture Decision Records (ADRs)

Folder ini mencatat keputusan arsitektur penting Convertkan beserta konteks, alternatif yang dipertimbangkan, dan konsekuensinya.

## Indeks Keputusan

| ID | Judul | Status | Tanggal |
|---|---|---|---|
| [0001](0001-local-first-wasm-architecture.md) | Arsitektur 100% Lokal di Browser (WASM + WebCodecs) Tanpa Backend | Accepted | 2026-12-23 |
| [0002](0002-agpl-3-0-or-later-and-dco.md) | Lisensi Open Source `AGPL-3.0-or-later`, DCO & Perlindungan Merek | Accepted | 2026-12-23 |
| [0003](0003-react-router-v7-prerender-cloudflare.md) | React Router v7 Prerender Statis di Cloudflare Pages + Cloudflare R2 | Superseded by ADR-0005 | 2026-12-23 |
| [0004](0004-no-sharedarraybuffer-for-ad-compatibility.md) | Tanpa `SharedArrayBuffer` / COOP-COEP Global demi Kompatibilitas Iklan | Accepted | 2026-12-23 |
| [0005](0005-vercel-static-hosting-free-no-ads-launch.md) | Hosting Statis di Vercel (Hobby) untuk Peluncuran 100% Gratis Tanpa Iklan | Accepted | 2026-12-24 |

## Siklus Hidup & Konvensi

```text
Proposed → Accepted → (Superseded by ADR-XXXX | Deprecated)
```

- Jangan menghapus ADR lama karena menyimpan konteks historis.
- Jika keputusan berubah, buat ADR baru yang menggantikan (*supersede*) ADR sebelumnya.
- Penamaan file: `NNNN-judul-singkat-kebab-case.md`.
