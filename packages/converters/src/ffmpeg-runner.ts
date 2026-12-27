// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import { MediaError, audioFormats, planTargetBitrates, type MediaOptions, type MediaResult } from './media';
import { buildFfmpegArgs, outputMimeForFormat, parseFfmpegDuration } from './media-ffmpeg';

export async function runFfmpegDirect(
  inputBytes: Uint8Array,
  inputExt: string,
  options: MediaOptions,
  wasmBinary: Uint8Array,
  onProgress?: (progress: number) => void,
): Promise<MediaResult> {
  const { default: createFFmpegCore } = await import('@ffmpeg/core');
  const mime = outputMimeForFormat(options.outputFormat);
  if (!mime) {
    throw new MediaError('FORMAT', `Unsupported media output format: ${String(options.outputFormat)}`);
  }
  const safeInExt = inputExt.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const inputPath = `in.${safeInExt}`;
  const outputPath = `out.${options.outputFormat}`;
  const isAudioOutput = (audioFormats as readonly string[]).includes(options.outputFormat);
  const core = await createFFmpegCore({ wasmBinary });

  let logBuffer = '';
  let detectedDuration = 0;
  let detectedHasAudio = false;
  core.setLogger(({ message }) => {
    const dur = parseFfmpegDuration(message);
    if (dur !== null && detectedDuration === 0) {
      detectedDuration = dur;
    }
    if (/Stream #\d+:\d+[^:]*:\s*Audio:/i.test(message)) {
      detectedHasAudio = true;
    }
    logBuffer += `${message}\n`;
    if (logBuffer.length > 16_384) {
      logBuffer = logBuffer.slice(-8_192);
    }
  });
  core.setProgress(({ progress }) => {
    if (Number.isFinite(progress)) {
      onProgress?.(Math.max(0, Math.min(99, Math.floor(progress * 99))));
    }
  });

  core.FS.writeFile(inputPath, inputBytes);
  try {
    // Probe duration when trimming or calculating target-size bitrates.
    let probedDuration = 0;
    if (options.targetBytes || options.start !== undefined || options.end !== undefined) {
      core.reset();
      detectedDuration = 0;
      detectedHasAudio = false;
      core.exec('-protocol_whitelist', 'file', '-i', inputPath);
      probedDuration = detectedDuration || parseFfmpegDuration(logBuffer) || 0;
    }

    const start = options.start ?? 0;
    const end = options.end ?? (probedDuration > 0 ? probedDuration : undefined);
    if (options.start !== undefined && options.start < 0) throw new MediaError('RANGE');
    if (end !== undefined && end <= start) throw new MediaError('RANGE');
    const clipDuration =
      end !== undefined ? end - start : probedDuration > 0 ? Math.max(0, probedDuration - start) : 0;

    let targetVideoBitrate: number | undefined;
    let targetAudioBitrate: number | undefined;
    const targetBytes =
      !isAudioOutput && options.outputFormat !== 'gif' ? options.targetBytes : undefined;

    if (targetBytes) {
      if (clipDuration <= 0) throw new MediaError('RANGE');
      const hasAudio =
        !options.mute && (detectedHasAudio || /Stream #\d+:\d+[^:]*:\s*Audio:/i.test(logBuffer));
      const plan = planTargetBitrates(targetBytes, clipDuration, hasAudio);
      targetVideoBitrate = plan.videoBitrate;
      targetAudioBitrate = plan.audioBitrate;
    }

    const attempts = targetBytes ? 2 : 1;
    let bestBlob: Blob | undefined;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      core.reset();
      logBuffer = '';
      const args = buildFfmpegArgs(inputPath, outputPath, {
        ...options,
        start: options.start,
        end: options.end,
        durationSeconds: clipDuration,
        targetVideoBitrate,
        targetAudioBitrate,
      });
      const exitCode = core.exec(...args);
      if (exitCode !== 0) {
        if (/no such stream|matches no streams|does not contain any stream/i.test(logBuffer)) {
          throw new MediaError(isAudioOutput ? 'NO_AUDIO' : 'NO_VIDEO');
        }
        throw new MediaError('UNSUPPORTED_CODEC', logBuffer.trim().slice(-400));
      }

      const raw = core.FS.readFile(outputPath);
      const copy = new Uint8Array(raw.byteLength);
      copy.set(raw);
      const blob = new Blob([copy.buffer], { type: mime });
      if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;

      if (
        !targetBytes ||
        blob.size <= targetBytes ||
        !targetVideoBitrate ||
        targetVideoBitrate <= 64_000
      ) {
        break;
      }
      targetVideoBitrate = Math.max(
        64_000,
        Math.floor(((targetVideoBitrate * targetBytes) / blob.size) * 0.9),
      );
      try {
        core.FS.unlink(outputPath);
      } catch {
        // Ignore cleanup failures between passes.
      }
    }

    return {
      blob: bestBlob!,
      originalBytes: inputBytes.byteLength,
      outputBytes: bestBlob!.size,
      metTarget: targetBytes ? bestBlob!.size <= targetBytes : undefined,
      durationSeconds: clipDuration,
      engine: 'ffmpeg',
    };
  } finally {
    try {
      core.FS.unlink(inputPath);
    } catch {
      // Ignore cleanup failures.
    }
    try {
      core.FS.unlink(outputPath);
    } catch {
      // Ignore cleanup failures.
    }
  }
}
