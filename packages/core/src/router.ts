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

export interface ReachableFormat {
  to: FormatId;
  route: ConversionRoute;
}

export function getReachableFormats(
  registry: ConverterRegistry,
  from: FormatId,
): ReachableFormat[] {
  const targets = new Set<FormatId>();
  for (const reg of registry.getAll()) {
    for (const dst of reg.to) {
      if (dst !== from) targets.add(dst);
    }
  }

  const reachable: ReachableFormat[] = [];
  for (const to of targets) {
    const route = findConversionRoute(registry, from, to);
    if (route && route.steps.length > 0) {
      reachable.push({ to, route });
    }
  }

  reachable.sort((a, b) => {
    if (a.route.steps.length !== b.route.steps.length) {
      return a.route.steps.length - b.route.steps.length;
    }
    if (a.route.totalWeight !== b.route.totalWeight) {
      return a.route.totalWeight - b.route.totalWeight;
    }
    return a.to.localeCompare(b.to);
  });

  return reachable;
}

function replaceExtension(name: string, ext: string): string {
  const cleanExt = ext.replace(/^\./, '');
  const trimmed = name.trim() || 'file';
  const base = trimmed.replace(/\.[a-z0-9]{1,8}$/i, '') || trimmed;
  return `${base}.${cleanExt}`;
}

export async function runConversionRoute(
  registry: ConverterRegistry,
  files: File[],
  route: ConversionRoute,
  options: Record<string, unknown> = {},
  onProgress?: (progress: number) => void,
): Promise<Blob[]> {
  if (files.length === 0) {
    throw new Error('Select at least one file.');
  }
  if (route.steps.length === 0) {
    throw new Error('Conversion route has no steps.');
  }

  const signal = options.signal as AbortSignal | undefined;
  let currentFiles = files;
  let lastOutputs: Blob[] = [];

  for (let i = 0; i < route.steps.length; i += 1) {
    signal?.throwIfAborted();
    const step = route.steps[i]!;
    const converter = await registry.load(step.converterId);
    const stepOutputs = await converter.run(
      currentFiles,
      { ...options, outputFormat: step.to },
      (stepProgress) => {
        const total = Math.round(((i + stepProgress / 100) / route.steps.length) * 100);
        onProgress?.(Math.max(0, Math.min(100, total)));
      },
    );
    lastOutputs = stepOutputs;

    if (i < route.steps.length - 1) {
      currentFiles = stepOutputs.map((blob, index) => {
        const sourceName =
          blob instanceof File
            ? blob.name
            : currentFiles[Math.min(index, currentFiles.length - 1)]?.name ?? `file-${index + 1}`;
        return new File([blob], replaceExtension(sourceName, step.to), {
          type: blob.type || undefined,
        });
      });
    }
  }

  onProgress?.(100);
  return lastOutputs;
}
