import { useId } from 'react';
import { cn } from '@/utils/cn';
import { isValidHex } from '@/utils/color';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
  className?: string;
}

/** Colour swatch + hex entry, kept in sync both ways. */
export function ColorField({ label, value, onChange, onCommit, className }: ColorFieldProps) {
  const id = useId();

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="text-[11px] font-medium tracking-wide text-muted uppercase">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={value.slice(0, 7)}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => onCommit?.(value)}
          className="size-8 shrink-0 rounded-sm"
          aria-label={`${label} colour picker`}
        />
        <input
          type="text"
          value={value}
          spellCheck={false}
          onChange={(event) => {
            const next = event.target.value;
            if (isValidHex(next)) {
              onChange(next.startsWith('#') ? next : `#${next}`);
            }
          }}
          onBlur={() => onCommit?.(value)}
          className={cn(
            'h-8 w-full rounded-sm border border-line bg-surface-2 px-2 font-mono text-xs text-fg',
            'uppercase focus:border-accent focus:outline-none',
          )}
          aria-label={`${label} hex value`}
        />
      </div>
    </div>
  );
}
