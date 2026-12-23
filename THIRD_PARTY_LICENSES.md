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
| `jSquash` / `magick-wasm` | Image conversion & compression | Apache-2.0 |
| `libheif-js` | HEIC/HEIF decoding | LGPL-3.0 |
| `Mediabunny` | Hardware-accelerated video/audio via WebCodecs | MPL-2.0 |
| `ffmpeg.wasm` | Fallback video/audio transcoding | GPL-3.0 / LGPL |
| `SheetJS CE` / `mammoth` / `docx` / `Pandoc WASM` | Office & document conversion | Apache-2.0 / BSD-2 / MIT / GPL-2.0-or-later |
| `fflate` / `libarchive.js` | Archive handling (ZIP, RAR, 7z, TAR) | MIT / BSD |
| `tesseract.js` | Local OCR | Apache-2.0 |

*(Exact versions, upstream repository links, and full license texts will be populated automatically during Phase 0/1.)*
