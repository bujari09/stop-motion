import { AnimatePresence, motion } from 'framer-motion';
import { UploadCloud } from 'lucide-react';

/** Full-window affordance shown while files are dragged over the app. */
export function DropOverlay({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="pointer-events-none fixed inset-0 z-90 flex items-center justify-center bg-canvas/80 backdrop-blur-sm"
        >
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-accent bg-surface/90 px-10 py-8">
            <UploadCloud className="size-8 text-accent" />
            <p className="text-sm font-medium text-fg">Drop to add to your project</p>
            <p className="max-w-xs text-center text-xs text-faint">
              ZIP archives become frames · images are appended · MP3/WAV/OGG become audio tracks ·
              .smproj files open a project
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
