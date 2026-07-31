import type { AssetId } from '@/types';
import { assetStore } from './assetStore';

/**
 * Live video sources for the preview.
 *
 * A video clip on the timeline draws the current frame of a real `<video>`
 * element rather than a pre-decoded still, which is what keeps it *video* — you
 * can trim, move, animate and filter it like any clip while it still plays.
 *
 * One element is kept per video asset (hidden, muted-by-default, off-DOM). The
 * preview canvas drives it every tick through {@link syncToTime}: during
 * playback it lets the element play and only nudges it back when it drifts;
 * while paused it seeks to the exact time. `drawImage` accepts the element
 * directly, so the renderer treats it like any other image source.
 */

/** How far the element may drift from the timeline before we correct it (s). */
const DRIFT_TOLERANCE = 0.12;

interface Entry {
  el: HTMLVideoElement;
  /** Last time we asked it to seek — avoids hammering currentTime every tick. */
  lastSeek: number;
}

class VideoSource {
  private entries = new Map<AssetId, Entry>();
  /** Separate, seek-only elements used by the exporter (never played). */
  private exportEls = new Map<AssetId, HTMLVideoElement>();
  private redraw: (() => void) | null = null;

  /** The preview registers a redraw callback so a decoded/seeked frame paints. */
  onFrame(callback: (() => void) | null): void {
    this.redraw = callback;
  }

  /** Lazily creates (and returns) the hidden element for an asset. */
  private ensure(assetId: AssetId): HTMLVideoElement | null {
    const existing = this.entries.get(assetId);
    if (existing) return existing.el;

    const url = assetStore.getUrl(assetId);
    if (!url) return null;

    const el = document.createElement('video');
    el.src = url;
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    // A decoded frame (or a completed seek) is our cue to repaint the canvas.
    const paint = () => this.redraw?.();
    el.addEventListener('seeked', paint);
    el.addEventListener('loadeddata', paint);

    this.entries.set(assetId, { el, lastSeek: -1 });
    return el;
  }

  /**
   * A drawable source for `assetId`, or null until at least one frame decodes.
   * Pure read — call {@link syncToTime} first to position it.
   */
  peek(assetId: AssetId): HTMLVideoElement | null {
    const entry = this.entries.get(assetId);
    if (!entry) return null;
    // readyState >= 2 (HAVE_CURRENT_DATA) means there's a frame to draw.
    return entry.el.readyState >= 2 ? entry.el : null;
  }

  /**
   * Positions the element for `assetId` at `timeSec`.
   *
   * `playing` lets it run in real time (only re-syncing on large drift), so
   * playback stays smooth and audio-capable; paused seeks land exactly.
   * Returns the element once it has a frame ready to draw.
   */
  syncToTime(
    assetId: AssetId,
    timeSec: number,
    playing: boolean,
    rate = 1,
  ): HTMLVideoElement | null {
    const el = this.ensure(assetId);
    if (!el) return null;
    const entry = this.entries.get(assetId)!;

    const target = Math.max(0, timeSec);

    if (playing) {
      el.playbackRate = rate;
      const drift = Math.abs(el.currentTime - target);
      if (drift > DRIFT_TOLERANCE && Math.abs(entry.lastSeek - target) > DRIFT_TOLERANCE) {
        entry.lastSeek = target;
        try {
          el.currentTime = target;
        } catch {
          /* not seekable yet */
        }
      }
      if (el.paused) void el.play().catch(() => undefined);
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - target) > 0.02 && Math.abs(entry.lastSeek - target) > 0.02) {
        entry.lastSeek = target;
        try {
          el.currentTime = target;
        } catch {
          /* not seekable yet */
        }
      }
    }

    return el.readyState >= 2 ? el : null;
  }

  /** Pauses every element — used when the whole preview stops. */
  pauseAll(): void {
    for (const { el } of this.entries.values()) {
      if (!el.paused) el.pause();
    }
  }

  /** Pauses every element except `keepAssetId` (the clip under the playhead). */
  pauseExcept(keepAssetId: AssetId | null): void {
    for (const [id, { el }] of this.entries) {
      if (id !== keepAssetId && !el.paused) el.pause();
    }
  }

  /**
   * Seeks a dedicated (never-played) element to `timeSec` and resolves once the
   * frame is ready to draw. Used by the exporter to bake real video frames — one
   * awaited seek per sampled moment — so effects/filters/text composite over the
   * actual footage instead of a still poster.
   */
  async seekForExport(assetId: AssetId, timeSec: number): Promise<HTMLVideoElement | null> {
    let el = this.exportEls.get(assetId);
    if (!el) {
      const url = assetStore.getUrl(assetId);
      if (!url) return null;
      el = document.createElement('video');
      el.src = url;
      el.muted = true;
      el.playsInline = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      this.exportEls.set(assetId, el);

      await new Promise<void>((resolve) => {
        if (el!.readyState >= 2) return resolve();
        const done = () => {
          el!.removeEventListener('loadeddata', done);
          el!.removeEventListener('error', done);
          resolve();
        };
        el!.addEventListener('loadeddata', done);
        el!.addEventListener('error', done);
        window.setTimeout(done, 4000);
      });
    }

    const target = Math.max(0, timeSec);
    if (el.readyState >= 2 && Math.abs(el.currentTime - target) < 0.001) {
      return el;
    }

    const element = el;
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        element.removeEventListener('seeked', finish);
        resolve(element.readyState >= 2 ? element : null);
      };
      element.addEventListener('seeked', finish);
      try {
        element.currentTime = target;
      } catch {
        finish();
      }
      window.setTimeout(finish, 2000);
    });
  }

  /** Releases every export-only element once a render finishes. */
  disposeExport(): void {
    for (const el of this.exportEls.values()) {
      el.pause();
      el.removeAttribute('src');
      try {
        el.load();
      } catch {
        /* ignore */
      }
    }
    this.exportEls.clear();
  }

  /** Drops the element for an asset that is no longer referenced. */
  release(assetId: AssetId): void {
    const entry = this.entries.get(assetId);
    if (!entry) return;
    entry.el.pause();
    entry.el.removeAttribute('src');
    try {
      entry.el.load();
    } catch {
      /* ignore */
    }
    this.entries.delete(assetId);
  }

  clear(): void {
    for (const id of [...this.entries.keys()]) this.release(id);
  }
}

export const videoSource = new VideoSource();
