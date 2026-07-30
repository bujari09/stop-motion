import type { AssetId, AssetKind, AssetMeta, AssetRecord } from '@/types';
import { createId } from '@/utils/id';
import { ASSET_STORE, idbClear, idbDelete, idbGetAll, idbPut } from './idb';

/**
 * Central binary store for the editor.
 *
 * Responsibilities
 *  - keep the original blobs (memory + IndexedDB, so a reload can restore them)
 *  - hand out stable object URLs for `<img>` / `<audio>` consumers
 *  - decode images to `ImageBitmap` with two tiers of cache:
 *      · preview tier  — downscaled, LRU-capped, used by the canvas renderer
 *      · full tier     — decoded on demand for export, never retained
 *
 * The two tiers matter: 60 × 4K frames decoded at full resolution would be
 * several gigabytes of RGBA. Downscaling to the preview budget keeps playback
 * smooth and memory flat, while export still gets pixel-perfect source data.
 */

/** Longest edge kept in the preview bitmap cache. */
const PREVIEW_MAX_EDGE = 1600;
/** How many decoded preview bitmaps to keep before evicting the oldest. */
const PREVIEW_CACHE_LIMIT = 48;

interface CacheEntry {
  bitmap: ImageBitmap;
  /** Monotonic counter used for LRU ordering. */
  touched: number;
}

class AssetStore {
  private records = new Map<AssetId, AssetRecord>();
  private objectUrls = new Map<AssetId, string>();
  private previewCache = new Map<AssetId, CacheEntry>();
  private inflight = new Map<string, Promise<ImageBitmap>>();
  private tick = 0;
  private listeners = new Set<() => void>();

  /* ---------------------------------------------------------------- CRUD */

  /**
   * Registers a blob and returns its metadata. Image dimensions / audio length
   * are probed eagerly so the UI can show them without another decode.
   */
  async add(
    blob: Blob,
    options: { name: string; kind: AssetKind; id?: AssetId; mime?: string },
  ): Promise<AssetMeta> {
    const id = options.id ?? createId('ast');
    const mime = options.mime ?? blob.type ?? 'application/octet-stream';

    const record: AssetRecord = {
      id,
      kind: options.kind,
      name: options.name,
      mime,
      size: blob.size,
      blob,
    };

    if (options.kind === 'image') {
      const size = await probeImageSize(blob);
      record.width = size.width;
      record.height = size.height;
    } else if (options.kind === 'video') {
      const probe = await probeVideo(blob);
      record.width = probe.width;
      record.height = probe.height;
      record.duration = probe.duration;
      // Seed the preview cache with the poster so the timeline card and the
      // canvas have something to draw before the <video> element is ready.
      if (probe.poster) {
        this.previewCache.set(id, { bitmap: probe.poster, touched: ++this.tick });
        this.evictPreviews();
      }
    } else {
      record.duration = await probeAudioDuration(blob);
    }

    this.records.set(id, record);
    this.emit();
    void this.persist(record);
    return toMeta(record);
  }

  get(id: AssetId): AssetRecord | undefined {
    return this.records.get(id);
  }

  getMeta(id: AssetId): AssetMeta | undefined {
    const record = this.records.get(id);
    return record ? toMeta(record) : undefined;
  }

  has(id: AssetId): boolean {
    return this.records.has(id);
  }

  list(): AssetMeta[] {
    return [...this.records.values()].map(toMeta);
  }

  /** Stable object URL for the asset; created lazily, revoked on removal. */
  getUrl(id: AssetId): string | undefined {
    const cached = this.objectUrls.get(id);
    if (cached) return cached;

    const record = this.records.get(id);
    if (!record) return undefined;

    const url = URL.createObjectURL(record.blob);
    this.objectUrls.set(id, url);
    return url;
  }

  remove(id: AssetId): void {
    this.releaseUrl(id);
    this.releasePreview(id);
    this.records.delete(id);
    this.emit();
    void idbDelete(ASSET_STORE, id).catch(() => undefined);
  }

  /** Drops every asset that is no longer referenced by the project. */
  gc(referenced: Iterable<AssetId>): void {
    const keep = new Set(referenced);
    for (const id of [...this.records.keys()]) {
      if (!keep.has(id)) this.remove(id);
    }
  }

  clear(): void {
    for (const id of [...this.records.keys()]) {
      this.releaseUrl(id);
      this.releasePreview(id);
    }
    this.records.clear();
    this.emit();
    void idbClear(ASSET_STORE).catch(() => undefined);
  }

  /* ------------------------------------------------------------ decoding */

  /**
   * Preview-quality bitmap: downscaled to `PREVIEW_MAX_EDGE` and cached with an
   * LRU policy. Safe to call on every animation frame.
   */
  async getPreviewBitmap(id: AssetId): Promise<ImageBitmap | null> {
    const cached = this.previewCache.get(id);
    if (cached) {
      cached.touched = ++this.tick;
      return cached.bitmap;
    }

    const record = this.records.get(id);
    if (!record) return null;

    // Video posters are decoded lazily (e.g. after a reload seeded no cache).
    if (record.kind === 'video') {
      const probe = await probeVideo(record.blob);
      if (!probe.poster) return null;
      this.previewCache.set(id, { bitmap: probe.poster, touched: ++this.tick });
      this.evictPreviews();
      return probe.poster;
    }

    if (record.kind !== 'image') return null;

    const key = `preview:${id}`;
    let pending = this.inflight.get(key);
    if (!pending) {
      pending = decodeBitmap(record.blob, PREVIEW_MAX_EDGE);
      this.inflight.set(key, pending);
    }

    try {
      const bitmap = await pending;
      this.previewCache.set(id, { bitmap, touched: ++this.tick });
      this.evictPreviews();
      return bitmap;
    } catch {
      return null;
    } finally {
      this.inflight.delete(key);
    }
  }

  /** Synchronous cache peek — lets the renderer avoid awaiting on hot paths. */
  peekPreviewBitmap(id: AssetId): ImageBitmap | null {
    const cached = this.previewCache.get(id);
    if (!cached) return null;
    cached.touched = ++this.tick;
    return cached.bitmap;
  }

  /**
   * Full-resolution decode for export. The caller owns the bitmap and must
   * `close()` it — nothing is cached, so memory stays bounded during a render.
   */
  async getFullBitmap(id: AssetId): Promise<ImageBitmap | null> {
    const record = this.records.get(id);
    if (!record) return null;

    // Video export currently falls back to the clip's poster; the caller owns
    // (and closes) the bitmap, so hand back a fresh decode rather than the
    // shared cache entry.
    if (record.kind === 'video') {
      const probe = await probeVideo(record.blob);
      return probe.poster;
    }

    if (record.kind !== 'image') return null;
    try {
      return await decodeBitmap(record.blob, Infinity);
    } catch {
      return null;
    }
  }

  /** Warms the preview cache for a set of assets, oldest request first. */
  async preload(ids: AssetId[]): Promise<void> {
    for (const id of ids) {
      if (this.previewCache.has(id)) continue;
      await this.getPreviewBitmap(id);
    }
  }

  /* ----------------------------------------------------------- lifecycle */

  /** Restores assets saved by a previous session. */
  async hydrate(): Promise<number> {
    try {
      const stored = await idbGetAll<AssetRecord>(ASSET_STORE);
      for (const record of stored) {
        if (record?.id && record.blob) this.records.set(record.id, record);
      }
      this.emit();
      return stored.length;
    } catch {
      return 0;
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /* -------------------------------------------------------------- private */

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private async persist(record: AssetRecord): Promise<void> {
    try {
      await idbPut(ASSET_STORE, record);
    } catch {
      // Quota or private-mode failures are non-fatal: the session keeps working,
      // only cross-reload restore is lost.
    }
  }

  private releaseUrl(id: AssetId): void {
    const url = this.objectUrls.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      this.objectUrls.delete(id);
    }
  }

  private releasePreview(id: AssetId): void {
    const entry = this.previewCache.get(id);
    if (entry) {
      entry.bitmap.close();
      this.previewCache.delete(id);
    }
  }

  private evictPreviews(): void {
    while (this.previewCache.size > PREVIEW_CACHE_LIMIT) {
      let oldestKey: AssetId | null = null;
      let oldestTick = Infinity;
      for (const [key, entry] of this.previewCache) {
        if (entry.touched < oldestTick) {
          oldestTick = entry.touched;
          oldestKey = key;
        }
      }
      if (!oldestKey) break;
      this.releasePreview(oldestKey);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function toMeta(record: AssetRecord): AssetMeta {
  const { blob: _blob, ...meta } = record;
  return meta;
}

async function decodeBitmap(blob: Blob, maxEdge: number): Promise<ImageBitmap> {
  if (!Number.isFinite(maxEdge)) {
    return createImageBitmap(blob);
  }

  // Probe first so we only downscale when it actually helps.
  const probe = await createImageBitmap(blob);
  const longest = Math.max(probe.width, probe.height);
  if (longest <= maxEdge) return probe;

  const ratio = maxEdge / longest;
  const resized = await createImageBitmap(probe, {
    resizeWidth: Math.max(1, Math.round(probe.width * ratio)),
    resizeHeight: Math.max(1, Math.round(probe.height * ratio)),
    resizeQuality: 'high',
  });
  probe.close();
  return resized;
}

async function probeImageSize(blob: Blob): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(blob);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}

interface VideoProbe {
  duration: number;
  width: number;
  height: number;
  poster: ImageBitmap | null;
}

/** Reads a video's dimensions/length and grabs a poster frame near the start. */
async function probeVideo(blob: Blob): Promise<VideoProbe> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        /* ignore */
      }
    };

    const finish = async () => {
      if (settled) return;
      settled = true;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;

      let poster: ImageBitmap | null = null;
      try {
        if (width > 0 && height > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            poster = await createImageBitmap(canvas);
          }
        }
      } catch {
        poster = null;
      }

      cleanup();
      resolve({ duration, width, height, poster });
    };

    video.onloadeddata = () => {
      // Seek a hair past the start so the poster isn't a black leader frame.
      const target = Math.min(0.1, (video.duration || 0) / 2);
      video.onseeked = () => void finish();
      try {
        video.currentTime = target;
      } catch {
        void finish();
      }
      // Guard against engines that never fire `seeked`.
      window.setTimeout(() => void finish(), 1500);
    };

    video.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ duration: 0, width: 0, height: 0, poster: null });
    };

    video.src = url;
  });
}

async function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const done = (value: number) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

/** Application-wide singleton. */
export const assetStore = new AssetStore();
