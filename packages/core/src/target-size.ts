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

  if (!Number.isFinite(targetBytes) || targetBytes <= 0) {
    throw new Error('Target file size must be a positive number.');
  }
  const maxIter = Math.max(1, Math.floor(maxIterations));

  // Probe maxQuality first so already-small files finish in 1 encode instead of 7.
  const maxBlob = await encodeAtQuality(maxQuality);
  if (maxBlob.size <= targetBytes) {
    return {
      blob: maxBlob,
      quality: maxQuality,
      iterations: 1,
      metTarget: true,
    };
  }

  let low = minQuality;
  let high = maxQuality;
  let bestUnder: { blob: Blob; quality: number } | null = null;
  let smallestSeen: { blob: Blob; quality: number } = { blob: maxBlob, quality: maxQuality };
  let iterations = 1;

  for (let i = 1; i < maxIter; i += 1) {
    iterations += 1;
    const mid = (low + high) / 2;
    const blob = await encodeAtQuality(mid);

    if (blob.size < smallestSeen.blob.size) {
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
    blob: smallestSeen.blob,
    quality: smallestSeen.quality,
    iterations,
    metTarget: false,
  };
}
