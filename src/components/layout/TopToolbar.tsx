import { useState } from 'react';
import {
  Download,
  FileArchive,
  FilePlus2,
  FolderOpen,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Settings,
  Sun,
  Undo2,
  Upload,
  Video,
  Keyboard,
} from 'lucide-react';
import { selectCanRedo, selectCanUndo, useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { ProjectActions } from '@/hooks/useProjectActions';
import { Button, IconButton, TextInput, Tooltip } from '@/components/ui';
import { formatRelativeTime } from '@/utils/format';
import { cn } from '@/utils/cn';

interface TopToolbarProps {
  actions: ProjectActions;
}

/** Application toolbar: file operations, history, export and view toggles. */
export function TopToolbar({ actions }: TopToolbarProps) {
  const name = useProjectStore((state) => state.project.name);
  const rename = useProjectStore((state) => state.renameProject);
  const undo = useProjectStore((state) => state.undo);
  const redo = useProjectStore((state) => state.redo);
  const canUndo = useProjectStore(selectCanUndo);
  const canRedo = useProjectStore(selectCanRedo);
  const dirty = useProjectStore((state) => state.dirty);
  const lastSavedAt = useProjectStore((state) => state.lastSavedAt);

  const theme = useUIStore((state) => state.theme);
  const toggleTheme = useUIStore((state) => state.toggleTheme);
  const openModal = useUIStore((state) => state.openModal);
  const toggleLeftPanel = useUIStore((state) => state.toggleLeftPanel);
  const toggleRightPanel = useUIStore((state) => state.toggleRightPanel);
  const leftPanelOpen = useUIStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useUIStore((state) => state.rightPanelOpen);

  const [editingName, setEditingName] = useState(false);

  return (
    <header
      className="no-scrollbar flex h-(--spacing-toolbar) shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line bg-surface px-3"
      aria-label="Main toolbar"
    >
      {/* Brand + project name ------------------------------------------- */}
      <div className="flex min-w-0 shrink-0 items-center gap-2 pr-1">
        <img
          src="/jcoders.png"
          alt="JCoders"
          className="size-7 shrink-0 rounded-md object-contain"
        />

        {editingName ? (
          <TextInput
            autoFocus
            value={name}
            onChange={(event) => rename(event.target.value)}
            onBlur={() => setEditingName(false)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === 'Escape') setEditingName(false);
            }}
            className="h-7 w-44"
            aria-label="Project name"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="group flex min-w-0 flex-col items-start rounded-xs px-1 py-0.5 text-left hover:bg-surface-2"
            title="Rename project"
          >
            <span className="max-w-44 truncate text-sm font-medium text-fg">{name}</span>
            <span className="text-[10px] text-faint">
              {dirty
                ? 'Unsaved changes'
                : lastSavedAt
                  ? `Saved ${formatRelativeTime(lastSavedAt)}`
                  : 'Not saved yet'}
            </span>
          </button>
        )}
      </div>

      <div className="mx-1 h-5 w-px bg-line" />

      {/* File ------------------------------------------------------------ */}
      <Button
        size="sm"
        variant="primary"
        title="Add images"
        icon={<Upload className="size-3.5" />}
        onClick={() => void actions.pickAndImportImages()}
      >
        <span className="hidden sm:inline">Add images</span>
      </Button>

      <Button
        size="sm"
        variant="secondary"
        title="Add a video clip"
        icon={<Video className="size-3.5" />}
        onClick={() => void actions.pickAndImportVideo()}
      >
        <span className="hidden sm:inline">Add video</span>
      </Button>

      <Button
        size="sm"
        variant="secondary"
        title="New project"
        icon={<FilePlus2 className="size-3.5" />}
        onClick={actions.newProject}
      >
        <span className="hidden sm:inline">New project</span>
      </Button>
      <IconButton
        label="Open project"
        shortcut="Ctrl+O"
        icon={<FolderOpen />}
        onClick={() => void actions.pickAndOpenProject()}
      />
      <IconButton
        label="Save project"
        shortcut="Ctrl+S"
        icon={<Save />}
        onClick={() => void actions.saveProject()}
      />
      <IconButton
        label="Save as ZIP archive"
        icon={<FileArchive />}
        className="hidden lg:inline-flex"
        onClick={() => void actions.saveProjectArchive()}
      />

      <div className="mx-1 h-5 w-px bg-line" />

      {/* History --------------------------------------------------------- */}
      <IconButton
        label="Undo"
        shortcut="Ctrl+Z"
        icon={<Undo2 />}
        onClick={undo}
        disabled={!canUndo}
      />
      <IconButton
        label="Redo"
        shortcut="Ctrl+Y"
        icon={<Redo2 />}
        onClick={redo}
        disabled={!canRedo}
      />

      <div className="flex-1" />

      {/* Right cluster --------------------------------------------------- */}
      <Tooltip label="Recent projects">
        <Button
          size="sm"
          variant="ghost"
          className="hidden md:inline-flex"
          onClick={() => openModal('recent')}
        >
          Recent
        </Button>
      </Tooltip>

      <Button
        size="sm"
        variant="secondary"
        icon={<Download className="size-3.5" />}
        onClick={() => openModal('export')}
      >
        Export
      </Button>

      <div className="mx-1 h-5 w-px bg-line" />

      <IconButton
        label="Keyboard shortcuts"
        shortcut="?"
        icon={<Keyboard />}
        className="hidden md:inline-flex"
        onClick={() => openModal('shortcuts')}
      />
      <IconButton
        label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        icon={theme === 'dark' ? <Sun /> : <Moon />}
        onClick={toggleTheme}
      />
      <IconButton label="Settings" icon={<Settings />} onClick={() => openModal('settings')} />

      <div className="mx-1 h-5 w-px bg-line" />

      <IconButton
        label="Toggle left panel"
        icon={<PanelLeft />}
        active={leftPanelOpen}
        onClick={toggleLeftPanel}
        className={cn(!leftPanelOpen && 'opacity-70')}
      />
      <IconButton
        label="Toggle properties panel"
        icon={<PanelRight />}
        active={rightPanelOpen}
        onClick={toggleRightPanel}
      />
    </header>
  );
}
