import { useUIStore } from '@/store/uiStore';
import { SHORTCUTS } from '@/hooks/useKeyboardShortcuts';
import { Modal } from '@/components/ui';

const GROUPS = ['Playback', 'Editing', 'File', 'View'] as const;

/** Reference sheet for every global shortcut. */
export function ShortcutsModal() {
  const open = useUIStore((state) => state.modal === 'shortcuts');
  const closeModal = useUIStore((state) => state.closeModal);

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Keyboard shortcuts"
      description="Shortcuts are disabled while typing in a field."
      size="md"
    >
      <div className="grid gap-6 sm:grid-cols-2">
        {GROUPS.map((group) => (
          <section key={group}>
            <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
              {group}
            </h3>
            <dl className="space-y-1">
              {SHORTCUTS.filter((shortcut) => shortcut.group === group).map((shortcut) => (
                <div
                  key={shortcut.keys}
                  className="flex items-center justify-between gap-4 rounded-sm px-2 py-1 odd:bg-surface-2"
                >
                  <dt className="text-xs text-muted">{shortcut.description}</dt>
                  <dd>
                    <kbd className="rounded-xs border border-line bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-fg">
                      {shortcut.keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
