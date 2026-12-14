import { motion } from 'framer-motion';
import { useId, type ReactNode } from 'react';
import { cn } from './cn';
import { spring } from './motion';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

/** Segmented control with a spring-animated shared-layout pill. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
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
  const id = useId();
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('relative flex rounded-[10px] bg-black/30 p-[3px] ring-1 ring-white/[0.06]', disabled && 'pointer-events-none opacity-40', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-medium transition-colors',
              size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-[12px]',
              active ? 'text-white' : 'text-ink-300 hover:text-ink-100',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={spring.layout}
                className="absolute inset-0 -z-10 rounded-[7px] bg-gradient-to-b from-white/[0.14] to-white/[0.07] shadow-[0_1px_0_0_rgba(255,255,255,0.1)_inset,0_4px_12px_-4px_rgba(0,0,0,0.6)]"
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
