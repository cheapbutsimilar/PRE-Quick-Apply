import { motion, type HTMLMotionProps } from 'framer-motion';
import { forwardRef, type ReactNode } from 'react';
import { cn } from './cn';
import { spring } from './motion';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary:
    'text-white bg-gradient-to-b from-[#8b99ff] to-[#5d6bf0] shadow-[0_1px_0_0_rgba(255,255,255,0.35)_inset,0_10px_30px_-10px_rgba(110,125,255,0.8)] ring-1 ring-[#a9b3ff]/40 hover:brightness-110',
  secondary: 'text-ink-100 bg-white/[0.06] ring-1 ring-white/[0.08] hover:bg-white/[0.1] shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset]',
  ghost: 'text-ink-200 hover:text-white hover:bg-white/[0.06]',
  danger: 'text-rose bg-rose/[0.08] ring-1 ring-rose/25 hover:bg-rose/[0.14]',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, children, className, disabled, ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type="button"
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97, y: 0 }}
      transition={spring.snappy}
      disabled={disabled || loading}
      className={cn(
        'relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-[10px] font-medium transition-[filter,background-color,color] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'h-7 px-2.5 text-[12px]',
        size === 'md' && 'h-8 px-3 text-[12.5px]',
        size === 'lg' && 'h-11 px-4 text-[13.5px]',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </motion.button>
  );
});
