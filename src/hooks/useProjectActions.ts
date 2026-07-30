import { useCallback, useRef } from 'react';
import type { ExportSettings, Project } from '@/types';
import { useProjectStore } from '@/store/projectStore';
import { toast, useUIStore } from '@/store/uiStore';
import { assetStore } from '@/services/assetStore';
import { audioEngine } from '@/services/audioEngine';
import { importImageFiles } from '@/services/zipImport';
import { importVideoAsClip } from '@/services/videoImport';
import {
  clearAutosave,
  loadProjectFile,
  projectFilename,
  projectToJsonBlob,
  projectToZipBlob,
  rememberRecentProject,
  writeAutosave,
} from '@/services/projectIO';
import { runExport } from '@/services/exportService';
import { createAudioTrack } from '@/utils/factories';
import { downloadBlob, isSupportedAudio, pickFiles, VIDEO_ACCEPT } from '@/utils/file';
import { pluralize } from '@/utils/format';

/**
 * File-level commands: import, open, save, export.
 *
 * Every entry point (toolbar button, keyboard shortcut, drop zone, empty-state
 * CTA) routes through this hook, so progress reporting, error handling and
 * toasts behave identically no matter how the action was triggered.
 */
export function useProjectActions() {
  const exportAbortRef = useRef<AbortController | null>(null);

  /* ------------------------------------------------------------- importing */

  const importImages = useCallback(async (files: File[]) => {
    const ui = useUIStore.getState();
    if (files.length === 0) return;

    ui.setImportProgress({ active: true, progress: 0, message: 'Importing images…', skipped: [] });

    try {
      const { fps } = useProjectStore.getState().project.settings;
      const result = await importImageFiles(files, {
        fps,
        onProgress: (progress, message) => ui.setImportProgress({ progress, message }),
      });

      if (result.frames.length === 0) {
        toast.warning('Nothing imported', 'Only PNG, JPG and WebP images are supported.');
        return;
      }

      useProjectStore.getState().addFrames(result.frames);
      toast.success(`Added ${pluralize(result.frames.length, 'frame')}`);
    } catch (error) {
      toast.error('Import failed', (error as Error)?.message);
    } finally {
      setTimeout(() => ui.resetImportProgress(), 400);
    }
  }, []);

  const pickAndImportImages = useCallback(async () => {
    const files = await pickFiles('image/png,image/jpeg,image/webp', true);
    if (files.length) await importImages(files);
  }, [importImages]);

  const importVideo = useCallback(async (file: File) => {
    const ui = useUIStore.getState();
    ui.setImportProgress({ active: true, progress: 0, message: 'Adding video…', skipped: [] });

    try {
      const { frame } = await importVideoAsClip(file, (progress, message) =>
        ui.setImportProgress({ progress, message }),
      );

      useProjectStore.getState().addFrames([frame]);
      const index = useProjectStore.getState().project.frames.length - 1;
      ui.setCurrentFrameIndex(Math.max(0, index));

      toast.success('Video added', 'Trim, move, filter and animate it like any clip.');
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      toast.error('Video import failed', (error as Error)?.message ?? 'The video could not be read.');
    } finally {
      setTimeout(() => ui.resetImportProgress(), 400);
    }
  }, []);

  const pickAndImportVideo = useCallback(async () => {
    const [file] = await pickFiles(VIDEO_ACCEPT);
    if (file) await importVideo(file);
  }, [importVideo]);

  /* ----------------------------------------------------------------- audio */

  const addAudioFiles = useCallback(async (files: File[]) => {
    const supported = files.filter((file) => isSupportedAudio(file.name));
    if (supported.length === 0) {
      toast.warning('Unsupported audio', 'Use MP3, WAV or OGG files.');
      return;
    }

    for (const file of supported) {
      try {
        const meta = await assetStore.add(file, { name: file.name, kind: 'audio' });
        useProjectStore
          .getState()
          .addAudioTrack(createAudioTrack(meta.id, file.name, meta.duration ?? 0));
      } catch (error) {
        toast.error(`Could not add ${file.name}`, (error as Error)?.message);
      }
    }

    toast.success(`Added ${pluralize(supported.length, 'audio track')}`);
  }, []);

  const pickAndAddAudio = useCallback(async () => {
    const files = await pickFiles('audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg', true);
    if (files.length) await addAudioFiles(files);
  }, [addAudioFiles]);

  /* ----------------------------------------------------------- open / save */

  const openProject = useCallback(async (file: File) => {
    const ui = useUIStore.getState();
    ui.setImportProgress({ active: true, progress: 0.1, message: 'Opening project…', skipped: [] });

    try {
      const { project, missing } = await loadProjectFile(file);
      audioEngine.pauseAll();
      useProjectStore.getState().replaceProject(project);
      ui.stop();
      ui.clearSelection();
      rememberRecentProject(project);

      toast.success(
        `Opened “${project.name}”`,
        missing.length ? `${missing.length} asset(s) could not be restored.` : undefined,
      );
    } catch (error) {
      toast.error('Could not open project', (error as Error)?.message);
    } finally {
      ui.resetImportProgress();
    }
  }, []);

  const pickAndOpenProject = useCallback(async () => {
    const [file] = await pickFiles('.json,.smproj,.zip,application/json,application/zip');
    if (file) await openProject(file);
  }, [openProject]);

  const loadProject = useCallback((project: Project) => {
    audioEngine.pauseAll();
    useProjectStore.getState().replaceProject(project);
    useUIStore.getState().stop();
    useUIStore.getState().clearSelection();
  }, []);

  const saveProject = useCallback(async () => {
    const { project } = useProjectStore.getState();
    try {
      const blob = await projectToJsonBlob(project);
      downloadBlob(blob, projectFilename(project, 'smproj.json'));
      useProjectStore.getState().markSaved();
      writeAutosave(project);
      rememberRecentProject(project);
      toast.success('Project saved', 'Images are embedded in the file.');
    } catch (error) {
      toast.error('Save failed', (error as Error)?.message);
    }
  }, []);

  const saveProjectArchive = useCallback(async () => {
    const { project } = useProjectStore.getState();
    try {
      const blob = await projectToZipBlob(project);
      downloadBlob(blob, projectFilename(project, 'zip'));
      useProjectStore.getState().markSaved();
      toast.success('Project archive saved', 'project.json plus an assets folder.');
    } catch (error) {
      toast.error('Save failed', (error as Error)?.message);
    }
  }, []);

  const newProject = useCallback(() => {
    // Starting fresh throws away whatever is open (including a session restored
    // from autosave), so confirm while there is anything to lose.
    const { project } = useProjectStore.getState();
    const hasWork =
      project.frames.length > 0 || project.texts.length > 0 || project.audio.length > 0;
    if (hasWork && !window.confirm('Start a new project? The current one will be cleared.')) {
      return;
    }

    audioEngine.pauseAll();
    useProjectStore.getState().resetProject();
    useUIStore.getState().stop();
    useUIStore.getState().clearSelection();
    clearAutosave();
    toast.info('New project created');
  }, []);

  /* --------------------------------------------------------------- export */

  const exportProject = useCallback(async (settings: ExportSettings) => {
    const ui = useUIStore.getState();
    const { project } = useProjectStore.getState();

    if (project.frames.length === 0) {
      toast.warning('Nothing to export', 'Import some frames first.');
      return;
    }

    ui.pause();
    audioEngine.pauseAll();

    const controller = new AbortController();
    exportAbortRef.current = controller;
    ui.setExportProgress({ stage: 'preparing', progress: 0, message: 'Preparing…' });

    try {
      const { blob, filename } = await runExport({
        project,
        settings,
        signal: controller.signal,
        onProgress: (progress) => ui.setExportProgress(progress),
      });

      downloadBlob(blob, filename);
      ui.setExportProgress({ stage: 'done', progress: 1, message: 'Export complete' });
      toast.success('Export complete', filename);
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') {
        ui.resetExportProgress();
        toast.info('Export cancelled');
        return;
      }
      ui.setExportProgress({
        stage: 'error',
        progress: 0,
        message: (error as Error)?.message ?? 'Export failed',
      });
      toast.error('Export failed', (error as Error)?.message);
    } finally {
      exportAbortRef.current = null;
    }
  }, []);

  const cancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  return {
    importImages,
    pickAndImportImages,
    importVideo,
    pickAndImportVideo,
    addAudioFiles,
    pickAndAddAudio,
    openProject,
    pickAndOpenProject,
    loadProject,
    saveProject,
    saveProjectArchive,
    newProject,
    exportProject,
    cancelExport,
  };
}

export type ProjectActions = ReturnType<typeof useProjectActions>;
