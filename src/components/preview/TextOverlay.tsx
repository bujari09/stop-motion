import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { TextLayer } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { clamp } from '@/utils/math';
import { cn } from '@/utils/cn';

/**
 * Interactive layer that sits on top of the preview canvas so text can be
 * placed and moved directly, anywhere on the frame — drag a caption to
 * reposition it, or double-click an empty spot to drop a new one. The canvas
 * still paints the actual text; these are transparent hit boxes that mirror the
 * renderer's geometry, which is what keeps drag and render pixel-aligned.
 */

const measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const measureCtx = measureCanvas?.getContext('2d') ?? null;

function fontString(layer: TextLayer, sizePx: number): string {
  const weight = layer.bold ? '700' : '400';
  const style = layer.italic ? 'italic' : 'normal';
  return `${style} ${weight} ${sizePx.toFixed(1)}px ${layer.fontFamily}`;
}

interface DragState {
  id: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
}

interface TextOverlayProps {
  /** On-screen size of the canvas, in CSS pixels. */
  displayWidth: number;
  displayHeight: number;
}

export function TextOverlay({ displayWidth, displayHeight }: TextOverlayProps) {
  const texts = useProjectStore((state) => state.project.texts);
  const projectWidth = useProjectStore((state) => state.project.settings.width);
  const frameCount = useProjectStore((state) => state.project.frames.length);
  const addText = useProjectStore((state) => state.addText);
  const updateText = useProjectStore((state) => state.updateText);

  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const isPlaying = useUIStore((state) => state.isPlaying);
  const selection = useUIStore((state) => state.selection);
  const select = useUIStore((state) => state.select);
  const selectedId = selection.kind === 'text' ? selection.id : null;

  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  // Nothing to place yet, or the box would only get in the way during playback.
  if (displayWidth <= 0 || displayHeight <= 0 || isPlaying) return null;

  const scale = displayWidth / projectWidth;

  const visible = texts.filter(
    (layer) =>
      layer.visible &&
      currentFrameIndex >= layer.startFrame &&
      (layer.endFrame === null || currentFrameIndex <= layer.endFrame),
  );

  const handlePointerDown = (event: ReactPointerEvent, layer: TextLayer) => {
    event.stopPropagation();
    event.preventDefault();
    select({ kind: 'text', id: layer.id });
    dragRef.current = {
      id: layer.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: layer.x,
      startY: layer.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const x = clamp(drag.startX + (event.clientX - drag.startClientX) / displayWidth, 0, 1);
    const y = clamp(drag.startY + (event.clientY - drag.startClientY) / displayHeight, 0, 1);
    updateText(drag.id, { x, y }, { historyKey: `text:${drag.id}:drag` });
  };

  const endDrag = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer already released */
    }
    dragRef.current = null;
  };

  const handleAddHere = (event: { clientX: number; clientY: number }) => {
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
      onDoubleClick={handleAddHere}
      onPointerDown={(event) => {
        // A click on the empty canvas (not a text box) clears the selection.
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
          widest = lines.reduce((max, line) => Math.max(max, measureCtx.measureText(line || ' ').width), 0);
        } else {
          const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
          widest = longest * sizePx * 0.6;
        }

        const padding = layer.backgroundEnabled ? layer.backgroundPadding * scale : 0;
        const boxWidth = Math.max(sizePx * 0.6, widest + padding * 2);
        const boxHeight = lineHeight * Math.max(1, lines.length) + padding * 2;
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
            <div
              role="button"
              tabIndex={-1}
              aria-label={`Move text: ${layer.content.split('\n')[0] || 'empty layer'}`}
              onPointerDown={(event) => handlePointerDown(event, layer)}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={(event) => event.stopPropagation()}
              className={cn(
                'absolute rounded-xs border transition-colors touch-none',
                active
                  ? 'cursor-move border-accent bg-accent-soft/10'
                  : 'cursor-move border-transparent hover:border-accent/60',
              )}
              style={{ left: boxLeft, top: boxTop, width: boxWidth, height: boxHeight }}
            />
          </div>
        );
      })}
    </div>
  );
}
