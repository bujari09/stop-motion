import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  /** Right-aligned value readout (slider values, units…). */
  value?: ReactNode;
  className?: string;
  children: ReactNode;
  /** Renders label and control side by side instead of stacked. */
  inline?: boolean;
}

/** Consistent label/control wrapper used by every properties panel row. */
export function Field({ label, htmlFor, hint, value, className, children, inline }: FieldProps) {
  return (
    <div className={cn(inline ? 'flex items-center gap-3' : 'space-y-1.5', className)}>
      <div className={cn('flex items-baseline justify-between gap-2', inline && 'w-24 shrink-0')}>
        <label
          htmlFor={htmlFor}
          className="text-[11px] font-medium tracking-wide text-muted uppercase"
        >
          {label}
        </label>
        {value !== undefined && (
          <span className="font-mono text-[11px] text-faint tabular-nums">{value}</span>
        )}
      </div>
      <div className={cn(inline && 'flex-1')}>{children}</div>
      {hint && <p className="text-[11px] leading-snug text-faint">{hint}</p>}
    </div>
  );
}
