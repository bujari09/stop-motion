import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { Tooltip, type TooltipSide } from './Tooltip';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name; also used as the tooltip label. */
  label: string;
  icon: ReactNode;
  shortcut?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'ghost' | 'solid' | 'danger';
  active?: boolean;
  tooltipSide?: TooltipSide;
  showTooltip?: boolean;
}

const SIZES = {
  xs: 'size-6 rounded-xs [&_svg]:size-3.5',
  sm: 'size-7.5 rounded-sm [&_svg]:size-4',
  md: 'size-9 rounded-md [&_svg]:size-[18px]',
} as const;

const VARIANTS = {
  ghost: 'text-muted hover:text-fg hover:bg-surface-2',
  solid: 'bg-surface-2 text-fg hover:bg-surface-3 border border-line',
  danger: 'text-muted hover:text-white hover:bg-danger',
} as const;

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    icon,
    shortcut,
    size = 'sm',
    variant = 'ghost',
    active,
    className,
    tooltipSide = 'bottom',
    showTooltip = true,
    ...props
  },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors duration-150',
        'disabled:pointer-events-none disabled:opacity-40',
        SIZES[size],
        VARIANTS[variant],
        active && 'bg-accent-soft text-fg hover:bg-accent-soft',
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );

  if (!showTooltip) return button;

  return (
    <Tooltip label={label} shortcut={shortcut} side={tooltipSide}>
      {button}
    </Tooltip>
  );
});
