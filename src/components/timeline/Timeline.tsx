import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from 'react';
import { Copy, Eye, EyeOff, Film, Plus, RotateCcw, Scissors, Trash2 } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { usePlayback } from '@/hooks/usePlayback';
import type { FrameCommands } from '@/hooks/useFrameCommands';
import { EmptyState } from '@/components/ui';
import { FrameCard } from './FrameCard';
import { FrameContextMenu, type ContextMenuItem } from './FrameContextMenu';
import { TimelineToolbar } from './TimelineToolbar';
import { cn } from '@/utils/cn';

const CARD_GAP = 8;
const BASE_CARD_WIDTH = 104;
const OVERSCAN = 4;

interface TimelineProps {
  commands: FrameCommands;
}

/**
 * The frame strip.
 *
 * Virtualised horizontally: only the cards inside the viewport (plus a small
 * overscan) are mounted, with spacers standing in for the rest. That keeps
 * scrolling smooth regardless of frame count and stops off-screen thumbnails
 * from ever being decoded.
 *
 * Reordering uses native drag & drop and understands multi-selection: dragging
 * any selected card moves the whole selection to the drop point.
 */
export function Timeline({ commands }: TimelineProps) {
  const frames = useProjectStore((state) => state.project.frames);
  const reorderFrames = useProjectStore((state) => state.reorderFrames);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const zoom = useUIStore((state) => state.timelineZoom);
  const search = useUIStore((state) => state.frameSearch.trim().toLowerCase());
  const { seek } = usePlayback();

  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; index: number } | null>(null);

  const cardWidth = Math.round(BASE_CARD_WIDTH * zoom);
  const stride = cardWidth + CARD_GAP;

  /* ------------------------------------------------------ virtualisation */

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const measure = () => setViewportWidth(element.clientWidth);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { startIndex, endIndex } = useMemo(() => {
    if (viewportWidth === 0) {
      return { startIndex: 0, endIndex: Math.min(frames.length, 20) };
    }
    const first = Math.max(0, Math.floor(scrollLeft / stride) - OVERSCAN);
    const last = Math.min(frames.length, Math.ceil((scrollLeft + viewportWidth) / stride) + OVERSCAN);
    return { startIndex: first, endIndex: last };
  }, [frames.length, scrollLeft, stride, viewportWidth]);

  const visibleFrames = frames.slice(startIndex, endIndex);

  // Keep the playhead card in view while playing / stepping.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    const left = currentFrameIndex * stride;
    const right = left + cardWidth;
    if (left < element.scrollLeft) {
      element.scrollTo({ left: left - CARD_GAP, behavior: 'smooth' });
    } else if (right > element.scrollLeft + element.clientWidth) {
      element.scrollTo({ left: right - element.clientWidth + CARD_GAP, behavior: 'smooth' });
    }
  }, [currentFrameIndex, stride, cardWidth]);

  /* ------------------------------------------------------------ handlers */

  const handleSelect = useCallback(
    (index: number, event: MouseEvent) => {
      const mode = event.shiftKey ? 'range' : event.ctrlKey || event.metaKey ? 'toggle' : 'replace';
      commands.selectAt(index, mode);
      if (mode === 'replace') seek(index);
    },
    [commands, seek],
  );

  const handleContextMenu = useCallback(
    (index: number, event: MouseEvent) => {
      event.preventDefault();
      if (!commands.selectedIds.includes(frames[index]?.id)) {
        commands.selectAt(index, 'replace');
      }
      setMenu({ x: event.clientX, y: event.clientY, index });
    },
    [commands, frames],
  );

  const handleDragStart = useCallback(
    (index: number, event: DragEvent) => {
      // Dragging an unselected card implicitly selects it first.
      if (!commands.selectedIds.includes(frames[index]?.id)) {
        commands.selectAt(index, 'replace');
      }
      setDragging(true);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    },
    [commands, frames],
  );

  /**
   * Drop position under the pointer.
   *
   * Measured against the inner track — its bounding rect already accounts for
   * both the scroll offset and the container's padding, so the computed index
   * always agrees with where the drop indicator is drawn.
   */
  const indexFromPointer = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return 0;
      const x = clientX - track.getBoundingClientRect().left;
      return Math.max(0, Math.min(frames.length, Math.round(x / stride)));
    },
    [frames.length, stride],
  );

  const handleDragOver = useCallback(
    (event: DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDropIndex(indexFromPointer(event.clientX));

      // Auto-scroll when dragging near an edge.
      const element = scrollRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const edge = 60;
      if (event.clientX - rect.left < edge) element.scrollLeft -= 18;
      else if (rect.right - event.clientX < edge) element.scrollLeft += 18;
    },
    [dragging, indexFromPointer],
  );

  const handleDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      const target = dropIndex ?? indexFromPointer(event.clientX);
      const indices = commands.selectedIds
        .map((id) => frames.findIndex((frame) => frame.id === id))
        .filter((index) => index >= 0);

      if (indices.length > 0) reorderFrames(indices, target);

      setDragging(false);
      setDropIndex(null);
    },
    [commands.selectedIds, dropIndex, frames, indexFromPointer, reorderFrames],
  );

  const handleDragEnd = useCallback(() => {
    setDragging(false);
    setDropIndex(null);
  }, []);

  /* ------------------------------------------------------------ rendering */

  const menuItems: Array<ContextMenuItem | 'separator'> = useMemo(() => {
    if (!menu) return [];
    const frame = frames[menu.index];
    return [
      {
        label: 'Duplicate',
        icon: <Copy />,
        shortcut: 'Ctrl+D',
        onSelect: () => commands.duplicate(),
      },
      { label: 'Copy', icon: <Copy />, shortcut: 'Ctrl+C', onSelect: () => commands.copy() },
      { label: 'Cut', icon: <Scissors />, shortcut: 'Ctrl+X', onSelect: () => commands.cut() },
      'separator',
      {
        label: 'Insert blank before',
        icon: <Plus />,
        onSelect: () => commands.insertBlank(menu.index),
      },
      {
        label: 'Insert blank after',
        icon: <Plus />,
        onSelect: () => commands.insertBlank(menu.index + 1),
      },
      'separator',
      {
        label: frame?.hidden ? 'Show frame' : 'Hide frame',
        icon: frame?.hidden ? <Eye /> : <EyeOff />,
        onSelect: () => commands.toggleHidden(),
      },
      {
        label: 'Reset adjustments',
        icon: <RotateCcw />,
        onSelect: () => commands.reset(),
      },
      'separator',
      {
        label: 'Delete',
        icon: <Trash2 />,
        shortcut: 'Del',
        danger: true,
        onSelect: () => commands.remove(),
      },
    ];
  }, [commands, frames, menu]);

  const selectedIdSet = useMemo(() => new Set(commands.selectedIds), [commands.selectedIds]);

  return (
    <section aria-label="Timeline" className="flex shrink-0 flex-col bg-track">
      <TimelineToolbar commands={commands} />

      {frames.length === 0 ? (
        <div className="flex h-40 items-center justify-center">
          <EmptyState
            compact
            icon={<Film />}
            title="Your timeline is empty"
            description="Import a ZIP archive or drop images into the window to get started."
          />
        </div>
      ) : (
        <div
          ref={scrollRef}
          role="listbox"
          aria-label="Frames"
          aria-multiselectable
          tabIndex={0}
          onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onDragLeave={() => setDropIndex(null)}
          className="relative h-40 overflow-x-auto overflow-y-hidden px-3 py-2.5 focus:outline-none"
        >
          <div ref={trackRef} className="relative flex h-full items-stretch" style={{ gap: CARD_GAP }}>
            {/* Leading spacer for the virtualised window */}
            {startIndex > 0 && (
              <div style={{ width: startIndex * stride - CARD_GAP }} aria-hidden className="shrink-0" />
            )}

            {visibleFrames.map((frame, offset) => {
              const index = startIndex + offset;
              const matches =
                search.length === 0 ||
                frame.name.toLowerCase().includes(search) ||
                frame.note.toLowerCase().includes(search) ||
                String(index + 1) === search;

              return (
                <FrameCard
                  key={frame.id}
                  frame={frame}
                  index={index}
                  width={cardWidth}
                  selected={selectedIdSet.has(frame.id)}
                  isCurrent={index === currentFrameIndex}
                  dimmed={!matches}
                  onSelect={handleSelect}
                  onDuplicate={(target) => {
                    commands.selectAt(target, 'replace');
                    commands.duplicate();
                  }}
                  onDelete={(target) => {
                    commands.selectAt(target, 'replace');
                    commands.remove();
                  }}
                  onContextMenu={handleContextMenu}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                />
              );
            })}

            {/* Trailing spacer */}
            {endIndex < frames.length && (
              <div
                style={{ width: (frames.length - endIndex) * stride - CARD_GAP }}
                aria-hidden
                className="shrink-0"
              />
            )}

            {/* Drop indicator */}
            {dropIndex !== null && (
              <div
                aria-hidden
                className={cn('pointer-events-none absolute top-0 bottom-0 w-0.5 rounded-full bg-accent')}
                style={{ left: dropIndex * stride - CARD_GAP / 2 }}
              />
            )}
          </div>
        </div>
      )}

      {menu && (
        <FrameContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      )}
    </section>
  );
}
