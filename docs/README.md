# Dokumentasi Proyek: Convertkan

Selamat datang di pusat dokumentasi **Convertkan** — web app & PWA konverter dan kompresor file 100% lokal di browser (tanpa unggah ke server, tanpa akun, tanpa limit buatan, tanpa watermark).

> **Ringkasan keputusan final (23 Desember 2026):** Pemegang hak cipta **Andika Palian**, lisensi **`AGPL-3.0-or-later`** + **DCO**, merek dilindungi lewat `TRADEMARK.md`. Target pasar **global** (EN default + ID), monetisasi **100% gratis** (donasi/iklan non-intrusif), infrastruktur **100% statis/lokal** menggunakan **React + Vite + React Router v7 (`ssr: false` + `prerender`) + Tailwind + TypeScript + `pnpm` monorepo**, di-host di **Cloudflare Pages** (+ **Cloudflare R2** untuk WASM > 25 MiB). Domain sementara: `convertkan.com`.

## Daftar Dokumen

| Dokumen | Deskripsi | Audiens Utama | Status |
|---|---|---|---|
| [riset-kompetitor-dan-peluang.md](riset-kompetitor-dan-peluang.md) | Riset 15 kompetitor, keluhan pengguna, celah pasar, dan ide fitur | Pemilik Produk, Tim | Selesai |
| [spesifikasi-produk-mvp.md](spesifikasi-produk-mvp.md) | Keputusan produk, matriks format, kebijakan lisensi, dan roadmap Fase 0–4 | Semua | Final |
| [PRD.md](PRD.md) | Product Requirements Document: visi, KPI, kebutuhan fungsional (`FR-01`–`FR-11`), NFR, dan ruang lingkup | Pemilik Produk, Engineer, QA | Final v1.0 |
| [USER-PERSONAS-AND-JOURNEYS.md](USER-PERSONAS-AND-JOURNEYS.md) | 6 persona pengguna global & Indonesia, user stories, alur pengguna (Mermaid), dan edge cases | Produk, UI/UX, QA | Final v1.0 |
| [UI-UX-AND-APP-DESIGN.md](UI-UX-AND-APP-DESIGN.md) | Arah visual *editorial / soft neo-brutalist*, wireframe desktop & mobile, sitemap, dan WCAG 2.1 AA | UI/UX, Frontend | Final v1.1 |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | Token warna Light/Dark (`tokens.css`), tipografi, pastel kategori, dan spesifikasi komponen `packages/ui` | UI/UX, Frontend | Final v1.0 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Capability map, diagram konteks, worker/WASM, router format, binary search target-size, dan hosting | Frontend/WASM Engineer | Final v1.0 |
| [SEO-AND-GROWTH.md](SEO-AND-GROWTH.md) | Programmatic SEO, i18n (`hreflang`), structured data, pengelolaan preset, dan monetisasi etis | Produk, Growth, Frontend | Final v1.0 |
| [SECURITY-PRIVACY-COMPLIANCE.md](SECURITY-PRIVACY-COMPLIANCE.md) | Jaminan zero-upload, threat model WASM, CSP/`_headers`, kepatuhan AGPL-3.0, dan regulasi privasi | Engineer, Keamanan, Legal | Final v1.0 |
| [TESTING-AND-QA.md](TESTING-AND-QA.md) | Piramida pengujian, file sampel (`__fixtures__`), uji zero-upload otomatis, dan checklist rilis | QA, Engineer | Final v1.0 |
| [decisions/README.md](decisions/README.md) | Indeks Architecture Decision Records (ADR-0001 s.d. ADR-0004) | Engineer, Kontributor | Aktif |

## Urutan Baca Cepat

- **Pemilik Produk / Stakeholder:** [PRD.md](PRD.md) → [USER-PERSONAS-AND-JOURNEYS.md](USER-PERSONAS-AND-JOURNEYS.md) → [UI-UX-AND-APP-DESIGN.md](UI-UX-AND-APP-DESIGN.md) → [SEO-AND-GROWTH.md](SEO-AND-GROWTH.md)
- **Frontend & WASM Engineer:** [ARCHITECTURE.md](ARCHITECTURE.md) → [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) → [decisions/README.md](decisions/README.md) → [spesifikasi-produk-mvp.md](spesifikasi-produk-mvp.md) → [TESTING-AND-QA.md](TESTING-AND-QA.md)
- **UI/UX Designer:** [UI-UX-AND-APP-DESIGN.md](UI-UX-AND-APP-DESIGN.md) → [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) → [USER-PERSONAS-AND-JOURNEYS.md](USER-PERSONAS-AND-JOURNEYS.md)
- **Kontributor / AI Agent:** [../AGENTS.md](../AGENTS.md) → [../CONTRIBUTING.md](../CONTRIBUTING.md) → [ARCHITECTURE.md](ARCHITECTURE.md) → [SECURITY-PRIVACY-COMPLIANCE.md](SECURITY-PRIVACY-COMPLIANCE.md) → [decisions/README.md](decisions/README.md)

## Dokumen Tata Kelola di Root Repo

- [../AGENTS.md](../AGENTS.md) — Aturan, batasan, dan *routing* skill untuk AI coding agents
- [../LICENSE](../LICENSE) — Teks resmi lengkap GNU AGPL-3.0
- [../TRADEMARK.md](../TRADEMARK.md) — Kebijakan perlindungan nama & logo Convertkan
- [../CONTRIBUTING.md](../CONTRIBUTING.md) — Aturan kontribusi DCO (`Signed-off-by`) & header SPDX
- [../THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md) — Daftar pustaka & engine pihak ketiga
