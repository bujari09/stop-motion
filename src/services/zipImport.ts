import JSZip from 'jszip';
import type { Frame } from '@/types';
import { createFrame, frameDurationForFps } from '@/utils/factories';
import { MAX_FRAMES } from '@/utils/constants';
import { baseName, naturalComparePaths } from '@/utils/naturalSort';
import { isSupportedImage, mimeFromExtension } from '@/utils/file';
import { assetStore } from './assetStore';

export interface ImportOptions {
  /** Frames per second used to seed each frame's duration. */
  fps: number;
  /** Hard cap on imported images. */
  max?: number;
  onProgress?: (progress: number, message: string) => void;
  signal?: AbortSignal;
}

export interface ImportResult {
  frames: Frame[];
  /** Entries that were ignored because they are not supported images. */
  skipped: string[];
  /** True when the archive held more images than `max`. */
  truncated: boolean;
  totalFound: number;
}

/** Directory entries and macOS resource-fork junk are never real frames. */
function isJunk(path: string): boolean {
  const name = baseName(path);
  return (
    path.startsWith('__MACOSX/') ||
    path.includes('/__MACOSX/') ||
    name.startsWith('._') ||
    name === '.DS_Store' ||
    name === 'Thumbs.db'
  );
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Import cancelled', 'AbortError');
}

/**
 * Extracts every supported image from a ZIP archive, sorted naturally
 * (`frame2.jpg` before `frame10.jpg`), and registers each one as an asset.
 */
export async function importZipArchive(
  file: File | Blob,
  { fps, max = MAX_FRAMES, onProgress, signal }: ImportOptions,
): Promise<ImportResult> {
  onProgress?.(0.02, 'Reading archive…');

  const zip = await JSZip.loadAsync(file);
  assertNotAborted(signal);

  const skipped: string[] = [];
  const candidates: JSZip.JSZipObject[] = [];

  zip.forEach((path, entry) => {
    if (entry.dir || isJunk(path)) return;
    if (isSupportedImage(path)) {
      candidates.push(entry);
    } else {
      skipped.push(baseName(path));
    }
  });

  candidates.sort((a, b) => naturalComparePaths(a.name, b.name));

  const totalFound = candidates.length;
  const selected = candidates.slice(0, max);
  const duration = frameDurationForFps(fps);
  const frames: Frame[] = [];

  for (let index = 0; index < selected.length; index += 1) {
    assertNotAborted(signal);
    const entry = selected[index];
    const name = baseName(entry.name);

    onProgress?.(0.05 + (index / Math.max(1, selected.length)) * 0.9, `Importing ${name}`);

    try {
      const raw = await entry.async('blob');
      // JSZip returns blobs without a MIME type; canvas decoding needs one.
      const blob = raw.type ? raw : new Blob([raw], { type: mimeFromExtension(name) });
      const meta = await assetStore.add(blob, { name, kind: 'image' });

      frames.push(
        createFrame({
          assetId: meta.id,
          name: name.replace(/\.[^.]+$/, ''),
          durationMs: duration,
        }),
      );
    } catch {
      skipped.push(name);
    }
  }

  onProgress?.(1, `Imported ${frames.length} frames`);

  return {
    frames,
    skipped,
    truncated: totalFound > selected.length,
    totalFound,
  };
}

/** Imports loose image files (drag & drop, "Add images" button). */
export async function importImageFiles(
  files: File[],
  { fps, max = MAX_FRAMES, onProgress, signal }: ImportOptions,
): Promise<ImportResult> {
  const skipped: string[] = [];
  const supported = files.filter((file) => {
    if (isSupportedImage(file.name)) return true;
    skipped.push(file.name);
    return false;
  });

  supported.sort((a, b) => naturalComparePaths(a.name, b.name));

  const selected = supported.slice(0, max);
  const duration = frameDurationForFps(fps);
  const frames: Frame[] = [];

  for (let index = 0; index < selected.length; index += 1) {
    assertNotAborted(signal);
    const file = selected[index];
    onProgress?.((index + 1) / Math.max(1, selected.length), `Importing ${file.name}`);

    try {
      const blob = file.type ? file : new Blob([file], { type: mimeFromExtension(file.name) });
      const meta = await assetStore.add(blob, { name: file.name, kind: 'image' });
      frames.push(
        createFrame({
          assetId: meta.id,
          name: file.name.replace(/\.[^.]+$/, ''),
          durationMs: duration,
        }),
      );
    } catch {
      skipped.push(file.name);
    }
  }

  return {
    frames,
    skipped,
    truncated: supported.length > selected.length,
    totalFound: supported.length,
  };
}
