// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

import {
  ADTS,
  FLAC,
  MATROSKA,
  MP3,
  MP4,
  OGG,
  QTFF,
  WAVE,
  WEBM,
  AdtsOutputFormat,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Conversion,
  Input,
  MkvOutputFormat,
  MovOutputFormat,
  Mp3OutputFormat,
  Mp4OutputFormat,
  OggOutputFormat,
  Output,
  Quality,
  WavOutputFormat,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  getFirstEncodableVideoCodec,
  type InputVideoTrack,
  type Rotation,
} from 'mediabunny';
import { assessDeviceMemory, detectFormat } from '@convertkan/core';
import {
  MediaError,
  audioFormats,
  legacyVideoFormats,
  mediaInputs,
  mediaRange,
  planTargetBitrates,
  videoFormats,
  type MediaCapabilities,
  type MediaFormat,
  type MediaMetadata,
  type MediaOptions,
  type MediaResult,
  type VideoFormat,
} from './media';

// Restrict demuxers to standalone files. Playlists must never resolve external media.
const STANDALONE_FORMATS = [MP4, QTFF, WEBM, MATROSKA, MP3, ADTS, WAVE, OGG, FLAC];

const containers = {
  mp4: Mp4OutputFormat,
  webm: WebMOutputFormat,
  mov: MovOutputFormat,
  mkv: MkvOutputFormat,
  m4a: Mp4OutputFormat,
  aac: AdtsOutputFormat,
  wav: WavOutputFormat,
  ogg: OggOutputFormat,
  mp3: Mp3OutputFormat,
} as const;

type NativeOutputFormat = keyof typeof containers;

function isNativeOutputFormat(format: MediaFormat): format is NativeOutputFormat {
  return format in containers;
}

function isLegacyVideoFormat(format: string): boolean {
  return (legacyVideoFormats as readonly string[]).includes(format);
}

const emitProgress = (fraction: number) =>
  self.postMessage({ progress: Math.max(0, Math.min(99, Math.floor(99 * fraction))) });

function isVideoFormat(format: MediaFormat): format is VideoFormat {
  return (videoFormats as readonly string[]).includes(format);
}

function isAudioFormat(format: MediaFormat): boolean {
  return (audioFormats as readonly string[]).includes(format);
}

async function getCapabilities(): Promise<MediaCapabilities> {
  const webCodecsVideo = typeof VideoEncoder !== 'undefined';
  const webCodecsAudio = typeof AudioEncoder !== 'undefined';
  const imageDecoder = typeof ImageDecoder !== 'undefined';

  const [avc, vp9, vp8, av1, aac, opus] = await Promise.all([
    webCodecsVideo ? canEncodeVideo('avc').catch(() => false) : Promise.resolve(false),
    webCodecsVideo ? canEncodeVideo('vp9').catch(() => false) : Promise.resolve(false),
    webCodecsVideo ? canEncodeVideo('vp8').catch(() => false) : Promise.resolve(false),
    webCodecsVideo ? canEncodeVideo('av1').catch(() => false) : Promise.resolve(false),
    webCodecsAudio ? canEncodeAudio('aac').catch(() => false) : Promise.resolve(false),
    webCodecsAudio ? canEncodeAudio('opus').catch(() => false) : Promise.resolve(false),
  ]);

  const anyVideo = avc || vp9 || vp8 || av1;
  const webmVideo = vp9 || vp8 || av1;

  return {
    webCodecsVideo,
    webCodecsAudio,
    imageDecoder,
    formats: {
      mp4: anyVideo,
      mov: anyVideo,
      mkv: anyVideo,
      webm: webmVideo,
      gif: typeof VideoDecoder !== 'undefined',
      wav: true,
      ogg: opus,
      m4a: aac || opus,
      aac,
      mp3: false,
      flac: false,
    },
  };
}

async function inspect(file: File): Promise<MediaMetadata> {
  const detected = await detectFormat(file);
  if (detected.confidence !== 'magic' || !mediaInputs.includes(detected.id)) {
    throw new MediaError('FORMAT');
  }

  if (isLegacyVideoFormat(detected.id)) {
    return {
      format: detected.id,
      duration: 0,
      hasVideo: true,
      hasAudio: true,
      legacyFallback: true,
    };
  }

  if (detected.id === 'gif') {
    if (typeof ImageDecoder === 'undefined') {
      return { format: 'gif', duration: 0, hasVideo: true, hasAudio: false };
    }
    const decoder = new ImageDecoder({ type: 'image/gif', data: await file.arrayBuffer() });
    try {
      await decoder.tracks.ready;
      const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 0;
      let width: number | undefined;
      let height: number | undefined;
      if (frameCount > 0) {
        const { image } = await decoder.decode({ frameIndex: 0 });
        try {
          width = image.displayWidth;
          height = image.displayHeight;
        } finally {
          image.close();
        }
      }
      return {
        format: 'gif',
        duration: frameCount > 0 ? Math.max(0.1, frameCount * 0.1) : 0,
        hasVideo: true,
        hasAudio: false,
        width,
        height,
        frameCount,
      };
    } finally {
      decoder.close();
    }
  }

  const input = new Input({ source: new BlobSource(file), formats: STANDALONE_FORMATS });
  try {
    const [video, audio] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    const track = video ?? audio;
    const duration = track
      ? Math.max(0, (await track.computeDuration()) - (await track.getFirstTimestamp()))
      : 0;
    return {
      format: detected.id,
      duration,
      hasVideo: Boolean(video),
      hasAudio: Boolean(audio),
      width: video ? await video.getDisplayWidth() : undefined,
      height: video ? await video.getDisplayHeight() : undefined,
      rotation: video ? await video.getRotation() : undefined,
      videoCodec: video ? await video.getCodec() : null,
      audioCodec: audio ? await audio.getCodec() : null,
    };
  } finally {
    input.dispose();
  }
}

async function toGif(
  track: InputVideoTrack,
  start: number,
  end: number,
  rotate: Rotation,
  originalBytes: number,
  options: MediaOptions,
): Promise<MediaResult> {
  const gifencMod = await import('gifenc');
  const gifencDefault = gifencMod.default;
  const gifenc =
    typeof gifencMod.GIFEncoder === 'function'
      ? gifencMod
      : gifencDefault && typeof gifencDefault === 'object' && 'GIFEncoder' in gifencDefault
        ? gifencDefault
        : gifencMod;
  const { GIFEncoder, quantize, applyPalette } = gifenc;
  const fps = Math.min(20, Math.max(1, Math.round(options.gifFps ?? 10)));
  const maxWidth = Math.min(960, Math.max(120, Math.round(options.gifMaxWidth ?? 480)));
  const totalRotation = (((await track.getRotation()) + rotate) % 360) as Rotation;
  const rawW = await track.getDisplayWidth();
  const rawH = await track.getDisplayHeight();
  const rotW = rotate % 180 ? rawH : rawW;
  const rotH = rotate % 180 ? rawW : rawH;
  const scale = Math.min(1, maxWidth / Math.max(1, rotW));
  const width = Math.max(1, Math.round(rotW * scale));
  const height = Math.max(1, Math.round(rotH * scale));
  const count = Math.max(1, Math.ceil((end - start) * fps));

  if (count > 600 || assessDeviceMemory(width * height * count, 2).level === 'high-risk') {
    throw new MediaError('MEMORY');
  }

  const gif = GIFEncoder();
  const sink = new CanvasSink(track, { width, height, rotation: totalRotation, fit: 'contain', poolSize: 1 });
  function* timestamps() {
    for (let index = 0; index < count; index += 1) {
      yield start + index / fps;
    }
  }

  let frames = 0;
  const delay = Math.round(1000 / fps);
  for await (const frame of sink.canvasesAtTimestamps(timestamps())) {
    if (!frame) continue;
    const ctx = frame.canvas.getContext('2d', { willReadFrequently: true }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) throw new MediaError('UNSUPPORTED_CODEC');
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const palette = quantize(pixels, 256);
    gif.writeFrame(applyPalette(pixels, palette), width, height, { palette, delay, repeat: 0 });
    frames += 1;
    emitProgress(frames / count);
  }

  if (!frames) throw new MediaError('RANGE');
  gif.finish();
  const blob = new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' });
  return {
    blob,
    originalBytes,
    outputBytes: blob.size,
    durationSeconds: end - start,
    engine: 'webcodecs',
  };
}

async function fromGif(file: File, options: MediaOptions): Promise<MediaResult> {
  const { outputFormat: format, rotation = 0 } = options;
  if (!isVideoFormat(format)) throw new MediaError('FORMAT');
  if (typeof ImageDecoder === 'undefined') throw new MediaError('GIF_DECODE_UNSUPPORTED');

  const decoder = new ImageDecoder({ type: 'image/gif', data: await file.arrayBuffer() });
  try {
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount;
    if (!count) throw new MediaError('FORMAT');

    const target = new BufferTarget();
    const outputFormat = new containers[format]();
    const output = new Output({ format: outputFormat, target });
    const quality = options.bitrate
      ? new Quality({ bitrate: options.bitrate })
      : new Quality(options.quality ?? 'medium');

    let source: CanvasSource | undefined;
    let context: OffscreenCanvasRenderingContext2D | null = null;
    let drawW = 0;
    let drawH = 0;
    let time = 0;

    for (let index = 0; index < count; index += 1) {
      const { image } = await decoder.decode({ frameIndex: index });
      try {
        if (!source) {
          const rotW = rotation % 180 ? image.displayHeight : image.displayWidth;
          const rotH = rotation % 180 ? image.displayWidth : image.displayHeight;
          const scale = options.maxHeight && options.maxHeight < rotH ? options.maxHeight / rotH : 1;
          const scaledW = Math.max(2, Math.round(rotW * scale));
          const scaledH = Math.max(2, Math.round(rotH * scale));
          const outW = scaledW + (scaledW % 2);
          const outH = scaledH + (scaledH % 2);
          drawW = rotation % 180 ? outH : outW;
          drawH = rotation % 180 ? outW : outH;

          if (assessDeviceMemory(outW * outH, 24).level === 'high-risk') {
            throw new MediaError('MEMORY');
          }

          const codec = await getFirstEncodableVideoCodec(outputFormat.getSupportedVideoCodecs(), {
            width: outW,
            height: outH,
            quality,
          });
          if (!codec) throw new MediaError('UNSUPPORTED_CODEC');

          const canvas = new OffscreenCanvas(outW, outH);
          context = canvas.getContext('2d');
          if (!context) throw new MediaError('UNSUPPORTED_CODEC');

          source = new CanvasSource(canvas, { codec, quality });
          output.addVideoTrack(source);
          await output.start();
        }
        if (!context) throw new MediaError('UNSUPPORTED_CODEC');
        const { width: cw, height: ch } = context.canvas;
        context.save();
        context.clearRect(0, 0, cw, ch);
        if (rotation !== 0) {
          context.translate(cw / 2, ch / 2);
          context.rotate((rotation * Math.PI) / 180);
          context.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
          context.drawImage(image, 0, 0, cw, ch);
        }
        context.restore();

        const duration = (image.duration && image.duration > 0 ? image.duration : 100_000) / 1e6;
        await source.add(time, duration);
        time += duration;
        emitProgress((index + 1) / count);
      } finally {
        image.close();
      }
    }

    source?.close();
    await output.finalize();
    if (!target.buffer?.byteLength) throw new MediaError('UNSUPPORTED_CODEC');
    const blob = new Blob([target.buffer], { type: await output.getMimeType() });
    return {
      blob,
      originalBytes: file.size,
      outputBytes: blob.size,
      durationSeconds: time,
      engine: 'webcodecs',
    };
  } finally {
    decoder.close();
  }
}

async function processMedia(file: File, options: MediaOptions): Promise<MediaResult> {
  const { outputFormat: format, rotation = 0 } = options;
  if (assessDeviceMemory(file.size, 3).level === 'high-risk') {
    throw new MediaError('MEMORY');
  }
  const detected = await detectFormat(file);
  if (detected.confidence !== 'magic' || !mediaInputs.includes(detected.id)) {
    throw new MediaError('FORMAT');
  }
  if (detected.id === 'gif') {
    return fromGif(file, options);
  }
  if (isLegacyVideoFormat(detected.id)) {
    throw new MediaError('UNSUPPORTED_CODEC');
  }
  if (format !== 'gif' && !isNativeOutputFormat(format)) {
    throw new MediaError('UNSUPPORTED_CODEC');
  }

  const input = new Input({ source: new BlobSource(file), formats: STANDALONE_FORMATS });
  try {
    const [video, audio] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    const audioOnly = isAudioFormat(format);
    if (audioOnly && !audio) throw new MediaError('NO_AUDIO');
    if (!audioOnly && !video) throw new MediaError('NO_VIDEO');

    const track = (audioOnly ? audio : video)!;
    const offset = await track.getFirstTimestamp();
    const duration = (await track.computeDuration()) - offset;
    const range = mediaRange(duration, options);
    const seconds = range.end - range.start;
    const hasTrim =
      (options.start !== undefined && options.start > 0.001) ||
      (options.end !== undefined && options.end < duration - 0.01);
    const trim = { start: range.start + offset, end: range.end + offset };

    if (format === 'gif') {
      return await toGif(video!, trim.start, trim.end, rotation, file.size, options);
    }

    const displayW = video ? await video.getDisplayWidth() : 0;
    const displayH = video ? await video.getDisplayHeight() : 0;
    if (video && !audioOnly && assessDeviceMemory(displayW * displayH, 24).level === 'high-risk') {
      throw new MediaError('MEMORY');
    }

    const postRotateHeight = rotation % 180 ? displayW : displayH;
    const height =
      options.maxHeight && options.maxHeight < postRotateHeight ? options.maxHeight : undefined;
    const useAudio = Boolean(audio) && (audioOnly || !options.mute);
    const targetBytes = audioOnly ? undefined : options.targetBytes;

    let bitrate: number | undefined;
    let audioBitrate: number | undefined;
    if (targetBytes) {
      const plan = planTargetBitrates(targetBytes, seconds, useAudio);
      bitrate = plan.videoBitrate;
      audioBitrate = plan.audioBitrate;
    } else {
      bitrate = options.bitrate;
      audioBitrate = options.audioBitrate;
    }

    const attempts = targetBytes ? 3 : 1;
    let best: Blob | undefined;
    const outputContainer = containers[format as NativeOutputFormat];

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const target = new BufferTarget();
      const output = new Output({ format: new outputContainer(), target });
      const videoQuality = bitrate
        ? new Quality({ bitrate })
        : options.quality
          ? new Quality(options.quality)
          : undefined;
      const conversion = await Conversion.init({
        input,
        output,
        tracks: 'primary',
        showWarnings: false,
        tags: {},
        trim: hasTrim ? trim : undefined,
        video: audioOnly
          ? { discard: true }
          : {
              rotate: rotation,
              allowTransformationMetadata: rotation === 0,
              height,
              quality: videoQuality,
              forceTranscode: Boolean(bitrate || options.quality),
            },
        audio: useAudio
          ? {
              codec: format === 'wav' ? 'pcm-s16' : undefined,
              quality:
                format === 'wav'
                  ? undefined
                  : audioBitrate
                    ? new Quality({ bitrate: audioBitrate })
                    : undefined,
            }
          : { discard: true },
      });

      if (
        !conversion.isValid ||
        (!audioOnly && !conversion.utilizedTracks.includes(video!)) ||
        (useAudio && !conversion.utilizedTracks.includes(audio!))
      ) {
        throw new MediaError(format === 'mp3' ? 'UNSUPPORTED_MP3' : 'UNSUPPORTED_CODEC');
      }

      conversion.onProgress = (value) => emitProgress((attempt + value) / attempts);
      await conversion.execute();
      if (!target.buffer?.byteLength) {
        throw new MediaError(format === 'mp3' ? 'UNSUPPORTED_MP3' : 'UNSUPPORTED_CODEC');
      }

      const type =
        format === 'm4a' ? 'audio/mp4' : format === 'ogg' ? 'audio/ogg' : await output.getMimeType();
      const blob = new Blob([target.buffer], { type });
      if (!best || blob.size < best.size) best = blob;
      if (!targetBytes || blob.size <= targetBytes || !bitrate || bitrate <= 64_000) break;
      bitrate = Math.max(64_000, Math.floor(((bitrate * targetBytes) / blob.size) * 0.9));
    }

    return {
      blob: best!,
      originalBytes: file.size,
      outputBytes: best!.size,
      metTarget: targetBytes ? best!.size <= targetBytes : undefined,
      durationSeconds: seconds,
      engine: 'webcodecs',
    };
  } finally {
    input.dispose();
  }
}

type WorkerRequest =
  | { type: 'capabilities' }
  | { type: 'inspect'; file: File }
  | { type: 'convert'; file: File; options: MediaOptions };

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'capabilities') {
      self.postMessage({ result: await getCapabilities() });
    } else if (data.type === 'inspect') {
      self.postMessage({ result: await inspect(data.file) });
    } else {
      self.postMessage({ result: await processMedia(data.file, data.options) });
    }
  } catch (error) {
    if (error instanceof MediaError) {
      self.postMessage({ errorCode: error.code, detail: error.message });
    } else {
      self.postMessage({
        errorCode: 'UNSUPPORTED_CODEC',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
};
