// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

// Marker detection is a warning heuristic, not certificate verification.
function checkMarkers() {
  const decoder = new TextDecoder('latin1');
  let range = false;
  let marker = false;
  return (bytes: Uint8Array) => {
    const text = decoder.decode(bytes);
    range ||= text.includes('/ByteRange');
    marker ||= /\/(SubFilter|adbe\.pkcs7|ETSI\.CAdES)/.test(text);
    return range && marker;
  };
}

export function pdfHasDigitalSignature(bytes: Uint8Array): boolean {
  return checkMarkers()(bytes);
}

export async function scanPdfSignature(file: Blob): Promise<boolean> {
  const check = checkMarkers();
  const chunk = 512 * 1024;
  for (let start = 0; start < file.size; start += chunk) {
    // Overlap the longest marker so chunk boundaries cannot hide it.
    const bytes = await file.slice(Math.max(0, start - 16), start + chunk).arrayBuffer();
    if (check(new Uint8Array(bytes))) return true;
  }
  return false;
}
