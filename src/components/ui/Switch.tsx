import { cn } from './cn';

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
        'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-100',
        checked ? 'bg-ui-accent' : 'bg-ui-line2',
        disabled && 'opacity-40',
      )}
    >
      <span className={cn('h-3 w-3 rounded-full bg-ui-text transition-transform duration-100', checked ? 'translate-x-[14px]' : 'translate-x-[2px]')} />
    </button>
  );
}
