// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { QpdfInstance } from '@neslinesli93/qpdf-wasm';

interface QpdfFSExtended {
  writeFile: (path: string, data: Uint8Array) => void;
  readFile: (path: string) => Uint8Array;
  unlink: (path: string) => void;
}

export interface QpdfLoadOptions {
  wasmUrl?: string;
}

let qpdfPromise: Promise<QpdfInstance> | null = null;

function normalizeAssetUrl(url: string): string {
  return typeof self !== 'undefined' && self.location
    ? new URL(url, self.location.href).href
    : url;
}

async function resolveQpdfWasmUrl(override?: string): Promise<string> {
  if (override) return override;
  const mod = await import('@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url');
  return normalizeAssetUrl(mod.default);
}

export async function loadQpdf(options?: QpdfLoadOptions): Promise<QpdfInstance> {
  if (qpdfPromise && !options?.wasmUrl) return qpdfPromise;
  const promise = (async () => {
    const createQpdfModule = (await import('@neslinesli93/qpdf-wasm')).default;
    const wasmUrl = await resolveQpdfWasmUrl(options?.wasmUrl);
    return createQpdfModule({ locateFile: () => wasmUrl });
  })();
  if (!options?.wasmUrl) {
    qpdfPromise = promise;
    promise.catch(() => {
      if (qpdfPromise === promise) qpdfPromise = null;
    });
  }
  return promise;
}

function toPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

function utf8ToHex(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

export async function protectPdf(
  file: Blob,
  options: { userPassword: string; ownerPassword?: string; wasmUrl?: string },
): Promise<Blob> {
  const userPassword = options.userPassword;
  if (!userPassword) {
    throw new Error('Password cannot be empty.');
  }
  const ownerPassword = options.ownerPassword || userPassword;
  const qpdf = await loadQpdf({ wasmUrl: options.wasmUrl });
  const fs = qpdf.FS as unknown as QpdfFSExtended;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = `/in-${stamp}.pdf`;
  const outputPath = `/out-${stamp}.pdf`;

  const inputBytes = new Uint8Array(await file.arrayBuffer());
  fs.writeFile(inputPath, inputBytes);

  try {
    let code: number;
    try {
      code = qpdf.callMain([
        '--password-mode=hex-bytes',
        '--encrypt',
        utf8ToHex(userPassword),
        utf8ToHex(ownerPassword),
        '256',
        '--',
        inputPath,
        outputPath,
      ]);
    } catch (err) {
      if (!options.wasmUrl) qpdfPromise = null;
      throw err;
    }
    if (code !== 0 && code !== 3) {
      throw new Error(`Failed to encrypt PDF (qpdf exit code ${code}).`);
    }
    return toPdfBlob(fs.readFile(outputPath));
  } finally {
    try {
      fs.unlink(inputPath);
    } catch {
      // Ignore missing temp input.
    }
    try {
      fs.unlink(outputPath);
    } catch {
      // Ignore missing temp output.
    }
  }
}

export async function unlockPdf(
  file: Blob,
  password: string,
  options?: QpdfLoadOptions,
): Promise<Blob> {
  const qpdf = await loadQpdf(options);
  const fs = qpdf.FS as unknown as QpdfFSExtended;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = `/in-${stamp}.pdf`;
  const outputPath = `/out-${stamp}.pdf`;

  const inputBytes = new Uint8Array(await file.arrayBuffer());
  fs.writeFile(inputPath, inputBytes);

  try {
    let code: number;
    try {
      code = qpdf.callMain([
        '--password-mode=hex-bytes',
        '--decrypt',
        `--password=${utf8ToHex(password)}`,
        inputPath,
        outputPath,
      ]);
    } catch (err) {
      if (!options?.wasmUrl) qpdfPromise = null;
      throw err;
    }
    if (code !== 0 && code !== 3) {
      throw new Error('Could not unlock PDF. Please verify the password and try again.');
    }
    return toPdfBlob(fs.readFile(outputPath));
  } finally {
    try {
      fs.unlink(inputPath);
    } catch {
      // Ignore missing temp input.
    }
    try {
      fs.unlink(outputPath);
    } catch {
      // Ignore missing temp output.
    }
  }
}
