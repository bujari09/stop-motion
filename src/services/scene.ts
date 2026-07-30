import type { AssetId, Frame, Project, TextLayer } from '@/types';
import type { FrameLayer, RenderScene, TextRenderItem } from './renderer';
import { clamp } from '@/utils/math';

/**
 * Builds the `RenderScene` for a given playhead position.
 *
 * Preview and export both go through this function — the only difference is how
 * they resolve bitmaps (cached downscaled ones vs. full-resolution decodes).
 * That is what guarantees "what you see is what you render".
 */

export type BitmapResolver = (assetId: AssetId | null) => CanvasImageSource | null;

export interface BuildSceneOptions {
  project: Project;
  frameIndex: number;
  /** Milliseconds elapsed inside `frameIndex`. */
  elapsedMs: number;
  getBitmap: BitmapResolver;
  /** Draw onion-skin ghosts (preview only). */
  onionSkin?: boolean;
  /** Draw texts, effects and the watermark. */
  overlays?: boolean;
  /**
   * Play text entrance animations. Off (paused preview) shows every text at its
   * final state so it can be seen and edited; on (playback / export) runs the
   * fade/slide/typewriter entrances.
   */
  animateText?: boolean;
  watermarkBitmap?: ImageBitmap | null;
}

/** Cumulative start time (ms) of every frame — index `i` starts at `starts[i]`. */
export function getFrameStartTimes(frames: Frame[]): number[] {
  const starts = new Array<number>(frames.length);
  let time = 0;
  for (let i = 0; i < frames.length; i += 1) {
    starts[i] = time;
    time += frames[i].hidden ? 0 : frames[i].durationMs;
  }
  return starts;
}

/** Absolute playhead time in milliseconds. */
export function getPlayheadTime(frames: Frame[], index: number, elapsedMs: number): number {
  const starts = getFrameStartTimes(frames);
  return (starts[Math.min(index, starts.length - 1)] ?? 0) + elapsedMs;
}

/** Resolves the frame index (and progress inside it) for an absolute time. */
export function timeToFrame(
  frames: Frame[],
  timeMs: number,
): { index: number; elapsedMs: number } {
  let remaining = timeMs;
  for (let i = 0; i < frames.length; i += 1) {
    const duration = frames[i].hidden ? 0 : frames[i].durationMs;
    if (duration > 0 && remaining < duration) {
      return { index: i, elapsedMs: remaining };
    }
    remaining -= duration;
  }
  const last = Math.max(0, frames.length - 1);
  return { index: last, elapsedMs: frames[last]?.durationMs ?? 0 };
}

/**
 * Whether a text layer is on screen at a playhead position. Prefers time-based
 * timing (`startMs`/`endMs`) when present, falling back to the frame window for
 * older documents.
 */
export function isTextVisible(
  layer: TextLayer,
  frames: Frame[],
  frameIndex: number,
  elapsedMs = 0,
): boolean {
  if (!layer.visible) return false;

  if (typeof layer.startMs === 'number') {
    const time = getPlayheadTime(frames, frameIndex, elapsedMs);
    if (time < layer.startMs) return false;
    if (layer.endMs != null && time > layer.endMs) return false;
    return true;
  }

  if (frameIndex < layer.startFrame) return false;
  return layer.endFrame === null || frameIndex <= layer.endFrame;
}

/**
 * Animation progress for a text layer: time elapsed since its first visible
 * frame, normalised by the layer's animation duration.
 */
function textProgress(
  layer: TextLayer,
  frames: Frame[],
  starts: number[],
  frameIndex: number,
  elapsedMs: number,
): number {
  if (layer.animation === 'none' || layer.animationDurationMs <= 0) return 1;

  const now = (starts[frameIndex] ?? 0) + elapsedMs;
  const layerStart =
    typeof layer.startMs === 'number'
      ? layer.startMs
      : (starts[clamp(layer.startFrame, 0, Math.max(0, frames.length - 1))] ?? 0);
  return clamp((now - layerStart) / layer.animationDurationMs, 0, 1);
}

export function buildScene({
  project,
  frameIndex,
  elapsedMs,
  getBitmap,
  onionSkin = false,
  overlays = true,
  animateText = true,
  watermarkBitmap = null,
}: BuildSceneOptions): RenderScene {
  const { frames, settings } = { frames: project.frames, settings: project.settings };
  const index = clamp(frameIndex, 0, Math.max(0, frames.length - 1));
  const frame = frames[index] ?? null;

  const current: FrameLayer | null = frame
    ? {
        frame,
        bitmap: getBitmap(frame.assetId),
        progress: frame.durationMs > 0 ? clamp(elapsedMs / frame.durationMs, 0, 1) : 1,
      }
    : null;

  const previousFrame = index > 0 ? frames[index - 1] : null;
  const previous: FrameLayer | null = previousFrame
    ? { frame: previousFrame, bitmap: getBitmap(previousFrame.assetId), progress: 1 }
    : null;

  /* ---- onion skin ------------------------------------------------------ */
  const ghosts: FrameLayer[] = [];
  const onion = settings.onionSkin;

  if (onionSkin && onion.enabled) {
    const baseAlpha = onion.opacity / 100;

    for (let step = onion.before; step >= 1; step -= 1) {
      const ghost = frames[index - step];
      if (!ghost) continue;
      ghosts.push({
        frame: ghost,
        bitmap: getBitmap(ghost.assetId),
        progress: 1,
        alpha: baseAlpha / step,
        tint: onion.tint ? 'red' : null,
      });
    }

    for (let step = 1; step <= onion.after; step += 1) {
      const ghost = frames[index + step];
      if (!ghost) continue;
      ghosts.push({
        frame: ghost,
        bitmap: getBitmap(ghost.assetId),
        progress: 1,
        alpha: baseAlpha / step,
        tint: onion.tint ? 'blue' : null,
      });
    }
  }

  /* ---- text ------------------------------------------------------------ */
  const starts = getFrameStartTimes(frames);
  const texts: TextRenderItem[] = overlays
    ? project.texts
        .filter((layer) => isTextVisible(layer, frames, index, elapsedMs))
        .map((layer) => ({
          layer,
          progress: animateText ? textProgress(layer, frames, starts, index, elapsedMs) : 1,
        }))
    : [];

  return {
    settings,
    current,
    previous,
    ghosts,
    texts,
    watermarkBitmap,
    overlays,
  };
}
