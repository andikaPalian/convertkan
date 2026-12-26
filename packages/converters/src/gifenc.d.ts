// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare module 'gifenc' {
  interface GifencApi {
    GIFEncoder(): {
      writeFrame(
        indices: Uint8Array,
        width: number,
        height: number,
        options: {
          palette: number[][];
          delay: number;
          repeat: number;
        },
      ): void;
      finish(): void;
      bytes(): Uint8Array;
    };
    quantize(pixels: Uint8ClampedArray, colors: number): number[][];
    applyPalette(pixels: Uint8ClampedArray, palette: number[][]): Uint8Array;
  }

  export const GIFEncoder: GifencApi['GIFEncoder'];
  export const quantize: GifencApi['quantize'];
  export const applyPalette: GifencApi['applyPalette'];
  const gifencDefault: GifencApi['GIFEncoder'] | GifencApi | undefined;
  export default gifencDefault;
}
