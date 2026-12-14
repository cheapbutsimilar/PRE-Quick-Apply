import type { Tab } from '../../app/actions';
import { cn } from '../ui/cn';

const TABS: { id: Tab; label: string; shortcut: string }[] = [
  { id: 'search', label: 'Search', shortcut: 'Ctrl+1' },
  { id: 'vfx', label: 'VFX Check', shortcut: 'Ctrl+2' },
  { id: 'presets', label: 'Presets', shortcut: 'Ctrl+3' },
  { id: 'settings', label: 'Settings', shortcut: 'Ctrl+4' },
];

/** Premiere-style text tabs with a blue underline on the active one. */
export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav role="tablist" aria-label="Sections" className="no-scrollbar flex h-7 shrink-0 overflow-x-auto border-b border-ui-line px-1">
      {TABS.map((t) => {
        const active = t.id === tab;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            title={`${t.label} (${t.shortcut})`}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative whitespace-nowrap px-2 text-[11.5px]',
              active ? 'text-ui-text after:absolute after:inset-x-2 after:bottom-[-1px] after:h-[2px] after:bg-ui-accent' : 'text-ui-muted hover:text-ui-dim',
            )}
          >
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}
