import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useStore } from '../../lib/store/createStore';
import { dismissToast, toastStore, type ToastTone } from '../../lib/store/stores';
import { cn } from './cn';
import { spring } from './motion';

const ICON: Record<ToastTone, typeof Info> = { success: CheckCircle2, error: XCircle, info: Info };
const TONE: Record<ToastTone, string> = { success: 'text-mint', error: 'text-rose', info: 'text-accent-soft' };

export function Toaster() {
  const toasts = useStore(toastStore);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-[60] flex flex-col items-center gap-2 px-3" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICON[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.92, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: 12, scale: 0.95, filter: 'blur(4px)' }}
              transition={spring.bouncy}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="glass-strong pointer-events-auto flex w-full max-w-[380px] items-start gap-2.5 rounded-2xl px-3 py-2.5"
            >
              <Icon className={cn('mt-[1px] h-4 w-4 shrink-0', TONE[t.tone])} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-medium text-white">{t.title}</div>
                {t.detail && <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-ink-300">{t.detail}</div>}
              </div>
              <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="rounded-md p-0.5 text-ink-400 hover:bg-white/10 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
