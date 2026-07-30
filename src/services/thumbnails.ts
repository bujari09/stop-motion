import type { AssetId } from '@/types';
import { assetStore } from './assetStore';

/**
 * Timeline thumbnails.
 *
 * Thumbnails are generated once per *asset* (not per frame) at a small fixed
 * height and cached as object URLs. Per-frame adjustments — rotation, flips,
 * colour filters — are applied by the timeline card in CSS, so duplicating a
 * frame or tweaking its brightness never costs another decode.
 */

const THUMB_HEIGHT = 132;
const MIME = 'image/webp';
const QUALITY = 0.72;

class ThumbnailService {
  private cache = new Map<AssetId, string>();
  private inflight = new Map<AssetId, Promise<string | null>>();

  /** Cache hit without triggering work — lets components render synchronously. */
  peek(assetId: AssetId): string | null {
    return this.cache.get(assetId) ?? null;
  }

  async get(assetId: AssetId): Promise<string | null> {
    const cached = this.cache.get(assetId);
    if (cached) return cached;

    const pending = this.inflight.get(assetId);
    if (pending) return pending;

    const job = this.generate(assetId).finally(() => this.inflight.delete(assetId));
    this.inflight.set(assetId, job);
    return job;
  }

  invalidate(assetId: AssetId): void {
    const url = this.cache.get(assetId);
    if (url) URL.revokeObjectURL(url);
    this.cache.delete(assetId);
  }

  clear(): void {
    for (const url of this.cache.values()) URL.revokeObjectURL(url);
    this.cache.clear();
  }

  private async generate(assetId: AssetId): Promise<string | null> {
    const record = assetStore.get(assetId);
    if (!record || (record.kind !== 'image' && record.kind !== 'video')) return null;

    try {
      // Videos have no still blob to decode — reuse the poster the asset store
      // already produced for the canvas.
      const source =
        record.kind === 'video'
          ? await assetStore.getPreviewBitmap(assetId)
          : await createImageBitmap(record.blob);
      if (!source) return null;

      const ratio = THUMB_HEIGHT / source.height;
      const width = Math.max(1, Math.round(source.width * ratio));
      const height = THUMB_HEIGHT;

      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d') as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      // The video poster is shared with the preview cache — never close it here;
      // only the freshly-decoded image bitmap is ours to release.
      const owned = record.kind === 'image';
      if (!ctx) {
        if (owned) source.close();
        return null;
      }

      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, width, height);
      if (owned) source.close();

      const blob = await canvasToBlob(canvas);
      if (!blob) return null;

      const url = URL.createObjectURL(blob);
      this.cache.set(assetId, url);
      return url;
    } catch {
      return null;
    }
  }
}

function createCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | null> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: MIME, quality: QUALITY }).catch(() => null);
  }
  return new Promise((resolve) => canvas.toBlob(resolve, MIME, QUALITY));
}

export const thumbnails = new ThumbnailService();
