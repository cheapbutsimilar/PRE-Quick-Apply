import type { ReactNode } from 'react';
import { cn } from './cn';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

/** Native-style segmented control: one gray "pressed" segment, no animation. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  disabled,
  ariaLabel,
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('flex h-6 rounded-md border border-ui-line bg-ui-field p-px', disabled && 'pointer-events-none opacity-40', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            disabled={disabled}
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex flex-1 items-center justify-center whitespace-nowrap rounded-sm px-2 text-[11px]',
              active ? 'bg-ui-line2 text-ui-text' : 'text-ui-muted hover:text-ui-text',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
