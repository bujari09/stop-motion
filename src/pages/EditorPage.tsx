import { useUIStore } from '@/store/uiStore';
import { useProjectActions } from '@/hooks/useProjectActions';
import { useFrameCommands } from '@/hooks/useFrameCommands';
import { usePlaybackEngine } from '@/hooks/usePlayback';
import { useAudioSync } from '@/hooks/useAudioSync';
import { useAutosave } from '@/hooks/useAutosave';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useDropZone } from '@/hooks/useDropZone';
import { TopToolbar } from '@/components/layout/TopToolbar';
import { LeftSidebar } from '@/components/layout/LeftSidebar';
import { RightSidebar } from '@/components/layout/RightSidebar';
import { StatusBar } from '@/components/layout/StatusBar';
import { DropOverlay } from '@/components/layout/DropOverlay';
import { PreviewStage } from '@/components/preview/PreviewStage';
import { Timeline } from '@/components/timeline/Timeline';
import { ExportModal } from '@/components/modals/ExportModal';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { ShortcutsModal } from '@/components/modals/ShortcutsModal';
import { RecentProjectsModal } from '@/components/modals/RecentProjectsModal';

/**
 * The editor.
 *
 * Owns the singleton hooks — playback clock, audio sync, autosave, global
 * shortcuts and the window drop zone — and lays out the five regions: toolbar,
 * left tools, preview, right inspector, timeline.
 */
export function EditorPage() {
  const actions = useProjectActions();
  const commands = useFrameCommands();
  const fullscreen = useUIStore((state) => state.fullscreenPreview);

  usePlaybackEngine();
  useAudioSync();
  useAutosave();
  useKeyboardShortcuts(actions);
  useResponsiveLayout();

  const { isDragging } = useDropZone({
    onImages: (files) => void actions.importImages(files),
    onVideo: (file) => void actions.importVideo(file),
    onAudio: (files) => void actions.addAudioFiles(files),
    onProject: (file) => void actions.openProject(file),
  });

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg">
      <TopToolbar actions={actions} />

      <div className="flex min-h-0 flex-1">
        <LeftSidebar actions={actions} commands={commands} />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <PreviewStage actions={actions} />
          {!fullscreen && <Timeline commands={commands} />}
        </main>

        <RightSidebar />
      </div>

      <StatusBar />

      <DropOverlay visible={isDragging} />
      <ExportModal actions={actions} />
      <SettingsModal />
      <ShortcutsModal />
      <RecentProjectsModal actions={actions} />
    </div>
  );
}
