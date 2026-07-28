import { useId, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/utils/cn';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

interface TooltipProps {
  label: ReactNode;
  /** Rendered dimmed after the label — for keyboard shortcuts. */
  shortcut?: string;
  side?: TooltipSide;
  children: ReactNode;
  disabled?: boolean;
}

const SIDE_CLASSES: Record<TooltipSide, string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

/**
 * Lightweight tooltip. Shows on hover *and* keyboard focus so the whole toolbar
 * stays discoverable without a mouse.
 */
export function Tooltip({ label, shortcut, side = 'bottom', children, disabled }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();

  if (disabled) return <>{children}</>;

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      aria-describedby={open ? id : undefined}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className={cn(
              'pointer-events-none absolute z-50 flex items-center gap-1.5 rounded-sm',
              'border border-line bg-surface-3 px-2 py-1 text-xs whitespace-nowrap text-fg',
              'shadow-lg shadow-black/30',
              SIDE_CLASSES[side],
            )}
          >
            {label}
            {shortcut && (
              <kbd className="rounded-xs bg-surface px-1 font-mono text-[10px] text-faint">
                {shortcut}
              </kbd>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
