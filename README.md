# Convertkan

Privacy-first, 100% browser-based file converter and compressor (Web + PWA). Files are processed locally on your device using WebAssembly and WebCodecs—no uploads, no artificial daily limits, no accounts, and no watermarks.

## Key Principles
- **Local-first & offline-capable:** Files never leave your device.
- **No artificial limits:** Only bounded by your device's RAM/CPU, with upfront warnings for large files.
- **Target-size compression:** Compress PDF, images, video, and audio to an exact KB/MB target, plus ready-to-upload presets (social media, messaging, passports/visas, government portals).
- **Transparent & auditable:** Open source so anyone can verify that files are never uploaded.

## Documentation
Start at the [documentation index](docs/README.md):
- [Product Requirements Document (PRD)](docs/PRD.md)
- [User Personas & Journeys](docs/USER-PERSONAS-AND-JOURNEYS.md)
- [UI/UX & App Design](docs/UI-UX-AND-APP-DESIGN.md)
- [Design System](docs/DESIGN-SYSTEM.md)
- [Technical Architecture](docs/ARCHITECTURE.md)
- [SEO, i18n & Growth](docs/SEO-AND-GROWTH.md)
- [Security, Privacy & Compliance](docs/SECURITY-PRIVACY-COMPLIANCE.md)
- [Testing & QA Strategy](docs/TESTING-AND-QA.md)
- [Architecture Decision Records (ADRs)](docs/decisions/README.md)
- [Competitor Research & Opportunities](docs/riset-kompetitor-dan-peluang.md)
- [Product & MVP Specification (Final)](docs/spesifikasi-produk-mvp.md)

## Tech Stack
- **Frontend:** React, TypeScript, Vite, React Router v7 (framework mode, `ssr: false` + `prerender`), Tailwind CSS, Zustand
- **Processing:** Web Workers + Comlink, WebAssembly, WebCodecs
- **PWA & Storage:** `vite-plugin-pwa`, IndexedDB (`idb-keyval`), `i18next` (EN + ID)
- **Monorepo & Hosting:** `pnpm` workspaces, Vercel (static) + external WASM CDN (jsDelivr / optional R2 for WASM ≥ 25 MiB)

## Vercel Deployment
Static build, headers, CSP, and SPA rewrites are configured via [vercel.json](vercel.json):
- **Framework preset:** Other / None (static output)
- **Install command:** `pnpm install --frozen-lockfile`
- **Build command:** `pnpm build`
- **Output directory:** `apps/web/build/client`
- **Node.js version:** `24.x` (matches `.node-version`)
- **Environment variables:**
  - `VITE_SITE_URL=https://convertkan.com`
  - `VITE_REPO_URL=https://github.com/andikaPalian/convertkan`
  - `VITE_WASM_CDN_URL` *(optional — when omitted, `ffmpeg-core.wasm` loads lazily from jsDelivr with SHA-256 verification)*

## License & Trademark
Copyright (C) 2026 Andika Palian

Licensed under the **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)**. See [LICENSE](LICENSE) for the full text, [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled open-source notices, and [CONTRIBUTING.md](CONTRIBUTING.md) for DCO contribution guidelines.

The **Convertkan** name and brand assets are protected separately; see [TRADEMARK.md](TRADEMARK.md).
