import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';

export interface Segment<T extends string | number> {
  value: T;
  label: ReactNode;
  title?: string;
}

interface SegmentedControlProps<T extends string | number> {
  value: T;
  segments: ReadonlyArray<Segment<T>>;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  'aria-label'?: string;
}

/** Radio-group styled as a segmented control, with an animated selection pill. */
export function SegmentedControl<T extends string | number>({
  value,
  segments,
  onChange,
  size = 'md',
  className,
  ...rest
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      className={cn('flex gap-0.5 rounded-md border border-line bg-surface p-0.5', className)}
      {...rest}
    >
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <button
            key={String(segment.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            title={segment.title}
            onClick={() => onChange(segment.value)}
            className={cn(
              'relative flex-1 rounded-sm font-medium transition-colors',
              size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-xs',
              selected ? 'text-fg' : 'text-faint hover:text-muted',
            )}
          >
            {selected && (
              <motion.span
                layoutId={`segment-${rest['aria-label'] ?? 'default'}`}
                className="absolute inset-0 rounded-sm bg-surface-3"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{segment.label}</span>
          </button>
        );
      })}
    </div>
  );
}
