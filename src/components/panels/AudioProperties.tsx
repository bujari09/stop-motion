import { useState } from 'react';
import { Music, Play, RefreshCw, Scissors, Sliders, Trash2 } from 'lucide-react';
import type { AudioTrack } from '@/types';
import { getTotalDuration, useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { assetStore } from '@/services/assetStore';
import { audioEngine } from '@/services/audioEngine';
import { Button, Field, NumberInput, PanelSection, Slider, Switch } from '@/components/ui';
import { pickFiles, isSupportedAudio } from '@/utils/file';
import { formatBytes, formatSeconds } from '@/utils/format';
import { clamp } from '@/utils/math';

interface AudioPropertiesProps {
  track: AudioTrack;
}

/** Trim, gain, fades and timeline placement for one audio track. */
export function AudioProperties({ track }: AudioPropertiesProps) {
  const updateAudioTrack = useProjectStore((state) => state.updateAudioTrack);
  const deleteAudioTrack = useProjectStore((state) => state.deleteAudioTrack);
  const frames = useProjectStore((state) => state.project.frames);
  const select = useUIStore((state) => state.select);
  const [replacing, setReplacing] = useState(false);

  const meta = assetStore.getMeta(track.assetId);
  const movieSeconds = getTotalDuration(frames) / 1000;
  const clipLength = Math.max(0, track.trimEnd - track.trimStart);

  const patch = (value: Partial<AudioTrack>, historyKey?: string) =>
    updateAudioTrack(track.id, value, { historyKey: historyKey ?? `audio:${track.id}` });

  /** Swaps the underlying file while keeping trim/volume settings. */
  const replaceSource = async () => {
    const [file] = await pickFiles('audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg');
    if (!file || !isSupportedAudio(file.name)) return;

    setReplacing(true);
    try {
      const asset = await assetStore.add(file, { name: file.name, kind: 'audio' });
      const duration = asset.duration ?? 0;
      patch({
        assetId: asset.id,
        name: file.name,
        duration,
        trimStart: 0,
        trimEnd: duration,
      });
    } finally {
      setReplacing(false);
    }
  };

  return (
    <div>
      <PanelSection title="Track" icon={<Music />}>
        <div className="rounded-sm bg-surface-2 p-2.5">
          <p className="truncate text-xs font-medium text-fg">{track.name}</p>
          <p className="font-mono text-[10px] text-faint">
            {formatSeconds(track.duration)}
            {meta ? ` · ${formatBytes(meta.size)}` : ''}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            icon={<Play className="size-3.5" />}
            onClick={() => void audioEngine.previewTrack(track)}
          >
            Preview
          </Button>
          <Button
            size="sm"
            loading={replacing}
            icon={<RefreshCw className="size-3.5" />}
            onClick={() => void replaceSource()}
          >
            Replace
          </Button>
        </div>
      </PanelSection>

      <PanelSection title="Trim" icon={<Scissors />}>
        <Slider
          label="Start"
          min={0}
          max={Math.max(0.1, track.duration)}
          step={0.01}
          value={track.trimStart}
          format={formatSeconds}
          onChange={(value) =>
            patch(
              { trimStart: clamp(value, 0, track.trimEnd - 0.05) },
              `audio:${track.id}:trimStart`,
            )
          }
        />
        <Slider
          label="End"
          min={0}
          max={Math.max(0.1, track.duration)}
          step={0.01}
          value={track.trimEnd}
          format={formatSeconds}
          onChange={(value) =>
            patch(
              { trimEnd: clamp(value, track.trimStart + 0.05, track.duration) },
              `audio:${track.id}:trimEnd`,
            )
          }
        />

        <p className="text-[11px] text-faint">
          Clip length <span className="font-mono text-muted">{formatSeconds(clipLength)}</span> ·
          movie <span className="font-mono text-muted">{formatSeconds(movieSeconds)}</span>
        </p>

        <Field label="Starts at" value="seconds">
          <NumberInput
            value={Number(track.offset.toFixed(2))}
            min={0}
            max={Math.max(0, movieSeconds)}
            step={0.05}
            suffix="s"
            onChange={(offset) => patch({ offset })}
          />
        </Field>
      </PanelSection>

      <PanelSection title="Levels" icon={<Sliders />}>
        <Slider
          label="Volume"
          unit="%"
          min={0}
          max={200}
          resetValue={100}
          value={track.volume}
          onChange={(volume) => patch({ volume }, `audio:${track.id}:volume`)}
        />
        <Slider
          label="Fade in"
          min={0}
          max={Math.max(0.5, clipLength / 2)}
          step={0.05}
          value={track.fadeIn}
          format={(value) => `${value.toFixed(2)}s`}
          onChange={(fadeIn) => patch({ fadeIn }, `audio:${track.id}:fadeIn`)}
        />
        <Slider
          label="Fade out"
          min={0}
          max={Math.max(0.5, clipLength / 2)}
          step={0.05}
          value={track.fadeOut}
          format={(value) => `${value.toFixed(2)}s`}
          onChange={(fadeOut) => patch({ fadeOut }, `audio:${track.id}:fadeOut`)}
        />

        <Switch
          checked={track.loop}
          onChange={(loop) => patch({ loop })}
          label="Loop"
          description="Repeat the clip until the movie ends."
        />
        <Switch checked={track.muted} onChange={(muted) => patch({ muted })} label="Mute" />
      </PanelSection>

      <PanelSection title="Danger zone" icon={<Trash2 />} defaultOpen={false}>
        <Button
          fullWidth
          variant="danger"
          icon={<Trash2 className="size-4" />}
          onClick={() => {
            deleteAudioTrack(track.id);
            select({ kind: 'none' });
          }}
        >
          Remove track
        </Button>
      </PanelSection>
    </div>
  );
}
