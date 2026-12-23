# Persona Pengguna & Alur Pemakaian: Convertkan

> Dokumen ini memetakan **siapa** pengguna Convertkan, **masalah** yang mereka hadapi, **user stories**, dan **alur pemakaian utama** (user journeys).

## 1. Segmen Pasar & Persona

| # | Persona | Demografi & Konteks | Tujuan Utama | Keluhan pada Kompetitor | Fitur Convertkan Andalan | Perangkat & Koneksi |
|---|---|---|---|---|---|---|
| 1 | **Rina — Pelamar Kerja / CPNS / Beasiswa** | 21–32 thn, Indonesia & pencari kerja global; sering mengurus dokumen pendaftaran portal resmi | Memperkecil PDF ijazah/transkrip ke `≤ 1 MB`, pas foto/KTP ke `≤ 200 KB`, gabung berkas lamaran | Bingung aturan ukuran minimal/maksimal, gagal unggah karena e-Meterai rusak setelah kompres, kena paywall di file ke-3 | Preset SSCASN/beasiswa, kompres ke target ukuran (KB/MB), penjaga e-Meterai/tanda tangan digital, watermark KTP | HP Android kelas menengah atau laptop, kuota seluler |
| 2 | **David — Pekerja Kantoran, HR, Keuangan & Legal** | 28–50 thn, global (perusahaan kecil–menengah) | Menggabungkan kontrak, mengekstrak halaman faktur, memberi password, menghapus metadata slip gaji | Kebijakan kantor melarang unggah dokumen rahasia ke server luar; iklan mengganggu di halaman kerja | Jaminan zero-upload (`🔒 Lokal`), enkripsi `qpdf-wasm`, hapus metadata, sensor otomatis data pribadi, tanpa akun | Laptop desktop/kantor, Chrome/Edge |
| 3 | **Sari — Kreator Konten, UMKM & Seller Marketplace** | 20–40 thn, global & Asia Tenggara | Ubah foto iPhone (`HEIC`) ke `JPG`, kompres batch foto produk untuk Shopee/Tokopedia/Etsy/Amazon, kecilkan video WA/medsos | TinyPNG membatasi 5 MB / 20 foto, FreeConvert membatasi menit konversi & batch | Batch + drop folder + unduh ZIP, HEIC → JPG massal, preset marketplace & medsos, kompres video ke target ukuran | Campuran iPhone/Android & laptop |
| 4 | **Kenji — Mahasiswa & Akademisi** | 18–28 thn, global | Gabung/pisah PDF materi kuliah, OCR buku hasil scan, konversi DOCX/Markdown/LaTeX/EPUB | Limit halaman/tugas per jam (Sejda/Smallpdf), harga langganan dolar mahal | Tanpa limit harian, OCR lokal (`tesseract.js`), Pandoc WASM lintas format dokumen & ebook | Laptop + tablet, koneksi kampus/rumah |
| 5 | **Ayu — Pengguna Mobile Harian** | 18–55 thn, global | Mengirim atau mengompres file cepat dari galeri atau aplikasi chat | Situs berat penuh pop-up, harus upload & download bolak-balik di koneksi lambat | PWA installable, jalan offline, Android Share Target, UI satu kolom ringan | Smartphone Android/iOS, jaringan 4G tidak stabil |
| 6 | **Alex — Developer & Pegiat Privasi** | 22–45 thn, global | Mengonversi JSON/YAML/CSV/XML, font (`TTF↔WOFF2`), subtitle (`SRT↔VTT`), mengaudit klaim privasi | Tidak percaya klaim "file dihapus otomatis" pada layanan closed-source | Kode sumber `AGPL-3.0-or-later`, verifikasi DevTools/offline, konversi developer & resep berantai via URL | Desktop/laptop, Firefox/Chrome |

## 2. User Stories Utama

### Umum & Privasi
- **US-01:** Sebagai **David (Pekerja Kantoran)**, saya ingin memproses kontrak PDF sepenuhnya di browser tanpa unggah ke server, agar data perusahaan tidak bocor.
  - *Kriteria:* Tidak ada request jaringan yang membawa isi file saat konversi berlangsung; tetap berjalan saat Wi-Fi dimatikan setelah halaman termuat.
- **US-02:** Sebagai **Alex (Pegiat Privasi)**, saya ingin melihat tautan *Source code* ke versi yang sedang berjalan dan daftar lisensi pihak ketiga, agar saya bisa mengaudit keamanan dan kepatuhan AGPL.
  - *Kriteria:* Footer memuat tautan *Source code* dengan commit hash aktif dan halaman `/licenses` dapat diakses tanpa login.

### Kompresi & Preset
- **US-03:** Sebagai **Rina (Pelamar CPNS)**, saya ingin memilih preset `SSCASN / CPNS` atau mengisi target `200 KB`, agar file saya langsung lolos syarat unggah tanpa menebak level kualitas.
  - *Kriteria:* Hasil file berukuran `≤` target (atau memberi peringatan jujur jika batas kualitas minimum tercapai) dan menampilkan perbandingan ukuran awal vs akhir.
- **US-04:** Sebagai **Rina (Pelamar CPNS)**, saya ingin diperingatkan jika PDF yang akan saya kompres sudah memiliki tanda tangan digital atau e-Meterai, agar keabsahan dokumen saya tidak rusak.
  - *Kriteria:* Dialog peringatan muncul *sebelum* proses berjalan dengan saran urutan yang benar (kompres dulu, baru bubuhkan e-Meterai).

### Batch & Konversi Multi-Format
- **US-05:** Sebagai **Sari (Seller Marketplace)**, saya ingin menjatuhkan 50 foto `.heic` sekaligus lalu mengunduh hasilnya sebagai satu `.zip` berformat `.jpg` ukuran seragam, agar hemat waktu.
  - *Kriteria:* Progres per file dan total terlihat jelas, UI tidak membeku, dan seluruh hasil terbungkus rapi dalam satu file `.zip`.
- **US-06:** Sebagai **Kenji (Mahasiswa)**, saya ingin menjatuhkan file apa saja ke satu kotak drop tanpa harus mencari halaman tool terlebih dahulu, agar alur kerja lebih cepat.
  - *Kriteria:* Aplikasi mendeteksi format dari *magic bytes* dan menawarkan aksi yang relevan, termasuk rute otomatis `A → B → C` bila diperlukan.

### Mobile, Offline & Format Lanjutan
- **US-07:** Sebagai **Ayu (Pengguna Mobile)**, saya ingin membagikan foto dari galeri langsung ke Convertkan dan memakainya saat offline, agar hemat kuota dan praktis.
  - *Kriteria:* PWA terpasang muncul di menu Share Android dan tool yang WASM-nya sudah di-cache tetap berfungsi tanpa internet.
- **US-08:** Sebagai **Kenji (Mahasiswa)**, saya ingin tahu sejak awal jika konversi `DOCX → PDF` atau `PDF → DOCX` berlabel *Beta/Eksperimental* beserta ukuran unduhan mesin WASM-nya, agar tidak membuang kuota tanpa persetujuan.
  - *Kriteria:* Badge status dan tombol persetujuan unduhan muncul sebelum file WASM besar diambil dari CDN/R2.

## 3. Peta Alur Pengguna (User Journeys)

### Journey A: Universal Drop & Konversi Cepat
```mermaid
flowchart TD
    A["Buka Beranda Convertkan"] --> B["Drop file / pilih file / Ctrl+V"]
    B --> C["Deteksi format via magic bytes"]
    C --> D["Tampilkan saran aksi & rute otomatis"]
    D --> E["Pilih format tujuan / preset"]
    E --> F["Cek ukuran vs estimasi RAM perangkat"]
    F -->|"Aman"| G["Web Worker memuat WASM & memproses"]
    F -->|"Berisiko OOM"| W["Tampilkan peringatan & opsi mitigasi"]
    W -->|"Tetap lanjut"| G
    G --> H["Preview hasil + selisih ukuran"]
    H --> I["Unduh file satuan / ZIP"]
```

### Journey B: Kompres ke Target Ukuran / Preset Portal
```mermaid
flowchart TD
    A["Buka halaman /compress atau /presets"] --> B["Pilih preset (mis. SSCASN) atau isi target KB/MB"]
    B --> C["Masukkan file PDF / gambar / video"]
    C --> D{"Ada tanda tangan digital / e-Meterai?"}
    D -->|Ya| E["Tampilkan peringatan & saran urutan"]
    E -->|"Lanjut"| F["Binary search kualitas/resolusi di Worker"]
    D -->|Tidak| F
    F --> G{"Hasil <= target?"}
    G -->|Ya| H["Preview slider sebelum/sesudah"]
    G -->|Tidak| I["Tampilkan hasil terkecil + saran turunkan dimensi"]
    I --> H
    H --> J["Unduh hasil + kartu donasi sopan"]
```

### Journey C: Pemrosesan Batch & Unduh ZIP
```mermaid
flowchart TD
    A["Drop banyak file / folder"] --> B["Tampilkan antrean & total ukuran"]
    B --> C["Atur opsi seragam (format, target ukuran, preset)"]
    C --> D["Klik Mulai"]
    D --> E["Proses berurutan per file di Web Worker"]
    E --> F["Update progres item + progres total"]
    F --> G["Lepaskan memori sementara (revokeObjectURL)"]
    G --> H{"Masih ada file di antrean?"}
    H -->|Ya| E
    H -->|Tidak| I["Ringkasan berhasil / gagal per item"]
    I --> J["Unduh satuan atau bungkus jadi ZIP (fflate)"]
```

### Journey D: Pemakaian Offline PWA & Share Target Android
```mermaid
flowchart TD
    A["Pengguna membuka Convertkan saat online"] --> B["Install sebagai PWA"]
    B --> C["Pernah membuka tool (WASM di-cache Workbox)"]
    C --> D["Perangkat dalam mode offline"]
    D --> E["Bagikan file dari galeri / buka aplikasi PWA"]
    E --> F{"WASM tool sudah ter-cache?"}
    F -->|Ya| G["Proses normal 100% offline"]
    F -->|Belum| H["Pesan jujur: butuh internet 1x untuk unduh mesin"]
```

## 4. Edge Cases Pengalaman Pengguna

| Kasus | Perilaku yang Diharapkan |
|---|---|
| **File rusak (*corrupt*) atau format palsu** | Terdeteksi saat baca *magic bytes* / parsing; tampilkan pesan spesifik per file tanpa menghentikan file lain dalam batch. |
| **PDF terenkripsi / ber-password** | Tampilkan input password langsung di kartu file sebelum kompresi/penggabungan dijalankan. |
| **File sangat besar vs RAM perangkat rendah** | Tampilkan peringatan *sebelum* proses (misalnya saran membagi file, menurunkan resolusi, atau memproses satu per satu). |
| **Browser tanpa dukungan WebCodecs** | Deteksi otomatis dan alihkan ke `ffmpeg.wasm` dengan pemberitahuan bahwa proses mungkin lebih lambat. |
| **Pengguna membatalkan proses di tengah jalan** | Tombol *Batal* menghentikan worker (`worker.terminate()`), membebaskan memori, dan mengembalikan state ke siap proses ulang. |
| **Mode offline dengan WASM belum ter-cache** | Tampilkan informasi jelas mengenai ukuran unduhan mesin WASM dan tombol *Coba lagi* saat koneksi kembali. |
