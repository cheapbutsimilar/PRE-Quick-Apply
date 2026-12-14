import { AnimatePresence, motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useHost } from '../../app/HostProvider';
import { cn } from '../ui/cn';
import { spring } from '../ui/motion';

export function Header() {
  const { context, connected, host } = useHost();
  const seq = context?.sequence;
  const sel = context?.selection.length ?? 0;
  const tone = !connected ? 'bg-rose shadow-[0_0_8px_#fb7185]' : host.kind === 'mock' ? 'bg-amber shadow-[0_0_8px_#fbbf5a]' : 'bg-mint shadow-[0_0_8px_#4ade9b]';

  return (
    <header className="flex h-12 shrink-0 items-center gap-2.5 px-3">
      <motion.span
        whileHover={{ rotate: -8, scale: 1.06 }}
        transition={spring.bouncy}
        className="grid h-7 w-7 place-items-center rounded-[8px] bg-gradient-to-br from-[#9aa6ff] via-[#6f7cf5] to-[#4b55d6] text-white shadow-glow"
      >
        <Zap className="h-4 w-4" fill="currentColor" />
      </motion.span>
      <div className="min-w-0 shrink-0 leading-tight">
        <div className="text-gradient text-[13.5px] font-semibold tracking-tight">Quick Apply</div>
        <div className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.14em] text-ink-400">for Premiere Pro</div>
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-1.5">
        <AnimatePresence>
          {sel > 0 && (
            <motion.span
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={spring.bouncy}
              className="shrink-0 rounded-full bg-accent/15 px-2 py-[3px] text-[10.5px] font-medium text-accent-soft ring-1 ring-accent/25"
            >
              {sel} selected
            </motion.span>
          )}
        </AnimatePresence>
        <span
          title={`${host.label}${context?.projectName ? ` · ${context.projectName}` : ''}`}
          className="flex min-w-0 items-center gap-1.5 rounded-full bg-white/[0.05] px-2 py-[3px] text-[10.5px] text-ink-200 ring-1 ring-white/[0.06]"
        >
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', tone)} />
          <span className="truncate">{connected ? (seq ? seq.name : 'No sequence') : 'Disconnected'}</span>
        </span>
      </div>
    </header>
  );
}
