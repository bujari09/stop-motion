import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-10',
        className,
      )}
    >
      {icon && (
        <div className="flex size-10 items-center justify-center rounded-lg bg-surface-2 text-faint [&_svg]:size-5">
          {icon}
        </div>
      )}
      <div className="space-y-1">
        <p className={cn('font-medium text-fg', compact ? 'text-xs' : 'text-sm')}>{title}</p>
        {description && (
          <p className="mx-auto max-w-xs text-[11px] leading-relaxed text-faint">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
