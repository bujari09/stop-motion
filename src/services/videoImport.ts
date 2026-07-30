import type { Frame } from '@/types';
import { createVideoFrame } from '@/utils/factories';
import { assetStore } from './assetStore';

/**
 * Video import.
 *
 * A video is registered as a single asset and placed on the timeline as one
 * real video clip — its pixels come from a live `<video>` element, so it stays
 * video and can be trimmed, moved, filtered and animated like any other clip.
 * Nothing is decoded into stills; the clip's length is simply the video's own
 * duration.
 */

export interface VideoImportResult {
  frame: Frame;
  durationSec: number;
}

export async function importVideoAsClip(
  file: File | Blob,
  onProgress?: (progress: number, message: string) => void,
): Promise<VideoImportResult> {
  const name = (file as File).name ?? 'clip.mp4';
  const baseName = name.replace(/\.[^.]+$/, '') || 'Video';

  onProgress?.(0.15, 'Reading video…');
  const meta = await assetStore.add(file, { name, kind: 'video' });

  const durationSec = meta.duration ?? 0;
  if (!(durationSec > 0) || !meta.width || !meta.height) {
    throw new Error('That file could not be read as a video.');
  }

  onProgress?.(0.9, 'Adding clip…');
  const durationMs = Math.max(200, Math.round(durationSec * 1000));
  const frame = createVideoFrame({ assetId: meta.id, name: baseName, durationMs, trimStartMs: 0 });

  onProgress?.(1, 'Clip added');
  return { frame, durationSec };
}
