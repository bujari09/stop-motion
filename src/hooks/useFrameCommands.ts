import { useCallback, useMemo } from 'react';
import type { Frame, FrameId } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import { getSelectionAnchor, setSelectionAnchor, useUIStore } from '@/store/uiStore';
import { cloneFrame, frameDurationForFps } from '@/utils/factories';
import { range } from '@/utils/array';

/**
 * Every frame operation the UI can trigger, in one place.
 *
 * The timeline toolbar, the frame context menu and the keyboard shortcuts all
 * call into this hook, so behaviour (what happens to the selection after a
 * delete, where a paste lands, …) is defined exactly once.
 */
export function useFrameCommands() {
  const frames = useProjectStore((state) => state.project.frames);
  const selection = useUIStore((state) => state.selection);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const clipboard = useUIStore((state) => state.clipboard);

  const selectedIds = useMemo(
    () => (selection.kind === 'frames' ? selection.ids : []),
    [selection],
  );

  const selectedFrames = useMemo(() => {
    const ids = new Set(selectedIds);
    return frames.filter((frame) => ids.has(frame.id));
  }, [frames, selectedIds]);

  /** Frames the command should act on: the selection, else the current frame. */
  const targetIds = useMemo(() => {
    if (selectedIds.length > 0) return selectedIds;
    const current = frames[currentFrameIndex];
    return current ? [current.id] : [];
  }, [selectedIds, frames, currentFrameIndex]);

  /* ----------------------------------------------------------- selection */

  const selectAt = useCallback(
    (index: number, mode: 'replace' | 'toggle' | 'range' = 'replace') => {
      const frame = frames[index];
      if (!frame) return;

      const ui = useUIStore.getState();

      if (mode === 'range') {
        const anchor = getSelectionAnchor();
        const ids = range(anchor, index)
          .map((i) => frames[i]?.id)
          .filter((id): id is FrameId => Boolean(id));
        ui.selectFrames(ids);
        ui.setCurrentFrameIndex(index);
        return;
      }

      ui.selectFrame(frame.id, index, mode);
      if (mode === 'replace') setSelectionAnchor(index);
    },
    [frames],
  );

  const selectAll = useCallback(() => {
    useUIStore.getState().selectFrames(frames.map((frame) => frame.id));
  }, [frames]);

  /* ------------------------------------------------------------ clipboard */

  const copy = useCallback(() => {
    const ids = new Set(targetIds);
    const picked = frames.filter((frame) => ids.has(frame.id));
    if (picked.length === 0) return 0;
    useUIStore.getState().setClipboard(picked.map((frame) => cloneFrame(frame)));
    return picked.length;
  }, [frames, targetIds]);

  const paste = useCallback(() => {
    if (clipboard.length === 0) return 0;

    // Paste lands right after the last selected frame (or the playhead).
    const lastIndex = targetIds.length
      ? Math.max(...targetIds.map((id) => frames.findIndex((frame) => frame.id === id)))
      : currentFrameIndex;
    const insertIndex = Math.max(0, lastIndex + 1);

    const copies: Frame[] = clipboard.map((frame) => cloneFrame(frame));
    useProjectStore.getState().addFrames(copies, insertIndex);
    useUIStore.getState().selectFrames(copies.map((frame) => frame.id));
    useUIStore.getState().setCurrentFrameIndex(insertIndex);
    return copies.length;
  }, [clipboard, frames, targetIds, currentFrameIndex]);

  const cut = useCallback(() => {
    const count = copy();
    if (count > 0) {
      useProjectStore.getState().deleteFrames(targetIds);
      useUIStore.getState().clearSelection();
    }
    return count;
  }, [copy, targetIds]);

  /* ------------------------------------------------------------ mutations */

  const duplicate = useCallback(() => {
    if (targetIds.length === 0) return 0;
    const created = useProjectStore.getState().duplicateFrames(targetIds);
    useUIStore.getState().selectFrames(created);
    return created.length;
  }, [targetIds]);

  const remove = useCallback(() => {
    if (targetIds.length === 0) return 0;
    const firstIndex = Math.min(
      ...targetIds.map((id) => frames.findIndex((frame) => frame.id === id)),
    );
    useProjectStore.getState().deleteFrames(targetIds);
    useUIStore.getState().clearSelection();
    const nextIndex = Math.max(0, Math.min(firstIndex, frames.length - targetIds.length - 1));
    useUIStore.getState().setCurrentFrameIndex(nextIndex);
    return targetIds.length;
  }, [targetIds, frames]);

  const insertBlank = useCallback(
    (atIndex?: number) => {
      const index = atIndex ?? currentFrameIndex + 1;
      useProjectStore.getState().insertBlankFrame(index);
      useUIStore.getState().setCurrentFrameIndex(index);
    },
    [currentFrameIndex],
  );

  const reverse = useCallback(() => useProjectStore.getState().reverseFrames(), []);
  const shuffleFrames = useCallback(() => useProjectStore.getState().shuffleFrames(), []);

  /**
   * Sets frame duration. When timeline snapping is on, values quantise to whole
   * frames at the project's frame rate — dragging then lands on 2×, 3×… holds
   * instead of arbitrary millisecond values. Numeric entry passes `snap: false`
   * so an exact figure is always possible.
   */
  const setDuration = useCallback(
    (durationMs: number, ids?: FrameId[], options?: { snap?: boolean }) => {
      const list = ids ?? targetIds;
      const { snapEnabled } = useUIStore.getState();
      const step = frameDurationForFps(useProjectStore.getState().project.settings.fps);

      const value =
        options?.snap === false || !snapEnabled
          ? durationMs
          : Math.max(step, Math.round(durationMs / step) * step);

      useProjectStore.getState().setFrameDuration(list, value);
    },
    [targetIds],
  );

  const reset = useCallback(() => {
    if (targetIds.length === 0) return;
    useProjectStore.getState().resetFrames(targetIds);
  }, [targetIds]);

  const toggleHidden = useCallback(() => {
    if (targetIds.length === 0) return;
    const anyVisible = selectedFrames.some((frame) => !frame.hidden);
    useProjectStore.getState().patchFrames(targetIds, { frame: { hidden: anyVisible } });
  }, [targetIds, selectedFrames]);

  return {
    frames,
    selectedIds,
    selectedFrames,
    targetIds,
    clipboardSize: clipboard.length,
    selectAt,
    selectAll,
    copy,
    cut,
    paste,
    duplicate,
    remove,
    insertBlank,
    reverse,
    shuffle: shuffleFrames,
    setDuration,
    reset,
    toggleHidden,
  };
}

export type FrameCommands = ReturnType<typeof useFrameCommands>;
