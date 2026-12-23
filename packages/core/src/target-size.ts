// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { TargetSizeOptions, TargetSizeResult } from './types';

export async function compressToTargetSize(
  encodeAtQuality: (quality: number) => Promise<Blob>,
  options: TargetSizeOptions,
): Promise<TargetSizeResult> {
  const {
    targetBytes,
    minQuality = 0.05,
    maxQuality = 0.95,
    maxIterations = 7,
  } = options;

  let low = minQuality;
  let high = maxQuality;
  let bestUnder: { blob: Blob; quality: number } | null = null;
  let smallestSeen: { blob: Blob; quality: number } | null = null;
  let iterations = 0;

  for (let i = 0; i < maxIterations; i += 1) {
    iterations += 1;
    const mid = (low + high) / 2;
    const blob = await encodeAtQuality(mid);

    if (!smallestSeen || blob.size < smallestSeen.blob.size) {
      smallestSeen = { blob, quality: mid };
    }

    if (blob.size <= targetBytes) {
      if (!bestUnder || mid > bestUnder.quality) {
        bestUnder = { blob, quality: mid };
      }
      low = mid;
    } else {
      high = mid;
    }
  }

  if (bestUnder) {
    return {
      blob: bestUnder.blob,
      quality: bestUnder.quality,
      iterations,
      metTarget: true,
    };
  }

  return {
    blob: smallestSeen!.blob,
    quality: smallestSeen!.quality,
    iterations,
    metTarget: false,
  };
}
