import { AnimatePresence, motion } from 'framer-motion';
import { Film, FolderKanban, Music, Sparkles, Type } from 'lucide-react';
import type { SidebarTab } from '@/types';
import { useUIStore } from '@/store/uiStore';
import { useProjectStore } from '@/store/projectStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import type { FrameCommands } from '@/hooks/useFrameCommands';
import { ProjectPanel } from '@/components/panels/ProjectPanel';
import { FramesPanel } from '@/components/panels/FramesPanel';
import { TextPanel } from '@/components/panels/TextPanel';
import { AudioPanel } from '@/components/panels/AudioPanel';
import { EffectsPanel } from '@/components/panels/EffectsPanel';
import { Tooltip } from '@/components/ui';
import { cn } from '@/utils/cn';

interface LeftSidebarProps {
  actions: ProjectActions;
  commands: FrameCommands;
}

const TABS: Array<{ id: SidebarTab; label: string; icon: typeof Film }> = [
  { id: 'project', label: 'Project', icon: FolderKanban },
  { id: 'frames', label: 'Frames', icon: Film },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'effects', label: 'Effects', icon: Sparkles },
];

/** Icon rail plus the active tool panel. */
export function LeftSidebar({ actions, commands }: LeftSidebarProps) {
  const tab = useUIStore((state) => state.sidebarTab);
  const setTab = useUIStore((state) => state.setSidebarTab);
  const open = useUIStore((state) => state.leftPanelOpen);
  const toggle = useUIStore((state) => state.toggleLeftPanel);

  // Separate primitive selectors — returning an object literal from a selector
  // would allocate on every store read and defeat Zustand's equality check.
  const frameCount = useProjectStore((state) => state.project.frames.length);
  const textCount = useProjectStore((state) => state.project.texts.length);
  const audioCount = useProjectStore((state) => state.project.audio.length);

  const badgeFor = (id: SidebarTab): number | null => {
    if (id === 'frames') return frameCount || null;
    if (id === 'text') return textCount || null;
    if (id === 'audio') return audioCount || null;
    return null;
  };

  return (
    <div className="flex min-h-0 shrink-0">
      {/* Rail ------------------------------------------------------------ */}
      <nav
        aria-label="Tools"
        className="flex w-(--spacing-rail) shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-2"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id && open;
          const badge = badgeFor(id);

          return (
            <Tooltip key={id} label={label} side="right">
              <button
                type="button"
                onClick={() => (tab === id && open ? toggle() : setTab(id))}
                aria-pressed={active}
                className={cn(
                  'relative flex h-12 w-13 flex-col items-center justify-center gap-1 rounded-md',
                  'transition-colors duration-150',
                  active ? 'bg-surface-3 text-fg' : 'text-faint hover:bg-surface-2 hover:text-muted',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="rail-indicator"
                    className="absolute top-1/2 -left-px h-6 w-0.5 -translate-y-1/2 rounded-r bg-accent"
                  />
                )}
                <Icon className="size-4.5" />
                <span className="text-[9px] font-medium tracking-wide uppercase">{label}</span>
                {badge !== null && (
                  <span className="absolute top-1 right-1.5 rounded-full bg-accent px-1 font-mono text-[8px] text-accent-fg">
                    {badge}
                  </span>
                )}
              </button>
            </Tooltip>
          );
        })}
      </nav>

      {/* Panel ----------------------------------------------------------- */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="left-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 288, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-0 overflow-hidden border-r border-line bg-surface"
          >
            <div className="panel-scroll h-full w-72">
              {tab === 'project' && <ProjectPanel actions={actions} />}
              {tab === 'frames' && <FramesPanel actions={actions} commands={commands} />}
              {tab === 'text' && <TextPanel />}
              {tab === 'audio' && <AudioPanel actions={actions} />}
              {tab === 'effects' && <EffectsPanel commands={commands} />}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
