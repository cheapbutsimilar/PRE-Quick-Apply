import { cn } from './cn';

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

const GLYPH: Record<string, string> = isMac
  ? { Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Enter: '↵', Esc: 'esc', Up: '↑', Down: '↓', Tab: '⇥' }
  : { Enter: 'Enter', Esc: 'Esc', Up: '↑', Down: '↓', Tab: 'Tab' };

export function formatKeys(keys: string): string {
  return keys
    .split('+')
    .map((k) => GLYPH[k] ?? k)
    .join(isMac ? '' : '+');
}

/** Renders "Ctrl+K" as one compact keycap (⌘K on macOS). */
export function Kbd({ keys, className, onAccent }: { keys: string; className?: string; onAccent?: boolean }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-4 shrink-0 items-center rounded-sm border px-1 font-sans text-[10px] font-normal leading-none',
        onAccent ? 'border-white/35 text-white' : 'border-ui-line2 text-ui-muted',
        className,
      )}
    >
      {formatKeys(keys)}
    </kbd>
  );
}
