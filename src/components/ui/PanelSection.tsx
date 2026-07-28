import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/utils/cn';

interface PanelSectionProps {
  title: string;
  icon?: ReactNode;
  /** Right-aligned controls (reset buttons, counters…). */
  actions?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}

/** Collapsible group used throughout the side panels. */
export function PanelSection({
  title,
  icon,
  actions,
  defaultOpen = true,
  children,
  className,
}: PanelSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={cn('border-b border-line-soft last:border-b-0', className)}>
      <div className="flex items-center gap-1 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="-ml-1 flex flex-1 items-center gap-1.5 rounded-xs py-0.5 text-left text-muted transition-colors hover:text-fg"
        >
          <ChevronRight
            className={cn('size-3.5 shrink-0 transition-transform duration-200', open && 'rotate-90')}
          />
          {icon && <span className="[&_svg]:size-3.5">{icon}</span>}
          <span className="text-[11px] font-semibold tracking-wider uppercase">{title}</span>
        </button>
        {actions}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3 px-3 pt-0.5 pb-3.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
