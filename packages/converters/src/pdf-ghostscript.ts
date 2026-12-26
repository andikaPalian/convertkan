// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export type GhostscriptPreset = 'prepress' | 'printer' | 'ebook' | 'screen';

interface GhostscriptModuleInstance {
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
    unlink: (path: string) => void;
  };
  callMain: (args: string[]) => number;
}

export interface GhostscriptCompressOptions {
  preset?: GhostscriptPreset;
  targetBytes?: number;
  wasmUrl?: string;
  wasmBinary?: ArrayBuffer | Uint8Array;
}

function normalizeAssetUrl(url: string): string {
  return typeof self !== 'undefined' && self.location
    ? new URL(url, self.location.href).href
    : url;
}

async function resolveGhostscriptWasmUrl(override?: string): Promise<string> {
  if (override) return override;
  const mod = await import('@jspawn/ghostscript-wasm/gs.wasm?url');
  return normalizeAssetUrl(mod.default);
}

async function createGhostscriptInstance(
  options?: Pick<GhostscriptCompressOptions, 'wasmUrl' | 'wasmBinary'>,
): Promise<GhostscriptModuleInstance> {
  const mod = await import('@jspawn/ghostscript-wasm/gs.js');
  const createGsModule = (
    typeof mod.default === 'function' ? mod.default : (mod as unknown)
  ) as (config: Record<string, unknown>) => Promise<GhostscriptModuleInstance>;

  if (options?.wasmBinary) {
    const binary = options.wasmBinary;
    return createGsModule({
      instantiateWasm: (
        imports: WebAssembly.Imports,
        receiveInstance: (instance: WebAssembly.Instance) => void,
      ) => {
        const buffer =
          binary instanceof Uint8Array
            ? binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength)
            : binary;
        void WebAssembly.instantiate(buffer, imports).then((result) => {
          const instance = (
            'instance' in result ? result.instance : result
          ) as WebAssembly.Instance;
          receiveInstance(instance);
        });
        return {};
      },
    });
  }

  const wasmUrl = await resolveGhostscriptWasmUrl(options?.wasmUrl);
  return createGsModule({ locateFile: () => wasmUrl });
}

function toPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

async function runSingleGsPass(
  inputBytes: Uint8Array,
  preset: GhostscriptPreset,
  options?: Pick<GhostscriptCompressOptions, 'wasmUrl' | 'wasmBinary'>,
): Promise<Blob> {
  const gs = await createGhostscriptInstance(options);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inputName = `in-${stamp}.pdf`;
  const outputName = `out-${stamp}.pdf`;

  gs.FS.writeFile(inputName, inputBytes);
  try {
    const rc = gs.callMain([
      '-dSAFER',
      '-dNOPLATFONTS',
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      `-dPDFSETTINGS=/${preset}`,
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${outputName}`,
      inputName,
    ]);
    if (rc !== 0) {
      throw new Error(`Ghostscript compression failed (exit code ${rc}).`);
    }
    return toPdfBlob(gs.FS.readFile(outputName));
  } finally {
    try {
      gs.FS.unlink(inputName);
    } catch {
      // Ignore cleanup errors.
    }
    try {
      gs.FS.unlink(outputName);
    } catch {
      // Ignore cleanup errors.
    }
  }
}

export async function compressPdfWithGhostscript(
  file: Blob,
  options: GhostscriptCompressOptions = {},
  onProgress?: (progress: number) => void,
): Promise<{ blob: Blob; metTarget: boolean; presetUsed: GhostscriptPreset }> {
  const inputBytes = new Uint8Array(await file.arrayBuffer());
  const presetsToTry: GhostscriptPreset[] = options.targetBytes
    ? ['printer', 'ebook', 'screen']
    : [options.preset ?? 'ebook'];

  let best: { blob: Blob; presetUsed: GhostscriptPreset } | null = null;

  for (let i = 0; i < presetsToTry.length; i += 1) {
    const preset = presetsToTry[i]!;
    onProgress?.(Math.round(((i + 0.5) / presetsToTry.length) * 100));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const blob = await runSingleGsPass(inputBytes, preset, options);

    if (!best || blob.size < best.blob.size) {
      best = { blob, presetUsed: preset };
    }
    if (options.targetBytes && blob.size <= options.targetBytes) {
      onProgress?.(100);
      return { blob, metTarget: true, presetUsed: preset };
    }
  }

  onProgress?.(100);
  const originalBlob = toPdfBlob(inputBytes);
  const finalBlob = best && best.blob.size < originalBlob.size ? best.blob : originalBlob;
  return {
    blob: finalBlob,
    metTarget: !options.targetBytes || finalBlob.size <= options.targetBytes,
    presetUsed: best?.presetUsed ?? 'ebook',
  };
}
