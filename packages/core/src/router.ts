// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import type { ConverterRegistry } from './registry';
import type {
  ConversionRoute,
  ConversionStep,
  ConverterQuality,
  FormatId,
} from './types';

const QUALITY_WEIGHT: Record<ConverterQuality, number> = {
  lossless: 1,
  high: 2,
  beta: 5,
  experimental: 10,
};

const QUALITY_RANK: Record<ConverterQuality, number> = {
  lossless: 0,
  high: 1,
  beta: 2,
  experimental: 3,
};

interface QueueNode {
  format: FormatId;
  weight: number;
  steps: ConversionStep[];
}

export function findConversionRoute(
  registry: ConverterRegistry,
  from: FormatId,
  to: FormatId,
): ConversionRoute | null {
  if (from === to) {
    return { steps: [], totalWeight: 0, worstQuality: 'lossless' };
  }

  const adj = new Map<FormatId, ConversionStep[]>();
  for (const reg of registry.getAll()) {
    for (const src of reg.from) {
      for (const dst of reg.to) {
        if (src === dst) continue;
        const list = adj.get(src) ?? [];
        list.push({
          converterId: reg.id,
          from: src,
          to: dst,
          quality: reg.quality,
          engine: reg.engine,
        });
        adj.set(src, list);
      }
    }
  }

  const bestWeight = new Map<FormatId, number>([[from, 0]]);
  const queue: QueueNode[] = [{ format: from, weight: 0, steps: [] }];

  while (queue.length > 0) {
    queue.sort((a, b) => a.weight - b.weight);
    const current = queue.shift()!;
    if (current.weight > (bestWeight.get(current.format) ?? Infinity)) {
      continue;
    }
    if (current.format === to) {
      let worstQuality: ConverterQuality = 'lossless';
      for (const step of current.steps) {
        if (QUALITY_RANK[step.quality] > QUALITY_RANK[worstQuality]) {
          worstQuality = step.quality;
        }
      }
      return {
        steps: current.steps,
        totalWeight: current.weight,
        worstQuality,
      };
    }

    const edges = adj.get(current.format) ?? [];
    for (const edge of edges) {
      const nextWeight = current.weight + QUALITY_WEIGHT[edge.quality];
      if (nextWeight < (bestWeight.get(edge.to) ?? Infinity)) {
        bestWeight.set(edge.to, nextWeight);
        queue.push({
          format: edge.to,
          weight: nextWeight,
          steps: [...current.steps, edge],
        });
      }
    }
  }

  return null;
}
