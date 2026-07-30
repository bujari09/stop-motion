import { useMemo } from 'react';
import {
  ArrowLeftRight,
  ClipboardPaste,
  Clock,
  Copy,
  Film,
  Images,
  ListOrdered,
  Plus,
  Scissors,
  Shuffle,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import type { FrameCommands } from '@/hooks/useFrameCommands';
import { Button, Field, NumberInput, PanelSection, Slider } from '@/components/ui';
import { MAX_FRAME_MS, MIN_FRAME_MS } from '@/utils/constants';
import { frameDurationForFps } from '@/utils/factories';
import { formatDuration, pluralize } from '@/utils/format';

interface FramesPanelProps {
  actions: ProjectActions;
  commands: FrameCommands;
}

/** Bulk frame operations: import, ordering, timing. */
export function FramesPanel({ actions, commands }: FramesPanelProps) {
  const frames = useProjectStore((state) => state.project.frames);
  const fps = useProjectStore((state) => state.project.settings.fps);
  const setFrameDuration = useProjectStore((state) => state.setFrameDuration);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);

  const targetCount = commands.targetIds.length;
  const referenceDuration = useMemo(() => {
    const frame =
      commands.selectedFrames[0] ?? frames[currentFrameIndex] ?? frames[0] ?? null;
    return frame?.durationMs ?? frameDurationForFps(fps);
  }, [commands.selectedFrames, frames, currentFrameIndex, fps]);

  const applyToAll = (durationMs: number) =>
    setFrameDuration(
      frames.map((frame) => frame.id),
      durationMs,
    );

  return (
    <div>
      <PanelSection title="Import" icon={<Images />}>
        <div className="grid gap-2">
          <Button
            fullWidth
            variant="primary"
            icon={<Upload className="size-4" />}
            onClick={() => void actions.pickAndImportImages()}
          >
            Add image files
          </Button>
          <Button
            fullWidth
            icon={<Video className="size-4" />}
            onClick={() => void actions.pickAndImportVideo()}
          >
            Add video
          </Button>
        </div>
        <p className="text-[11px] leading-relaxed text-faint">
          Images are sorted naturally, so <code className="font-mono">frame2.jpg</code> lands
          before <code className="font-mono">frame10.jpg</code>. A video is added as one real clip
          you can trim, move and animate.
        </p>
      </PanelSection>

      <PanelSection title="Selection" icon={<Film />}>
        <p className="text-[11px] text-faint">
          {targetCount === 0
            ? 'No frames selected.'
            : `${pluralize(targetCount, 'frame')} selected.`}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => commands.copy()}>
            Copy
          </Button>
          <Button size="sm" icon={<Scissors className="size-3.5" />} onClick={() => commands.cut()}>
            Cut
          </Button>
          <Button
            size="sm"
            icon={<ClipboardPaste className="size-3.5" />}
            onClick={() => commands.paste()}
            disabled={commands.clipboardSize === 0}
          >
            Paste
          </Button>
          <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => commands.duplicate()}>
            Duplicate
          </Button>
          <Button size="sm" onClick={commands.selectAll}>
            Select all
          </Button>
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 className="size-3.5" />}
            onClick={() => commands.remove()}
            disabled={targetCount === 0}
          >
            Delete
          </Button>
        </div>
      </PanelSection>

      <PanelSection title="Order" icon={<ListOrdered />}>
        <div className="grid gap-2">
          <Button
            fullWidth
            icon={<Plus className="size-4" />}
            onClick={() => commands.insertBlank()}
          >
            Insert blank frame
          </Button>
          <Button
            fullWidth
            icon={<ArrowLeftRight className="size-4" />}
            onClick={commands.reverse}
            disabled={frames.length < 2}
          >
            Reverse order
          </Button>
          <Button
            fullWidth
            icon={<Shuffle className="size-4" />}
            onClick={commands.shuffle}
            disabled={frames.length < 2}
          >
            Shuffle order
          </Button>
        </div>
      </PanelSection>

      <PanelSection title="Timing" icon={<Clock />}>
        <Slider
          label="Frame duration"
          min={MIN_FRAME_MS}
          max={1000}
          step={5}
          value={Math.min(1000, referenceDuration)}
          format={(value) => formatDuration(value)}
          onChange={(durationMs) => commands.setDuration(durationMs)}
          disabled={targetCount === 0}
        />

        <Field label="Exact duration" value="ms">
          <NumberInput
            value={referenceDuration}
            min={MIN_FRAME_MS}
            max={MAX_FRAME_MS}
            step={5}
            suffix="ms"
            disabled={targetCount === 0}
            onChange={(durationMs) => commands.setDuration(durationMs, undefined, { snap: false })}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            onClick={() => applyToAll(referenceDuration)}
            disabled={frames.length === 0}
          >
            Apply to all
          </Button>
          <Button
            size="sm"
            onClick={() => applyToAll(frameDurationForFps(fps))}
            disabled={frames.length === 0}
          >
            Reset to {fps} fps
          </Button>
        </div>
      </PanelSection>
    </div>
  );
}
