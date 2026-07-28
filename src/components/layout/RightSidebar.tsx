import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { PropertiesPanel } from '@/components/panels/PropertiesPanel';

/** Collapsible inspector column. */
export function RightSidebar() {
  const open = useUIStore((state) => state.rightPanelOpen);

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.aside
          key="right-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 300, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Properties"
          className="min-h-0 shrink-0 overflow-hidden border-l border-line bg-surface"
        >
          <div className="flex h-full w-75 flex-col">
            <header className="flex items-center gap-2 border-b border-line px-3 py-2">
              <SlidersHorizontal className="size-3.5 text-faint" />
              <h2 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                Properties
              </h2>
            </header>
            <div className="panel-scroll min-h-0 flex-1">
              <PropertiesPanel />
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
