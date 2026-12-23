// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { create } from 'zustand';
import type { DetectedFormat, DeviceMemoryAssessment } from '@convertkan/core';

export interface QueuedFileItem {
  id: string;
  file: File;
  detected: DetectedFormat;
  memory: DeviceMemoryAssessment;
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
