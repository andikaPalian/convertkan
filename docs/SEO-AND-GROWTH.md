# Strategi SEO, i18n, Preset & Monetisasi: Convertkan

> Karena Convertkan 100% gratis tanpa anggaran iklan berbayar di awal, **pertumbuhan organik lewat SEO** dan *word-of-mouth* (privasi lokal + preset praktis) menjadi saluran akuisisi utama.

## 1. Strategi Programmatic SEO

Setiap pasangan format, target kompresi, tool PDF, dan preset memiliki halaman HTML statis sendiri hasil **prerender React Router v7** agar langsung dapat dirayapi mesin pencari tanpa menunggu eksekusi JavaScript:

| Jenis Halaman | Contoh URL (`en` & `id`) | Niat Pencarian |
|---|---|---|
| Pasangan Konversi | `/en/convert/heic-to-jpg`, `/id/convert/heic-ke-jpg` *(atau konsisten slug Inggris)* | Pengguna ingin mengubah format A ke B secara spesifik |
| Kompresi & Target Ukuran | `/id/compress/pdf-200kb`, `/en/compress/image-under-100kb` | Kebutuhan batas ukuran portal/email |
| Tool PDF Spesifik | `/en/pdf/merge`, `/en/pdf/compress`, `/id/pdf/protect` | Menggantikan pencarian *iLovePDF/Smallpdf* |
| Preset Siap Upload | `/id/presets/sscasn-cpns`, `/en/presets/us-passport-photo`, `/en/presets/whatsapp-video` | Pencarian *long-tail* berkonversi tinggi dan persaingan rendah |
| Halaman Kepercayaan | `/en/privacy`, `/en/licenses`, `/id/privacy` | Membangun otoritas & bukti privasi |

**Fokus awal SEO:** Kata kunci umum seperti *"compress pdf"* sangat dikuasai pemain besar. Convertkan akan memprioritaskan kata kunci spesifik dan *long-tail* (target ukuran KB/MB, `HEIC → JPG`, preset negara seperti SSCASN/CPNS, pas foto visa, dan kompres video WhatsApp).

## 2. Arsitektur i18n Global

- **Bahasa rilis awal:** Inggris (`/en`, default `x-default`) dan Bahasa Indonesia (`/id`).
- **Namespace terjemahan (`apps/web/app/locales/`):** `common.json`, `tools.json`, `presets.json`, `seo.json`, `errors.json`.
- **Metadata multibahasa di setiap halaman prerender:**
  - `<link rel="canonical" href="https://convertkan.com/en/..." />`
  - `<link rel="alternate" hreflang="en" href="..." />`
  - `<link rel="alternate" hreflang="id" href="..." />`
  - `<link rel="alternate" hreflang="x-default" href="https://convertkan.com/en/..." />`
- **Sitemap:** `sitemap-index.xml` yang memecah `sitemap-en.xml` dan `sitemap-id.xml`.
- **Ekspansi bahasa berikutnya (Fase 4):** Spanyol (`es`), Portugis (`pt`), Hindi (`hi`), Jepang (`ja`) berdasarkan data negara pengunjung di Cloudflare Web Analytics & Google Search Console.

## 3. Structured Data & On-Page SEO

- **JSON-LD di halaman tool:** `WebApplication` (kategori `UtilitiesApplication`, `offers.price: "0"`), `BreadcrumbList`, dan `FAQPage` (menjawab 3–5 pertanyaan nyata seperti privasi offline, batas ukuran, dan kualitas hasil).
- **Struktur halaman:**
  1. Di atas *fold*: Judul `H1` jelas + badge `🔒 Lokal` + workspace konversi langsung pakai.
  2. Di bawah workspace: langkah singkat 1-2-3, penjelasan format & keterbatasan jujur (terutama untuk label `Beta`/`Eksperimental`), tautan internal ke tool/preset terkait, dan FAQ.
- **Core Web Vitals:** Seluruh halaman prerender tidak memuat WASM saat initial load agar LCP < 2.0 detik dan skor Lighthouse ≥ 90 terjaga.

## 4. Strategi Pengelolaan Preset (`packages/presets`)

Setiap preset disimpan sebagai data terstruktur JSON sehingga mudah diperbarui saat aturan portal/platform berubah:

```json
{
  "id": "id-sscasn-photo",
  "category": "government-portal",
  "country": "ID",
  "label": {
    "en": "SSCASN / CPNS Formal Photo",
    "id": "Pas Foto SSCASN / CPNS"
  },
  "outputFormat": "jpg",
  "minBytes": 81920,
  "maxBytes": 204800,
  "aspectRatio": "3:4",
  "stripMetadata": true,
  "verifiedAt": "2026-12-23",
  "sourceUrl": "https://sscasn.bkn.go.id/"
}
```

- **Aturan:** Setiap nilai wajib diverifikasi ke sumber resmi sebelum rilis produksi; field `verifiedAt` ditampilkan pada UI preset agar pengguna tahu seberapa mutakhir ketentuannya.

## 5. Monetisasi Etis (Iklan & Donasi)

### 5.1 Donasi
- Global: **Ko-fi** atau **Buy Me a Coffee**.
- Indonesia: **Saweria** atau **Trakteer**.
- Penempatan: kartu sopan di bawah hasil *setelah* proses selesai dan di footer. Tidak pernah menghalangi tombol unduh.

### 5.2 Iklan Non-Intrusif
- **Penempatan:** hanya di slot statis di luar area kerja (bawah halaman atau sidebar desktop pada halaman panjang). **Dilarang:** pop-up, interstitial, iklan sticky menutupi tombol unduh, dan iklan di dalam dropzone.
- **Jaringan iklan:**
  - *Tahap awal:* tunda iklan sampai trafik organik stabil.
  - *Pilihan ramah privasi:* **EthicalAds** atau **Carbon Ads** (tanpa tracking lintas situs).
  - *Alternatif umum:* **Google AdSense** (mewajibkan CMP bersertifikat untuk pengguna UE/UK/California).
- **Kompatibilitas teknis:** Semua konverter berjalan tanpa `SharedArrayBuffer` / COOP-COEP global (lihat [ADR-0004](decisions/0004-no-sharedarraybuffer-for-ad-compatibility.md)) sehingga slot iklan tidak terblokir oleh kebijakan isolasi browser.

### 5.3 Analitik Tanpa Cookie
- Gunakan **Cloudflare Web Analytics** (ringan, tanpa cookie, selaras dengan positioning privasi).
- Dilarang melacak nama file, ukuran file pribadi, atau isi dokumen pengguna.
