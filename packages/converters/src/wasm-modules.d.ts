// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare module '*.wasm?url' {
  const url: string;
  export default url;
}

declare module '@jspawn/ghostscript-wasm' {
  const createGhostscriptModule: (
    config?: Record<string, unknown>,
  ) => Promise<{
    FS: {
      writeFile: (path: string, data: Uint8Array) => void;
      readFile: (path: string) => Uint8Array;
      unlink: (path: string) => void;
    };
    callMain: (args: string[]) => number;
  }>;
  export default createGhostscriptModule;
}
