// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { scanPdfSignature } from '@convertkan/converters/pdf-signature';

self.onmessage = async ({ data }: MessageEvent<File[]>) => {
  try {
    for (const file of data) {
      if (await scanPdfSignature(file)) {
        self.postMessage(true);
        return;
      }
    }
    self.postMessage(false);
  } catch {
    self.postMessage(null);
  }
};
