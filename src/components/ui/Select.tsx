import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface SelectOption<T extends string | number> {
  label: string;
  value: T;
}

interface SelectProps<T extends string | number> {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  id?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * Native `<select>` with custom chrome — keeps full keyboard/mobile behaviour
 * for free while matching the editor's dark styling.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  id,
  className,
  disabled,
  ...rest
}: SelectProps<T>) {
  const isNumeric = typeof value === 'number';

  return (
    <div className={cn('relative', className)}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const raw = event.target.value;
          onChange((isNumeric ? Number(raw) : raw) as T);
        }}
        className={cn(
          'h-8 w-full appearance-none rounded-sm border border-line bg-surface-2 pr-7 pl-2.5',
          'text-sm text-fg transition-colors focus:border-accent focus:outline-none',
          'disabled:opacity-50',
        )}
        {...rest}
      >
        {options.map((option) => (
          <option key={String(option.value)} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-faint" />
    </div>
  );
}
