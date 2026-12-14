import { cn } from './cn';

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

const GLYPH: Record<string, string> = isMac
  ? { Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Enter: '↵', Esc: 'esc', Up: '↑', Down: '↓', Tab: '⇥' }
  : { Enter: '↵', Esc: 'Esc', Up: '↑', Down: '↓', Tab: 'Tab' };

/** Renders "Ctrl+K" as keycaps, using ⌘/⌥ glyphs on macOS. */
export function Kbd({ keys, className, subtle }: { keys: string; className?: string; subtle?: boolean }) {
  const parts = keys.split('+');
  return (
    <span className={cn('inline-flex items-center gap-[3px]', className)}>
      {parts.map((k, i) => (
        <kbd
          key={i}
          className={cn(
            'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] px-[5px] font-sans text-[10.5px] font-medium leading-none',
            subtle ? 'bg-white/[0.04] text-ink-300' : 'bg-white/[0.07] text-ink-200 shadow-key',
          )}
        >
          {GLYPH[k] ?? k}
        </kbd>
      ))}
    </span>
  );
}
