import { useId } from 'react';
import { cn } from '@/utils/cn';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

/** Accessible toggle (real checkbox under the hood). */
export function Switch({ checked, onChange, label, description, disabled, className }: SwitchProps) {
  const id = useId();

  return (
    <div className={cn('flex items-start gap-3', className)}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-[18px] w-8 shrink-0 rounded-full transition-colors duration-200',
          'disabled:opacity-40',
          checked ? 'bg-accent' : 'bg-surface-3',
        )}
      >
        <span
          className={cn(
            'absolute top-[3px] size-3 rounded-full bg-white shadow transition-[left] duration-200',
            checked ? 'left-[17px]' : 'left-[3px]',
          )}
        />
      </button>
      {(label || description) && (
        <label htmlFor={id} className="cursor-pointer select-none">
          {label && <span className="block text-xs font-medium text-fg">{label}</span>}
          {description && <span className="block text-[11px] text-faint">{description}</span>}
        </label>
      )}
    </div>
  );
}
