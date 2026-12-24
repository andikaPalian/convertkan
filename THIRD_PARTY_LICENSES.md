# Third-Party Licenses

Convertkan bundles and loads open-source libraries and WebAssembly modules to process files locally in your browser.

> **Status:** Project scaffolding (Phase 0) has not installed runtime dependencies yet. Once packages and WASM modules are added, this file (and the `/licenses` page in the web app) will be generated and verified automatically in CI.

## License Policy Summary
- **Project license:** `AGPL-3.0-or-later` (Copyright (C) 2026 Andika Palian)
- **Allowed third-party licenses:** MIT, BSD, Apache-2.0, ISC, Zlib, MPL-2.0, LGPL-2.1/3.0, GPL-2.0-or-later, GPL-3.0, AGPL-3.0
- **Disallowed licenses:** `GPL-2.0-only`, non-commercial licenses (such as `CC-BY-NC`)

## Planned Core Engines
| Component | Purpose | License |
|---|---|---|
| `pdf-lib` | PDF manipulation (merge, split, rotate, watermark) | MIT |
| `@embedpdf/pdfium` | PDF rendering & inspection | MIT / Apache-2.0 |
| `@jspawn/ghostscript-wasm` | High-efficiency vector PDF compression (active, 16.2 MB lazy WASM) | AGPL-3.0 |
| `MuPDF WASM` (planned) | PDF/EPUB rendering & structured text extraction | AGPL-3.0 |
| `@neslinesli93/qpdf-wasm` | PDF AES-256 encryption & password management (active, 1.3 MB lazy WASM) | ISC / Apache-2.0 |
| `@jsquash/jpeg` | MozJPEG single-thread WASM encoder (active, ~0.25 MB lazy WASM) | Apache-2.0 |
| `@jsquash/oxipng` | OxiPNG single-thread lossless PNG optimizer (active, ~0.16 MB lazy WASM) | Apache-2.0 |
| `@jsquash/avif` | AVIF single-thread WASM encoder/decoder (active, ~3.5 MB enc / ~1.2 MB dec lazy WASM) | Apache-2.0 |
| `libheif-js` | HEIC/HEIF cross-browser decoding (active, ~2.0 MB lazy ESM WASM bundle) | LGPL-3.0 |
| `mediabunny` (`1.66.8`) | Hardware-accelerated video/audio via WebCodecs (active, lazy worker) | MPL-2.0 |
| `gifenc` (`1.0.3`) | Pure JavaScript GIF encoding for Video → GIF (active, lazy worker) | MIT |
| `ffmpeg.wasm` (`@ffmpeg/core@0.12.10`) | Single-thread fallback video/audio transcoding for MP3, FLAC & legacy formats (active, lazy worker, SHA-256 verified) | GPL-2.0-or-later |
| `SheetJS CE` / `mammoth` / `docx` / `Pandoc WASM` | Office & document conversion | Apache-2.0 / BSD-2 / MIT / GPL-2.0-or-later |
| `fflate` / `libarchive.js` | Archive handling (ZIP, RAR, 7z, TAR) & XLSX/ODS containers | MIT / BSD |
| `fast-xml-parser` (`5.12.1`) | Safe XML parsing/building (XXE disabled) for XML & XLSX/ODS (active, Phase 3A) | MIT |
| `yaml` (`2.9.1`) | YAML 1.2 parsing & serialization for JSON ↔ YAML ↔ XML (active, Phase 3A) | ISC |
| `tesseract.js` (`7.0.0`) + `@tesseract.js-data` (`eng`/`ind`) | Local OCR (English & Indonesian) & Searchable PDF (active, Phase 3C, SHA-256 verified) | Apache-2.0 |

*(Exact versions, upstream repository links, and full license texts will be populated automatically during Phase 0/1.)*
