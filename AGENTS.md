# AGENTS.md — Convertkan

Instructions for AI coding agents working in this repository. Keep this file concise; consult linked docs only when relevant to your task.

## Project Overview

**Convertkan** is a privacy-first, 100% browser-local file converter and compressor (Web + PWA) for global users (`en` default, `id` supported from launch). It is 100% free (donations and non-intrusive static ads), has no user accounts, no artificial limits, no watermarks, and zero file uploads.

- **License:** `AGPL-3.0-or-later` with DCO (`Signed-off-by`) — see `LICENSE` and `CONTRIBUTING.md`.
- **Copyright:** Andika Palian. **Trademark:** `Convertkan` name/logo protected separately via `TRADEMARK.md`.

## Tech Stack & Tooling

- **Package manager:** `pnpm` workspaces (**never** use `npm` or `yarn`).
- **Runtime / Language:** Node.js 24+, TypeScript (strict mode).
- **Frontend:** React, Vite, React Router v7 (framework mode, `ssr: false` + `prerender`), Tailwind CSS v4 (`@theme`), Zustand, `i18next` / `react-i18next` (`en`, `id`), `vite-plugin-pwa` (Workbox), `idb-keyval`, `fflate`.
- **Processing:** Web Workers + Comlink, single-thread WASM (Ghostscript, MuPDF, PDFium, `qpdf-wasm`, `jSquash`, `magick-wasm`, `libheif-js`, Pandoc WASM, `ffmpeg.wasm`, `tesseract.js`), WebCodecs (Mediabunny).
- **Testing & Hosting:** Vitest, Playwright (Chromium, Firefox, WebKit), Vercel (static, `vercel.json`) + external WASM CDN (jsDelivr / optional R2 for WASM ≥ 25 MiB).

## Essential Commands

*(Active once Phase 0 scaffolding is created.)*

```bash
pnpm dev                    # Start apps/web dev server
pnpm build                  # Build + prerender static SEO HTML
pnpm test                   # Run Vitest unit/converter tests
pnpm vitest run <path>      # Run a single test file
pnpm test:e2e               # Run Playwright E2E tests
pnpm lint                   # Lint & TypeScript typecheck
pnpm check:licenses         # Enforce AGPL-3.0-or-later allowlist
```

## Monorepo Layout & Boundaries

```text
packages/core/         # Converter contract, magic-bytes detection, registry, A->B->C router, target-size binary search, job queue
packages/presets/      # JSON presets with verifiedAt & sourceUrl (social, messaging, passport/visa, portals, marketplace)
packages/ui/           # Shared UI components & tokens.css (light/dark)
packages/converters/   # Lazy-loaded worker modules by category + __fixtures__/
apps/web/              # React Router v7 routes, prerendered SEO pages, i18n, PWA, /licenses, /privacy
apps/api/              # Optional future Node.js + Express backend (engine: 'server' only)
```

- **Strict dependency direction (no cycles):** `core`, `presets` → `ui`, `converters` → `web`.
- **Lazy loading:** Register converters via dynamic `import()`. Never eagerly bundle WASM binaries into the main app chunk.

## Hard Rules (Always / Ask First / Never)

### Always
- Start new source files with the SPDX header:
  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Andika Palian
  ```
- Commit with DCO (`git commit -s`).
- Execute all parsing, conversion, and compression inside Web Workers; detect file formats via magic bytes (first 64 KB), not file extensions alone.
- Check `navigator.deviceMemory` vs. estimated peak RAM before large jobs; release `URL.revokeObjectURL()` and terminate workers on cancel/cleanup.
- Serve WASM files ≥ 25 MiB from an external WASM CDN (jsDelivr default, or optional Cloudflare R2 at `assets.convertkan.com`) with CORS, `Cross-Origin-Resource-Policy: cross-origin`, and SHA-256/SRI verification.
- Keep the footer `"Source code"` link pointing to the active build commit and `/licenses` updated (AGPL-3.0 Section 13).
- Follow `docs/DESIGN-SYSTEM.md` and `docs/UI-UX-AND-APP-DESIGN.md`: Editorial / Soft Neo-Brutalist, Warm Paper (`#FAF8F3`) / Warm Charcoal (`#141413`), thin ink borders (`1px–1.5px`), pastel category cards, calm workspaces without decorative illustrations, self-hosted `.woff2` fonts, WCAG 2.1 AA, `prefers-reduced-motion`.
- Add focused Vitest tests with `__fixtures__` for non-trivial logic/converters and verify zero network file uploads in Playwright E2E.

### Ask First
- Adding any new dependency, WASM binary, or AI model (must pass license compatibility review).
- Changing `vercel.json` (CSP / headers / rewrites), prerender route strategy, or introducing any server endpoint (`engine: 'server'`).
- Creating or adding new visual assets or illustrations.

### Never
- Add **`GPL-2.0-only`** packages (incompatible with `AGPL-3.0-or-later`) or **non-commercial** licenses/models (e.g., `CC-BY-NC`, `RMBG-1.4`) — the site displays ads (commercial use).
- Enable global `COOP`/`COEP` headers or require `SharedArrayBuffer` in default converters (breaks third-party ad slots; see `docs/decisions/0004-no-sharedarraybuffer-for-ad-compatibility.md`).
- Upload user files to any server, add accounts/login/paywalls/watermarks/dark patterns, or place ads inside dropzones or next to download buttons.
- Render untrusted SVG/HTML/EPUB with `dangerouslySetInnerHTML` (use `<img>`/`Canvas` for SVG and `<iframe sandbox="">` for HTML/EPUB preview).
- Use `npm`/`yarn`, hardcode preset limits outside `packages/presets`, or delete/skip failing tests.

## Skill Routing

Coordinate installed skills cleanly without overlapping roles:

- **Design Direction (Source of Truth):** Read `docs/DESIGN-SYSTEM.md` and `docs/UI-UX-AND-APP-DESIGN.md` first as design data.
- **`impeccable`:** Designing, shaping, building, auditing, or polishing UI. Surface mode mapping:
  - `Persuade` → Home / Landing & App Window Dropzone hero
  - `Operate` → Tool workspaces (`/convert/...`, `/compress/...`, `/pdf/...`) — prioritize precision and calm restraint
  - `Read` → `/privacy`, `/licenses`, and SEO guides
- **`antislop` (+ sub-skills):** Quality filter for UI, copywriting, accessibility (`antislop-human`), mobile reflow (`antislop-layoutmobile`), and comment hygiene (`antislop-code`). Skip on pure WASM/converter/core/test-only work.
- **`ponytail`:** Default engineering discipline — smallest complete change, zero premature abstractions or bloat; never cut trust-boundary validation, security, accessibility, or tests.
- **Stack-Specific Skills (optional local skills in `.agents/skills/`):**
  - `vercel-react-best-practices` — React render performance, bundle size, lazy loading, anti-waterfall (`apps/web`, `packages/ui`).
  - `react-router-v7` — Framework mode (`ssr: false` + `prerender`), routes, and type generation (`apps/web`).
  - `tailwind-best-practices` — Tailwind CSS v4 `@theme` tokens and clean utility patterns (`packages/ui`, `apps/web`).
  - `playwright-cli` — Cross-browser E2E (Chromium/Firefox/WebKit), zero-upload checks, and offline PWA tests (`apps/web/e2e/`).
- **Engineering Skills:** `test-driven-development` (`packages/core` & `packages/converters`), `security-and-hardening` (parsers, zip-bomb defense, CSP), `performance-optimization` (CWV & RAM), `browser-testing-with-devtools` (runtime DOM/network checks), `documentation-and-adrs` (significant architectural changes).

## Documentation Map

- Index: `docs/README.md`
- Product & Scope: `docs/PRD.md`, `docs/spesifikasi-produk-mvp.md`, `docs/USER-PERSONAS-AND-JOURNEYS.md`
- Design: `docs/UI-UX-AND-APP-DESIGN.md`, `docs/DESIGN-SYSTEM.md`
- Architecture & ADRs: `docs/ARCHITECTURE.md`, `docs/decisions/README.md`
- SEO & Monetization: `docs/SEO-AND-GROWTH.md`
- Security & Compliance: `docs/SECURITY-PRIVACY-COMPLIANCE.md`
- QA & Testing: `docs/TESTING-AND-QA.md`
