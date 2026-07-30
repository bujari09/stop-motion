import { Copy, Eye, EyeOff, Plus, Smile, Trash2, Type } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { Button, EmptyState, IconButton, PanelSection } from '@/components/ui';
import { STICKER_EMOJIS, TEXT_ANIMATION_LABELS } from '@/utils/constants';
import { cn } from '@/utils/cn';

/** Text layer list. Editing happens in the properties panel on the right. */
export function TextPanel() {
  const texts = useProjectStore((state) => state.project.texts);
  const frameCount = useProjectStore((state) => state.project.frames.length);
  const addText = useProjectStore((state) => state.addText);
  const updateText = useProjectStore((state) => state.updateText);
  const duplicateText = useProjectStore((state) => state.duplicateText);
  const deleteText = useProjectStore((state) => state.deleteText);

  const selection = useUIStore((state) => state.selection);
  const select = useUIStore((state) => state.select);
  const selectedId = selection.kind === 'text' ? selection.id : null;

  const handleAdd = () => {
    const id = addText({ endFrame: frameCount > 0 ? frameCount - 1 : null });
    select({ kind: 'text', id });
  };

  const handleAddEmoji = (emoji: string) => {
    // Emojis are just big text layers, so they can be dragged, resized, rotated
    // and animated anywhere on the video like any caption.
    const id = addText({
      content: emoji,
      fontSize: 140,
      bold: false,
      align: 'center',
      x: 0.5,
      y: 0.5,
      animation: 'pop',
      endFrame: frameCount > 0 ? frameCount - 1 : null,
    });
    select({ kind: 'text', id });
  };

  const timingLabel = (layer: { startMs?: number; endMs?: number | null; startFrame: number; endFrame: number | null }) => {
    if (typeof layer.startMs === 'number') {
      const end = layer.endMs == null ? 'end' : `${(layer.endMs / 1000).toFixed(1)}s`;
      return `${(layer.startMs / 1000).toFixed(1)}s–${end}`;
    }
    return `frames ${layer.startFrame + 1}–${layer.endFrame === null ? 'end' : layer.endFrame + 1}`;
  };

  return (
    <div>
      <PanelSection title="Emojis & stickers" icon={<Smile />}>
        <p className="text-[11px] leading-relaxed text-faint">
          Tap one to drop it on the video — then drag, resize and spin it anywhere.
        </p>
        <div className="grid grid-cols-8 gap-1">
          {STICKER_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleAddEmoji(emoji)}
              title="Add to video"
              className="flex aspect-square items-center justify-center rounded-sm text-lg transition-colors hover:bg-surface-2"
            >
              {emoji}
            </button>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Text layers" icon={<Type />}>
        <Button fullWidth variant="primary" icon={<Plus className="size-4" />} onClick={handleAdd}>
          Add text layer
        </Button>

        {texts.length === 0 ? (
          <EmptyState
            compact
            icon={<Type />}
            title="No text layers"
            description="Titles, captions and credits — each with its own timing and entrance animation."
          />
        ) : (
          <ul className="space-y-1.5">
            {texts.map((layer) => {
              const active = layer.id === selectedId;
              return (
                <li key={layer.id}>
                  <div
                    className={cn(
                      'group flex items-center gap-1.5 rounded-sm border px-2 py-1.5 transition-colors',
                      active
                        ? 'border-accent bg-accent-soft/40'
                        : 'border-line bg-surface-2 hover:border-line',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => select({ kind: 'text', id: layer.id })}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-medium text-fg">
                        {layer.content.split('\n')[0] || 'Empty layer'}
                      </span>
                      <span className="block truncate text-[10px] text-faint">
                        {TEXT_ANIMATION_LABELS[layer.animation]} · {timingLabel(layer)}
                      </span>
                    </button>

                    <IconButton
                      label={layer.visible ? 'Hide layer' : 'Show layer'}
                      icon={layer.visible ? <Eye /> : <EyeOff />}
                      size="xs"
                      showTooltip={false}
                      onClick={() => updateText(layer.id, { visible: !layer.visible }, {})}
                    />
                    <IconButton
                      label="Duplicate layer"
                      icon={<Copy />}
                      size="xs"
                      showTooltip={false}
                      onClick={() => {
                        const id = duplicateText(layer.id);
                        if (id) select({ kind: 'text', id });
                      }}
                    />
                    <IconButton
                      label="Delete layer"
                      icon={<Trash2 />}
                      size="xs"
                      showTooltip={false}
                      className="hover:bg-danger hover:text-white"
                      onClick={() => {
                        deleteText(layer.id);
                        if (active) select({ kind: 'none' });
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PanelSection>
    </div>
  );
}
