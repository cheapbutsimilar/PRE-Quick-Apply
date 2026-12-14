import { motion } from 'framer-motion';
import { cn } from './cn';
import { spring } from './motion';

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-[2px] ring-1 transition-colors duration-300',
        checked ? 'bg-accent ring-accent-soft/40 shadow-glow' : 'bg-white/[0.08] ring-white/[0.08]',
        disabled && 'opacity-40',
      )}
    >
      <motion.span
        layout
        transition={spring.bouncy}
        className={cn('h-[18px] w-[18px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.4)]', checked ? 'ml-auto' : 'ml-0')}
      />
    </button>
  );
}
