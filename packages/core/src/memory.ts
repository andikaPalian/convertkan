// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { DeviceMemoryAssessment } from './types';

const GIB = 1024 * 1024 * 1024;
const CONSERVATIVE_FALLBACK_GIB = 4;

interface NavigatorWithMemory {
  deviceMemory?: number;
}

export function assessDeviceMemory(
  fileBytes: number,
  multiplier = 3,
): DeviceMemoryAssessment {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as NavigatorWithMemory)
      : undefined;
  const hasReported = typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0;
  const deviceGiB = hasReported ? nav.deviceMemory! : CONSERVATIVE_FALLBACK_GIB;
  const deviceMemoryBytes = deviceGiB * GIB;
  const estimatedPeakBytes = Math.max(0, Math.round(fileBytes * multiplier));
  const ratio = estimatedPeakBytes / deviceMemoryBytes;

  let level: DeviceMemoryAssessment['level'] = 'safe';
  if (ratio >= 0.35) {
    level = 'high-risk';
  } else if (ratio >= 0.15) {
    level = 'warn';
  }

  return {
    level,
    estimatedPeakBytes,
    deviceMemoryBytes,
    assumedFallback: !hasReported,
  };
}
