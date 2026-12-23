# Contributing to Convertkan

Thank you for your interest in contributing to Convertkan.

## License
Convertkan is licensed under `AGPL-3.0-or-later`. By submitting a contribution, you agree that your work will be licensed under the same terms.

## Developer Certificate of Origin (DCO)
All commits must include a `Signed-off-by` line certifying that you have the right to submit the contribution under the [Developer Certificate of Origin 1.1](https://developercertificate.org/):

```bash
git commit -s -m "feat: add sample converter"
```

This adds:
```text
Signed-off-by: Your Name <your.email@example.com>
```

## Dependency License Policy
Because Convertkan is licensed under `AGPL-3.0-or-later` and may display ads (commercial use):
- **Allowed licenses:** MIT, BSD, Apache-2.0, ISC, Zlib, MPL-2.0, LGPL-2.1/3.0, GPL-2.0-or-later, GPL-3.0, AGPL-3.0.
- **Forbidden licenses:** `GPL-2.0-only` (incompatible with AGPL-3.0) and any non-commercial licenses (e.g., `CC-BY-NC`, non-commercial AI model weights).

Before adding any new package, WebAssembly binary, or AI model, verify its license and update `THIRD_PARTY_LICENSES.md` (and the automated license check once configured).

## File Headers
New source files should include:
```ts
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian
```
