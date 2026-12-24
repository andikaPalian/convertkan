// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

export type FormatId =
  | 'pdf'
  | 'jpg'
  | 'png'
  | 'webp'
  | 'avif'
  | 'heic'
  | 'gif'
  | 'bmp'
  | 'ico'
  | 'tiff'
  | 'svg'
  | 'mp4'
  | 'webm'
  | 'mov'
  | 'mkv'
  | 'avi'
  | 'wmv'
  | 'flv'
  | '3gp'
  | 'aac'
  | 'm4a'
  | 'mp3'
  | 'wav'
  | 'ogg'
  | 'flac'
  | 'docx'
  | 'xlsx'
  | 'ods'
  | 'pptx'
  | 'epub'
  | 'zip'
  | 'rar'
  | '7z'
  | 'gz'
  | 'json'
  | 'yaml'
  | 'xml'
  | 'html'
  | 'csv'
  | 'srt'
  | 'vtt'
  | 'md'
  | 'txt'
  | 'unknown';

export interface DetectedFormat {
  id: FormatId;
  mime: string;
  extension: string;
  confidence: 'magic' | 'text' | 'extension' | 'unknown';
}

export type ConverterQuality = 'lossless' | 'high' | 'beta' | 'experimental';
export type ConverterEngine = 'local' | 'server';

export interface Converter {
  id: string;
  from: FormatId[];
  to: FormatId[];
  engine: ConverterEngine;
  quality: ConverterQuality;
  wasmBytesHint?: number;
  maxBytesHint?: number;
  load(): Promise<void>;
  run(
    files: File[],
    options: Record<string, unknown>,
    onProgress: (progress: number) => void,
  ): Promise<Blob[]>;
}

export interface ConverterRegistration {
  id: string;
  from: FormatId[];
  to: FormatId[];
  engine: ConverterEngine;
  quality: ConverterQuality;
  wasmBytesHint?: number;
  maxBytesHint?: number;
  phase?: number;
  factory: () => Promise<Converter>;
}

export interface ConversionStep {
  converterId: string;
  from: FormatId;
  to: FormatId;
  quality: ConverterQuality;
  engine: ConverterEngine;
}

export interface ConversionRoute {
  steps: ConversionStep[];
  totalWeight: number;
  worstQuality: ConverterQuality;
}

export type JobStatus =
  | 'idle'
  | 'loading-wasm'
  | 'processing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface TargetSizeOptions {
  targetBytes: number;
  minQuality?: number;
  maxQuality?: number;
  maxIterations?: number;
}

export interface TargetSizeResult {
  blob: Blob;
  quality: number;
  iterations: number;
  metTarget: boolean;
}

export interface DeviceMemoryAssessment {
  level: 'safe' | 'warn' | 'high-risk';
  estimatedPeakBytes: number;
  deviceMemoryBytes: number;
  assumedFallback: boolean;
}
