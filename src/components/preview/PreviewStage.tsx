import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { FileImage, Film, Upload, Video } from 'lucide-react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import { Button, EmptyState, Progress } from '@/components/ui';
import { PreviewCanvas } from './PreviewCanvas';
import { PlaybackControls } from './PlaybackControls';
import type { ProjectActions } from '@/hooks/useProjectActions';
import { cn } from '@/utils/cn';

interface PreviewStageProps {
  actions: ProjectActions;
}

/**
 * Centre column: the canvas, its status overlay and the transport bar.
 * Doubles as the app's onboarding surface while the project is empty.
 */
export function PreviewStage({ actions }: PreviewStageProps) {
  const frames = useProjectStore((state) => state.project.frames);
  const settings = useProjectStore((state) => state.project.settings);
  const currentFrameIndex = useUIStore((state) => state.currentFrameIndex);
  const frameCount = frames.length;
  const currentFrame = frames[currentFrameIndex];
  const importProgress = useUIStore((state) => state.importProgress);
  const fullscreen = useUIStore((state) => state.fullscreenPreview);

  const frameLabel = useMemo(() => {
    if (frameCount === 0) return 'No frames';
    return currentFrame?.name || `Frame ${currentFrameIndex + 1}`;
  }, [currentFrame, currentFrameIndex, frameCount]);

  return (
    <section
      className={cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col bg-canvas',
        fullscreen && 'fixed inset-0 z-90',
      )}
      aria-label="Preview"
    >
      {/* Status strip ---------------------------------------------------- */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface/60 px-3 py-1.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="size-3.5 shrink-0 text-faint" />
          <span className="truncate font-medium text-muted">{frameLabel}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-faint">
          <span>
            {settings.width}×{settings.height}
          </span>
          <span className="text-line">|</span>
          <span>{settings.fps} fps</span>
        </div>
      </div>

      {/* Canvas ---------------------------------------------------------- */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
        {frameCount === 0 ? (
          <EmptyState
            icon={<FileImage />}
            title="Nothing on the timeline yet"
            description="Add images or a video to get started — a video drops in as a real clip you can trim, move and animate. You can also drop files anywhere in the window."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="primary"
                  icon={<Upload className="size-4" />}
                  onClick={() => void actions.pickAndImportImages()}
                >
                  Add images
                </Button>
                <Button
                  icon={<Video className="size-4" />}
                  onClick={() => void actions.pickAndImportVideo()}
                >
                  Add video
                </Button>
              </div>
            }
          />
        ) : (
          <PreviewCanvas />
        )}

        {/* Import overlay ------------------------------------------------ */}
        {importProgress.active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 flex items-center justify-center bg-canvas/85 backdrop-blur-sm"
          >
            <div className="w-72 rounded-lg border border-line bg-surface p-4 shadow-xl">
              <Progress
                value={importProgress.progress}
                label="Importing"
                detail={importProgress.message}
              />
            </div>
          </motion.div>
        )}
      </div>

      <PlaybackControls />
    </section>
  );
}
