// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { create } from 'zustand';
import { assessDeviceMemory, type DetectedFormat, type DeviceMemoryAssessment } from '@convertkan/core';
import { runLocal } from '@convertkan/converters/worker-host';

export interface QueuedFileItem {
  id: string;
  file: File;
  detected: DetectedFormat;
  memory: DeviceMemoryAssessment;
}

function createFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function prepareFiles(files: File[]): Promise<QueuedFileItem[]> {
  const formats = await runLocal((api) => api.detect(files));
  return files.map((file, index) => ({
    id: createFileId(),
    file,
    detected: formats[index]!,
    memory: assessDeviceMemory(file.size, 3),
  }));
}

interface WorkspaceStore {
  files: QueuedFileItem[];
  addFiles: (items: QueuedFileItem[]) => void;
  removeFile: (id: string) => void;
  clearFiles: () => void;
}

export const useWorkspaceStore = create<WorkspaceStore>((set) => ({
  files: [],
  addFiles: (items) =>
    set((state) => ({
      files: [...state.files, ...items],
    })),
  removeFile: (id) =>
    set((state) => ({
      files: state.files.filter((item) => item.id !== id),
    })),
  clearFiles: () => set({ files: [] }),
}));
