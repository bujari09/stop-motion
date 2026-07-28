import { useMemo } from 'react';
import { MousePointerClick } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { EmptyState } from '@/components/ui';
import { FrameProperties } from './FrameProperties';
import { TextProperties } from './TextProperties';
import { AudioProperties } from './AudioProperties';

/**
 * Right-hand inspector. Resolves the current selection to the matching editor,
 * falling back to the frame under the playhead so the panel is never dead space.
 */
export function PropertiesPanel() {
  const project = useProjectStore((state) => state.project);
  const selection = useUIStore((state) => state.selection);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);

  const selectedFrames = useMemo(() => {
    if (selection.kind === 'frames') {
      const ids = new Set(selection.ids);
      const picked = project.frames.filter((frame) => ids.has(frame.id));
      if (picked.length > 0) return picked;
    }
    const current = project.frames[currentFrameIndex];
    return current ? [current] : [];
  }, [selection, project.frames, currentFrameIndex]);

  if (selection.kind === 'text') {
    const layer = project.texts.find((text) => text.id === selection.id);
    if (layer) return <TextProperties layer={layer} />;
  }

  if (selection.kind === 'audio') {
    const track = project.audio.find((item) => item.id === selection.id);
    if (track) return <AudioProperties track={track} />;
  }

  if (selectedFrames.length === 0) {
    return (
      <EmptyState
        icon={<MousePointerClick />}
        title="Nothing selected"
        description="Pick a frame on the timeline, or a text or audio layer, to edit its properties here."
      />
    );
  }

  return <FrameProperties frames={selectedFrames} />;
}
