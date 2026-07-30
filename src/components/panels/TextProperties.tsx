import { AlignCenter, AlignLeft, AlignRight, Bold, Clock, Italic, Move, Sparkles, Type, Underline } from 'lucide-react';
import type { TextLayer } from '@/types';
import { TEXT_ANIMATIONS } from '@/types';
import { getTotalDuration, useProjectStore } from '@/store/projectStore';
import {
  ColorField,
  Field,
  IconButton,
  PanelSection,
  Select,
  Slider,
  Switch,
  TextArea,
} from '@/components/ui';
import { FONT_OPTIONS, TEXT_ANIMATION_LABELS } from '@/utils/constants';

interface TextPropertiesProps {
  layer: TextLayer;
}

/** Full editor for one text layer. */
export function TextProperties({ layer }: TextPropertiesProps) {
  const updateText = useProjectStore((state) => state.updateText);
  const totalMs = useProjectStore((state) => getTotalDuration(state.project.frames));

  const patch = (value: Partial<TextLayer>, historyKey?: string) =>
    updateText(layer.id, value, historyKey ? { historyKey } : { historyKey: `text:${layer.id}` });

  return (
    <div>
      <PanelSection title="Content" icon={<Type />}>
        <TextArea
          rows={3}
          value={layer.content}
          placeholder="Type your caption…"
          onChange={(event) => patch({ content: event.target.value })}
          aria-label="Text content"
        />

        <Field label="Font">
          <Select
            value={layer.fontFamily}
            options={FONT_OPTIONS.map((font) => ({ label: font.label, value: font.value }))}
            onChange={(fontFamily) => patch({ fontFamily })}
            aria-label="Font family"
          />
        </Field>

        <div className="flex items-center gap-1.5">
          <IconButton
            label="Bold"
            icon={<Bold />}
            variant="solid"
            active={layer.bold}
            onClick={() => patch({ bold: !layer.bold })}
          />
          <IconButton
            label="Italic"
            icon={<Italic />}
            variant="solid"
            active={layer.italic}
            onClick={() => patch({ italic: !layer.italic })}
          />
          <IconButton
            label="Underline"
            icon={<Underline />}
            variant="solid"
            active={layer.underline}
            onClick={() => patch({ underline: !layer.underline })}
          />
          <div className="mx-1 h-5 w-px bg-line" />
          <IconButton
            label="Align left"
            icon={<AlignLeft />}
            variant="solid"
            active={layer.align === 'left'}
            onClick={() => patch({ align: 'left' })}
          />
          <IconButton
            label="Align centre"
            icon={<AlignCenter />}
            variant="solid"
            active={layer.align === 'center'}
            onClick={() => patch({ align: 'center' })}
          />
          <IconButton
            label="Align right"
            icon={<AlignRight />}
            variant="solid"
            active={layer.align === 'right'}
            onClick={() => patch({ align: 'right' })}
          />
        </div>

        <Slider
          label="Size"
          unit="px"
          min={8}
          max={400}
          value={layer.fontSize}
          onChange={(fontSize) => patch({ fontSize }, `text:${layer.id}:size`)}
        />
      </PanelSection>

      <PanelSection title="Appearance" icon={<Sparkles />}>
        <ColorField
          label="Colour"
          value={layer.color}
          onChange={(color) => patch({ color }, `text:${layer.id}:color`)}
        />

        <Switch
          checked={layer.backgroundEnabled}
          onChange={(backgroundEnabled) => patch({ backgroundEnabled })}
          label="Background box"
        />

        {layer.backgroundEnabled && (
          <>
            <ColorField
              label="Background"
              value={layer.backgroundColor}
              onChange={(backgroundColor) => patch({ backgroundColor }, `text:${layer.id}:bg`)}
            />
            <Slider
              label="Padding"
              unit="px"
              min={0}
              max={80}
              value={layer.backgroundPadding}
              onChange={(backgroundPadding) => patch({ backgroundPadding })}
            />
          </>
        )}

        <Slider
          label="Opacity"
          unit="%"
          min={0}
          max={100}
          resetValue={100}
          value={layer.opacity}
          onChange={(opacity) => patch({ opacity }, `text:${layer.id}:opacity`)}
        />
      </PanelSection>

      <PanelSection title="Placement" icon={<Move />}>
        <Slider
          label="Position X"
          min={0}
          max={1}
          step={0.005}
          resetValue={0.5}
          value={layer.x}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(x) => patch({ x }, `text:${layer.id}:x`)}
        />
        <Slider
          label="Position Y"
          min={0}
          max={1}
          step={0.005}
          resetValue={0.5}
          value={layer.y}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(y) => patch({ y }, `text:${layer.id}:y`)}
        />
        <Slider
          label="Rotation"
          unit="°"
          min={-180}
          max={180}
          resetValue={0}
          value={layer.rotation}
          onChange={(rotation) => patch({ rotation }, `text:${layer.id}:rotation`)}
        />
      </PanelSection>

      <PanelSection title="Animation" icon={<Sparkles />}>
        <Field label="Preset">
          <Select
            value={layer.animation}
            options={TEXT_ANIMATIONS.map((animation) => ({
              label: TEXT_ANIMATION_LABELS[animation],
              value: animation,
            }))}
            onChange={(animation) => patch({ animation })}
            aria-label="Text animation"
          />
        </Field>

        <Slider
          label="Duration"
          unit="ms"
          min={100}
          max={4000}
          step={50}
          value={layer.animationDurationMs}
          disabled={layer.animation === 'none'}
          onChange={(animationDurationMs) => patch({ animationDurationMs })}
        />
      </PanelSection>

      <PanelSection title="Timing" icon={<Clock />}>
        {(() => {
          const total = Math.max(100, totalMs);
          const startMs = layer.startMs ?? 0;
          const endMs = layer.endMs ?? null;
          const untilEnd = endMs === null;
          const durationMs = (endMs ?? total) - startMs;
          const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

          return (
            <>
              <Slider
                label="Start at"
                min={0}
                max={total}
                step={50}
                value={Math.min(startMs, total)}
                format={seconds}
                onChange={(value) => {
                  const patchValue: Partial<TextLayer> = { startMs: value };
                  if (endMs !== null && endMs <= value) patchValue.endMs = Math.min(total, value + 500);
                  patch(patchValue, `text:${layer.id}:start`);
                }}
              />

              <Switch
                checked={untilEnd}
                onChange={(value) =>
                  patch({ endMs: value ? null : Math.min(total, startMs + 2000) })
                }
                label="Show until the end"
              />

              {!untilEnd && (
                <Slider
                  label="Show for"
                  min={200}
                  max={Math.max(200, total - startMs)}
                  step={50}
                  value={Math.max(200, durationMs)}
                  format={seconds}
                  onChange={(value) => patch({ endMs: startMs + value }, `text:${layer.id}:dur`)}
                />
              )}

              <p className="text-[11px] leading-relaxed text-faint">
                Text is timed in seconds along the whole movie ({seconds(total)}), so it works the
                same over photos and video clips.
              </p>
            </>
          );
        })()}
      </PanelSection>
    </div>
  );
}
