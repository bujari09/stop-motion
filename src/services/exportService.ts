import JSZip from 'jszip';
import { fetchFile } from '@ffmpeg/util';
import type {
  AssetId,
  AudioTrack,
  ExportProgress,
  ExportQuality,
  ExportSettings,
  Project,
} from '@/types';
import { RESOLUTION_PRESETS } from '@/utils/constants';
import { sanitizeFilename } from '@/utils/format';
import { clamp } from '@/utils/math';
import { assetStore } from './assetStore';
import { videoSource } from './videoSource';
import { cleanupFiles, getFFmpeg } from './ffmpeg';
import { renderScene } from './renderer';
import { buildScene, timeToFrame } from './scene';
import { getTotalDuration } from '@/store/projectStore';

/**
 * Export pipeline.
 *
 * Video and GIF exports *sample* the timeline at the target frame rate rather
 * than emitting one image per source frame. That is what makes in-frame motion
 * (Ken Burns, shake, cross-fades, typewriter text) actually animate in the
 * output — and it keeps audio in sync, because sample N is always at N/fps
 * seconds.
 *
 * Frame-pack exports do the opposite and emit exactly one image per timeline
 * frame, which is what you want when round-tripping into another tool.
 */

export interface ExportRequest {
  project: Project;
  settings: ExportSettings;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
}

const CRF_BY_QUALITY: Record<ExportQuality, number> = {
  low: 30,
  medium: 26,
  high: 21,
  max: 17,
};

const JPEG_QUALITY: Record<ExportQuality, number> = {
  low: 0.72,
  medium: 0.84,
  high: 0.92,
  max: 0.97,
};

/** GIFs balloon fast; nothing good comes of a 4K one. */
const MAX_GIF_WIDTH = 1280;

/* -------------------------------------------------------------------------- */
/* Sizing + estimation                                                        */
/* -------------------------------------------------------------------------- */

function evenize(value: number): number {
  const rounded = Math.round(value);
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/** Target canvas size, preserving the project's aspect ratio. */
export function resolveExportSize(
  project: Project,
  settings: ExportSettings,
): { width: number; height: number } {
  const { width: projectWidth, height: projectHeight } = project.settings;

  if (settings.resolution === 'source') {
    return { width: evenize(projectWidth), height: evenize(projectHeight) };
  }

  const [presetWidth, presetHeight] = RESOLUTION_PRESETS[settings.resolution];
  const ratio = projectWidth / projectHeight;
  // Fit the project's aspect ratio inside the preset box.
  const width = ratio >= presetWidth / presetHeight ? presetWidth : presetHeight * ratio;
  const height = ratio >= presetWidth / presetHeight ? presetWidth / ratio : presetHeight;

  let finalWidth = evenize(width);
  let finalHeight = evenize(height);

  if (settings.format === 'gif' && finalWidth > MAX_GIF_WIDTH) {
    const scale = MAX_GIF_WIDTH / finalWidth;
    finalWidth = evenize(MAX_GIF_WIDTH);
    finalHeight = evenize(finalHeight * scale);
  }

  return { width: finalWidth, height: finalHeight };
}

export interface ExportEstimate {
  durationMs: number;
  sampleCount: number;
  width: number;
  height: number;
}

export function estimateExport(project: Project, settings: ExportSettings): ExportEstimate {
  const durationMs = getTotalDuration(project.frames);
  const { width, height } = resolveExportSize(project, settings);
  const sampleCount =
    settings.format === 'zip'
      ? project.frames.filter((frame) => !frame.hidden).length
      : Math.max(1, Math.round((durationMs / 1000) * settings.fps));

  return { durationMs, sampleCount, width, height };
}

/* -------------------------------------------------------------------------- */
/* Bitmap cache                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Tiny LRU over full-resolution decodes. Consecutive samples reuse the same
 * source image, so a handful of slots removes almost all repeat decoding while
 * keeping peak memory to a few frames.
 */
class ExportBitmapCache {
  private entries = new Map<AssetId, ImageBitmap>();
  private readonly limit: number;

  constructor(limit = 4) {
    this.limit = limit;
  }

  async load(assetId: AssetId | null): Promise<ImageBitmap | null> {
    if (!assetId) return null;

    const existing = this.entries.get(assetId);
    if (existing) {
      // Refresh recency.
      this.entries.delete(assetId);
      this.entries.set(assetId, existing);
      return existing;
    }

    const bitmap = await assetStore.getFullBitmap(assetId);
    if (!bitmap) return null;

    this.entries.set(assetId, bitmap);
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value as AssetId | undefined;
      if (oldest === undefined) break;
      this.entries.get(oldest)?.close();
      this.entries.delete(oldest);
    }
    return bitmap;
  }

  peek(assetId: AssetId | null): ImageBitmap | null {
    return assetId ? (this.entries.get(assetId) ?? null) : null;
  }

  dispose(): void {
    for (const bitmap of this.entries.values()) bitmap.close();
    this.entries.clear();
  }
}

/* -------------------------------------------------------------------------- */
/* Rendering                                                                  */
/* -------------------------------------------------------------------------- */

interface Sample {
  frameIndex: number;
  elapsedMs: number;
}

function buildSamples(project: Project, settings: ExportSettings): Sample[] {
  const frames = project.frames.filter((frame) => !frame.hidden);
  if (frames.length === 0) return [];

  if (settings.format === 'zip') {
    // One image per timeline frame, held at its midpoint so effects render at a
    // representative moment rather than at t=0.
    return project.frames
      .map((frame, index) => ({ frame, index }))
      .filter(({ frame }) => !frame.hidden)
      .map(({ frame, index }) => ({ frameIndex: index, elapsedMs: frame.durationMs / 2 }));
  }

  const totalMs = getTotalDuration(project.frames);
  const step = 1000 / settings.fps;
  const count = Math.max(1, Math.round(totalMs / step));

  return Array.from({ length: count }, (_, i) => {
    const time = Math.min(totalMs - 0.001, i * step);
    const { index, elapsedMs } = timeToFrame(project.frames, time);
    return { frameIndex: index, elapsedMs };
  });
}

function createRenderCanvas(width: number, height: number) {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false });
    return { canvas, ctx: ctx as OffscreenCanvasRenderingContext2D | null };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d', { alpha: false }) };
}

async function canvasToBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed'))),
      type,
      quality,
    );
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
}

/**
 * Renders every sample of the timeline, handing each encoded image to `emit`.
 * Frames are emitted one at a time so the caller can stream them into ffmpeg or
 * a ZIP without ever holding the whole sequence in memory.
 */
async function renderSamples(
  request: ExportRequest,
  size: { width: number; height: number },
  mime: string,
  emit: (index: number, blob: Blob) => Promise<void>,
): Promise<number> {
  const { project, settings, onProgress, signal } = request;
  const samples = buildSamples(project, settings);
  if (samples.length === 0) throw new Error('There are no visible frames to export.');

  const { canvas, ctx } = createRenderCanvas(size.width, size.height);
  if (!ctx) throw new Error('Could not create a rendering context.');

  const cache = new ExportBitmapCache();
  const watermarkAssetId = project.settings.watermark.enabled
    ? project.settings.watermark.assetId
    : null;
  const watermarkBitmap = watermarkAssetId
    ? await assetStore.getFullBitmap(watermarkAssetId)
    : null;

  // The renderer scales pixel-based parameters by canvasWidth / projectWidth, so
  // a scaled export stays visually identical to the preview.
  const quality = JPEG_QUALITY[settings.quality];

  try {
    for (let i = 0; i < samples.length; i += 1) {
      throwIfAborted(signal);
      const sample = samples[i];

      const frame = project.frames[sample.frameIndex];

      // Video clips are decoded to the exact frame under the sample; stills use
      // the full-resolution bitmap cache.
      let videoFrame: CanvasImageSource | null = null;
      if (frame?.source === 'video' && frame.assetId) {
        const timeSec = (frame.trimStartMs ?? 0) / 1000 + sample.elapsedMs / 1000;
        videoFrame = await videoSource.seekForExport(frame.assetId, timeSec);
      } else if (frame?.assetId) {
        await cache.load(frame.assetId);
      }

      const previous = project.frames[sample.frameIndex - 1];
      if (previous?.assetId && previous.source !== 'video') await cache.load(previous.assetId);

      renderScene(
        ctx,
        size.width,
        size.height,
        buildScene({
          project,
          frameIndex: sample.frameIndex,
          elapsedMs: sample.elapsedMs,
          getBitmap: (assetId) =>
            videoFrame && assetId === frame?.assetId ? videoFrame : cache.peek(assetId),
          onionSkin: false,
          overlays: settings.includeOverlays,
          watermarkBitmap,
        }),
      );

      const blob = await canvasToBlob(canvas, mime, quality);
      await emit(i, blob);

      onProgress?.({
        stage: 'rendering',
        progress: ((i + 1) / samples.length) * 0.6,
        message: `Rendering frame ${i + 1} of ${samples.length}`,
      });
    }
  } finally {
    cache.dispose();
    watermarkBitmap?.close();
    videoSource.disposeExport();
  }

  return samples.length;
}

/* -------------------------------------------------------------------------- */
/* Audio graph                                                                */
/* -------------------------------------------------------------------------- */

interface AudioPlan {
  files: Array<{ name: string; blob: Blob }>;
  filter: string;
  inputArgs: string[];
}

/**
 * Builds an ffmpeg filter graph that trims, delays, fades and mixes every
 * audible track down to a single stream labelled `[aout]`.
 */
function planAudio(project: Project, videoDuration: number): AudioPlan | null {
  const tracks = project.audio.filter((track) => !track.muted && track.volume > 0);
  if (tracks.length === 0) return null;

  const files: AudioPlan['files'] = [];
  const chains: string[] = [];
  const labels: string[] = [];
  const inputArgs: string[] = [];

  tracks.forEach((track: AudioTrack, index) => {
    const record = assetStore.get(track.assetId);
    if (!record) return;

    const name = `audio${index}.${record.name.split('.').pop() ?? 'mp3'}`;
    files.push({ name, blob: record.blob });

    // Input index is offset by one: input 0 is always the image sequence.
    const inputIndex = files.length;
    inputArgs.push('-i', name);

    const clipLength = Math.max(0.05, track.trimEnd - track.trimStart);
    const parts = [
      `atrim=start=${track.trimStart.toFixed(3)}:end=${track.trimEnd.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
    ];

    if (track.loop && clipLength < videoDuration) {
      const loops = Math.ceil(videoDuration / clipLength);
      parts.push(`aloop=loop=${loops}:size=${Math.round(clipLength * 48_000)}`);
    }
    if (track.fadeIn > 0) {
      parts.push(`afade=t=in:st=0:d=${track.fadeIn.toFixed(3)}`);
    }
    if (track.fadeOut > 0) {
      const start = Math.max(0, clipLength - track.fadeOut);
      parts.push(`afade=t=out:st=${start.toFixed(3)}:d=${track.fadeOut.toFixed(3)}`);
    }
    if (track.volume !== 100) {
      parts.push(`volume=${(track.volume / 100).toFixed(3)}`);
    }
    if (track.offset > 0) {
      const delayMs = Math.round(track.offset * 1000);
      parts.push(`adelay=${delayMs}|${delayMs}`);
    }

    const label = `a${index}`;
    chains.push(`[${inputIndex}:a]${parts.join(',')}[${label}]`);
    labels.push(`[${label}]`);
  });

  if (labels.length === 0) return null;

  const mix =
    labels.length === 1
      ? `${labels[0]}anull[aout]`
      : `${labels.join('')}amix=inputs=${labels.length}:normalize=0[aout]`;

  return { files, filter: [...chains, mix].join(';'), inputArgs };
}

/* -------------------------------------------------------------------------- */
/* Format writers                                                             */
/* -------------------------------------------------------------------------- */

const FRAME_PATTERN = 'frame%05d';

function frameName(index: number, extension: string): string {
  return `frame${String(index).padStart(5, '0')}.${extension}`;
}

/**
 * ffmpeg.wasm hands back a `Uint8Array` whose buffer is typed as
 * `ArrayBufferLike`; copy it into a plain buffer so it is a valid `BlobPart`.
 */
function toBlob(data: unknown, mime: string): Blob {
  const bytes = data as Uint8Array;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: mime });
}

async function exportVideo(request: ExportRequest): Promise<Blob> {
  const { project, settings, onProgress, signal } = request;
  const size = resolveExportSize(project, settings);
  const extension = 'jpg';

  onProgress?.({ stage: 'preparing', progress: 0.01, message: 'Loading encoder…' });
  const ffmpeg = await getFFmpeg((message) =>
    onProgress?.({ stage: 'preparing', progress: 0.02, message }),
  );

  const written: string[] = [];

  try {
    const count = await renderSamples(request, size, 'image/jpeg', async (index, blob) => {
      const name = frameName(index, extension);
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      written.push(name);
    });

    throwIfAborted(signal);

    const durationSeconds = count / settings.fps;
    const audio = settings.includeAudio ? planAudio(project, durationSeconds) : null;

    if (audio) {
      for (const file of audio.files) {
        await ffmpeg.writeFile(file.name, await fetchFile(file.blob));
        written.push(file.name);
      }
    }

    const output = 'output.mp4';
    written.push(output);

    ffmpeg.on('progress', ({ progress }) => {
      onProgress?.({
        stage: 'encoding',
        progress: 0.6 + clamp(progress, 0, 1) * 0.38,
        message: 'Encoding video…',
      });
    });

    onProgress?.({ stage: 'encoding', progress: 0.62, message: 'Encoding video…' });

    const args = [
      '-framerate',
      String(settings.fps),
      '-i',
      `${FRAME_PATTERN}.${extension}`,
      ...(audio?.inputArgs ?? []),
    ];

    if (audio) {
      args.push('-filter_complex', audio.filter, '-map', '0:v', '-map', '[aout]');
      args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      settings.quality === 'max' ? 'medium' : 'veryfast',
      '-crf',
      String(CRF_BY_QUALITY[settings.quality]),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-r',
      String(settings.fps),
      output,
    );

    const code = await ffmpeg.exec(args);
    if (code !== 0) throw new Error(`Encoder exited with code ${code}`);

    const data = await ffmpeg.readFile(output);
    return toBlob(data, 'video/mp4');
  } finally {
    await cleanupFiles(ffmpeg, written);
  }
}

async function exportGif(request: ExportRequest): Promise<Blob> {
  const { project, settings, onProgress, signal } = request;
  const size = resolveExportSize(project, settings);

  onProgress?.({ stage: 'preparing', progress: 0.01, message: 'Loading encoder…' });
  const ffmpeg = await getFFmpeg((message) =>
    onProgress?.({ stage: 'preparing', progress: 0.02, message }),
  );

  const written: string[] = [];

  try {
    await renderSamples(request, size, 'image/png', async (index, blob) => {
      const name = frameName(index, 'png');
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      written.push(name);
    });

    throwIfAborted(signal);

    // Pass 1 — build an optimal palette from the whole sequence.
    onProgress?.({ stage: 'encoding', progress: 0.65, message: 'Building colour palette…' });
    const palette = 'palette.png';
    written.push(palette);

    await ffmpeg.exec([
      '-i',
      `${FRAME_PATTERN}.png`,
      '-vf',
      `fps=${settings.fps},scale=${size.width}:-1:flags=lanczos,palettegen=stats_mode=diff`,
      palette,
    ]);

    // Pass 2 — encode using that palette.
    onProgress?.({ stage: 'encoding', progress: 0.78, message: 'Encoding GIF…' });
    const output = 'output.gif';
    written.push(output);

    const code = await ffmpeg.exec([
      '-framerate',
      String(settings.fps),
      '-i',
      `${FRAME_PATTERN}.png`,
      '-i',
      palette,
      '-lavfi',
      `fps=${settings.fps},scale=${size.width}:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
      '-loop',
      settings.loop ? '0' : '-1',
      output,
    ]);
    if (code !== 0) throw new Error(`Encoder exited with code ${code}`);

    const data = await ffmpeg.readFile(output);
    return toBlob(data, 'image/gif');
  } finally {
    await cleanupFiles(ffmpeg, written);
  }
}

async function exportZip(request: ExportRequest): Promise<Blob> {
  const { settings, onProgress } = request;
  const size = resolveExportSize(request.project, settings);
  const zip = new JSZip();
  const folder = zip.folder('frames') ?? zip;

  await renderSamples(request, size, 'image/png', async (index, blob) => {
    folder.file(frameName(index + 1, 'png'), blob);
  });

  onProgress?.({ stage: 'packaging', progress: 0.9, message: 'Packing archive…' });

  return zip.generateAsync({ type: 'blob', compression: 'STORE' }, (metadata) => {
    onProgress?.({
      stage: 'packaging',
      progress: 0.9 + (metadata.percent / 100) * 0.09,
      message: 'Packing archive…',
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

export async function runExport(request: ExportRequest): Promise<ExportResult> {
  const { settings, onProgress } = request;
  const name = sanitizeFilename(settings.filename || request.project.name);

  onProgress?.({ stage: 'preparing', progress: 0, message: 'Preparing…' });

  let blob: Blob;
  let filename: string;

  switch (settings.format) {
    case 'mp4':
      blob = await exportVideo(request);
      filename = `${name}.mp4`;
      break;
    case 'gif':
      blob = await exportGif(request);
      filename = `${name}.gif`;
      break;
    case 'zip':
      blob = await exportZip(request);
      filename = `${name}-frames.zip`;
      break;
    case 'png':
      blob = await exportZip(request);
      filename = `${name}-png-sequence.zip`;
      break;
    default:
      throw new Error(`Unsupported export format: ${settings.format}`);
  }

  onProgress?.({ stage: 'done', progress: 1, message: 'Export complete' });
  return { blob, filename };
}
