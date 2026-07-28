import { useId, type ChangeEvent } from 'react';
import { cn } from '@/utils/cn';
import { Field } from './Field';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Value suffix in the readout, e.g. `%`, `px`, `°`. */
  unit?: string;
  /** Double-click the label to jump back to this value. */
  resetValue?: number;
  disabled?: boolean;
  className?: string;
  onChange: (value: number) => void;
  /** Fired once when the drag ends — used to close a history coalescing window. */
  onCommit?: (value: number) => void;
  format?: (value: number) => string;
}

/**
 * Labelled range input with a live readout. Double-clicking the row resets the
 * value, which is the fastest way back to neutral while colour grading.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  resetValue,
  disabled,
  className,
  onChange,
  onCommit,
  format,
}: SliderProps) {
  const id = useId();
  const readout = format ? format(value) : `${Number(value.toFixed(2))}${unit}`;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(Number(event.target.value));
  };

  return (
    <Field
      label={label}
      htmlFor={id}
      value={readout}
      className={cn('select-none', className)}
      // Double-click anywhere on the row restores the neutral value.
    >
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        onPointerUp={() => onCommit?.(value)}
        onKeyUp={() => onCommit?.(value)}
        onDoubleClick={() => {
          if (resetValue !== undefined) {
            onChange(resetValue);
            onCommit?.(resetValue);
          }
        }}
        aria-label={label}
      />
    </Field>
  );
}
