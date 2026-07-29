import { useEffect, useState } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { toast, useUIStore } from '@/store/uiStore';
import { assetStore } from '@/services/assetStore';
import { readAutosave } from '@/services/projectIO';

/**
 * One-time boot sequence: apply the theme, restore assets from IndexedDB, then
 * reopen the autosaved document. Assets are hydrated *before* the project so the
 * first render already has images to draw.
 */
export function useBootstrap(): { ready: boolean } {
  const [ready, setReady] = useState(false);
  const theme = useUIStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      await assetStore.hydrate();
      if (cancelled) return;

      const autosave = readAutosave();
      if (
        useUIStore.getState().restoreSession &&
        autosave &&
        autosave.project.frames.length > 0
      ) {
        useProjectStore.getState().replaceProject(autosave.project);
        toast.info(
          'Restored your last session',
          `${autosave.project.frames.length} frames recovered from autosave.`,
        );
      }

      setReady(true);
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  return { ready };
}
