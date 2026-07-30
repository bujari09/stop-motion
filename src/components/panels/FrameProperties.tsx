import { useMemo } from 'react';
import {
  Crop,
  Film,
  FlipHorizontal,
  FlipVertical,
  Move,
  Palette,
  Redo2,
  RotateCcw,
  RotateCw,
  Square,
  StickyNote,
  Sun,
  Undo2,
} from 'lucide-react';
import type { Frame } from '@/types';
import { selectCanRedo, selectCanUndo, useProjectStore } from '@/store/projectStore';
import type { FramePatch } from '@/store/projectStore';
import { assetStore } from '@/services/assetStore';
import {
  Button,
  ColorField,
  Field,
  IconButton,
  NumberInput,
  PanelSection,
  Slider,
  Switch,
  TextArea,
  TextInput,
} from '@/components/ui';
import { MAX_FRAME_MS, MIN_FRAME_MS } from '@/utils/constants';
import { formatDuration, pluralize } from '@/utils/format';

interface FramePropertiesProps {
  frames: Frame[];
}

/**
 * Per-frame editing surface.
 *
 * Edits apply to the whole selection, using the first selected frame as the
 * displayed value. Slider drags share a history key so one gesture collapses
 * into a single undo step.
 */
export function FrameProperties({ frames }: FramePropertiesProps) {
  const patchFrames = useProjectStore((state) => state.patchFrames);
  const setFrameDuration = useProjectStore((state) => state.setFrameDuration);
  const resetFrames = useProjectStore((state) => state.resetFrames);
  const undo = useProjectStore((state) => state.undo);
  const redo = useProjectStore((state) => state.redo);
  const canUndo = useProjectStore(selectCanUndo);
  const canRedo = useProjectStore(selectCanRedo);

  const primary = frames[0];
  const ids = useMemo(() => frames.map((frame) => frame.id), [frames]);

  if (!primary) return null;

  const patch = (value: FramePatch, historyKey?: string) =>
    patchFrames(ids, value, historyKey ? { historyKey } : undefined);

  const { transform, filters, border, shadow } = primary;
  const crop = transform.crop;

  const isVideo = primary.source === 'video';
  const sourceDurationMs =
    isVideo && primary.assetId
      ? Math.round((assetStore.getMeta(primary.assetId)?.duration ?? 0) * 1000)
      : 0;
  const trimStart = primary.trimStartMs ?? 0;

  return (
    <div>
      {/* Header ---------------------------------------------------------- */}
      <div className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-fg">
            {frames.length === 1 ? primary.name : `${pluralize(frames.length, 'frame')} selected`}
          </p>
          <p className="font-mono text-[10px] text-faint">{formatDuration(primary.durationMs)}</p>
        </div>
        <div className="flex items-center gap-0.5">
          <IconButton label="Undo" icon={<Undo2 />} size="xs" onClick={undo} disabled={!canUndo} />
          <IconButton label="Redo" icon={<Redo2 />} size="xs" onClick={redo} disabled={!canRedo} />
          <IconButton
            label="Reset all adjustments"
            icon={<RotateCcw />}
            size="xs"
            onClick={() => resetFrames(ids)}
          />
        </div>
      </div>

      {/* Basics ---------------------------------------------------------- */}
      <PanelSection title="Frame" icon={<Square />}>
        {frames.length === 1 && (
          <Field label="Name">
            <TextInput
              value={primary.name}
              onChange={(event) => patch({ frame: { name: event.target.value } }, 'frame:name')}
            />
          </Field>
        )}

        <Field label="Duration" value={formatDuration(primary.durationMs)}>
          <NumberInput
            value={primary.durationMs}
            min={MIN_FRAME_MS}
            max={MAX_FRAME_MS}
            step={5}
            suffix="ms"
            onChange={(value) => setFrameDuration(ids, value)}
          />
        </Field>

        <Switch
          checked={!primary.hidden}
          onChange={(visible) => patch({ frame: { hidden: !visible } })}
          label="Visible"
          description="Hidden frames are skipped during playback and export."
        />

        {!primary.assetId && (
          <ColorField
            label="Blank colour"
            value={primary.blankColor}
            onChange={(blankColor) => patch({ frame: { blankColor } }, 'frame:blank')}
          />
        )}
      </PanelSection>

      {/* Video clip trim ------------------------------------------------- */}
      {isVideo && sourceDurationMs > 0 && frames.length === 1 && (
        <PanelSection title="Video clip" icon={<Film />}>
          <p className="text-[11px] leading-relaxed text-faint">
            Real video clip — full length {formatDuration(sourceDurationMs)}. Trim it by moving
            Start and Length; every effect and animation still applies.
          </p>
          <Slider
            label="Start"
            min={0}
            max={Math.max(0, sourceDurationMs - 100)}
            step={50}
            value={trimStart}
            format={(value) => formatDuration(value)}
            onChange={(start) => {
              patch({ frame: { trimStartMs: start } }, 'video:start');
              const maxLen = sourceDurationMs - start;
              if (primary.durationMs > maxLen) setFrameDuration(ids, Math.max(100, maxLen));
            }}
          />
          <Slider
            label="Length"
            min={100}
            max={Math.max(100, sourceDurationMs - trimStart)}
            step={50}
            value={Math.min(primary.durationMs, sourceDurationMs - trimStart)}
            format={(value) => formatDuration(value)}
            onChange={(length) => setFrameDuration(ids, length)}
          />
        </PanelSection>
      )}

      {/* Transform ------------------------------------------------------- */}
      <PanelSection title="Transform" icon={<Move />}>
        <div className="flex items-center gap-1.5">
          <IconButton
            label="Rotate left 90°"
            icon={<RotateCcw />}
            variant="solid"
            onClick={() => patch({ transform: { rotation: transform.rotation - 90 } })}
          />
          <IconButton
            label="Rotate right 90°"
            icon={<RotateCw />}
            variant="solid"
            onClick={() => patch({ transform: { rotation: transform.rotation + 90 } })}
          />
          <IconButton
            label="Flip horizontally"
            icon={<FlipHorizontal />}
            variant="solid"
            active={transform.flipH}
            onClick={() => patch({ transform: { flipH: !transform.flipH } })}
          />
          <IconButton
            label="Flip vertically"
            icon={<FlipVertical />}
            variant="solid"
            active={transform.flipV}
            onClick={() => patch({ transform: { flipV: !transform.flipV } })}
          />
        </div>

        <Slider
          label="Rotation"
          unit="°"
          min={-180}
          max={180}
          resetValue={0}
          value={((transform.rotation % 360) + 540) % 360 - 180}
          onChange={(rotation) => patch({ transform: { rotation } }, 'transform:rotation')}
        />
        <Slider
          label="Scale"
          min={0.1}
          max={4}
          step={0.01}
          resetValue={1}
          value={transform.scale}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(scale) => patch({ transform: { scale } }, 'transform:scale')}
        />
        <Slider
          label="Position X"
          min={-1}
          max={1}
          step={0.005}
          resetValue={0}
          value={transform.offsetX}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(offsetX) => patch({ transform: { offsetX } }, 'transform:x')}
        />
        <Slider
          label="Position Y"
          min={-1}
          max={1}
          step={0.005}
          resetValue={0}
          value={transform.offsetY}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={(offsetY) => patch({ transform: { offsetY } }, 'transform:y')}
        />
      </PanelSection>

      {/* Crop ------------------------------------------------------------ */}
      <PanelSection title="Crop" icon={<Crop />} defaultOpen={false}>
        <Switch
          checked={Boolean(crop)}
          onChange={(enabled) =>
            patch({
              transform: { crop: enabled ? { x: 0.05, y: 0.05, width: 0.9, height: 0.9 } : null },
            })
          }
          label="Crop image"
          description="Values are relative to the source image."
        />

        {crop && (
          <>
            <Slider
              label="Left"
              unit="%"
              min={0}
              max={90}
              value={Math.round(crop.x * 100)}
              onChange={(value) =>
                patch(
                  {
                    transform: {
                      crop: { ...crop, x: value / 100, width: Math.min(crop.width, 1 - value / 100) },
                    },
                  },
                  'crop:x',
                )
              }
            />
            <Slider
              label="Top"
              unit="%"
              min={0}
              max={90}
              value={Math.round(crop.y * 100)}
              onChange={(value) =>
                patch(
                  {
                    transform: {
                      crop: {
                        ...crop,
                        y: value / 100,
                        height: Math.min(crop.height, 1 - value / 100),
                      },
                    },
                  },
                  'crop:y',
                )
              }
            />
            <Slider
              label="Width"
              unit="%"
              min={5}
              max={100}
              value={Math.round(crop.width * 100)}
              onChange={(value) =>
                patch(
                  { transform: { crop: { ...crop, width: Math.min(value / 100, 1 - crop.x) } } },
                  'crop:w',
                )
              }
            />
            <Slider
              label="Height"
              unit="%"
              min={5}
              max={100}
              value={Math.round(crop.height * 100)}
              onChange={(value) =>
                patch(
                  { transform: { crop: { ...crop, height: Math.min(value / 100, 1 - crop.y) } } },
                  'crop:h',
                )
              }
            />
            <Button
              size="sm"
              fullWidth
              onClick={() => patch({ transform: { crop: { x: 0, y: 0, width: 1, height: 1 } } })}
            >
              Reset crop
            </Button>
          </>
        )}
      </PanelSection>

      {/* Colour ---------------------------------------------------------- */}
      <PanelSection title="Adjustments" icon={<Sun />}>
        <Slider
          label="Brightness"
          unit="%"
          min={0}
          max={200}
          resetValue={100}
          value={filters.brightness}
          onChange={(brightness) => patch({ filters: { brightness } }, 'filters:brightness')}
        />
        <Slider
          label="Contrast"
          unit="%"
          min={0}
          max={200}
          resetValue={100}
          value={filters.contrast}
          onChange={(contrast) => patch({ filters: { contrast } }, 'filters:contrast')}
        />
        <Slider
          label="Saturation"
          unit="%"
          min={0}
          max={200}
          resetValue={100}
          value={filters.saturation}
          onChange={(saturation) => patch({ filters: { saturation } }, 'filters:saturation')}
        />
        <Slider
          label="Opacity"
          unit="%"
          min={0}
          max={100}
          resetValue={100}
          value={filters.opacity}
          onChange={(opacity) => patch({ filters: { opacity } }, 'filters:opacity')}
        />
        <Slider
          label="Blur"
          unit="px"
          min={0}
          max={40}
          resetValue={0}
          value={filters.blur}
          onChange={(blur) => patch({ filters: { blur } }, 'filters:blur')}
        />
        <Slider
          label="Grayscale"
          unit="%"
          min={0}
          max={100}
          resetValue={0}
          value={filters.grayscale}
          onChange={(grayscale) => patch({ filters: { grayscale } }, 'filters:grayscale')}
        />
        <Slider
          label="Sepia"
          unit="%"
          min={0}
          max={100}
          resetValue={0}
          value={filters.sepia}
          onChange={(sepia) => patch({ filters: { sepia } }, 'filters:sepia')}
        />
      </PanelSection>

      {/* Border + shadow -------------------------------------------------- */}
      <PanelSection title="Border & shadow" icon={<Palette />} defaultOpen={false}>
        <Switch
          checked={border.enabled}
          onChange={(enabled) => patch({ border: { enabled } })}
          label="Border"
        />
        {border.enabled && (
          <>
            <Slider
              label="Width"
              unit="%"
              min={0.1}
              max={10}
              step={0.1}
              value={border.width}
              onChange={(width) => patch({ border: { width } }, 'border:width')}
            />
            <Slider
              label="Corner radius"
              unit="%"
              min={0}
              max={25}
              step={0.5}
              value={border.radius}
              onChange={(radius) => patch({ border: { radius } }, 'border:radius')}
            />
            <ColorField
              label="Border colour"
              value={border.color}
              onChange={(color) => patch({ border: { color } }, 'border:color')}
            />
          </>
        )}

        <Switch
          checked={shadow.enabled}
          onChange={(enabled) => patch({ shadow: { enabled } })}
          label="Drop shadow"
        />
        {shadow.enabled && (
          <>
            <Slider
              label="Blur"
              unit="%"
              min={0}
              max={20}
              step={0.5}
              value={shadow.blur}
              onChange={(blur) => patch({ shadow: { blur } }, 'shadow:blur')}
            />
            <Slider
              label="Offset X"
              unit="%"
              min={-15}
              max={15}
              step={0.5}
              resetValue={0}
              value={shadow.offsetX}
              onChange={(offsetX) => patch({ shadow: { offsetX } }, 'shadow:x')}
            />
            <Slider
              label="Offset Y"
              unit="%"
              min={-15}
              max={15}
              step={0.5}
              resetValue={0}
              value={shadow.offsetY}
              onChange={(offsetY) => patch({ shadow: { offsetY } }, 'shadow:y')}
            />
            <ColorField
              label="Shadow colour"
              value={shadow.color}
              onChange={(color) => patch({ shadow: { color } }, 'shadow:color')}
            />
          </>
        )}
      </PanelSection>

      {/* Notes ----------------------------------------------------------- */}
      <PanelSection title="Notes" icon={<StickyNote />} defaultOpen={false}>
        <TextArea
          rows={3}
          value={primary.note}
          placeholder="Reminders for this frame — searchable from the timeline."
          onChange={(event) => patch({ frame: { note: event.target.value } }, 'frame:note')}
        />
      </PanelSection>
    </div>
  );
}
