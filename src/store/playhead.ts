/**
 * Transient playhead state.
 *
 * The playhead moves at 60 Hz. Pushing that through React state would re-render
 * the whole editor on every animation frame, so it lives in a plain mutable
 * object instead: the playback clock writes to it, the preview canvas reads from
 * it, and only *frame index changes* (a handful per second) are mirrored into
 * the Zustand store for the UI to observe.
 */

export interface PlayheadState {
  /** Index of the frame currently on screen. */
  index: number;
  /** Milliseconds elapsed inside that frame. */
  elapsed: number;
  playing: boolean;
}

export const playhead: PlayheadState = {
  index: 0,
  elapsed: 0,
  playing: false,
};

type TickListener = (state: PlayheadState) => void;

const listeners = new Set<TickListener>();

/** Registers a per-frame callback (the preview canvas' draw call). */
export function onPlayheadTick(listener: TickListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitPlayheadTick(): void {
  for (const listener of listeners) listener(playhead);
}

export function resetPlayhead(index = 0): void {
  playhead.index = index;
  playhead.elapsed = 0;
  emitPlayheadTick();
}
