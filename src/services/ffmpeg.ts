import { FFmpeg } from '@ffmpeg/ffmpeg';

/**
 * Lazy FFmpeg.wasm loader.
 *
 * The single-threaded core is used deliberately: it needs no SharedArrayBuffer,
 * so the app works without cross-origin isolation headers (i.e. on any static
 * host). `npm run setup:ffmpeg` copies the core next to the app; if those files
 * are absent we transparently fall back to the public CDN.
 */

const LOCAL_BASE = `${import.meta.env.BASE_URL}ffmpeg`;
const CDN_BASE = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

let instance: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;

export type FFmpegProgressHandler = (progress: number) => void;

interface CoreUrls {
  coreURL: string;
  wasmURL: string;
}

/**
 * Downloads the core from `base` and hands back blob URLs.
 *
 * The content check matters: a dev server's SPA fallback answers unknown paths
 * with `index.html` and a 200, which would otherwise be handed to FFmpeg as its
 * "core" and fail much later with an unhelpful error.
 */
async function fetchCore(base: string): Promise<CoreUrls> {
  const [coreResponse, wasmResponse] = await Promise.all([
    fetch(`${base}/ffmpeg-core.js`),
    fetch(`${base}/ffmpeg-core.wasm`),
  ]);

  if (!coreResponse.ok || !wasmResponse.ok) {
    throw new Error(`Core not available at ${base}`);
  }

  const coreSource = await coreResponse.text();
  if (coreSource.length < 1000 || /^\s*<(!doctype|html)/i.test(coreSource)) {
    throw new Error(`Core at ${base} is not a JavaScript bundle`);
  }

  const wasmBuffer = await wasmResponse.arrayBuffer();
  // wasm magic number: 00 61 73 6d
  const magic = new Uint8Array(wasmBuffer.slice(0, 4));
  if (magic[0] !== 0x00 || magic[1] !== 0x61 || magic[2] !== 0x73 || magic[3] !== 0x6d) {
    throw new Error(`Core at ${base} is not a WebAssembly module`);
  }

  return {
    coreURL: URL.createObjectURL(new Blob([coreSource], { type: 'text/javascript' })),
    wasmURL: URL.createObjectURL(new Blob([wasmBuffer], { type: 'application/wasm' })),
  };
}

/** Returns a loaded FFmpeg instance, loading it on first use. */
export async function getFFmpeg(onLoadProgress?: (message: string) => void): Promise<FFmpeg> {
  if (instance) return instance;
  if (loading) return loading;

  loading = (async () => {
    const ffmpeg = new FFmpeg();
    const failures: string[] = [];

    // Prefer the self-hosted copy; fall back to the CDN when it is absent.
    for (const base of [LOCAL_BASE, CDN_BASE]) {
      try {
        onLoadProgress?.(
          base === LOCAL_BASE ? 'Loading encoder…' : 'Downloading encoder (first run)…',
        );
        const urls = await fetchCore(base);
        if (import.meta.env.DEV) {
          // Encoder diagnostics are invaluable when an export misbehaves.
          ffmpeg.on('log', ({ message }) => console.debug('[ffmpeg]', message));
        }
        await ffmpeg.load(urls);
        URL.revokeObjectURL(urls.coreURL);
        URL.revokeObjectURL(urls.wasmURL);
        instance = ffmpeg;
        return ffmpeg;
      } catch (error) {
        failures.push(`${base}: ${(error as Error)?.message ?? 'unknown error'}`);
      }
    }

    throw new Error(failures.join(' — '));
  })();

  try {
    return await loading;
  } catch (error) {
    loading = null;
    throw error instanceof Error
      ? new Error(`Could not load the video encoder: ${error.message}`)
      : new Error('Could not load the video encoder.');
  }
}

export function isFFmpegLoaded(): boolean {
  return instance !== null;
}

/** Frees the wasm instance and its memory (called after a large export). */
export function releaseFFmpeg(): void {
  try {
    instance?.terminate();
  } catch {
    // Terminating a never-loaded instance is fine to ignore.
  }
  instance = null;
  loading = null;
}

/** Deletes files from the in-memory FS so repeated exports don't accumulate. */
export async function cleanupFiles(ffmpeg: FFmpeg, files: string[]): Promise<void> {
  for (const file of files) {
    try {
      await ffmpeg.deleteFile(file);
    } catch {
      // Already gone.
    }
  }
}
