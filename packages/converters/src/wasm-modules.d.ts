// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare module '*.wasm?url' {
  const url: string;
  export default url;
}

declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  export interface LibHeifImage {
    get_width: () => number;
    get_height: () => number;
    display: (
      imageData: { data: Uint8ClampedArray; width: number; height: number },
      callback: (displayData: { data: Uint8ClampedArray } | null) => void,
    ) => void;
    free: () => void;
  }

  export interface LibHeifDecoder {
    decode: (data: Uint8Array) => LibHeifImage[];
    free?: () => void;
  }

  export interface LibHeifModule {
    HeifDecoder: new () => LibHeifDecoder;
  }

  const createLibHeif: (config?: Record<string, unknown>) => LibHeifModule | Promise<LibHeifModule>;
  export default createLibHeif;
}

declare module '@jspawn/ghostscript-wasm/gs.js' {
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
