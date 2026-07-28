import { AlignCenter, AlignLeft, AlignRight, Bold, Clock, Italic, Move, Sparkles, Type, Underline } from 'lucide-react';
import type { TextLayer } from '@/types';
import { TEXT_ANIMATIONS } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import {
  ColorField,
  Field,
  IconButton,
  NumberInput,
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
  const frameCount = useProjectStore((state) => state.project.frames.length);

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
        <div className="grid grid-cols-2 gap-2">
          <Field label="First frame">
            <NumberInput
              value={layer.startFrame + 1}
              min={1}
              max={Math.max(1, frameCount)}
              onChange={(value) => patch({ startFrame: Math.max(0, value - 1) })}
            />
          </Field>
          <Field label="Last frame">
            <NumberInput
              value={layer.endFrame === null ? frameCount : layer.endFrame + 1}
              min={1}
              max={Math.max(1, frameCount)}
              onChange={(value) => patch({ endFrame: Math.max(0, value - 1) })}
            />
          </Field>
        </div>

        <Switch
          checked={layer.endFrame === null}
          onChange={(untilEnd) =>
            patch({ endFrame: untilEnd ? null : Math.max(0, frameCount - 1) })
          }
          label="Show until the end"
        />
      </PanelSection>
    </div>
  );
}
