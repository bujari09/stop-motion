import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { onPlayheadTick, playhead } from '@/store/playhead';
import { assetStore } from '@/services/assetStore';
import { videoSource } from '@/services/videoSource';
import { renderScene } from '@/services/renderer';
import { buildScene } from '@/services/scene';
import { useResizeObserver } from '@/hooks/useResizeObserver';
import { cn } from '@/utils/cn';
import { TextOverlay } from './TextOverlay';

/**
 * The live preview surface.
 *
 * Drawing is driven by the playhead tick rather than React state, so playback
 * costs zero re-renders. Bitmaps come from the preview cache; a cache miss
 * schedules a decode and re-draws when it lands, which keeps the first paint
 * immediate instead of blocking on a full-resolution image.
 *
 * Frames ahead of the playhead are warmed in the background so playback does
 * not stall on the first pass through the timeline.
 */
export function PreviewCanvas({ className }: { className?: string }) {
  const project = useProjectStore((state) => state.project);
  const [containerRef, size] = useResizeObserver<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const projectRef = useRef(project);
  const pendingRef = useRef(new Set<string>());
  const rafRef = useRef<number | null>(null);
  /** Whether anything has been painted yet — gates the anti-flash skip below. */
  const hasPaintedRef = useRef(false);
  /** Assets that could not be decoded; never waited on, never retried. */
  const failedRef = useRef(new Set<string>());

  projectRef.current = project;

  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const isPlaying = useUIStore((state) => state.isPlaying);
  const speed = useUIStore((state) => state.speed);
  const onionEnabled = project.settings.onionSkin.enabled;

  // Entrance animations only play back live; a paused preview shows the final
  // text so it stays visible while being written and positioned. Read through a
  // ref because `draw` runs off the imperative playhead tick, not React state.
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // The canvas' on-screen box, computed the same way `draw` sizes the canvas.
  // Sharing this with the text overlay is what keeps the drag boxes aligned to
  // the painted text.
  const display = useMemo(() => {
    if (!size.width || !size.height) return { width: 0, height: 0 };
    const ratio = project.settings.width / project.settings.height;
    const width = Math.min(size.width, size.height * ratio);
    return { width, height: width / ratio };
  }, [size.width, size.height, project.settings.width, project.settings.height]);

  // Indirection so the bitmap resolver can request a redraw without depending on
  // the (later declared) scheduler.
  const requestRedrawRef = useRef<() => void>(() => undefined);

  /** Cache-first bitmap lookup; misses are decoded in the background. */
  const resolveBitmap = useCallback((assetId: string | null): CanvasImageSource | null => {
    if (!assetId || failedRef.current.has(assetId)) return null;

    // Video clips draw the live element (positioned by `syncActiveVideo`), with
    // the poster as a fallback until the first frame decodes.
    if (assetStore.getMeta(assetId)?.kind === 'video') {
      const element = videoSource.peek(assetId);
      if (element) return element;
      const poster = assetStore.peekPreviewBitmap(assetId);
      if (poster) return poster;
      if (!pendingRef.current.has(assetId)) {
        pendingRef.current.add(assetId);
        void assetStore.getPreviewBitmap(assetId).then(() => {
          pendingRef.current.delete(assetId);
          requestRedrawRef.current();
        });
      }
      return null;
    }

    const cached = assetStore.peekPreviewBitmap(assetId);
    if (cached) return cached;

    if (!pendingRef.current.has(assetId)) {
      pendingRef.current.add(assetId);
      void assetStore.getPreviewBitmap(assetId).then((bitmap) => {
        pendingRef.current.delete(assetId);
        if (bitmap) {
          requestRedrawRef.current();
        } else {
          // Missing or undecodable (e.g. a project opened without its assets).
          // Remember it so we neither retry nor stall the preview forever.
          failedRef.current.add(assetId);
          requestRedrawRef.current();
        }
      });
    }
    return null;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const currentProject = projectRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

    const currentFrame = currentProject.frames[playhead.index];

    // Position the live video for the clip under the playhead (and pause any
    // other video). Done before drawing so `resolveBitmap` returns a ready frame.
    if (currentFrame?.source === 'video' && currentFrame.assetId) {
      const timeSec = (currentFrame.trimStartMs ?? 0) / 1000 + playhead.elapsed / 1000;
      videoSource.syncToTime(currentFrame.assetId, timeSec, isPlayingRef.current, speedRef.current);
      videoSource.pauseExcept(currentFrame.assetId);
    } else {
      videoSource.pauseExcept(null);
    }

    // If the frame's image hasn't been decoded yet, keep the previous painting
    // on screen rather than flashing the empty background. `resolveBitmap`
    // kicks off the decode and asks for a redraw when it lands.
    if (
      currentFrame?.assetId &&
      hasPaintedRef.current &&
      !failedRef.current.has(currentFrame.assetId) &&
      !resolveBitmap(currentFrame.assetId)
    ) {
      return;
    }

    const { width: projectWidth, height: projectHeight } = currentProject.settings;
    const ratio = projectWidth / projectHeight;

    // Fit the project's aspect ratio inside the available space.
    const displayWidth = Math.min(size.width, size.height * ratio);
    const displayHeight = displayWidth / ratio;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(displayWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(displayHeight * dpr));

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${displayHeight}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderScene(
      ctx,
      pixelWidth,
      pixelHeight,
      buildScene({
        project: currentProject,
        frameIndex: playhead.index,
        elapsedMs: playhead.elapsed,
        getBitmap: resolveBitmap,
        onionSkin: true,
        overlays: true,
        animateText: isPlayingRef.current,
        // The watermark is always an image asset, so its resolved source is an
        // ImageBitmap; narrow it for the watermark-specific draw path.
        watermarkBitmap: currentProject.settings.watermark.assetId
          ? (resolveBitmap(currentProject.settings.watermark.assetId) as ImageBitmap | null)
          : null,
      }),
    );

    hasPaintedRef.current = true;
  }, [resolveBitmap, size.height, size.width]);

  /** Coalesces redraw requests triggered outside the playback loop. */
  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      draw();
    });
  }, [draw]);

  requestRedrawRef.current = scheduleDraw;

  // Redraw on any document / layout / playhead-index change, and when playback
  // starts or stops (that flips text between animated and final state).
  useEffect(() => {
    scheduleDraw();
  }, [scheduleDraw, project, currentFrameIndex, size.width, size.height, isPlaying]);

  // Redraw on every playback tick (sub-frame progress drives the effects).
  useEffect(() => onPlayheadTick(() => draw()), [draw]);

  // A video repaints the canvas whenever it decodes/finishes a seek; pause every
  // element when the preview unmounts so no audio/decoding lingers.
  useEffect(() => {
    videoSource.onFrame(() => scheduleDraw());
    return () => {
      videoSource.onFrame(null);
      videoSource.pauseAll();
    };
  }, [scheduleDraw]);

  // Opening another project may reuse asset ids that are now available again.
  useEffect(() => {
    failedRef.current.clear();
  }, [project.id]);

  // Warm the next few frames so playback does not stutter on first pass.
  useEffect(() => {
    const ids = project.frames
      .slice(currentFrameIndex, currentFrameIndex + (onionEnabled ? 6 : 4))
      .map((frame) => frame.assetId)
      .filter((id): id is string => Boolean(id));

    if (ids.length) void assetStore.preload(ids);
  }, [project.frames, currentFrameIndex, onionEnabled]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        // Must clear the handle too: a cancelled-but-non-null ref would make
        // `scheduleDraw` think a redraw is already pending forever.
        rafRef.current = null;
      }
    },
    [],
  );

  return (
    // Absolutely positioned on purpose: the measured box must not be sized by
    // the canvas it contains, or the two feed back into each other and the
    // preview collapses.
    <div
      ref={containerRef}
      className={cn('absolute inset-0 flex items-center justify-center overflow-hidden', className)}
    >
      <div
        className="relative"
        style={display.width > 0 ? { width: display.width, height: display.height } : undefined}
      >
        <canvas
          ref={canvasRef}
          className="checkerboard block rounded-sm shadow-2xl shadow-black/40"
          aria-label="Preview"
        />
        <TextOverlay displayWidth={display.width} displayHeight={display.height} />
      </div>
    </div>
  );
}
