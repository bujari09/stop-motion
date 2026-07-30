import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { TextLayer } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { isTextVisible } from '@/services/scene';
import { clamp } from '@/utils/math';
import { cn } from '@/utils/cn';

/**
 * Direct-manipulation layer over the preview canvas.
 *
 * The canvas paints the real text/emoji; these are transparent boxes on top that
 * mirror the renderer's geometry so you can grab a caption and move it, drag a
 * corner to resize, or the top handle to rotate — anywhere on the frame.
 *
 * Dragging is tracked on the window (listeners attached on pointer-down), not on
 * the little hit box, so a fast drag never "escapes" the element and the clip
 * follows the cursor into any corner. Double-clicking empty space drops new text.
 */

const measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const measureCtx = measureCanvas?.getContext('2d') ?? null;

/** Handles are sized generously so they're easy to grab, even for small text. */
const HANDLE = 16;
const MIN_HIT = 28;

function fontString(layer: TextLayer, sizePx: number): string {
  const weight = layer.bold ? '700' : '400';
  const style = layer.italic ? 'italic' : 'normal';
  return `${style} ${weight} ${sizePx.toFixed(1)}px ${layer.fontFamily}`;
}

type Mode = 'move' | 'resize' | 'rotate';

interface TextOverlayProps {
  /** On-screen size of the canvas, in CSS pixels. */
  displayWidth: number;
  displayHeight: number;
}

export function TextOverlay({ displayWidth, displayHeight }: TextOverlayProps) {
  const texts = useProjectStore((state) => state.project.texts);
  const frames = useProjectStore((state) => state.project.frames);
  const projectWidth = useProjectStore((state) => state.project.settings.width);
  const frameCount = frames.length;
  const addText = useProjectStore((state) => state.addText);
  const updateText = useProjectStore((state) => state.updateText);

  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const isPlaying = useUIStore((state) => state.isPlaying);
  const selection = useUIStore((state) => state.selection);
  const select = useUIStore((state) => state.select);
  const selectedId = selection.kind === 'text' ? selection.id : null;

  const rootRef = useRef<HTMLDivElement>(null);
  /** True while a window-tracked drag is in flight, so it can't start twice. */
  const draggingRef = useRef(false);

  // Nothing to place yet, or the handles would only get in the way of playback.
  if (displayWidth <= 0 || displayHeight <= 0 || isPlaying) return null;

  const scale = displayWidth / projectWidth;

  const visible = texts.filter((layer) => isTextVisible(layer, frames, currentFrameIndex));

  /**
   * Starts a drag. Movement and release are handled on the window, which is what
   * makes the whole viewport track the cursor once you've pressed down.
   */
  const beginDrag = (event: ReactPointerEvent, layer: TextLayer, mode: Mode) => {
    event.stopPropagation();
    event.preventDefault();
    if (draggingRef.current) return;
    draggingRef.current = true;
    select({ kind: 'text', id: layer.id });

    const rect = rootRef.current?.getBoundingClientRect();
    const anchorX = (rect?.left ?? 0) + layer.x * displayWidth;
    const anchorY = (rect?.top ?? 0) + layer.y * displayHeight;

    const start = {
      clientX: event.clientX,
      clientY: event.clientY,
      x: layer.x,
      y: layer.y,
      fontSize: layer.fontSize,
      rotation: layer.rotation,
      dist: Math.hypot(event.clientX - anchorX, event.clientY - anchorY),
      angle: Math.atan2(event.clientY - anchorY, event.clientX - anchorX),
    };
    const key = `text:${layer.id}:${mode}`;

    const onMove = (e: PointerEvent) => {
      if (mode === 'move') {
        const x = clamp(start.x + (e.clientX - start.clientX) / displayWidth, 0, 1);
        const y = clamp(start.y + (e.clientY - start.clientY) / displayHeight, 0, 1);
        updateText(layer.id, { x, y }, { historyKey: key });
      } else if (mode === 'resize') {
        const dist = Math.hypot(e.clientX - anchorX, e.clientY - anchorY);
        const fontSize = clamp(Math.round((start.fontSize * dist) / Math.max(8, start.dist)), 8, 800);
        updateText(layer.id, { fontSize }, { historyKey: key });
      } else {
        const angle = Math.atan2(e.clientY - anchorY, e.clientX - anchorX);
        let rotation = Math.round(start.rotation + ((angle - start.angle) * 180) / Math.PI);
        for (const snap of [-180, -90, 0, 90, 180]) {
          if (Math.abs(rotation - snap) <= 4) rotation = snap;
        }
        updateText(layer.id, { rotation }, { historyKey: key });
      }
    };

    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const addHere = (event: { clientX: number; clientY: number }) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    const id = addText({ x, y, align: 'center', endFrame: frameCount > 0 ? frameCount - 1 : null });
    select({ kind: 'text', id });
  };

  return (
    <div
      ref={rootRef}
      className="absolute inset-0"
      title="Double-click to add text · drag to move"
      onDoubleClick={addHere}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) select({ kind: 'none' });
      }}
    >
      {visible.map((layer) => {
        const sizePx = layer.fontSize * scale;
        const lineHeight = sizePx * 1.22;
        const lines = layer.content.split('\n');

        let widest: number;
        if (measureCtx) {
          measureCtx.font = fontString(layer, sizePx);
          widest = lines.reduce(
            (max, line) => Math.max(max, measureCtx.measureText(line || ' ').width),
            0,
          );
        } else {
          const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
          widest = longest * sizePx * 0.6;
        }

        const padding = layer.backgroundEnabled ? layer.backgroundPadding * scale : 0;
        const boxWidth = Math.max(MIN_HIT, widest + padding * 2);
        const boxHeight = Math.max(MIN_HIT, lineHeight * Math.max(1, lines.length) + padding * 2);
        const boxLeft =
          layer.align === 'center' ? -boxWidth / 2 : layer.align === 'right' ? -boxWidth : 0;
        const boxTop = -boxHeight / 2;

        const active = layer.id === selectedId;

        return (
          <div
            key={layer.id}
            className="absolute"
            style={{
              left: layer.x * displayWidth,
              top: layer.y * displayHeight,
              width: 0,
              height: 0,
              transform: `rotate(${layer.rotation}deg)`,
              transformOrigin: '0 0',
            }}
          >
            {/* Body — drag to move */}
            <div
              role="button"
              tabIndex={-1}
              aria-label={`Move ${layer.content.split('\n')[0] || 'text'}`}
              onPointerDown={(event) => beginDrag(event, layer, 'move')}
              onDoubleClick={(event) => event.stopPropagation()}
              className={cn(
                'absolute cursor-move touch-none rounded-xs border-2 transition-colors',
                active
                  ? 'border-dashed border-accent bg-accent/5'
                  : 'border-transparent hover:border-accent/60 hover:bg-accent/5',
              )}
              style={{ left: boxLeft, top: boxTop, width: boxWidth, height: boxHeight }}
            />

            {active && (
              <>
                {/* Rotate handle — above the box */}
                <div
                  role="button"
                  tabIndex={-1}
                  aria-label="Rotate text"
                  onPointerDown={(event) => beginDrag(event, layer, 'rotate')}
                  className="absolute grid touch-none place-items-center rounded-full border border-accent bg-surface text-accent shadow"
                  style={{
                    left: -HANDLE / 2,
                    top: boxTop - HANDLE - 14,
                    width: HANDLE,
                    height: HANDLE,
                    cursor: 'grab',
                  }}
                >
                  <span className="text-[9px] leading-none">⟳</span>
                </div>

                {/* Resize handle — bottom-right corner */}
                <div
                  role="button"
                  tabIndex={-1}
                  aria-label="Resize text"
                  onPointerDown={(event) => beginDrag(event, layer, 'resize')}
                  className="absolute touch-none rounded-full border border-accent bg-surface shadow"
                  style={{
                    left: boxLeft + boxWidth - HANDLE / 2,
                    top: boxTop + boxHeight - HANDLE / 2,
                    width: HANDLE,
                    height: HANDLE,
                    cursor: 'nwse-resize',
                  }}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
