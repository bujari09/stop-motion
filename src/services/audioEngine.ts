import type { AudioTrack } from '@/types';
import { assetStore } from './assetStore';
import { clamp } from '@/utils/math';

/**
 * Keeps HTML audio elements locked to the playhead.
 *
 * One `<audio>` element per track. On every tick we compute where each track
 * *should* be and only seek when it has drifted past a threshold — constantly
 * assigning `currentTime` would stutter playback. Trim, offset, loop, volume and
 * fades are all applied here so the preview matches the exported mix.
 */

/** Seek only when drift exceeds this (seconds). */
const DRIFT_TOLERANCE = 0.14;

interface TrackNode {
  element: HTMLAudioElement;
  assetId: string;
}

class AudioEngine {
  private nodes = new Map<string, TrackNode>();
  private masterVolume = 1;
  private muted = false;

  setMasterVolume(volume: number): void {
    this.masterVolume = clamp(volume, 0, 1);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.pauseAll();
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Reconciles every track with the timeline position.
   * @param timeSeconds absolute playhead position in the movie
   */
  update(tracks: AudioTrack[], timeSeconds: number, playing: boolean, speed = 1): void {
    const seen = new Set<string>();

    for (const track of tracks) {
      seen.add(track.id);
      const node = this.ensureNode(track);
      if (!node) continue;

      const { element } = node;
      const clipLength = Math.max(0.05, track.trimEnd - track.trimStart);
      const positionInClip = timeSeconds - track.offset;

      const active =
        !track.muted &&
        !this.muted &&
        positionInClip >= 0 &&
        (track.loop || positionInClip < clipLength);

      if (!active || !playing) {
        if (!element.paused) element.pause();
        continue;
      }

      const wrapped = track.loop ? positionInClip % clipLength : positionInClip;
      const target = track.trimStart + wrapped;

      if (Math.abs(element.currentTime - target) > DRIFT_TOLERANCE) {
        try {
          element.currentTime = target;
        } catch {
          // Seeking before metadata is ready throws; the next tick retries.
        }
      }

      element.volume = clamp(
        (track.volume / 100) * this.masterVolume * fadeGain(track, wrapped, clipLength),
        0,
        1,
      );
      element.playbackRate = clamp(speed, 0.25, 4);
      element.loop = false; // Looping is driven by the playhead, not the element.

      if (element.paused) {
        void element.play().catch(() => {
          // Autoplay policy — playback resumes after the next user gesture.
        });
      }
    }

    // Drop elements for tracks that no longer exist.
    for (const [id, node] of this.nodes) {
      if (seen.has(id)) continue;
      node.element.pause();
      node.element.src = '';
      this.nodes.delete(id);
    }
  }

  /** Plays a short in-place preview of a track (used by the audio panel). */
  async previewTrack(track: AudioTrack): Promise<void> {
    const node = this.ensureNode(track);
    if (!node) return;
    node.element.currentTime = track.trimStart;
    node.element.volume = clamp((track.volume / 100) * this.masterVolume, 0, 1);
    await node.element.play().catch(() => undefined);
  }

  pauseAll(): void {
    for (const node of this.nodes.values()) {
      if (!node.element.paused) node.element.pause();
    }
  }

  dispose(): void {
    for (const node of this.nodes.values()) {
      node.element.pause();
      node.element.src = '';
    }
    this.nodes.clear();
  }

  private ensureNode(track: AudioTrack): TrackNode | null {
    const existing = this.nodes.get(track.id);
    if (existing && existing.assetId === track.assetId) return existing;

    const url = assetStore.getUrl(track.assetId);
    if (!url) return null;

    if (existing) {
      existing.element.pause();
      existing.element.src = url;
      existing.assetId = track.assetId;
      return existing;
    }

    const element = new Audio(url);
    element.preload = 'auto';
    element.crossOrigin = 'anonymous';
    const node: TrackNode = { element, assetId: track.assetId };
    this.nodes.set(track.id, node);
    return node;
  }
}

/** Linear fade-in/out envelope for a position inside the trimmed clip. */
function fadeGain(track: AudioTrack, position: number, clipLength: number): number {
  let gain = 1;
  if (track.fadeIn > 0 && position < track.fadeIn) {
    gain *= clamp(position / track.fadeIn, 0, 1);
  }
  if (track.fadeOut > 0 && position > clipLength - track.fadeOut) {
    gain *= clamp((clipLength - position) / track.fadeOut, 0, 1);
  }
  return gain;
}

export const audioEngine = new AudioEngine();
