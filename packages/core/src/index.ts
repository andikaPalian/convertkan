// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export * from './types';
export { detectFormat, detectFormatFromBytes, MAGIC_READ_BYTES } from './detect';
export { ConverterRegistry } from './registry';
export {
  findConversionRoute,
  getReachableFormats,
  runConversionRoute,
  type ReachableFormat,
} from './router';
export { compressToTargetSize } from './target-size';
export { assessDeviceMemory } from './memory';
