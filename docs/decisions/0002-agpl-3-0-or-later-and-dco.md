# ADR-0002: Lisensi Open Source `AGPL-3.0-or-later`, DCO & Perlindungan Merek

## Status
Accepted

## Date
2026-12-23

## Context
Awalnya proyek direncanakan *closed source*, namun beberapa engine konversi dan kompresi terbaik bersifat copyleft kuat: **Ghostscript** (`AGPL-3.0`), **MuPDF** (`AGPL-3.0`), **Pandoc** (`GPL-2.0-or-later`), dan build standar **`ffmpeg.wasm`** (`GPL-3.0`). Tanpa lisensi yang kompatibel, Convertkan harus membayar lisensi komersial mahal atau puas dengan kompresi PDF yang kurang optimal. Selain itu, Convertkan menjual kepercayaan privasi yang jauh lebih kuat bila kode sumbernya dapat diaudit publik.

## Decision
1. Merilis Convertkan di bawah lisensi **`AGPL-3.0-or-later`** atas nama pemegang hak cipta **Andika Palian** (teks resmi di `LICENSE`).
2. Menggunakan **DCO** (`Signed-off-by`, lihat `CONTRIBUTING.md`) untuk kontributor eksternal.
3. Melindungi nama dan logo **Convertkan** secara terpisah melalui `TRADEMARK.md` (dan rencana pendaftaran merek).
4. Memasang allowlist lisensi otomatis di CI yang **mengizinkan** `MIT`, `BSD`, `Apache-2.0`, `ISC`, `Zlib`, `MPL-2.0`, `LGPL-2.1/3.0`, `GPL-2.0-or-later`, `GPL-3.0`, `AGPL-3.0`, serta **melarang** `GPL-2.0-only` dan lisensi non-komersial (`CC-BY-NC`, model AI seperti `RMBG-1.4`).

## Alternatives Considered

### Closed Source
- *Kelebihan:* Kode tidak dapat di-fork publik.
- *Kekurangan:* Tidak boleh memakai Ghostscript, MuPDF, Pandoc, atau `ffmpeg.wasm` standar; klaim zero-upload sulit diaudit pengguna teknis.
- *Keputusan:* Ditolak demi kualitas kompresi PDF maksimal dan kepercayaan pengguna.

### MIT / Apache-2.0 / GPL-3.0
- *Kelebihan:* MIT/Apache permisif; GPL-3.0 lebih dikenal.
- *Kekurangan:* Ketiganya **tidak kompatibel** dengan kewajiban jaringan `AGPL-3.0` pada Ghostscript dan MuPDF.
- *Keputusan:* Ditolak.

### CLA (Contributor License Agreement)
- *Kelebihan:* Memungkinkan *dual-licensing* komersial di masa depan.
- *Kekurangan:* Tidak banyak manfaatnya selama memakai Ghostscript/MuPDF tanpa lisensi komersial Artifex, dan menambah hambatan kontributor.
- *Keputusan:* Ditolak; pilih DCO yang ringan.

## Consequences
- **Positif:** Dapat memakai Ghostscript WASM, MuPDF WASM, Pandoc WASM, dan `ffmpeg.wasm` standar; transparansi penuh; fork wajib ikut membuka modifikasi kodenya (Pasal 13 AGPL).
- **Negatif:** Wajib memelihara repo publik, link *Source code* ke commit aktif di footer, halaman `/licenses`, dan mempublikasikan script build bila membuat build WASM kustom. Perlindungan kompetitif bertumpu pada merek **Convertkan**, kualitas UX, dan kecepatan rilis.
