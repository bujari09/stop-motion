import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';

export interface ContextMenuItem {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface FrameContextMenuProps {
  x: number;
  y: number;
  items: Array<ContextMenuItem | 'separator'>;
  onClose: () => void;
}

/** Right-click menu for timeline frames. Closes on any outside interaction. */
export function FrameContextMenu({ x, y, items, onClose }: FrameContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  // Keep the menu inside the viewport.
  const left = Math.min(x, window.innerWidth - 220);
  const top = Math.min(y, window.innerHeight - items.length * 30 - 16);

  return createPortal(
    <motion.div
      ref={ref}
      role="menu"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.12 }}
      style={{ left, top }}
      className={cn(
        'fixed z-150 w-52 overflow-hidden rounded-md border border-line bg-surface-2 py-1',
        'shadow-2xl shadow-black/50',
      )}
    >
      {items.map((item, index) =>
        item === 'separator' ? (
          <div key={`sep-${index}`} className="my-1 h-px bg-line-soft" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              item.onSelect();
              onClose();
            }}
            className={cn(
              'flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition-colors',
              'disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-3.5',
              item.danger ? 'text-danger hover:bg-danger hover:text-white' : 'text-fg hover:bg-surface-3',
            )}
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.shortcut && (
              <kbd className="font-mono text-[10px] text-faint">{item.shortcut}</kbd>
            )}
          </button>
        ),
      )}
    </motion.div>,
    document.body,
  );
}
