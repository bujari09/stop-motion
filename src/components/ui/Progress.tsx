import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';

interface ProgressProps {
  /** 0–1 */
  value: number;
  label?: string;
  detail?: string;
  className?: string;
  /** Renders an indeterminate shimmer when the total is unknown. */
  indeterminate?: boolean;
}

export function Progress({ value, label, detail, className, indeterminate }: ProgressProps) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);

  return (
    <div className={cn('space-y-1.5', className)}>
      {(label || detail) && (
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="truncate text-muted">{label}</span>
          <span className="font-mono text-faint tabular-nums">
            {indeterminate ? '' : `${percent}%`}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={indeterminate ? undefined : percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
      >
        {indeterminate ? (
          <motion.div
            className="h-full w-1/3 rounded-full bg-accent"
            animate={{ x: ['-100%', '300%'] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          />
        ) : (
          <motion.div
            className="h-full rounded-full bg-accent"
            animate={{ width: `${percent}%` }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          />
        )}
      </div>
      {detail && <p className="truncate text-[11px] text-faint">{detail}</p>}
    </div>
  );
}
