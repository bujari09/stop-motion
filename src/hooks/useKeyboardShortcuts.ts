import { useEffect } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { toast, useUIStore } from '@/store/uiStore';
import { useFrameCommands } from './useFrameCommands';
import { usePlayback } from './usePlayback';
import type { ProjectActions } from './useProjectActions';

/** True when the user is typing — shortcuts must stay out of the way. */
function isEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    target.getAttribute('role') === 'slider'
  );
}

export interface ShortcutDefinition {
  keys: string;
  description: string;
  group: 'Playback' | 'Editing' | 'File' | 'View';
}

/** Documented in the shortcuts dialog — keep in sync with the handler below. */
export const SHORTCUTS: ShortcutDefinition[] = [
  { keys: 'Space', description: 'Play / pause', group: 'Playback' },
  { keys: '←', description: 'Previous frame', group: 'Playback' },
  { keys: '→', description: 'Next frame', group: 'Playback' },
  { keys: 'Home / End', description: 'First / last frame', group: 'Playback' },
  { keys: 'L', description: 'Toggle loop', group: 'Playback' },

  { keys: 'Del', description: 'Delete selection (frame or text/emoji)', group: 'Editing' },
  { keys: 'Ctrl+C', description: 'Copy frames', group: 'Editing' },
  { keys: 'Ctrl+X', description: 'Cut frames', group: 'Editing' },
  { keys: 'Ctrl+V', description: 'Paste frames', group: 'Editing' },
  { keys: 'Ctrl+D', description: 'Duplicate frames', group: 'Editing' },
  { keys: 'Ctrl+A', description: 'Select all frames', group: 'Editing' },
  { keys: 'Ctrl+Z', description: 'Undo', group: 'Editing' },
  { keys: 'Ctrl+Y', description: 'Redo', group: 'Editing' },
  { keys: 'B', description: 'Insert blank frame', group: 'Editing' },

  { keys: 'Ctrl+S', description: 'Save project', group: 'File' },
  { keys: 'Ctrl+O', description: 'Open project', group: 'File' },
  { keys: 'Ctrl+I', description: 'Add images', group: 'File' },
  { keys: 'Ctrl+E', description: 'Export', group: 'File' },

  { keys: 'F', description: 'Fullscreen preview', group: 'View' },
  { keys: 'O', description: 'Toggle onion skin', group: 'View' },
  { keys: '?', description: 'Keyboard shortcuts', group: 'View' },
];

/**
 * Global keyboard map. Bound once at the editor level; every action delegates to
 * the same command hooks the buttons use, so there is a single implementation
 * per behaviour.
 */
export function useKeyboardShortcuts(actions: ProjectActions): void {
  const commands = useFrameCommands();
  const { next, previous, seek } = usePlayback();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const ui = useUIStore.getState();
      const project = useProjectStore.getState();
      const mod = event.ctrlKey || event.metaKey;

      if (event.key === 'Escape') {
        if (ui.fullscreenPreview) {
          ui.setFullscreenPreview(false);
          return;
        }
        if (ui.modal) {
          ui.closeModal();
          return;
        }
        ui.clearSelection();
        return;
      }

      // Never steal keys while typing, and let dialogs own the keyboard.
      if (isEditingTarget(event.target) || ui.modal) return;

      /* ---------------------------------------------------------- file */
      if (mod && !event.shiftKey) {
        switch (event.key.toLowerCase()) {
          case 's':
            event.preventDefault();
            void actions.saveProject();
            return;
          case 'o':
            event.preventDefault();
            void actions.pickAndOpenProject();
            return;
          case 'i':
            event.preventDefault();
            void actions.pickAndImportImages();
            return;
          case 'e':
            event.preventDefault();
            ui.openModal('export');
            return;
          case 'z':
            event.preventDefault();
            project.undo();
            return;
          case 'y':
            event.preventDefault();
            project.redo();
            return;
          case 'c': {
            event.preventDefault();
            const count = commands.copy();
            if (count) toast.info(`Copied ${count} frame${count === 1 ? '' : 's'}`);
            return;
          }
          case 'x': {
            event.preventDefault();
            commands.cut();
            return;
          }
          case 'v':
            event.preventDefault();
            commands.paste();
            return;
          case 'd':
            event.preventDefault();
            commands.duplicate();
            return;
          case 'a':
            event.preventDefault();
            commands.selectAll();
            return;
          default:
            break;
        }
      }

      // Ctrl+Shift+Z is the other conventional redo.
      if (mod && event.shiftKey && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        project.redo();
        return;
      }

      if (mod) return;

      /* ------------------------------------------------------ transport */
      switch (event.key) {
        case ' ':
          event.preventDefault();
          ui.togglePlay();
          return;
        case 'ArrowLeft':
          event.preventDefault();
          previous();
          return;
        case 'ArrowRight':
          event.preventDefault();
          next();
          return;
        case 'Home':
          event.preventDefault();
          seek(0);
          return;
        case 'End':
          event.preventDefault();
          seek(project.project.frames.length - 1);
          return;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          // Delete only what's selected: a text/emoji layer if one is active,
          // otherwise the selected frames — never the whole clip by surprise.
          if (ui.selection.kind === 'text') {
            project.deleteText(ui.selection.id);
            ui.clearSelection();
          } else {
            commands.remove();
          }
          return;
        default:
          break;
      }

      /* ----------------------------------------------------------- view */
      switch (event.key.toLowerCase()) {
        case 'l':
          ui.setLoop(!ui.loop);
          return;
        case 'f':
          ui.setFullscreenPreview(!ui.fullscreenPreview);
          return;
        case 'o':
          project.updateOnionSkin({ enabled: !project.project.settings.onionSkin.enabled });
          return;
        case 'b':
          commands.insertBlank();
          return;
        case '?':
          ui.openModal('shortcuts');
          return;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions, commands, next, previous, seek]);
}
