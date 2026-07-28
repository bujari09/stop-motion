import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

const BASE =
  'w-full rounded-sm border border-line bg-surface-2 px-2.5 text-sm text-fg placeholder:text-faint ' +
  'transition-colors focus:border-accent focus:outline-none disabled:opacity-50';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...props }, ref) {
    return <input ref={ref} className={cn(BASE, 'h-8', className)} {...props} />;
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(BASE, 'resize-y py-2 leading-snug', className)} {...props} />;
  },
);

interface NumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}

/** Numeric input that never emits NaN and keeps min/max clamping in one place. */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { value, onChange, suffix, className, min, max, ...props },
  ref,
) {
  return (
    <div className="relative">
      <input
        ref={ref}
        type="number"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        onChange={(event) => {
          const parsed = Number(event.target.value);
          if (Number.isNaN(parsed)) return;
          const lower = min !== undefined ? Math.max(Number(min), parsed) : parsed;
          onChange(max !== undefined ? Math.min(Number(max), lower) : lower);
        }}
        className={cn(BASE, 'h-8 tabular-nums', suffix && 'pr-8', className)}
        {...props}
      />
      {suffix && (
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-faint">
          {suffix}
        </span>
      )}
    </div>
  );
});
