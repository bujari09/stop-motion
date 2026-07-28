import { useEffect, useRef } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { rememberRecentProject, writeAutosave } from '@/services/projectIO';
import { AUTOSAVE_INTERVAL_MS } from '@/utils/constants';

/**
 * Periodically persists the document to localStorage (binaries already live in
 * IndexedDB). Writes are debounced by an interval rather than fired per edit —
 * a slider drag would otherwise serialise the project hundreds of times.
 */
export function useAutosave(enabled = true): void {
  const dirty = useProjectStore((state) => state.dirty);
  const lastSerialized = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const timer = window.setInterval(() => {
      const state = useProjectStore.getState();
      if (!state.dirty) return;
      if (state.project.updatedAt === lastSerialized.current) return;

      writeAutosave(state.project);
      rememberRecentProject(state.project);
      lastSerialized.current = state.project.updatedAt;
    }, AUTOSAVE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [enabled]);

  // Best-effort final save when the tab goes away.
  useEffect(() => {
    if (!enabled) return;

    const flush = () => {
      const state = useProjectStore.getState();
      if (state.dirty) {
        writeAutosave(state.project);
        rememberRecentProject(state.project);
      }
    };

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [enabled]);

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}
