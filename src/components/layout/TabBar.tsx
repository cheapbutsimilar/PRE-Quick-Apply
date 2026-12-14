import { motion } from 'framer-motion';
import { Diff, Layers, Search, Settings2 } from 'lucide-react';
import type { Tab } from '../../app/actions';
import { cn } from '../ui/cn';
import { spring } from '../ui/motion';

const TABS: { id: Tab; label: string; icon: typeof Search; shortcut: string }[] = [
  { id: 'search', label: 'Search', icon: Search, shortcut: 'Ctrl+1' },
  { id: 'vfx', label: 'VFX Check', icon: Diff, shortcut: 'Ctrl+2' },
  { id: 'presets', label: 'Presets', icon: Layers, shortcut: 'Ctrl+3' },
  { id: 'settings', label: 'Settings', icon: Settings2, shortcut: 'Ctrl+4' },
];

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav role="tablist" aria-label="Sections" className="mx-3 flex shrink-0 rounded-[12px] bg-black/30 p-[3px] ring-1 ring-white/[0.06]">
      {TABS.map((t) => {
        const active = t.id === tab;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            title={`${t.label} (${t.shortcut})`}
            onClick={() => onChange(t.id)}
            className={cn('relative flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] text-[12px] font-medium transition-colors', active ? 'text-white' : 'text-ink-400 hover:text-ink-100')}
          >
            {active && (
              <motion.span
                layoutId="tab-pill"
                transition={spring.layout}
                className="absolute inset-0 rounded-[9px] bg-gradient-to-b from-white/[0.13] to-white/[0.06] shadow-[0_1px_0_0_rgba(255,255,255,0.1)_inset,0_6px_16px_-8px_rgba(0,0,0,0.7)]"
              />
            )}
            <Icon className="relative h-3.5 w-3.5" />
            <span className={cn('relative', active ? 'inline' : 'hidden min-[420px]:inline')}>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
