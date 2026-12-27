// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { del, get, set } from 'idb-keyval';

export const HISTORY_STORAGE_KEY = 'convertkan:history:v1';
export const HISTORY_ENABLED_KEY = 'convertkan:history-enabled:v1';
export const MAX_HISTORY_ENTRIES = 30;

export interface HistoryEntry {
  id: string;
  timestamp: number;
  toolPath: string;
  toolLabel: string;
  fileCount: number;
  sampleFileName: string;
  inputFormat: string;
  outputFormat: string;
  totalInputBytes: number;
  totalOutputBytes: number;
  presetId?: string;
}

export interface RecordHistoryInput {
  toolPath: string;
  toolLabel: string;
  fileCount: number;
  sampleFileName: string;
  inputFormat: string;
  outputFormat: string;
  totalInputBytes: number;
  totalOutputBytes: number;
  presetId?: string;
}

export interface KeyValueStore {
  get: <T>(key: string) => Promise<T | undefined>;
  set: (key: string, value: unknown) => Promise<void>;
  del: (key: string) => Promise<void>;
}

const defaultStore: KeyValueStore = {
  get: (key) => get(key),
  set: (key, value) => set(key, value),
  del: (key) => del(key),
};

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? raw;
  const trimmed = base.trim() || 'file';
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
}

function sanitizeFormat(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9+_-]/g, '');
  return (clean || 'FILE').slice(0, 16);
}

function nonNegativeInt(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const SAFE_TOOL_PATH_RE = /^\/(en|id)(\/[a-z0-9-]+)*$/i;

function sanitizeToolPath(raw: string): string {
  const trimmed = raw.trim();
  if (!SAFE_TOOL_PATH_RE.test(trimmed)) return '/en';
  return trimmed.slice(0, 160);
}

export function sanitizeHistoryInput(input: RecordHistoryInput): HistoryEntry {
  const entry: HistoryEntry = {
    id: createId(),
    timestamp: Date.now(),
    toolPath: sanitizeToolPath(input.toolPath || '/en'),
    toolLabel: (input.toolLabel || 'Tool').trim().slice(0, 80),
    fileCount: Math.max(1, nonNegativeInt(input.fileCount)),
    sampleFileName: sanitizeFileName(input.sampleFileName),
    inputFormat: sanitizeFormat(input.inputFormat),
    outputFormat: sanitizeFormat(input.outputFormat),
    totalInputBytes: nonNegativeInt(input.totalInputBytes),
    totalOutputBytes: nonNegativeInt(input.totalOutputBytes),
  };
  if (input.presetId) {
    entry.presetId = input.presetId.trim().slice(0, 64);
  }
  return entry;
}

export async function isHistoryEnabled(store?: KeyValueStore): Promise<boolean> {
  if (!store && !hasIndexedDb()) return false;
  const kv = store ?? defaultStore;
  try {
    const val = await kv.get<boolean>(HISTORY_ENABLED_KEY);
    return val !== false;
  } catch {
    return false;
  }
}

export async function setHistoryEnabled(enabled: boolean, store?: KeyValueStore): Promise<void> {
  if (!store && !hasIndexedDb()) return;
  const kv = store ?? defaultStore;
  try {
    await kv.set(HISTORY_ENABLED_KEY, Boolean(enabled));
  } catch {
    // Ignore storage quota or blocked IndexedDB errors.
  }
}

export async function loadHistory(store?: KeyValueStore): Promise<HistoryEntry[]> {
  if (!store && !hasIndexedDb()) return [];
  const kv = store ?? defaultStore;
  try {
    const raw = await kv.get<unknown>(HISTORY_STORAGE_KEY);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (item): item is HistoryEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as HistoryEntry).id === 'string' &&
          typeof (item as HistoryEntry).sampleFileName === 'string' &&
          typeof (item as HistoryEntry).toolPath === 'string',
      )
      .map((item) => ({ ...item, toolPath: sanitizeToolPath(item.toolPath) }));
  } catch {
    return [];
  }
}

export async function recordHistory(
  input: RecordHistoryInput,
  store?: KeyValueStore,
): Promise<HistoryEntry | null> {
  if (!store && !hasIndexedDb()) return null;
  const enabled = await isHistoryEnabled(store);
  if (!enabled) return null;

  const kv = store ?? defaultStore;
  try {
    const current = await loadHistory(kv);
    const entry = sanitizeHistoryInput(input);
    const next = [entry, ...current].slice(0, MAX_HISTORY_ENTRIES);
    await kv.set(HISTORY_STORAGE_KEY, next);
    return entry;
  } catch {
    return null;
  }
}

export async function deleteHistoryEntry(
  id: string,
  store?: KeyValueStore,
): Promise<HistoryEntry[]> {
  if (!store && !hasIndexedDb()) return [];
  const kv = store ?? defaultStore;
  try {
    const current = await loadHistory(kv);
    const next = current.filter((item) => item.id !== id);
    await kv.set(HISTORY_STORAGE_KEY, next);
    return next;
  } catch {
    return [];
  }
}

export async function clearHistory(store?: KeyValueStore): Promise<HistoryEntry[]> {
  if (!store && !hasIndexedDb()) return [];
  const kv = store ?? defaultStore;
  try {
    await kv.del(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
  return [];
}
