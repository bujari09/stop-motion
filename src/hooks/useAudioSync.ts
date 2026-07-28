import { useEffect, useRef } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { onPlayheadTick } from '@/store/playhead';
import { audioEngine } from '@/services/audioEngine';
import { getFrameStartTimes } from '@/services/scene';

/**
 * Drives the audio engine from the playhead.
 *
 * Runs off the same tick as the renderer, so audio and picture share one clock.
 * Frame start times are recomputed only when the frame list changes.
 */
export function useAudioSync(): void {
  const frames = useProjectStore((state) => state.project.frames);
  const tracks = useProjectStore((state) => state.project.audio);
  const isPlaying = useUIStore((state) => state.isPlaying);
  const speed = useUIStore((state) => state.speed);

  const startsRef = useRef<number[]>([]);
  const tracksRef = useRef(tracks);
  const speedRef = useRef(speed);

  startsRef.current = getFrameStartTimes(frames);
  tracksRef.current = tracks;
  speedRef.current = speed;

  useEffect(() => {
    return onPlayheadTick((state) => {
      const start = startsRef.current[state.index] ?? 0;
      const timeSeconds = (start + state.elapsed) / 1000;
      audioEngine.update(tracksRef.current, timeSeconds, state.playing, speedRef.current);
    });
  }, []);

  useEffect(() => {
    if (!isPlaying) audioEngine.pauseAll();
  }, [isPlaying]);

  useEffect(() => () => audioEngine.pauseAll(), []);
}
