import {
  ArrowLeftRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Magnet,
  Plus,
  Search,
  Shuffle,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useProjectStore, getTotalDuration } from '@/store/projectStore';
import type { FrameCommands } from '@/hooks/useFrameCommands';
import { IconButton, TextInput } from '@/components/ui';
import { formatTimecode, pluralize } from '@/utils/format';
import { cn } from '@/utils/cn';

interface TimelineToolbarProps {
  commands: FrameCommands;
}

/** Header strip above the timeline: stats, search, frame operations, zoom. */
export function TimelineToolbar({ commands }: TimelineToolbarProps) {
  const frames = useProjectStore((state) => state.project.frames);
  const zoom = useUIStore((state) => state.timelineZoom);
  const setZoom = useUIStore((state) => state.setTimelineZoom);
  const search = useUIStore((state) => state.frameSearch);
  const setSearch = useUIStore((state) => state.setFrameSearch);
  const snap = useUIStore((state) => state.snapEnabled);
  const setSnap = useUIStore((state) => state.setSnapEnabled);

  const selectedCount = commands.selectedIds.length;
  const anyHidden = commands.selectedFrames.some((frame) => frame.hidden);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line bg-surface px-3 py-1.5">
      <h2 className="text-[11px] font-semibold tracking-wider text-muted uppercase">Timeline</h2>

      <span className="rounded-xs bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-faint">
        {pluralize(frames.length, 'frame')} · {formatTimecode(getTotalDuration(frames))}
      </span>

      {selectedCount > 0 && (
        <span className="rounded-xs bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-fg">
          {selectedCount} selected
        </span>
      )}

      <div className="mx-1 h-4 w-px bg-line" />

      {/* Frame operations ------------------------------------------------ */}
      <div className="flex items-center gap-0.5">
        <IconButton
          label="Insert blank frame"
          shortcut="B"
          icon={<Plus />}
          onClick={() => commands.insertBlank()}
          tooltipSide="top"
        />
        <IconButton
          label="Duplicate"
          shortcut="Ctrl+D"
          icon={<Copy />}
          onClick={() => commands.duplicate()}
          disabled={commands.targetIds.length === 0}
          tooltipSide="top"
        />
        <IconButton
          label="Paste frames"
          shortcut="Ctrl+V"
          icon={<ClipboardPaste />}
          onClick={() => commands.paste()}
          disabled={commands.clipboardSize === 0}
          tooltipSide="top"
        />
        <IconButton
          label={anyHidden ? 'Show frames' : 'Hide frames'}
          icon={anyHidden ? <Eye /> : <EyeOff />}
          onClick={() => commands.toggleHidden()}
          disabled={commands.targetIds.length === 0}
          tooltipSide="top"
        />
        <IconButton
          label="Delete"
          shortcut="Del"
          icon={<Trash2 />}
          variant="danger"
          onClick={() => commands.remove()}
          disabled={commands.targetIds.length === 0}
          tooltipSide="top"
        />
      </div>

      <div className="mx-1 h-4 w-px bg-line" />

      <div className="flex items-center gap-0.5">
        <IconButton
          label="Reverse order"
          icon={<ArrowLeftRight />}
          onClick={commands.reverse}
          disabled={frames.length < 2}
          tooltipSide="top"
        />
        <IconButton
          label="Shuffle order"
          icon={<Shuffle />}
          onClick={commands.shuffle}
          disabled={frames.length < 2}
          tooltipSide="top"
        />
      </div>

      <div className="flex-1" />

      {/* Search ---------------------------------------------------------- */}
      <div className="relative w-44">
        <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-faint" />
        <TextInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Find frames…"
          aria-label="Search frames by name or note"
          className="h-7 pl-7 text-xs"
        />
      </div>

      <IconButton
        label={
          snap
            ? 'Snapping on — durations quantise to whole frames'
            : 'Snapping off — free frame durations'
        }
        icon={<Magnet />}
        active={snap}
        onClick={() => setSnap(!snap)}
        tooltipSide="top"
      />

      {/* Zoom ------------------------------------------------------------ */}
      <div className={cn('flex items-center gap-0.5 rounded-sm bg-surface-2 p-0.5')}>
        <IconButton
          label="Zoom out"
          icon={<ZoomOut />}
          size="xs"
          onClick={() => setZoom(zoom - 0.25)}
          disabled={zoom <= 0.5}
          tooltipSide="top"
        />
        <span className="w-9 text-center font-mono text-[10px] text-faint tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <IconButton
          label="Zoom in"
          icon={<ZoomIn />}
          size="xs"
          onClick={() => setZoom(zoom + 0.25)}
          disabled={zoom >= 2.5}
          tooltipSide="top"
        />
      </div>
    </div>
  );
}
