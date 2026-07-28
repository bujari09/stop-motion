import { useEffect, useState } from 'react';
import { Clock, FolderOpen, Trash2 } from 'lucide-react';
import type { RecentProject } from '@/types';
import { useUIStore, toast } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import {
  forgetRecentProject,
  loadRecentProject,
  readRecentProjects,
} from '@/services/projectIO';
import { Button, EmptyState, IconButton, Modal } from '@/components/ui';
import { formatRelativeTime, pluralize } from '@/utils/format';

interface RecentProjectsModalProps {
  actions: ProjectActions;
}

/** Reopens documents kept in local storage from previous sessions. */
export function RecentProjectsModal({ actions }: RecentProjectsModalProps) {
  const open = useUIStore((state) => state.modal === 'recent');
  const closeModal = useUIStore((state) => state.closeModal);
  const [projects, setProjects] = useState<RecentProject[]>([]);

  useEffect(() => {
    if (open) setProjects(readRecentProjects());
  }, [open]);

  const handleOpen = (id: string) => {
    const project = loadRecentProject(id);
    if (!project) {
      toast.error('Project unavailable', 'Its data is no longer in local storage.');
      return;
    }
    actions.loadProject(project);
    closeModal();
    toast.success(`Opened “${project.name}”`);
  };

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Recent projects"
      description="Stored in this browser. Open a .smproj file to bring work in from elsewhere."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => void actions.pickAndOpenProject()}>
            Open from file…
          </Button>
          <Button onClick={closeModal}>Close</Button>
        </>
      }
    >
      {projects.length === 0 ? (
        <EmptyState
          icon={<Clock />}
          title="No recent projects"
          description="Projects you work on are remembered here automatically."
        />
      ) : (
        <ul className="space-y-1.5">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-3 py-2"
            >
              <FolderOpen className="size-4 shrink-0 text-faint" />
              <button
                type="button"
                onClick={() => handleOpen(project.id)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-xs font-medium text-fg">{project.name}</span>
                <span className="block text-[10px] text-faint">
                  {pluralize(project.frameCount, 'frame')} ·{' '}
                  {formatRelativeTime(project.updatedAt)}
                </span>
              </button>
              <IconButton
                label="Remove from list"
                icon={<Trash2 />}
                size="xs"
                showTooltip={false}
                onClick={() => {
                  forgetRecentProject(project.id);
                  setProjects(readRecentProjects());
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
