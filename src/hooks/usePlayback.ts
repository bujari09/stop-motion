import { useCallback, useEffect, useRef } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { emitPlayheadTick, playhead } from '@/store/playhead';
import type { Frame } from '@/types';

/**
 * The transport.
 *
 * `usePlaybackEngine` owns the single `requestAnimationFrame` loop and must be
 * mounted exactly once (the editor page does it). Everything else uses
 * `usePlayback`, which only exposes seek/step commands — mounting the loop in
 * several components would advance the playhead once per copy.
 *
 * The loop advances using real elapsed time, honours the speed multiplier and
 * per-frame durations, and loops or stops at the end. Only frame *changes* reach
 * React state; sub-frame progress is published through the mutable `playhead`
 * object plus a tick callback.
 */

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

export function usePlaybackEngine(): void {
  const frames = useProjectStore((state) => state.project.frames);
  const isPlaying = useUIStore((state) => state.isPlaying);
  const loop = useUIStore((state) => state.loop);
  const speed = useUIStore((state) => state.speed);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);

  const framesRef = useRef<Frame[]>(frames);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);

  framesRef.current = frames;

  // Mirror external index changes (timeline click, arrow keys, stop) into the
  // transient playhead.
  useEffect(() => {
    if (playhead.index !== currentFrameIndex) {
      playhead.index = currentFrameIndex;
      playhead.elapsed = 0;
      emitPlayheadTick();
    }
  }, [currentFrameIndex]);

  // Keep the playhead inside the timeline when frames are removed.
  useEffect(() => {
    if (frames.length === 0) {
      if (playhead.index !== 0) {
        playhead.index = 0;
        useUIStore.getState().setCurrentFrameIndex(0);
      }
      return;
    }
    if (currentFrameIndex > frames.length - 1) {
      useUIStore.getState().setCurrentFrameIndex(frames.length - 1);
    }
  }, [frames.length, currentFrameIndex]);

  useEffect(() => {
    playhead.playing = isPlaying;

    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      emitPlayheadTick();
      return;
    }

    lastTimeRef.current = performance.now();

    const step = (time: number) => {
      const list = framesRef.current;
      // Cap the delta so a backgrounded tab doesn't fast-forward on return.
      const delta = Math.min(250, time - lastTimeRef.current) * speed;
      lastTimeRef.current = time;

      if (list.length === 0) {
        rafRef.current = requestAnimationFrame(step);
        return;
      }

      let index = playhead.index;
      let elapsed = playhead.elapsed + delta;
      let stopped = false;

      // Advance across as many frames as the delta covers, so very short
      // durations still play at the right speed.
      for (let guard = 0; guard <= list.length + 1; guard += 1) {
        const frame = list[Math.min(index, list.length - 1)];
        const duration = frame?.hidden ? 0 : Math.max(1, frame?.durationMs ?? 100);

        if (duration > 0 && elapsed < duration) break;
        elapsed -= duration;
        index += 1;

        if (index >= list.length) {
          if (loop) {
            index = 0;
          } else {
            index = list.length - 1;
            elapsed = Math.max(0, (list[index]?.durationMs ?? 1) - 1);
            stopped = true;
            break;
          }
        }
      }

      const indexChanged = index !== playhead.index;
      playhead.index = index;
      playhead.elapsed = Math.max(0, elapsed);
      emitPlayheadTick();

      if (indexChanged) {
        // Mirror to React state without resetting sub-frame progress.
        useUIStore.setState({ currentFrameIndex: index });
      }

      if (stopped) {
        playhead.playing = false;
        useUIStore.getState().pause();
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [isPlaying, loop, speed]);
}

/* -------------------------------------------------------------------------- */
/* Transport commands                                                         */
/* -------------------------------------------------------------------------- */

export function usePlayback() {
  const seek = useCallback((index: number) => {
    const list = useProjectStore.getState().project.frames;
    if (list.length === 0) return;

    const clamped = Math.max(0, Math.min(list.length - 1, index));
    playhead.index = clamped;
    playhead.elapsed = 0;
    emitPlayheadTick();
    useUIStore.getState().setCurrentFrameIndex(clamped);
  }, []);

  const next = useCallback(() => {
    const list = useProjectStore.getState().project.frames;
    const target = playhead.index + 1;
    seek(target >= list.length ? 0 : target);
  }, [seek]);

  const previous = useCallback(() => {
    const list = useProjectStore.getState().project.frames;
    const target = playhead.index - 1;
    seek(target < 0 ? list.length - 1 : target);
  }, [seek]);

  return { seek, next, previous };
}
