import { Cloud, HardDrive, Info } from 'lucide-react';
import { getTotalDuration, useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { formatRelativeTime, formatTimecode, pluralize } from '@/utils/format';

/** Thin footer with document stats and autosave state. */
export function StatusBar() {
  const frames = useProjectStore((state) => state.project.frames);
  const dirty = useProjectStore((state) => state.dirty);
  const lastSavedAt = useProjectStore((state) => state.lastSavedAt);
  const selection = useUIStore((state) => state.selection);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);

  const selectedCount = selection.kind === 'frames' ? selection.ids.length : 0;

  return (
    <footer className="flex h-6 shrink-0 items-center gap-3 overflow-hidden border-t border-line bg-surface px-3 text-[10px] text-faint">
      <span className="flex shrink-0 items-center gap-1.5">
        <Info className="size-3" />
        {pluralize(frames.length, 'frame')} · {formatTimecode(getTotalDuration(frames))}
      </span>

      {frames.length > 0 && (
        <span className="font-mono">
          Playhead {currentFrameIndex + 1}/{frames.length}
        </span>
      )}

      {selectedCount > 0 && <span className="font-mono">{selectedCount} selected</span>}

      <span className="flex-1" />

      <span className="hidden shrink-0 items-center gap-1.5 md:flex">
        <HardDrive className="size-3" />
        Local only — nothing leaves your device
      </span>

      <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <Cloud className="size-3" />
        {dirty
          ? 'Autosave pending'
          : lastSavedAt
            ? `Saved ${formatRelativeTime(lastSavedAt)}`
            : 'Autosave on'}
      </span>
    </footer>
  );
}
