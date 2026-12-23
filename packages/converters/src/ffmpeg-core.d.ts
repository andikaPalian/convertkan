// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

declare module '@ffmpeg/core' {
  export interface FFmpegCoreLogEvent {
    type: string;
    message: string;
  }

  export interface FFmpegCoreProgressEvent {
    progress: number;
    time: number;
  }

  export interface FFmpegCoreModule {
    FS: {
      writeFile(path: string, data: Uint8Array): void;
      readFile(path: string): Uint8Array;
      unlink(path: string): void;
    };
    exec(...args: string[]): number;
    setLogger(logger: (event: FFmpegCoreLogEvent) => void): void;
    setProgress(handler: (event: FFmpegCoreProgressEvent) => void): void;
    reset(): void;
  }

  export interface FFmpegCoreConfig {
    wasmBinary?: Uint8Array | ArrayBuffer;
    locateFile?: (path: string) => string;
  }

  export default function createFFmpegCore(
    config?: FFmpegCoreConfig,
  ): Promise<FFmpegCoreModule>;
}
