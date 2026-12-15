import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ArrowUpCircle, Check, X } from 'lucide-react';
import { useUpdater } from '../../app/useUpdater';
import { notesExcerpt } from '../../lib/update/release';
import { Button } from '../ui/Button';
import { ease } from '../ui/motion';
import { Spinner } from '../ui/Spinner';

/** One-line, monochrome update strip under the tab bar (NLE status-bar style). */
export function UpdateBanner({ updater }: { updater: ReturnType<typeof useUpdater> }) {
  const { run, banner, available, source } = updater;
  const busy = run.phase === 'downloading' || run.phase === 'installing' || run.phase === 'installed' || run.phase === 'error';
  const release = busy ? (available ?? banner) : banner;
  const show = !!release && (busy || !!banner);
  const version = run.version ?? release?.version;
  const pct = run.progress === null ? null : Math.round(run.progress * 100);
  const preview = source.mode === 'simulated';

  return (
    <AnimatePresence initial={false}>
      {show && release && (
        <motion.div
          key="update"
          role="region"
          aria-label="Update"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={ease.fast}
          className="relative shrink-0 overflow-hidden border-b border-ui-line bg-ui-panel"
        >
          <div className="flex h-7 items-center gap-2 px-2.5 text-[11px]">
            {run.phase === 'downloading' && (
              <>
                <Spinner className="text-ui-muted" />
                <span className="min-w-0 flex-1 truncate text-ui-dim">
                  Downloading v{version}
                  {pct !== null && <span className="ml-1 font-mono text-ui-muted">{pct}%</span>}
                </span>
              </>
            )}
            {run.phase === 'installing' && (
              <>
                <Spinner className="text-ui-muted" />
                <span className="min-w-0 flex-1 truncate text-ui-dim">Installing v{version}…</span>
              </>
            )}
            {run.phase === 'installed' && (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-ui-accent" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate text-ui-dim">
                  v{version} installed{preview ? ' (preview)' : ''} — reload to finish
                </span>
                <Button size="sm" variant="primary" onClick={updater.reload}>
                  Reload panel
                </Button>
              </>
            )}
            {run.phase === 'error' && (
              <>
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-ui-danger" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate text-ui-dim" title={run.message ?? undefined}>
                  Update failed{run.message ? ` · ${run.message}` : ''}
                </span>
                <Button size="sm" variant="ghost" onClick={() => updater.openNotes(release)}>
                  Download
                </Button>
                <Button size="sm" onClick={() => void updater.install(release)}>
                  Retry
                </Button>
              </>
            )}
            {!busy && (
              <>
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0 text-ui-muted" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate text-ui-dim" title={notesExcerpt(release.notes) || undefined}>
                  <span className="text-ui-text">v{release.version}</span> available
                  {preview && <span className="text-ui-faint"> · preview</span>}
                </span>
                <button type="button" onClick={() => updater.openNotes(release)} className="shrink-0 text-ui-muted underline-offset-2 hover:text-ui-text hover:underline">
                  Notes
                </button>
                <Button size="sm" variant="primary" disabled={run.phase === 'checking'} onClick={() => void updater.install(release)}>
                  {source.mode === 'external' ? 'Download' : 'Update'}
                </Button>
              </>
            )}
            {(!busy || run.phase === 'error') && (
              <button
                type="button"
                aria-label="Dismiss update"
                onClick={() => {
                  updater.dismiss(release.version);
                  if (run.phase === 'error') updater.reset();
                }}
                className="shrink-0 text-ui-faint hover:text-ui-text"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {run.phase === 'downloading' && (
            <div className="absolute inset-x-0 bottom-0 h-px bg-ui-line">
              <div className="h-full bg-ui-accent transition-[width] duration-150" style={{ width: `${pct ?? 100}%` }} />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
