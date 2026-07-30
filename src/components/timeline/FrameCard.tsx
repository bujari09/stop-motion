import { memo, useMemo, type DragEvent, type MouseEvent } from 'react';
import { Copy, EyeOff, StickyNote, Trash2, Video } from 'lucide-react';
import type { Frame } from '@/types';
import { useThumbnail } from '@/hooks/useThumbnail';
import { useInViewport } from '@/hooks/useInViewport';
import { IconButton } from '@/components/ui';
import { formatDuration } from '@/utils/format';
import { cn } from '@/utils/cn';

export interface FrameCardProps {
  frame: Frame;
  index: number;
  width: number;
  selected: boolean;
  isCurrent: boolean;
  dimmed: boolean;
  onSelect: (index: number, event: MouseEvent) => void;
  onDuplicate: (index: number) => void;
  onDelete: (index: number) => void;
  onContextMenu: (index: number, event: MouseEvent) => void;
  onDragStart: (index: number, event: DragEvent) => void;
  onDragEnd: () => void;
}

/**
 * One frame on the timeline.
 *
 * The thumbnail is decoded once per *asset* and the frame's own adjustments are
 * layered on with CSS, so previewing a colour change or a rotation costs nothing
 * — no re-decode, no canvas work. Memoised, because a 60-frame timeline would
 * otherwise re-render entirely on every playhead move.
 */
function FrameCardComponent({
  frame,
  index,
  width,
  selected,
  isCurrent,
  dimmed,
  onSelect,
  onDuplicate,
  onDelete,
  onContextMenu,
  onDragStart,
  onDragEnd,
}: FrameCardProps) {
  const [ref, visible] = useInViewport<HTMLDivElement>('400px');
  const thumbnail = useThumbnail(frame.assetId, visible);

  const imageStyle = useMemo(() => {
    const { filters, transform } = frame;
    const filterParts = [
      filters.brightness !== 100 && `brightness(${filters.brightness}%)`,
      filters.contrast !== 100 && `contrast(${filters.contrast}%)`,
      filters.saturation !== 100 && `saturate(${filters.saturation}%)`,
      filters.grayscale > 0 && `grayscale(${filters.grayscale}%)`,
      filters.sepia > 0 && `sepia(${filters.sepia}%)`,
      filters.blur > 0 && `blur(${Math.min(6, filters.blur / 3)}px)`,
    ].filter(Boolean) as string[];

    return {
      filter: filterParts.length ? filterParts.join(' ') : undefined,
      opacity: filters.opacity / 100,
      transform: [
        `rotate(${transform.rotation}deg)`,
        `scaleX(${transform.flipH ? -1 : 1})`,
        `scaleY(${transform.flipV ? -1 : 1})`,
      ].join(' '),
    };
  }, [frame]);

  return (
    <div
      ref={ref}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      draggable
      onDragStart={(event) => onDragStart(index, event)}
      onDragEnd={onDragEnd}
      onClick={(event) => onSelect(index, event)}
      onContextMenu={(event) => onContextMenu(index, event)}
      style={{ width }}
      className={cn(
        'group relative flex shrink-0 cursor-pointer flex-col overflow-hidden rounded-md border',
        'bg-surface-2 transition-[border-color,box-shadow,opacity] duration-150 select-none',
        selected ? 'border-accent' : 'border-line hover:border-line',
        isCurrent && 'ring-2 ring-accent ring-offset-1 ring-offset-track',
        dimmed && 'opacity-35',
        frame.hidden && 'opacity-45',
      )}
    >
      {/* Thumbnail ------------------------------------------------------- */}
      <div className="checkerboard relative flex-1 overflow-hidden bg-canvas">
        {frame.assetId ? (
          thumbnail ? (
            <img
              src={thumbnail}
              alt=""
              draggable={false}
              loading="lazy"
              decoding="async"
              style={imageStyle}
              className="no-drag size-full object-cover"
            />
          ) : (
            <div className="size-full animate-pulse bg-surface-3/40" />
          )
        ) : (
          <div className="size-full" style={{ backgroundColor: frame.blankColor }} />
        )}

        {/* Hover actions ------------------------------------------------- */}
        <div
          className={cn(
            'absolute top-1 right-1 flex gap-0.5 opacity-0 transition-opacity',
            'group-hover:opacity-100 focus-within:opacity-100',
          )}
        >
          <IconButton
            label="Duplicate frame"
            icon={<Copy />}
            size="xs"
            variant="solid"
            showTooltip={false}
            onClick={(event) => {
              event.stopPropagation();
              onDuplicate(index);
            }}
          />
          <IconButton
            label="Delete frame"
            icon={<Trash2 />}
            size="xs"
            variant="solid"
            showTooltip={false}
            className="hover:bg-danger hover:text-white"
            onClick={(event) => {
              event.stopPropagation();
              onDelete(index);
            }}
          />
        </div>

        {/* Badges -------------------------------------------------------- */}
        <div className="absolute bottom-1 left-1 flex gap-1">
          {frame.source === 'video' && (
            <span
              title="Video clip"
              className="flex size-4 items-center justify-center rounded-xs bg-black/60 text-info"
            >
              <Video className="size-2.5" />
            </span>
          )}
          {frame.note && (
            <span
              title={frame.note}
              className="flex size-4 items-center justify-center rounded-xs bg-black/60 text-warning"
            >
              <StickyNote className="size-2.5" />
            </span>
          )}
          {frame.hidden && (
            <span
              title="Hidden — excluded from playback and export"
              className="flex size-4 items-center justify-center rounded-xs bg-black/60 text-muted"
            >
              <EyeOff className="size-2.5" />
            </span>
          )}
          {frame.effect.type !== 'none' && (
            <span className="rounded-xs bg-black/60 px-1 text-[9px] font-medium text-info uppercase">
              fx
            </span>
          )}
        </div>
      </div>

      {/* Footer ---------------------------------------------------------- */}
      <div
        className={cn(
          'flex items-center justify-between gap-1 px-1.5 py-1 text-[10px] tabular-nums',
          selected ? 'bg-accent-soft text-fg' : 'bg-surface-2 text-faint',
        )}
      >
        <span className="font-mono font-medium">{index + 1}</span>
        <span className="truncate font-mono">{formatDuration(frame.durationMs)}</span>
      </div>
    </div>
  );
}

export const FrameCard = memo(FrameCardComponent);
