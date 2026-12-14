import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check, Info, X } from 'lucide-react';
import { useStore } from '../../lib/store/createStore';
import { dismissToast, toastStore, type ToastTone } from '../../lib/store/stores';
import { cn } from './cn';
import { ease } from './motion';

const ICON: Record<ToastTone, typeof Info> = { success: Check, error: AlertCircle, info: Info };
const TONE: Record<ToastTone, string> = { success: 'text-ui-accent', error: 'text-ui-danger', info: 'text-ui-muted' };

export function Toaster() {
  const toasts = useStore(toastStore);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2 z-[60] flex flex-col items-center gap-1 px-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICON[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={ease.base}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex w-full max-w-[360px] items-start gap-2 rounded-md border border-ui-line2 bg-ui-raised px-2.5 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.5)]"
            >
              <Icon className={cn('mt-px h-3.5 w-3.5 shrink-0', TONE[t.tone])} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-ui-text">{t.title}</div>
                {t.detail && <div className="line-clamp-2 text-[11px] text-ui-muted">{t.detail}</div>}
              </div>
              <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="text-ui-faint hover:text-ui-text">
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
