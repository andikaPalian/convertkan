# Desain UI/UX & Gambaran Bentuk Aplikasi: Convertkan

> Dokumen ini menjelaskan arah visual, arsitektur informasi, wireframe layar utama, ringkasan sistem desain, standar aksesibilitas, dan panduan copywriting Convertkan. Spesifikasi token CSS & komponen lengkap ada di [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

## 1. Prinsip Desain & Identitas Visual

Convertkan mengusung gaya visual **Editorial / Soft Neo-Brutalist** yang diadaptasi khusus untuk aplikasi utilitas — membedakan diri dari kompetitor yang kaku, korporat lama, atau terasa penuh iklan:

- **Hangat, tegas, dan bersih:** Latar *warm off-white* (`#FAF8F3`) dipadukan dengan kartu putih (`#FFFFFF`), teks hitam pekat (`#111111`), border tipis hitam (`1px–1.5px solid #111111`), *highlight pill* kuning berbingkai hitam pada judul utama (`#100%Local`), serta bayangan tegas (*hard-offset shadow*) ringan hanya pada elemen utama seperti bingkai jendela Dropzone.
- **Pembeda karakter halaman:**
  - **Beranda:** ramah, ekspresif secukupnya dengan 4 aksen ilustrasi SVG geometris ringan di sudut hero (desktop/tablet) dan kartu kategori **pastel lembut**.
  - **Workspace Tool (`/convert/...`, `/compress/...`, `/pdf/...`):** tenang, fokus tinggi, **tanpa ilustrasi dekoratif**, agar mata pengguna tertuju pada daftar file, target ukuran, preview sebelum/sesudah, dan tombol unduh.
- **Adaptasi dari referensi SaaS ke utilitas gratis:**
  - **Dihapus:** tombol *Sign In*, *Start a free trial*, *Book a live demo*, dan bar logo klien.
  - **Diubah:** *mockup* jendela aplikasi di bawah hero diubah menjadi **Universal Dropzone interaktif sungguhan** yang bisa langsung menerima *drag-and-drop*, klik, atau `Ctrl+V`.
  - **Dipertahankan:** tipografi tegas, *highlight pill*, bingkai jendela aplikasi dengan bayangan hitam, serta kartu pastel per kategori.
- **Privasi terlihat jelas & tanpa *dark pattern*:** Badge `🔒 Lokal` tampil konsisten di hero dan setiap tool; tombol unduh selalu kontras tinggi dan tidak pernah terhalang iklan atau pop-up.

## 2. Arsitektur Informasi (Sitemap & Pola URL)

Semua rute utama memiliki awalan bahasa (`/en` default, `/id` Bahasa Indonesia) agar setiap halaman SEO terindeks terpisah dengan `hreflang`:

```text
/                         → Redirect/deteksi bahasa ke /en atau /id
/:lang/                   → Beranda (Hero + App Window Dropzone, Kartu Pastel Kategori, Preset Populer)
/:lang/convert/:pair      → Halaman pasangan konversi (mis. /en/convert/heic-to-jpg)
/:lang/compress/:slug     → Kompresi & target ukuran (mis. /id/compress/pdf-200kb)
/:lang/pdf/:tool          → Tool PDF spesifik (merge, split, rotate, protect, unlock, watermark)
/:lang/presets/:slug      → Preset siap upload (sscasn-cpns, instagram, passport-us, whatsapp)
/:lang/workflows          → Workflow / resep berantai (Fase 3)
/:lang/privacy            → Kebijakan privasi & panduan verifikasi zero-upload di DevTools
/:lang/licenses           → Daftar lisensi pihak ketiga (kepatuhan AGPL-3.0-or-later)
/:lang/about              → Tentang Convertkan, donasi, & kontak
```

## 3. Gambaran Bentuk Aplikasi (Wireframe)

### 3.1 Halaman Beranda (Desktop)

```text
+------------------------------------------------------------------------------+
| [C] Convertkan    [Cari tool Ctrl+K]   Kategori  Preset  [EN|ID] [☾] [GH]    |
+------------------------------------------------------------------------------+
|  (▲ SVG)                                                          (● SVG)    |
|               Convert & Compress Files Right in Your Browser                 |
|                      with  [ #100% Local ]  Privacy                          |
|        Gratis · Tanpa Akun · Tanpa Limit Harian · Tanpa Watermark            |
|  (◆ SVG)                                                          (■ SVG)    |
|   +----------------------------------------------------------------------+   |
|   | [● ● ●]  Semua | PDF | Gambar | Video & Audio | Preset   [🔒 Lokal]  |   |
|   |----------------------------------------------------------------------|   |
|   |                                                                      |   |
|   |                 [↑]  Jatuhkan file atau folder di sini               |   |
|   |         [■ Pilih File ]   [□ Pilih Folder ]   atau tekan Ctrl+V      |   |
|   |          PDF · JPG · PNG · WebP · AVIF · HEIC · MP4 · MP3 · DOCX*    |   |
|   |                                                                      |   |
|   +----------------------------------------------------------------------+   |
|      ¯¯¯¯¯¯¯¯¯¯¯¯¯¯¯¯¯¯ (hard-offset shadow 4px 4px 0 #111111)               |
|                                                                              |
|   [ #Tools ]  Jelajahi Berdasarkan Kategori                                  |
|   +-------------------------+  +-------------------------+                   |
|   | (Pastel Rose #FFE4E6)   |  | (Pastel Yellow #FEF3C7) |                   |
|   | [PDF] Gabung, Pisah,    |  | [Gambar] Kompres Target,|                   |
|   | Kompres Ghostscript,Lock|  | HEIC→JPG, Resize, Crop  |                   |
|   +-------------------------+  +-------------------------+                   |
|   +-------------------------+  +-------------------------+                   |
|   | (Pastel Lavender#EDE9FE)|  | (Pastel Mint #D1FAE5)   |                   |
|   | [Video/Audio] MP4, GIF, |  | [Office & Ebook] XLSX,  |                   |
|   | MP3, Potong, Target Size|  | DOCX, Pandoc, EPUB*     |                   |
|   +-------------------------+  +-------------------------+                   |
|   +------------------------------------------------------+                   |
|   | (Pastel Sky #E0F2FE)  [Preset & Privasi]             |                   |
|   | SSCASN/CPNS · WhatsApp · Instagram · Visa · Hapus EXIF                   |
|   +------------------------------------------------------+                   |
|                                                                              |
|   Preset Siap Upload (chip berbingkai tipis 1px solid #111111)               |
|   [ SSCASN / CPNS ] [ WhatsApp ] [ Instagram ] [ Visa/Paspor ] [ Email 25MB ]|
|                                                                              |
|   +----------------------------------------------------------------------+   |
|   | (Slot iklan statis non-intrusif di luar area kerja, opsional)        |   |
|   +----------------------------------------------------------------------+   |
+------------------------------------------------------------------------------+
| Footer: Source Code (#abc1234) | /licenses | /privacy | Trademark | Donasi   |
+------------------------------------------------------------------------------+
```

### 3.2 Halaman Workspace Tool (Desktop)

Tenang dan bebas ilustrasi dekoratif; tetap mempertahankan border hitam tipis dan warna pastel hanya pada badge kategori.

```text
+------------------------------------------------------------------------------+
| [C] Convertkan    [Cari tool Ctrl+K]   Kategori  Preset  [EN|ID] [☾] [GH]    |
+------------------------------------------------------------------------------+
| Beranda > [Gambar (pastel)] > Kompres ke Target Ukuran   [🔒 Lokal] [Offline]|
+-----------------------------------+------------------------------------------+
| DAFTAR FILE (3)    [+ File] [+Dir]| PENGATURAN                               |
| --------------------------------- | ---------------------------------------- |
| [HEIC] foto-ktp.heic   2.4 MB [x] | Format Output : [ JPG (v) ]              |
|   → Terdeteksi: HEIC              | Mode          : (o) Target Ukuran        |
| [PNG ] pasfoto.png     1.8 MB [x] |                 ( ) Kualitas Manual      |
|   → Terdeteksi: PNG               | Target Maks   : [ 200 ] [ KB (v) ]       |
| [JPG ] ijazah.jpg      1.1 MB [x] | Preset Cepat  : [ SSCASN JPG ≤ 200 KB ]  |
|   → Terdeteksi: JPG               | [v] Opsi lanjutan (EXIF, resolusi, DPI)  |
|                                   |                                          |
| Estimasi memori: Aman (RAM ~8 GB) | +--------------------------------------+ |
|                                   | |       PREVIEW SEBELUM / SESUDAH      | |
| Progres total: [██████░░░░] 62%   | |   Sebelum: 2.4 MB  |  Sesudah: 184 KB| |
| [         Batal Proses         ]  | |        <--- [ slider ] --->          | |
|                                   | +--------------------------------------+ |
|                                   |                                          |
|                                   | [■   Proses & Unduh Semua (.ZIP)   ]     |
|                                   |                                          |
|                                   | (Muncul sopan setelah selesai:)          |
|                                   | "Membantu? Dukung via Ko-fi / Saweria"   |
+-----------------------------------+------------------------------------------+
| Panduan singkat & FAQ (konten SEO ter-prerender di bawah workspace)          |
+------------------------------------------------------------------------------+
| Footer: Source Code (#abc1234) | /licenses | /privacy | Trademark | Donasi   |
+------------------------------------------------------------------------------+
```

### 3.3 Tampilan Mobile / PWA (1 Kolom)

```text
+-----------------------------------+
| [C] Convertkan     [EN|ID] [☰]    |
+-----------------------------------+
| ← Gambar · Kompres     [🔒 Lokal] |
+-----------------------------------+
| [+ Tambah File / Dari Galeri]     |
|                                   |
| [HEIC] foto-1.heic     2.4 MB [x] |
| [JPG ] foto-2.jpg      1.5 MB [x] |
|                                   |
| Pengaturan                        |
| Format : [ JPG (v) ]              |
| Target : [ 200 ] [ KB (v) ]       |
| Preset : [ SSCASN ] [ WhatsApp ]  |
|                                   |
| Preview (Sebelum 2.4 MB → 184 KB) |
| [        slider preview         ] |
|                                   |
+-----------------------------------+
| [sticky] ■ Unduh Hasil (2) · ZIP  |
+-----------------------------------+
```

> **Catatan Share Target Android:** Saat pengguna menekan *Bagikan → Convertkan* dari galeri atau aplikasi chat, aplikasi PWA langsung membuka halaman workspace dengan file sudah masuk ke daftar antrean dan saran aksi ditampilkan otomatis.

## 4. Ringkasan Sistem Desain

Rincian lengkap CSS variables (`tokens.css`) dan spesifikasi tiap komponen ada di [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). Ringkasannya:

- **Palet Inti:** *Warm Paper* (`#FAF8F3`) & putih (`#FFFFFF`) dengan tinta hitam (`#111111`) pada Light Mode; *Warm Charcoal* (`#141413`) & permukaan `#1E1E1C` dengan teks `#F5F3EE` pada Dark Mode.
- **Highlight & Pastel Kategori:**
  - *Highlight Pill Judul:* Yellow `#FDE047` (teks `#111111`).
  - **PDF:** Soft Rose (`#FFE4E6` / Dark `#3B1D24`).
  - **Gambar:** Soft Butter Yellow (`#FEF3C7` / Dark `#382B14`).
  - **Video & Audio:** Soft Lavender (`#EDE9FE` / Dark `#261F3D`).
  - **Office & Ebook:** Soft Mint (`#D1FAE5` / Dark `#14332A`).
  - **Preset & Privasi:** Soft Sky (`#E0F2FE` / Dark `#162C3D`).
- **Tipografi:** `Plus Jakarta Sans` (display/heading), `Inter` (body/UI), dan `JetBrains Mono` (ukuran file, ekstensi, commit hash) — di-host lokal (`.woff2` subset) agar cepat dan tanpa request pihak ketiga.
- **Ilustrasi dekoratif:** Hanya di Beranda (desktop/tablet), wajib **SVG inline ringan (< 5 KB total)** agar skor Lighthouse ≥ 90 tetap terjaga.

### State Komponen Inti

| State | Tampilan Visual & Perilaku |
|---|---|
| `idle` | Dropzone putih di dalam *App Window Frame* berbingkai `#111111` dengan area dalam putus-putus |
| `drag-over` | Latar berubah ke pastel lembut (`--bg-subtle` / tint kuning `#FEF3C7`), border solid tegas, teks "Lepaskan file di sini" |
| `loading-wasm` | Indikator unduh mesin konversi (mis. "Menyiapkan mesin Ghostscript… 45% · hanya sekali unduh") |
| `processing` | Progress bar nyata (0–100%), status per file, tombol *Batal* aktif |
| `warning-ram` | Banner amber sebelum proses dengan opsi *Lanjutkan* atau *Bagi / Turunkan Resolusi* |
| `error` | Pesan ringkas, ramah, menjelaskan sebab & langkah perbaikan (mis. "PDF dilindungi password") |
| `success` | Ukuran awal → akhir + % penghematan, tombol hitam solid *Unduh* / *Unduh ZIP*, kartu donasi non-intrusif |

## 5. Aksesibilitas (WCAG 2.1 AA) & Copywriting

- Seluruh aksi (pilih file, atur preset, geser slider preview, mulai, batal, unduh) dapat diakses lewat **keyboard** dengan *focus ring* biru jelas (`2px solid --focus-ring` dengan offset).
- Perubahan progres dan hasil diumumkan ke *screen reader* lewat region `aria-live="polite"`; error kritis lewat `role="alert"`.
- Target sentuh mobile minimal `44 × 44 px`.
- Wajib menghormati `@media (prefers-reduced-motion: reduce)` dengan mematikan animasi/transisi geser.
- **Gaya bahasa:** singkat, jujur, ramah, bebas jargon teknis berlebihan. Contoh: *"File ini terlalu besar untuk memori HP Anda (±420 MB). Coba proses satu per satu atau turunkan resolusi"* alih-alih *"WebAssembly OOM Exception"*.
- **Penempatan iklan:** dilarang meletakkan iklan di dalam dropzone, di samping tombol unduh (rawan salah klik), atau sebagai pop-up/interstitial.
