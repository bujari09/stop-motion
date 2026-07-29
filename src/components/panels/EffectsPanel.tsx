import { Orbit, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import type { FrameEffectType } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import type { FrameCommands } from '@/hooks/useFrameCommands';
import { Button, Field, PanelSection, SegmentedControl, Slider } from '@/components/ui';
import {
  EFFECT_DESCRIPTIONS,
  EFFECT_LABELS,
  FRAME_ANIMATION_EFFECTS,
  FRAME_TRANSITION_EFFECTS,
} from '@/utils/constants';
import { pluralize } from '@/utils/format';
import { cn } from '@/utils/cn';

interface EffectsPanelProps {
  commands: FrameCommands;
}

/** Applies per-frame motion effects and animations to the current selection. */
export function EffectsPanel({ commands }: EffectsPanelProps) {
  const patchFrames = useProjectStore((state) => state.patchFrames);
  const frames = useProjectStore((state) => state.project.frames);

  const target = commands.selectedFrames[0] ?? frames[0] ?? null;
  const current = target?.effect ?? { type: 'none' as FrameEffectType, intensity: 40, direction: 'left' as const };
  const targetIds = commands.targetIds;
  const disabled = targetIds.length === 0;

  const applyToAll = (type: FrameEffectType) =>
    patchFrames(
      frames.map((frame) => frame.id),
      { effect: { type } },
    );

  const renderGrid = (effects: FrameEffectType[]) => (
    <div className="grid grid-cols-2 gap-1.5">
      {effects.map((effect) => {
        const active = current.type === effect;
        return (
          <button
            key={effect}
            type="button"
            disabled={disabled}
            title={EFFECT_DESCRIPTIONS[effect]}
            onClick={() => patchFrames(targetIds, { effect: { type: effect } })}
            className={cn(
              'rounded-sm border px-2 py-2 text-left text-[11px] font-medium transition-colors',
              'disabled:pointer-events-none disabled:opacity-40',
              active
                ? 'border-accent bg-accent-soft/50 text-fg'
                : 'border-line bg-surface-2 text-muted hover:border-line hover:text-fg',
            )}
          >
            {EFFECT_LABELS[effect]}
          </button>
        );
      })}
    </div>
  );

  return (
    <div>
      <PanelSection title="Frame effects" icon={<Sparkles />}>
        <p className="text-[11px] text-faint">
          {disabled
            ? 'Select one or more frames to apply an effect.'
            : `Applying to ${pluralize(targetIds.length, 'frame')}.`}
        </p>

        {renderGrid(FRAME_TRANSITION_EFFECTS)}
      </PanelSection>

      <PanelSection title="Animations" icon={<Orbit />}>
        <p className="text-[11px] leading-relaxed text-faint">
          Entrance and motion presets built on classic motion-design curves. They play back live and
          bake into exports.
        </p>
        {renderGrid(FRAME_ANIMATION_EFFECTS)}
      </PanelSection>

      {current.type !== 'none' && (
        <PanelSection title="Adjustment" icon={<SlidersHorizontal />}>
          <p className="rounded-sm bg-surface-2 p-2 text-[11px] leading-relaxed text-faint">
            {EFFECT_DESCRIPTIONS[current.type]}
          </p>

          <Slider
            label="Intensity"
            unit="%"
            min={0}
            max={100}
            value={current.intensity}
            disabled={disabled}
            onChange={(intensity) =>
              patchFrames(targetIds, { effect: { intensity } }, { historyKey: 'effect:intensity' })
            }
          />

          <Field label="Direction">
            <SegmentedControl
              aria-label="Effect direction"
              value={current.direction}
              segments={[
                { value: 'left', label: '←' },
                { value: 'right', label: '→' },
                { value: 'up', label: '↑' },
                { value: 'down', label: '↓' },
              ]}
              onChange={(direction) => patchFrames(targetIds, { effect: { direction } })}
            />
          </Field>
        </PanelSection>
      )}

      <PanelSection title="Apply to everything" icon={<Wand2 />} defaultOpen={false}>
        <p className="text-[11px] leading-relaxed text-faint">
          Give every frame the same treatment — handy for a consistent look across the whole
          sequence.
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" onClick={() => applyToAll('crossfade')} disabled={frames.length === 0}>
            Cross fade all
          </Button>
          <Button size="sm" onClick={() => applyToAll('kenburns')} disabled={frames.length === 0}>
            Ken Burns all
          </Button>
          <Button size="sm" onClick={() => applyToAll('shake')} disabled={frames.length === 0}>
            Shake all
          </Button>
          <Button size="sm" onClick={() => applyToAll('none')} disabled={frames.length === 0}>
            Clear all
          </Button>
        </div>
      </PanelSection>
    </div>
  );
}
