import { useMemo, useState } from 'react';
import {
  ChevronFirst,
  ChevronLast,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PLAYBACK_SPEEDS, FPS_OPTIONS, type PlaybackSpeed } from '@/types';
import { getTotalDuration, useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { usePlayback } from '@/hooks/usePlayback';
import { audioEngine } from '@/services/audioEngine';
import { getFrameStartTimes } from '@/services/scene';
import { IconButton, Select } from '@/components/ui';
import { formatTimecode } from '@/utils/format';
import { cn } from '@/utils/cn';

const SPEED_OPTIONS = PLAYBACK_SPEEDS.map((speed) => ({
  label: `${speed}×`,
  value: speed as PlaybackSpeed,
}));

const FPS_SELECT_OPTIONS = FPS_OPTIONS.map((fps) => ({ label: `${fps} fps`, value: fps }));

/** Transport bar under the preview: play state, stepping, speed, fps, loop. */
export function PlaybackControls() {
  const frames = useProjectStore((state) => state.project.frames);
  const fps = useProjectStore((state) => state.project.settings.fps);
  const onionEnabled = useProjectStore((state) => state.project.settings.onionSkin.enabled);
  const setFps = useProjectStore((state) => state.setFps);
  const updateOnionSkin = useProjectStore((state) => state.updateOnionSkin);
  const hasAudio = useProjectStore((state) => state.project.audio.length > 0);

  const isPlaying = useUIStore((state) => state.isPlaying);
  const loop = useUIStore((state) => state.loop);
  const speed = useUIStore((state) => state.speed);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const fullscreen = useUIStore((state) => state.fullscreenPreview);
  const togglePlay = useUIStore((state) => state.togglePlay);
  const stop = useUIStore((state) => state.stop);
  const setLoop = useUIStore((state) => state.setLoop);
  const setSpeed = useUIStore((state) => state.setSpeed);
  const setFullscreen = useUIStore((state) => state.setFullscreenPreview);

  const { next, previous } = usePlayback();
  const [muted, setMuted] = useState(audioEngine.isMuted());

  const totalMs = useMemo(() => getTotalDuration(frames), [frames]);

  /**
   * Changing the frame rate re-times the movie — but only when every frame still
   * shares the same duration. Once the user has hand-tuned individual holds,
   * switching fps must not silently discard that work.
   */
  const durationsAreUniform = useMemo(
    () => frames.length === 0 || frames.every((frame) => frame.durationMs === frames[0].durationMs),
    [frames],
  );

  const elapsedMs = useMemo(
    () => getFrameStartTimes(frames)[currentFrameIndex] ?? 0,
    [frames, currentFrameIndex],
  );

  const disabled = frames.length === 0;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-surface px-3 py-2">
      {/* Transport ------------------------------------------------------- */}
      <div className="flex items-center gap-0.5">
        <IconButton
          label="Previous frame"
          shortcut="←"
          icon={<ChevronFirst />}
          onClick={previous}
          disabled={disabled}
          tooltipSide="top"
        />
        <button
          type="button"
          onClick={togglePlay}
          disabled={disabled}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className={cn(
            'mx-0.5 flex size-9 items-center justify-center rounded-full transition-all',
            'bg-accent text-accent-fg hover:brightness-110 disabled:opacity-40',
            '[&_svg]:size-[18px]',
          )}
        >
          {isPlaying ? <Pause fill="currentColor" /> : <Play fill="currentColor" className="ml-0.5" />}
        </button>
        <IconButton
          label="Stop"
          icon={<Square />}
          onClick={stop}
          disabled={disabled}
          tooltipSide="top"
        />
        <IconButton
          label="Next frame"
          shortcut="→"
          icon={<ChevronLast />}
          onClick={next}
          disabled={disabled}
          tooltipSide="top"
        />
      </div>

      {/* Readout --------------------------------------------------------- */}
      <div className="flex items-center gap-2 rounded-sm bg-surface-2 px-2.5 py-1 font-mono text-xs tabular-nums">
        <span className="text-fg">{formatTimecode(elapsedMs)}</span>
        <span className="text-faint">/</span>
        <span className="text-faint">{formatTimecode(totalMs)}</span>
        <span className="ml-1 border-l border-line pl-2 text-faint">
          {frames.length === 0 ? '—' : `${currentFrameIndex + 1}/${frames.length}`}
        </span>
      </div>

      <div className="flex-1" />

      {/* Options --------------------------------------------------------- */}
      <div className="flex items-center gap-1.5">
        <IconButton
          label={loop ? 'Looping on' : 'Looping off'}
          shortcut="L"
          icon={<Repeat />}
          active={loop}
          onClick={() => setLoop(!loop)}
          tooltipSide="top"
        />
        <IconButton
          label="Onion skin"
          shortcut="O"
          icon={<Layers />}
          active={onionEnabled}
          onClick={() => updateOnionSkin({ enabled: !onionEnabled })}
          tooltipSide="top"
        />
        {hasAudio && (
          <IconButton
            label={muted ? 'Unmute audio' : 'Mute audio'}
            icon={muted ? <VolumeX /> : <Volume2 />}
            onClick={() => {
              const nextMuted = !muted;
              audioEngine.setMuted(nextMuted);
              setMuted(nextMuted);
            }}
            tooltipSide="top"
          />
        )}

        <Select
          value={speed}
          options={SPEED_OPTIONS}
          onChange={(value) => setSpeed(value)}
          className="w-20"
          aria-label="Playback speed"
        />
        <Select
          value={fps}
          options={FPS_SELECT_OPTIONS}
          onChange={(value) => setFps(value, durationsAreUniform)}
          className="w-24"
          aria-label="Frames per second"
        />

        <IconButton
          label={fullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
          shortcut="F"
          icon={fullscreen ? <Minimize2 /> : <Maximize2 />}
          onClick={() => setFullscreen(!fullscreen)}
          tooltipSide="top"
        />
      </div>
    </div>
  );
}
